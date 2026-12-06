import { del, get, set } from 'idb-keyval'
import {
  assetStore as defaultAssetStore,
  computeSha256Hex,
  extractInlineAssetsFromDocument,
  hydrateDocumentAssetUrls,
} from '@/adapters/assetStore'
import { projectLibraryStore } from '@/adapters/libraryStore'
import type { AssetStore } from '@/adapters/ports/assetStore'
import type {
  DocumentRevision,
  LoadedWorkspaceDocument,
  ProjectSummary,
  SaveDocumentResult,
  WorkspaceStorageAdapter,
} from '@/adapters/ports/storageAdapter'
import { collectReferencedAssetUris } from '@/core/canvasView'
import {
  makeStoryboardId,
  parseStoryboardDocument,
  serializeStoryboardDocument,
} from '@/core/schema'
import type { StoryboardDocument } from '@/types/storyboard'

export const LEGACY_DOC_KEY = 'frameiea:active-doc:v1'
export const PROJECT_LIST_KEY = 'frameiea:project-list:v1'
export const ACTIVE_ID_KEY = 'frameiea:active-id:v1'
export const docKey = (id: string) => `frameiea:doc:${id}`
export const docRevKey = (id: string) => `frameiea:doc-rev:${id}`

export interface WorkspaceKvBackend {
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  del(key: string): Promise<void>
}

const defaultWorkspaceKv: WorkspaceKvBackend = {
  get: <T>(key: string) => get<T>(key),
  set: (key: string, value: unknown) => set(key, value),
  del: (key: string) => del(key),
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
    kv: WorkspaceKvBackend = defaultWorkspaceKv,
    assets: AssetStore = defaultAssetStore,
  ) {
    this.kv = kv
    this.assets = assets
  }

  async listProjects(): Promise<ProjectSummary[]> {
    try {
      const list = await this.kv.get<ProjectSummary[]>(PROJECT_LIST_KEY)
      return Array.isArray(list) ? list : []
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
      await hydrateDocumentAssetUrls(parsed.doc, this.assets)
      return { doc: parsed.doc, revision }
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
            const existing = await this.listProjects()
            const conflictSummary = toProjectSummary(conflictDoc, conflictRev.rev)
            const merged = [
              conflictSummary,
              ...existing.filter((p) => p.id !== conflictId),
            ].sort((a, b) => b.updatedAt - a.updatedAt)

            await this.kv.set(docKey(conflictId), conflictSerialized)
            await this.kv.set(docRevKey(conflictId), conflictRev)
            await this.kv.set(PROJECT_LIST_KEY, merged)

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

    const existing = await this.listProjects()
    const nextSummary = toProjectSummary(preparedDoc, nextRevision.rev)
    const merged = [nextSummary, ...existing.filter((p) => p.id !== preparedDoc.id)].sort(
      (a, b) => b.updatedAt - a.updatedAt,
    )

    try {
      await this.kv.set(docKey(preparedDoc.id), serialized)
      await this.kv.set(docRevKey(preparedDoc.id), nextRevision)
      await this.kv.set(ACTIVE_ID_KEY, preparedDoc.id)
      await this.kv.set(PROJECT_LIST_KEY, merged)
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

  async deleteProject(id: string): Promise<ProjectSummary[]> {
    try {
      await this.kv.del(docKey(id))
      await this.kv.del(docRevKey(id))
    } catch {
      // ignore deletion failure for missing/corrupt entry
    }

    const existing = await this.listProjects()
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

    // Best-effort orphan Blob GC across remaining projects
    void this.gcOrphanAssets(filtered).catch(() => {})

    return filtered
  }

  async gcOrphanAssets(projects?: ProjectSummary[]): Promise<number> {
    const list = projects ?? (await this.listProjects())
    const referenced = new Set<string>()
    for (const summary of list) {
      const raw = await this.kv.get<string>(docKey(summary.id))
      if (!raw) continue
      const parsed = parseStoryboardDocument(raw)
      if (!parsed.ok) continue
      for (const uri of collectReferencedAssetUris(parsed.doc)) {
        referenced.add(uri)
      }
    }
    try {
      const libraryUris = await projectLibraryStore.collectReferencedAssetUris()
      for (const uri of libraryUris) {
        referenced.add(uri)
      }
    } catch {
      // ignore library read error during best-effort GC
    }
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

  async loadInitialWorkspace(): Promise<{
    activeDoc: StoryboardDocument | null
    activeRevision: DocumentRevision | null
    projects: ProjectSummary[]
  }> {
    const projects = await this.listProjects()
    let activeId: string | undefined
    try {
      activeId = await this.kv.get<string>(ACTIVE_ID_KEY)
    } catch {
      activeId = undefined
    }

    if (projects.length > 0) {
      const targetId =
        activeId && projects.some((p) => p.id === activeId) ? activeId : projects[0].id
      const loaded = await this.loadProject(targetId)
      if (loaded) {
        return {
          activeDoc: loaded.doc,
          activeRevision: loaded.revision,
          projects,
        }
      }
    }

    // One-time migration from legacy v1 single-document key (and remove duplicate legacy mirror afterward)
    const legacy = await this.loadLegacyDocument()
    if (legacy) {
      try {
        const res = await this.saveProject(legacy)
        await this.kv.del(LEGACY_DOC_KEY).catch(() => {})
        if (res.status === 'saved') {
          return {
            activeDoc: legacy,
            activeRevision: res.revision,
            projects: res.projects,
          }
        }
      } catch {
        return { activeDoc: legacy, activeRevision: null, projects }
      }
    }

    return { activeDoc: null, activeRevision: null, projects: [] }
  }
}

export const indexedDbWorkspace = new IndexedDBWorkspaceAdapter()
