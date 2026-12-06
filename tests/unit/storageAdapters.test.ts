import { describe, expect, it } from 'vitest'
import { IndexedDBAssetStore, type AssetKvBackend } from '@/adapters/assetStore'
import {
  FileSystemWorkspaceAdapter,
  FOLDER_ASSETS_DIR,
  FOLDER_BOARD_FILENAME,
  FOLDER_META_DIR,
  FOLDER_SYNC_STATE_FILE,
  type FsDirectoryHandleLike,
  type FsFileHandleLike,
} from '@/adapters/fileSystemWorkspace'
import {
  IndexedDBWorkspaceAdapter,
  LEGACY_DOC_KEY,
  type WorkspaceKvBackend,
} from '@/adapters/indexedDbWorkspace'
import { createEmptyCut, createEmptyStoryboard, serializeStoryboardDocument } from '@/core/schema'

function createMemoryKv(): AssetKvBackend & WorkspaceKvBackend & { rawMap: Map<string, unknown> } {
  const rawMap = new Map<string, unknown>()
  return {
    rawMap,
    get: async <T>(key: string) => rawMap.get(key) as T | undefined,
    set: async (key: string, value: unknown) => {
      rawMap.set(key, value)
    },
    del: async (key: string) => {
      rawMap.delete(key)
    },
    keys: async () => [...rawMap.keys()],
  }
}

interface MockDirNode {
  kind: 'directory'
  name: string
  files: Map<string, Uint8Array>
  dirs: Map<string, MockDirNode>
  writeCounts: Map<string, number>
}

function createNotFoundError(name: string): Error {
  const err = new Error(`Not found: ${name}`)
  err.name = 'NotFoundError'
  return err
}

function createMockDirectory(name: string): {
  handle: FsDirectoryHandleLike
  node: MockDirNode
} {
  const makeNode = (dirName: string): MockDirNode => ({
    kind: 'directory',
    name: dirName,
    files: new Map(),
    dirs: new Map(),
    writeCounts: new Map(),
  })

  const wrapDir = (node: MockDirNode): FsDirectoryHandleLike => ({
    kind: 'directory',
    name: node.name,
    async getFileHandle(fileName, options) {
      if (!node.files.has(fileName)) {
        if (!options?.create) throw createNotFoundError(fileName)
        node.files.set(fileName, new Uint8Array())
      }
      const handle: FsFileHandleLike = {
        kind: 'file',
        name: fileName,
        async getFile() {
          const data = node.files.get(fileName) ?? new Uint8Array()
          const blob = new Blob([data as BlobPart])
          return Object.assign(blob, {
            text: async () => new TextDecoder().decode(data),
            arrayBuffer: async () => data.slice().buffer,
          })
        },
        async createWritable() {
          const chunks: Uint8Array[] = []
          return {
            async write(data) {
              if (typeof data === 'string') {
                chunks.push(new TextEncoder().encode(data))
              } else if (data instanceof Uint8Array) {
                chunks.push(new Uint8Array(data))
              } else if (data instanceof ArrayBuffer) {
                chunks.push(new Uint8Array(data))
              } else {
                chunks.push(new Uint8Array(await data.arrayBuffer()))
              }
            },
            async close() {
              const total = chunks.reduce((s, c) => s + c.byteLength, 0)
              const merged = new Uint8Array(total)
              let offset = 0
              for (const c of chunks) {
                merged.set(c, offset)
                offset += c.byteLength
              }
              node.files.set(fileName, merged)
              node.writeCounts.set(fileName, (node.writeCounts.get(fileName) ?? 0) + 1)
            },
          }
        },
      }
      return handle
    },
    async getDirectoryHandle(dirName, options) {
      let child = node.dirs.get(dirName)
      if (!child) {
        if (!options?.create) throw createNotFoundError(dirName)
        child = makeNode(dirName)
        node.dirs.set(dirName, child)
      }
      return wrapDir(child)
    },
  })

  const root = makeNode(name)
  return { handle: wrapDir(root), node: root }
}

