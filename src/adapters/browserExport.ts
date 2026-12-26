import JSZip from 'jszip'
import {
  assetStore,
  extractInlineAssetsFromDocument,
  materializeDocumentWithDataUrls,
  resolveAssetBytesForPack,
  resolveRenderableMediaUrl,
} from '@/adapters/assetStore'
import { exportStoryboardToCapCutDraftZip } from '@/core/adapters/capcut'
import {
  compileComfyWorkflowBatch,
  extractComfyMetadataFromPngBytes,
  type ComfyPngMetadata,
  type ComfyWorkflowPreset,
} from '@/core/adapters/comfyui'
import {
  conformStoryboardFromCsv,
  exportStoryboardToConformCsv,
} from '@/core/adapters/csvConform'
import { exportStoryboardToDivinaPackage } from '@/core/adapters/divina'
import { exportStoryboardToFdx, importFdxToStoryboard } from '@/core/adapters/fdx'
import {
  conformStoryboardFromFountain,
  exportStoryboardToFountain,
  importFountainToStoryboard,
} from '@/core/adapters/fountain'
import {
  exportStoryboardToJsonCanvas,
  importJsonCanvasToStoryboard,
  serializeJsonCanvas,
} from '@/core/adapters/jsonCanvas'
import {
  exportStoryboardToOpenRaster,
  type OraCutRenderedPngs,
} from '@/core/adapters/openRaster'
import {
  conformStoryboardFromOtio,
  exportStoryboardToOtio,
  exportStoryboardToOtioz,
  importOtioToStoryboard,
  readOtioPayload,
  serializeOtioTimeline,
} from '@/core/adapters/otio'
import { exportStoryboardToPsd, type PsdCutRenderedLayers } from '@/core/adapters/psd'
import {
  exportStoryboardToStoryboarder,
  importStoryboarderToStoryboard,
} from '@/core/adapters/storyboarder'
import type { AdapterConformResult, AdapterLossReport } from '@/core/adapters/types'
import {
  AUFZ_MIME_TYPE,
  isZipBytes,
  packAufArchive,
  unpackAufArchive,
  type PackAufArchiveResult,
} from '@/core/archive'
import { stripOuterDialogueQuotes } from '@/core/dialogue'
import {
  formatTimecode,
  generateSnsCarouselCopy,
  generateSrtFromDoc,
  getFormatMeta,
  getVisibleOverlaysForFormat,
  inferFormatFromDoc,
  projectStoryForFormat,
  type FrameieaFormatId,
} from '@/core/formats'
import {
  AI_VIDEO_ENGINE_SPECS,
  compileUniversalAiVideoManifest,
  formatAllCutsForExternalTool,
  resolveEngineAspectRatio,
  type AiVideoEngineId,
  type ExternalHandoffTarget,
  type PromptOutputMode,
} from '@/core/handoff'
import { embedStoryboardInPngBytes, extractStoryboardFromPngBytes, isPngBytes } from '@/core/pngMeta'
import { getActiveCutVisual, parseStoryboardDocument, serializeStoryboardDocument } from '@/core/schema'
import { parseSketchViewBox, renderSketchStroke } from '@/core/sketchSvg'
import { getActLabel } from '@/core/storyArc'
import { planWebtoonSlices } from '@/core/webtoonSlices'
import { t, type Lang } from '@/i18n'
import type {
  CutOverlay,
  StoryboardAct,
  StoryboardAspectRatio,
  StoryboardCut,
  StoryboardDocument,
} from '@/types/storyboard'

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function safeFilenameBase(title: string | undefined, fallback: string): string {
  const cleaned = (title || fallback).trim().replace(/[^\w가-힣\-]+/g, '_')
  return cleaned || fallback
}

export async function exportAufJson(doc: StoryboardDocument): Promise<void> {
  const portable = await materializeDocumentWithDataUrls(doc)
  const json = serializeStoryboardDocument(portable, { pretty: true })
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-board')
  triggerDownload(blob, `${safeTitle}.auf.json`)
}

export async function exportAufzArchive(
  doc: StoryboardDocument,
): Promise<PackAufArchiveResult> {
  const packed = await packAufArchive(doc, {
    resolveAssetBytes: (uri) => resolveAssetBytesForPack(uri, assetStore),
  })
  const blob = new Blob([packed.bytes as BlobPart], { type: AUFZ_MIME_TYPE })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-board')
  triggerDownload(blob, `${safeTitle}.aufz`)
  return packed
}

export function isAufzFile(file: File): boolean {
  return file.name.toLowerCase().endsWith('.aufz') || file.type === AUFZ_MIME_TYPE
}

export function isOtioFile(file: File): boolean {
  const lower = file.name.toLowerCase()
  return lower.endsWith('.otio') || lower.endsWith('.otioz')
}

export async function importAufJsonFile(file: File): Promise<StoryboardDocument> {
  const text = await file.text()
  const res = parseStoryboardDocument(text)
  if (!res.ok) {
    throw new Error(res.reason || 'Not a valid .auf.json storyboard file.')
  }
  try {
    const extracted = await extractInlineAssetsFromDocument(res.doc, assetStore, {
      optimizeRaster: false,
    })
    return extracted.doc
  } catch {
    return res.doc
  }
}

export async function importAufzFile(
  file: File,
): Promise<{ doc: StoryboardDocument; restoredAssetsCount: number; warnings: string[] }> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const res = await unpackAufArchive(bytes, {
    storeAssetBytes: async (uri, assetBytes, mime) => {
      const handle = await assetStore.putRawBytes(uri, assetBytes, mime)
      return handle.asset.uri
    },
  })
  if (!res.ok) {
    throw new Error(res.reason || 'Not a valid .aufz archive.')
  }
  return {
    doc: res.doc,
    restoredAssetsCount: res.restoredAssetsCount,
    warnings: res.warnings,
  }
}

export function exportOtioFile(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
): AdapterLossReport {
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const res = exportStoryboardToOtio(doc, { formatId: effectiveFormat })
  const text = serializeOtioTimeline(res.output, true)
  const blob = new Blob([text], { type: res.mimeType })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-timeline')
  triggerDownload(blob, `${safeTitle}.otio`)
  return res.report
}

export async function exportOtiozBundle(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
): Promise<AdapterLossReport> {
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, effectiveFormat)
  const bg = doc.webtoonBackground === 'dark' ? '#09090b' : '#ffffff'
  const renderedPanelPngByCutId: Record<string, Uint8Array> = {}

  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const view = projection.cuts[i]
    const cutForRender: StoryboardCut = {
      ...cut,
      direction: {
        ...cut.direction,
        aspectRatio: view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio,
        durationMs: view?.effectiveDurationMs ?? projection.meta.defaultDurationMs,
      },
    }
    const canvas = await renderCutToCanvas(
      cutForRender,
      i,
      doc.cuts.length,
      1280,
      bg,
      effectiveFormat,
      lang,
    )
    const pngBlob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), 'image/png'),
    )
    renderedPanelPngByCutId[cut.id] = new Uint8Array(await pngBlob.arrayBuffer())
  }

  const res = await exportStoryboardToOtioz(doc, {
    formatId: effectiveFormat,
    renderedPanelPngByCutId,
  })
  const blob = new Blob([res.output as BlobPart], { type: res.mimeType })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-timeline')
  triggerDownload(blob, `${safeTitle}.otioz`)
  return res.report
}

export async function conformFromOtioFile(
  existingDoc: StoryboardDocument,
  file: File,
  opts?: { formatId?: FrameieaFormatId },
): Promise<AdapterConformResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const payload = await readOtioPayload(bytes)
  if (!payload.ok) {
    return { ok: false, reason: payload.reason }
  }
  return conformStoryboardFromOtio(existingDoc, payload.otioText, opts)
}

export async function isZipFile(file: File): Promise<boolean> {
  try {
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
    return isZipBytes(head)
  } catch {
    return false
  }
}

export function isProjectImportFilename(filename: string): boolean {
  const lower = filename.toLowerCase()
  return (
    lower.endsWith('.json') ||
    lower.endsWith('.aufz') ||
    lower.endsWith('.otio') ||
    lower.endsWith('.otioz') ||
    lower.endsWith('.fountain') ||
    lower.endsWith('.fdx') ||
    lower.endsWith('.canvas') ||
    lower.endsWith('.storyboarder') ||
    lower.endsWith('.csv')
  )
}

export async function extractComfyMetadataFromFile(file: File): Promise<ComfyPngMetadata | null> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    return extractComfyMetadataFromPngBytes(bytes)
  } catch {
    return null
  }
}

export function exportFountainFile(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
): AdapterLossReport {
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const res = exportStoryboardToFountain(doc, { formatId: effectiveFormat })
  const blob = new Blob([res.output], { type: res.mimeType })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-script')
  triggerDownload(blob, `${safeTitle}.fountain`)
  return res.report
}

export function exportFdxFile(doc: StoryboardDocument): AdapterLossReport {
  const res = exportStoryboardToFdx(doc)
  const blob = new Blob([res.output], { type: res.mimeType })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-script')
  triggerDownload(blob, `${safeTitle}.fdx`)
  return res.report
}

export function exportJsonCanvasFile(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
  canvasPositions?: Record<string, { x: number; y: number }>,
): AdapterLossReport {
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const res = exportStoryboardToJsonCanvas(doc, {
    formatId: effectiveFormat,
    canvasPositions,
  })
  const text = serializeJsonCanvas(res.output, true)
  const blob = new Blob([text], { type: res.mimeType })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-canvas')
  triggerDownload(blob, `${safeTitle}.canvas`)
  return res.report
}

export function exportComfyWorkflowFile(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
  preset: ComfyWorkflowPreset = 'flf2v_video',
): AdapterLossReport {
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const res = compileComfyWorkflowBatch(doc, { formatId: effectiveFormat, preset })
  const blob = new Blob([JSON.stringify(res.output, null, 2)], { type: res.mimeType })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-comfy')
  triggerDownload(blob, `${safeTitle}_comfy_${preset}.json`)
  return res.report
}

export function exportStoryboarderFile(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
): AdapterLossReport {
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const res = exportStoryboardToStoryboarder(doc, { formatId: effectiveFormat })
  const blob = new Blob([JSON.stringify(res.output, null, 2)], { type: res.mimeType })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-board')
  triggerDownload(blob, `${safeTitle}.storyboarder`)
  return res.report
}

export async function exportCapCutDraftZip(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
): Promise<AdapterLossReport> {
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, effectiveFormat)
  const bg = doc.webtoonBackground === 'dark' ? '#09090b' : '#ffffff'
  const renderedPanelPngByCutId: Record<string, Uint8Array> = {}

  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const view = projection.cuts[i]
    const cutForRender: StoryboardCut = {
      ...cut,
      direction: {
        ...cut.direction,
        aspectRatio: view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio,
      },
    }
    const canvas = await renderCutToCanvas(
      cutForRender,
      i,
      doc.cuts.length,
      1080,
      bg,
      effectiveFormat,
      lang,
    )
    renderedPanelPngByCutId[cut.id] = await canvasToPngBytes(canvas)
  }

  const res = await exportStoryboardToCapCutDraftZip(doc, {
    formatId: effectiveFormat,
    renderedPanelPngByCutId,
  })
  const blob = new Blob([res.output as BlobPart], { type: res.mimeType })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-capcut')
  triggerDownload(blob, `${safeTitle}_capcut_draft.zip`)
  return res.report
}

export async function exportDivinaArchive(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
): Promise<AdapterLossReport> {
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, effectiveFormat)
  const bg = doc.webtoonBackground === 'dark' ? '#09090b' : '#ffffff'
  const widthPx = effectiveFormat === 'webtoon' ? 800 : 1280
  const renderedPanelPngByCutId: Record<string, Uint8Array> = {}

  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const view = projection.cuts[i]
    const cutForRender: StoryboardCut = {
      ...cut,
      direction: {
        ...cut.direction,
        aspectRatio: view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio,
      },
    }
    const canvas = await renderCutToCanvas(
      cutForRender,
      i,
      doc.cuts.length,
      widthPx,
      bg,
      effectiveFormat,
      lang,
    )
    renderedPanelPngByCutId[cut.id] = await canvasToPngBytes(canvas)
  }

  const res = await exportStoryboardToDivinaPackage(doc, {
    formatId: effectiveFormat,
    language: lang,
    widthPx,
    renderedPanelPngByCutId,
  })
  const blob = new Blob([res.output as BlobPart], { type: res.mimeType })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-comic')
  triggerDownload(blob, `${safeTitle}.divina`)
  return res.report
}

