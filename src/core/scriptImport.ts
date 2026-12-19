import { applyAutoDuration } from '@/core/pacing'
import { createEmptyCut, makeStoryboardId } from '@/core/schema'
import type {
  CutOverlay,
  FrameieaFormatId,
  StoryboardAspectRatio,
  StoryboardCut,
} from '@/types/storyboard'

const SHOT_REGEX = /\[(EWS|WS|MS|CU|ECU)\]/i
const DURATION_REGEX = /(?:\[(\d+(?:\.\d+)?)s\]|\((\d+(?:\.\d+)?)s\))/i
const NARRATION_LINE_REGEX = /^(?:나레이션|내레이션|N|Narration)\s*[:：]\s*(.+)$/i
const BRACKET_NARRATION_REGEX = /^\[(?:나레이션|내레이션)\]\s*(.+)$/i
const SFX_LINE_REGEX = /^(?:효과음|SFX)\s*[:：]\s*(.+)$/i
const LABELED_DIALOGUE_REGEX = /^(?:대사|D)\s*[:：]\s*(.+)$/i
const SPEAKER_QUOTE_REGEX = /^[^:："\n]{1,20}\s*[:：]\s*["“「](.+?)["”」]$/
const WRAPPED_QUOTE_REGEX = /^["“「](.+?)["”」]$/

export interface ParseScriptOptions {
  /** Estimate a duration from dialogue/narration/shot size for cuts without an explicit `[Ns]`. */
  autoTime?: boolean
  /** Format whose tempo the estimate follows (shorts are punchier, carousels slower). */
  formatId?: FrameieaFormatId
}

/**
 * Convert raw script or story text into an array of cuts split on blank lines or `---` dividers.
 * Runs 100% locally in the browser without requiring any AI API key.
 */
export function parseScriptToCuts(
  rawText: string,
  _defaultAspectRatio?: StoryboardAspectRatio,
  options: ParseScriptOptions = {},
): StoryboardCut[] {
  const normalized = rawText.trim()
  if (!normalized) return []

  const blocks = normalized
    .split(/(?:\r?\n\s*---+\s*\r?\n|\r?\n\s*\r?\n+)/)
    .map((b) => b.trim())
    .filter(Boolean)

  return blocks.map((block, idx) => {
    let working = block
    let shotSize = 'MS'
    let durationMs: number | undefined

    const shotMatch = working.match(SHOT_REGEX)
    if (shotMatch) {
      shotSize = shotMatch[1].toUpperCase()
      working = working.replace(SHOT_REGEX, '').trim()
    }

    const durMatch = working.match(DURATION_REGEX)
    if (durMatch) {
      const sec = Number.parseFloat(durMatch[1] ?? durMatch[2])
      if (Number.isFinite(sec) && sec > 0) {
        durationMs = Math.round(sec * 1000)
      }
      working = working.replace(DURATION_REGEX, '').trim()
    }

    const actionLines: string[] = []
    const dialogueLines: string[] = []
    const narrationLines: string[] = []
    const sfxLines: string[] = []
    const overlays: CutOverlay[] = []

    const lines = working
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)

    for (const line of lines) {
      const narrMatch = line.match(NARRATION_LINE_REGEX) ?? line.match(BRACKET_NARRATION_REGEX)
      if (narrMatch) {
        narrationLines.push(narrMatch[1].trim())
        continue
      }

      const sfxMatch = line.match(SFX_LINE_REGEX)
      if (sfxMatch) {
        sfxLines.push(sfxMatch[1].trim())
        continue
      }

      const labeledDialMatch = line.match(LABELED_DIALOGUE_REGEX)
      if (labeledDialMatch) {
        dialogueLines.push(labeledDialMatch[1].trim().replace(/^["“「]|["”」]$/g, ''))
        continue
      }

      const speakerQuoteMatch = line.match(SPEAKER_QUOTE_REGEX)
      if (speakerQuoteMatch) {
        dialogueLines.push(speakerQuoteMatch[1].trim())
        continue
      }

      const wrappedQuoteMatch = line.match(WRAPPED_QUOTE_REGEX)
      if (wrappedQuoteMatch) {
        dialogueLines.push(wrappedQuoteMatch[1].trim())
        continue
      }

      actionLines.push(line)
    }

    const dialogue = dialogueLines.join('\n')
    const narration = narrationLines.join('\n')
    const sfx = sfxLines.join(' ')
    const action = actionLines.join(' ')

    if (dialogue) {
      overlays.push({
        id: makeStoryboardId('ov'),
        type: 'speech_bubble',
        x: 50,
        y: 24,
        text: dialogue,
      })
    }

    if (narration) {
      overlays.push({
        id: makeStoryboardId('ov'),
        type: 'narration_box',
        x: 50,
        y: 80,
        text: narration,
      })
    }

    const cut = createEmptyCut(idx, {
      direction: {
        shotSize,
        ...(durationMs !== undefined ? { durationMs } : {}),
      },
      narrative: {
        action,
        dialogue,
        narration,
        sfx,
        caption: '',
      },
      visuals: {
        candidates: [],
        overlays,
      },
    })
    // Explicit `[Ns]` stays manual; estimates are marked auto so a later re-time may refine them.
    if (durationMs === undefined && options.autoTime) {
      return applyAutoDuration(cut, { formatId: options.formatId }).cut
    }
    return cut
  })
}