const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

describe('IndexedDBWorkspaceAdapter', () => {
  it('saves without duplicating LEGACY_DOC_KEY and extracts inline images into AssetStore', async () => {
    const kv = createMemoryKv()
    const assets = new IndexedDBAssetStore(kv)
    const workspace = new IndexedDBWorkspaceAdapter(kv, assets)

    const doc = createEmptyStoryboard('proj-1', { title: 'Episode 1' })
    doc.cuts = [
      createEmptyCut(0, {
        visuals: {
          candidates: [
            {
              id: 'cand-1',
              kind: 'image',
              url: SAMPLE_PNG_DATA_URL,
              source: 'upload',
              createdAt: 1,
            },
          ],
          overlays: [],
        },
      }),
    ]

    const saved = await workspace.saveProject(doc)
    expect(saved.status).toBe('saved')
    expect(kv.rawMap.has(LEGACY_DOC_KEY)).toBe(false)

    const loaded = await workspace.loadProject(doc.id)
    expect(loaded).not.toBeNull()
    expect(loaded?.doc.cuts[0].visuals.candidates[0].url.startsWith('auf-asset://assets/')).toBe(
      true,
    )
  })

  it('protects against stale-tab overwrites via Safe LWW conflict copy', async () => {
    const kv = createMemoryKv()
    const assets = new IndexedDBAssetStore(kv)
    const workspace = new IndexedDBWorkspaceAdapter(kv, assets)

    const doc = createEmptyStoryboard('proj-lww', { title: 'Shared Draft' })
    const res1 = await workspace.saveProject(doc)
    expect(res1.status).toBe('saved')
    if (res1.status !== 'saved') return

    // Tab B saves a newer edit
    const tabBDoc = { ...doc, title: 'Shared Draft — Tab B', updatedAt: doc.updatedAt + 1000 }
    const res2 = await workspace.saveProject(tabBDoc, res1.revision.rev)
    expect(res2.status).toBe('saved')

    // Tab A still holds stale rev from res1 and attempts to save
    const tabADoc = { ...doc, title: 'Shared Draft — Tab A', updatedAt: doc.updatedAt + 2000 }
    const resConflict = await workspace.saveProject(tabADoc, res1.revision.rev)
    expect(resConflict.status).toBe('conflict_copied')
    if (resConflict.status === 'conflict_copied') {
      expect(resConflict.latestRemoteDoc.title).toBe('Shared Draft — Tab B')
      expect(resConflict.conflictTitle).toContain('Conflict Copy')
      // Both remote original and conflict copy exist intact
      const remoteReload = await workspace.loadProject(doc.id)
      const conflictReload = await workspace.loadProject(resConflict.conflictDocId)
      expect(remoteReload?.doc.title).toBe('Shared Draft — Tab B')
      expect(conflictReload?.doc.title).toContain('Shared Draft — Tab A')
    }
  })

  it('migrates legacy v1 LEGACY_DOC_KEY once and deletes the legacy key', async () => {
    const kv = createMemoryKv()
    const assets = new IndexedDBAssetStore(kv)
    const workspace = new IndexedDBWorkspaceAdapter(kv, assets)

    const legacyDoc = createEmptyStoryboard('legacy-1', { title: 'Legacy Board' })
    await kv.set(LEGACY_DOC_KEY, serializeStoryboardDocument(legacyDoc))

    const initial = await workspace.loadInitialWorkspace()
    expect(initial.activeDoc?.title).toBe('Legacy Board')
    expect(initial.projects).toHaveLength(1)
    expect(kv.rawMap.has(LEGACY_DOC_KEY)).toBe(false)
  })
})

