/**
 * Unpacked Local Folder Workspace Adapter (File System Access API).
 *
 * Disk layout (Git / Dropbox / iCloud / Obsidian-friendly):
 *   <folder>/
 *     ├── board.auf.json              # Lightweight AUF v3 JSON (`auf-asset://assets/<hash>.<ext>`)
 *     ├── assets/
 *     │   └── <sha256_prefix>.webp    # Content-addressed immutable media files (written once)
 *     └── .frameiea/
 *         └── sync-state.json         # Last saved revision hash (external-edit conflict detection)
 *
 * Safe LWW guarantee: If `board.auf.json` on disk changed externally since the last known revision,
 * this adapter NEVER overwrites it — it writes `board.conflict-<timestamp>.auf.json` alongside
 * and returns `{ status: 'conflict_copied', ... }`. A `board.auf.json` that cannot be read (damaged,
 * or written by a newer version) is first kept byte for byte as `board.unreadable-<timestamp>.auf.json`.
 */
import {
  assetStore as defaultAssetStore,
  extractInlineAssetsFromDocument,
  hydrateDocumentAssetUrls,
  resolveAssetBytesForPack,
} from '@/adapters/assetStore'
import {
  computeDocumentRevision,
  formatConflictTimestamp,
  toProjectSummary,
} from '@/adapters/indexedDbWorkspace'
import type { AssetStore } from '@/adapters/ports/assetStore'
import type {
  DocumentRevision,
  LoadedWorkspaceDocument,
  ProjectSummary,
  SaveDocumentResult,
  WorkspaceStorageAdapter,
} from '@/adapters/ports/storageAdapter'
import { AUF_ASSET_URI_PREFIX, extensionToMime } from '@/core/archive'
import { collectReferencedAssetUris } from '@/core/canvasView'
import {
  makeStoryboardId,
  parseStoryboardDocument,
  serializeStoryboardDocument,
} from '@/core/schema'
import type { StoryboardDocument } from '@/types/storyboard'

export const FOLDER_BOARD_FILENAME = 'board.auf.json'
export const FOLDER_ASSETS_DIR = 'assets'
export const FOLDER_META_DIR = '.frameiea'
export const FOLDER_SYNC_STATE_FILE = 'sync-state.json'

/** Minimal structural interfaces for File System Access API (portable across TS targets & tests). */
export interface FsWritableLike {
  write(data: string | Uint8Array | Blob | ArrayBuffer): Promise<void>
  close(): Promise<void>
  /** Discards what was written so far and leaves the file as it was. */
  abort?(): Promise<void>
}

export interface FsFileHandleLike {
  readonly kind: 'file'
  readonly name: string
  getFile(): Promise<Blob & { text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer> }>
  createWritable(): Promise<FsWritableLike>
}

export interface FsDirectoryHandleLike {
  readonly kind: 'directory'
  readonly name: string
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FsFileHandleLike>
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<FsDirectoryHandleLike>
  removeEntry?(name: string, options?: { recursive?: boolean }): Promise<void>
}

/** The folder's board file exists but is damaged, or was written by a newer version. */
export class UnreadableBoardFileError extends Error {
  readonly folder: string

  constructor(folder: string, reason: string) {
    super(`${FOLDER_BOARD_FILENAME}: ${reason}`)
    this.name = 'UnreadableBoardFileError'
    this.folder = folder
  }
}

interface FolderSyncState {
  rev: string
  documentId: string
  updatedAt: number
}

type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options?: {
    id?: string
    mode?: 'read' | 'readwrite'
  }) => Promise<FsDirectoryHandleLike>
}

export function isFileSystemAccessSupported(): boolean {
  if (typeof window === 'undefined') return false
  return typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function'
}

export async function pickLocalWorkspaceDirectory(): Promise<FsDirectoryHandleLike | null> {
  if (!isFileSystemAccessSupported()) return null
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker!
  try {
    return await picker({ id: 'frameiea-workspace', mode: 'readwrite' })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return null
    }
    throw err
  }
}

