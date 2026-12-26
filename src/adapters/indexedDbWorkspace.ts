import { del, get, keys, set, setMany } from 'idb-keyval'
import {
  assetStore as defaultAssetStore,
  computeSha256Hex,
  extractInlineAssetsFromDocument,
  hydrateDocumentAssetUrls,
} from '@/adapters/assetStore'
import { PROJECT_LIBRARY_KEY } from '@/adapters/libraryStore'
import type { AssetStore } from '@/adapters/ports/assetStore'
import type {
  DocumentRevision,
  LoadedWorkspaceDocument,
  ProjectSummary,
  SaveDocumentResult,
  WorkspaceStorageAdapter,
} from '@/adapters/ports/storageAdapter'
import { SNAPSHOTS_STORAGE_KEY } from '@/adapters/snapshotStore'
import {
  makeStoryboardId,
  parseStoryboardDocument,
  serializeStoryboardDocument,
} from '@/core/schema'
import type { StoryboardSnapshot } from '@/core/snapshots'
import type { StoryboardDocument } from '@/types/storyboard'

export const LEGACY_DOC_KEY = 'frameiea:active-doc:v1'
export const PROJECT_LIST_KEY = 'frameiea:project-list:v1'
export const ACTIVE_ID_KEY = 'frameiea:active-id:v1'
/** Boards waiting for cloud upload; their images must outlive the local project. */
export const CLOUD_OFFLINE_QUEUE_KEY = 'frameiea:cloud-offline-queue:v1'
export const DOC_KEY_PREFIX = 'frameiea:doc:'
export const docKey = (id: string) => `${DOC_KEY_PREFIX}${id}`
export const docRevKey = (id: string) => `frameiea:doc-rev:${id}`

export interface WorkspaceKvBackend {
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  del(key: string): Promise<void>
  /** Writes every entry or none of them. Falls back to sequential `set` calls when absent. */
  setMany?(entries: [string, unknown][]): Promise<void>
  keys?(): Promise<string[]>
}

export const workspaceKv: WorkspaceKvBackend = {
  get: <T>(key: string) => get<T>(key),
  set: (key: string, value: unknown) => set(key, value),
  del: (key: string) => del(key),
  setMany: (entries) => setMany(entries),
  keys: async () => (await keys()).map((k) => String(k)),
}

export async function writeEntries(
  kv: WorkspaceKvBackend,
  entries: [string, unknown][],
): Promise<void> {
  if (kv.setMany) {
    await kv.setMany(entries)
    return
  }
  for (const [key, value] of entries) {
    await kv.set(key, value)
  }
}

/**
 * Collects every `auf-asset://` URI from stored JSON text. Works on the raw string rather than a
 * parsed board, so images of a board that currently fails validation still count as in use.
 */
export function collectAssetUrisFromJson(json: string): string[] {
  const uris: string[] = []
  for (const match of json.matchAll(/"auf-asset:\/\/(?:[^"\\]|\\.)*"/g)) {
    try {
      uris.push(JSON.parse(match[0]) as string)
    } catch {
      // ignore a malformed escape sequence
    }
  }
  return uris
}

export interface InitialWorkspace {
  activeDoc: StoryboardDocument | null
  activeRevision: DocumentRevision | null
  projects: ProjectSummary[]
  /** Titles of stored projects that could not be opened. Their data is left untouched. */
  unreadableProjects: string[]
  unreadableAssetCount: number
}

export class StorageQuotaError extends Error {
  constructor(message = 'Browser storage quota exceeded') {
    super(message)
    this.name = 'StorageQuotaError'
  }
}

export function isQuotaExceededError(err: unknown): boolean {
  if (err instanceof StorageQuotaError) return true
  if (typeof DOMException !== 'undefined' && err instanceof DOMException) {
    if (
      err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22 ||
      err.code === 1014
    ) {
      return true
    }
  }
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name: unknown }).name)
    if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') return true
  }
  if (err instanceof Error && /quota/i.test(err.message)) return true
  return false
}

