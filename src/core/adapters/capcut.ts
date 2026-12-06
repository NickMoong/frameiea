/**
 * CapCut / JianYing Local Draft Adapter (`draft_content.json` + Draft ZIP) for AUF v3.
 *
 * Generates local CapCut Desktop project structures using CapCut's microsecond timeline
 * convention (`1 second = 1,000,000 us`), `materials` asset pool, and multi-track
 * `tracks[].segments[]` layout (Video Track + Subtitle/Dialogue Text Track).
 *
 * Zero DOM dependencies — 100% pure TypeScript + JSZip.
 */
import JSZip from 'jszip'
import type {
  AdapterDiagnostic,
  AdapterExportResult,
  AdapterFormatDescriptor,
} from '@/core/adapters/types'
import { mimeToExtension, parseDataUrl } from '@/core/archive'
import { stripOuterDialogueQuotes } from '@/core/dialogue'
import { inferFormatFromDoc, projectStoryForFormat } from '@/core/formats'
import { getActiveCutVisual } from '@/core/schema'
import type {
  FrameieaFormatId,
  StoryboardAspectRatio,
  StoryboardCut,
  StoryboardDocument,
} from '@/types/storyboard'

export const CAPCUT_ADAPTER_DESCRIPTOR: AdapterFormatDescriptor = {
  id: 'capcut',
  name: 'CapCut Draft (.zip / draft_content.json)',
  extensions: ['.zip', '.json'],
  supportsImport: false,
  supportsExport: true,
  supportsConform: false,
  compatibleApps: ['CapCut Desktop', 'JianYing (剪映)'],
}

export interface CapCutTimeRange {
  start: number
  duration: number
}

export interface CapCutDraftContent {
  id: string
  version: number
  name: string
  fps: number
  duration: number
  canvas_config: {
    width: number
    height: number
    ratio: string
  }
  materials: {
    videos: Array<{
      id: string
      type: 'photo' | 'video'
      material_name: string
      path: string
      duration: number
      width: number
      height: number
    }>
    texts: Array<{
      id: string
      type: 'subtitle' | 'text'
      content: string
    }>
    audios: unknown[]
    transitions: unknown[]
    effects: unknown[]
  }
  tracks: Array<{
    id: string
    type: 'video' | 'text' | 'audio'
    attribute: number
    flag: number
    segments: Array<{
      id: string
      material_id: string
      target_timerange: CapCutTimeRange
      source_timerange: CapCutTimeRange
      enable_adjust: boolean
      visible: boolean
      extra_material_refs: string[]
    }>
  }>
  extra_info: {
    generator: string
    aufSpec: 'auf/3.0'
    documentId: string
  }
}

export interface ExportCapCutOptions {
  formatId?: FrameieaFormatId
  /** Relative resource prefix inside draft folder (default `Resources/local`). */
  resourcePrefix?: string
  renderedPanelPngByCutId?: Record<string, Uint8Array>
}

const CAPCUT_CANVAS_BY_RATIO: Record<
  StoryboardAspectRatio,
  { width: number; height: number; ratio: string }
> = {
  '9:16': { width: 1080, height: 1920, ratio: '9:16' },
  '16:9': { width: 1920, height: 1080, ratio: '16:9' },
  '1:1': { width: 1080, height: 1080, ratio: '1:1' },
  '4:3': { width: 1440, height: 1080, ratio: '4:3' },
  webtoon: { width: 1080, height: 1440, ratio: '3:4' },
}

export function msToCapCutMicros(ms: number): number {
  return Math.max(0, Math.round(ms)) * 1000
}

function resolveCutCapCutMedia(
  cut: StoryboardCut,
  opts: ExportCapCutOptions,
): { ext: string; bytes: Uint8Array | null } {
  const rendered = opts.renderedPanelPngByCutId?.[cut.id]
  if (rendered && rendered.byteLength > 0) {
    return { ext: 'png', bytes: rendered }
  }
  const activeVisual = getActiveCutVisual(cut)
  if (activeVisual?.url) {
    const parsed = parseDataUrl(activeVisual.url)
    if (parsed && parsed.bytes.byteLength > 0) {
      const ext = mimeToExtension(parsed.mime)
      return { ext: ext === 'bin' ? 'png' : ext, bytes: parsed.bytes }
    }
  }
  return { ext: 'png', bytes: null }
}