function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const name = 'name' in err ? String((err as { name: unknown }).name) : ''
  return name === 'NotFoundError'
}

async function getFileIfExists(
  dir: FsDirectoryHandleLike,
  filename: string,
): Promise<Awaited<ReturnType<FsFileHandleLike['getFile']>> | null> {
  try {
    const handle = await dir.getFileHandle(filename)
    return await handle.getFile()
  } catch (err) {
    if (isNotFoundError(err)) return null
    throw err
  }
}

async function readTextFileIfExists(
  dir: FsDirectoryHandleLike,
  filename: string,
): Promise<string | null> {
  const file = await getFileIfExists(dir, filename)
  return file ? file.text() : null
}

async function writeFileAtomic(
  dir: FsDirectoryHandleLike,
  filename: string,
  content: string | Uint8Array,
): Promise<void> {
  const handle = await dir.getFileHandle(filename, { create: true })
  try {
    const writable = await handle.createWritable()
    try {
      await writable.write(content)
    } catch (err) {
      // Closing would replace the file by the part that got through.
      await writable.abort?.().catch(() => undefined)
      throw err
    }
    await writable.close()
  } catch (err) {
    // Do not leave a new, empty file behind on every retry.
    const file = await handle.getFile().catch(() => null)
    if (file?.size === 0) await dir.removeEntry?.(filename).catch(() => undefined)
    throw err
  }
}

/** A name for keeping another version next to the board, never one that is already taken. */
async function unusedCopyFilename(
  dir: FsDirectoryHandleLike,
  kind: 'conflict' | 'unreadable',
  date = new Date(),
): Promise<string> {
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  for (let n = 1; ; n += 1) {
    const name = `board.${kind}-${stamp}${n > 1 ? `-${n}` : ''}.auf.json`
    if (!(await getFileIfExists(dir, name))) return name
  }
}

function extractAssetFilename(uri: string): string | null {
  if (!uri.startsWith(AUF_ASSET_URI_PREFIX)) return null
  const rel = uri.slice(AUF_ASSET_URI_PREFIX.length).replace(/^\/+/, '')
  const normalized = rel.startsWith(`${FOLDER_ASSETS_DIR}/`)
    ? rel.slice(FOLDER_ASSETS_DIR.length + 1)
    : rel
  if (!normalized || normalized.includes('..') || normalized.includes('/') || normalized.includes('\\')) {
    return null
  }
  return normalized
}

export class FileSystemWorkspaceAdapter implements WorkspaceStorageAdapter {
  readonly kind = 'filesystem' as const
  readonly label: string
  private readonly root: FsDirectoryHandleLike
  private readonly assets: AssetStore

  constructor(root: FsDirectoryHandleLike, assets: AssetStore = defaultAssetStore) {
    this.root = root
    this.label = root.name || 'Local Folder'
    this.assets = assets
  }

  private async readSyncState(): Promise<FolderSyncState | null> {
    try {
      const metaDir = await this.root.getDirectoryHandle(FOLDER_META_DIR)
      const raw = await readTextFileIfExists(metaDir, FOLDER_SYNC_STATE_FILE)
      if (!raw) return null
      const parsed = JSON.parse(raw) as Partial<FolderSyncState>
      if (typeof parsed.rev === 'string' && typeof parsed.documentId === 'string') {
        return {
          rev: parsed.rev,
          documentId: parsed.documentId,
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
        }
      }
      return null
    } catch (err) {
      if (isNotFoundError(err)) return null
      return null
    }
  }

  private async writeSyncState(state: FolderSyncState): Promise<void> {
    try {
      const metaDir = await this.root.getDirectoryHandle(FOLDER_META_DIR, { create: true })
      await writeFileAtomic(metaDir, FOLDER_SYNC_STATE_FILE, JSON.stringify(state, null, 2))
    } catch {
      // Non-fatal if hidden directory creation is restricted
    }
  }