export type UnifiedFileImportResult =
  | { kind: 'auf'; doc: StoryboardDocument }
  | { kind: 'aufz'; doc: StoryboardDocument; restoredAssetsCount: number; warnings: string[] }
  | { kind: 'otio_conform'; doc: StoryboardDocument; matchedCuts: number; report: AdapterLossReport }
  | { kind: 'otio_import'; doc: StoryboardDocument; report: AdapterLossReport }
  | { kind: 'fountain_conform'; doc: StoryboardDocument; matchedCuts: number; report: AdapterLossReport }
  | { kind: 'csv_conform'; doc: StoryboardDocument; matchedCuts: number; report: AdapterLossReport }
  | { kind: 'storyboarder_import'; doc: StoryboardDocument; report: AdapterLossReport }
  | { kind: 'script_import'; doc: StoryboardDocument; report: AdapterLossReport }
  | { kind: 'canvas_import'; doc: StoryboardDocument; report: AdapterLossReport }
  | { kind: 'png_remix'; doc: StoryboardDocument }
  | { kind: 'png_plain' }

/**
 * Content-aware (magic-byte + schema sniff) universal importer for `.auf.json`, `.aufz`,
 * `.otio`, `.otioz`, `.fountain`, `.fdx`, `.canvas`, and Frameiea Remix `.png` files —
 * resilient to stripped extensions or OS MIME quirks.
 */
/** Conform results are the open board with changes merged in, not a separate board to open. */
export function isInPlaceImport(kind: UnifiedFileImportResult['kind']): boolean {
  return kind === 'otio_conform' || kind === 'fountain_conform' || kind === 'csv_conform'
}

export async function importUnifiedStoryboardFile(
  file: File,
  existingDoc: StoryboardDocument,
): Promise<UnifiedFileImportResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const lowerName = file.name.toLowerCase()

  // 1. PNG binary (check embedded Frameiea Remix payload)
  if (isPngBytes(bytes)) {
    const embedded = await extractStoryboardFromPngBytes(bytes)
    return embedded ? { kind: 'png_remix', doc: embedded } : { kind: 'png_plain' }
  }

  // 2. ZIP container (.aufz or .otioz)
  if (isZipBytes(bytes)) {
    const zip = await JSZip.loadAsync(bytes)
    if (zip.file('content.otio')) {
      const otioText = await zip.file('content.otio')!.async('string')
      if (existingDoc.cuts.length > 0) {
        const conformed = conformStoryboardFromOtio(existingDoc, otioText)
        if (conformed.ok && conformed.matchedCuts > 0) {
          return {
            kind: 'otio_conform',
            doc: conformed.doc,
            matchedCuts: conformed.matchedCuts,
            report: conformed.report,
          }
        }
      }
      const imported = importOtioToStoryboard(otioText)
      if (!imported.ok) throw new Error(imported.reason)
      return { kind: 'otio_import', doc: imported.doc, report: imported.report }
    }

    const unpacked = await unpackAufArchive(bytes)
    if (!unpacked.ok) throw new Error(unpacked.reason)
    return {
      kind: 'aufz',
      doc: unpacked.doc,
      restoredAssetsCount: unpacked.restoredAssetsCount,
      warnings: unpacked.warnings,
    }
  }

  // 3. UTF-8 text payloads (.fdx XML, .fountain screenplay, .canvas JSON, .otio JSON, .auf.json)
  const text = new TextDecoder().decode(bytes)
  const trimmed = text.trim()

  // 3a. Final Draft XML (.fdx)
  if (lowerName.endsWith('.fdx') || /<FinalDraft\b/i.test(trimmed)) {
    const imported = importFdxToStoryboard(text)
    if (!imported.ok) throw new Error(imported.reason)
    return { kind: 'script_import', doc: imported.doc, report: imported.report }
  }

  // 3b. JSON-based payloads (.otio, .canvas, .auf.json)
  if (trimmed.startsWith('{')) {
    let parsedObj: Record<string, unknown> | null = null
    try {
      const parsed = JSON.parse(text)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        parsedObj = parsed as Record<string, unknown>
      }
    } catch {
      // Fall through to parseStoryboardDocument for clear JSON syntax error
    }

    if (
      parsedObj &&
      typeof parsedObj.OTIO_SCHEMA === 'string' &&
      parsedObj.OTIO_SCHEMA.startsWith('Timeline.')
    ) {
      if (existingDoc.cuts.length > 0) {
        const conformed = conformStoryboardFromOtio(existingDoc, text)
        if (conformed.ok && conformed.matchedCuts > 0) {
          return {
            kind: 'otio_conform',
            doc: conformed.doc,
            matchedCuts: conformed.matchedCuts,
            report: conformed.report,
          }
        }
      }
      const imported = importOtioToStoryboard(text)
      if (!imported.ok) throw new Error(imported.reason)
      return { kind: 'otio_import', doc: imported.doc, report: imported.report }
    }

    if (
      parsedObj &&
      Array.isArray(parsedObj.boards) &&
      parsedObj.formatVersion === undefined
    ) {
      const baseTitle = file.name.replace(/\.[^.]+$/, '') || 'Imported Storyboarder Project'
      const imported = importStoryboarderToStoryboard(text, baseTitle)
      if (!imported.ok) throw new Error(imported.reason)
      return { kind: 'storyboarder_import', doc: imported.doc, report: imported.report }
    }

    if (
      parsedObj &&
      Array.isArray(parsedObj.nodes) &&
      parsedObj.formatVersion === undefined &&
      (lowerName.endsWith('.canvas') || Array.isArray(parsedObj.edges))
    ) {
      const imported = importJsonCanvasToStoryboard(text)
      if (!imported.ok) throw new Error(imported.reason)
      return { kind: 'canvas_import', doc: imported.doc, report: imported.report }
    }

    const res = parseStoryboardDocument(text)
    if (!res.ok) {
      throw new Error(res.reason || 'Not a valid .auf.json storyboard file.')
    }
    return { kind: 'auf', doc: res.doc }
  }

  // 3b-2. Object-ID CSV round-trip conform (.csv)
  if (lowerName.endsWith('.csv') || /^(?:\uFEFF)?(?:"?Cut"?),/i.test(trimmed)) {
    const conformed = conformStoryboardFromCsv(existingDoc, text)
    if (!conformed.ok) throw new Error(conformed.reason)
    return {
      kind: 'csv_conform',
      doc: conformed.doc,
      matchedCuts: conformed.matchedCuts,
      report: conformed.report,
    }
  }

  // 3c. Fountain plain-text screenplay (.fountain)
  if (lowerName.endsWith('.fountain') || /\/\*\s*auf:cut=/i.test(text) || /^(?:INT|EXT)\./im.test(text)) {
    if (existingDoc.cuts.length > 0 && /\/\*\s*auf:cut=/i.test(text)) {
      const conformed = conformStoryboardFromFountain(existingDoc, text)
      if (conformed.ok && conformed.matchedCuts > 0) {
        return {
          kind: 'fountain_conform',
          doc: conformed.doc,
          matchedCuts: conformed.matchedCuts,
          report: conformed.report,
        }
      }
    }
    const imported = importFountainToStoryboard(text)
    if (!imported.ok) throw new Error(imported.reason)
    return { kind: 'script_import', doc: imported.doc, report: imported.report }
  }

  const res = parseStoryboardDocument(text)
  if (!res.ok) {
    throw new Error(res.reason || 'Unsupported or invalid storyboard file.')
  }
  return { kind: 'auf', doc: res.doc }
}

export async function importOrConformOtioFile(
  existingDoc: StoryboardDocument,
  file: File,
): Promise<
  | { mode: 'conform'; doc: StoryboardDocument; matchedCuts: number; report: AdapterLossReport }
  | { mode: 'import'; doc: StoryboardDocument; report: AdapterLossReport }
> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const payload = await readOtioPayload(bytes)
  if (!payload.ok) {
    throw new Error(payload.reason)
  }

  if (existingDoc.cuts.length > 0) {
    const conformed = conformStoryboardFromOtio(existingDoc, payload.otioText)
    if (conformed.ok && conformed.matchedCuts > 0) {
      return {
        mode: 'conform',
        doc: conformed.doc,
        matchedCuts: conformed.matchedCuts,
        report: conformed.report,
      }
    }
  }

  const imported = importOtioToStoryboard(payload.otioText)
  if (!imported.ok) {
    throw new Error(imported.reason)
  }
  return {
    mode: 'import',
    doc: imported.doc,
    report: imported.report,
  }
}

export async function embedStoryboardIntoPngBlob(
  blob: Blob,
  doc: StoryboardDocument,
): Promise<Blob> {
  try {
    const raw = new Uint8Array(await blob.arrayBuffer())
    const injected = await embedStoryboardInPngBytes(raw, doc)
    return new Blob([injected as BlobPart], { type: 'image/png' })
  } catch {
    return blob
  }
}

export async function extractStoryboardFromPngFile(
  file: File,
): Promise<StoryboardDocument | null> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (!isPngBytes(bytes)) return null
    return await extractStoryboardFromPngBytes(bytes)
  } catch {
    return null
  }
}

export async function isPngFile(file: File): Promise<boolean> {
  if (file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')) return true
  try {
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer())
    return isPngBytes(head)
  } catch {
    return false
  }
}

function aspectRatioHeightFactor(ratio?: StoryboardAspectRatio): number {
  switch (ratio) {
    case '16:9':
      return 9 / 16
    case '9:16':
      return 16 / 9
    case '1:1':
      return 1
    case 'webtoon':
      return 4 / 3
    case '4:3':
    default:
      return 3 / 4
  }
}

function cutRenderHeight(width: number, ratio?: StoryboardAspectRatio): number {
  return Math.round(width * aspectRatioHeightFactor(ratio))
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The browser could not render this image'))),
      'image/png',
    )
  })
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const resolvedSrc = await resolveRenderableMediaUrl(src)
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Image load failed'))
    img.src = resolvedSrc
  })
}

async function loadVideoPosterFrame(src: string): Promise<HTMLVideoElement> {
  const resolvedSrc = await resolveRenderableMediaUrl(src)
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('Video frame capture requires DOM'))
      return
    }
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.crossOrigin = 'anonymous'
    let settled = false
    const done = (ok: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (ok && video.videoWidth > 0 && video.videoHeight > 0) {
        resolve(video)
      } else {
        reject(new Error('Video frame load failed'))
      }
    }
    const timer = setTimeout(() => done(false), 3000)
    video.onloadeddata = () => done(true)
    video.onerror = () => done(false)
    video.src = resolvedSrc
  })
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius)
  } else {
    ctx.moveTo(x + radius, y)
    ctx.arcTo(x + w, y, x + w, y + h, radius)
    ctx.arcTo(x + w, y + h, x, y + h, radius)
    ctx.arcTo(x, y + h, x, y, radius)
    ctx.arcTo(x, y, x + w, y, radius)
    ctx.closePath()
  }
}

function isDarkBackground(bgColor: string): boolean {
  const hex = bgColor.trim().toLowerCase()
  if (hex === '#09090b' || hex === '#18181b' || hex === '#000000' || hex === '#000') {
    return true
  }
  const match = hex.match(/^#([0-9a-f]{6})$/)
  if (!match) return false
  const num = Number.parseInt(match[1], 16)
  const r = (num >> 16) & 255
  const g = (num >> 8) & 255
  const b = num & 255
  const lum = 0.299 * r + 0.587 * g + 0.114 * b
  return lum < 128
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const normalized = text.trim()
  if (!normalized) return []

  const paragraphs = normalized.split(/\r?\n/)
  const lines: string[] = []

  for (const para of paragraphs) {
    const trimmedPara = para.trim()
    if (!trimmedPara) continue

    let current = ''
    // Tokenize keeping spaces so both English words and CJK characters wrap cleanly
    const tokens = trimmedPara.split(/(\s+)/)
    for (const token of tokens) {
      const candidate = current + token
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate
      } else {
        if (current.trim()) {
          lines.push(current.trimEnd())
          current = ''
          if (lines.length >= maxLines) break
        }
        const trimmedToken = token.trimStart()
        if (!trimmedToken) continue
        if (ctx.measureText(trimmedToken).width <= maxWidth) {
          current = trimmedToken
        } else {
          // Long unbroken word / CJK string: break by character
          for (const ch of trimmedToken) {
            if (ctx.measureText(current + ch).width <= maxWidth) {
              current += ch
            } else {
              if (current.trim()) lines.push(current.trimEnd())
              current = ch
              if (lines.length >= maxLines) break
            }
          }
        }
      }
      if (lines.length >= maxLines) break
    }

    if (lines.length < maxLines && current.trim()) {
      lines.push(current.trimEnd())
    }
    if (lines.length >= maxLines) break
  }

  if (lines.length > maxLines) {
    lines.length = maxLines
  }
  return lines
}

function truncateCanvasLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (!normalized || ctx.measureText(normalized).width <= maxWidth) {
    return normalized
  }
  const ellipsis = '…'
  const ellipsisWidth = ctx.measureText(ellipsis).width
  const budget = Math.max(0, maxWidth - ellipsisWidth)
  let lo = 0
  let hi = normalized.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (ctx.measureText(normalized.slice(0, mid)).width <= budget) {
      lo = mid
    } else {
      hi = mid - 1
    }
  }
  let cut = normalized.slice(0, lo).trimEnd()
  const lastSpace = cut.lastIndexOf(' ')
  if (lastSpace > Math.floor(cut.length * 0.65)) {
    cut = cut.slice(0, lastSpace).trimEnd()
  }
  cut = cut.replace(/[,;:\-–—]+$/, '').trimEnd()
  return `${cut}${ellipsis}`
}

const ACT_CANVAS_COLORS: Record<StoryboardAct, { bg: string; fg: string }> = {
  intro: { bg: 'rgba(16, 185, 129, 0.18)', fg: '#059669' },
  event: { bg: 'rgba(14, 165, 233, 0.18)', fg: '#0284c7' },
  tension: { bg: 'rgba(245, 158, 11, 0.2)', fg: '#d97706' },
  climax: { bg: 'rgba(244, 63, 94, 0.2)', fg: '#e11d48' },
}

const ACT_CANVAS_COLORS_DARK: Record<StoryboardAct, { bg: string; fg: string }> = {
  intro: { bg: 'rgba(16, 185, 129, 0.24)', fg: '#6ee7b7' },
  event: { bg: 'rgba(14, 165, 233, 0.24)', fg: '#7dd3fc' },
  tension: { bg: 'rgba(245, 158, 11, 0.24)', fg: '#fcd34d' },
  climax: { bg: 'rgba(244, 63, 94, 0.24)', fg: '#fda4af' },
}

function drawStoryBeatCard(
  ctx: CanvasRenderingContext2D,
  cut: StoryboardCut,
  index: number,
  total: number,
  width: number,
  height: number,
  bgColor: string,
  formatId: FrameieaFormatId | undefined,
  lang: Lang,
): void {
  const dark = isDarkBackground(bgColor)
  const minDim = Math.min(width, height)
  const pad = Math.round(minDim * 0.065)
  const innerW = width - pad * 2

  // Surface gradient & crisp frame
  const grad = ctx.createLinearGradient(0, 0, width, height)
  if (dark) {
    grad.addColorStop(0, '#18181b')
    grad.addColorStop(1, '#09090b')
  } else {
    grad.addColorStop(0, '#ffffff')
    grad.addColorStop(1, '#f4f4f5')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = dark ? '#27272a' : '#e4e4e7'
  ctx.lineWidth = Math.max(2, Math.round(minDim * 0.004))
  ctx.strokeRect(1, 1, width - 2, height - 2)

  // Header bar: Beat #01 + Act pill + Shot/Angle/Duration metadata
  const headerFontPx = Math.max(14, Math.round(minDim * 0.028))
  ctx.font = `700 ${headerFontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'

  const beatLabel = `BEAT #${String(index + 1).padStart(2, '0')}`
  const beatY = pad + headerFontPx * 0.7
  ctx.fillStyle = dark ? '#a1a1aa' : '#52525b'
  ctx.fillText(beatLabel, pad, beatY)
  const beatW = ctx.measureText(beatLabel).width

  const act = cut.narrative.act
  if (act) {
    const actLabel = getActLabel(act, lang)
    const palette = dark ? ACT_CANVAS_COLORS_DARK[act] : ACT_CANVAS_COLORS[act]
    const pillFontPx = Math.max(12, Math.round(minDim * 0.024))
    ctx.font = `700 ${pillFontPx}px sans-serif`
    const actPadX = Math.round(pillFontPx * 0.7)
    const actW = ctx.measureText(actLabel).width + actPadX * 2
    const actH = Math.round(pillFontPx * 1.6)
    const actX = pad + beatW + Math.round(minDim * 0.022)
    drawRoundRect(ctx, actX, beatY - actH / 2, actW, actH, actH / 2)
    ctx.fillStyle = palette.bg
    ctx.fill()
    ctx.fillStyle = palette.fg
    ctx.textAlign = 'center'
    ctx.fillText(actLabel, actX + actW / 2, beatY)
  }

  // Right metadata
  const defaultDur = formatId ? getFormatMeta(formatId).defaultDurationMs : 2500
  const durSec = ((cut.direction.durationMs ?? defaultDur) / 1000).toFixed(1)
  const shot = cut.direction.shotSize || 'MS'
  const angle = cut.direction.cameraAngle ? ` · ${cut.direction.cameraAngle}` : ''
  const slidePart = formatId === 'sns' && total > 0 ? ` · ${index + 1}/${total}` : ''
  const metaText = `${shot}${angle} · ${durSec}s${slidePart}`

  ctx.font = `600 ${Math.max(12, Math.round(minDim * 0.024))}px ui-monospace, SFMono-Regular, Menlo, monospace`
  ctx.fillStyle = dark ? '#71717a' : '#71717a'
  ctx.textAlign = 'right'
  ctx.fillText(metaText, width - pad, beatY)

  // Subtle header divider
  const dividerY = pad + headerFontPx * 1.9
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(24,24,27,0.08)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(pad, dividerY)
  ctx.lineTo(width - pad, dividerY)
  ctx.stroke()

  // Center Beat Narrative Content
  const bodyTop = dividerY + Math.round(minDim * 0.05)
  const bodyBottom = height - pad
  const bodyFontPx = Math.max(16, Math.round(minDim * 0.038))
  const bodyLineH = Math.round(bodyFontPx * 1.45)

  const captionText = cut.narrative.caption.trim()
  const actionText = cut.narrative.action.trim()
  const dialogueText = cut.narrative.dialogue.trim()
  const narrationText = cut.narrative.narration.trim()
  const sfxText = cut.narrative.sfx.trim()

  const hasAnyStory = Boolean(captionText || actionText || dialogueText || narrationText || sfxText)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'

  if (!hasAnyStory) {
    ctx.font = `500 ${Math.max(14, Math.round(minDim * 0.028))}px sans-serif`
    ctx.fillStyle = dark ? '#71717a' : '#a1a1aa'
    const fallbackLines = wrapCanvasText(ctx, t(lang, 'placeholder.tagline'), innerW * 0.86, 3)
    const startY = (bodyTop + bodyBottom - fallbackLines.length * bodyLineH) / 2
    fallbackLines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, startY + idx * bodyLineH)
    })
    return
  }

  interface TextBlock {
    lines: string[]
    font: string
    lineH: number
    color: string
    isSfx?: boolean
  }

  const blocks: TextBlock[] = []

  if (captionText) {
    const capPx = Math.max(17, Math.round(bodyFontPx * 1.05))
    const f = `700 ${capPx}px sans-serif`
    ctx.font = f
    blocks.push({
      lines: wrapCanvasText(ctx, captionText, innerW * 0.9, 3),
      font: f,
      lineH: Math.round(capPx * 1.38),
      color: dark ? '#ffffff' : '#09090b',
    })
  }

  if (actionText) {
    const f = `600 ${bodyFontPx}px sans-serif`
    ctx.font = f
    blocks.push({
      lines: wrapCanvasText(ctx, actionText, innerW * 0.9, 5),
      font: f,
      lineH: bodyLineH,
      color: dark ? '#f4f4f5' : '#18181b',
    })
  }

  if (dialogueText) {
    const subPx = Math.max(14, Math.round(bodyFontPx * 0.88))
    const f = `700 ${subPx}px sans-serif`
    ctx.font = f
    blocks.push({
      lines: wrapCanvasText(ctx, `“${dialogueText}”`, innerW * 0.88, 3),
      font: f,
      lineH: Math.round(subPx * 1.4),
      color: dark ? '#a5b4fc' : '#4338ca',
    })
  }

  if (narrationText) {
    const narPx = Math.max(13, Math.round(bodyFontPx * 0.8))
    const f = `italic 500 ${narPx}px sans-serif`
    ctx.font = f
    blocks.push({
      lines: wrapCanvasText(ctx, narrationText, innerW * 0.88, 3),
      font: f,
      lineH: Math.round(narPx * 1.4),
      color: dark ? '#a1a1aa' : '#52525b',
    })
  }

  if (sfxText) {
    const sfxPx = Math.max(12, Math.round(bodyFontPx * 0.72))
    const f = `700 ${sfxPx}px sans-serif`
    blocks.push({
      lines: [`SFX: ${sfxText}`],
      font: f,
      lineH: Math.round(sfxPx * 1.7),
      color: dark ? '#e4e4e7' : '#3f3f46',
      isSfx: true,
    })
  }

  const blockGap = Math.round(minDim * 0.032)
  const totalContentH =
    blocks.reduce((sum, b) => sum + b.lines.length * b.lineH, 0) +
    Math.max(0, blocks.length - 1) * blockGap

  let cursorY = Math.max(bodyTop, bodyTop + (bodyBottom - bodyTop - totalContentH) / 2)

  for (const block of blocks) {
    ctx.font = block.font
    if (block.isSfx) {
      const label = block.lines[0]
      const textW = Math.min(innerW * 0.8, ctx.measureText(label).width)
      const pillPadX = Math.round(minDim * 0.028)
      const pillW = textW + pillPadX * 2
      const pillH = block.lineH
      const pillX = (width - pillW) / 2
      drawRoundRect(ctx, pillX, cursorY, pillW, pillH, Math.round(pillH * 0.3))
      ctx.fillStyle = dark ? 'rgba(39, 39, 42, 0.85)' : 'rgba(255, 255, 255, 0.9)'
      ctx.fill()
      ctx.strokeStyle = dark ? '#3f3f46' : '#d4d4d8'
      ctx.lineWidth = 1.5
      ctx.stroke()

      ctx.fillStyle = block.color
      ctx.textBaseline = 'middle'
      ctx.fillText(label, width / 2, cursorY + pillH / 2, innerW * 0.78)
      ctx.textBaseline = 'top'
      cursorY += pillH + blockGap
      continue
    }

    ctx.fillStyle = block.color
    for (const line of block.lines) {
      ctx.fillText(line, width / 2, cursorY)
      cursorY += block.lineH
    }
    cursorY += blockGap
  }
}

