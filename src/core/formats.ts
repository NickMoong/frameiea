import { stripOuterDialogueQuotes } from '@/core/dialogue'
import { t, type Lang, type MessageKey } from '@/i18n'
import type {
  CutFocalPoint,
  CutOverlay,
  FrameieaFormatId,
  StoryboardAspectRatio,
  StoryboardCut,
  StoryboardDocument,
  StoryboardPreset,
} from '@/types/storyboard'

export type { FrameieaFormatId }

export type FormatDiagnosticSeverity = 'info' | 'warn'
export type FormatDiagnosticCode =
  | 'shorts_hook_too_long'
  | 'shorts_runtime_over_60s'
  | 'shorts_hud_collision'
  | 'webtoon_slice_seam'
  | 'sns_text_dense'
  | 'film_repeat_shot'
  | 'empty_story'

export interface FormatDiagnostic {
  code: FormatDiagnosticCode
  severity: FormatDiagnosticSeverity
  cutIndex?: number
  cutId?: string
  detail?: string
}

export type FormatSafeZoneType =
  | 'none'
  | 'shorts_hud'
  | 'webtoon_slice'
  | 'sns_margin'
  | 'film_thirds'

export interface FrameieaFormatMeta {
  id: FrameieaFormatId
  label: string
  labelKo: string
  badge: string
  badgeKo: string
  shortBadge: string
  preset: StoryboardPreset
  targetAspectRatio: StoryboardAspectRatio
  defaultFps: number
  defaultDurationMs: number
  defaultGutterPx: number
  defaultScrollWidth: 390 | 560 | 720
  safeZone: FormatSafeZoneType
  description: string
  descriptionKo: string
}

export interface ProjectedCutView {
  cutId: string
  index: number
  effectiveAspectRatio: StoryboardAspectRatio
  effectiveDurationMs: number
  timecodeStartMs: number
  timecodeEndMs: number
  effectiveGutterPx: number
  safeZone: FormatSafeZoneType
  slideBadge?: string
  hasCustomRatioOverride: boolean
  hasFormatOverride: boolean
  focalPoint?: CutFocalPoint
  cropZoom?: number
  hiddenOverlayIds?: string[]
  warnings: FormatDiagnosticCode[]
}

export interface StoryFormatProjection {
  formatId: FrameieaFormatId
  meta: FrameieaFormatMeta
  cuts: ProjectedCutView[]
  totalDurationMs: number
  totalWebtoonHeightPx: number
  sliceBoundariesPx: number[]
  diagnostics: FormatDiagnostic[]
}

