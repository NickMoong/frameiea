/**
 * Layered PSD / PSB Adapter for AUF v3 (Clip Studio Paint · Adobe Photoshop · Procreate).
 *
 * Uses `ag-psd` with pure `imageData` pixel buffers (zero DOM requirement in core!) so it runs
 * identically in browsers, Node CLI, and Vitest.
 *
 * Layer hierarchy per cut (inside each `CUT_001` folder):
 *   - `Text_...`           Editable PSD Text Layers for speech bubbles / dialogue / narration
 *   - `Overlays_Bubbles`   Transparent rasterized speech bubbles & callouts (when supplied)
 *   - `Rough_Sketch`       Transparent rough sketch / framing stamps (ideal for CSP Blue Draft Layer)
 *   - `Panel_Visual`       Base reference image or Story-First beat card
 */
import { readPsd, writePsdUint8Array, type Layer, type Psd } from 'ag-psd'
import type {
  AdapterDiagnostic,
  AdapterExportResult,
  AdapterFormatDescriptor,
} from '@/core/adapters/types'
import { stripOuterDialogueQuotes } from '@/core/dialogue'
import { aspectRatioHeightFactor, inferFormatFromDoc, projectStoryForFormat } from '@/core/formats'
import type { FrameieaFormatId, StoryboardCut, StoryboardDocument } from '@/types/storyboard'

export const PSD_ADAPTER_DESCRIPTOR: AdapterFormatDescriptor = {
  id: 'psd',
  name: 'Layered PSD (.psd — Clip Studio / Photoshop)',
  extensions: ['.psd', '.psb'],
  supportsImport: false,
  supportsExport: true,
  supportsConform: false,
  compatibleApps: ['Clip Studio Paint', 'Adobe Photoshop', 'Procreate', 'Krita', 'Affinity Photo'],
}

export interface PsdPixelData {
  width: number
  height: number
  data: Uint8ClampedArray
}

export interface PsdCutRenderedLayers {
  width: number
  height: number
  baseImageData?: PsdPixelData
  sketchImageData?: PsdPixelData
  overlaysImageData?: PsdPixelData
}

export interface ExportPsdOptions {
  formatId?: FrameieaFormatId
  /** Base strip width in pixels (default 800 for webtoon, 1280 for film/shorts). */
  widthPx?: number
  /** Pre-rendered RGBA layers per cut ID (provided by browser canvas renderer). */
  renderedLayersByCutId?: Record<string, PsdCutRenderedLayers>
}

function makeSolidPixelData(
  width: number,
  height: number,
  rgba: [number, number, number, number],
): PsdPixelData {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgba[0]
    data[i + 1] = rgba[1]
    data[i + 2] = rgba[2]
    data[i + 3] = rgba[3]
  }
  return { width, height, data }
}

function buildEditableTextLayersForCut(
  cut: StoryboardCut,
  cutOffsetY: number,
  panelWidth: number,
  panelHeight: number,
  darkBg: boolean,
): Layer[] {
  const layers: Layer[] = []
  const textColor = darkBg ? { r: 244, g: 244, b: 245 } : { r: 24, g: 24, b: 27 }
  const fontSize = Math.max(18, Math.round(panelWidth * 0.032))

  // 1. Overlays with text become individually positioned editable PSD Text Layers
  cut.visuals.overlays.forEach((ov, ovIdx) => {
    const text = ov.text?.trim()
    if (!text) return
    const left = Math.round((Math.max(5, Math.min(90, ov.x)) / 100) * panelWidth)
    const top = cutOffsetY + Math.round((Math.max(5, Math.min(92, ov.y)) / 100) * panelHeight)
    layers.push({
      name: `Text_${ov.type}_${ovIdx + 1}`,
      left,
      top,
      text: {
        text,
        transform: [1, 0, 0, 1, left, top],
        style: {
          fontSize,
          fillColor: textColor,
        },
      },
    })
  })

  // 2. If no overlays exist, still export Story-First narrative Dialogue/Action as editable text layers
  if (layers.length === 0) {
    const cleanDial = stripOuterDialogueQuotes(cut.narrative.dialogue)
    const action = cut.narrative.action.trim()
    const narration = cut.narrative.narration.trim()
    const storyLines = [
      cleanDial ? `"${cleanDial}"` : '',
      narration,
      action,
    ].filter(Boolean)

    if (storyLines.length > 0) {
      const left = Math.round(panelWidth * 0.08)
      const top = cutOffsetY + Math.round(panelHeight * 0.14)
      layers.push({
        name: 'Text_Story_Beat',
        left,
        top,
        text: {
          text: storyLines.join('\n'),
          transform: [1, 0, 0, 1, left, top],
          style: {
            fontSize,
            fillColor: textColor,
          },
        },
      })
    }
  }

  return layers
}

/**
 * Exports a multi-layer PSD/PSB binary (`Uint8Array`) with per-cut layer folders,
 * separated base visual / rough sketch / overlay layers, and editable PSD Text Layers.
 */
