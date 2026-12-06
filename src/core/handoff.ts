import { addCellRef, resolveCellRefs, type CellRef, type EncyRefSource } from '@/core/cellRefs'
import { stripOuterDialogueQuotes } from '@/core/dialogue'
import { getFormatMeta, inferFormatFromDoc } from '@/core/formats'
import type {
  FrameieaFormatId,
  StoryboardAct,
  StoryboardAspectRatio,
  StoryboardCut,
  StoryboardDocument,
  StoryStyleBible,
} from '@/types/storyboard'

export type ExternalHandoffTarget =
  | 'midjourney'
  | 'kling_video'
  | 'runway_video'
  | 'veo_video'
  | 'comfy_external'
  | 'generic'

export interface FormatExternalCutOptions {
  genre?: string
  liveEntries?: EncyRefSource[]
  defaultAspectRatio?: StoryboardAspectRatio
  styleBible?: StoryStyleBible
  characterAnchors?: CellRef[]
  formatId?: FrameieaFormatId
  fps?: number
}

const MJ_ASPECT_MAP: Record<StoryboardAspectRatio, string> = {
  '16:9': '16:9',
  '9:16': '9:16',
  '4:3': '4:3',
  '1:1': '1:1',
  webtoon: '2:3',
}

const ACT_MOOD_MAP: Record<StoryboardAct, string> = {
  intro: 'establishing atmospheric mood',
  event: 'clear narrative progression',
  tension: 'dramatic rising tension',
  climax: 'intense climactic energy',
}

function resolveCutAspectRatio(cut: StoryboardCut, opts: FormatExternalCutOptions): StoryboardAspectRatio {
  if (opts.formatId) {
    const hasCustomOverride =
      cut.direction.aspectRatio !== undefined &&
      cut.direction.aspectRatio !== opts.defaultAspectRatio
    if (hasCustomOverride && cut.direction.aspectRatio) {
      return cut.direction.aspectRatio
    }
    return getFormatMeta(opts.formatId).targetAspectRatio
  }
  return cut.direction.aspectRatio ?? opts.defaultAspectRatio ?? '4:3'
}

function resolveCutDurationMs(cut: StoryboardCut, opts: FormatExternalCutOptions): number {
  if (typeof cut.direction.durationMs === 'number') return cut.direction.durationMs
  if (opts.formatId) return getFormatMeta(opts.formatId).defaultDurationMs
  return 3000
}

function mergeCutAndAnchorRefs(cut: StoryboardCut, opts: FormatExternalCutOptions): CellRef[] {
  let merged: CellRef[] = []
  for (const anchor of opts.characterAnchors ?? []) {
    merged = addCellRef(merged, anchor)
  }
  for (const ref of cut.refs) {
    merged = addCellRef(merged, ref)
  }
  return resolveCellRefs(merged, opts.liveEntries ?? [])
}

function buildComfyCutPayload(
  cut: StoryboardCut,
  cutIndex: number,
  opts: FormatExternalCutOptions,
) {
  const cutCode = `CUT_${String(cutIndex + 1).padStart(3, '0')}`
  const ratio = resolveCutAspectRatio(cut, opts)
  const durationMs = resolveCutDurationMs(cut, opts)
  const fps = opts.fps ?? (opts.formatId ? getFormatMeta(opts.formatId).defaultFps : 24)
  const resolvedRefs = mergeCutAndAnchorRefs(cut, opts)
  const visualSummary = resolvedRefs
    .map((r) => (r.summary ? `${r.title}: ${r.summary}` : r.title))
    .filter(Boolean)
    .join(' | ')
  const cameraDesc = [cut.direction.shotSize, cut.direction.cameraAngle, cut.direction.cameraMove]
    .filter(Boolean)
    .join(', ')
  const sceneCore = cut.externalBrief?.trim() || cut.narrative.action.trim() || '(No scene description)'
  const actMood = cut.narrative.act ? ACT_MOOD_MAP[cut.narrative.act] : undefined
  const visualStyle = opts.styleBible?.visualStyle?.trim()
  const genre = opts.styleBible?.genre?.trim() || opts.genre?.trim()
  const negativePrompt = opts.styleBible?.negativePrompt?.trim() || undefined
  const continuityNotes = opts.styleBible?.continuityNotes?.trim() || undefined

  const positivePrompt = [
    cameraDesc,
    sceneCore,
    visualSummary,
    visualStyle,
    actMood,
    genre ? `${genre} genre` : '',
    continuityNotes,
  ]
    .filter(Boolean)
    .join(', ')

  return {
    cut: cutCode,
    ...(opts.formatId ? { formatId: opts.formatId } : {}),
    aspectRatio: ratio,
    durationMs,
    fps,
    ...(cut.narrative.act ? { act: cut.narrative.act } : {}),
    positivePrompt,
    ...(negativePrompt ? { negativePrompt } : {}),
    dialogue: stripOuterDialogueQuotes(cut.narrative.dialogue) || undefined,
    narration: cut.narrative.narration.trim() || undefined,
    sfx: cut.narrative.sfx.trim() || undefined,
    refs: resolvedRefs.map((r) => ({
      id: r.id,
      title: r.title,
      type: r.type,
      visual: r.summary,
    })),
  }
}

