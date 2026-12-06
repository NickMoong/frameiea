/**
 * OpenTimelineIO (`.otio` & `.otioz`) Adapter for AUF v3 — ASWF Standard Compliant.
 *
 * Bridges Frameiea storyboards natively with DaVinci Resolve (Free & Studio),
 * Adobe Premiere Pro, Blender VSE/StoryLiner, Nuke Studio, OpenRV, and Python `opentimelineio`.
 *
 * Key guarantees:
 * 1. Official OTIO 0.15+ schema (`Timeline.1`, `Stack.1`, `Track.1`, `Clip.2` with
 *    `media_references` + `active_media_reference_key: "DEFAULT_MEDIA"`, `ExternalReference.1`,
 *    `MissingReference.1`, `Marker.2`, `RationalTime.1`, `TimeRange.1`).
 * 2. Official `.otioz` bundle layout (`version.txt` = `1.0.0`, compressed `content.otio`,
 *    flat `media/` directory stored uncompressed with `STORE` for zero-extract NLE streaming).
 * 3. Non-destructive Round-Trip Conformation (`conformStoryboardFromOtio`):
 *    Editors can trim cut durations and reorder clips in DaVinci Resolve or Premiere Pro,
 *    export `.otio`, and re-import into Frameiea to update ONLY timing & order while preserving
 *    all sketches, overlays, visual takes, Style Bible, and Character Anchors.
 *
 * Zero DOM dependencies — 100% unit-testable in Node.
 */
import JSZip from 'jszip'
import type {
  AdapterConformChange,
  AdapterConformResult,
  AdapterDiagnostic,
  AdapterExportResult,
  AdapterFormatDescriptor,
  AdapterImportResult,
  AdapterLossReport,
} from '@/core/adapters/types'
import { isZipBytes, mimeToExtension, parseDataUrl } from '@/core/archive'
import { inferFormatFromDoc, projectStoryForFormat } from '@/core/formats'
import { createEmptyCut, createEmptyStoryboard, getActiveCutVisual, reindexCuts } from '@/core/schema'
import {
  fpsToRationalRate,
  fromOtioRationalTime,
  msToFrames,
  msToRationalTime,
  rationalRateToNumber,
  rationalTimeToMs,
  toOtioRationalTime,
  toOtioTimeRange,
  type OtioRationalTime,
  type OtioTimeRange,
} from '@/core/time'
import type {
  FrameieaFormatId,
  StoryboardAct,
  StoryboardCut,
  StoryboardDocument,
} from '@/types/storyboard'

export const OTIO_ADAPTER_DESCRIPTOR: AdapterFormatDescriptor = {
  id: 'otio',
  name: 'OpenTimelineIO (.otio / .otioz)',
  extensions: ['.otio', '.otioz'],
  supportsImport: true,
  supportsExport: true,
  supportsConform: true,
  compatibleApps: [
    'DaVinci Resolve',
    'Adobe Premiere Pro',
    'Blender VSE / StoryLiner',
    'Nuke Studio',
    'OpenRV',
  ],
}

export const OTIOZ_SPEC_VERSION = '1.0.0'

export type OtioMarkerColor =
  | 'PINK'
  | 'RED'
  | 'ORANGE'
  | 'YELLOW'
  | 'GREEN'
  | 'CYAN'
  | 'BLUE'
  | 'PURPLE'
  | 'MAGENTA'
  | 'BLACK'
  | 'WHITE'

export interface OtioMarker {
  OTIO_SCHEMA: 'Marker.2'
  name: string
  marked_range: OtioTimeRange
  color: OtioMarkerColor
  comment: string
  metadata: Record<string, unknown>
}

export interface OtioExternalReference {
  OTIO_SCHEMA: 'ExternalReference.1'
  name: string
  target_url: string
  available_range: OtioTimeRange | null
  metadata: Record<string, unknown>
}

export interface OtioMissingReference {
  OTIO_SCHEMA: 'MissingReference.1'
  name: string
  available_range: OtioTimeRange | null
  metadata: Record<string, unknown>
}

export type OtioMediaReference = OtioExternalReference | OtioMissingReference

export interface OtioClip {
  OTIO_SCHEMA: 'Clip.2'
  name: string
  enabled: boolean
  source_range: OtioTimeRange
  effects: unknown[]
  markers: OtioMarker[]
  media_references: Record<string, OtioMediaReference>
  active_media_reference_key: string
  metadata: Record<string, unknown>
}

export interface OtioTrack {
  OTIO_SCHEMA: 'Track.1'
  name: string
  kind: 'Video' | 'Audio'
  enabled: boolean
  source_range: OtioTimeRange | null
  effects: unknown[]
  markers: OtioMarker[]
  children: OtioClip[]
  metadata: Record<string, unknown>
}