function drawOverlayToCanvas(
  ctx: CanvasRenderingContext2D,
  ov: CutOverlay,
  width: number,
  height: number,
): void {
  const rawText = ov.text?.trim()
  if (!rawText) return

  const minDim = Math.min(width, height)
  const fontPx = Math.max(13, Math.round(minDim * 0.034))
  const lineH = Math.round(fontPx * 1.35)
  const padX = Math.round(fontPx * 0.85)
  const padY = Math.round(fontPx * 0.55)

  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  if (ov.type === 'subtitle') {
    const subFontPx = Math.max(15, Math.round(minDim * 0.036))
    const subLineH = Math.round(subFontPx * 1.38)
    const subPadX = Math.round(subFontPx * 0.9)
    const subPadY = Math.round(subFontPx * 0.42)
    ctx.font = `600 ${subFontPx}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
    const subLines = wrapCanvasText(ctx, rawText, width * 0.8, 3)
    if (subLines.length === 0) {
      ctx.restore()
      return
    }
    const subMaxW = Math.max(...subLines.map((l) => ctx.measureText(l).width))
    const subBoxW = Math.min(width * 0.88, subMaxW + subPadX * 2)
    const subBoxH = subLines.length * subLineH + subPadY * 2
    const subMargin = Math.round(minDim * 0.035)
    const subCx = Math.max(subMargin + subBoxW / 2, Math.min(width - subMargin - subBoxW / 2, (ov.x / 100) * width))
    const subCy = Math.max(subMargin + subBoxH / 2, Math.min(height - subMargin - subBoxH / 2, (ov.y / 100) * height))
    const subLeft = subCx - subBoxW / 2
    const subTop = subCy - subBoxH / 2

    // Soft cinema scrim pill (no harsh white border)
    drawRoundRect(ctx, subLeft, subTop, subBoxW, subBoxH, Math.round(subFontPx * 0.38))
    ctx.fillStyle = 'rgba(9, 9, 11, 0.62)'
    ctx.fill()

    ctx.fillStyle = '#fafafa'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)'
    ctx.shadowBlur = Math.max(4, Math.round(subFontPx * 0.28))
    ctx.shadowOffsetY = 1
    subLines.forEach((line, idx) => {
      ctx.fillText(line, subCx, subTop + subPadY + subLineH * (idx + 0.5), subBoxW - subPadX)
    })
    ctx.restore()
    return
  }

  ctx.font = `600 ${fontPx}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`

  const maxBoxTextW = width * 0.74
  const lines = wrapCanvasText(ctx, rawText, maxBoxTextW, 5)
  if (lines.length === 0) {
    ctx.restore()
    return
  }

  const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width))
  const boxW = Math.min(width * 0.86, maxLineW + padX * 2)
  const boxH = lines.length * lineH + padY * 2

  const margin = Math.round(minDim * 0.03)
  const rawCenterX = (ov.x / 100) * width
  const rawCenterY = (ov.y / 100) * height
  const centerX = Math.max(margin + boxW / 2, Math.min(width - margin - boxW / 2, rawCenterX))
  const centerY = Math.max(margin + boxH / 2, Math.min(height - margin - boxH / 2, rawCenterY))
  const left = centerX - boxW / 2
  const top = centerY - boxH / 2

  let fillStyle = '#ffffff'
  let strokeStyle = '#18181b'
  let textColor = '#18181b'
  let radius = Math.min(Math.round(boxH * 0.48), 28)
  let lineWidth = Math.max(1.8, Math.round(minDim * 0.0032))

  if (ov.type === 'narration_box') {
    fillStyle = 'rgba(15, 15, 19, 0.88)'
    strokeStyle = 'rgba(255, 255, 255, 0.22)'
    textColor = '#fafafa'
    radius = 6
    lineWidth = 1.25
  } else if (ov.type === 'note') {
    fillStyle = '#fef3c7'
    strokeStyle = '#d97706'
    textColor = '#78350f'
    radius = 8
    lineWidth = 2
  } else if (ov.type === 'arrow') {
    fillStyle = '#eef2ff'
    strokeStyle = '#6366f1'
    textColor = '#312e81'
    radius = 12
    lineWidth = 2
  }

  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)'
  ctx.shadowBlur = Math.max(6, Math.round(minDim * 0.016))
  ctx.shadowOffsetY = Math.max(2, Math.round(minDim * 0.004))

  if (ov.type === 'speech_bubble') {
    // Classic manga/webtoon speech bubble with crisp subtle pointer tail
    const tailH = Math.max(9, Math.round(fontPx * 0.55))
    const tailBaseW = Math.max(10, Math.round(fontPx * 0.65))
    const tailOnRight = centerX > width * 0.55
    const tailBaseX = tailOnRight ? left + boxW * 0.35 : left + boxW * 0.65
    const tailTipX = tailOnRight ? tailBaseX - tailBaseW * 0.55 : tailBaseX + tailBaseW * 0.55
    const r = Math.min(radius, boxW / 2, boxH / 2)

    ctx.beginPath()
    ctx.moveTo(left + r, top)
    ctx.arcTo(left + boxW, top, left + boxW, top + boxH, r)
    ctx.arcTo(left + boxW, top + boxH, left, top + boxH, r)
    ctx.lineTo(Math.min(left + boxW - r, tailBaseX + tailBaseW / 2), top + boxH)
    ctx.lineTo(tailTipX, top + boxH + tailH)
    ctx.lineTo(Math.max(left + r, tailBaseX - tailBaseW / 2), top + boxH)
    ctx.arcTo(left, top + boxH, left, top, r)
    ctx.arcTo(left, top, left + boxW, top, r)
    ctx.closePath()
  } else {
    drawRoundRect(ctx, left, top, boxW, boxH, radius)
  }

  ctx.fillStyle = fillStyle
  ctx.fill()
  ctx.restore()

  ctx.strokeStyle = strokeStyle
  ctx.lineWidth = lineWidth
  ctx.stroke()

  ctx.fillStyle = textColor
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  lines.forEach((line, idx) => {
    ctx.fillText(line, centerX, top + padY + lineH * (idx + 0.5), boxW - padX * 1.5)
  })
  ctx.restore()
}

export async function renderCutToCanvas(
  cut: StoryboardCut,
  index: number,
  total: number,
  width: number,
  bgColor: string,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
  opts?: { cleanKeyframe?: boolean },
): Promise<HTMLCanvasElement> {
  const cleanKeyframe = opts?.cleanKeyframe === true
  const ratio =
    cut.direction.aspectRatio ?? (formatId ? getFormatMeta(formatId).targetAspectRatio : 'webtoon')
  const height = cutRenderHeight(width, ratio)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  ctx.fillStyle = bgColor
  ctx.fillRect(0, 0, width, height)

  const fmtOverride = formatId ? cut.formatOverrides?.[formatId] : undefined
  const focalX = fmtOverride?.focalPoint
    ? Math.max(0, Math.min(1, fmtOverride.focalPoint.x))
    : 0.5
  const focalY = fmtOverride?.focalPoint
    ? Math.max(0, Math.min(1, fmtOverride.focalPoint.y))
    : 0.5
  const cropZoom =
    typeof fmtOverride?.cropZoom === 'number' && Number.isFinite(fmtOverride.cropZoom)
      ? Math.max(1, fmtOverride.cropZoom)
      : 1

  const drawCoverWithFocal = (
    media: HTMLImageElement | HTMLVideoElement,
    mediaW: number,
    mediaH: number,
  ) => {
    const baseScale = Math.max(width / mediaW, height / mediaH)
    const scale = baseScale * cropZoom
    const dw = mediaW * scale
    const dh = mediaH * scale
    const dx = Math.min(0, Math.max(width - dw, width * focalX - dw * focalX))
    const dy = Math.min(0, Math.max(height - dh, height * focalY - dh * focalY))
    ctx.drawImage(media, dx, dy, dw, dh)
  }

  let imageDrawn = false
  const visual = getActiveCutVisual(cut)
  if (visual?.url && visual.kind === 'image') {
    try {
      const img = await loadImage(visual.url)
      drawCoverWithFocal(img, img.width, img.height)
      imageDrawn = true
    } catch {
      imageDrawn = false
    }
  } else if (visual?.url && visual.kind === 'video') {
    try {
      const vid = await loadVideoPosterFrame(visual.url)
      drawCoverWithFocal(vid, vid.videoWidth, vid.videoHeight)
      imageDrawn = true
    } catch {
      imageDrawn = false
    }
  }

  const hasSketch = Boolean(cut.visuals.sketch?.strokes.length)
  if (!imageDrawn && !(cleanKeyframe && hasSketch)) {
    drawStoryBeatCard(ctx, cut, index, total, width, height, bgColor, formatId, lang)
  }

  if (hasSketch && cut.visuals.sketch) {
    const [, , vbW, vbH] = parseSketchViewBox(cut.visuals.sketch.viewBox)
    const sx = width / vbW
    const sy = height / vbH
    const isDarkBg =
      bgColor.toLowerCase() === '#09090b' ||
      bgColor.toLowerCase() === '#18181b' ||
      bgColor.toLowerCase() === '#121216'
    ctx.save()
    ctx.scale(sx, sy)
    for (const s of cut.visuals.sketch.strokes) {
      const rendered = renderSketchStroke(s)
      if (!rendered?.d) continue
      const rawColor = rendered.color || '#18181b'
      const isDarkInk =
        rawColor.toLowerCase() === '#18181b' ||
        rawColor.toLowerCase() === '#09090b' ||
        rawColor.toLowerCase() === '#000000'
      const strokeColor = isDarkBg && isDarkInk ? '#e4e4e7' : rawColor
      const path = new Path2D(rendered.d)
      if (rendered.isFilledPolygon) {
        ctx.fillStyle = strokeColor
        ctx.fill(path)
      } else {
        ctx.strokeStyle = strokeColor
        ctx.lineWidth = rendered.strokeWidth || 3
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.stroke(path)
      }
    }
    ctx.restore()
  }

  if (!cleanKeyframe) {
    const visibleOverlays = formatId
      ? getVisibleOverlaysForFormat(cut, formatId)
      : cut.visuals.overlays
    for (const ov of visibleOverlays) {
      drawOverlayToCanvas(ctx, ov, width, height)
    }
  }

  return canvas
}

async function renderCutSeparatedLayers(
  cut: StoryboardCut,
  index: number,
  total: number,
  width: number,
  bgColor: string,
  formatId: FrameieaFormatId,
  lang: Lang,
): Promise<{
  width: number
  height: number
  baseCanvas: HTMLCanvasElement
  sketchCanvas?: HTMLCanvasElement
  overlaysCanvas?: HTMLCanvasElement
}> {
  const ratio = cut.direction.aspectRatio ?? getFormatMeta(formatId).targetAspectRatio
  const height = Math.round(width * aspectRatioHeightFactor(ratio))

  const baseCanvas = document.createElement('canvas')
  baseCanvas.width = width
  baseCanvas.height = height
  const bctx = baseCanvas.getContext('2d')!
  bctx.fillStyle = bgColor
  bctx.fillRect(0, 0, width, height)

  let imageDrawn = false
  const visual = getActiveCutVisual(cut)
  if (visual?.url && visual.kind === 'image') {
    try {
      const img = await loadImage(visual.url)
      const scale = Math.max(width / img.width, height / img.height)
      const dw = img.width * scale
      const dh = img.height * scale
      bctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh)
      imageDrawn = true
    } catch {
      imageDrawn = false
    }
  }
  if (!imageDrawn) {
    drawStoryBeatCard(bctx, cut, index, total, width, height, bgColor, formatId, lang)
  }

  let sketchCanvas: HTMLCanvasElement | undefined
  if (cut.visuals.sketch?.strokes.length) {
    sketchCanvas = document.createElement('canvas')
    sketchCanvas.width = width
    sketchCanvas.height = height
    const sctx = sketchCanvas.getContext('2d')!
    const [, , vbW, vbH] = parseSketchViewBox(cut.visuals.sketch.viewBox)
    sctx.save()
    sctx.scale(width / vbW, height / vbH)
    for (const s of cut.visuals.sketch.strokes) {
      const rendered = renderSketchStroke(s)
      if (!rendered?.d) continue
      const path = new Path2D(rendered.d)
      if (rendered.isFilledPolygon) {
        sctx.fillStyle = rendered.color || '#18181b'
        sctx.fill(path)
      } else {
        sctx.strokeStyle = rendered.color || '#18181b'
        sctx.lineWidth = rendered.strokeWidth || 3
        sctx.lineCap = 'round'
        sctx.lineJoin = 'round'
        sctx.stroke(path)
      }
    }
    sctx.restore()
  }

  let overlaysCanvas: HTMLCanvasElement | undefined
  if (cut.visuals.overlays.some((ov) => ov.text?.trim())) {
    overlaysCanvas = document.createElement('canvas')
    overlaysCanvas.width = width
    overlaysCanvas.height = height
    const octx = overlaysCanvas.getContext('2d')!
    for (const ov of cut.visuals.overlays) {
      drawOverlayToCanvas(octx, ov, width, height)
    }
  }

  return { width, height, baseCanvas, sketchCanvas, overlaysCanvas }
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'))
  return new Uint8Array(await blob.arrayBuffer())
}

export async function exportLayeredPsd(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
): Promise<AdapterLossReport> {
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, effectiveFormat)
  const widthPx = effectiveFormat === 'webtoon' ? 800 : 1280
  const bg = doc.webtoonBackground === 'dark' ? '#09090b' : '#ffffff'
  const renderedLayersByCutId: Record<string, PsdCutRenderedLayers> = {}

  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const view = projection.cuts[i]
    const cutForRender: StoryboardCut = {
      ...cut,
      direction: {
        ...cut.direction,
        aspectRatio: view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio,
      },
    }
    const layers = await renderCutSeparatedLayers(
      cutForRender,
      i,
      doc.cuts.length,
      widthPx,
      bg,
      effectiveFormat,
      lang,
    )
    const baseImg = layers.baseCanvas.getContext('2d')!.getImageData(0, 0, layers.width, layers.height)
    const sketchImg = layers.sketchCanvas
      ? layers.sketchCanvas.getContext('2d')!.getImageData(0, 0, layers.width, layers.height)
      : undefined
    const overlaysImg = layers.overlaysCanvas
      ? layers.overlaysCanvas.getContext('2d')!.getImageData(0, 0, layers.width, layers.height)
      : undefined

    renderedLayersByCutId[cut.id] = {
      width: layers.width,
      height: layers.height,
      baseImageData: { width: baseImg.width, height: baseImg.height, data: baseImg.data },
      ...(sketchImg
        ? { sketchImageData: { width: sketchImg.width, height: sketchImg.height, data: sketchImg.data } }
        : {}),
      ...(overlaysImg
        ? {
            overlaysImageData: {
              width: overlaysImg.width,
              height: overlaysImg.height,
              data: overlaysImg.data,
            },
          }
        : {}),
    }
  }

  const res = exportStoryboardToPsd(doc, {
    formatId: effectiveFormat,
    widthPx,
    renderedLayersByCutId,
  })
  const blob = new Blob([res.output as BlobPart], { type: res.mimeType })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-layered')
  triggerDownload(blob, `${safeTitle}${res.suggestedExtension}`)
  return res.report
}

export async function exportOpenRasterOra(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
): Promise<AdapterLossReport> {
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, effectiveFormat)
  const widthPx = effectiveFormat === 'webtoon' ? 800 : 1280
  const bg = doc.webtoonBackground === 'dark' ? '#09090b' : '#ffffff'
  const renderedPngsByCutId: Record<string, OraCutRenderedPngs> = {}

  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const view = projection.cuts[i]
    const cutForRender: StoryboardCut = {
      ...cut,
      direction: {
        ...cut.direction,
        aspectRatio: view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio,
      },
    }
    const layers = await renderCutSeparatedLayers(
      cutForRender,
      i,
      doc.cuts.length,
      widthPx,
      bg,
      effectiveFormat,
      lang,
    )
    renderedPngsByCutId[cut.id] = {
      height: layers.height,
      basePng: await canvasToPngBytes(layers.baseCanvas),
      ...(layers.sketchCanvas ? { sketchPng: await canvasToPngBytes(layers.sketchCanvas) } : {}),
      ...(layers.overlaysCanvas
        ? { overlaysPng: await canvasToPngBytes(layers.overlaysCanvas) }
        : {}),
    }
  }

  const res = await exportStoryboardToOpenRaster(doc, {
    formatId: effectiveFormat,
    widthPx,
    renderedPngsByCutId,
  })
  const blob = new Blob([res.output as BlobPart], { type: res.mimeType })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-layered')
  triggerDownload(blob, `${safeTitle}.ora`)
  return res.report
}

export async function exportWebtoonZip(
  doc: StoryboardDocument,
  sliceWidth: 800 | 1600 = 800,
  lang: Lang = 'en',
): Promise<void> {
  if (doc.cuts.length === 0) return

  const zip = new JSZip()
  const bg = doc.webtoonBackground === 'dark' ? '#09090b' : '#ffffff'
  const sliceMaxHeight = sliceWidth === 800 ? 1280 : 2560
  const projection = projectStoryForFormat(doc, 'webtoon')
  const scaleFactor = sliceWidth / 800

  const cutsForRender = doc.cuts.map((cut, i): StoryboardCut => ({
    ...cut,
    direction: {
      ...cut.direction,
      aspectRatio: projection.cuts[i]?.effectiveAspectRatio ?? 'webtoon',
    },
  }))
  const slices = planWebtoonSlices(
    cutsForRender.map((cut, i) => ({
      height: cutRenderHeight(sliceWidth, cut.direction.aspectRatio),
      gutter: Math.round(
        (projection.cuts[i]?.effectiveGutterPx ?? doc.defaultGutterPx ?? 56) * scaleFactor,
      ),
    })),
    sliceMaxHeight,
  )

  // Only the cuts touching the current slice are kept in memory.
  let rendered = new Map<number, HTMLCanvasElement>()
  for (let i = 0; i < slices.length; i += 1) {
    const { height, parts } = slices[i]
    const canvas = document.createElement('canvas')
    canvas.width = sliceWidth
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D is unavailable')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, sliceWidth, height)

    const current = new Map<number, HTMLCanvasElement>()
    for (const { cutIndex, y } of parts) {
      const cutCanvas =
        rendered.get(cutIndex) ??
        (await renderCutToCanvas(
          cutsForRender[cutIndex],
          cutIndex,
          doc.cuts.length,
          sliceWidth,
          bg,
          'webtoon',
          lang,
        ))
      current.set(cutIndex, cutCanvas)
      ctx.drawImage(cutCanvas, 0, y)
    }
    rendered = current

    const rawBlob = await canvasToPngBlob(canvas)
    const blob = i === 0 ? await embedStoryboardIntoPngBlob(rawBlob, doc) : rawBlob
    zip.file(`cut_slice_${String(i + 1).padStart(3, '0')}.png`, blob)
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-webtoon')
  triggerDownload(zipBlob, `${safeTitle}_${sliceWidth}px.zip`)
}

export async function exportCutsPngZip(
  doc: StoryboardDocument,
  baseWidth = 1280,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
): Promise<void> {
  if (doc.cuts.length === 0) return

  const zip = new JSZip()
  const bg = doc.webtoonBackground === 'dark' ? '#09090b' : '#ffffff'
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, effectiveFormat)

  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const view = projection.cuts[i]
    const cutWithRatio: StoryboardCut = {
      ...cut,
      direction: {
        ...cut.direction,
        aspectRatio: view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio,
        durationMs: view?.effectiveDurationMs ?? projection.meta.defaultDurationMs,
      },
    }
    const canvas = await renderCutToCanvas(
      cutWithRatio,
      i,
      doc.cuts.length,
      baseWidth,
      bg,
      effectiveFormat,
      lang,
    )
    const rawBlob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/png'))
    const blob = i === 0 ? await embedStoryboardIntoPngBlob(rawBlob, doc) : rawBlob
    zip.file(`CUT_${String(i + 1).padStart(3, '0')}.png`, blob)
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-cuts')
  triggerDownload(zipBlob, `${safeTitle}_cuts.zip`)
}

/**
 * Exports a single shareable storyboard contact-sheet PNG with the full AUF v2 storyboard
 * embedded inside its PNG `tEXt` chunk (ComfyUI-style drag-and-drop remix).
 */
export async function exportStoryboardSheetPng(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
): Promise<void> {
  if (doc.cuts.length === 0) return

  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, effectiveFormat)
  const dark = doc.webtoonBackground === 'dark'
  const sheetBg = dark ? '#09090b' : '#f8fafc'
  const cardBg = dark ? '#18181b' : '#ffffff'
  const borderCol = dark ? '#27272a' : '#e2e8f0'
  const titleCol = dark ? '#f4f4f5' : '#0f172a'
  const mutedCol = dark ? '#a1a1aa' : '#64748b'

  const cols = doc.cuts.length === 1 ? 1 : 2
  const padding = 56
  const gap = 36
  const cardWidth = cols === 1 ? 1120 : 840
  const sheetWidth = padding * 2 + cardWidth * cols + gap * (cols - 1)
  const headerHeight = doc.styleBible?.visualStyle ? 156 : 122
  const footerHeight = 70
  const captionHeight = 112

  const renderedPanels: {
    canvas: HTMLCanvasElement
    cut: StoryboardCut
    idx: number
    startMs: number
    durationMs: number
  }[] = []
  const panelRenderWidth = cardWidth - 32
  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const view = projection.cuts[i]
    const effectiveDurationMs = view?.effectiveDurationMs ?? projection.meta.defaultDurationMs
    const cutForRender: StoryboardCut = {
      ...cut,
      direction: {
        ...cut.direction,
        aspectRatio: view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio,
        durationMs: effectiveDurationMs,
      },
    }
    const panelCanvas = await renderCutToCanvas(
      cutForRender,
      i,
      doc.cuts.length,
      panelRenderWidth,
      dark ? '#09090b' : '#ffffff',
      effectiveFormat,
      lang,
    )
    renderedPanels.push({
      canvas: panelCanvas,
      cut: cutForRender,
      idx: i,
      startMs: view?.timecodeStartMs ?? 0,
      durationMs: effectiveDurationMs,
    })
  }

  const rowHeights: number[] = []
  for (let r = 0; r < Math.ceil(renderedPanels.length / cols); r += 1) {
    let maxH = 0
    for (let c = 0; c < cols; c += 1) {
      const item = renderedPanels[r * cols + c]
      if (!item) continue
      const cappedPanelH = Math.min(item.canvas.height, 920)
      maxH = Math.max(maxH, cappedPanelH + captionHeight + 32)
    }
    rowHeights.push(maxH)
  }

  const totalBodyHeight =
    rowHeights.reduce((sum, h) => sum + h, 0) + Math.max(0, rowHeights.length - 1) * gap
  const sheetHeight = padding + headerHeight + totalBodyHeight + footerHeight + padding

  const sheet = document.createElement('canvas')
  sheet.width = sheetWidth
  sheet.height = sheetHeight
  const ctx = sheet.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  ctx.fillStyle = sheetBg
  ctx.fillRect(0, 0, sheetWidth, sheetHeight)

  // Header
  ctx.fillStyle = titleCol
  ctx.font = '700 38px system-ui, -apple-system, sans-serif'
  ctx.fillText(doc.title || 'Untitled Storyboard', padding, padding + 40, sheetWidth - padding * 2)

  ctx.fillStyle = '#4f46e5'
  ctx.font = '600 17px ui-monospace, SFMono-Regular, Menlo, monospace'
  const metaLine = `${effectiveFormat.toUpperCase()} · ${projection.meta.targetAspectRatio} · ${doc.cuts.length} CUTS · ${formatTimecode(projection.totalDurationMs)}`
  ctx.fillText(metaLine, padding, padding + 78)

  if (doc.styleBible?.visualStyle) {
    ctx.fillStyle = mutedCol
    ctx.font = '400 16px system-ui, -apple-system, sans-serif'
    const styleText = truncateCanvasLine(
      ctx,
      `Style Bible: ${doc.styleBible.visualStyle}`,
      sheetWidth - padding * 2,
    )
    ctx.fillText(styleText, padding, padding + 112)
  }

  // Divider
  ctx.strokeStyle = borderCol
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(padding, padding + headerHeight - 18)
  ctx.lineTo(sheetWidth - padding, padding + headerHeight - 18)
  ctx.stroke()

  // Cards grid
  let cursorY = padding + headerHeight
  for (let r = 0; r < rowHeights.length; r += 1) {
    const rowH = rowHeights[r]
    for (let c = 0; c < cols; c += 1) {
      const item = renderedPanels[r * cols + c]
      if (!item) continue
      const x = padding + c * (cardWidth + gap)
      const y = cursorY

      drawRoundRect(ctx, x, y, cardWidth, rowH, 18)
      ctx.fillStyle = cardBg
      ctx.fill()
      ctx.strokeStyle = borderCol
      ctx.lineWidth = 1.5
      ctx.stroke()

      const panelMaxH = rowH - captionHeight - 32
      const scale = Math.min(1, panelMaxH / item.canvas.height)
      const drawW = Math.round(item.canvas.width * scale)
      const drawH = Math.round(item.canvas.height * scale)
      const imgX = x + Math.round((cardWidth - drawW) / 2)
      const imgY = y + 16

      ctx.save()
      drawRoundRect(ctx, imgX, imgY, drawW, drawH, 12)
      ctx.clip()
      ctx.drawImage(item.canvas, imgX, imgY, drawW, drawH)
      ctx.restore()

      // Cut metadata & beat caption
      const textY = y + rowH - captionHeight + 22
      const shotLabel = [
        `CUT ${String(item.idx + 1).padStart(2, '0')}`,
        item.cut.direction.shotSize,
        item.cut.direction.cameraMove,
      ]
        .filter(Boolean)
        .join(' · ')

      ctx.fillStyle = '#4f46e5'
      ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace'
      ctx.fillText(shotLabel, x + 22, textY)

      const timeLabel = `${formatTimecode(item.startMs)} · ${(item.durationMs / 1000).toFixed(1)}s`
      ctx.save()
      ctx.fillStyle = mutedCol
      ctx.font = '600 14px ui-monospace, SFMono-Regular, Menlo, monospace'
      ctx.textAlign = 'right'
      ctx.fillText(timeLabel, x + cardWidth - 22, textY)
      ctx.restore()

      const beatSummary =
        item.cut.narrative.action.trim() ||
        item.cut.narrative.dialogue.trim() ||
        item.cut.narrative.narration.trim() ||
        '—'
      ctx.fillStyle = titleCol
      ctx.font = '500 16px system-ui, -apple-system, sans-serif'
      const wrappedAll = wrapCanvasText(ctx, beatSummary, cardWidth - 44, 3)
      const lines = wrappedAll.slice(0, 2)
      if (wrappedAll.length > 2 && lines[1]) {
        lines[1] = truncateCanvasLine(ctx, `${lines[1]} …`, cardWidth - 44)
      }
      lines.forEach((line, lineIdx) => {
        ctx.fillText(line, x + 22, textY + 28 + lineIdx * 23)
      })

      if (item.cut.narrative.dialogue.trim()) {
        ctx.fillStyle = mutedCol
        ctx.font = 'italic 15px system-ui, -apple-system, sans-serif'
        const cleanDialogue = stripOuterDialogueQuotes(item.cut.narrative.dialogue)
        const dialLine = truncateCanvasLine(ctx, `"${cleanDialogue}"`, cardWidth - 44)
        ctx.fillText(dialLine, x + 22, textY + 76)
      }
    }
    cursorY += rowH + gap
  }

  // Viral Remix Footer
  const footerY = sheetHeight - padding - 14
  ctx.fillStyle = mutedCol
  ctx.font = '600 16px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    'Made with Frameiea (frameiea.com) · Drop this PNG into Frameiea to edit & remix',
    padding,
    footerY,
  )

  const rawBlob = await new Promise<Blob>((res) => sheet.toBlob((b) => res(b!), 'image/png'))
  const remixBlob = await embedStoryboardIntoPngBlob(rawBlob, doc)
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-storyboard')
  triggerDownload(remixBlob, `${safeTitle}_remix_sheet.png`)
}

export function exportSrtSubtitles(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
): void {
  if (doc.cuts.length === 0) return
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const srt = generateSrtFromDoc(doc, effectiveFormat)
  if (!srt.trim()) return

  const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-subtitles')
  triggerDownload(blob, `${safeTitle}.srt`)
}

export function exportSnsPack(doc: StoryboardDocument, lang: Lang = 'en'): void {
  if (doc.cuts.length === 0) return
  const content = generateSnsCarouselCopy(doc, lang)
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-sns')
  triggerDownload(blob, `${safeTitle}_sns_pack.md`)
}

function escapeMdCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br/>')
}

export function exportMarkdownShotlist(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
): void {
  if (doc.cuts.length === 0) return

  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, effectiveFormat)

  const lines: string[] = [
    `# ${doc.title || 'Untitled Storyboard'}`,
    '',
    `- **Format**: \`${effectiveFormat}\` · **Target Ratio**: \`${projection.meta.targetAspectRatio}\` · **FPS**: \`${doc.fps}\` · **Cuts**: ${doc.cuts.length} · **Runtime**: \`${formatTimecode(projection.totalDurationMs)}\``,
  ]

  if (doc.styleBible?.visualStyle || doc.styleBible?.genre) {
    lines.push(
      `- **Style Bible**: ${[doc.styleBible.genre, doc.styleBible.visualStyle].filter(Boolean).join(' · ')}`,
    )
  }

  lines.push(
    '',
    '| Cut | Timecode | Act | Shot | Angle | Move | Ratio | Duration | Action | Dialogue | Narration | SFX |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
  )

  doc.cuts.forEach((cut, idx) => {
    const view = projection.cuts[idx]
    const code = `CUT ${String(idx + 1).padStart(2, '0')}`
    const timecode = view ? formatTimecode(view.timecodeStartMs) : '00:00.0'
    const act = cut.narrative.act || '-'
    const ratio = view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio
    const dur = `${((view?.effectiveDurationMs ?? 2500) / 1000).toFixed(1)}s`
    lines.push(
      `| ${code} | ${timecode} | ${act} | ${cut.direction.shotSize || 'MS'} | ${
        cut.direction.cameraAngle || '-'
      } | ${cut.direction.cameraMove || '-'} | ${ratio} | ${dur} | ${escapeMdCell(
        cut.narrative.action || '-',
      )} | ${escapeMdCell(cut.narrative.dialogue || '-')} | ${escapeMdCell(
        cut.narrative.narration || '-',
      )} | ${escapeMdCell(cut.narrative.sfx || '-')} |`,
    )
  })

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-shotlist')
  triggerDownload(blob, `${safeTitle}_shotlist.md`)
}