export function formatCutForExternalTool(
  cut: StoryboardCut,
  cutIndex: number,
  target: ExternalHandoffTarget,
  opts: FormatExternalCutOptions = {},
): string {
  const cutCode = `CUT_${String(cutIndex + 1).padStart(3, '0')}`
  const ratio = resolveCutAspectRatio(cut, opts)
  const resolvedRefs = mergeCutAndAnchorRefs(cut, opts)
  const visualSummary = resolvedRefs
    .map((r) => (r.summary ? `${r.title}: ${r.summary}` : r.title))
    .filter(Boolean)
    .join(' | ')
  const cameraDesc = [cut.direction.shotSize, cut.direction.cameraAngle, cut.direction.cameraMove]
    .filter(Boolean)
    .join(', ')
  const sceneCore = cut.externalBrief?.trim() || cut.narrative.action.trim() || '(No scene description)'
  const durationMs = resolveCutDurationMs(cut, opts)
  const durationSec = (durationMs / 1000).toFixed(1)

  const visualStyle = opts.styleBible?.visualStyle?.trim()
  const genre = opts.styleBible?.genre?.trim() || opts.genre?.trim()
  const negativePrompt = opts.styleBible?.negativePrompt?.trim()
  const continuityNotes = opts.styleBible?.continuityNotes?.trim()
  const actMood = cut.narrative.act ? ACT_MOOD_MAP[cut.narrative.act] : ''
  const cleanDial = stripOuterDialogueQuotes(cut.narrative.dialogue)
  const narration = cut.narrative.narration.trim()
  const sfx = cut.narrative.sfx.trim()

  if (target === 'midjourney') {
    const pieces = [
      cameraDesc,
      sceneCore,
      visualSummary,
      visualStyle,
      actMood,
      genre ? `${genre} mood` : '',
      continuityNotes,
    ]
      .filter(Boolean)
      .join(', ')
    const noFlag = negativePrompt ? ` --no ${negativePrompt}` : ''
    return `[${cutCode}] ${pieces} --ar ${MJ_ASPECT_MAP[ratio] ?? '4:3'}${noFlag} --v 6.1`
  }

  if (target === 'kling_video') {
    const headerMeta =
      typeof cut.direction.durationMs === 'number' || opts.formatId
        ? `[${cutCode}] (${durationSec}s · ${ratio})`
        : `[${cutCode}] (${ratio} · Image/Text-to-Video Prompt)`
    return [
      headerMeta,
      `Scene/Action: ${sceneCore}`,
      cameraDesc ? `Camera & Shot: ${cameraDesc}` : 'Camera & Shot: subtle natural movement matching scene framing',
      visualStyle ? `Style Bible: ${visualStyle}${genre ? ` (${genre})` : ''}` : genre ? `Genre Mood: ${genre}` : '',
      actMood ? `Beat Mood: ${actMood}` : '',
      visualSummary ? `Subject Refs: ${visualSummary}` : '',
      cleanDial ? `Dialogue Cue: "${cleanDial}"` : '',
      narration ? `Narration Cue: ${narration}` : '',
      sfx ? `Audio/SFX: ${sfx}` : '',
      negativePrompt ? `Avoid: ${negativePrompt}` : '',
      continuityNotes
        ? `Continuity: ${continuityNotes}`
        : !cut.direction.cameraMove
          ? 'Motion Note: keep character appearance consistent with attached reference'
          : '',
    ]
      .filter(Boolean)
      .join('\n')
  }

  if (target === 'runway_video') {
    const motion = cut.direction.cameraMove || 'smooth cinematic camera motion'
    return [
      `[${cutCode}] (${durationSec}s · ${ratio})`,
      `${cameraDesc ? `${cameraDesc}, ` : ''}${sceneCore}${visualSummary ? `, ${visualSummary}` : ''}${visualStyle ? `, ${visualStyle}` : ''}`,
      actMood ? `Mood: ${actMood}` : '',
      `Camera Movement: ${motion}`,
      cleanDial ? `Dialogue: "${cleanDial}"` : '',
      sfx ? `SFX: ${sfx}` : '',
      negativePrompt ? `Negative: ${negativePrompt}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  }

  if (target === 'veo_video') {
    return [
      `[${cutCode}] (${durationSec}s · ${ratio})`,
      `Shot: ${cameraDesc || 'Medium shot'} — ${sceneCore}`,
      visualStyle ? `Visual Style: ${visualStyle}${genre ? ` · ${genre}` : ''}` : '',
      actMood ? `Tone: ${actMood}` : '',
      visualSummary ? `Subjects: ${visualSummary}` : '',
      cleanDial ? `Spoken Line: "${cleanDial}"` : '',
      narration ? `Voiceover: ${narration}` : '',
      sfx ? `Audio/SFX: ${sfx}` : '',
      negativePrompt ? `Exclude: ${negativePrompt}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  }

  if (target === 'comfy_external') {
    return JSON.stringify(buildComfyCutPayload(cut, cutIndex, opts), null, 2)
  }

  return [
    `[${cutCode}] ${cameraDesc ? `(${cameraDesc}) ` : ''}${sceneCore}`,
    visualStyle ? `Style: ${visualStyle}` : '',
    actMood ? `Mood: ${actMood}` : '',
    cleanDial ? `Dialogue: ${cleanDial}` : '',
    narration ? `Narration: ${narration}` : '',
    sfx ? `SFX: ${sfx}` : '',
    visualSummary ? `Refs: ${visualSummary}` : '',
    negativePrompt ? `Negative: ${negativePrompt}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export function formatAllCutsForExternalTool(
  doc: StoryboardDocument,
  target: ExternalHandoffTarget,
  liveEntriesOrOpts:
    | EncyRefSource[]
    | { liveEntries?: EncyRefSource[]; formatId?: FrameieaFormatId } = [],
): string {
  const liveEntries = Array.isArray(liveEntriesOrOpts)
    ? liveEntriesOrOpts
    : (liveEntriesOrOpts.liveEntries ?? [])
  const formatId = Array.isArray(liveEntriesOrOpts)
    ? inferFormatFromDoc(doc)
    : (liveEntriesOrOpts.formatId ?? inferFormatFromDoc(doc))

  const baseOpts: FormatExternalCutOptions = {
    liveEntries,
    defaultAspectRatio: doc.defaultAspectRatio,
    styleBible: doc.styleBible,
    characterAnchors: doc.characterAnchors,
    formatId,
    fps: doc.fps,
  }

  if (target === 'comfy_external') {
    return JSON.stringify(
      {
        title: doc.title,
        formatId,
        fps: doc.fps,
        ...(doc.styleBible ? { styleBible: doc.styleBible } : {}),
        ...(doc.characterAnchors?.length ? { characterAnchors: doc.characterAnchors } : {}),
        cuts: doc.cuts.map((cut, idx) => buildComfyCutPayload(cut, idx, baseOpts)),
      },
      null,
      2,
    )
  }

  return doc.cuts
    .map((cut, idx) => formatCutForExternalTool(cut, idx, target, baseOpts))
    .join('\n\n')
}

export function matchFilenameToCutIndex(filename: string, totalCuts: number): number | null {
  if (!filename || totalCuts <= 0) return null
  const stem = filename.replace(/\.[^.]+$/, '')
  const explicitMatch = stem.match(/(?:^|[_\-\s])(?:cut|scene|panel|shot|c)[_\-\s]?0*(\d+)/i)
  const leadingMatch = stem.match(/^0*(\d+)(?:[_\-\s]|$)/)
  const trailingMatch = stem.match(/[_\-\s]0*(\d+)$/)
  const rawNum = explicitMatch?.[1] ?? leadingMatch?.[1] ?? trailingMatch?.[1]
  if (!rawNum) return null
  const idx = Number.parseInt(rawNum, 10) - 1
  if (Number.isNaN(idx) || idx < 0 || idx >= totalCuts) return null
  return idx
}