export const FRAMEIEA_FORMATS: FrameieaFormatMeta[] = [
  {
    id: 'webtoon',
    label: 'Webtoon / Comic',
    labelKo: '웹툰 콘티',
    badge: '3:4 Vertical',
    badgeKo: '3:4 세로',
    shortBadge: '3:4',
    preset: 'webtoon',
    targetAspectRatio: 'webtoon',
    defaultFps: 24,
    defaultDurationMs: 2500,
    defaultGutterPx: 56,
    defaultScrollWidth: 390,
    safeZone: 'webtoon_slice',
    description: '3:4 vertical scroll · cut gutters & 800/1600px slice seam audit',
    descriptionKo: '3:4 세로 스크롤 · 컷 여백 & 800/1600px 분할선 검증',
  },
  {
    id: 'film',
    label: 'Film / Video (16:9)',
    labelKo: '영상 / 영화 (16:9)',
    badge: '16:9 Wide',
    badgeKo: '16:9 와이드',
    shortBadge: '16:9',
    preset: 'standard',
    targetAspectRatio: '16:9',
    defaultFps: 24,
    defaultDurationMs: 2500,
    defaultGutterPx: 32,
    defaultScrollWidth: 720,
    safeZone: 'film_thirds',
    description: 'Widescreen shotlist · cumulative timecode & shot variety audit',
    descriptionKo: '와이드 샷리스트 · 누적 타임코드 & 샷 다양성 검증',
  },
  {
    id: 'shorts',
    label: 'Shorts / Reels (9:16)',
    labelKo: '쇼츠 / 릴스 (9:16)',
    badge: '9:16 Vertical',
    badgeKo: '9:16 숏폼',
    shortBadge: '9:16',
    preset: 'shorts',
    targetAspectRatio: '9:16',
    defaultFps: 30,
    defaultDurationMs: 1800,
    defaultGutterPx: 32,
    defaultScrollWidth: 390,
    safeZone: 'shorts_hud',
    description: '9:16 short-form · 3s hook, ≤60s runtime & HUD safe-area check',
    descriptionKo: '세로 숏폼 · 3초 훅, 60초 분량 & UI 안전영역 검증',
  },
  {
    id: 'sns',
    label: 'Carousel / SNS (1:1)',
    labelKo: '카드뉴스 / SNS (1:1)',
    badge: '1:1 Square',
    badgeKo: '1:1 정방형',
    shortBadge: '1:1',
    preset: 'standard',
    targetAspectRatio: '1:1',
    defaultFps: 24,
    defaultDurationMs: 3000,
    defaultGutterPx: 24,
    defaultScrollWidth: 560,
    safeZone: 'sns_margin',
    description: 'Square slides · 1/N slide framing, text density & caption pack',
    descriptionKo: '정방형 슬라이드 · 1/N 카드 배지, 텍스트 밀도 & 캡션 팩',
  },
  {
    id: 'animation',
    label: 'Animation (4:3)',
    labelKo: '애니메이션 (4:3)',
    badge: '4:3 Classic',
    badgeKo: '4:3 클래식',
    shortBadge: '4:3',
    preset: 'animation',
    targetAspectRatio: '4:3',
    defaultFps: 24,
    defaultDurationMs: 2000,
    defaultGutterPx: 32,
    defaultScrollWidth: 560,
    safeZone: 'none',
    description: 'Classic 4:3 animatic board · frame readout & onion-skin pacing',
    descriptionKo: '클래식 4:3 애니매틱 보드 · 프레임 카운트 & 어니언 스킨',
  },
]

export const FRAMEIEA_FORMAT_MAP: Record<FrameieaFormatId, FrameieaFormatMeta> = {
  webtoon: FRAMEIEA_FORMATS[0],
  film: FRAMEIEA_FORMATS[1],
  shorts: FRAMEIEA_FORMATS[2],
  sns: FRAMEIEA_FORMATS[3],
  animation: FRAMEIEA_FORMATS[4],
}

export function isFrameieaFormatId(value: unknown): value is FrameieaFormatId {
  return (
    value === 'webtoon' ||
    value === 'film' ||
    value === 'shorts' ||
    value === 'sns' ||
    value === 'animation'
  )
}

export function getFormatMeta(formatId: FrameieaFormatId): FrameieaFormatMeta {
  return FRAMEIEA_FORMAT_MAP[formatId] ?? FRAMEIEA_FORMATS[0]
}

export function getFormatDisplay(meta: FrameieaFormatMeta, lang: Lang) {
  const nameKey = `format.${meta.id}.name` as MessageKey
  const shortKey = `format.${meta.id}.short` as MessageKey
  const descKey = `format.${meta.id}.desc` as MessageKey
  return {
    label: t(lang, nameKey),
    badge: t(lang, shortKey),
    description: t(lang, descKey),
  }
}

export function getAspectRatioClass(ratio?: StoryboardAspectRatio): string {
  switch (ratio) {
    case '16:9':
      return 'aspect-video'
    case '9:16':
      return 'aspect-[9/16]'
    case '1:1':
      return 'aspect-square'
    case 'webtoon':
      return 'aspect-[3/4]'
    case '4:3':
    default:
      return 'aspect-[4/3]'
  }
}