export interface OtioStack {
  OTIO_SCHEMA: 'Stack.1'
  name: string
  enabled: boolean
  source_range: OtioTimeRange | null
  effects: unknown[]
  markers: OtioMarker[]
  children: OtioTrack[]
  metadata: Record<string, unknown>
}

export interface OtioTimeline {
  OTIO_SCHEMA: 'Timeline.1'
  name: string
  global_start_time: OtioRationalTime
  tracks: OtioStack
  metadata: Record<string, unknown>
}

export interface ExportOtioOptions {
  formatId?: FrameieaFormatId
  /** Optional map of `cutId -> relative media path` (used by `.otioz` bundler, e.g. `media/CUT_001.png`). */
  mediaPathByCutId?: Record<string, string>
  /** Optional map of `candidateId -> relative media path` for multi-take `media_references`. */
  mediaPathByCandidateId?: Record<string, string>
  pretty?: boolean
}

export interface ExportOtiozOptions {
  formatId?: FrameieaFormatId
  /**
   * Optional pre-rendered PNG bytes per cut ID (e.g., Story-First beat cards + sketches + overlays
   * rendered in browser canvas so DaVinci Resolve / Premiere Pro display every panel immediately!).
   */
  renderedPanelPngByCutId?: Record<string, Uint8Array>
}

const ACT_TO_OTIO_COLOR: Record<StoryboardAct, OtioMarkerColor> = {
  intro: 'GREEN',
  event: 'BLUE',
  tension: 'ORANGE',
  climax: 'RED',
}

const OTIO_COLOR_TO_ACT: Partial<Record<string, StoryboardAct>> = {
  GREEN: 'intro',
  BLUE: 'event',
  CYAN: 'event',
  ORANGE: 'tension',
  YELLOW: 'tension',
  RED: 'climax',
  MAGENTA: 'climax',
}

function resolveDocRate(doc: StoryboardDocument, formatId: FrameieaFormatId): number {
  if (doc.timing?.fps) {
    return rationalRateToNumber(doc.timing.fps)
  }
  if (Number.isFinite(doc.fps) && doc.fps > 0) {
    return doc.fps
  }
  return formatId === 'shorts' ? 30 : 24
}

function buildClipName(cut: StoryboardCut, index: number): string {
  const code = `CUT_${String(index + 1).padStart(3, '0')}`
  const shot = cut.direction.shotSize?.trim()
  const rawSummary =
    cut.narrative.caption.trim() ||
    cut.narrative.action.trim() ||
    cut.narrative.dialogue.trim() ||
    cut.narrative.narration.trim()
  const snippet = rawSummary.replace(/\s+/g, ' ').slice(0, 36).trim()
  return [code, shot, snippet].filter(Boolean).join(' · ')
}

function buildMarkerComment(cut: StoryboardCut): string {
  const parts: string[] = []
  if (cut.direction.shotSize || cut.direction.cameraAngle || cut.direction.cameraMove) {
    parts.push(
      `Camera: ${[cut.direction.shotSize, cut.direction.cameraAngle, cut.direction.cameraMove]
        .filter(Boolean)
        .join(' / ')}`,
    )
  }
  if (cut.narrative.action.trim()) parts.push(`Action: ${cut.narrative.action.trim()}`)
  if (cut.narrative.dialogue.trim()) {
    const speaker = cut.narrative.speaker?.trim()
    parts.push(
      speaker
        ? `Dialogue (${speaker}): "${cut.narrative.dialogue.trim()}"`
        : `Dialogue: "${cut.narrative.dialogue.trim()}"`,
    )
  }
  if (cut.narrative.narration.trim()) parts.push(`Narration: ${cut.narrative.narration.trim()}`)
  if (cut.narrative.sfx.trim()) parts.push(`SFX: ${cut.narrative.sfx.trim()}`)
  if (cut.narrative.notes?.trim()) parts.push(`Notes: ${cut.narrative.notes.trim()}`)
  return parts.join('\n')
}

function buildMediaReference(
  name: string,
  targetUrl: string | null,
  availableRange: OtioTimeRange,
  meta: Record<string, unknown> = {},
): OtioMediaReference {
  if (targetUrl && !targetUrl.startsWith('data:')) {
    return {
      OTIO_SCHEMA: 'ExternalReference.1',
      name,
      target_url: targetUrl,
      available_range: availableRange,
      metadata: meta,
    }
  }
  return {
    OTIO_SCHEMA: 'MissingReference.1',
    name,
    available_range: availableRange,
    metadata: meta,
  }
}

/**
 * Exports an AUF StoryboardDocument to an official ASWF OpenTimelineIO (`Timeline.1`) JSON structure.
 */
