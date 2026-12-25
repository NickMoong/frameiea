import { addCellRef, resolveCellRefs, type CellRef, type EncyRefSource } from '@/core/cellRefs'
import { stripOuterDialogueQuotes } from '@/core/dialogue'
import { formatTimecode, getFormatMeta, inferFormatFromDoc, projectStoryForFormat } from '@/core/formats'
import { sceneLocation } from '@/core/scriptSplit'
import type {
  AufScene,
  FrameieaFormatId,
  StoryboardAct,
  StoryboardAspectRatio,
  StoryboardCut,
  StoryboardDocument,
  StoryStyleBible,
} from '@/types/storyboard'

export type AiVideoEngineId =
  | 'veo_video'
  | 'kling_video'
  | 'seedance_video'
  | 'hailuo_video'
  | 'runway_video'
  | 'sora_video'

export type ExternalHandoffTarget =
  | AiVideoEngineId
  | 'midjourney'
  | 'comfy_external'
  | 'generic'

export type PromptOutputMode = 'structured' | 'paste_ready' | 'multishot'

export interface AiVideoEngineSpec {
  id: AiVideoEngineId
  name: string
  shortName: string
  vendor: string
  durationBucketsSec: number[]
  minDurationSec: number
  maxDurationSec: number
  supportedRatios: StoryboardAspectRatio[]
  nativeAudio: boolean
  firstLastFrame: boolean
  multiShot: boolean
  maxMultiShotCuts: number
  maxMultiShotSec: number
  supportsNegativePrompt: boolean
  refTokenStyle: 'ingredients' | 'element' | 'image_ref' | 'subject_ref' | 'reference' | 'cameo'
  syntaxHighlight: string
}

export const AI_VIDEO_ENGINE_ORDER: AiVideoEngineId[] = [
  'veo_video',
  'kling_video',
  'seedance_video',
  'hailuo_video',
  'runway_video',
  'sora_video',
]

export const EXTERNAL_HANDOFF_TARGETS: ExternalHandoffTarget[] = [
  ...AI_VIDEO_ENGINE_ORDER,
  'midjourney',
  'comfy_external',
  'generic',
]

export const AI_VIDEO_ENGINE_SPECS: Record<AiVideoEngineId, AiVideoEngineSpec> = {
  veo_video: {
    id: 'veo_video',
    name: 'Google Veo 3.1',
    shortName: 'Veo 3.1',
    vendor: 'Google',
    durationBucketsSec: [4, 6, 8],
    minDurationSec: 4,
    maxDurationSec: 8,
    supportedRatios: ['16:9', '9:16'],
    nativeAudio: true,
    firstLastFrame: true,
    multiShot: false,
    maxMultiShotCuts: 1,
    maxMultiShotSec: 8,
    supportsNegativePrompt: true,
    refTokenStyle: 'ingredients',
    syntaxHighlight: '5-Part Cinema · Native Audio/Dialogue · FLF2V',
  },
  kling_video: {
    id: 'kling_video',
    name: 'Kling 3.0',
    shortName: 'Kling 3.0',
    vendor: 'Kuaishou',
    durationBucketsSec: [3, 5, 8, 10, 15],
    minDurationSec: 3,
    maxDurationSec: 15,
    supportedRatios: ['16:9', '9:16', '1:1'],
    nativeAudio: true,
    firstLastFrame: true,
    multiShot: true,
    maxMultiShotCuts: 6,
    maxMultiShotSec: 15,
    supportsNegativePrompt: true,
    refTokenStyle: 'element',
    syntaxHighlight: 'Multi-Shot AI Director (≤6 shots/15s) · @Element',
  },
  seedance_video: {
    id: 'seedance_video',
    name: 'Seedance 2.5',
    shortName: 'Seedance 2.5',
    vendor: 'ByteDance',
    durationBucketsSec: [4, 5, 8, 10, 15, 30],
    minDurationSec: 4,
    maxDurationSec: 30,
    supportedRatios: ['16:9', '9:16', '1:1', '4:3'],
    nativeAudio: true,
    firstLastFrame: true,
    multiShot: true,
    maxMultiShotCuts: 8,
    maxMultiShotSec: 30,
    supportsNegativePrompt: false,
    refTokenStyle: 'image_ref',
    syntaxHighlight: '@Image Multimodal Ref · Extended Multi-Shot (≤30s)',
  },
  hailuo_video: {
    id: 'hailuo_video',
    name: 'Hailuo (MiniMax)',
    shortName: 'Hailuo',
    vendor: 'MiniMax',
    durationBucketsSec: [6, 10],
    minDurationSec: 6,
    maxDurationSec: 10,
    supportedRatios: ['16:9', '9:16', '1:1'],
    nativeAudio: false,
    firstLastFrame: true,
    multiShot: false,
    maxMultiShotCuts: 1,
    maxMultiShotSec: 10,
    supportsNegativePrompt: false,
    refTokenStyle: 'subject_ref',
    syntaxHighlight: 'Leading [Camera Brackets] · S2V Subject Ref',
  },
  runway_video: {
    id: 'runway_video',
    name: 'Runway Gen-4.5',
    shortName: 'Runway 4.5',
    vendor: 'Runway',
    durationBucketsSec: [5, 10],
    minDurationSec: 5,
    maxDurationSec: 10,
    supportedRatios: ['16:9', '9:16', '1:1', '4:3'],
    nativeAudio: false,
    firstLastFrame: true,
    multiShot: false,
    maxMultiShotCuts: 1,
    maxMultiShotSec: 10,
    supportsNegativePrompt: false,
    refTokenStyle: 'reference',
    syntaxHighlight: 'Positive-Only DP Kinetic Physics Motion',
  },
  sora_video: {
    id: 'sora_video',
    name: 'OpenAI Sora',
    shortName: 'Sora',
    vendor: 'OpenAI',
    durationBucketsSec: [4, 5, 8, 10, 12, 15, 20],
    minDurationSec: 4,
    maxDurationSec: 20,
    supportedRatios: ['16:9', '9:16', '1:1'],
    nativeAudio: true,
    firstLastFrame: true,
    multiShot: true,
    maxMultiShotCuts: 6,
    maxMultiShotSec: 20,
    supportsNegativePrompt: false,
    refTokenStyle: 'cameo',
    syntaxHighlight: 'World-Sim Cinema · Storyboard Cards (≤20s)',
  },
}

/**
 * Director camera moves shared across CutInspector, CutStageModal, and all 6 AI video compilers.
 * Every move maps deterministically to Hailuo `[Camera]` brackets, Veo 3.1 cinematography terms,
 * Runway Gen-4.5 DP trajectories, Kling 3.0 camera notes, Seedance motion verbs, and Sora staging.
 */
export const CAMERA_MOVE_OPTIONS = [
  'Static',
  'Push In',
  'Pull Out',
  'Pan Left',
  'Pan Right',
  'Tilt Up',
  'Tilt Down',
  'Truck Left',
  'Truck Right',
  'Pedestal Up',
  'Pedestal Down',
  'Orbit Left',
  'Orbit Right',
  'Tracking',
  'Zoom In',
  'Zoom Out',
  'Handheld',
  'Rack Focus',
] as const