export function aspectRatioHeightFactor(ratio?: StoryboardAspectRatio): number {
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

export function inferFormatFromDoc(
  doc: Pick<StoryboardDocument, 'activeFormat' | 'preset' | 'defaultAspectRatio'>,
): FrameieaFormatId {
  if (isFrameieaFormatId(doc.activeFormat)) {
    return doc.activeFormat
  }
  if (doc.preset === 'webtoon') return 'webtoon'
  if (doc.preset === 'shorts') return 'shorts'
  if (doc.preset === 'animation') return 'animation'
  if (doc.preset === 'standard' && doc.defaultAspectRatio === '1:1') return 'sns'
  if (doc.preset === 'standard' && doc.defaultAspectRatio === '16:9') return 'film'
  return doc.defaultAspectRatio === '4:3' ? 'animation' : 'film'
}

export function formatTimecode(ms: number): string {
  const safeMs = Math.max(0, Math.round(ms))
  const totalTenths = Math.floor(safeMs / 100)
  const tenths = totalTenths % 10
  const totalSec = Math.floor(totalTenths / 10)
  const sec = totalSec % 60
  const min = Math.floor(totalSec / 60)
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${tenths}`
}

export function formatSrtTimestamp(ms: number): string {
  const safeMs = Math.max(0, Math.round(ms))
  const millis = safeMs % 1000
  const totalSec = Math.floor(safeMs / 1000)
  const sec = totalSec % 60
  const totalMin = Math.floor(totalSec / 60)
  const min = totalMin % 60
  const hours = Math.floor(totalMin / 60)
  return `${String(hours).padStart(2, '0')}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(millis).padStart(3, '0')}`
}

const WEBTOON_BASIS_WIDTH_PX = 800
const WEBTOON_SLICE_HEIGHT_PX = 1280
const SHORTS_HOOK_MAX_MS = 3000
const SHORTS_TOTAL_MAX_MS = 60000
const SNS_TEXT_DENSE_THRESHOLD = 140

export function getVisibleOverlaysForFormat(
  cut: StoryboardCut,
  formatId: FrameieaFormatId,
): CutOverlay[] {
  const hidden = cut.formatOverrides?.[formatId]?.hiddenOverlayIds
  if (!hidden || hidden.length === 0) return cut.visuals.overlays
  const hiddenSet = new Set(hidden)
  return cut.visuals.overlays.filter((ov) => !hiddenSet.has(ov.id))
}

function hasShortsHudCollision(cut: StoryboardCut, hiddenOverlayIds?: string[]): boolean {
  const hiddenSet = hiddenOverlayIds?.length ? new Set(hiddenOverlayIds) : null
  return cut.visuals.overlays.some((ov) => {
    if (hiddenSet?.has(ov.id)) return false
    const inBottomHud = ov.y >= 72
    const inRightEngagementRail = ov.x >= 78 && ov.y >= 40
    return inBottomHud || inRightEngagementRail
  })
}

function getCutTextCharCount(cut: StoryboardCut): number {
  return [
    cut.narrative.action,
    cut.narrative.dialogue,
    cut.narrative.narration,
    cut.narrative.caption,
  ]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' ').length
}

export function projectStoryForFormat(
  doc: StoryboardDocument,
  formatId: FrameieaFormatId = inferFormatFromDoc(doc),
): StoryFormatProjection {
  const meta = getFormatMeta(formatId)
  const diagnostics: FormatDiagnostic[] = []
  const cuts: ProjectedCutView[] = []

  if (doc.cuts.length === 0) {
    diagnostics.push({ code: 'empty_story', severity: 'info' })
  }

  let runningMs = 0
  let webtoonY = 0
  let prevShotSize = ''
  let sameShotStreak = 0

  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const fmtOverride = cut.formatOverrides?.[formatId]
    const hasFormatOverride = Boolean(fmtOverride && Object.keys(fmtOverride).length > 0)

    // OpenUSD LIVRPS cascade: per-format override > explicit cut override > format default
    const hasCustomRatioOverride =
      fmtOverride?.aspectRatio !== undefined ||
      (cut.direction.aspectRatio !== undefined &&
        cut.direction.aspectRatio !== doc.defaultAspectRatio)
    const effectiveAspectRatio =
      fmtOverride?.aspectRatio ??
      (cut.direction.aspectRatio !== undefined &&
      cut.direction.aspectRatio !== doc.defaultAspectRatio
        ? cut.direction.aspectRatio
        : meta.targetAspectRatio)

    const hasCustomGutterOverride =
      cut.direction.gutterAfterPx !== undefined &&
      cut.direction.gutterAfterPx !== doc.defaultGutterPx
    const effectiveGutterPx =
      fmtOverride?.gutterAfterPx ??
      (hasCustomGutterOverride ? cut.direction.gutterAfterPx! : meta.defaultGutterPx)

    const effectiveDurationMs =
      fmtOverride?.durationMs ?? cut.direction.durationMs ?? meta.defaultDurationMs
    const timecodeStartMs = runningMs
    const timecodeEndMs = runningMs + effectiveDurationMs
    runningMs = timecodeEndMs

    const warnings: FormatDiagnosticCode[] = []

    const panelHeightPx = Math.round(
      WEBTOON_BASIS_WIDTH_PX * aspectRatioHeightFactor(effectiveAspectRatio),
    )
    const panelTop = webtoonY
    const panelBottom = webtoonY + panelHeightPx
    webtoonY = panelBottom + effectiveGutterPx

    if (formatId === 'webtoon') {
      const firstSeam =
        Math.floor(panelTop / WEBTOON_SLICE_HEIGHT_PX + 1) * WEBTOON_SLICE_HEIGHT_PX
      if (panelTop < firstSeam && panelBottom > firstSeam) {
        warnings.push('webtoon_slice_seam')
        diagnostics.push({
          code: 'webtoon_slice_seam',
          severity: 'warn',
          cutIndex: i,
          cutId: cut.id,
          detail: `${firstSeam}px`,
        })
      }
    }

    if (formatId === 'shorts') {
      if (i === 0 && effectiveDurationMs > SHORTS_HOOK_MAX_MS) {
        warnings.push('shorts_hook_too_long')
        diagnostics.push({
          code: 'shorts_hook_too_long',
          severity: 'warn',
          cutIndex: i,
          cutId: cut.id,
          detail: `${(effectiveDurationMs / 1000).toFixed(1)}s`,
        })
      }
      if (hasShortsHudCollision(cut, fmtOverride?.hiddenOverlayIds)) {
        warnings.push('shorts_hud_collision')
        diagnostics.push({
          code: 'shorts_hud_collision',
          severity: 'warn',
          cutIndex: i,
          cutId: cut.id,
        })
      }
    }

    if (formatId === 'sns') {
      const charCount = getCutTextCharCount(cut)
      if (charCount > SNS_TEXT_DENSE_THRESHOLD) {
        warnings.push('sns_text_dense')
        diagnostics.push({
          code: 'sns_text_dense',
          severity: 'warn',
          cutIndex: i,
          cutId: cut.id,
          detail: `${charCount}`,
        })
      }
    }

    if (formatId === 'film') {
      const shotSize = (cut.direction.shotSize ?? '').trim().toUpperCase()
      if (shotSize && shotSize === prevShotSize) {
        sameShotStreak += 1
      } else {
        prevShotSize = shotSize
        sameShotStreak = shotSize ? 1 : 0
      }
      if (sameShotStreak >= 3) {
        warnings.push('film_repeat_shot')
        diagnostics.push({
          code: 'film_repeat_shot',
          severity: 'warn',
          cutIndex: i,
          cutId: cut.id,
          detail: shotSize,
        })
      }
    }

    cuts.push({
      cutId: cut.id,
      index: i,
      effectiveAspectRatio,
      effectiveDurationMs,
      timecodeStartMs,
      timecodeEndMs,
      effectiveGutterPx,
      safeZone: meta.safeZone,
      ...(formatId === 'sns' ? { slideBadge: `${i + 1}/${doc.cuts.length}` } : {}),
      hasCustomRatioOverride,
      hasFormatOverride,
      ...(fmtOverride?.focalPoint ? { focalPoint: fmtOverride.focalPoint } : {}),
      ...(fmtOverride?.cropZoom !== undefined ? { cropZoom: fmtOverride.cropZoom } : {}),
      ...(fmtOverride?.hiddenOverlayIds?.length
        ? { hiddenOverlayIds: fmtOverride.hiddenOverlayIds }
        : {}),
      warnings,
    })
  }

  if (formatId === 'shorts' && runningMs > SHORTS_TOTAL_MAX_MS) {
    diagnostics.push({
      code: 'shorts_runtime_over_60s',
      severity: 'warn',
      detail: `${(runningMs / 1000).toFixed(1)}s`,
    })
  }

  const totalWebtoonHeightPx = doc.cuts.length > 0 ? webtoonY : 0
  const sliceBoundariesPx: number[] = []
  for (let seam = WEBTOON_SLICE_HEIGHT_PX; seam < totalWebtoonHeightPx; seam += WEBTOON_SLICE_HEIGHT_PX) {
    sliceBoundariesPx.push(seam)
  }

  return {
    formatId,
    meta,
    cuts,
    totalDurationMs: runningMs,
    totalWebtoonHeightPx,
    sliceBoundariesPx,
    diagnostics,
  }
}

export function generateSrtFromDoc(
  doc: StoryboardDocument,
  formatId: FrameieaFormatId = inferFormatFromDoc(doc),
): string {
  const projection = projectStoryForFormat(doc, formatId)
  const blocks: string[] = []
  let cueIndex = 1

  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const view = projection.cuts[i]
    if (!view) continue

    const dialogue = stripOuterDialogueQuotes(cut.narrative.dialogue)
    const narration = cut.narrative.narration.trim()
    const caption = cut.narrative.caption.trim()
    const action = cut.narrative.action.trim()

    const lines = [dialogue, narration, caption].filter(Boolean)
    const text = lines.length > 0 ? lines.join('\n') : action
    if (!text) continue

    blocks.push(
      `${cueIndex}\n${formatSrtTimestamp(view.timecodeStartMs)} --> ${formatSrtTimestamp(view.timecodeEndMs)}\n${text}`,
    )
    cueIndex += 1
  }

  return blocks.join('\n\n') + (blocks.length > 0 ? '\n' : '')
}

export type RecommendedExportId =
  | 'remix_sheet'
  | 'animatic_video'
  | 'cuts_png'
  | 'webtoon_800'
  | 'webtoon_1600'
  | 'pdf'
  | 'srt'
  | 'sns_pack'
  | 'otio'
  | 'capcut'
  | 'ai_tab_shortcut'

/** Niche-focused primary deliverables recommended first for each format projection. */
export const RECOMMENDED_EXPORTS_BY_FORMAT: Record<FrameieaFormatId, readonly RecommendedExportId[]> = {
  webtoon: ['webtoon_800', 'remix_sheet', 'pdf', 'cuts_png'],
  shorts: ['animatic_video', 'srt', 'capcut', 'ai_tab_shortcut'],
  film: ['animatic_video', 'otio', 'ai_tab_shortcut', 'remix_sheet'],
  sns: ['cuts_png', 'sns_pack', 'remix_sheet', 'pdf'],
  animation: ['animatic_video', 'remix_sheet', 'cuts_png', 'pdf'],
}

export function getRecommendedExportIds(formatId: FrameieaFormatId): readonly RecommendedExportId[] {
  return RECOMMENDED_EXPORTS_BY_FORMAT[formatId] ?? RECOMMENDED_EXPORTS_BY_FORMAT.webtoon
}

export const MIN_CUT_DURATION_MS = 300
export const MAX_CUT_DURATION_MS = 30_000

/** Nudges cut timing safely during live animatic pacing review without float drift. */
export function nudgeCutDurationMs(currentMs: number, deltaMs: number): number {
  const safeBase = Number.isFinite(currentMs) ? currentMs : 2500
  const safeDelta = Number.isFinite(deltaMs) ? deltaMs : 0
  const next = Math.round((safeBase + safeDelta) / 100) * 100
  return Math.max(MIN_CUT_DURATION_MS, Math.min(MAX_CUT_DURATION_MS, next))
}

export interface AnimaticRhythmSummary {
  cutCount: number
  totalDurationMs: number
  averageCutDurationMs: number
  openingHookMs: number
  hookStatus: 'ok' | 'warn' | 'none'
  runtimeCapStatus: 'ok' | 'warn' | 'none'
  warningCount: number
  healthy: boolean
}

/** Computes live director pacing telemetry for the $0 Animatic HUD. */
export function computeAnimaticRhythmSummary(
  projection: StoryFormatProjection,
): AnimaticRhythmSummary {
  const cutCount = projection.cuts.length
  const totalDurationMs = projection.totalDurationMs
  const averageCutDurationMs = cutCount > 0 ? Math.round(totalDurationMs / cutCount) : 0
  const openingHookMs = projection.cuts[0]?.effectiveDurationMs ?? 0
  const warningCount = projection.diagnostics.filter((d) => d.severity === 'warn').length

  const isShorts = projection.formatId === 'shorts'
  const hookStatus: AnimaticRhythmSummary['hookStatus'] =
    isShorts && cutCount > 0 ? (openingHookMs <= 3000 ? 'ok' : 'warn') : 'none'
  const runtimeCapStatus: AnimaticRhythmSummary['runtimeCapStatus'] =
    isShorts && cutCount > 0 ? (totalDurationMs <= 60_000 ? 'ok' : 'warn') : 'none'

  return {
    cutCount,
    totalDurationMs,
    averageCutDurationMs,
    openingHookMs,
    hookStatus,
    runtimeCapStatus,
    warningCount,
    healthy: cutCount > 0 && warningCount === 0,
  }
}

export function generateSnsCarouselCopy(
  doc: StoryboardDocument,
  lang: Lang = 'en',
): string {
  const isKo = lang === 'ko'
  const total = doc.cuts.length
  const lines: string[] = [
    `# ${doc.title || (isKo ? 'SNS 카드뉴스' : 'SNS Carousel')} (${total} ${isKo ? '슬라이드' : 'Slides'})`,
    '',
  ]

  doc.cuts.forEach((cut, idx) => {
    const slideLabel = isKo ? `슬라이드 ${idx + 1}/${total}` : `Slide ${idx + 1}/${total}`
    lines.push(`## ${slideLabel}`)
    if (cut.narrative.caption.trim()) {
      lines.push(`**${isKo ? '헤드라인' : 'Headline'}**: ${cut.narrative.caption.trim()}`)
    }
    if (cut.narrative.dialogue.trim()) {
      lines.push(`> ${cut.narrative.dialogue.trim()}`)
    }
    if (cut.narrative.narration.trim()) {
      lines.push(cut.narrative.narration.trim())
    }
    if (cut.narrative.action.trim()) {
      lines.push(`*${isKo ? '비주얼 노트' : 'Visual Note'}*: ${cut.narrative.action.trim()}`)
    }
    lines.push('')
  })

  lines.push('---')
  lines.push(
    isKo
      ? '### 추천 캡션 & 해시태그\n저장해두고 다음 편도 기대해 주세요! #스토리보드 #카드뉴스 #Frameiea'
      : '### Caption & Hashtags\nSave this post and follow for the next part! #storyboard #carousel #Frameiea',
  )

  return lines.join('\n')
}