export function exportStoryboardToOtio(
  doc: StoryboardDocument,
  opts: ExportOtioOptions = {},
): AdapterExportResult<OtioTimeline> {
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, formatId)
  const rate = resolveDocRate(doc, formatId)
  const diagnostics: AdapterDiagnostic[] = []

  let hasInlineDataUriWithoutBundle = false
  let hasSketches = false
  let hasOverlays = false

  const videoClips: OtioClip[] = doc.cuts.map((cut, idx) => {
    const view = projection.cuts[idx]
    const durationMs = view?.effectiveDurationMs ?? cut.direction.durationMs ?? projection.meta.defaultDurationMs
    const durationFrames =
      cut.formatOverrides?.[formatId]?.durationFrames ??
      cut.direction.durationFrames ??
      msToFrames(durationMs, rate)
    const safeFrames = Math.max(1, durationFrames)

    const sourceRange = toOtioTimeRange({
      startTime: { value: 0, rate },
      duration: { value: safeFrames, rate },
    })

    const activeVisual = getActiveCutVisual(cut)
    if (cut.visuals.sketch?.strokes.length) hasSketches = true
    if (cut.visuals.overlays.length > 0) hasOverlays = true

    const bundledCutPath = opts.mediaPathByCutId?.[cut.id]
    const defaultTargetUrl =
      bundledCutPath ??
      (activeVisual?.url && !activeVisual.url.startsWith('data:') ? activeVisual.url : null)

    if (!bundledCutPath && activeVisual?.url?.startsWith('data:')) {
      hasInlineDataUriWithoutBundle = true
    }

    const cutCode = `CUT_${String(idx + 1).padStart(3, '0')}`
    const mediaReferences: Record<string, OtioMediaReference> = {
      DEFAULT_MEDIA: buildMediaReference(cutCode, defaultTargetUrl, sourceRange, {
        ...(activeVisual ? { frameieaCandidateId: activeVisual.id, source: activeVisual.source } : {}),
      }),
    }

    // Map additional visual takes into OTIO Clip.2 multi-representation media_references
    cut.visuals.candidates.forEach((cand, candIdx) => {
      const takeKey = `TAKE_${candIdx + 1}`
      const candPath = opts.mediaPathByCandidateId?.[cand.id]
      const candUrl = candPath ?? (!cand.url.startsWith('data:') ? cand.url : null)
      if (candUrl) {
        mediaReferences[takeKey] = buildMediaReference(
          cand.label || `${cutCode}_${takeKey}`,
          candUrl,
          sourceRange,
          { frameieaCandidateId: cand.id, source: cand.source },
        )
      }
    })

    const markerComment = buildMarkerComment(cut)
    const markers: OtioMarker[] = []
    if (markerComment || cut.narrative.act) {
      markers.push({
        OTIO_SCHEMA: 'Marker.2',
        name: cut.narrative.act
          ? `${cutCode} [${cut.narrative.act.toUpperCase()}]`
          : cutCode,
        marked_range: toOtioTimeRange({
          startTime: { value: 0, rate },
          duration: { value: Math.min(safeFrames, Math.max(1, Math.round(rate * 0.5))), rate },
        }),
        color: cut.narrative.act ? ACT_TO_OTIO_COLOR[cut.narrative.act] : 'CYAN',
        comment: markerComment,
        metadata: {
          frameiea: {
            cutId: cut.id,
            act: cut.narrative.act ?? null,
            shotSize: cut.direction.shotSize ?? null,
          },
        },
      })
    }

    return {
      OTIO_SCHEMA: 'Clip.2',
      name: buildClipName(cut, idx),
      enabled: true,
      source_range: sourceRange,
      effects: [],
      markers,
      media_references: mediaReferences,
      active_media_reference_key: 'DEFAULT_MEDIA',
      metadata: {
        frameiea: {
          spec: 'auf/3.0',
          cutId: cut.id,
          cutCode,
          order: idx,
          sceneId: cut.sceneId ?? null,
          formatId,
          aspectRatio: view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio,
          act: cut.narrative.act ?? null,
          shotSize: cut.direction.shotSize ?? null,
          cameraAngle: cut.direction.cameraAngle ?? null,
          cameraMove: cut.direction.cameraMove ?? null,
          transition: cut.direction.transition ?? null,
          action: cut.narrative.action,
          dialogue: cut.narrative.dialogue,
          narration: cut.narrative.narration,
          sfx: cut.narrative.sfx,
          caption: cut.narrative.caption,
          speaker: cut.narrative.speaker ?? null,
          notes: cut.narrative.notes ?? null,
        },
      },
    }
  })

  if (hasInlineDataUriWithoutBundle) {
    diagnostics.push({
      code: 'otio_inline_media_omitted',
      severity: 'warn',
      message:
        'Inline base64 images are represented as MissingReference in standalone .otio. Export .otioz to bundle panel media for Resolve/Premiere.',
    })
  }

  const tracks: OtioTrack[] = [
    {
      OTIO_SCHEMA: 'Track.1',
      name: `Storyboard V1 (${formatId.toUpperCase()})`,
      kind: 'Video',
      enabled: true,
      source_range: null,
      effects: [],
      markers: [],
      children: videoClips,
      metadata: {
        frameiea: {
          role: 'storyboard_video',
          formatId,
          aspectRatio: projection.meta.targetAspectRatio,
        },
      },
    },
  ]

  // Export optional AUF v3 audioTracks into OTIO Audio Tracks
  for (const audioTrack of doc.audioTracks ?? []) {
    const audioClips: OtioClip[] = audioTrack.clips.map((clip, cIdx) => {
      const clipRange = toOtioTimeRange({
        startTime: { value: 0, rate },
        duration: msToRationalTime(clip.durationMs, rate),
      })
      const assetUri = clip.assetId ? doc.assets?.[clip.assetId]?.uri : clip.uri
      return {
        OTIO_SCHEMA: 'Clip.2',
        name: clip.name || `${audioTrack.name}_${cIdx + 1}`,
        enabled: true,
        source_range: clipRange,
        effects: [],
        markers: [],
        media_references: {
          DEFAULT_MEDIA: buildMediaReference(
            clip.name || clip.id,
            assetUri && !assetUri.startsWith('data:') ? assetUri : null,
            clipRange,
          ),
        },
        active_media_reference_key: 'DEFAULT_MEDIA',
        metadata: {
          frameiea: {
            audioClipId: clip.id,
            cutId: clip.cutId ?? null,
            role: audioTrack.role,
          },
        },
      }
    })

    tracks.push({
      OTIO_SCHEMA: 'Track.1',
      name: audioTrack.name,
      kind: 'Audio',
      enabled: !audioTrack.muted,
      source_range: null,
      effects: [],
      markers: [],
      children: audioClips,
      metadata: {
        frameiea: {
          audioTrackId: audioTrack.id,
          role: audioTrack.role,
        },
      },
    })
  }

  const timeline: OtioTimeline = {
    OTIO_SCHEMA: 'Timeline.1',
    name: doc.title || 'Frameiea Storyboard',
    global_start_time: toOtioRationalTime({ value: 0, rate }),
    tracks: {
      OTIO_SCHEMA: 'Stack.1',
      name: 'tracks',
      enabled: true,
      source_range: null,
      effects: [],
      markers: [],
      children: tracks,
      metadata: {},
    },
    metadata: {
      frameiea: {
        spec: 'auf/3.0',
        documentId: doc.id,
        projectId: doc.projectId,
        formatId,
        aspectRatio: projection.meta.targetAspectRatio,
        fps: doc.timing?.fps ?? fpsToRationalRate(rate),
        styleBible: doc.styleBible ?? null,
      },
    },
  }

  const droppedFields: string[] = []
  if (hasSketches && !opts.mediaPathByCutId) {
    droppedFields.push('visuals.sketch (vector strokes — flattened when exporting .otioz)')
  }
  if (hasOverlays && !opts.mediaPathByCutId) {
    droppedFields.push('visuals.overlays (speech bubbles — flattened when exporting .otioz)')
  }

  const report: AdapterLossReport = {
    adapterId: 'otio',
    targetLabel: OTIO_ADAPTER_DESCRIPTOR.name,
    direction: 'export',
    losslessFields: [
      'cuts.order',
      'cuts.id (metadata.frameiea.cutId)',
      'direction.durationMs / durationFrames (RationalTime)',
      'narrative (markers + clip metadata)',
      'audioTracks',
    ],
    approximatedFields: [
      ...(opts.mediaPathByCutId
        ? ['visuals.sketch & overlays (flattened into panel PNGs inside .otioz)']
        : []),
      'narrative.act (mapped to OTIO marker color)',
    ],
    droppedFields: [
      ...droppedFields,
      'direction.gutterAfterPx (webtoon vertical spacing)',
      'views.canvas (spatial node positions)',
    ],
    diagnostics,
  }

  return {
    ok: true,
    output: timeline,
    mimeType: 'application/json;charset=utf-8',
    suggestedExtension: '.otio',
    report,
  }
}