export function exportCsvShotlist(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
): void {
  if (doc.cuts.length === 0) return

  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const { output: csv } = exportStoryboardToConformCsv(doc, { formatId: effectiveFormat })
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-shotlist')
  triggerDownload(blob, `${safeTitle}_shotlist.csv`)
}

export function exportBatchPrompts(
  doc: StoryboardDocument,
  target: ExternalHandoffTarget,
  formatId?: FrameieaFormatId,
  mode: PromptOutputMode = 'structured',
): void {
  if (doc.cuts.length === 0) return
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const content = formatAllCutsForExternalTool(doc, target, { formatId: effectiveFormat, mode })
  const isJson = target === 'comfy_external'
  const ext = isJson ? 'json' : 'txt'
  const mime = isJson ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8'
  const blob = new Blob([content], { type: mime })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-prompts')
  const modeSuffix = !isJson && mode !== 'structured' ? `_${mode}` : ''
  triggerDownload(blob, `${safeTitle}_${target}${modeSuffix}.${ext}`)
}

/**
 * Exports a single cut's clean reference keyframe PNG (omitting speech bubbles & subtitle chrome)
 * for direct Image-to-Video / First-Last-Frame upload into Veo 3.1, Kling 3.0, Seedance 2.5,
 * Hailuo, Runway Gen-4.5, or Sora.
 */