  private async syncAssetsToFolder(doc: StoryboardDocument): Promise<number> {
    const referencedUris = collectReferencedAssetUris(doc)
    if (referencedUris.size === 0) return 0

    const assetsDir = await this.root.getDirectoryHandle(FOLDER_ASSETS_DIR, { create: true })
    let writtenCount = 0

    for (const uri of referencedUris) {
      const filename = extractAssetFilename(uri)
      if (!filename) continue

      // Content-addressed immutability: skip if file already exists on disk (zero redundant cloud sync)
      // An empty file is what a failed write leaves behind.
      const existing = await getFileIfExists(assetsDir, filename)
      if (existing && existing.size > 0) continue

      const resolved = await resolveAssetBytesForPack(uri, this.assets)
      if (!resolved) continue
      await writeFileAtomic(assetsDir, filename, resolved.bytes)
      writtenCount += 1
    }

    return writtenCount
  }

  private async hydrateAssetsFromFolder(doc: StoryboardDocument): Promise<number> {
    const referencedUris = collectReferencedAssetUris(doc)
    if (referencedUris.size === 0) return 0

    let assetsDir: FsDirectoryHandleLike
    try {
      assetsDir = await this.root.getDirectoryHandle(FOLDER_ASSETS_DIR)
    } catch (err) {
      if (isNotFoundError(err)) return 0
      throw err
    }

    let hydrated = 0
    for (const uri of referencedUris) {
      if (await this.assets.has(uri)) continue
      const filename = extractAssetFilename(uri)
      if (!filename) continue
      try {
        const fileHandle = await assetsDir.getFileHandle(filename)
        const blob = await fileHandle.getFile()
        const bytes = new Uint8Array(await blob.arrayBuffer())
        const ext = filename.split('.').pop() ?? ''
        const meta = Object.values(doc.assets ?? {}).find((a) => a.uri === uri)
        const mime = meta?.mime || blob.type || extensionToMime(ext)
        await this.assets.putRawBytes(uri, bytes, mime, meta)
        hydrated += 1
      } catch (err) {
        if (!isNotFoundError(err)) throw err
      }
    }

    await hydrateDocumentAssetUrls(doc, this.assets)
    return hydrated
  }

  async readFolderDocument(): Promise<LoadedWorkspaceDocument | null> {
    const raw = await readTextFileIfExists(this.root, FOLDER_BOARD_FILENAME)
    if (!raw) return null
    const parsed = parseStoryboardDocument(raw)
    if (!parsed.ok) {
      throw new UnreadableBoardFileError(this.label, parsed.reason)
    }
    const revision = await computeDocumentRevision(raw, parsed.doc.updatedAt)
    await this.hydrateAssetsFromFolder(parsed.doc)
    return { doc: parsed.doc, revision }
  }

  /**
   * Bind an existing folder or initialize a fresh folder with `fallbackDoc`.
   * If `board.auf.json` already exists in the folder, it is loaded (without overwriting).
   */
  async openOrInitialize(fallbackDoc: StoryboardDocument): Promise<{
    mode: 'opened_existing' | 'initialized_new'
    doc: StoryboardDocument
    revision: DocumentRevision
  }> {
    const existing = await this.readFolderDocument()
    if (existing) {
      await this.writeSyncState({
        rev: existing.revision.rev,
        documentId: existing.doc.id,
        updatedAt: existing.doc.updatedAt,
      })
      return {
        mode: 'opened_existing',
        doc: existing.doc,
        revision: existing.revision,
      }
    }

    const saveRes = await this.saveProject(fallbackDoc)
    if (saveRes.status === 'saved') {
      const reloaded = await this.readFolderDocument()
      return {
        mode: 'initialized_new',
        doc: reloaded?.doc ?? fallbackDoc,
        revision: saveRes.revision,
      }
    }

    return {
      mode: 'opened_existing',
      doc: saveRes.latestRemoteDoc,
      revision: saveRes.latestRemoteRevision,
    }
  }