export function exportStoryboardToPsd(
  doc: StoryboardDocument,
  opts: ExportPsdOptions = {},
): AdapterExportResult<Uint8Array> {
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, formatId)
  const widthPx = opts.widthPx ?? (formatId === 'webtoon' ? 800 : 1280)
  const darkBg = doc.webtoonBackground === 'dark'
  const bgRgba: [number, number, number, number] = darkBg ? [9, 9, 11, 255] : [255, 255, 255, 255]
  const scaleFactor = widthPx / 800
  const diagnostics: AdapterDiagnostic[] = []

  const cutSlots: Array<{
    cut: StoryboardCut
    index: number
    top: number
    height: number
    rendered?: PsdCutRenderedLayers
  }> = []

  let cursorY = 0
  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const view = projection.cuts[i]
    const rendered = opts.renderedLayersByCutId?.[cut.id]
    const ratio = view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio
    const panelH = rendered?.height ?? Math.round(widthPx * aspectRatioHeightFactor(ratio))
    const gutter = Math.round((view?.effectiveGutterPx ?? projection.meta.defaultGutterPx) * scaleFactor)

    cutSlots.push({ cut, index: i, top: cursorY, height: panelH, rendered })
    cursorY += panelH + gutter
  }

  const totalHeight = Math.max(100, cursorY)
  const usePsb = totalHeight > 30_000
  if (usePsb) {
    diagnostics.push({
      code: 'psd_large_format_psb',
      severity: 'info',
      message: `Canvas height (${totalHeight}px) exceeds 30,000px PSD limit — automatically encoded as PSB Large Document Format.`,
    })
  }

  // PSD layer order is bottom-to-top in `children`
  const rootChildren: Layer[] = [
    {
      name: 'Canvas_Background',
      left: 0,
      top: 0,
      imageData: makeSolidPixelData(widthPx, Math.min(totalHeight, 4096), bgRgba),
    },
  ]

  // Add each cut folder in top-to-bottom visual reading order (reversed for PSD bottom-to-top stack)
  for (let i = cutSlots.length - 1; i >= 0; i -= 1) {
    const slot = cutSlots[i]
    const code = `CUT_${String(slot.index + 1).padStart(3, '0')}`
    const shot = slot.cut.direction.shotSize || 'MS'
    const folderChildren: Layer[] = []

    // 1. Base visual / Beat Card layer (bottom of cut folder)
    if (slot.rendered?.baseImageData) {
      folderChildren.push({
        name: `${code}_Visual`,
        left: 0,
        top: slot.top,
        imageData: slot.rendered.baseImageData,
      })
    } else {
      folderChildren.push({
        name: `${code}_Frame_Base`,
        left: 0,
        top: slot.top,
        imageData: makeSolidPixelData(
          widthPx,
          Math.min(slot.height, 2048),
          darkBg ? [24, 24, 27, 255] : [244, 244, 245, 255],
        ),
      })
    }

    // 2. Rough Sketch / Framing Stamps layer (separate transparent layer for CSP Draft Layer workflow!)
    if (slot.rendered?.sketchImageData) {
      folderChildren.push({
        name: `${code}_Rough_Sketch`,
        left: 0,
        top: slot.top,
        opacity: 0.85,
        imageData: slot.rendered.sketchImageData,
      })
    }

    // 3. Rasterized Speech Bubble / Overlay Graphics layer
    if (slot.rendered?.overlaysImageData) {
      folderChildren.push({
        name: `${code}_Bubbles_Graphic`,
        left: 0,
        top: slot.top,
        imageData: slot.rendered.overlaysImageData,
      })
    }

    // 4. Editable PSD Text Layers (top of cut folder)
    const textLayers = buildEditableTextLayersForCut(
      slot.cut,
      slot.top,
      widthPx,
      slot.height,
      darkBg,
    )
    folderChildren.push(...textLayers)

    rootChildren.push({
      name: `${code} [${shot}]`,
      opened: true,
      children: folderChildren,
    })
  }

  const psd: Psd = {
    width: widthPx,
    height: totalHeight,
    channels: 3,
    bitsPerChannel: 8,
    children: rootChildren,
  }

  const bytes = writePsdUint8Array(psd, {
    invalidateTextLayers: true,
    psb: usePsb,
  })

  return {
    ok: true,
    output: bytes,
    mimeType: 'image/vnd.adobe.photoshop',
    suggestedExtension: usePsb ? '.psb' : '.psd',
    report: {
      adapterId: 'psd',
      targetLabel: PSD_ADAPTER_DESCRIPTOR.name,
      direction: 'export',
      losslessFields: [
        'cuts -> organized Layer Folders (CUT_001, CUT_002, ...)',
        'visuals.sketch -> separate transparent Rough_Sketch layer (CSP Draft Layer ready)',
        'visuals.overlays & dialogue -> editable PSD Text Layers',
        'webtoon gutters & aspect ratio layout',
      ],
      approximatedFields: ['vector strokes rasterized onto Rough_Sketch layer'],
      droppedFields: ['direction.durationMs / animatic timing', 'inactive visual takes'],
      diagnostics,
    },
  }
}

export interface PsdLayerTreeSummary {
  width: number
  height: number
  layerCount: number
  topLevelNames: string[]
  textContents: string[]
}

/** Lightweight PSD structure inspector (useful for validation and automated tests). */
export function inspectPsdBytes(bytes: Uint8Array): PsdLayerTreeSummary {
  const parsed = readPsd(bytes, {
    skipLayerImageData: true,
    skipCompositeImageData: true,
    skipThumbnail: true,
  })
  const textContents: string[] = []
  let layerCount = 0

  const walk = (layers?: Layer[]) => {
    for (const layer of layers ?? []) {
      layerCount += 1
      if (layer.text?.text) {
        textContents.push(layer.text.text)
      }
      if (layer.children) walk(layer.children)
    }
  }
  walk(parsed.children)

  return {
    width: parsed.width,
    height: parsed.height,
    layerCount,
    topLevelNames: (parsed.children ?? []).map((l) => l.name ?? ''),
    textContents,
  }
}
