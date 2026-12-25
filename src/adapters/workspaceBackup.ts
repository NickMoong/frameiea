/**
 * Emergency workspace backup: a raw copy of everything Frameiea keeps in this browser, including
 * image/audio bytes and boards that can no longer be opened, plus the way back in.
 *
 *   backup.json      storage entries, with binary values replaced by `{ $binary, type, mime }`
 *   blobs/0001.bin   the binary values
 */
import JSZip from 'jszip'
import { ASSET_BLOB_KEY_PREFIX, ASSET_URI_KEY_PREFIX } from '@/adapters/assetStore'
import {
  ACTIVE_ID_KEY,
  CLOUD_OFFLINE_QUEUE_KEY,
  computeDocumentRevision,
  DOC_KEY_PREFIX,
  docKey,
  docRevKey,
  LEGACY_DOC_KEY,
  PROJECT_LIST_KEY,
  toProjectSummary,
  workspaceKv,
  writeEntries,
  type WorkspaceKvBackend,
} from '@/adapters/indexedDbWorkspace'
import { PROJECT_LIBRARY_KEY } from '@/adapters/libraryStore'
import type { DocumentRevision, ProjectSummary } from '@/adapters/ports/storageAdapter'
import { SNAPSHOTS_STORAGE_KEY } from '@/adapters/snapshotStore'
import { SITE_CONFIG } from '@/config/site'
import { isZipBytes } from '@/core/archive'
import { parseStoryboardDocument, serializeStoryboardDocument } from '@/core/schema'

const BACKUP_KIND = 'frameiea-workspace-backup'
const BACKUP_JSON = 'backup.json'
const DOC_REV_KEY_PREFIX = docRevKey('')

interface BinaryRef {
  $binary: string
  type: 'blob' | 'bytes'
  mime: string
}

interface BackupPayload {
  kind?: string
  indexedDb: Record<string, unknown>
}

export interface WorkspaceBackup {
  blob: Blob
  itemCount: number
  /** Storage entries the browser refused to read; everything else is still in the backup. */
  unreadableKeys: string[]
}

export interface RestoreBackupResult {
  /** Projects added back under their original ID. */
  restored: number
  /** Projects added as a copy because a different version is stored here. */
  copies: number
  unchanged: number
  /** Projects the backup contains but that cannot be opened as a board. */
  unreadable: number
  /** Images and audio files added back. */
  assets: number
  /** Images and audio files whose bytes are missing from the backup. */
  missingAssets: number
}

export class InvalidBackupError extends Error {
  constructor() {
    super('Not a Frameiea workspace backup')
    this.name = 'InvalidBackupError'
  }
}

export async function createWorkspaceBackup(
  localStorageData: Record<string, string> = {},
  kv: WorkspaceKvBackend = workspaceKv,
): Promise<WorkspaceBackup> {
  const zip = new JSZip()
  let blobCount = 0

  const addBinary = (bytes: Uint8Array, type: BinaryRef['type'], mime: string): BinaryRef => {
    blobCount += 1
    const path = `blobs/${String(blobCount).padStart(4, '0')}.bin`
    zip.file(path, bytes, { compression: 'STORE' })
    return { $binary: path, type, mime }
  }

  const encode = async (value: unknown): Promise<unknown> => {
    if (value instanceof Blob) {
      return addBinary(new Uint8Array(await value.arrayBuffer()), 'blob', value.type)
    }
    if (value instanceof ArrayBuffer) return addBinary(new Uint8Array(value), 'bytes', '')
    if (ArrayBuffer.isView(value)) {
      return addBinary(
        new Uint8Array(value.buffer, value.byteOffset, value.byteLength).slice(),
        'bytes',
        '',
      )
    }
    if (Array.isArray(value)) return Promise.all(value.map(encode))
    if (value && typeof value === 'object') {
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(value)) out[k] = await encode(v)
      return out
    }
    return value
  }

  const indexedDb: Record<string, unknown> = {}
  const unreadableKeys: string[] = []
  for (const key of (await kv.keys?.()) ?? []) {
    try {
      indexedDb[key] = await encode(await kv.get(key))
    } catch {
      unreadableKeys.push(key)
    }
  }

  const payload = {
    kind: BACKUP_KIND,
    formatVersion: 1,
    app: SITE_CONFIG.appName,
    version: SITE_CONFIG.appVersion,
    exportedAt: new Date().toISOString(),
    indexedDb,
    localStorage: localStorageData,
    unreadableKeys,
  }
  zip.file(BACKUP_JSON, JSON.stringify(payload), { compression: 'DEFLATE' })
  const bytes = await zip.generateAsync({ type: 'arraybuffer' })

  return {
    blob: new Blob([bytes], { type: 'application/zip' }),
    itemCount: Object.keys(indexedDb).length + Object.keys(localStorageData).length,
    unreadableKeys,
  }
}