export function serializeOtioTimeline(timeline: OtioTimeline, pretty = true): string {
  return pretty ? JSON.stringify(timeline, null, 2) : JSON.stringify(timeline)
}

/**
 * Packages an AUF StoryboardDocument into an official ASWF `.otioz` bundle archive:
 *   - `version.txt` (`1.0.0`)
 *   - `content.otio` (DEFLATE JSON referencing `media/CUT_001.png` etc.)
 *   - `media/...` (flat directory, stored with `STORE` / uncompressed per ASWF OTIOZ spec)
 */
export async function exportStoryboardToOtioz(
  doc: StoryboardDocument,
  opts: ExportOtiozOptions = {},
): Promise<AdapterExportResult<Uint8Array>> {
  const zip = new JSZip()
  const mediaPathByCutId: Record<string, string> = {}
  const mediaPathByCandidateId: Record<string, string> = {}
  const usedBasenames = new Set<string>()

  const reserveMediaPath = (preferredName: string): string => {
    let candidate = preferredName
    let suffix = 1
    while (usedBasenames.has(candidate)) {
      const dot = preferredName.lastIndexOf('.')
      if (dot > 0) {
        candidate = `${preferredName.slice(0, dot)}_${suffix}${preferredName.slice(dot)}`
      } else {
        candidate = `${preferredName}_${suffix}`
      }
      suffix += 1
    }
    usedBasenames.add(candidate)
    return `media/${candidate}`
  }

  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const cutCode = `CUT_${String(i + 1).padStart(3, '0')}`
    const renderedPng = opts.renderedPanelPngByCutId?.[cut.id]

    if (renderedPng && renderedPng.byteLength > 0) {
      const relPath = reserveMediaPath(`${cutCode}.png`)
      // ASWF OTIOZ spec: media entries are stored uncompressed (STORE) for direct host streaming.
      zip.file(relPath, renderedPng, { compression: 'STORE' })
      mediaPathByCutId[cut.id] = relPath
    } else {
      const activeVisual = getActiveCutVisual(cut)
      if (activeVisual?.url) {
        const parsed = parseDataUrl(activeVisual.url)
        if (parsed) {
          const ext = mimeToExtension(parsed.mime)
          const relPath = reserveMediaPath(`${cutCode}.${ext}`)
          zip.file(relPath, parsed.bytes, { compression: 'STORE' })
          mediaPathByCutId[cut.id] = relPath
          mediaPathByCandidateId[activeVisual.id] = relPath
        }
      }
    }

    // Also bundle any secondary inline takes for OTIO Clip.2 multi-take switching
    cut.visuals.candidates.forEach((cand, candIdx) => {
      if (mediaPathByCandidateId[cand.id]) return
      const parsed = parseDataUrl(cand.url)
      if (!parsed) return
      const ext = mimeToExtension(parsed.mime)
      const relPath = reserveMediaPath(`${cutCode}_T${candIdx + 1}.${ext}`)
      zip.file(relPath, parsed.bytes, { compression: 'STORE' })
      mediaPathByCandidateId[cand.id] = relPath
    })
  }

  const otioResult = exportStoryboardToOtio(doc, {
    formatId: opts.formatId,
    mediaPathByCutId,
    mediaPathByCandidateId,
  })

  zip.file('version.txt', `${OTIOZ_SPEC_VERSION}\n`, { compression: 'DEFLATE' })
  zip.file('content.otio', serializeOtioTimeline(otioResult.output, true), {
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })

  const bytes = await zip.generateAsync({ type: 'uint8array' })

  return {
    ok: true,
    output: bytes,
    mimeType: 'application/zip',
    suggestedExtension: '.otioz',
    report: {
      ...otioResult.report,
      targetLabel: 'OpenTimelineIO Bundle (.otioz)',
    },
  }
}