export function formatConflictTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export async function computeDocumentRevision(
  serializedJson: string,
  updatedAt: number,
): Promise<DocumentRevision> {
  const bytes = new TextEncoder().encode(serializedJson)
  const hex = await computeSha256Hex(bytes)
  return {
    rev: `rev_${hex.slice(0, 16)}`,
    updatedAt,
  }
}

export function getDocumentSeriesTitle(doc: StoryboardDocument): string {
  const raw = doc.extras?.seriesTitle
  return typeof raw === 'string' ? raw.trim() : ''
}

export function toProjectSummary(doc: StoryboardDocument, rev?: string): ProjectSummary {
  const seriesTitle = getDocumentSeriesTitle(doc)
  return {
    id: doc.id,
    projectId: doc.projectId,
    ...(seriesTitle ? { seriesTitle } : {}),
    ...(doc.episodeId ? { episodeId: doc.episodeId } : {}),
    title: doc.title || 'Untitled',
    preset: doc.preset,
    ...(doc.activeFormat ? { activeFormat: doc.activeFormat } : {}),
    defaultAspectRatio: doc.defaultAspectRatio,
    cutCount: doc.cuts.length,
    updatedAt: doc.updatedAt,
    ...(rev ? { rev } : {}),
  }
}

export class IndexedDBWorkspaceAdapter implements WorkspaceStorageAdapter {
  readonly kind = 'indexeddb' as const
  readonly label = 'Browser'
  private readonly kv: WorkspaceKvBackend
  private readonly assets: AssetStore

  constructor(
    kv: WorkspaceKvBackend = workspaceKv,
    assets: AssetStore = defaultAssetStore,
  ) {
    this.kv = kv
    this.assets = assets
  }

  /** Throws when storage is unreadable, so callers never mistake a failed read for an empty list. */
  private async readProjectList(): Promise<ProjectSummary[]> {
    const list = await this.kv.get<ProjectSummary[]>(PROJECT_LIST_KEY)
    return Array.isArray(list) ? list : []
  }

  async listProjects(): Promise<ProjectSummary[]> {
    try {
      return await this.readProjectList()
    } catch {
      return []
    }
  }

  async loadProject(id: string): Promise<LoadedWorkspaceDocument | null> {
    try {
      const raw = await this.kv.get<string>(docKey(id))
      if (!raw) return null
      const parsed = parseStoryboardDocument(raw)
      if (!parsed.ok) return null
      const storedRev = await this.kv.get<DocumentRevision>(docRevKey(id))
      const revision = storedRev ?? (await computeDocumentRevision(raw, parsed.doc.updatedAt))
      const unreadable = await hydrateDocumentAssetUrls(parsed.doc, this.assets)
      return {
        doc: parsed.doc,
        revision,
        ...(unreadable.length > 0 ? { unreadableAssetCount: unreadable.length } : {}),
      }
    } catch {
      return null
    }
  }