export interface FormatExternalCutOptions {
  genre?: string
  liveEntries?: EncyRefSource[]
  defaultAspectRatio?: StoryboardAspectRatio
  styleBible?: StoryStyleBible
  characterAnchors?: CellRef[]
  /** Scene headings; the place and time of a cut's scene go into its prompt. */
  scenes?: AufScene[]
  formatId?: FrameieaFormatId
  fps?: number
  mode?: PromptOutputMode
}

export interface DurationSnapResult {
  requestedSec: number
  snappedSec: number
  needsExtension: boolean
}

export interface EngineAspectRatioResult {
  requested: StoryboardAspectRatio
  resolved: StoryboardAspectRatio
  adapted: boolean
}

export interface MultiShotPass {
  passIndex: number
  engineId: AiVideoEngineId
  cutIndices: number[]
  cutCodes: string[]
  cutIds: string[]
  totalDurationMs: number
  snappedDurationSec: number
  aspectRatio: StoryboardAspectRatio
  prompt: string
}

export interface UniversalAiVideoCutEntry {
  cutId: string
  cutCode: string
  order: number
  act?: StoryboardAct
  timecodeStartMs: number
  timecodeEndMs: number
  durationMs: number
  snappedDurationSec: number
  needsExtension: boolean
  aspectRatio: StoryboardAspectRatio
  engineAspectRatio: StoryboardAspectRatio
  aspectRatioAdapted: boolean
  camera: {
    shotSize: string
    cameraAngle?: string
    cameraMove?: string
    hailuoBracket: string
  }
  keyframes: {
    startFrame: string
    endFrame: string | null
  }
  audio: {
    dialogue?: string
    narration?: string
    sfx?: string
  }
  promptPasteReady: string
  promptStructured: string
  negativePrompt?: string
  refs: Array<{
    id: string
    title: string
    type?: string
    visual?: string
    engineToken?: string
  }>
}

