import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import {
  AUF_ASSET_URI_PREFIX,
  AUFZ_MANIFEST_VERSION,
  isZipBytes,
  packAufArchive,
  unpackAufArchive,
} from '@/core/archive'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const SECOND_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

describe('.aufz Dual Packager (src/core/archive.ts)', () => {
  it('packs inline data-URL images into deduplicated ZIP assets, populates C2PA provenance, and unpacks losslessly', async () => {
    const doc = createEmptyStoryboard('proj_aufz', {
      title: 'Neon Rooftop Archive',
      preset: 'standard',
      defaultAspectRatio: '16:9',
      activeFormat: 'film',
      styleBible: { visualStyle: '35mm neon noir' },
    })

    doc.cuts = [
      createEmptyCut(0, {
        id: 'cut_a',
        narrative: { action: 'Rain on glass.' },
        visuals: {
          candidates: [
            {
              id: 'cand_1',
              kind: 'image',
              url: TINY_PNG_DATA_URL,
              source: 'local_ai',
              createdAt: 1700000000000,
              promptUsed: 'rain on neon glass',
              seed: 42,
              adapterId: 'comfyui/wan-2.1',
            },
            {
              id: 'cand_2',
              kind: 'image',
              url: SECOND_PNG_DATA_URL,
              source: 'upload',
              createdAt: 1700000001000,
            },
          ],
          activeCandidateId: 'cand_1',
          overlays: [{ id: 'ov_1', type: 'subtitle', x: 50, y: 85, text: 'Opening' }],
        },
      }),
      // Duplicate image binary reused in cut 2 -> must deduplicate!
      createEmptyCut(1, {
        id: 'cut_b',
        narrative: { action: 'Same frame reused.' },
        visuals: {
          candidates: [
            {
              id: 'cand_3',
              kind: 'image',
              url: TINY_PNG_DATA_URL,
              source: 'local_ai',
              createdAt: 1700000002000,
            },
          ],
          activeCandidateId: 'cand_3',
          overlays: [],
        },
      }),
    ]

    const packed = await packAufArchive(doc)
    expect(isZipBytes(packed.bytes)).toBe(true)
    expect(packed.manifest.manifestVersion).toBe(AUFZ_MANIFEST_VERSION)
    expect(packed.manifest.assetCount).toBe(2)
    expect(packed.extractedAssetsCount).toBe(2)
    expect(packed.deduplicatedAssetsCount).toBe(1)
    expect(packed.manifest.featureFlags).toContain('assets')
    expect(packed.manifest.featureFlags).toContain('overlays')
    expect(packed.manifest.featureFlags).toContain('styleBible')

    // Verify board.auf.json inside archive contains clean auf-asset:// URIs (no inline base64!)
    const boardInside = JSON.parse(packed.boardJson)
    expect(boardInside.formatVersion).toBe(3)
    expect(boardInside.cuts[0].visuals.candidates[0].url.startsWith(AUF_ASSET_URI_PREFIX)).toBe(true)
    expect(boardInside.cuts[0].visuals.candidates[0].assetId).toBe(
      boardInside.cuts[1].visuals.candidates[0].assetId,
    )
    const firstAssetId = boardInside.cuts[0].visuals.candidates[0].assetId as string
    expect(boardInside.assets[firstAssetId].provenance.origin).toBe('ai_generated')
    expect(boardInside.assets[firstAssetId].provenance.c2paDigitalSourceType).toBe(
      'trainedAlgorithmicMedia',
    )

    // Verify ZIP entries directly
    const zip = await JSZip.loadAsync(packed.bytes)
    expect(zip.file('manifest.json')).not.toBeNull()
    expect(zip.file('board.auf.json')).not.toBeNull()
    const relPath = boardInside.assets[firstAssetId].uri.replace(AUF_ASSET_URI_PREFIX, '')
    expect(zip.file(relPath)).not.toBeNull()

    // Unpack round-trip restores working data: URLs while preserving asset registry
    const unpacked = await unpackAufArchive(packed.bytes)
    expect(unpacked.ok).toBe(true)
    if (!unpacked.ok) return
    expect(unpacked.restoredAssetsCount).toBe(2)
    expect(unpacked.warnings).toEqual([])
    expect(unpacked.doc.title).toBe('Neon Rooftop Archive')
    expect(unpacked.doc.cuts[0].visuals.candidates[0].url).toBe(TINY_PNG_DATA_URL)
    expect(unpacked.doc.cuts[0].visuals.candidates[1].url).toBe(SECOND_PNG_DATA_URL)
    expect(unpacked.doc.cuts[1].visuals.candidates[0].url).toBe(TINY_PNG_DATA_URL)
    expect(unpacked.doc.assets?.[firstAssetId].sha256).toBeTruthy()
  })

  it('rejects non-ZIP bytes and archives missing board.auf.json without throwing', async () => {
    const notZip = await unpackAufArchive(new TextEncoder().encode('hello world'))
    expect(notZip.ok).toBe(false)

    const emptyZip = await new JSZip().file('readme.txt', 'wrong').generateAsync({ type: 'uint8array' })
    const missingBoard = await unpackAufArchive(emptyZip)
    expect(missingBoard.ok).toBe(false)
    if (!missingBoard.ok) {
      expect(missingBoard.reason).toContain('board.auf.json')
    }
  })
})
