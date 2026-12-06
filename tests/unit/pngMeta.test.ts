import { describe, expect, it } from 'vitest'
import {
  PNG_META_KEYWORD,
  embedStoryboardInPngBytes,
  extractPngTextChunk,
  extractStoryboardFromPngBytes,
  injectPngTextChunk,
  isPngBytes,
} from '@/core/pngMeta'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'

// Minimal valid 1x1 transparent PNG (67 bytes)
const MINIMAL_1X1_PNG = Uint8Array.from([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
  0, 0, 31, 21, 196, 137, 0, 0, 0, 10, 73, 68, 65, 84, 120, 156, 99, 0, 1, 0, 0, 5, 0, 1, 13, 10,
  45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
])

describe('pngMeta (ComfyUI-style PNG-in-AUF remix metadata)', () => {
  it('detects valid PNG signatures and rejects non-PNG buffers', () => {
    expect(isPngBytes(MINIMAL_1X1_PNG)).toBe(true)
    expect(isPngBytes(new Uint8Array([1, 2, 3, 4]))).toBe(false)
    expect(extractPngTextChunk(new Uint8Array([0, 1, 2]), PNG_META_KEYWORD)).toBeNull()
  })

  it('injects and replaces tEXt chunks cleanly right before IEND without duplication', () => {
    const first = injectPngTextChunk(MINIMAL_1X1_PNG, 'frameiea_test', 'hello-world')
    expect(isPngBytes(first)).toBe(true)
    expect(extractPngTextChunk(first, 'frameiea_test')).toBe('hello-world')

    const replaced = injectPngTextChunk(first, 'frameiea_test', 'updated-value')
    expect(extractPngTextChunk(replaced, 'frameiea_test')).toBe('updated-value')
    // Replacing must not bloat with duplicate old chunks
    expect(replaced.length).toBeLessThanOrEqual(first.length + 10)

    // Must still terminate with standard IEND chunk
    const tail = replaced.subarray(replaced.length - 12)
    expect(Array.from(tail)).toEqual([0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130])
  })

  it('embeds and extracts a full multilingual AUF v2 storyboard inside PNG bytes', async () => {
    const base = createEmptyStoryboard('sb_png_test', {
      title: '네온 옥상 추격전 · Neon Rooftop',
      activeFormat: 'shorts',
      defaultAspectRatio: '9:16',
      styleBible: {
        visualStyle: 'Cyberpunk rain neon, 35mm anamorphic',
        negativePrompt: 'watermark, extra fingers',
        genre: 'Sci-Fi',
      },
    })
    const doc = {
      ...base,
      cuts: [
        createEmptyCut(0, {
          narrative: {
            act: 'intro',
            action: '빗방울이 바이저에 떨어지며 카운트다운이 시작된다.',
            dialogue: '10초 남았다!',
            narration: '最後の列車が出る前に。',
            sfx: '삐—',
            caption: '10 SECONDS',
          },
          direction: {
            shotSize: 'CU',
            cameraMove: 'Push In',
            durationMs: 2400,
          },
          visuals: {
            candidates: [
              {
                id: 'cand_local',
                kind: 'image' as const,
                url: 'data:image/png;base64,HUGE_INLINE_IMAGE',
                source: 'upload' as const,
                createdAt: 1700000000000,
              },
            ],
            activeCandidateId: 'cand_local',
            overlays: [],
          },
        }),
      ],
    }

    const remixPng = await embedStoryboardInPngBytes(MINIMAL_1X1_PNG, doc)
    expect(isPngBytes(remixPng)).toBe(true)
    expect(remixPng.length).toBeGreaterThan(MINIMAL_1X1_PNG.length)

    const extracted = await extractStoryboardFromPngBytes(remixPng)
    expect(extracted).not.toBeNull()
    expect(extracted?.title).toBe('네온 옥상 추격전 · Neon Rooftop')
    expect(extracted?.activeFormat).toBe('shorts')
    expect(extracted?.styleBible?.visualStyle).toBe('Cyberpunk rain neon, 35mm anamorphic')
    expect(extracted?.cuts).toHaveLength(1)
    expect(extracted?.cuts[0].narrative.dialogue).toBe('10초 남았다!')
    expect(extracted?.cuts[0].narrative.narration).toBe('最後の列車が出る前に。')
    // Heavy data: URIs are stripped so PNG metadata stays lightweight
    expect(extracted?.cuts[0].visuals.candidates).toHaveLength(0)
  })

  it('returns null cleanly for regular PNGs without Frameiea metadata', async () => {
    const res = await extractStoryboardFromPngBytes(MINIMAL_1X1_PNG)
    expect(res).toBeNull()
  })
})