export async function exportCleanKeyframePng(
  doc: StoryboardDocument,
  cutIndex: number,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
): Promise<void> {
  const cut = doc.cuts[cutIndex]
  if (!cut) return
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, effectiveFormat)
  const view = projection.cuts[cutIndex]
  const bg = doc.webtoonBackground === 'dark' ? '#09090b' : '#ffffff'
  const cutForRender: StoryboardCut = {
    ...cut,
    direction: {
      ...cut.direction,
      aspectRatio: view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio,
      durationMs: view?.effectiveDurationMs ?? projection.meta.defaultDurationMs,
    },
  }
  const canvas = await renderCutToCanvas(
    cutForRender,
    cutIndex,
    doc.cuts.length,
    1280,
    bg,
    effectiveFormat,
    lang,
    { cleanKeyframe: true },
  )
  const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/png'))
  const safeTitle = safeFilenameBase(doc.title, 'frameiea')
  const code = `CUT_${String(cutIndex + 1).padStart(3, '0')}`
  triggerDownload(blob, `${safeTitle}_${code}_keyframe.png`)
}

/**
 * Exports a complete Universal AI Video Production Pack (.zip) tailored to any of the 6 engines:
 * Google Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo (MiniMax), Runway Gen-4.5, or OpenAI Sora.
 * Bundles clean keyframe PNGs (I2V / FLF2V / Ingredients), paste-ready prompts, multi-shot
 * sequences, universal `manifest.json`, and lossless `board.auf.json`.
 */
export async function exportAiVideoPackZip(
  doc: StoryboardDocument,
  engineId: AiVideoEngineId,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
): Promise<void> {
  if (doc.cuts.length === 0) return

  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const spec = AI_VIDEO_ENGINE_SPECS[engineId]
  const manifest = compileUniversalAiVideoManifest(doc, engineId, { formatId: effectiveFormat })
  const pastePrompts = formatAllCutsForExternalTool(doc, engineId, {
    formatId: effectiveFormat,
    mode: 'paste_ready',
  })
  const multiShotPrompts = formatAllCutsForExternalTool(doc, engineId, {
    formatId: effectiveFormat,
    mode: 'multishot',
  })

  const zip = new JSZip()
  const bg = doc.webtoonBackground === 'dark' ? '#09090b' : '#ffffff'

  const readmeLines = [
    `Frameiea Universal AI Video Production Pack — ${spec.name}`,
    '================================================================',
    `Project: ${doc.title || 'Untitled Storyboard'}`,
    `Engine: ${spec.name} (${spec.vendor})`,
    `Syntax: ${spec.syntaxHighlight}`,
    `Clip Buckets: ${spec.durationBucketsSec.map((s) => `${s}s`).join(' / ')}`,
    `Supported Ratios: ${spec.supportedRatios.join(' / ')}`,
    `Native Audio: ${spec.nativeAudio ? 'Yes' : 'No (pair with .srt / external audio)'}`,
    `First/Last Frame (FLF2V): ${spec.firstLastFrame ? 'Supported' : 'No'}`,
    `Multi-Shot / Storyboard: ${spec.multiShot ? `Up to ${spec.maxMultiShotCuts} shots / ${spec.maxMultiShotSec}s per pass (${manifest.multiShotPasses.length} pass(es))` : 'Single-shot / Scene Extension chain'}`,
    '',
    'Files included:',
    `  1. prompts_${engineId}_paste.txt      — Clean 1-click copy-paste prompts per cut`,
    `  2. prompts_${engineId}_multishot.txt  — Multi-Shot / Storyboard / FLF2V pass prompts`,
    '  3. manifest.json                      — Machine-readable AUF AI Video Pack JSON (for API/batch scripts)',
    '  4. keyframes/CUT_001.png ...          — Clean reference keyframes (no speech bubbles/HUD) for I2V / FLF2V',
    '  5. board.auf.json                     — Lossless AUF v3 storyboard backup',
    ...(manifest.compatibility.warnings.length > 0
      ? ['', 'Compatibility Notes:', ...manifest.compatibility.warnings.map((w) => `  - ${w}`)]
      : []),
    '',
    'Round-trip tip: Drop generated MP4/WebM clips named CUT_001.mp4, CUT_002.mp4, ... back into Frameiea to preview the full animatic!',
  ]

  zip.file('README.txt', `${readmeLines.join('\n')}\n`)
  zip.file(`prompts_${engineId}_paste.txt`, `${pastePrompts}\n`)
  zip.file(`prompts_${engineId}_multishot.txt`, `${multiShotPrompts}\n`)
  zip.file('manifest.json', `${JSON.stringify(manifest, null, 2)}\n`)
  zip.file('board.auf.json', `${serializeStoryboardDocument(doc, { pretty: true })}\n`)

  const keyframesFolder = zip.folder('keyframes')!
  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const entry = manifest.cuts[i]
    const engineRatio = resolveEngineAspectRatio(entry.aspectRatio, engineId).resolved
    const cutForRender: StoryboardCut = {
      ...cut,
      direction: {
        ...cut.direction,
        aspectRatio: engineRatio,
        durationMs: entry.durationMs,
      },
    }
    const canvas = await renderCutToCanvas(
      cutForRender,
      i,
      doc.cuts.length,
      1280,
      bg,
      effectiveFormat,
      lang,
      { cleanKeyframe: true },
    )
    const pngBlob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/png'))
    keyframesFolder.file(`${entry.cutCode}.png`, pngBlob)
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-ai-video')
  triggerDownload(zipBlob, `${safeTitle}_${engineId}_pack.zip`)
}

export interface AnimaticVideoProgress {
  currentCut: number
  totalCuts: number
  percent: number
}

function getAnimaticVideoSize(ratio: StoryboardAspectRatio): { width: number; height: number } {
  switch (ratio) {
    case '16:9':
      return { width: 1280, height: 720 }
    case '9:16':
      return { width: 720, height: 1280 }
    case '1:1':
      return { width: 1080, height: 1080 }
    case '4:3':
      return { width: 960, height: 720 }
    case 'webtoon':
    default:
      return { width: 810, height: 1080 }
  }
}

export function isAnimaticVideoSupported(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  if (typeof MediaRecorder === 'undefined') return false
  const probe = document.createElement('canvas')
  return typeof probe.captureStream === 'function'
}

/** WebCodecs is present (Chromium, Safari 17+, Firefox 130+). Codec support is confirmed at export time. */
export function isAnimaticMp4Supported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof (globalThis as { VideoEncoder?: unknown }).VideoEncoder === 'function'
  )
}

/** Thrown when the browser exposes WebCodecs but cannot encode H.264 at the requested size. */
export class AnimaticMp4UnsupportedError extends Error {
  constructor() {
    super('H.264 video encoding is not available in this browser.')
    this.name = 'AnimaticMp4UnsupportedError'
  }
}

export interface AnimaticVideoResult {
  bytes: number
  durationMs: number
  mimeType: string
  container: 'mp4' | 'webm'
}

/** Real-time MediaRecorder capture (legacy path, kept as the universal fallback). */
export async function exportAnimaticWebm(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
  onProgress?: (p: AnimaticVideoProgress) => void,
): Promise<AnimaticVideoResult> {
  return renderAnimaticVideo(doc, formatId, lang, onProgress, 'webm')
}

/**
 * Offline, frame-accurate H.264/AAC MP4 render via WebCodecs. Runs faster than real time,
 * never drops frames when the tab is hidden, and plays everywhere (iOS, CapCut, Premiere, Instagram).
 */
export async function exportAnimaticMp4(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
  onProgress?: (p: AnimaticVideoProgress) => void,
): Promise<AnimaticVideoResult> {
  return renderAnimaticVideo(doc, formatId, lang, onProgress, 'mp4')
}

/** Best available container: MP4 via WebCodecs, falling back to real-time WebM recording. */
export async function exportAnimaticVideo(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
  onProgress?: (p: AnimaticVideoProgress) => void,
): Promise<AnimaticVideoResult> {
  if (isAnimaticMp4Supported()) {
    try {
      return await exportAnimaticMp4(doc, formatId, lang, onProgress)
    } catch (err) {
      if (!(err instanceof AnimaticMp4UnsupportedError) || !isAnimaticVideoSupported()) throw err
    }
  }
  return exportAnimaticWebm(doc, formatId, lang, onProgress)
}

/** Preferred container the current browser will most likely produce (for button labels). */
export function getPreferredAnimaticContainer(): 'mp4' | 'webm' | null {
  if (isAnimaticMp4Supported()) return 'mp4'
  if (isAnimaticVideoSupported()) return 'webm'
  return null
}