export function exportStoryboardToCapCutDraft(
  doc: StoryboardDocument,
  opts: ExportCapCutOptions = {},
): AdapterExportResult<CapCutDraftContent> {
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, formatId)
  const canvas =
    CAPCUT_CANVAS_BY_RATIO[projection.meta.targetAspectRatio] ?? CAPCUT_CANVAS_BY_RATIO['9:16']
  const prefix = (opts.resourcePrefix ?? 'Resources/local').replace(/\/+$/, '')

  const videos: CapCutDraftContent['materials']['videos'] = []
  const texts: CapCutDraftContent['materials']['texts'] = []
  const videoSegments: CapCutDraftContent['tracks'][number]['segments'] = []
  const textSegments: CapCutDraftContent['tracks'][number]['segments'] = []

  let cursorUs = 0

  doc.cuts.forEach((cut, idx) => {
    const view = projection.cuts[idx]
    const durMs = view?.effectiveDurationMs ?? projection.meta.defaultDurationMs
    const durUs = Math.max(100_000, msToCapCutMicros(durMs))
    const code = `CUT_${String(idx + 1).padStart(3, '0')}`
    const matId = `mat_vid_${cut.id}`
    const media = resolveCutCapCutMedia(cut, opts)
    const fileName = `${code}.${media.ext}`

    videos.push({
      id: matId,
      type: 'photo',
      material_name: fileName,
      path: `${prefix}/${fileName}`,
      duration: durUs,
      width: canvas.width,
      height: canvas.height,
    })

    videoSegments.push({
      id: `seg_vid_${cut.id}`,
      material_id: matId,
      target_timerange: { start: cursorUs, duration: durUs },
      source_timerange: { start: 0, duration: durUs },
      enable_adjust: true,
      visible: true,
      extra_material_refs: [],
    })

    const spoken =
      stripOuterDialogueQuotes(cut.narrative.dialogue) ||
      cut.narrative.narration.trim() ||
      cut.narrative.caption.trim()

    if (spoken) {
      const txtMatId = `mat_txt_${cut.id}`
      texts.push({
        id: txtMatId,
        type: 'subtitle',
        content: JSON.stringify({
          text: spoken,
          styles: [{ range: [0, spoken.length], size: 7 }],
        }),
      })
      textSegments.push({
        id: `seg_txt_${cut.id}`,
        material_id: txtMatId,
        target_timerange: { start: cursorUs, duration: durUs },
        source_timerange: { start: 0, duration: durUs },
        enable_adjust: true,
        visible: true,
        extra_material_refs: [],
      })
    }

    cursorUs += durUs
  })

  const draft: CapCutDraftContent = {
    id: doc.id,
    version: 360000,
    name: doc.title || 'Frameiea CapCut Draft',
    fps: doc.fps || projection.meta.defaultFps,
    duration: cursorUs,
    canvas_config: canvas,
    materials: {
      videos,
      texts,
      audios: [],
      transitions: [],
      effects: [],
    },
    tracks: [
      {
        id: 'track_video_main',
        type: 'video',
        attribute: 0,
        flag: 0,
        segments: videoSegments,
      },
      ...(textSegments.length > 0
        ? [
            {
              id: 'track_text_subtitles',
              type: 'text' as const,
              attribute: 0,
              flag: 0,
              segments: textSegments,
            },
          ]
        : []),
    ],
    extra_info: {
      generator: 'Frameiea AUF v3 CapCut Adapter (Beta)',
      aufSpec: 'auf/3.0',
      documentId: doc.id,
    },
  }

  const diagnostics: AdapterDiagnostic[] = [
    {
      code: 'capcut_local_draft_beta',
      severity: 'info',
      message:
        'Experimental local draft format: close CapCut Desktop before unzipping into your CapCut Drafts directory. Cloud-encrypted CapCut templates are not supported.',
    },
  ]

  return {
    ok: true,
    output: draft,
    mimeType: 'application/json;charset=utf-8',
    suggestedExtension: '.json',
    report: {
      adapterId: 'capcut',
      targetLabel: CAPCUT_ADAPTER_DESCRIPTOR.name,
      direction: 'export',
      losslessFields: [
        'cuts.order & microsecond timing (target_timerange)',
        'canvas_config aspect ratio & fps',
        'dialogue/narration/caption -> text track subtitles',
      ],
      approximatedFields: ['visuals.sketch & overlays (flattened into panel PNGs inside draft ZIP)'],
      droppedFields: ['styleBible', 'inactive visual takes', 'webtoon gutters'],
      diagnostics,
    },
  }
}

/**
 * Packages a CapCut Desktop draft folder ZIP containing `draft_content.json`,
 * `draft_meta_info.json`, `Resources/local/CUT_001.png`..., and setup notes.
 */
export async function exportStoryboardToCapCutDraftZip(
  doc: StoryboardDocument,
  opts: ExportCapCutOptions = {},
): Promise<AdapterExportResult<Uint8Array>> {
  const res = exportStoryboardToCapCutDraft(doc, opts)
  const zip = new JSZip()
  const nowSec = Math.floor(Date.now() / 1000)

  zip.file('draft_content.json', JSON.stringify(res.output, null, 2), { compression: 'DEFLATE' })
  zip.file(
    'draft_meta_info.json',
    JSON.stringify(
      {
        draft_id: res.output.id,
        draft_name: res.output.name,
        draft_fold_path: '',
        tm_draft_create: nowSec * 1_000_000,
        tm_draft_modified: nowSec * 1_000_000,
        tm_duration: res.output.duration,
      },
      null,
      2,
    ),
    { compression: 'DEFLATE' },
  )
  zip.file(
    'README_CAPCUT.txt',
    [
      'Frameiea -> CapCut Desktop Local Draft (Beta)',
      '=============================================',
      '1. Completely close CapCut Desktop.',
      '2. Unzip this folder into your local CapCut Projects / com.lveditor.draft directory.',
      '3. Reopen CapCut Desktop to find this storyboard timeline ready to edit.',
      '',
      'Tip: For guaranteed cross-version NLE compatibility, you can also use OpenTimelineIO (.otioz) or .srt + PNGs.',
    ].join('\n'),
    { compression: 'DEFLATE' },
  )

  doc.cuts.forEach((cut, idx) => {
    const media = resolveCutCapCutMedia(cut, opts)
    if (media.bytes && media.bytes.byteLength > 0) {
      const code = `CUT_${String(idx + 1).padStart(3, '0')}`
      zip.file(`Resources/local/${code}.${media.ext}`, media.bytes, { compression: 'STORE' })
    }
  })

  const bytes = await zip.generateAsync({ type: 'uint8array' })
  return {
    ok: true,
    output: bytes,
    mimeType: 'application/zip',
    suggestedExtension: '.zip',
    report: res.report,
  }
}
