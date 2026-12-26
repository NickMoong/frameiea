import { applyAutoDuration } from '@/core/pacing'
import { createEmptyCut, makeStoryboardId } from '@/core/schema'
import { splitScript, type SplitScriptOptions } from '@/core/scriptSplit'
import type {
  AufScene,
  CutOverlay,
  FrameieaFormatId,
  StoryboardAspectRatio,
  StoryboardCut,
} from '@/types/storyboard'

export interface ParseScriptOptions extends SplitScriptOptions {
  /** Estimate a duration from dialogue/narration/shot size for cuts without an explicit `[Ns]`. */
  autoTime?: boolean
  /** Format whose tempo the estimate follows (shorts are punchier, carousels slower). */
  formatId?: FrameieaFormatId
}

export interface ParsedScript {
  cuts: StoryboardCut[]
  /** One scene per heading (`S#1. ...`, `INT. ...`), linked to its cuts. */
  scenes: AufScene[]
}

/**
 * Convert raw script or story text into cuts and scenes.
 * Runs 100% locally in the browser without requiring any AI API key.
 */
export function parseScript(rawText: string, options: ParseScriptOptions = {}): ParsedScript {
  const split = splitScript(rawText, options)
  const scenes = split.scenes.map(
    (heading): AufScene => ({ id: makeStoryboardId('scn'), heading, cutIds: [] }),
  )

  const cuts = split.beats.map((beat, idx) => {
    const { action, dialogue, narration, sfx, caption, speaker } = beat
    const scene = beat.sceneIndex !== undefined ? scenes[beat.sceneIndex] : undefined
    const overlays: CutOverlay[] = []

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
      ...(scene ? { sceneId: scene.id } : {}),
      direction: {
        shotSize: beat.shotSize ?? 'MS',
        ...(beat.durationMs !== undefined ? { durationMs: beat.durationMs } : {}),
        ...(beat.transition ? { transition: beat.transition } : {}),
      },
      narrative: { action, dialogue, narration, sfx, caption, ...(speaker ? { speaker } : {}) },
      visuals: {
        candidates: [],
        overlays,
      },
    })
    scene?.cutIds.push(cut.id)

    // Explicit `[Ns]` stays manual; estimates are marked auto so a later re-time may refine them.
    if (beat.durationMs === undefined && options.autoTime) {
      return applyAutoDuration(cut, { formatId: options.formatId }).cut
    }
    return cut
  })

  return { cuts, scenes }
}

/** `parseScript` for callers without scenes: the cuts alone, not linked to any scene. */
export function parseScriptToCuts(
  rawText: string,
  _defaultAspectRatio?: StoryboardAspectRatio,
  options: ParseScriptOptions = {},
): StoryboardCut[] {
  return parseScript(rawText, options).cuts.map(({ sceneId: _sceneId, ...cut }) => cut)
}
