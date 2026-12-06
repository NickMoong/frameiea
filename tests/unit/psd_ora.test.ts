import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { exportStoryboardToOpenRaster } from '@/core/adapters/openRaster'
import { exportStoryboardToPsd, inspectPsdBytes } from '@/core/adapters/psd'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'

const TINY_PNG_BYTES = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
  0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 248, 207, 192, 80, 15, 0, 4,
  133, 1, 128, 132, 169, 140, 33, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
])

describe('Layered PSD (.psd/.psb) & OpenRaster (.ora) 2D Drawing Adapters', () => {
  it('generates a valid multi-layer PSD with 8BPS header, Cut Folders, Rough_Sketch layer, and editable PSD Text Layers', () => {
    const doc = createEmptyStoryboard('proj_psd', {
      title: 'Webtoon Conti Episode 1',
      preset: 'webtoon',
      defaultAspectRatio: 'webtoon',
      activeFormat: 'webtoon',
    })
    doc.cuts = [
      createEmptyCut(0, {
        id: 'cut_1',
        direction: { shotSize: 'EWS' },
        narrative: { action: 'Rainy alley', dialogue: 'You are late.' },
        visuals: {
          candidates: [],
          overlays: [{ id: 'ov_1', type: 'speech_bubble', x: 60, y: 25, text: 'You are late.' }],
        },
      }),
      createEmptyCut(1, {
        id: 'cut_2',
        direction: { shotSize: 'CU' },
        narrative: { action: 'Sharp eyes under umbrella.', dialogue: 'Not this time.' },
      }),
    ]

    const dummyRgba = new Uint8ClampedArray(800 * 10 * 4)
    dummyRgba.fill(200)

    const res = exportStoryboardToPsd(doc, {
      formatId: 'webtoon',
      widthPx: 800,
      renderedLayersByCutId: {
        cut_1: {
          width: 800,
          height: 10,
          baseImageData: { width: 800, height: 10, data: dummyRgba },
          sketchImageData: { width: 800, height: 10, data: dummyRgba },
          overlaysImageData: { width: 800, height: 10, data: dummyRgba },
        },
      },
    })

    expect(res.ok).toBe(true)
    expect(res.suggestedExtension).toBe('.psd')
    // Photoshop PSD magic signature: '8BPS'
    expect(new TextDecoder().decode(res.output.subarray(0, 4))).toBe('8BPS')

    const summary = inspectPsdBytes(res.output)
    expect(summary.width).toBe(800)
    expect(summary.topLevelNames).toContain('Canvas_Background')
    expect(summary.topLevelNames).toContain('CUT_001 [EWS]')
    expect(summary.topLevelNames).toContain('CUT_002 [CU]')
    expect(summary.textContents.some((t) => t.includes('You are late.'))).toBe(true)
    expect(summary.textContents.some((t) => t.includes('Not this time.'))).toBe(true)
    expect(summary.layerCount).toBeGreaterThanOrEqual(8)
  })

  it('automatically upgrades massive vertical webtoons (>30,000px) to PSB Large Document Format', () => {
    const doc = createEmptyStoryboard('proj_psb', {
      preset: 'webtoon',
      defaultAspectRatio: 'webtoon',
      activeFormat: 'webtoon',
    })
    doc.cuts = Array.from({ length: 30 }, (_, idx) =>
      createEmptyCut(idx, {
        id: `cut_${idx}`,
        narrative: { action: `Beat ${idx + 1}` },
      }),
    )

    const res = exportStoryboardToPsd(doc, { formatId: 'webtoon', widthPx: 800 })
    expect(res.ok).toBe(true)
    expect(res.suggestedExtension).toBe('.psb')
    expect(res.report.diagnostics.some((d) => d.code === 'psd_large_format_psb')).toBe(true)
  })

  it('generates a FreeDesktop OpenRaster (.ora) archive with mimetype, stack.xml, and separated PNG layers', async () => {
    const doc = createEmptyStoryboard('proj_ora', {
      title: 'Krita Storyboard',
      preset: 'webtoon',
      activeFormat: 'webtoon',
    })
    doc.cuts = [
      createEmptyCut(0, { id: 'cut_ora_1', direction: { shotSize: 'WS' } }),
      createEmptyCut(1, { id: 'cut_ora_2', direction: { shotSize: 'CU' } }),
    ]

    const res = await exportStoryboardToOpenRaster(doc, {
      formatId: 'webtoon',
      widthPx: 800,
      renderedPngsByCutId: {
        cut_ora_1: {
          height: 1067,
          basePng: TINY_PNG_BYTES,
          sketchPng: TINY_PNG_BYTES,
          overlaysPng: TINY_PNG_BYTES,
        },
        cut_ora_2: {
          height: 1067,
          basePng: TINY_PNG_BYTES,
        },
      },
    })

    expect(res.ok).toBe(true)
    expect(res.suggestedExtension).toBe('.ora')

    const zip = await JSZip.loadAsync(res.output)
    expect(await zip.file('mimetype')?.async('string')).toBe('image/openraster')
    const stackXml = await zip.file('stack.xml')?.async('string')
    expect(stackXml).toContain('<image version="0.0.3"')
    expect(stackXml).toContain('CUT_001 [WS]')
    expect(stackXml).toContain('data/CUT_001_sketch.png')
    expect(stackXml).toContain('data/CUT_001_overlays.png')
    expect(zip.file('data/CUT_001_visual.png')).not.toBeNull()
    expect(zip.file('data/CUT_001_sketch.png')).not.toBeNull()
    expect(zip.file('mergedimage.png')).not.toBeNull()
    expect(zip.file('Thumbnails/thumbnail.png')).not.toBeNull()
  })
})
