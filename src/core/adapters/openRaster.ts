/**
 * OpenRaster (`.ora`) Layered 2D Interchange Adapter for AUF v3 (Krita · GIMP · MyPaint).
 *
 * Implements the FreeDesktop OpenRaster specification:
 *   - `mimetype`                 (uncompressed STORE, `image/openraster`)
 *   - `stack.xml`                (nested `<stack>` cut groups + `<layer>` elements)
 *   - `data/*.png`               (individual layer PNGs)
 *   - `mergedimage.png`          (optional flattened preview)
 *   - `Thumbnails/thumbnail.png` (optional thumbnail)
 *
 * Zero DOM dependencies — 100% pure TypeScript + JSZip.
 */
import JSZip from 'jszip'
import type { AdapterExportResult, AdapterFormatDescriptor } from '@/core/adapters/types'
import { aspectRatioHeightFactor, inferFormatFromDoc, projectStoryForFormat } from '@/core/formats'
import type { FrameieaFormatId, StoryboardDocument } from '@/types/storyboard'

export const OPENRASTER_ADAPTER_DESCRIPTOR: AdapterFormatDescriptor = {
  id: 'openraster',
  name: 'OpenRaster (.ora — Krita / GIMP)',
  extensions: ['.ora'],
  supportsImport: false,
  supportsExport: true,
  supportsConform: false,
  compatibleApps: ['Krita', 'GIMP', 'MyPaint', 'Scribus'],
}

export interface OraCutRenderedPngs {
  height: number
  basePng?: Uint8Array
  sketchPng?: Uint8Array
  overlaysPng?: Uint8Array
}

export interface ExportOpenRasterOptions {
  formatId?: FrameieaFormatId
  widthPx?: number
  renderedPngsByCutId?: Record<string, OraCutRenderedPngs>
  mergedPreviewPng?: Uint8Array
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Generates a FreeDesktop OpenRaster (`.ora`) layered archive.
 */
export async function exportStoryboardToOpenRaster(
  doc: StoryboardDocument,
  opts: ExportOpenRasterOptions = {},
): Promise<AdapterExportResult<Uint8Array>> {
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, formatId)
  const widthPx = opts.widthPx ?? (formatId === 'webtoon' ? 800 : 1280)
  const scaleFactor = widthPx / 800

  const zip = new JSZip()
  // OpenRaster spec: `mimetype` MUST be uncompressed (`STORE`) and written first
  zip.file('mimetype', 'image/openraster', { compression: 'STORE' })

  const stackXmlLines: string[] = []
  let cursorY = 0
  let firstPngFallback: Uint8Array | undefined

  const cutEntries: Array<{ code: string; shot: string; top: number; layersXml: string[] }> = []

  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const view = projection.cuts[i]
    const rendered = opts.renderedPngsByCutId?.[cut.id]
    const ratio = view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio
    const panelH = rendered?.height ?? Math.round(widthPx * aspectRatioHeightFactor(ratio))
    const gutter = Math.round((view?.effectiveGutterPx ?? projection.meta.defaultGutterPx) * scaleFactor)
    const code = `CUT_${String(i + 1).padStart(3, '0')}`
    const shot = cut.direction.shotSize || 'MS'

    const layersXml: string[] = []

    // OpenRaster stack order is top-to-bottom (first child renders on top)
    if (rendered?.overlaysPng && rendered.overlaysPng.byteLength > 0) {
      const path = `data/${code}_overlays.png`
      zip.file(path, rendered.overlaysPng, { compression: 'STORE' })
      layersXml.push(
        `      <layer name="${escapeXmlAttr(`${code}_Overlays`)}" src="${path}" x="0" y="${cursorY}" opacity="1.0" visibility="visible" composite-op="svg:src-over" />`,
      )
    }

    if (rendered?.sketchPng && rendered.sketchPng.byteLength > 0) {
      const path = `data/${code}_sketch.png`
      zip.file(path, rendered.sketchPng, { compression: 'STORE' })
      layersXml.push(
        `      <layer name="${escapeXmlAttr(`${code}_Rough_Sketch`)}" src="${path}" x="0" y="${cursorY}" opacity="0.85" visibility="visible" composite-op="svg:src-over" />`,
      )
    }

    if (rendered?.basePng && rendered.basePng.byteLength > 0) {
      const path = `data/${code}_visual.png`
      zip.file(path, rendered.basePng, { compression: 'STORE' })
      if (!firstPngFallback) firstPngFallback = rendered.basePng
      layersXml.push(
        `      <layer name="${escapeXmlAttr(`${code}_Visual`)}" src="${path}" x="0" y="${cursorY}" opacity="1.0" visibility="visible" composite-op="svg:src-over" />`,
      )
    }

    cutEntries.push({ code, shot, top: cursorY, layersXml })
    cursorY += panelH + gutter
  }

  const totalHeight = Math.max(100, cursorY)

  stackXmlLines.push('<?xml version="1.0" encoding="UTF-8"?>')
  stackXmlLines.push(`<image version="0.0.3" w="${widthPx}" h="${totalHeight}">`)
  stackXmlLines.push('  <stack>')
  for (const entry of cutEntries) {
    stackXmlLines.push(
      `    <stack name="${escapeXmlAttr(`${entry.code} [${entry.shot}]`)}" opacity="1.0" visibility="visible" isolation="isolate">`,
    )
    stackXmlLines.push(...entry.layersXml)
    stackXmlLines.push('    </stack>')
  }
  stackXmlLines.push('  </stack>')
  stackXmlLines.push('</image>')

  zip.file('stack.xml', `${stackXmlLines.join('\n')}\n`, { compression: 'DEFLATE' })

  const preview = opts.mergedPreviewPng ?? firstPngFallback
  if (preview && preview.byteLength > 0) {
    zip.file('mergedimage.png', preview, { compression: 'STORE' })
    zip.file('Thumbnails/thumbnail.png', preview, { compression: 'STORE' })
  }

  const bytes = await zip.generateAsync({ type: 'uint8array' })

  return {
    ok: true,
    output: bytes,
    mimeType: 'image/openraster',
    suggestedExtension: '.ora',
    report: {
      adapterId: 'openraster',
      targetLabel: OPENRASTER_ADAPTER_DESCRIPTOR.name,
      direction: 'export',
      losslessFields: [
        'cuts -> OpenRaster <stack> layer groups',
        'visuals.sketch -> separate transparent Rough_Sketch PNG layer',
        'visuals.overlays -> separate Overlays PNG layer',
      ],
      approximatedFields: ['text overlays rasterized (OpenRaster has no standard editable text layer)'],
      droppedFields: ['direction.durationMs / animatic timing', 'inactive visual takes'],
      diagnostics: [],
    },
  }
}
