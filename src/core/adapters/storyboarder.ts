/**
 * Wonder Unit Storyboarder (`.storyboarder` JSON) Bidirectional Adapter for AUF v3.
 *
 * Enables seamless migration from and round-tripping with the open-source Wonder Unit
 * Storyboarder format (`version`, `aspectRatio`, `fps`, `boards[]`).
 *
 * Zero DOM dependencies — 100% pure TypeScript.
 */
import type {
  AdapterExportResult,
  AdapterFormatDescriptor,
  AdapterImportResult,
} from '@/core/adapters/types'
import { stripOuterDialogueQuotes } from '@/core/dialogue'
import { inferFormatFromDoc, projectStoryForFormat } from '@/core/formats'
import { createEmptyCut, createEmptyStoryboard, makeStoryboardId, reindexCuts } from '@/core/schema'
import type {
  FrameieaFormatId,
  StoryboardAspectRatio,
  StoryboardCut,
  StoryboardDocument,
} from '@/types/storyboard'

export const STORYBOARDER_ADAPTER_DESCRIPTOR: AdapterFormatDescriptor = {
  id: 'storyboarder',
  name: 'Wonder Unit Storyboarder (.storyboarder)',
  extensions: ['.storyboarder'],
  supportsImport: true,
  supportsExport: true,
  supportsConform: false,
  compatibleApps: ['Wonder Unit Storyboarder'],
}

export interface StoryboarderBoard {
  uid: string
  url: string
  newShot: boolean
  lastEdited: number
  layers: Record<string, { url: string }>
  shot: string
  number: number
  time: number
  duration: number
  lineMileage: number
  dialogue: string
  action: string
  notes: string
}

export interface StoryboarderDocument {
  version: string
  aspectRatio: number
  fps: number
  defaultBoardTiming: number
  boards: StoryboarderBoard[]
}

function aspectRatioToFloat(ratio: StoryboardAspectRatio): number {
  switch (ratio) {
    case '16:9':
      return Number((16 / 9).toFixed(4))
    case '9:16':
      return Number((9 / 16).toFixed(4))
    case '1:1':
      return 1
    case 'webtoon':
      return 0.75
    case '4:3':
    default:
      return Number((4 / 3).toFixed(4))
  }
}

function floatToAspectRatio(val: number): {
  aspectRatio: StoryboardAspectRatio
  formatId: FrameieaFormatId
  preset: StoryboardDocument['preset']
} {
  if (!Number.isFinite(val) || val <= 0) {
    return { aspectRatio: '16:9', formatId: 'film', preset: 'standard' }
  }
  if (val >= 1.55) return { aspectRatio: '16:9', formatId: 'film', preset: 'standard' }
  if (val >= 1.15) return { aspectRatio: '4:3', formatId: 'animation', preset: 'animation' }
  if (val >= 0.88) return { aspectRatio: '1:1', formatId: 'sns', preset: 'standard' }
  if (val >= 0.66) return { aspectRatio: 'webtoon', formatId: 'webtoon', preset: 'webtoon' }
  return { aspectRatio: '9:16', formatId: 'shorts', preset: 'shorts' }
}

export function exportStoryboardToStoryboarder(
  doc: StoryboardDocument,
  opts: { formatId?: FrameieaFormatId } = {},
): AdapterExportResult<StoryboarderDocument> {
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, formatId)

  let cumulativeMs = 0
  const boards: StoryboarderBoard[] = doc.cuts.map((cut, idx) => {
    const view = projection.cuts[idx]
    const duration = view?.effectiveDurationMs ?? projection.meta.defaultDurationMs
    const startTime = cumulativeMs
    cumulativeMs += duration

    const padded = String(idx + 1).padStart(4, '0')
    const shotLabel = cut.externalIds?.storyboarderShot || `${idx + 1}A`
    const noteParts = [
      cut.direction.shotSize ? `Shot: ${cut.direction.shotSize}` : '',
      cut.direction.cameraAngle ? `Angle: ${cut.direction.cameraAngle}` : '',
      cut.direction.cameraMove ? `Move: ${cut.direction.cameraMove}` : '',
      cut.narrative.narration.trim() ? `Narration: ${cut.narrative.narration.trim()}` : '',
      cut.narrative.sfx.trim() ? `SFX: ${cut.narrative.sfx.trim()}` : '',
      cut.narrative.notes?.trim() ?? '',
    ].filter(Boolean)

    return {
      uid: cut.id,
      url: `board-${padded}.png`,
      newShot: true,
      lastEdited: doc.updatedAt || Date.now(),
      layers: {
        reference: { url: `board-${padded}-reference.png` },
        notes: { url: `board-${padded}-notes.png` },
      },
      shot: shotLabel,
      number: idx + 1,
      time: startTime,
      duration,
      lineMileage: cut.visuals.sketch?.strokes.length ?? 0,
      dialogue: stripOuterDialogueQuotes(cut.narrative.dialogue),
      action: cut.narrative.action,
      notes: noteParts.join('\n'),
    }
  })

  const output: StoryboarderDocument = {
    version: '1.0.0',
    aspectRatio: aspectRatioToFloat(projection.meta.targetAspectRatio),
    fps: doc.fps || projection.meta.defaultFps,
    defaultBoardTiming: projection.meta.defaultDurationMs,
    boards,
  }

  return {
    ok: true,
    output,
    mimeType: 'application/json;charset=utf-8',
    suggestedExtension: '.storyboarder',
    report: {
      adapterId: 'storyboarder',
      targetLabel: STORYBOARDER_ADAPTER_DESCRIPTOR.name,
      direction: 'export',
      losslessFields: [
        'cuts.id (board.uid)',
        'cuts.order & duration',
        'narrative.action & dialogue',
        'fps & aspectRatio',
      ],
      approximatedFields: ['narration, sfx & camera specs (packed into board.notes)'],
      droppedFields: ['styleBible', 'visuals.sketch vectors', 'visuals.overlays coordinates'],
      diagnostics: [],
    },
  }
}

