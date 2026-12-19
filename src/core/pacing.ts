import type {
  CutFormatOverride,
  FrameieaFormatId,
  StoryboardCut,
  StoryboardDocument,
} from '@/types/storyboard'

/**
 * Pacing engine: suggests a cut duration from what is actually said and shown in the cut.
 *
 * Pure, deterministic, offline. The goal is a sensible first-pass rhythm right after a
 * script is pasted, so the `$0` animatic already "breathes" before any manual tuning.
 *
 * Model:
 *   speechMs  = spoken time of dialogue + narration (per-script reading rates + punctuation pauses)
 *               + lead-in / tail breathing room
 *   visualMs  = shot-size hold (wide shots linger, close-ups snap) × format tempo
 *               + extra dwell for richly described action
 *   suggested = max(speechMs, visualMs), clamped and rounded to 100 ms
 */

/** Syllables / characters / words per second at a natural (TTS rate 1.0) delivery. */
const RATES = {
  hangulPerSec: 6,
  kanaPerSec: 8,
  hanPerSec: 4.5,
  latinWordsPerSec: 2.7,
} as const

const PAUSE_MS = {
  ellipsis: 400,
  sentenceEnd: 300,
  dash: 200,
  comma: 150,
  lineBreak: 250,
  betweenVoices: 250,
} as const

const SPEECH_LEAD_IN_MS = 250
const SPEECH_TAIL_MS = 450
/** Fraction of the action text's reading time that turns into extra on-screen dwell. */
const ACTION_DWELL_FACTOR = 0.35
const ACTION_DWELL_MAX_MS = 1800
const SFX_ONLY_BONUS_MS = 300

export const PACING_MIN_MS = 800
export const PACING_MAX_MS = 15_000

const SHOT_HOLD_MS: Record<string, number> = {
  EWS: 3200,
  WS: 2600,
  MS: 2000,
  CU: 1600,
  ECU: 1300,
}
const DEFAULT_SHOT_HOLD_MS = 2000

/** Format tempo: shorts are punchier, carousel slides need reading time. */
const FORMAT_TEMPO: Record<FrameieaFormatId, number> = {
  webtoon: 1,
  film: 1,
  shorts: 0.8,
  sns: 1.2,
  animation: 0.9,
}