interface ParsedOtioClipInfo {
  name: string
  durationMs: number
  durationFrames: number
  rate: number
  frameieaMeta?: Record<string, unknown>
  markerAct?: StoryboardAct
  markerComment?: string
  mediaTargetUrl?: string
}

function extractPrimaryVideoClips(raw: unknown):
  | {
      ok: true
      timelineName: string
      fps: number
      timelineFrameieaMeta?: Record<string, unknown>
      clips: ParsedOtioClipInfo[]
    }
  | { ok: false; reason: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'Invalid OTIO JSON: expected a root object' }
  }
  const obj = raw as Record<string, unknown>
  if (typeof obj.OTIO_SCHEMA !== 'string' || !obj.OTIO_SCHEMA.startsWith('Timeline.')) {
    return {
      ok: false,
      reason: `Invalid OTIO JSON: expected OTIO_SCHEMA "Timeline.1", received "${String(obj.OTIO_SCHEMA)}"`,
    }
  }

  const globalStart = fromOtioRationalTime(obj.global_start_time)
  let fps = globalStart?.rate ?? 24

  const tracksStack = obj.tracks as Record<string, unknown> | undefined
  const trackList = Array.isArray(tracksStack?.children) ? tracksStack.children : []

  // Pick the first Video track (or first track if kind is omitted)
  const videoTrack =
    trackList.find((t) => {
      if (!t || typeof t !== 'object') return false
      const kind = (t as Record<string, unknown>).kind
      return kind === 'Video' || kind === undefined
    }) ?? trackList[0]

  const children =
    videoTrack && typeof videoTrack === 'object' && Array.isArray((videoTrack as Record<string, unknown>).children)
      ? ((videoTrack as Record<string, unknown>).children as unknown[])
      : []

  const clips: ParsedOtioClipInfo[] = []

  for (const item of children) {
    if (!item || typeof item !== 'object') continue
    const clip = item as Record<string, unknown>
    const schema = String(clip.OTIO_SCHEMA ?? '')
    if (!schema.startsWith('Clip.')) continue

    const sourceRange = clip.source_range as Record<string, unknown> | undefined
    const durRt = fromOtioRationalTime(sourceRange?.duration)

    // Support both Clip.2 (`media_references`) and legacy Clip.1 (`media_reference`)
    let activeMediaRef: Record<string, unknown> | undefined
    if (clip.media_references && typeof clip.media_references === 'object') {
      const refsMap = clip.media_references as Record<string, unknown>
      const activeKey =
        typeof clip.active_media_reference_key === 'string'
          ? clip.active_media_reference_key
          : 'DEFAULT_MEDIA'
      activeMediaRef = (refsMap[activeKey] ?? refsMap.DEFAULT_MEDIA) as
        | Record<string, unknown>
        | undefined
    } else if (clip.media_reference && typeof clip.media_reference === 'object') {
      activeMediaRef = clip.media_reference as Record<string, unknown>
    }

    const availRange = activeMediaRef?.available_range as Record<string, unknown> | undefined
    const effectiveDur = durRt ?? fromOtioRationalTime(availRange?.duration) ?? { value: fps * 2, rate: fps }
    if (!globalStart && effectiveDur.rate > 0) {
      fps = effectiveDur.rate
    }

    const clipMeta = (clip.metadata as Record<string, unknown> | undefined) ?? {}
    const frameieaMeta =
      clipMeta.frameiea && typeof clipMeta.frameiea === 'object'
        ? (clipMeta.frameiea as Record<string, unknown>)
        : undefined

    const markers = Array.isArray(clip.markers) ? clip.markers : []
    const firstMarker = markers[0] as Record<string, unknown> | undefined
    const markerColor = typeof firstMarker?.color === 'string' ? firstMarker.color.toUpperCase() : undefined
    const markerAct = markerColor ? OTIO_COLOR_TO_ACT[markerColor] : undefined
    const markerComment = typeof firstMarker?.comment === 'string' ? firstMarker.comment : undefined

    const mediaTargetUrl =
      typeof activeMediaRef?.target_url === 'string' ? activeMediaRef.target_url : undefined

    clips.push({
      name: typeof clip.name === 'string' ? clip.name : `Clip ${clips.length + 1}`,
      durationMs: rationalTimeToMs(effectiveDur),
      durationFrames: Math.max(0, Math.round(effectiveDur.value)),
      rate: effectiveDur.rate,
      frameieaMeta,
      markerAct,
      markerComment,
      mediaTargetUrl,
    })
  }

  const rootMeta = (obj.metadata as Record<string, unknown> | undefined) ?? {}
  const timelineFrameieaMeta =
    rootMeta.frameiea && typeof rootMeta.frameiea === 'object'
      ? (rootMeta.frameiea as Record<string, unknown>)
      : undefined

  return {
    ok: true,
    timelineName: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Imported OTIO Timeline',
    fps,
    timelineFrameieaMeta,
    clips,
  }
}