export function importStoryboarderToStoryboard(
  rawJson: string,
  titleFallback = 'Imported Storyboarder Project',
): AdapterImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch (err) {
    return {
      ok: false,
      reason:
        err instanceof Error
          ? `Invalid .storyboarder JSON: ${err.message}`
          : 'Invalid .storyboarder JSON',
    }
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray((parsed as StoryboarderDocument).boards)
  ) {
    return { ok: false, reason: 'Invalid .storyboarder file: missing "boards" array.' }
  }

  const sb = parsed as Partial<StoryboarderDocument>
  const { aspectRatio, formatId, preset } = floatToAspectRatio(sb.aspectRatio ?? 16 / 9)
  const fps = typeof sb.fps === 'number' && sb.fps > 0 ? sb.fps : 24
  const defaultTiming =
    typeof sb.defaultBoardTiming === 'number' && sb.defaultBoardTiming > 0
      ? sb.defaultBoardTiming
      : 2000

  const doc = createEmptyStoryboard('storyboarder-import', {
    title: titleFallback,
    preset,
    fps,
    defaultAspectRatio: aspectRatio,
    activeFormat: formatId,
  })

  const cuts: StoryboardCut[] = (sb.boards ?? []).map((board, idx) => {
    const b = (board ?? {}) as Partial<StoryboarderBoard>
    const dialogue = String(b.dialogue ?? '').trim()
    const action = String(b.action ?? '').trim()
    const rawNotes = String(b.notes ?? '').trim()

    let narration = ''
    let sfx = ''
    let shotSize = 'MS'
    const remainingNotes: string[] = []

    for (const line of rawNotes.split(/\r?\n/)) {
      const t = line.trim()
      if (!t) continue
      const shotM = t.match(/^Shot\s*:\s*(.+)$/i)
      const narM = t.match(/^Narration\s*:\s*(.+)$/i)
      const sfxM = t.match(/^SFX\s*:\s*(.+)$/i)
      if (shotM) shotSize = shotM[1].trim()
      else if (narM) narration = [narration, narM[1].trim()].filter(Boolean).join('\n')
      else if (sfxM) sfx = [sfx, sfxM[1].trim()].filter(Boolean).join(' ')
      else remainingNotes.push(t)
    }

    const overlays = []
    if (dialogue) {
      overlays.push({
        id: makeStoryboardId('ov'),
        type: 'speech_bubble' as const,
        x: 50,
        y: 22,
        text: dialogue,
      })
    }

    return createEmptyCut(idx, {
      ...(typeof b.uid === 'string' && b.uid.trim() ? { id: b.uid.trim() } : {}),
      externalIds: {
        ...(b.shot ? { storyboarderShot: String(b.shot) } : {}),
        ...(b.url ? { storyboarderImage: String(b.url) } : {}),
      },
      narrative: {
        action,
        dialogue,
        narration,
        sfx,
        caption: '',
        ...(remainingNotes.length > 0 ? { notes: remainingNotes.join('\n') } : {}),
      },
      direction: {
        shotSize,
        durationMs:
          typeof b.duration === 'number' && b.duration >= 0 ? Math.round(b.duration) : defaultTiming,
      },
      visuals: {
        candidates: [],
        overlays,
      },
    })
  })

  return {
    ok: true,
    doc: {
      ...doc,
      cuts: reindexCuts(cuts),
      updatedAt: Date.now(),
    },
    report: {
      adapterId: 'storyboarder',
      targetLabel: STORYBOARDER_ADAPTER_DESCRIPTOR.name,
      direction: 'import',
      losslessFields: ['boards.uid -> cuts.id', 'duration', 'action', 'dialogue', 'notes', 'fps'],
      approximatedFields: ['numeric aspectRatio -> nearest Frameiea format'],
      droppedFields: ['external disk board-*.png files (drop images onto cuts to attach)'],
      diagnostics: [],
    },
  }
}