  async listProjects(): Promise<ProjectSummary[]> {
    const loaded = await this.readFolderDocument()
    if (!loaded) return []
    return [toProjectSummary(loaded.doc, loaded.revision.rev)]
  }

  async loadProject(_id: string): Promise<LoadedWorkspaceDocument | null> {
    return this.readFolderDocument()
  }

  async saveProject(
    doc: StoryboardDocument,
    expectedBaseRev?: string,
  ): Promise<SaveDocumentResult> {
    const extracted = await extractInlineAssetsFromDocument(doc, this.assets, {
      optimizeRaster: false,
    })
    const preparedDoc = extracted.doc
    const serialized = serializeStoryboardDocument(preparedDoc, { pretty: true })
    const nextRevision = await computeDocumentRevision(serialized, preparedDoc.updatedAt)

    // Write referenced content-addressed assets first (immutable, safe even on conflict)
    await this.syncAssetsToFolder(preparedDoc)

    // Safe LWW conflict detection against external Dropbox/iCloud/Git edits on disk
    let unreadableCopyPath: string | undefined
    const existingFile = await getFileIfExists(this.root, FOLDER_BOARD_FILENAME)
    const existingDiskRaw = await existingFile?.text()
    if (existingFile && existingDiskRaw) {
      const diskRev = await computeDocumentRevision(existingDiskRaw, Date.now())
      const syncState = await this.readSyncState()
      const baselineRev = expectedBaseRev ?? syncState?.rev
      if (diskRev.rev !== baselineRev && diskRev.rev !== nextRevision.rev) {
        const parsedDisk = parseStoryboardDocument(existingDiskRaw)
        if (parsedDisk.ok) {
          const conflictFilename = await unusedCopyFilename(this.root, 'conflict')
          const conflictTitle = `${preparedDoc.title || 'Untitled'} (Conflict Copy ${formatConflictTimestamp()})`
          const conflictDoc: StoryboardDocument = {
            ...preparedDoc,
            id: makeStoryboardId('conflict'),
            title: conflictTitle,
            updatedAt: Date.now(),
          }
          await writeFileAtomic(
            this.root,
            conflictFilename,
            serializeStoryboardDocument(conflictDoc, { pretty: true }),
          )
          await this.hydrateAssetsFromFolder(parsedDisk.doc)
          return {
            status: 'conflict_copied',
            conflictDocId: conflictDoc.id,
            conflictTitle,
            conflictPath: conflictFilename,
            latestRemoteDoc: parsedDisk.doc,
            latestRemoteRevision: diskRev,
            projects: [toProjectSummary(parsedDisk.doc, diskRev.rev)],
          }
        }
        // Keep the exact bytes: they may still be repaired by hand. If that fails, so does the save.
        unreadableCopyPath = await unusedCopyFilename(this.root, 'unreadable')
        await writeFileAtomic(
          this.root,
          unreadableCopyPath,
          new Uint8Array(await existingFile.arrayBuffer()),
        )
      }
    }

    await writeFileAtomic(this.root, FOLDER_BOARD_FILENAME, serialized)
    await this.writeSyncState({
      rev: nextRevision.rev,
      documentId: preparedDoc.id,
      updatedAt: preparedDoc.updatedAt,
    })

    return {
      status: 'saved',
      revision: nextRevision,
      projects: [toProjectSummary(preparedDoc, nextRevision.rev)],
      ...(unreadableCopyPath ? { unreadableCopyPath } : {}),
    }
  }

  async deleteProject(_id: string): Promise<ProjectSummary[]> {
    // Deleting from a bound local folder never destroys user files on disk silently.
    return this.listProjects()
  }
}