describe('FileSystemWorkspaceAdapter (Unpacked Folder + Safe LWW)', () => {
  it('writes unpacked board.auf.json + deduplicated assets/ + sync-state.json without rewriting immutable assets', async () => {
    const kv = createMemoryKv()
    const assets = new IndexedDBAssetStore(kv)
    const { handle, node } = createMockDirectory('my-webtoon-ep01')
    const fsAdapter = new FileSystemWorkspaceAdapter(handle, assets)

    const doc = createEmptyStoryboard('fs-doc-1', { title: 'Webtoon Ep 1' })
    doc.cuts = [
      createEmptyCut(0, {
        visuals: {
          candidates: [
            {
              id: 'cand-img',
              kind: 'image',
              url: SAMPLE_PNG_DATA_URL,
              source: 'upload',
              createdAt: 1,
            },
          ],
          overlays: [],
        },
      }),
    ]

    const init = await fsAdapter.openOrInitialize(doc)
    expect(init.mode).toBe('initialized_new')
    expect(node.files.has(FOLDER_BOARD_FILENAME)).toBe(true)
    expect(node.dirs.get(FOLDER_META_DIR)?.files.has(FOLDER_SYNC_STATE_FILE)).toBe(true)

    const assetsDir = node.dirs.get(FOLDER_ASSETS_DIR)!
    expect(assetsDir.files.size).toBe(1)
    const assetFilename = [...assetsDir.files.keys()][0]
    expect(assetsDir.writeCounts.get(assetFilename)).toBe(1)

    // Edit text and save again — immutable asset file must NOT be rewritten
    const updatedDoc = { ...init.doc, title: 'Webtoon Ep 1 (Revised)', updatedAt: Date.now() + 500 }
    const save2 = await fsAdapter.saveProject(updatedDoc, init.revision.rev)
    expect(save2.status).toBe('saved')
    expect(assetsDir.writeCounts.get(assetFilename)).toBe(1)

    // Hydrate into a fresh browser AssetStore when opening the same folder on another machine
    const freshAssets = new IndexedDBAssetStore(createMemoryKv())
    const fsAdapterOnSecondPc = new FileSystemWorkspaceAdapter(handle, freshAssets)
    const reopened = await fsAdapterOnSecondPc.openOrInitialize(createEmptyStoryboard('ignored'))
    expect(reopened.mode).toBe('opened_existing')
    expect(reopened.doc.title).toBe('Webtoon Ep 1 (Revised)')
    const restoredUri = reopened.doc.cuts[0].visuals.candidates[0].url
    expect(await freshAssets.has(restoredUri)).toBe(true)
  })

  it('writes board.conflict-*.auf.json instead of overwriting external Dropbox/iCloud edits', async () => {
    const kv = createMemoryKv()
    const assets = new IndexedDBAssetStore(kv)
    const { handle, node } = createMockDirectory('dropbox-sync-folder')
    const fsAdapter = new FileSystemWorkspaceAdapter(handle, assets)

    const doc = createEmptyStoryboard('fs-sync-1', { title: 'Original' })
    const init = await fsAdapter.openOrInitialize(doc)

    // Simulate external sync (another PC modified board.auf.json on disk)
    const externalDoc = { ...init.doc, title: 'Edited on iPad via iCloud', updatedAt: Date.now() + 1000 }
    node.files.set(
      FOLDER_BOARD_FILENAME,
      new TextEncoder().encode(serializeStoryboardDocument(externalDoc, { pretty: true })),
    )

    // Browser attempts to save stale revision
    const localEdit = { ...init.doc, title: 'Edited on Desktop', updatedAt: Date.now() + 2000 }
    const res = await fsAdapter.saveProject(localEdit, init.revision.rev)
    expect(res.status).toBe('conflict_copied')
    if (res.status === 'conflict_copied') {
      expect(res.conflictPath).toMatch(/^board\.conflict-.*\.auf\.json$/)
      expect(node.files.has(res.conflictPath!)).toBe(true)
      expect(res.latestRemoteDoc.title).toBe('Edited on iPad via iCloud')
      // Original synced file on disk was NOT overwritten
      const diskBoardText = new TextDecoder().decode(node.files.get(FOLDER_BOARD_FILENAME)!)
      expect(diskBoardText).toContain('Edited on iPad via iCloud')
    }
  })
})