/**
 * Extracts `content.otio` JSON text from either a raw `.otio` string or an `.otioz` ZIP buffer.
 */
export async function readOtioPayload(
  input: string | Uint8Array,
): Promise<{ ok: true; otioText: string; mediaByRelPath: Map<string, Uint8Array> } | { ok: false; reason: string }> {
  if (typeof input === 'string') {
    return { ok: true, otioText: input, mediaByRelPath: new Map() }
  }
  if (!isZipBytes(input)) {
    const text = new TextDecoder().decode(input)
    return { ok: true, otioText: text, mediaByRelPath: new Map() }
  }
  try {
    const zip = await JSZip.loadAsync(input)
    const contentEntry = zip.file('content.otio')
    if (!contentEntry) {
      return { ok: false, reason: 'Invalid .otioz archive: missing content.otio' }
    }
    const otioText = await contentEntry.async('string')
    const mediaByRelPath = new Map<string, Uint8Array>()
    const entries = Object.values(zip.files)
    for (const entry of entries) {
      if (!entry.dir && entry.name.startsWith('media/')) {
        mediaByRelPath.set(entry.name, await entry.async('uint8array'))
      }
    }
    return { ok: true, otioText, mediaByRelPath }
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? `Failed to read .otioz archive: ${err.message}` : 'Corrupt .otioz archive',
    }
  }
}

/**
 * Imports a standalone `.otio` JSON string as a brand-new AUF v3 StoryboardDocument.
 */
