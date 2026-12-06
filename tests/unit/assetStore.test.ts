import { describe, expect, it } from 'vitest'
import {
  extractInlineAssetsFromDocument,
  IndexedDBAssetStore,
  materializeDocumentWithDataUrls,
  resolveAssetBytesForPack,
  type AssetKvBackend,
} from '@/adapters/assetStore'
import { packAufArchive, unpackAufArchive } from '@/core/archive'
import { opAddAudioClip } from '@/core/ops'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'

function createMemoryAssetKv(): AssetKvBackend {
  const map = new Map<string, unknown>()
  return {
    get: async <T>(key: string) => map.get(key) as T | undefined,
    set: async (key: string, value: unknown) => {
      map.set(key, value)
    },
    del: async (key: string) => {
      map.delete(key)
    },
    keys: async () => [...map.keys()],
  }
}

const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const SAMPLE_MP3_DATA_URL = 'data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA'

describe('IndexedDBAssetStore (content-addressed blobs & .aufz integration)', () => {
  it('deduplicates identical blobs by SHA-256 and garbage-collects unreferenced blobs', async () => {
    const store = new IndexedDBAssetStore(createMemoryAssetKv())
    const blobA = new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'image/png' })
    const blobB = new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'image/png' })
    const blobC = new Blob([new Uint8Array([9, 8, 7, 6])], { type: 'audio/mpeg' })

    const h1 = await store.putBlob(blobA, { optimizeRaster: false })
    const h2 = await store.putBlob(blobB, { optimizeRaster: false })
    const h3 = await store.putBlob(blobC, { optimizeRaster: false })

    expect(h1.asset.sha256).toBe(h2.asset.sha256)
    expect(h1.asset.uri).toBe(h2.asset.uri)
    expect(h1.asset.uri.startsWith('auf-asset://assets/')).toBe(true)
    expect(h3.asset.kind).toBe('audio')

    expect(await store.has(h1.asset.uri)).toBe(true)
    expect(await store.has(h3.asset.uri)).toBe(true)

    // Keep only h1, GC h3
    const deleted = await store.gcUnreferenced(new Set([h1.asset.uri]))
    expect(deleted).toBe(1)
    expect(await store.has(h1.asset.uri)).toBe(true)
    expect(await store.has(h3.asset.uri)).toBe(false)
  })

  it('extracts legacy inline data: images & audio into AssetStore and materializes back losslessly', async () => {
    const store = new IndexedDBAssetStore(createMemoryAssetKv())
    const base = createEmptyStoryboard('proj-extract', { title: 'Inline Migration' })
    const c1 = createEmptyCut(0, {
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
    })
    const { doc: withAudio } = opAddAudioClip(
      { ...base, cuts: [c1] },
      'music',
      { name: 'theme.mp3', uri: SAMPLE_MP3_DATA_URL, startMs: 0, durationMs: 3000 },
    )

    const { doc: extracted, extractedCount, savedBytes } = await extractInlineAssetsFromDocument(
      withAudio,
      store,
      { optimizeRaster: false },
    )

    expect(extractedCount).toBe(2)
    expect(savedBytes).toBeGreaterThan(0)
    expect(extracted.cuts[0].visuals.candidates[0].url.startsWith('auf-asset://assets/')).toBe(true)
    expect(extracted.audioTracks?.[0].clips[0].uri?.startsWith('auf-asset://assets/')).toBe(true)

    // Materialize back to portable data: URLs (for standalone .auf.json export)
    const portable = await materializeDocumentWithDataUrls(extracted, store)
    expect(portable.cuts[0].visuals.candidates[0].url).toBe(SAMPLE_PNG_DATA_URL)
    expect(portable.audioTracks?.[0].clips[0].uri).toBe(SAMPLE_MP3_DATA_URL)
  })

  it('packs and unpacks .aufz archives seamlessly when assets live in AssetStore (images + audio)', async () => {
    const storeA = new IndexedDBAssetStore(createMemoryAssetKv())
    const base = createEmptyStoryboard('proj-aufz-assets', { title: 'Asset Archive' })
    const c1 = createEmptyCut(0, {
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
    })
    const { doc: withAudio } = opAddAudioClip(
      { ...base, cuts: [c1] },
      'music',
      { name: 'bgm.mp3', uri: SAMPLE_MP3_DATA_URL, startMs: 0, durationMs: 2500 },
    )
    const { doc: assetDoc } = await extractInlineAssetsFromDocument(withAudio, storeA, {
      optimizeRaster: false,
    })

    const packed = await packAufArchive(assetDoc, {
      resolveAssetBytes: (uri) => resolveAssetBytesForPack(uri, storeA),
    })
    expect(packed.manifest.assetCount).toBe(2)
    expect(packed.manifest.featureFlags).toContain('audioTracks')

    // Unpack into a brand-new empty AssetStore without inflating Base64 into JSON
    const storeB = new IndexedDBAssetStore(createMemoryAssetKv())
    const unpacked = await unpackAufArchive(packed.bytes, {
      storeAssetBytes: async (uri, bytes, mime) => {
        const handle = await storeB.putRawBytes(uri, bytes, mime)
        return handle.asset.uri
      },
    })

    expect(unpacked.ok).toBe(true)
    if (unpacked.ok) {
      expect(unpacked.restoredAssetsCount).toBe(2)
      const imgUri = unpacked.doc.cuts[0].visuals.candidates[0].url
      const audioUri = unpacked.doc.audioTracks?.[0].clips[0].uri ?? ''
      expect(imgUri.startsWith('auf-asset://')).toBe(true)
      expect(audioUri.startsWith('auf-asset://')).toBe(true)
      expect(await storeB.has(imgUri)).toBe(true)
      expect(await storeB.has(audioUri)).toBe(true)
    }
  })
})