export interface UniversalAiVideoManifest {
  spec: 'auf-ai-video-pack/1.0'
  aufFormatVersion: 3
  engine: AiVideoEngineSpec
  document: {
    id: string
    title: string
    formatId: FrameieaFormatId
    fps: number
    cutCount: number
    totalDurationMs: number
    totalTimecode: string
    styleBible?: StoryStyleBible
    characterAnchors?: CellRef[]
  }
  compatibility: {
    recommendedPasses: number
    totalSnappedSec: number
    warnings: string[]
  }
  cuts: UniversalAiVideoCutEntry[]
  multiShotPasses: MultiShotPass[]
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

const SHOT_SIZE_PROSE: Record<string, string> = {
  EWS: 'Extreme wide establishing shot',
  WS: 'Wide shot',
  FS: 'Full shot',
  MS: 'Medium shot',
  MCU: 'Medium close-up',
  CU: 'Close-up',
  ECU: 'Extreme close-up',
  OTS: 'Over-the-shoulder shot',
  POV: 'First-person POV shot',
}

const ANGLE_PROSE: Record<string, string> = {
  eye: 'eye-level perspective',
  high: 'high-angle perspective',
  low: 'low-angle perspective',
  dutch: 'Dutch tilt angle',
  "bird's eye": "bird's-eye overhead perspective",
  overhead: 'overhead top-down perspective',
  'worm eye': "worm's-eye ground perspective",
}

export function isAiVideoEngine(target: string): target is AiVideoEngineId {
  return target in AI_VIDEO_ENGINE_SPECS
}

export function getAiVideoEngineSpec(target: ExternalHandoffTarget): AiVideoEngineSpec | null {
  return isAiVideoEngine(target) ? AI_VIDEO_ENGINE_SPECS[target] : null
}

/**
 * Snaps a cut or sequence duration (ms) to the target engine's nearest supported clip bucket.
 */
export function snapDurationForEngine(
  durationMs: number,
  target: AiVideoEngineId,
): DurationSnapResult {
  const spec = AI_VIDEO_ENGINE_SPECS[target]
  const requestedSec = Number(Math.max(0.3, durationMs / 1000).toFixed(1))
  const buckets = spec.durationBucketsSec
  const ceiling = buckets.find((b) => b >= requestedSec)
  const snappedSec = ceiling ?? buckets[buckets.length - 1]
  return {
    requestedSec,
    snappedSec,
    needsExtension: requestedSec > spec.maxDurationSec,
  }
}

/**
 * Maps a storyboard aspect ratio to the closest natively supported ratio on the target engine.
 */
export function resolveEngineAspectRatio(
  ratio: StoryboardAspectRatio,
  target: AiVideoEngineId,
): EngineAspectRatioResult {
  const spec = AI_VIDEO_ENGINE_SPECS[target]
  if (spec.supportedRatios.includes(ratio)) {
    return { requested: ratio, resolved: ratio, adapted: false }
  }
  if (ratio === 'webtoon') {
    const resolved = spec.supportedRatios.includes('9:16') ? '9:16' : spec.supportedRatios[0]
    return { requested: ratio, resolved, adapted: true }
  }
  if (ratio === '4:3') {
    const resolved = spec.supportedRatios.includes('16:9') ? '16:9' : spec.supportedRatios[0]
    return { requested: ratio, resolved, adapted: true }
  }
  if (ratio === '1:1') {
    const resolved = spec.supportedRatios.includes('16:9') ? '16:9' : spec.supportedRatios[0]
    return { requested: ratio, resolved, adapted: true }
  }
  return { requested: ratio, resolved: spec.supportedRatios[0], adapted: true }
}

export function mapShotSizeToCinematography(shotSize?: string): string {
  const key = (shotSize ?? '').trim().toUpperCase()
  if (!key) return 'Medium shot'
  return SHOT_SIZE_PROSE[key] ?? shotSize!.trim()
}

export function mapAngleToCinematography(angle?: string): string {
  const key = (angle ?? '').trim().toLowerCase()
  if (!key) return ''
  return ANGLE_PROSE[key] ?? `${angle!.trim()} angle`
}

/**
 * Maps any Frameiea cameraMove (English or Korean variants) to MiniMax Hailuo's official
 * leading bracket command syntax (e.g. `[Push in]`, `[Pan left]`, `[Truck right]`, `[Static shot]`).
 */
export function mapCameraMoveToHailuoBrackets(cameraMove?: string): string {
  const raw = (cameraMove ?? '').trim().toLowerCase()
  if (!raw || raw === 'static' || raw === 'fixed' || raw === '고정') return '[Static shot]'
  if (/(push\s*in|dolly\s*in|drone\s*push|푸시\s*인|달리\s*인)/.test(raw)) return '[Push in]'
  if (/(pull\s*out|pull\s*back|dolly\s*out|풀\s*아웃|풀\s*백|달리\s*아웃)/.test(raw)) return '[Pull out]'
  if (/(pan\s*left|좌\s*팬|팬\s*레프트)/.test(raw)) return '[Pan left]'
  if (/(pan\s*right|우\s*팬|팬\s*라이트|^pan$|패닝)/.test(raw)) return '[Pan right]'
  if (/(tilt\s*up|틸트\s*업)/.test(raw)) return '[Tilt up]'
  if (/(tilt\s*down|틸트\s*다운|^tilt$|틸트)/.test(raw)) return '[Tilt down]'
  if (/(truck\s*left|slide\s*left|트럭\s*레프트|슬라이드\s*좌)/.test(raw)) return '[Truck left]'
  if (/(truck\s*right|slide\s*right|트럭\s*라이트|슬라이드\s*우)/.test(raw)) return '[Truck right]'
  if (/(pedestal\s*up|crane\s*up|크레인\s*업|페데스탈\s*업)/.test(raw)) return '[Pedestal up]'
  if (/(pedestal\s*down|crane\s*down|크레인\s*다운|페데스탈\s*다운)/.test(raw)) return '[Pedestal down]'
  if (/(orbit\s*left|오빗\s*좌)/.test(raw)) return '[Orbit left]'
  if (/(orbit\s*right|orbit|오빗)/.test(raw)) return '[Orbit right]'
  if (/(zoom\s*in|줌\s*인)/.test(raw)) return '[Zoom in]'
  if (/(zoom\s*out|줌\s*아웃)/.test(raw)) return '[Zoom out]'
  if (/(handheld|shake|핸드헬드|흔들림)/.test(raw)) return '[Shake]'
  if (/(track|follow|트래킹|팔로우)/.test(raw)) return '[Tracking shot]'
  if (/(slow\s*motion|슬로\s*모션)/.test(raw)) return '[Static shot]'
  if (/(rack\s*focus|랙\s*포커스)/.test(raw)) return '[Push in]'
  return '[Tracking shot]'
}

export function mapCameraMoveToCinematography(cameraMove?: string): string {
  const raw = (cameraMove ?? '').trim()
  if (!raw) return 'subtle natural camera movement'
  const lower = raw.toLowerCase()
  switch (lower) {
    case 'static':
      return 'locked-off static tripod framing'
    case 'push in':
    case 'slow push in':
      return 'smooth slow dolly push-in toward the subject'
    case 'pull out':
    case 'pull back':
    case 'slow pull back':
      return 'smooth dolly pull-out revealing the surrounding space'
    case 'pan left':
      return 'controlled horizontal pan left'
    case 'pan right':
    case 'pan':
      return 'controlled horizontal pan right'
    case 'tilt up':
      return 'steady vertical tilt upward'
    case 'tilt down':
    case 'tilt':
      return 'steady vertical tilt downward'
    case 'truck left':
    case 'slide left':
      return 'lateral camera truck sliding left'
    case 'truck right':
    case 'slide right':
      return 'lateral camera truck sliding right'
    case 'pedestal up':
      return 'vertical pedestal crane rise'
    case 'pedestal down':
      return 'vertical pedestal crane descent'
    case 'orbit left':
      return 'counter-clockwise orbital arc around the subject'
    case 'orbit right':
      return 'clockwise orbital arc around the subject'
    case 'tracking':
      return 'fluid tracking shot following subject motion'
    case 'zoom in':
      return 'gradual optical zoom in'
    case 'zoom out':
      return 'gradual optical zoom out'
    case 'handheld':
      return 'organic handheld camera motion with subtle micro-shake'
    case 'rack focus':
      return 'shallow depth-of-field rack focus shift from foreground to subject'
    default:
      return raw
  }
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

function formatSentenceClause(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  return /[.!?…—]$/.test(trimmed) ? trimmed : `${trimmed}.`
}

function formatRefTokens(refs: CellRef[], style: AiVideoEngineSpec['refTokenStyle']): string {
  if (refs.length === 0) return ''
  return refs
    .map((r, i) => {
      const desc = r.summary ? `${r.title} (${r.summary})` : r.title
      if (style === 'element') return `@Element${i + 1} ${desc}`
      if (style === 'image_ref') return `@Image${i + 1} (${desc})`
      if (style === 'cameo') return `${r.title}${r.summary ? `: ${r.summary}` : ''}`
      return r.summary ? `${r.title}: ${r.summary}` : r.title
    })
    .join('; ')
}

function buildCutContext(cut: StoryboardCut, cutIndex: number, opts: FormatExternalCutOptions) {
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
  const shotProse = mapShotSizeToCinematography(cut.direction.shotSize)
  const angleProse = mapAngleToCinematography(cut.direction.cameraAngle)
  const moveProse = mapCameraMoveToCinematography(cut.direction.cameraMove)
  const hailuoBracket = mapCameraMoveToHailuoBrackets(cut.direction.cameraMove)
  const action = cut.narrative.action.trim()
  const location = sceneLocation(opts.scenes?.find((s) => s.id === cut.sceneId)?.heading ?? '')
  const sceneCore =
    cut.externalBrief?.trim() ||
    [action.includes(location) ? '' : location, action].filter(Boolean).join(' — ') ||
    '(No scene description)'
  const durationMs = resolveCutDurationMs(cut, opts)
  const durationSec = (durationMs / 1000).toFixed(1)
  const visualStyle = opts.styleBible?.visualStyle?.trim() || ''
  const genre = opts.styleBible?.genre?.trim() || opts.genre?.trim() || ''
  const negativePrompt = opts.styleBible?.negativePrompt?.trim() || ''
  const continuityNotes = opts.styleBible?.continuityNotes?.trim() || ''
  const actMood = cut.narrative.act ? ACT_MOOD_MAP[cut.narrative.act] : ''
  const cleanDial = stripOuterDialogueQuotes(cut.narrative.dialogue)
  const speaker = cut.narrative.speaker?.trim() || ''
  const narration = cut.narrative.narration.trim()
  const sfx = cut.narrative.sfx.trim()

  return {
    cutCode,
    ratio,
    resolvedRefs,
    visualSummary,
    cameraDesc,
    shotProse,
    angleProse,
    moveProse,
    hailuoBracket,
    sceneCore,
    durationMs,
    durationSec,
    visualStyle,
    genre,
    negativePrompt,
    continuityNotes,
    actMood,
    cleanDial,
    speaker,
    narration,
    sfx,
  }
}

function buildComfyCutPayload(
  cut: StoryboardCut,
  cutIndex: number,
  opts: FormatExternalCutOptions,
) {
  const ctx = buildCutContext(cut, cutIndex, opts)
  const fps = opts.fps ?? (opts.formatId ? getFormatMeta(opts.formatId).defaultFps : 24)

  const positivePrompt = [
    ctx.cameraDesc,
    ctx.sceneCore,
    ctx.visualSummary,
    ctx.visualStyle,
    ctx.actMood,
    ctx.genre ? `${ctx.genre} genre` : '',
    ctx.continuityNotes,
  ]
    .filter(Boolean)
    .join(', ')

  return {
    cut: ctx.cutCode,
    ...(opts.formatId ? { formatId: opts.formatId } : {}),
    aspectRatio: ctx.ratio,
    durationMs: ctx.durationMs,
    fps,
    ...(cut.narrative.act ? { act: cut.narrative.act } : {}),
    positivePrompt,
    ...(ctx.negativePrompt ? { negativePrompt: ctx.negativePrompt } : {}),
    dialogue: ctx.cleanDial || undefined,
    narration: ctx.narration || undefined,
    sfx: ctx.sfx || undefined,
    refs: ctx.resolvedRefs.map((r) => ({
      id: r.id,
      title: r.title,
      type: r.type,
      visual: r.summary,
    })),
  }
}

/**
 * Formats a clean, directly paste-ready single-cut prompt tailored to the target AI video model's
 * native syntax (no `[CUT_001]` wrapper headers or markdown field prefixes).
 */
function formatPasteReadyVideoPrompt(
  cut: StoryboardCut,
  cutIndex: number,
  target: AiVideoEngineId,
  opts: FormatExternalCutOptions,
): string {
  const ctx = buildCutContext(cut, cutIndex, opts)
  const framing = [ctx.shotProse, ctx.angleProse].filter(Boolean).join(', ')

  // 1. Google Veo 3.1: 5-Part Cinematography + Native Audio Sync
  if (target === 'veo_video') {
    const parts: string[] = []
    parts.push(`${framing}, ${ctx.moveProse}.`)
    parts.push(formatSentenceClause(ctx.sceneCore))
    if (ctx.resolvedRefs.length > 0) {
      parts.push(`Subjects & ingredients: ${formatRefTokens(ctx.resolvedRefs, 'ingredients')}.`)
    }
    const styleLine = [ctx.visualStyle, ctx.actMood, ctx.genre ? `${ctx.genre} cinematography` : '']
      .filter(Boolean)
      .join(', ')
    if (styleLine) parts.push(formatSentenceClause(styleLine))
    if (ctx.continuityNotes) parts.push(formatSentenceClause(ctx.continuityNotes))

    const audioCues: string[] = []
    if (ctx.cleanDial) {
      audioCues.push(ctx.speaker ? `${ctx.speaker} says "${ctx.cleanDial}"` : `dialogue: "${ctx.cleanDial}"`)
    }
    if (ctx.narration) audioCues.push(`voiceover: "${ctx.narration}"`)
    if (ctx.sfx) audioCues.push(`ambient & SFX: ${ctx.sfx}`)
    if (audioCues.length > 0) {
      parts.push(`Audio: ${audioCues.join('; ')}.`)
    }
    return parts.join(' ')
  }

  // 2. Kling 3.0: Micro-Script + @Element Anchors + Native Audio
  if (target === 'kling_video') {
    const parts: string[] = []
    parts.push(`${framing}, ${ctx.moveProse}.`)
    parts.push(formatSentenceClause(ctx.sceneCore))
    if (ctx.resolvedRefs.length > 0) {
      parts.push(`Featuring ${formatRefTokens(ctx.resolvedRefs, 'element')}.`)
    }
    const styleLine = [ctx.visualStyle, ctx.actMood, ctx.genre].filter(Boolean).join(', ')
    if (styleLine) parts.push(formatSentenceClause(styleLine))
    if (ctx.continuityNotes) parts.push(formatSentenceClause(ctx.continuityNotes))
    const soundBits: string[] = []
    if (ctx.cleanDial) {
      soundBits.push(ctx.speaker ? `${ctx.speaker} speaks "${ctx.cleanDial}"` : `spoken line "${ctx.cleanDial}"`)
    }
    if (ctx.sfx) soundBits.push(`sound effects: ${ctx.sfx}`)
    if (soundBits.length > 0) parts.push(`Sound: ${soundBits.join(', ')}.`)
    return parts.join(' ')
  }

  // 3. Seedance 2.5: Multimodal @Image Reference Fusion + Temporal Motion Progression
  if (target === 'seedance_video') {
    const parts: string[] = []
    if (ctx.resolvedRefs.length > 0) {
      parts.push(`Reference anchors: ${formatRefTokens(ctx.resolvedRefs, 'image_ref')}.`)
    }
    parts.push(`${framing} with ${ctx.moveProse}.`)
    parts.push(formatSentenceClause(ctx.sceneCore))
    const styleLine = [ctx.visualStyle, ctx.actMood, ctx.continuityNotes].filter(Boolean).join(', ')
    if (styleLine) parts.push(formatSentenceClause(styleLine))
    const audioBits: string[] = []
    if (ctx.cleanDial) {
      audioBits.push(ctx.speaker ? `${ctx.speaker} says "${ctx.cleanDial}"` : `"${ctx.cleanDial}"`)
    }
    if (ctx.narration) audioBits.push(`narration: ${ctx.narration}`)
    if (ctx.sfx) audioBits.push(`SFX: ${ctx.sfx}`)
    if (audioBits.length > 0) parts.push(`Synchronized audio: ${audioBits.join('; ')}.`)
    return parts.join(' ')
  }

  // 4. Hailuo (MiniMax): Official [Camera] bracket commands STRICTLY at the beginning
  if (target === 'hailuo_video') {
    const body: string[] = []
    body.push(`${framing}: ${formatSentenceClause(ctx.sceneCore)}`)
    if (ctx.resolvedRefs.length > 0) {
      body.push(`Subject: ${formatRefTokens(ctx.resolvedRefs, 'subject_ref')}.`)
    }
    const look = [ctx.visualStyle, ctx.actMood, ctx.continuityNotes].filter(Boolean).join(', ')
    if (look) body.push(formatSentenceClause(look))
    return `${ctx.hailuoBracket} ${body.join(' ')}`
  }

  // 5. Runway Gen-4.5: Positive-only DP kinetic physics motion description (NO negative prompts!)
  if (target === 'runway_video') {
    const parts: string[] = []
    parts.push(`${framing}, ${ctx.moveProse}.`)
    parts.push(formatSentenceClause(ctx.sceneCore))
    if (ctx.resolvedRefs.length > 0) {
      parts.push(`Subjects: ${formatRefTokens(ctx.resolvedRefs, 'reference')}.`)
    }
    const atmosphere = [ctx.visualStyle, ctx.actMood, ctx.continuityNotes].filter(Boolean).join(', ')
    if (atmosphere) parts.push(formatSentenceClause(atmosphere))
    return parts.join(' ')
  }

  // 6. OpenAI Sora: Chronological World-Simulation Cinematography + Synchronized Audio
  const parts: string[] = []
  const lensCue = [framing, ctx.moveProse].filter(Boolean).join(', ')
  parts.push(`Continuous cinematic shot, ${lensCue}.`)
  if (ctx.visualStyle || ctx.genre) {
    parts.push(`World & atmosphere: ${[ctx.visualStyle, ctx.genre].filter(Boolean).join(', ')}.`)
  }
  if (ctx.resolvedRefs.length > 0) {
    parts.push(`Characters & elements: ${formatRefTokens(ctx.resolvedRefs, 'cameo')}.`)
  }
  parts.push(`Action progression: ${formatSentenceClause(ctx.sceneCore)}`)
  if (ctx.actMood || ctx.continuityNotes) {
    parts.push(formatSentenceClause([ctx.actMood, ctx.continuityNotes].filter(Boolean).join(', ')))
  }
  const soraAudio: string[] = []
  if (ctx.cleanDial) {
    soraAudio.push(ctx.speaker ? `${ctx.speaker}: "${ctx.cleanDial}"` : `"${ctx.cleanDial}"`)
  }
  if (ctx.narration) soraAudio.push(`voiceover: "${ctx.narration}"`)
  if (ctx.sfx) soraAudio.push(ctx.sfx)
  if (soraAudio.length > 0) parts.push(`Audio: ${soraAudio.join(' · ')}.`)
  return parts.join(' ')
}

export function formatCutForExternalTool(
  cut: StoryboardCut,
  cutIndex: number,
  target: ExternalHandoffTarget,
  opts: FormatExternalCutOptions = {},
): string {
  const mode = opts.mode ?? 'structured'

  if (mode === 'paste_ready' && isAiVideoEngine(target)) {
    return formatPasteReadyVideoPrompt(cut, cutIndex, target, opts)
  }

  const ctx = buildCutContext(cut, cutIndex, opts)

  if (target === 'midjourney') {
    const pieces = [
      ctx.cameraDesc,
      ctx.sceneCore,
      ctx.visualSummary,
      ctx.visualStyle,
      ctx.actMood,
      ctx.genre ? `${ctx.genre} mood` : '',
      ctx.continuityNotes,
    ]
      .filter(Boolean)
      .join(', ')
    const noFlag = ctx.negativePrompt ? ` --no ${ctx.negativePrompt}` : ''
    return `[${ctx.cutCode}] ${pieces} --ar ${MJ_ASPECT_MAP[ctx.ratio] ?? '4:3'}${noFlag} --v 6.1`
  }

  if (target === 'kling_video') {
    const snap = snapDurationForEngine(ctx.durationMs, 'kling_video')
    const ratioInfo = resolveEngineAspectRatio(ctx.ratio, 'kling_video')
    const headerMeta =
      typeof cut.direction.durationMs === 'number' || opts.formatId
        ? `[${ctx.cutCode}] (${ctx.durationSec}s · ${ctx.ratio}) [Kling 3.0 · ${snap.snappedSec}s · ${ratioInfo.resolved}]`
        : `[${ctx.cutCode}] (${ctx.ratio} · Kling 3.0 Prompt)`
    return [
      headerMeta,
      `Scene/Action: ${ctx.sceneCore}`,
      ctx.cameraDesc
        ? `Camera & Shot: ${ctx.cameraDesc} (${ctx.moveProse})`
        : 'Camera & Shot: subtle natural movement matching scene framing',
      ctx.visualStyle
        ? `Style Bible: ${ctx.visualStyle}${ctx.genre ? ` (${ctx.genre})` : ''}`
        : ctx.genre
          ? `Genre Mood: ${ctx.genre}`
          : '',
      ctx.actMood ? `Beat Mood: ${ctx.actMood}` : '',
      ctx.resolvedRefs.length > 0
        ? `Subject Refs (@Element): ${formatRefTokens(ctx.resolvedRefs, 'element')}`
        : '',
      ctx.cleanDial ? `Dialogue Cue: "${ctx.cleanDial}"` : '',
      ctx.narration ? `Narration Cue: ${ctx.narration}` : '',
      ctx.sfx ? `Audio/SFX: ${ctx.sfx}` : '',
      ctx.negativePrompt ? `Avoid: ${ctx.negativePrompt}` : '',
      ctx.continuityNotes
        ? `Continuity: ${ctx.continuityNotes}`
        : !cut.direction.cameraMove
          ? 'Motion Note: keep character appearance consistent with attached reference'
          : '',
    ]
      .filter(Boolean)
      .join('\n')
  }

  if (target === 'runway_video') {
    const snap = snapDurationForEngine(ctx.durationMs, 'runway_video')
    const ratioInfo = resolveEngineAspectRatio(ctx.ratio, 'runway_video')
    // Runway Gen-4.5 is strictly positive-only DP motion phrasing (never emit Negative lines).
    return [
      `[${ctx.cutCode}] (${ctx.durationSec}s · ${ctx.ratio}) [Runway Gen-4.5 · ${snap.snappedSec}s · ${ratioInfo.resolved}]`,
      formatPasteReadyVideoPrompt(cut, cutIndex, 'runway_video', opts),
      ctx.cleanDial ? `Lip-Sync / Act-Two Cue: "${ctx.cleanDial}"` : '',
      ctx.sfx ? `Post-Audio Note: ${ctx.sfx}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  }

  if (target === 'veo_video') {
    const snap = snapDurationForEngine(ctx.durationMs, 'veo_video')
    const ratioInfo = resolveEngineAspectRatio(ctx.ratio, 'veo_video')
    return [
      `[${ctx.cutCode}] (${ctx.durationSec}s · ${ctx.ratio}) [Veo 3.1 · ${snap.snappedSec}s · ${ratioInfo.resolved}${snap.needsExtension ? ' · Scene Extend' : ''}]`,
      `Shot: ${ctx.shotProse}${ctx.angleProse ? `, ${ctx.angleProse}` : ''} — ${ctx.sceneCore}`,
      `Camera Motion: ${ctx.moveProse}`,
      ctx.visualStyle ? `Visual Style: ${ctx.visualStyle}${ctx.genre ? ` · ${ctx.genre}` : ''}` : '',
      ctx.actMood ? `Tone: ${ctx.actMood}` : '',
      ctx.resolvedRefs.length > 0
        ? `Ingredients / Subjects: ${formatRefTokens(ctx.resolvedRefs, 'ingredients')}`
        : '',
      ctx.cleanDial
        ? `Spoken Line: ${ctx.speaker ? `${ctx.speaker}: ` : ''}"${ctx.cleanDial}"`
        : '',
      ctx.narration ? `Voiceover: ${ctx.narration}` : '',
      ctx.sfx ? `Audio/SFX: ${ctx.sfx}` : '',
      ctx.continuityNotes ? `Continuity: ${ctx.continuityNotes}` : '',
      ctx.negativePrompt ? `Exclude: ${ctx.negativePrompt}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  }

  if (target === 'seedance_video') {
    const snap = snapDurationForEngine(ctx.durationMs, 'seedance_video')
    const ratioInfo = resolveEngineAspectRatio(ctx.ratio, 'seedance_video')
    return [
      `[${ctx.cutCode}] (${ctx.durationSec}s · ${ctx.ratio}) [Seedance 2.5 · ${snap.snappedSec}s · ${ratioInfo.resolved}]`,
      ctx.resolvedRefs.length > 0
        ? `References: ${formatRefTokens(ctx.resolvedRefs, 'image_ref')}`
        : '',
      `Motion & Action: ${ctx.shotProse}${ctx.angleProse ? `, ${ctx.angleProse}` : ''}, ${ctx.moveProse} — ${ctx.sceneCore}`,
      ctx.visualStyle ? `Visual Style: ${ctx.visualStyle}${ctx.genre ? ` (${ctx.genre})` : ''}` : '',
      ctx.actMood ? `Mood: ${ctx.actMood}` : '',
      ctx.cleanDial ? `Dialogue Sync: "${ctx.cleanDial}"` : '',
      ctx.narration ? `Narration: ${ctx.narration}` : '',
      ctx.sfx ? `Audio/SFX: ${ctx.sfx}` : '',
      ctx.continuityNotes ? `Continuity: ${ctx.continuityNotes}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  }

  if (target === 'hailuo_video') {
    const snap = snapDurationForEngine(ctx.durationMs, 'hailuo_video')
    const ratioInfo = resolveEngineAspectRatio(ctx.ratio, 'hailuo_video')
    return [
      `[${ctx.cutCode}] (${ctx.durationSec}s · ${ctx.ratio}) [Hailuo MiniMax · ${snap.snappedSec}s · ${ratioInfo.resolved}]`,
      formatPasteReadyVideoPrompt(cut, cutIndex, 'hailuo_video', opts),
      ctx.cleanDial ? `Dialogue Note (Post/Dub): "${ctx.cleanDial}"` : '',
      ctx.sfx ? `SFX Note (Post): ${ctx.sfx}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  }

  if (target === 'sora_video') {
    const snap = snapDurationForEngine(ctx.durationMs, 'sora_video')
    const ratioInfo = resolveEngineAspectRatio(ctx.ratio, 'sora_video')
    return [
      `[${ctx.cutCode}] (${ctx.durationSec}s · ${ctx.ratio}) [OpenAI Sora · ${snap.snappedSec}s · ${ratioInfo.resolved}]`,
      formatPasteReadyVideoPrompt(cut, cutIndex, 'sora_video', opts),
    ]
      .filter(Boolean)
      .join('\n')
  }

  if (target === 'comfy_external') {
    return JSON.stringify(buildComfyCutPayload(cut, cutIndex, opts), null, 2)
  }

  return [
    `[${ctx.cutCode}] ${ctx.cameraDesc ? `(${ctx.cameraDesc}) ` : ''}${ctx.sceneCore}`,
    ctx.visualStyle ? `Style: ${ctx.visualStyle}` : '',
    ctx.actMood ? `Mood: ${ctx.actMood}` : '',
    ctx.cleanDial ? `Dialogue: ${ctx.cleanDial}` : '',
    ctx.narration ? `Narration: ${ctx.narration}` : '',
    ctx.sfx ? `SFX: ${ctx.sfx}` : '',
    ctx.visualSummary ? `Refs: ${ctx.visualSummary}` : '',
    ctx.negativePrompt ? `Negative: ${ctx.negativePrompt}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

/**
 * Automatically packs storyboard cuts into multi-shot generation passes for engines that natively
 * support multi-shot sequences (Kling 3.0 ≤6 shots/15s, Seedance 2.5 ≤8 shots/30s, OpenAI Sora
 * Storyboard ≤6 cards/20s), or produces First-Last-Frame / Scene-Extension chains for single-shot
 * engines (Veo 3.1, Hailuo, Runway Gen-4.5).
 */
export function groupCutsIntoMultiShotPasses(
  doc: StoryboardDocument,
  engineId: AiVideoEngineId,
  opts: { liveEntries?: EncyRefSource[]; formatId?: FrameieaFormatId } = {},
): MultiShotPass[] {
  const spec = AI_VIDEO_ENGINE_SPECS[engineId]
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, formatId)
  const baseOpts: FormatExternalCutOptions = {
    liveEntries: opts.liveEntries ?? [],
    defaultAspectRatio: doc.defaultAspectRatio,
    styleBible: doc.styleBible,
    characterAnchors: doc.characterAnchors,
    scenes: doc.scenes,
    formatId,
    fps: doc.fps,
  }

  if (doc.cuts.length === 0) return []

  const groups: number[][] = []
  if (!spec.multiShot) {
    doc.cuts.forEach((_, idx) => groups.push([idx]))
  } else {
    const maxSecMs = spec.maxMultiShotSec * 1000
    let current: number[] = []
    let currentMs = 0

    for (let i = 0; i < doc.cuts.length; i += 1) {
      const cutMs = projection.cuts[i]?.effectiveDurationMs ?? resolveCutDurationMs(doc.cuts[i], baseOpts)
      const wouldExceedCount = current.length >= spec.maxMultiShotCuts
      const wouldExceedDuration = current.length > 0 && currentMs + cutMs > maxSecMs
      if (wouldExceedCount || wouldExceedDuration) {
        groups.push(current)
        current = [i]
        currentMs = cutMs
      } else {
        current.push(i)
        currentMs += cutMs
      }
    }
    if (current.length > 0) groups.push(current)
  }

  return groups.map((indices, passIdx) => {
    const firstCut = doc.cuts[indices[0]]
    const rawRatio = resolveCutAspectRatio(firstCut, baseOpts)
    const ratioInfo = resolveEngineAspectRatio(rawRatio, engineId)
    const totalDurationMs = indices.reduce(
      (sum, idx) => sum + (projection.cuts[idx]?.effectiveDurationMs ?? resolveCutDurationMs(doc.cuts[idx], baseOpts)),
      0,
    )
    const snapped = snapDurationForEngine(totalDurationMs, engineId)
    const cutCodes = indices.map((i) => `CUT_${String(i + 1).padStart(3, '0')}`)
    const cutIds = indices.map((i) => doc.cuts[i].id)

    let prompt: string
    if (!spec.multiShot) {
      const idx = indices[0]
      const cut = doc.cuts[idx]
      const nextCode = idx + 1 < doc.cuts.length ? `CUT_${String(idx + 2).padStart(3, '0')}` : null
      const cleanBody = formatPasteReadyVideoPrompt(cut, idx, engineId, baseOpts)
      const flfNote = nextCode
        ? `Keyframes: Start=keyframes/${cutCodes[0]}.png -> End=keyframes/${nextCode}.png`
        : `Keyframe: Start=keyframes/${cutCodes[0]}.png`
      prompt = [
        `=== ${spec.name.toUpperCase()} PASS ${passIdx + 1} (${cutCodes[0]} · ${(totalDurationMs / 1000).toFixed(1)}s -> ${snapped.snappedSec}s · ${ratioInfo.resolved}) ===`,
        flfNote,
        cleanBody,
      ].join('\n')
    } else if (engineId === 'kling_video') {
      const styleHeader = [
        doc.styleBible?.visualStyle ? `Style: ${doc.styleBible.visualStyle}` : '',
        doc.characterAnchors?.length
          ? `Elements: ${formatRefTokens(doc.characterAnchors, 'element')}`
          : '',
        doc.styleBible?.continuityNotes ? `Continuity: ${doc.styleBible.continuityNotes}` : '',
      ].filter(Boolean)

      let cursorMs = 0
      const shotLines = indices.map((idx, localIdx) => {
        const cut = doc.cuts[idx]
        const ctx = buildCutContext(cut, idx, baseOpts)
        const durMs = projection.cuts[idx]?.effectiveDurationMs ?? ctx.durationMs
        const startS = (cursorMs / 1000).toFixed(1)
        const endS = ((cursorMs + durMs) / 1000).toFixed(1)
        cursorMs += durMs
        const extras = [
          ctx.cleanDial ? `Dialogue: "${ctx.cleanDial}"` : '',
          ctx.sfx ? `SFX: ${ctx.sfx}` : '',
        ]
          .filter(Boolean)
          .join(' | ')
        return `Shot ${localIdx + 1} [${startS}s-${endS}s] (${ctx.shotProse}${ctx.angleProse ? `, ${ctx.angleProse}` : ''}, ${ctx.moveProse}): ${ctx.sceneCore}${extras ? ` | ${extras}` : ''}`
      })

      prompt = [
        `=== KLING 3.0 MULTI-SHOT PASS ${passIdx + 1} (${indices.length} shots · ${(totalDurationMs / 1000).toFixed(1)}s -> ${snapped.snappedSec}s · ${ratioInfo.resolved}) ===`,
        ...styleHeader,
        ...shotLines,
        doc.styleBible?.negativePrompt ? `Negative: ${doc.styleBible.negativePrompt}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    } else if (engineId === 'seedance_video') {
      const refHeader = [
        doc.characterAnchors?.length
          ? `Multimodal Refs: ${formatRefTokens(doc.characterAnchors, 'image_ref')}`
          : '',
        doc.styleBible?.visualStyle ? `Visual Universe: ${doc.styleBible.visualStyle}` : '',
        doc.styleBible?.continuityNotes ? `Continuity: ${doc.styleBible.continuityNotes}` : '',
      ].filter(Boolean)

      let cursorMs = 0
      const beatLines = indices.map((idx, localIdx) => {
        const cut = doc.cuts[idx]
        const ctx = buildCutContext(cut, idx, baseOpts)
        const durMs = projection.cuts[idx]?.effectiveDurationMs ?? ctx.durationMs
        const startS = (cursorMs / 1000).toFixed(1)
        const endS = ((cursorMs + durMs) / 1000).toFixed(1)
        cursorMs += durMs
        const audio = [
          ctx.cleanDial ? `"${ctx.cleanDial}"` : '',
          ctx.sfx ? `SFX: ${ctx.sfx}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
        return `Beat ${localIdx + 1} (${startS}s-${endS}s · @Keyframe${localIdx + 1}=keyframes/${ctx.cutCode}.png): ${ctx.shotProse}, ${ctx.moveProse}. ${formatSentenceClause(ctx.sceneCore)}${audio ? ` Audio: ${audio}.` : ''}`
      })

      prompt = [
        `=== SEEDANCE 2.5 EXTENDED SEQUENCE ${passIdx + 1} (${indices.length} beats · ${(totalDurationMs / 1000).toFixed(1)}s -> ${snapped.snappedSec}s · ${ratioInfo.resolved}) ===`,
        ...refHeader,
        ...beatLines,
      ]
        .filter(Boolean)
        .join('\n')
    } else {
      // OpenAI Sora Storyboard Cards
      const worldHeader = [
        doc.styleBible?.visualStyle ? `World & Aesthetic: ${doc.styleBible.visualStyle}` : '',
        doc.characterAnchors?.length
          ? `Cameos / Characters: ${formatRefTokens(doc.characterAnchors, 'cameo')}`
          : '',
        doc.styleBible?.continuityNotes ? `Continuity: ${doc.styleBible.continuityNotes}` : '',
      ].filter(Boolean)

      let cursorMs = 0
      const cardLines = indices.map((idx, localIdx) => {
        const cut = doc.cuts[idx]
        const ctx = buildCutContext(cut, idx, baseOpts)
        const durMs = projection.cuts[idx]?.effectiveDurationMs ?? ctx.durationMs
        const atSec = (cursorMs / 1000).toFixed(1)
        cursorMs += durMs
        const audio = [
          ctx.cleanDial ? `${ctx.speaker ? `${ctx.speaker}: ` : ''}"${ctx.cleanDial}"` : '',
          ctx.narration ? `VO: "${ctx.narration}"` : '',
          ctx.sfx ? `SFX: ${ctx.sfx}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
        return `[${atSec}s] Card ${localIdx + 1} (${ctx.cutCode} · ${ctx.shotProse}, ${ctx.moveProse}): ${formatSentenceClause(ctx.sceneCore)}${audio ? ` Audio: ${audio}.` : ''}`
      })

      prompt = [
        `=== OPENAI SORA STORYBOARD ${passIdx + 1} (${indices.length} cards · ${(totalDurationMs / 1000).toFixed(1)}s -> ${snapped.snappedSec}s · ${ratioInfo.resolved}) ===`,
        ...worldHeader,
        ...cardLines,
      ]
        .filter(Boolean)
        .join('\n')
    }

    return {
      passIndex: passIdx,
      engineId,
      cutIndices: indices,
      cutCodes,
      cutIds,
      totalDurationMs,
      snappedDurationSec: snapped.snappedSec,
      aspectRatio: ratioInfo.resolved,
      prompt,
    }
  })
}

export function formatAllCutsForExternalTool(
  doc: StoryboardDocument,
  target: ExternalHandoffTarget,
  liveEntriesOrOpts:
    | EncyRefSource[]
    | { liveEntries?: EncyRefSource[]; formatId?: FrameieaFormatId; mode?: PromptOutputMode } = [],
): string {
  const liveEntries = Array.isArray(liveEntriesOrOpts)
    ? liveEntriesOrOpts
    : (liveEntriesOrOpts.liveEntries ?? [])
  const formatId = Array.isArray(liveEntriesOrOpts)
    ? inferFormatFromDoc(doc)
    : (liveEntriesOrOpts.formatId ?? inferFormatFromDoc(doc))
  const mode: PromptOutputMode = Array.isArray(liveEntriesOrOpts)
    ? 'structured'
    : (liveEntriesOrOpts.mode ?? 'structured')

  const baseOpts: FormatExternalCutOptions = {
    liveEntries,
    defaultAspectRatio: doc.defaultAspectRatio,
    styleBible: doc.styleBible,
    characterAnchors: doc.characterAnchors,
    scenes: doc.scenes,
    formatId,
    fps: doc.fps,
    mode,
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

  if (mode === 'multishot' && isAiVideoEngine(target)) {
    const passes = groupCutsIntoMultiShotPasses(doc, target, { liveEntries, formatId })
    return passes.map((p) => p.prompt).join('\n\n')
  }

  if (mode === 'paste_ready' && isAiVideoEngine(target)) {
    const spec = AI_VIDEO_ENGINE_SPECS[target]
    return doc.cuts
      .map((cut, idx) => {
        const cutCode = `CUT_${String(idx + 1).padStart(3, '0')}`
        const ratio = resolveCutAspectRatio(cut, baseOpts)
        const ratioInfo = resolveEngineAspectRatio(ratio, target)
        const durMs = resolveCutDurationMs(cut, baseOpts)
        const snap = snapDurationForEngine(durMs, target)
        const body = formatPasteReadyVideoPrompt(cut, idx, target, baseOpts)
        return `--- ${cutCode} (${(durMs / 1000).toFixed(1)}s -> ${spec.shortName} ${snap.snappedSec}s · ${ratioInfo.resolved}) ---\n${body}`
      })
      .join('\n\n')
  }

  return doc.cuts
    .map((cut, idx) => formatCutForExternalTool(cut, idx, target, baseOpts))
    .join('\n\n')
}

/**
 * Compiles a universal, engine-adapted production manifest (`auf-ai-video-pack/1.0`) covering
 * all 6 flagship AI video engines: Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo, Runway Gen-4.5, Sora.
 */
export function compileUniversalAiVideoManifest(
  doc: StoryboardDocument,
  engineId: AiVideoEngineId,
  opts: { liveEntries?: EncyRefSource[]; formatId?: FrameieaFormatId } = {},
): UniversalAiVideoManifest {
  const spec = AI_VIDEO_ENGINE_SPECS[engineId]
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, formatId)
  const baseOpts: FormatExternalCutOptions = {
    liveEntries: opts.liveEntries ?? [],
    defaultAspectRatio: doc.defaultAspectRatio,
    styleBible: doc.styleBible,
    characterAnchors: doc.characterAnchors,
    scenes: doc.scenes,
    formatId,
    fps: doc.fps,
  }

  const warnings: string[] = []
  let adaptedRatioCount = 0
  let extensionCutCount = 0
  let droppedAudioCount = 0

  const cuts: UniversalAiVideoCutEntry[] = doc.cuts.map((cut, idx) => {
    const view = projection.cuts[idx]
    const ctx = buildCutContext(cut, idx, baseOpts)
    const durationMs = view?.effectiveDurationMs ?? ctx.durationMs
    const snap = snapDurationForEngine(durationMs, engineId)
    const ratioInfo = resolveEngineAspectRatio(view?.effectiveAspectRatio ?? ctx.ratio, engineId)
    const nextCode = idx + 1 < doc.cuts.length ? `CUT_${String(idx + 2).padStart(3, '0')}` : null

    if (ratioInfo.adapted) adaptedRatioCount += 1
    if (snap.needsExtension) extensionCutCount += 1
    if (!spec.nativeAudio && (ctx.cleanDial || ctx.sfx)) droppedAudioCount += 1

    return {
      cutId: cut.id,
      cutCode: ctx.cutCode,
      order: idx,
      ...(cut.narrative.act ? { act: cut.narrative.act } : {}),
      timecodeStartMs: view?.timecodeStartMs ?? 0,
      timecodeEndMs: view?.timecodeEndMs ?? durationMs,
      durationMs,
      snappedDurationSec: snap.snappedSec,
      needsExtension: snap.needsExtension,
      aspectRatio: ratioInfo.requested,
      engineAspectRatio: ratioInfo.resolved,
      aspectRatioAdapted: ratioInfo.adapted,
      camera: {
        shotSize: cut.direction.shotSize || 'MS',
        ...(cut.direction.cameraAngle ? { cameraAngle: cut.direction.cameraAngle } : {}),
        ...(cut.direction.cameraMove ? { cameraMove: cut.direction.cameraMove } : {}),
        hailuoBracket: ctx.hailuoBracket,
      },
      keyframes: {
        startFrame: `keyframes/${ctx.cutCode}.png`,
        endFrame: nextCode ? `keyframes/${nextCode}.png` : null,
      },
      audio: {
        ...(ctx.cleanDial ? { dialogue: ctx.cleanDial } : {}),
        ...(ctx.narration ? { narration: ctx.narration } : {}),
        ...(ctx.sfx ? { sfx: ctx.sfx } : {}),
      },
      promptPasteReady: formatPasteReadyVideoPrompt(cut, idx, engineId, baseOpts),
      promptStructured: formatCutForExternalTool(cut, idx, engineId, { ...baseOpts, mode: 'structured' }),
      ...(spec.supportsNegativePrompt && ctx.negativePrompt ? { negativePrompt: ctx.negativePrompt } : {}),
      refs: ctx.resolvedRefs.map((r, rIdx) => ({
        id: r.id,
        title: r.title,
        ...(r.type ? { type: r.type } : {}),
        ...(r.summary ? { visual: r.summary } : {}),
        ...(spec.refTokenStyle === 'element'
          ? { engineToken: `@Element${rIdx + 1}` }
          : spec.refTokenStyle === 'image_ref'
            ? { engineToken: `@Image${rIdx + 1}` }
            : {}),
      })),
    }
  })

  if (adaptedRatioCount > 0) {
    warnings.push(
      `${adaptedRatioCount} cut(s) adapted to ${spec.name} native aspect ratio (${spec.supportedRatios.join(' / ')}).`,
    )
  }
  if (extensionCutCount > 0) {
    warnings.push(
      `${extensionCutCount} cut(s) exceed ${spec.name} single-clip max (${spec.maxDurationSec}s) — use Scene Extend or split beat.`,
    )
  }
  if (droppedAudioCount > 0) {
    warnings.push(
      `${spec.name} does not synthesize native dialogue/SFX — pair ${droppedAudioCount} cut(s) with exported .srt / post audio.`,
    )
  }
  if (!spec.supportsNegativePrompt && doc.styleBible?.negativePrompt?.trim()) {
    warnings.push(
      `${spec.name} uses positive-only prompting — Style Bible negativePrompt is automatically omitted from paste prompts.`,
    )
  }

  const multiShotPasses = groupCutsIntoMultiShotPasses(doc, engineId, opts)
  const totalSnappedSec = multiShotPasses.reduce((sum, p) => sum + p.snappedDurationSec, 0)

  return {
    spec: 'auf-ai-video-pack/1.0',
    aufFormatVersion: 3,
    engine: spec,
    document: {
      id: doc.id,
      title: doc.title,
      formatId,
      fps: doc.fps,
      cutCount: doc.cuts.length,
      totalDurationMs: projection.totalDurationMs,
      totalTimecode: formatTimecode(projection.totalDurationMs),
      ...(doc.styleBible ? { styleBible: doc.styleBible } : {}),
      ...(doc.characterAnchors?.length ? { characterAnchors: doc.characterAnchors } : {}),
    },
    compatibility: {
      recommendedPasses: multiShotPasses.length,
      totalSnappedSec,
      warnings,
    },
    cuts,
    multiShotPasses,
  }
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

/**
 * Infers which AI video generator created a dropped media file from common filename patterns
 * (e.g. `veo3_cut01.mp4`, `kling_shot_02.mp4`, `seedance-03.mp4`, `hailuo_01.mp4`, `runway_gen45.mp4`, `sora_02.mp4`).
 */
export function inferAiVideoEngineFromFilename(filename: string): AiVideoEngineId | null {
  const lower = filename.toLowerCase()
  if (/\bveo\b|veo[_-]?3/.test(lower)) return 'veo_video'
  if (/\bkling\b|kling[_-]?[23]/.test(lower)) return 'kling_video'
  if (/seedance|jimeng/.test(lower)) return 'seedance_video'
  if (/hailuo|minimax/.test(lower)) return 'hailuo_video'
  if (/runway|gen[_-]?4/.test(lower)) return 'runway_video'
  if (/\bsora\b|sora[_-]?2/.test(lower)) return 'sora_video'
  return null
}