const HANGUL_RE = /[가-힣]/g
const KANA_RE = /[぀-ヿ]/g
const HAN_RE = /[㐀-䶿一-鿿]/g
// Latin-ish words (incl. accented letters, digits, apostrophes) once CJK/Hangul is stripped.
const LATIN_WORD_RE = /[A-Za-z0-9À-ɏ]+(?:['’][A-Za-zÀ-ɏ]+)*/g
const ELLIPSIS_RE = /…|\.{3,}/g
const SENTENCE_END_RE = /[.!?。！？]+/g
const DASH_RE = /—|–|--/g
const COMMA_RE = /[,，、;；:：]/g

function countMatches(text: string, re: RegExp): number {
  return text.match(re)?.length ?? 0
}

/** Estimated spoken duration (ms) of a block of text, without lead-in/tail padding. */
export function estimateSpokenMs(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  let total = 0
  for (const line of lines) {
    const hangul = countMatches(line, HANGUL_RE)
    const kana = countMatches(line, KANA_RE)
    const han = countMatches(line, HAN_RE)
    const latinSource = line.replace(HANGUL_RE, ' ').replace(KANA_RE, ' ').replace(HAN_RE, ' ')
    const latinWords = countMatches(latinSource, LATIN_WORD_RE)

    total +=
      (hangul / RATES.hangulPerSec +
        kana / RATES.kanaPerSec +
        han / RATES.hanPerSec +
        latinWords / RATES.latinWordsPerSec) *
      1000

    // Pauses: count ellipses first, then strip them so "..." is not three sentence ends.
    const ellipses = countMatches(line, ELLIPSIS_RE)
    const withoutEllipsis = line.replace(ELLIPSIS_RE, ' ')
    // A trailing sentence end on the last line is covered by the tail padding.
    const sentenceEnds = countMatches(withoutEllipsis.replace(/[.!?。！？]+\s*$/, ''), SENTENCE_END_RE)
    total +=
      ellipses * PAUSE_MS.ellipsis +
      sentenceEnds * PAUSE_MS.sentenceEnd +
      countMatches(withoutEllipsis, DASH_RE) * PAUSE_MS.dash +
      countMatches(withoutEllipsis, COMMA_RE) * PAUSE_MS.comma
  }
  total += Math.max(0, lines.length - 1) * PAUSE_MS.lineBreak
  return Math.round(total)
}

export interface CutPacingBreakdown {
  /** Final suggested duration, clamped and rounded to 100 ms. */
  suggestedMs: number
  /** Spoken dialogue + narration incl. breathing room (0 when the cut is silent). */
  speechMs: number
  /** Shot-size hold × format tempo + action dwell. */
  visualMs: number
  /** Which side decided the length. */
  drivenBy: 'speech' | 'visual'
}

export interface PacingOptions {
  formatId?: FrameieaFormatId
  minMs?: number
  maxMs?: number
}

export function explainCutPacing(cut: StoryboardCut, options: PacingOptions = {}): CutPacingBreakdown {
  const { dialogue = '', narration = '', action = '', sfx = '' } = cut.narrative ?? {}
  const tempo = FORMAT_TEMPO[options.formatId ?? 'film'] ?? 1
  const minMs = options.minMs ?? PACING_MIN_MS
  const maxMs = options.maxMs ?? PACING_MAX_MS

  const dialogueMs = estimateSpokenMs(dialogue)
  const narrationMs = estimateSpokenMs(narration)
  const rawSpeech =
    dialogueMs + narrationMs + (dialogueMs > 0 && narrationMs > 0 ? PAUSE_MS.betweenVoices : 0)
  const speechMs = rawSpeech > 0 ? rawSpeech + SPEECH_LEAD_IN_MS + SPEECH_TAIL_MS : 0

  const shotKey = (cut.direction?.shotSize ?? '').toUpperCase()
  const hold = (SHOT_HOLD_MS[shotKey] ?? DEFAULT_SHOT_HOLD_MS) * tempo
  const actionDwell = Math.min(ACTION_DWELL_MAX_MS, estimateSpokenMs(action) * ACTION_DWELL_FACTOR)
  const sfxBonus = rawSpeech === 0 && sfx.trim() ? SFX_ONLY_BONUS_MS : 0
  const visualMs = Math.round(hold + actionDwell + sfxBonus)

  const raw = Math.max(speechMs, visualMs)
  const suggestedMs = Math.min(maxMs, Math.max(minMs, Math.round(raw / 100) * 100))

  return {
    suggestedMs,
    speechMs,
    visualMs,
    drivenBy: speechMs >= visualMs ? 'speech' : 'visual',
  }
}

export function estimateCutDurationMs(cut: StoryboardCut, options: PacingOptions = {}): number {
  return explainCutPacing(cut, options).suggestedMs
}

export interface AutoTimeOptions extends PacingOptions {
  /** Restrict to these cuts (default: all). */
  cutIds?: string[]
  /** Only fill cuts that have no duration at all for the target format yet. */
  onlyUntimed?: boolean
  /**
   * Also overwrite durations the user set by hand (or explicit `[Ns]` from a script).
   * Off by default: only untimed cuts and cuts whose duration is still the last auto value change.
   */
  force?: boolean
}

export interface AutoTimeResult {
  doc: StoryboardDocument
  /** Number of cuts whose duration actually changed. */
  changedCount: number
  /** Cuts left alone because their duration was set by hand (only when `force` is off). */
  skippedManualCount: number
  totalBeforeMs: number
  totalAfterMs: number
}

/** Tempo-neutral formats share `direction.durationMs`; others get a per-format override. */
function hasNeutralTempo(formatId: FrameieaFormatId | undefined): boolean {
  return (FORMAT_TEMPO[formatId ?? 'film'] ?? 1) === 1
}

type DurationSlot = { durationMs?: number; durationAutoMs?: number; durationFrames?: number }

/** A slot is "auto" when its duration is still exactly the value the pacing engine last wrote. */
export function isAutoDuration(slot: DurationSlot | undefined): boolean {
  return (
    slot?.durationMs !== undefined &&
    slot.durationAutoMs !== undefined &&
    slot.durationMs === slot.durationAutoMs
  )
}

function writeAutoSlot<T extends DurationSlot>(slot: T, ms: number): T {
  const next = { ...slot, durationMs: ms, durationAutoMs: ms }
  // A stale frame count would win over the new ms value in NLE exports.
  delete next.durationFrames
  return next
}

function clearAutoSlot<T extends DurationSlot>(slot: T): T {
  const next = { ...slot }
  delete next.durationMs
  delete next.durationAutoMs
  delete next.durationFrames
  return next
}

function effectiveDurationMs(
  cut: StoryboardCut,
  formatId: FrameieaFormatId | undefined,
  defaultDurationMs: number,
): number {
  const fmt = formatId ? cut.formatOverrides?.[formatId]?.durationMs : undefined
  return fmt ?? cut.direction?.durationMs ?? defaultDurationMs
}

/**
 * Write auto durations onto one cut.
 *
 * - The shared `direction.durationMs` always receives the tempo-neutral estimate, so timing a
 *   cut while in Shorts never leaks Shorts' punchier tempo into Film/Webtoon.
 * - A format with a non-neutral tempo stores its own estimate in `formatOverrides[format]`.
 * - Manual durations (no matching `durationAutoMs`) are kept unless `force` is set.
 *
 * Returns the same object when nothing changed.
 */
export function applyAutoDuration(
  cut: StoryboardCut,
  options: { formatId?: FrameieaFormatId; force?: boolean } = {},
): { cut: StoryboardCut; skippedManual: boolean } {
  const { formatId, force = false } = options
  const canWrite = (slot: DurationSlot | undefined) =>
    force || slot?.durationMs === undefined || isAutoDuration(slot)

  let next = cut
  let skippedManual = false

  const neutralMs = estimateCutDurationMs(cut)
  const dir = cut.direction ?? {}
  const baseWritable = canWrite(dir)
  if (baseWritable) {
    if (dir.durationMs !== neutralMs || dir.durationAutoMs !== neutralMs || dir.durationFrames !== undefined) {
      next = { ...next, direction: writeAutoSlot(dir, neutralMs) }
    }
  } else if (!formatId || hasNeutralTempo(formatId)) {
    skippedManual = true
  }

  if (formatId && !hasNeutralTempo(formatId)) {
    const fmtMs = estimateCutDurationMs(cut, { formatId })
    const ov = cut.formatOverrides?.[formatId]
    // With no override of its own, the format inherits the shared duration: a manual shared
    // value is the user's choice for this format too.
    const ovWritable = ov?.durationMs === undefined ? baseWritable : canWrite(ov)
    if (!ovWritable) {
      skippedManual = true
    } else {
      const baseAfter = next.direction?.durationMs
      let nextOv: CutFormatOverride | undefined
      if (fmtMs === baseAfter) {
        // Same as the shared value: drop an auto override instead of duplicating it.
        nextOv = ov && ov.durationMs !== undefined ? clearAutoSlot(ov) : ov
      } else if (ov?.durationMs !== fmtMs || ov?.durationAutoMs !== fmtMs || ov?.durationFrames !== undefined) {
        nextOv = writeAutoSlot(ov ?? {}, fmtMs)
      } else {
        nextOv = ov
      }
      if (nextOv !== ov) {
        const overrides = { ...(next.formatOverrides ?? {}) }
        if (nextOv && Object.keys(nextOv).length > 0) overrides[formatId] = nextOv
        else delete overrides[formatId]
        next = { ...next, formatOverrides: overrides }
        if (Object.keys(overrides).length === 0) delete next.formatOverrides
      }
    }
  }

  return { cut: next, skippedManual: next === cut && skippedManual }
}

/**
 * Re-time cuts from dialogue/narration/shot size for `options.formatId`.
 * Manual durations are preserved unless `force` is set (see `applyAutoDuration`).
 */
export function opAutoTimeCuts(
  doc: StoryboardDocument,
  defaultDurationMs: number,
  options: AutoTimeOptions = {},
): AutoTimeResult {
  const scope = options.cutIds ? new Set(options.cutIds) : null
  const { formatId, force, onlyUntimed } = options
  let changedCount = 0
  let skippedManualCount = 0
  let totalBeforeMs = 0
  let totalAfterMs = 0

  const nextCuts = doc.cuts.map((cut) => {
    const before = effectiveDurationMs(cut, formatId, defaultDurationMs)
    totalBeforeMs += before

    const hasAnyDuration =
      (formatId ? cut.formatOverrides?.[formatId]?.durationMs : undefined) !== undefined ||
      cut.direction?.durationMs !== undefined
    if ((scope && !scope.has(cut.id)) || (onlyUntimed && hasAnyDuration)) {
      totalAfterMs += before
      return cut
    }

    const res = applyAutoDuration(cut, { formatId, force })
    if (res.skippedManual) skippedManualCount += 1
    totalAfterMs += effectiveDurationMs(res.cut, formatId, defaultDurationMs)
    if (res.cut !== cut) changedCount += 1
    return res.cut
  })

  if (changedCount === 0) {
    return { doc, changedCount, skippedManualCount, totalBeforeMs, totalAfterMs }
  }
  return {
    doc: { ...doc, cuts: nextCuts, updatedAt: Date.now() },
    changedCount,
    skippedManualCount,
    totalBeforeMs,
    totalAfterMs,
  }
}