export function importOtioToStoryboard(rawOtioJson: string): AdapterImportResult {
  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(rawOtioJson)
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? `Invalid OTIO JSON: ${err.message}` : 'Invalid OTIO JSON',
    }
  }

  const extracted = extractPrimaryVideoClips(parsedJson)
  if (!extracted.ok) return extracted

  const tlMeta = extracted.timelineFrameieaMeta
  const rawFormat = tlMeta?.formatId
  const activeFormat: FrameieaFormatId =
    rawFormat === 'webtoon' ||
    rawFormat === 'film' ||
    rawFormat === 'shorts' ||
    rawFormat === 'sns' ||
    rawFormat === 'animation'
      ? rawFormat
      : 'film'

  const doc = createEmptyStoryboard('otio-import', {
    title: extracted.timelineName,
    preset: activeFormat === 'shorts' ? 'shorts' : activeFormat === 'animation' ? 'animation' : 'standard',
    fps: extracted.fps,
    defaultAspectRatio: activeFormat === 'shorts' ? '9:16' : activeFormat === 'animation' ? '4:3' : '16:9',
    activeFormat,
  })

  const cuts: StoryboardCut[] = extracted.clips.map((clip, idx) => {
    const fm = clip.frameieaMeta
    const actCandidate = typeof fm?.act === 'string' ? (fm.act as StoryboardAct) : clip.markerAct
    const validAct: StoryboardAct | undefined =
      actCandidate === 'intro' ||
      actCandidate === 'event' ||
      actCandidate === 'tension' ||
      actCandidate === 'climax'
        ? actCandidate
        : undefined

    const cutId = typeof fm?.cutId === 'string' && fm.cutId.trim() ? fm.cutId.trim() : undefined

    return createEmptyCut(idx, {
      ...(cutId ? { id: cutId } : {}),
      externalIds: { otioClipName: clip.name },
      narrative: {
        ...(validAct ? { act: validAct } : {}),
        action:
          typeof fm?.action === 'string'
            ? fm.action
            : clip.markerComment || clip.name,
        dialogue: typeof fm?.dialogue === 'string' ? fm.dialogue : '',
        narration: typeof fm?.narration === 'string' ? fm.narration : '',
        sfx: typeof fm?.sfx === 'string' ? fm.sfx : '',
        caption: typeof fm?.caption === 'string' ? fm.caption : '',
        ...(typeof fm?.speaker === 'string' ? { speaker: fm.speaker } : {}),
        ...(typeof fm?.notes === 'string' ? { notes: fm.notes } : {}),
      },
      direction: {
        shotSize: typeof fm?.shotSize === 'string' ? fm.shotSize : 'MS',
        ...(typeof fm?.cameraAngle === 'string' ? { cameraAngle: fm.cameraAngle } : {}),
        ...(typeof fm?.cameraMove === 'string' ? { cameraMove: fm.cameraMove } : {}),
        ...(typeof fm?.transition === 'string' ? { transition: fm.transition } : {}),
        durationMs: clip.durationMs,
        durationFrames: clip.durationFrames,
      },
      visuals: {
        candidates:
          clip.mediaTargetUrl && /^https?:\/\//i.test(clip.mediaTargetUrl)
            ? [
                {
                  id: `cand_otio_${idx + 1}`,
                  kind: /\.(mp4|mov|webm)$/i.test(clip.mediaTargetUrl) ? 'video' : 'image',
                  url: clip.mediaTargetUrl,
                  source: 'external',
                  createdAt: Date.now(),
                  label: clip.name,
                },
              ]
            : [],
        overlays: [],
      },
    })
  })

  const finalDoc: StoryboardDocument = {
    ...doc,
    cuts: reindexCuts(cuts),
    extensionsUsed: ['ext_otio'],
    updatedAt: Date.now(),
  }

  return {
    ok: true,
    doc: finalDoc,
    report: {
      adapterId: 'otio',
      targetLabel: OTIO_ADAPTER_DESCRIPTOR.name,
      direction: 'import',
      losslessFields: ['timeline.name', 'timing.fps', 'clips.order', 'clips.duration', 'markers'],
      approximatedFields: ['clips.name -> narrative.action (when Frameiea metadata absent)'],
      droppedFields: ['NLE-proprietary effects & color grading'],
      diagnostics: [],
    },
  }
}

/**
 * Non-Destructive Round-Trip Conformation (Toon Boom Storyboard Pro / MovieLabs OMC pattern):
 *
 * Applies editorial timing & cut-order edits from an external OTIO timeline (e.g. trimmed in
 * DaVinci Resolve or Premiere Pro) onto an existing Frameiea document WITHOUT destroying
 * sketches, overlays, visual takes, Style Bible, Character Anchors, or custom passthrough fields!
 */