async function openBackup(
  file: Blob,
): Promise<{ payload: BackupPayload; decode: (value: unknown) => Promise<unknown> }> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let zip: JSZip | null = null
  let payload: Partial<BackupPayload> | null
  try {
    if (isZipBytes(bytes)) {
      zip = await JSZip.loadAsync(bytes)
      const entry = zip.file(BACKUP_JSON)
      payload = entry ? JSON.parse(await entry.async('string')) : null
    } else {
      // Backups written by v0.2.0 and earlier: plain JSON, without image bytes.
      payload = JSON.parse(new TextDecoder().decode(bytes))
    }
  } catch {
    throw new InvalidBackupError()
  }
  if (!payload?.indexedDb || typeof payload.indexedDb !== 'object') throw new InvalidBackupError()

  const decode = async (value: unknown): Promise<unknown> => {
    if (Array.isArray(value)) return Promise.all(value.map(decode))
    if (!value || typeof value !== 'object') return value
    const ref = value as Partial<BinaryRef>
    if (typeof ref.$binary === 'string') {
      const data = await zip?.file(ref.$binary)?.async('arraybuffer')
      if (!data) return undefined
      return ref.type === 'blob' ? new Blob([data], { type: ref.mime }) : new Uint8Array(data)
    }
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = await decode(v)
    return out
  }
  return { payload: payload as BackupPayload, decode }
}

function hasBytes(record: unknown): boolean {
  const blob = (record as { blob?: unknown } | undefined)?.blob
  return blob instanceof Blob && blob.size > 0
}

async function mergeListById(
  kv: WorkspaceKvBackend,
  key: string,
  incoming: unknown,
): Promise<void> {
  if (!Array.isArray(incoming) || incoming.length === 0) return
  const stored = (await kv.get<{ id: string }[]>(key)) ?? []
  const ids = new Set(stored.map((item) => item.id))
  const missing = (incoming as { id: string }[]).filter((item) => item?.id && !ids.has(item.id))
  if (missing.length > 0) await kv.set(key, [...stored, ...missing])
}

/**
 * Merges a backup into the current workspace. Nothing already stored is overwritten or removed:
 * a project that exists here in a different version comes back as a separate copy.
 */