async function waitForVideoSeek(video: HTMLVideoElement, timeSec: number): Promise<void> {
  const d = video.duration
  const target = Number.isFinite(d) && d > 0 ? timeSec % d : timeSec
  if (Math.abs(video.currentTime - target) < 0.0005 && video.readyState >= 2) return
  await new Promise<void>((resolve) => {
    const timer = setTimeout(done, 2000)
    function done() {
      clearTimeout(timer)
      video.removeEventListener('seeked', done)
      resolve()
    }
    video.addEventListener('seeked', done)
    video.currentTime = target
  })
}

async function renderAnimaticVideo(
  doc: StoryboardDocument,
  formatId: FrameieaFormatId | undefined,
  lang: Lang,
  onProgress: ((p: AnimaticVideoProgress) => void) | undefined,
  container: 'mp4' | 'webm',
): Promise<AnimaticVideoResult> {
  if (doc.cuts.length === 0) {
    throw new Error(t(lang, 'export.noCutsError'))
  }
  if (container === 'webm' && !isAnimaticVideoSupported()) {
    throw new Error(t(lang, 'animatic.exportUnsupported'))
  }

  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, effectiveFormat)
  const { width, height } = getAnimaticVideoSize(projection.meta.targetAspectRatio)
  const MP4_FPS = 30
  const mediabunny = container === 'mp4' ? await import('mediabunny') : null
  if (mediabunny) {
    const ok = await mediabunny
      .canEncodeVideo('avc', { width, height, quality: mediabunny.QUALITY_HIGH, frameRate: MP4_FPS })
      .catch(() => false)
    if (!ok) throw new AnimaticMp4UnsupportedError()
  }

  // Pre-render every cut onto offscreen canvases (plus live <video> elements + separated overlay layers for crisp Ken Burns motion)
  const renderedFrames: Array<{
    canvas: HTMLCanvasElement
    cleanCanvas: HTMLCanvasElement | null
    overlayCanvas: HTMLCanvasElement | null
    videoEl: HTMLVideoElement | null
    videoUri: string | null
    cameraMove: string
    transition: string
    focalX: number
    focalY: number
    cropZoom: number
    durationMs: number
    startMs: number
    cutIndex: number
  }> = []

  const loadLiveVideoElement = async (rawUrl: string): Promise<HTMLVideoElement | null> => {
    try {
      const resolvedUrl = await resolveRenderableMediaUrl(rawUrl, assetStore)
      return await new Promise<HTMLVideoElement | null>((resolve) => {
        const video = document.createElement('video')
        video.crossOrigin = 'anonymous'
        video.muted = true
        video.playsInline = true
        video.loop = true
        video.preload = 'auto'
        const timer = setTimeout(() => resolve(null), 6000)
        video.onloadeddata = () => {
          clearTimeout(timer)
          resolve(video.videoWidth > 0 && video.videoHeight > 0 ? video : null)
        }
        video.onerror = () => {
          clearTimeout(timer)
          resolve(null)
        }
        video.src = resolvedUrl
        video.load()
      })
    } catch {
      return null
    }
  }

  const renderTransparentOverlaysCanvas = (
    cut: StoryboardCut,
    frameW: number,
    frameH: number,
  ): HTMLCanvasElement | null => {
    const hasSketch = Boolean(cut.visuals.sketch?.strokes.length)
    const visibleOverlays = getVisibleOverlaysForFormat(cut, effectiveFormat)
    if (!hasSketch && visibleOverlays.length === 0) return null

    const ovCanvas = document.createElement('canvas')
    ovCanvas.width = frameW
    ovCanvas.height = frameH
    const ovCtx = ovCanvas.getContext('2d')
    if (!ovCtx) return null

    if (hasSketch && cut.visuals.sketch) {
      const [, , vbW, vbH] = parseSketchViewBox(cut.visuals.sketch.viewBox)
      ovCtx.save()
      ovCtx.scale(frameW / vbW, frameH / vbH)
      for (const s of cut.visuals.sketch.strokes) {
        const rendered = renderSketchStroke(s)
        if (!rendered?.d) continue
        const rawColor = rendered.color || '#18181b'
        const isDarkInk =
          rawColor.toLowerCase() === '#18181b' ||
          rawColor.toLowerCase() === '#09090b' ||
          rawColor.toLowerCase() === '#000000'
        const strokeColor = isDarkInk ? '#e4e4e7' : rawColor
        const path = new Path2D(rendered.d)
        if (rendered.isFilledPolygon) {
          ovCtx.fillStyle = strokeColor
          ovCtx.fill(path)
        } else {
          ovCtx.strokeStyle = strokeColor
          ovCtx.lineWidth = rendered.strokeWidth || 3
          ovCtx.lineCap = 'round'
          ovCtx.lineJoin = 'round'
          ovCtx.stroke(path)
        }
      }
      ovCtx.restore()
    }

    for (const ov of visibleOverlays) {
      drawOverlayToCanvas(ovCtx, ov, frameW, frameH)
    }
    return ovCanvas
  }

  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const view = projection.cuts[i]
    const ratio = view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio
    const durationMs = Math.max(300, view?.effectiveDurationMs ?? projection.meta.defaultDurationMs)
    const cutForRender: StoryboardCut = {
      ...cut,
      direction: {
        ...cut.direction,
        aspectRatio: ratio,
        durationMs,
      },
    }
    const frameCanvas = await renderCutToCanvas(
      cutForRender,
      i,
      doc.cuts.length,
      width,
      '#09090b',
      effectiveFormat,
      lang,
    )
    const activeVisual = getActiveCutVisual(cutForRender)
    const fmtOverride = cutForRender.formatOverrides?.[effectiveFormat]
    const focalX = fmtOverride?.focalPoint
      ? Math.max(0, Math.min(1, fmtOverride.focalPoint.x))
      : 0.5
    const focalY = fmtOverride?.focalPoint
      ? Math.max(0, Math.min(1, fmtOverride.focalPoint.y))
      : 0.5
    const cropZoom =
      typeof fmtOverride?.cropZoom === 'number' && Number.isFinite(fmtOverride.cropZoom)
        ? Math.max(1, fmtOverride.cropZoom)
        : 1

    let videoEl: HTMLVideoElement | null = null
    let cleanCanvas: HTMLCanvasElement | null = null
    let overlayCanvas: HTMLCanvasElement | null = null
    if (activeVisual?.kind === 'video' && activeVisual.url) {
      videoEl = await loadLiveVideoElement(activeVisual.url)
      if (videoEl) {
        overlayCanvas = renderTransparentOverlaysCanvas(
          cutForRender,
          frameCanvas.width,
          frameCanvas.height,
        )
      }
    } else if (activeVisual?.kind === 'image' && activeVisual.url) {
      cleanCanvas = await renderCutToCanvas(
        cutForRender,
        i,
        doc.cuts.length,
        width,
        '#09090b',
        effectiveFormat,
        lang,
        { cleanKeyframe: true },
      )
      overlayCanvas = renderTransparentOverlaysCanvas(
        cutForRender,
        frameCanvas.width,
        frameCanvas.height,
      )
    }

    renderedFrames.push({
      canvas: frameCanvas,
      cleanCanvas,
      overlayCanvas,
      videoEl,
      videoUri: activeVisual?.kind === 'video' && activeVisual.url ? activeVisual.url : null,
      cameraMove: (cut.direction.cameraMove ?? '').toLowerCase(),
      transition: (cut.direction.transition ?? '').toLowerCase(),
      focalX,
      focalY,
      cropZoom,
      durationMs,
      startMs: view?.timecodeStartMs ?? 0,
      cutIndex: i,
    })
    onProgress?.({
      currentCut: i + 1,
      totalCuts: doc.cuts.length,
      percent: Math.round(((i + 1) / doc.cuts.length) * 20),
    })
  }

  const totalDurationMs = renderedFrames.reduce((sum, f) => sum + f.durationMs, 0)
  const stage = document.createElement('canvas')
  stage.width = width
  stage.height = height
  const ctx = stage.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context unavailable')

  // Optionally decode & schedule non-muted AUF v3 audioTracks + embedded video clip audio via Web Audio API
  let audioCtx: AudioContext | null = null
  const activeAudioClips: Array<{
    buffer: AudioBuffer
    offsetSec: number
    maxDurationSec?: number
    gainLinear: number
    loop: boolean
  }> = []

  const nonMutedTracks = (doc.audioTracks ?? []).filter(
    (tr) => !tr.muted && tr.clips.length > 0,
  )
  const hasVideoTakes = renderedFrames.some((f) => Boolean(f.videoUri))
  const AudioCtxCtor =
    typeof window !== 'undefined'
      ? (window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
      : undefined

  if ((nonMutedTracks.length > 0 || hasVideoTakes) && AudioCtxCtor) {
    try {
      audioCtx = new AudioCtxCtor()
      const cutStartSecById = new Map<string, number>()
      for (let i = 0; i < doc.cuts.length; i += 1) {
        cutStartSecById.set(doc.cuts[i].id, (renderedFrames[i]?.startMs ?? 0) / 1000)
      }

      const decodeAudioUri = async (uri: string): Promise<AudioBuffer | null> => {
        if (!audioCtx) return null
        try {
          let arrBuf: ArrayBuffer | null = null
          const assetBytes = await resolveAssetBytesForPack(uri, assetStore)
          if (assetBytes) {
            const copy = new Uint8Array(assetBytes.bytes.byteLength)
            copy.set(assetBytes.bytes)
            arrBuf = copy.buffer
          } else {
            const resolvedUrl = await resolveRenderableMediaUrl(uri, assetStore)
            const resp = await fetch(resolvedUrl)
            if (resp.ok) arrBuf = await resp.arrayBuffer()
          }
          if (!arrBuf) return null
          return await audioCtx.decodeAudioData(arrBuf.slice(0))
        } catch {
          return null
        }
      }

      for (const track of nonMutedTracks) {
        for (const clip of track.clips) {
          if (!clip.uri) continue
          const decoded = await decodeAudioUri(clip.uri)
          if (!decoded) continue
          const offsetSec =
            clip.cutId && cutStartSecById.has(clip.cutId)
              ? cutStartSecById.get(clip.cutId)!
              : Math.max(0, clip.startMs / 1000)
          const gainDb = typeof clip.gainDb === 'number' ? clip.gainDb : 0
          const gainLinear = Math.pow(10, gainDb / 20)
          activeAudioClips.push({
            buffer: decoded,
            offsetSec,
            gainLinear,
            loop: track.role === 'music',
          })
        }
      }

      // Also mix embedded native audio from AI video takes (e.g. Veo 3.1 / Kling 3.0) trimmed to cut duration
      for (const frame of renderedFrames) {
        if (!frame.videoUri) continue
        const decoded = await decodeAudioUri(frame.videoUri)
        if (!decoded) continue
        activeAudioClips.push({
          buffer: decoded,
          offsetSec: Math.max(0, frame.startMs / 1000),
          maxDurationSec: frame.durationMs / 1000,
          gainLinear: 1,
          loop: false,
        })
      }
    } catch {
      audioCtx?.close().catch(() => {})
      audioCtx = null
    }
  }

  const computeKenBurnsTransform = (move: string, progress01: number) => {
    // Smooth sine-eased progress for organic cinema camera drift
    const tEase = 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, progress01)))
    if (move.includes('pull') || move.includes('zoom out')) {
      return { zoom: 1.07 - 0.065 * tEase, panX: 0, panY: 0 }
    }
    if (move.includes('tilt up') || move.includes('vertical')) {
      return { zoom: 1.06, panX: 0, panY: 0.028 * (1 - 2 * tEase) }
    }
    if (move.includes('tilt down')) {
      return { zoom: 1.06, panX: 0, panY: -0.028 * (1 - 2 * tEase) }
    }
    if (move.includes('pan left') || move.includes('orbit')) {
      return { zoom: 1.06, panX: 0.026 * (1 - 2 * tEase), panY: 0 }
    }
    if (move.includes('pan right') || move.includes('track')) {
      return { zoom: 1.06, panX: -0.026 * (1 - 2 * tEase), panY: 0 }
    }
    if (move.includes('whip') || move.includes('push') || move.includes('zoom')) {
      return { zoom: 1.0 + 0.065 * tEase, panX: 0, panY: 0 }
    }
    return { zoom: 1.0 + 0.035 * tEase, panX: 0, panY: 0 }
  }

  const drawFrameLayer = (
    frame: (typeof renderedFrames)[number],
    localProgress01: number,
    alpha: number,
  ) => {
    const scale = Math.min(width / frame.canvas.width, height / frame.canvas.height)
    const dw = frame.canvas.width * scale
    const dh = frame.canvas.height * scale
    const destX = (width - dw) / 2
    const destY = (height - dh) / 2

    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha))
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.beginPath()
    ctx.rect(destX, destY, dw, dh)
    ctx.clip()

    if (
      frame.videoEl &&
      frame.videoEl.readyState >= 2 &&
      frame.videoEl.videoWidth > 0 &&
      frame.videoEl.videoHeight > 0
    ) {
      const vw = frame.videoEl.videoWidth
      const vh = frame.videoEl.videoHeight
      const coverScale = Math.max(dw / vw, dh / vh) * frame.cropZoom
      const drawW = vw * coverScale
      const drawH = vh * coverScale
      const offsetX = Math.min(0, Math.max(dw - drawW, dw * frame.focalX - drawW * frame.focalX))
      const offsetY = Math.min(0, Math.max(dh - drawH, dh * frame.focalY - drawH * frame.focalY))
      ctx.drawImage(frame.videoEl, destX + offsetX, destY + offsetY, drawW, drawH)
      if (frame.overlayCanvas) {
        ctx.drawImage(frame.overlayCanvas, destX, destY, dw, dh)
      }
    } else if (frame.cleanCanvas) {
      const kb = computeKenBurnsTransform(frame.cameraMove, localProgress01)
      const drawW = dw * kb.zoom
      const drawH = dh * kb.zoom
      const baseOffX = (dw - drawW) / 2
      const baseOffY = (dh - drawH) / 2
      const panOffsetX = kb.panX * dw
      const panOffsetY = kb.panY * dh
      const clampedX = Math.min(0, Math.max(dw - drawW, baseOffX + panOffsetX))
      const clampedY = Math.min(0, Math.max(dh - drawH, baseOffY + panOffsetY))
      ctx.drawImage(frame.cleanCanvas, destX + clampedX, destY + clampedY, drawW, drawH)
      if (frame.overlayCanvas) {
        ctx.drawImage(frame.overlayCanvas, destX, destY, dw, dh)
      }
    } else {
      ctx.drawImage(frame.canvas, destX, destY, dw, dh)
    }
    ctx.restore()
  }

  const drawAt = (
    frame: (typeof renderedFrames)[number],
    elapsedMs: number,
    localElapsedMs = 0,
    prevFrame: (typeof renderedFrames)[number] | null = null,
  ) => {
    ctx.fillStyle = '#09090b'
    ctx.fillRect(0, 0, width, height)

    const localProgress01 = frame.durationMs > 0 ? Math.min(1, localElapsedMs / frame.durationMs) : 1
    const dissolveMs = prevFrame && prevFrame.transition !== 'cut' ? Math.min(260, frame.durationMs * 0.25) : 0
    if (prevFrame && dissolveMs > 0 && localElapsedMs < dissolveMs) {
      const mix = localElapsedMs / dissolveMs
      drawFrameLayer(prevFrame, 1, 1)
      drawFrameLayer(frame, localProgress01, mix)
    } else {
      drawFrameLayer(frame, localProgress01, 1)
    }

    // Subtle top-right timecode pill
    const tcText = `CUT ${String(frame.cutIndex + 1).padStart(2, '0')}/${String(renderedFrames.length).padStart(2, '0')} · ${formatTimecode(elapsedMs)}`
    const pillFontPx = Math.max(14, Math.round(Math.min(width, height) * 0.02))
    ctx.save()
    ctx.font = `600 ${pillFontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`
    const tw = ctx.measureText(tcText).width
    const padX = Math.round(pillFontPx * 0.8)
    const pillH = Math.round(pillFontPx * 1.9)
    const pillW = tw + padX * 2
    const pillX = width - pillW - 20
    const pillY = 18
    drawRoundRect(ctx, pillX, pillY, pillW, pillH, 999)
    ctx.fillStyle = 'rgba(9, 9, 11, 0.72)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.fillStyle = '#e4e4e7'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(tcText, pillX + pillW / 2, pillY + pillH / 2)

    // Crisp bottom progress bar
    const progress = totalDurationMs > 0 ? Math.min(1, elapsedMs / totalDurationMs) : 1
    const barH = Math.max(6, Math.round(height * 0.007))
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)'
    ctx.fillRect(0, height - barH, width, barH)
    const grad = ctx.createLinearGradient(0, 0, width, 0)
    grad.addColorStop(0, '#38bdf8')
    grad.addColorStop(1, '#2563eb')
    ctx.fillStyle = grad
    ctx.fillRect(0, height - barH, Math.round(width * progress), barH)
    ctx.restore()
  }

  const safeTitle = safeFilenameBase(doc.title, 'frameiea-animatic')

  if (mediabunny) {
    // --- Offline frame-accurate MP4 path (WebCodecs) ---
    let audioCodec: 'aac' | 'opus' | null = null
    const MIX_SAMPLE_RATE = 48_000
    if (activeAudioClips.length > 0 && typeof OfflineAudioContext !== 'undefined') {
      for (const codec of ['aac', 'opus'] as const) {
        const ok = await mediabunny
          .canEncodeAudio(codec, {
            numberOfChannels: 2,
            sampleRate: MIX_SAMPLE_RATE,
            quality: mediabunny.QUALITY_HIGH,
          })
          .catch(() => false)
        if (ok) {
          audioCodec = codec
          break
        }
      }
    }

    let mixedAudio: AudioBuffer | null = null
    if (audioCodec) {
      const totalSec = totalDurationMs / 1000
      const offline = new OfflineAudioContext(
        2,
        Math.max(1, Math.ceil(totalSec * MIX_SAMPLE_RATE)),
        MIX_SAMPLE_RATE,
      )
      for (const item of activeAudioClips) {
        const srcNode = offline.createBufferSource()
        srcNode.buffer = item.buffer
        srcNode.loop = item.loop
        const gainNode = offline.createGain()
        gainNode.gain.value = item.gainLinear
        srcNode.connect(gainNode)
        gainNode.connect(offline.destination)
        const clipEndSec =
          item.maxDurationSec !== undefined
            ? Math.min(totalSec, item.offsetSec + item.maxDurationSec)
            : totalSec
        if (clipEndSec <= item.offsetSec) continue
        srcNode.start(item.offsetSec)
        srcNode.stop(clipEndSec)
      }
      mixedAudio = await offline.startRendering()
    }

    const target = new mediabunny.BufferTarget()
    const output = new mediabunny.Output({
      format: new mediabunny.Mp4OutputFormat({ fastStart: 'in-memory' }),
      target,
    })
    const videoSource = new mediabunny.CanvasSource(stage, {
      codec: 'avc',
      quality: mediabunny.QUALITY_HIGH,
      keyFrameInterval: 2,
    })
    output.addVideoTrack(videoSource, { frameRate: MP4_FPS })
    const audioSource =
      mixedAudio && audioCodec
        ? new mediabunny.AudioBufferSource({ codec: audioCodec, quality: mediabunny.QUALITY_HIGH })
        : null
    if (audioSource) output.addAudioTrack(audioSource)

    try {
      await output.start()
      const totalFrames = Math.max(1, Math.round((totalDurationMs / 1000) * MP4_FPS))
      let fi = 0
      let segStartMs = 0
      for (let n = 0; n < totalFrames; n += 1) {
        const tMs = (n * 1000) / MP4_FPS
        while (fi < renderedFrames.length - 1 && tMs >= segStartMs + renderedFrames[fi].durationMs) {
          segStartMs += renderedFrames[fi].durationMs
          fi += 1
        }
        const frame = renderedFrames[fi]
        const local = Math.min(frame.durationMs, tMs - segStartMs)
        if (frame.videoEl) await waitForVideoSeek(frame.videoEl, local / 1000)
        drawAt(frame, tMs, local, fi > 0 ? renderedFrames[fi - 1] : null)
        await videoSource.add(n / MP4_FPS, 1 / MP4_FPS)
        if (n % 5 === 0) {
          onProgress?.({
            currentCut: frame.cutIndex + 1,
            totalCuts: renderedFrames.length,
            percent: Math.min(97, 20 + Math.round((n / totalFrames) * 77)),
          })
        }
      }
      if (audioSource && mixedAudio) await audioSource.add(mixedAudio)
      await output.finalize()
    } catch (err) {
      await output.cancel().catch(() => {})
      throw err
    } finally {
      for (const frame of renderedFrames) {
        if (frame.videoEl) {
          frame.videoEl.pause()
          frame.videoEl.removeAttribute('src')
          frame.videoEl.load()
        }
      }
      if (audioCtx) await audioCtx.close().catch(() => {})
    }

    if (!target.buffer) throw new Error('MP4 encoding produced no data.')
    const mp4Blob = new Blob([target.buffer], { type: 'video/mp4' })
    onProgress?.({ currentCut: renderedFrames.length, totalCuts: renderedFrames.length, percent: 100 })
    triggerDownload(mp4Blob, `${safeTitle}_${effectiveFormat}_animatic.mp4`)
    return { bytes: mp4Blob.size, durationMs: totalDurationMs, mimeType: 'video/mp4', container: 'mp4' }
  }

  // --- Real-time MediaRecorder WebM path ---
  const hasAudioMix = Boolean(audioCtx && activeAudioClips.length > 0)
  const preferredMimes = hasAudioMix
    ? [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ]
    : [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ]
  const mimeType =
    preferredMimes.find((m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m)) ??
    'video/webm'

  const videoStream = stage.captureStream(30)
  const audioSources: AudioBufferSourceNode[] = []
  let stream: MediaStream = videoStream

  if (hasAudioMix && audioCtx) {
    const dest = audioCtx.createMediaStreamDestination()
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {})
    }
    const baseTime = audioCtx.currentTime + 0.05
    const totalSec = totalDurationMs / 1000
    for (const item of activeAudioClips) {
      const srcNode = audioCtx.createBufferSource()
      srcNode.buffer = item.buffer
      srcNode.loop = item.loop
      const gainNode = audioCtx.createGain()
      gainNode.gain.value = item.gainLinear
      srcNode.connect(gainNode)
      gainNode.connect(dest)
      const clipEndSec =
        item.maxDurationSec !== undefined
          ? Math.min(totalSec + 0.1, item.offsetSec + item.maxDurationSec)
          : totalSec + 0.1
      srcNode.start(baseTime + item.offsetSec)
      srcNode.stop(baseTime + clipEndSec)
      audioSources.push(srcNode)
    }
    stream = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...dest.stream.getAudioTracks(),
    ])
  }

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 7_500_000,
  })
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data)
  }

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }))
    recorder.onerror = () => reject(new Error('Animatic video recording failed.'))
  })

  // Draw initial frame before starting so frame 0 is crisp
  drawAt(renderedFrames[0], 0, 0, null)
  recorder.start(250)

  let elapsed = 0
  const tickMs = 1000 / 30

  for (let fi = 0; fi < renderedFrames.length; fi += 1) {
    const frame = renderedFrames[fi]
    const prevFrame = fi > 0 ? renderedFrames[fi - 1] : null
    if (frame.videoEl) {
      try {
        frame.videoEl.currentTime = 0
        await frame.videoEl.play().catch(() => {})
      } catch {
        // ignore video autoplay errors and use poster fallback
      }
    }
    const segStart = performance.now()
    while (true) {
      const localElapsed = performance.now() - segStart
      const clampedLocal = Math.min(frame.durationMs, localElapsed)
      drawAt(frame, elapsed + clampedLocal, clampedLocal, prevFrame)
      onProgress?.({
        currentCut: frame.cutIndex + 1,
        totalCuts: renderedFrames.length,
        percent: Math.min(99, 20 + Math.round(((elapsed + clampedLocal) / Math.max(1, totalDurationMs)) * 79)),
      })
      if (localElapsed >= frame.durationMs) break
      await new Promise((r) => setTimeout(r, Math.min(tickMs, frame.durationMs - localElapsed)))
    }
    if (frame.videoEl) {
      frame.videoEl.pause()
    }
    elapsed += frame.durationMs
  }

  const lastFrame = renderedFrames[renderedFrames.length - 1]
  drawAt(lastFrame, totalDurationMs, lastFrame.durationMs, null)
  recorder.stop()
  const blob = await recordingDone
  for (const frame of renderedFrames) {
    if (frame.videoEl) {
      frame.videoEl.pause()
      frame.videoEl.removeAttribute('src')
      frame.videoEl.load()
    }
  }
  for (const srcNode of audioSources) {
    try {
      srcNode.stop()
    } catch {
      // ignore already-stopped audio nodes
    }
  }
  if (audioCtx) {
    await audioCtx.close().catch(() => {})
  }
  for (const track of stream.getTracks()) track.stop()

  onProgress?.({ currentCut: renderedFrames.length, totalCuts: renderedFrames.length, percent: 100 })
  triggerDownload(blob, `${safeTitle}_${effectiveFormat}_animatic.webm`)

  return { bytes: blob.size, durationMs: totalDurationMs, mimeType, container: 'webm' }
}