  async saveProject(
    doc: StoryboardDocument,
    expectedBaseRev?: string,
  ): Promise<SaveDocumentResult> {
    // Extract any legacy inline data: URLs into content-addressed AssetStore before serializing
    let preparedDoc = doc
    try {
      const extracted = await extractInlineAssetsFromDocument(doc, this.assets, {
        optimizeRaster: false,
      })
      preparedDoc = extracted.doc
    } catch {
      // Fallback to saving as-is if asset extraction fails in restricted environments
      preparedDoc = doc
    }

    const serialized = serializeStoryboardDocument(preparedDoc)
    const nextRevision = await computeDocumentRevision(serialized, preparedDoc.updatedAt)

    // Safe LWW conflict detection: never silently overwrite another tab's newer save
    if (expectedBaseRev) {
      const currentRaw = await this.kv.get<string>(docKey(preparedDoc.id))
      if (currentRaw) {
        const storedRev =
          (await this.kv.get<DocumentRevision>(docRevKey(preparedDoc.id))) ??
          (await computeDocumentRevision(currentRaw, Date.now()))
        if (storedRev.rev !== expectedBaseRev && storedRev.rev !== nextRevision.rev) {
          const parsedRemote = parseStoryboardDocument(currentRaw)
          if (parsedRemote.ok) {
            const conflictId = makeStoryboardId('conflict')
            const conflictTitle = `${preparedDoc.title || 'Untitled'} (Conflict Copy ${formatConflictTimestamp()})`
            const conflictDoc: StoryboardDocument = {
              ...preparedDoc,
              id: conflictId,
              title: conflictTitle,
              updatedAt: Date.now(),
            }
            const conflictSerialized = serializeStoryboardDocument(conflictDoc)
            const conflictRev = await computeDocumentRevision(
              conflictSerialized,
              conflictDoc.updatedAt,
            )
            const existing = await this.readProjectList()
            const conflictSummary = toProjectSummary(conflictDoc, conflictRev.rev)
            const merged = [
              conflictSummary,
              ...existing.filter((p) => p.id !== conflictId),
            ].sort((a, b) => b.updatedAt - a.updatedAt)

            await writeEntries(this.kv, [
              [docKey(conflictId), conflictSerialized],
              [docRevKey(conflictId), conflictRev],
              [PROJECT_LIST_KEY, merged],
            ])

            return {
              status: 'conflict_copied',
              conflictDocId: conflictId,
              conflictTitle,
              latestRemoteDoc: parsedRemote.doc,
              latestRemoteRevision: storedRev,
              projects: merged,
            }
          }
        }
      }
    }

    const existing = await this.readProjectList()
    const nextSummary = toProjectSummary(preparedDoc, nextRevision.rev)
    const merged = [nextSummary, ...existing.filter((p) => p.id !== preparedDoc.id)].sort(
      (a, b) => b.updatedAt - a.updatedAt,
    )

    try {
      await writeEntries(this.kv, [
        [docKey(preparedDoc.id), serialized],
        [docRevKey(preparedDoc.id), nextRevision],
        [ACTIVE_ID_KEY, preparedDoc.id],
        [PROJECT_LIST_KEY, merged],
      ])
    } catch (err) {
      if (isQuotaExceededError(err)) {
        throw new StorageQuotaError(err instanceof Error ? err.message : undefined)
      }
      throw err
    }

    return {
      status: 'saved',
      revision: nextRevision,
      projects: merged,
    }
  }

  /**
   * @param getLiveDocs Boards held only in memory (the open board and its undo history), whose
   * images must survive the clean-up as well. Read late, once the clean-up actually runs.
   */
  async deleteProject(
    id: string,
    getLiveDocs?: () => StoryboardDocument[],
  ): Promise<ProjectSummary[]> {
    // Read first: if the list is unreadable, fail before anything has been removed.
    const existing = await this.readProjectList()

    try {
      await this.kv.del(docKey(id))
      await this.kv.del(docRevKey(id))
    } catch {
      // ignore deletion failure for missing/corrupt entry
    }

    const filtered = existing.filter((p) => p.id !== id)

    try {
      await this.kv.set(PROJECT_LIST_KEY, filtered)
      const activeId = await this.kv.get<string>(ACTIVE_ID_KEY)
      if (activeId === id) {
        if (filtered[0]) {
          await this.kv.set(ACTIVE_ID_KEY, filtered[0].id)
        } else {
          await this.kv.del(ACTIVE_ID_KEY)
        }
      }
    } catch {
      // ignore cleanup errors
    }

    try {
      await this.deleteSnapshotsOf(id)
    } catch {
      // ignore: leftover snapshots only keep their images alive
    }

    // Best-effort orphan Blob GC across remaining projects
    void this.gcOrphanAssets(filtered, getLiveDocs).catch(() => {})

    return filtered
  }