export async function restoreWorkspaceBackup(
  file: Blob,
  copyTitle: (title: string) => string,
  kv: WorkspaceKvBackend = workspaceKv,
): Promise<RestoreBackupResult> {
  const { payload, decode } = await openBackup(file)
  const entries = payload.indexedDb
  const result: RestoreBackupResult = {
    restored: 0,
    copies: 0,
    unchanged: 0,
    unreadable: 0,
    assets: 0,
    missingAssets: 0,
  }

  // Images first, so a project never appears before the files it refers to.
  for (const [key, value] of Object.entries(entries)) {
    if (key.startsWith(ASSET_BLOB_KEY_PREFIX)) {
      const stored = await kv.get(key).catch(() => undefined)
      if (hasBytes(stored)) continue
      const record = await decode(value)
      if (!hasBytes(record)) {
        result.missingAssets += 1
        continue
      }
      await kv.set(key, record)
      result.assets += 1
    } else if (key.startsWith(ASSET_URI_KEY_PREFIX)) {
      if ((await kv.get(key)) === undefined) await kv.set(key, value)
    }
  }

  const boards = new Map<string, string>()
  for (const [key, value] of Object.entries(entries)) {
    if (key.startsWith(DOC_KEY_PREFIX) && typeof value === 'string') {
      boards.set(key.slice(DOC_KEY_PREFIX.length), value)
    }
  }
  const legacy = entries[LEGACY_DOC_KEY]
  if (typeof legacy === 'string') {
    const parsed = parseStoryboardDocument(legacy)
    if (parsed.ok && !boards.has(parsed.doc.id)) boards.set(parsed.doc.id, legacy)
  }

  const backupList = Array.isArray(entries[PROJECT_LIST_KEY])
    ? (entries[PROJECT_LIST_KEY] as ProjectSummary[])
    : []
  const addBoard = async (id: string, json: string, rev: DocumentRevision, summary: ProjectSummary) => {
    const list = (await kv.get<ProjectSummary[]>(PROJECT_LIST_KEY)) ?? []
    await writeEntries(kv, [
      [docKey(id), json],
      [docRevKey(id), rev],
      [
        PROJECT_LIST_KEY,
        [...list.filter((p) => p.id !== id), summary].sort((a, b) => b.updatedAt - a.updatedAt),
      ],
    ])
  }

  for (const [id, json] of boards) {
    const stored = await kv.get<string>(docKey(id))
    if (stored === json) {
      result.unchanged += 1
      continue
    }
    const parsed = parseStoryboardDocument(json)

    if (stored === undefined) {
      const rev = await computeDocumentRevision(json, parsed.ok ? parsed.doc.updatedAt : 0)
      const summary = parsed.ok
        ? toProjectSummary(parsed.doc, rev.rev)
        : backupList.find((p) => p.id === id)
      // An unopenable board is put back as it was, so a later version may still be able to read it.
      if (summary) await addBoard(id, json, rev, summary)
      else await kv.set(docKey(id), json)
      if (parsed.ok) result.restored += 1
      else result.unreadable += 1
      continue
    }

    if (!parsed.ok) {
      result.unreadable += 1
      continue
    }
    // The copy's ID depends on its content, so restoring the same backup twice adds it only once.
    const sourceRev = await computeDocumentRevision(json, parsed.doc.updatedAt)
    const copyId = `${id}_${sourceRev.rev}`
    if ((await kv.get(docKey(copyId))) !== undefined) {
      result.unchanged += 1
      continue
    }
    const copy = { ...parsed.doc, id: copyId, title: copyTitle(parsed.doc.title) }
    const copyJson = serializeStoryboardDocument(copy)
    const copyRev = await computeDocumentRevision(copyJson, copy.updatedAt)
    await addBoard(copyId, copyJson, copyRev, toProjectSummary(copy, copyRev.rev))
    result.copies += 1
  }

  await mergeListById(kv, SNAPSHOTS_STORAGE_KEY, entries[SNAPSHOTS_STORAGE_KEY])
  await mergeListById(kv, PROJECT_LIBRARY_KEY, entries[PROJECT_LIBRARY_KEY])

  // Anything else (community packs, cloud sandbox) only fills gaps. Queued cloud uploads are left
  // out on purpose: replaying them could push old versions over newer ones.
  const handled = new Set([
    ACTIVE_ID_KEY,
    PROJECT_LIST_KEY,
    LEGACY_DOC_KEY,
    SNAPSHOTS_STORAGE_KEY,
    PROJECT_LIBRARY_KEY,
    CLOUD_OFFLINE_QUEUE_KEY,
  ])
  const handledPrefixes = [
    DOC_KEY_PREFIX,
    DOC_REV_KEY_PREFIX,
    ASSET_BLOB_KEY_PREFIX,
    ASSET_URI_KEY_PREFIX,
  ]
  for (const [key, value] of Object.entries(entries)) {
    if (!key.startsWith('frameiea')) continue
    if (handled.has(key) || handledPrefixes.some((prefix) => key.startsWith(prefix))) continue
    if ((await kv.get(key)) === undefined) await kv.set(key, await decode(value))
  }

  return result
}