export function conformStoryboardFromOtio(
  existingDoc: StoryboardDocument,
  rawOtioJson: string,
  opts: { formatId?: FrameieaFormatId; appendUnmatchedExistingCuts?: boolean } = {},
): AdapterConformResult {
  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(rawOtioJson)
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? `Invalid OTIO JSON: ${err.message}` : 'Invalid OTIO JSON',
    }
  }

  const extracted = extractPrimaryVideoClips(parsedJson)
  if (!extracted.ok) return extracted

  const cutById = new Map<string, { cut: StoryboardCut; originalIndex: number }>()
  const cutByCode = new Map<string, { cut: StoryboardCut; originalIndex: number }>()

  existingDoc.cuts.forEach((cut, idx) => {
    cutById.set(cut.id, { cut, originalIndex: idx })
    cutByCode.set(`CUT_${String(idx + 1).padStart(3, '0')}`, { cut, originalIndex: idx })
    if (cut.externalIds?.otio) {
      cutById.set(cut.externalIds.otio, { cut, originalIndex: idx })
    }
  })

  const matchedCutIds = new Set<string>()
  const conformedCuts: StoryboardCut[] = []
  const changes: AdapterConformChange[] = []
  const diagnostics: AdapterDiagnostic[] = []
  let unmatchedClips = 0

  for (const clip of extracted.clips) {
    const metaCutId =
      typeof clip.frameieaMeta?.cutId === 'string' ? clip.frameieaMeta.cutId : undefined
    const codeMatch = clip.name.match(/\b(CUT_\d{3})\b/i)?.[1]?.toUpperCase()

    const found =
      (metaCutId ? cutById.get(metaCutId) : undefined) ??
      (codeMatch ? cutByCode.get(codeMatch) : undefined)

    if (!found || matchedCutIds.has(found.cut.id)) {
      unmatchedClips += 1
      diagnostics.push({
        code: 'otio_unmatched_clip',
        severity: 'info',
        message: `OTIO clip "${clip.name}" did not match any existing cut ID and was skipped during conform.`,
      })
      continue
    }

    matchedCutIds.add(found.cut.id)
    const nextIndex = conformedCuts.length
    const prevDurationMs =
      opts.formatId
        ? (found.cut.formatOverrides?.[opts.formatId]?.durationMs ?? found.cut.direction.durationMs)
        : found.cut.direction.durationMs

    const updatedCut: StoryboardCut = opts.formatId
      ? {
          ...found.cut,
          externalIds: { ...(found.cut.externalIds ?? {}), otioClipName: clip.name },
          formatOverrides: {
            ...(found.cut.formatOverrides ?? {}),
            [opts.formatId]: {
              ...(found.cut.formatOverrides?.[opts.formatId] ?? {}),
              durationMs: clip.durationMs,
              durationFrames: clip.durationFrames,
            },
          },
        }
      : {
          ...found.cut,
          externalIds: { ...(found.cut.externalIds ?? {}), otioClipName: clip.name },
          direction: {
            ...found.cut.direction,
            durationMs: clip.durationMs,
            durationFrames: clip.durationFrames,
          },
        }

    conformedCuts.push(updatedCut)
    changes.push({
      cutId: found.cut.id,
      cutIndexBefore: found.originalIndex,
      cutIndexAfter: nextIndex,
      previousDurationMs: prevDurationMs,
      nextDurationMs: clip.durationMs,
      durationDeltaMs: prevDurationMs !== undefined ? clip.durationMs - prevDurationMs : 0,
      reordered: found.originalIndex !== nextIndex,
    })
  }

  let preservedUnmatchedCuts = 0
  if (opts.appendUnmatchedExistingCuts !== false) {
    for (const cut of existingDoc.cuts) {
      if (!matchedCutIds.has(cut.id)) {
        conformedCuts.push(cut)
        preservedUnmatchedCuts += 1
      }
    }
  }

  if (matchedCutIds.size === 0) {
    return {
      ok: false,
      reason: 'No clips in the OTIO file matched any cuts in the current storyboard.',
    }
  }

  const nextExtensionsUsed = Array.from(
    new Set([...(existingDoc.extensionsUsed ?? []), 'auf_nle_conform', 'ext_otio']),
  )

  const conformedDoc: StoryboardDocument = {
    ...existingDoc,
    fps: extracted.fps,
    timing: {
      ...(existingDoc.timing ?? {}),
      fps: fpsToRationalRate(extracted.fps),
    },
    extensionsUsed: nextExtensionsUsed,
    cuts: reindexCuts(conformedCuts),
    updatedAt: Date.now(),
  }

  return {
    ok: true,
    doc: conformedDoc,
    matchedCuts: matchedCutIds.size,
    unmatchedClips,
    preservedUnmatchedCuts,
    changes,
    report: {
      adapterId: 'otio',
      targetLabel: OTIO_ADAPTER_DESCRIPTOR.name,
      direction: 'conform',
      losslessFields: [
        'cuts.order (conformed)',
        'direction.durationMs & durationFrames (conformed)',
        'visuals (sketches, takes, overlays preserved untouched)',
        'styleBible & characterAnchors (preserved untouched)',
      ],
      approximatedFields: [],
      droppedFields: ['unmatched NLE effects'],
      diagnostics,
    },
  }
}