  private async deleteSnapshotsOf(docId: string): Promise<void> {
    const all = await this.kv.get<StoryboardSnapshot[]>(SNAPSHOTS_STORAGE_KEY)
    if (!Array.isArray(all)) return
    const kept = all.filter((s) => s.docId !== docId)
    if (kept.length !== all.length) await this.kv.set(SNAPSHOTS_STORAGE_KEY, kept)
  }

  /**
   * Deletes image/audio blobs that nothing refers to any more. Anything that cannot be read makes
   * this throw before a single blob is touched: keeping garbage is cheap, losing an image is not.
   */
  async gcOrphanAssets(
    projects?: ProjectSummary[],
    getLiveDocs?: () => StoryboardDocument[],
  ): Promise<number> {
    const list = projects ?? (await this.readProjectList())
    const docKeys = new Set(list.map((summary) => docKey(summary.id)))
    if (this.kv.keys) {
      for (const key of await this.kv.keys()) {
        if (key.startsWith(DOC_KEY_PREFIX)) docKeys.add(key)
      }
    }

    const referenced = new Set<string>()
    const addAll = (value: unknown) => {
      if (value === undefined || value === null) return
      const json = typeof value === 'string' ? value : JSON.stringify(value)
      for (const uri of collectAssetUrisFromJson(json)) referenced.add(uri)
    }

    for (const key of [
      ...docKeys,
      LEGACY_DOC_KEY,
      SNAPSHOTS_STORAGE_KEY,
      PROJECT_LIBRARY_KEY,
      CLOUD_OFFLINE_QUEUE_KEY,
    ]) {
      addAll(await this.kv.get<unknown>(key))
    }
    addAll(getLiveDocs?.())

    return this.assets.gcUnreferenced(referenced)
  }

  async loadLegacyDocument(): Promise<StoryboardDocument | null> {
    try {
      const raw = await this.kv.get<string>(LEGACY_DOC_KEY)
      if (!raw) return null
      const parsed = parseStoryboardDocument(raw)
      return parsed.ok ? parsed.doc : null
    } catch {
      return null
    }
  }

  async loadInitialWorkspace(): Promise<InitialWorkspace> {
    const projects = await this.listProjects()
    let activeId: string | undefined
    try {
      activeId = await this.kv.get<string>(ACTIVE_ID_KEY)
    } catch {
      activeId = undefined
    }

    // Open the last active project, or else the next most recent one that is still readable.
    const unreadableProjects: string[] = []
    const candidates = [
      ...projects.filter((p) => p.id === activeId),
      ...projects.filter((p) => p.id !== activeId),
    ]
    for (const candidate of candidates) {
      const loaded = await this.loadProject(candidate.id)
      if (loaded) {
        return {
          activeDoc: loaded.doc,
          activeRevision: loaded.revision,
          projects,
          unreadableProjects,
          unreadableAssetCount: loaded.unreadableAssetCount ?? 0,
        }
      }
      unreadableProjects.push(candidate.title)
    }

    // One-time migration from legacy v1 single-document key (and remove duplicate legacy mirror afterward)
    const legacy = await this.loadLegacyDocument()
    if (legacy) {
      const base = { activeDoc: legacy, unreadableProjects, unreadableAssetCount: 0 }
      try {
        const res = await this.saveProject(legacy)
        await this.kv.del(LEGACY_DOC_KEY).catch(() => {})
        if (res.status === 'saved') {
          return { ...base, activeRevision: res.revision, projects: res.projects }
        }
      } catch {
        return { ...base, activeRevision: null, projects }
      }
    }

    return {
      activeDoc: null,
      activeRevision: null,
      projects,
      unreadableProjects,
      unreadableAssetCount: 0,
    }
  }

  /** Raw stored JSON of a project, or `null` when no such project is stored. */
  async readStoredJson(id: string): Promise<string | null> {
    return (await this.kv.get<string>(docKey(id))) ?? null
  }
}

export const indexedDbWorkspace = new IndexedDBWorkspaceAdapter()
