/**
 * Toon Boom Storyboard Pro Style Object-ID CSV Round-Trip Adapter for AUF v3.
 *
 * Exports a UTF-8 CSV shotlist containing immutable `CutID` columns so translators,
 * writers, and producers can edit Action, Dialogue, Narration, SFX, Shot, Duration(s),
 * or ExternalBrief in Excel / Google Sheets and non-destructively conform changes back
 * into Frameiea without touching sketches, visual takes, or overlay coordinates.
 *
 * Zero DOM dependencies — 100% pure TypeScript RFC 4180 parser & emitter.
 */
import type {
  AdapterConformChange,
  AdapterConformResult,
  AdapterExportResult,
  AdapterFormatDescriptor,
} from '@/core/adapters/types'
import { formatTimecode, inferFormatFromDoc, projectStoryForFormat } from '@/core/formats'
import { reindexCuts } from '@/core/schema'
import type { FrameieaFormatId, StoryboardAct, StoryboardDocument } from '@/types/storyboard'

export const CSV_CONFORM_ADAPTER_DESCRIPTOR: AdapterFormatDescriptor = {
  id: 'csv-conform',
  name: 'Production CSV Shotlist (Object-ID Conform)',
  extensions: ['.csv'],
  supportsImport: false,
  supportsExport: true,
  supportsConform: true,
  compatibleApps: ['Excel', 'Google Sheets', 'Notion', 'Toon Boom Storyboard Pro', 'ShotGrid'],
}

function escapeCsvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`
}

/** RFC 4180 compliant CSV parser supporting UTF-8 BOM, multiline quoted cells, and `""` escapes. */
export function parseCsvRows(rawCsv: string): string[][] {
  const text = rawCsv.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else if (ch === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0))
}

export function exportStoryboardToConformCsv(
  doc: StoryboardDocument,
  opts: { formatId?: FrameieaFormatId } = {},
): AdapterExportResult<string> {
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, formatId)

  const header = [
    'Cut',
    'Timecode',
    'Act',
    'Shot',
    'Angle',
    'Move',
    'Aspect',
    'Duration(s)',
    'Action',
    'Dialogue',
    'Narration',
    'SFX',
    'ExternalBrief',
    'CutID',
  ]

  const rows = doc.cuts.map((cut, idx) => {
    const view = projection.cuts[idx]
    return [
      `CUT_${String(idx + 1).padStart(3, '0')}`,
      view ? formatTimecode(view.timecodeStartMs) : '00:00.0',
      cut.narrative.act || '',
      cut.direction.shotSize || 'MS',
      cut.direction.cameraAngle || '',
      cut.direction.cameraMove || '',
      view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio,
      ((view?.effectiveDurationMs ?? 2500) / 1000).toFixed(1),
      cut.narrative.action || '',
      cut.narrative.dialogue || '',
      cut.narrative.narration || '',
      cut.narrative.sfx || '',
      cut.externalBrief || '',
      cut.id,
    ]
      .map(escapeCsvCell)
      .join(',')
  })

  const csv = `\uFEFF${[header.join(','), ...rows].join('\r\n')}`

  return {
    ok: true,
    output: csv,
    mimeType: 'text/csv;charset=utf-8',
    suggestedExtension: '.csv',
    report: {
      adapterId: 'csv-conform',
      targetLabel: CSV_CONFORM_ADAPTER_DESCRIPTOR.name,
      direction: 'export',
      losslessFields: [
        'CutID (immutable round-trip key)',
        'narrative (action, dialogue, narration, sfx, act)',
        'direction (shot, angle, move, duration)',
        'externalBrief',
      ],
      approximatedFields: [],
      droppedFields: ['visuals (sketches, takes, overlays)'],
      diagnostics: [],
    },
  }
}

/**
 * Non-destructive Object-ID CSV round-trip conform (Toon Boom Storyboard Pro pattern).
 * Matches rows by `CutID` (or `CUT_001` fallback) and updates text, shot metadata, and duration
 * while keeping sketches, visual takes, overlay positions, and Style Bible untouched.
 */
export function conformStoryboardFromCsv(
  existingDoc: StoryboardDocument,
  rawCsv: string,
): AdapterConformResult {
  const rows = parseCsvRows(rawCsv)
  if (rows.length < 2) {
    return { ok: false, reason: 'CSV must contain a header row and at least one cut row.' }
  }

  const headerMap = new Map<string, number>()
  rows[0].forEach((col, idx) => {
    headerMap.set(col.trim().toLowerCase(), idx)
  })

  const colIdx = (names: string[]): number => {
    for (const n of names) {
      const found = headerMap.get(n)
      if (found !== undefined) return found
    }
    return -1
  }

  const idCol = colIdx(['cutid', 'objectid', 'object id', 'id'])
  const cutCodeCol = colIdx(['cut', 'shotcode'])
  if (idCol === -1 && cutCodeCol === -1) {
    return { ok: false, reason: 'CSV is missing a "CutID" or "Cut" column for matching.' }
  }

  const actCol = colIdx(['act'])
  const shotCol = colIdx(['shot', 'shotsize'])
  const angleCol = colIdx(['angle', 'cameraangle'])
  const moveCol = colIdx(['move', 'cameramove'])
  const durCol = colIdx(['duration(s)', 'duration', 'durationsec'])
  const actionCol = colIdx(['action'])
  const dialogueCol = colIdx(['dialogue'])
  const narrationCol = colIdx(['narration'])
  const sfxCol = colIdx(['sfx'])
  const briefCol = colIdx(['externalbrief', 'brief'])

  const rowByCutId = new Map<string, string[]>()
  const rowByCode = new Map<string, string[]>()
  for (let r = 1; r < rows.length; r += 1) {
    const cols = rows[r]
    if (idCol >= 0 && cols[idCol]?.trim()) {
      rowByCutId.set(cols[idCol].trim(), cols)
    }
    if (cutCodeCol >= 0 && cols[cutCodeCol]?.trim()) {
      rowByCode.set(cols[cutCodeCol].trim().toUpperCase(), cols)
    }
  }

  const changes: AdapterConformChange[] = []
  let matchedCuts = 0

  const nextCuts = existingDoc.cuts.map((cut, idx) => {
    const code = `CUT_${String(idx + 1).padStart(3, '0')}`
    const cols = rowByCutId.get(cut.id) ?? rowByCode.get(code)
    if (!cols) return cut
    matchedCuts += 1

    const readCell = (cIdx: number): string | undefined =>
      cIdx >= 0 && cIdx < cols.length ? cols[cIdx] : undefined

    const rawAct = readCell(actCol)?.trim().toLowerCase()
    const validAct: StoryboardAct | undefined =
      rawAct === 'intro' || rawAct === 'event' || rawAct === 'tension' || rawAct === 'climax'
        ? rawAct
        : cut.narrative.act

    const nextAction = readCell(actionCol) ?? cut.narrative.action
    const nextDialogue = readCell(dialogueCol) ?? cut.narrative.dialogue
    const nextNarration = readCell(narrationCol) ?? cut.narrative.narration
    const nextSfx = readCell(sfxCol) ?? cut.narrative.sfx
    const nextShot = readCell(shotCol)?.trim() || cut.direction.shotSize
    const nextAngle = readCell(angleCol) !== undefined ? readCell(angleCol)!.trim() || undefined : cut.direction.cameraAngle
    const nextMove = readCell(moveCol) !== undefined ? readCell(moveCol)!.trim() || undefined : cut.direction.cameraMove
    const nextBrief = readCell(briefCol) !== undefined ? readCell(briefCol)! : cut.externalBrief

    const prevDurationMs = cut.direction.durationMs
    let nextDurationMs = prevDurationMs
    const rawDur = readCell(durCol)?.trim()
    if (rawDur) {
      const sec = Number.parseFloat(rawDur.replace(/s$/i, ''))
      if (Number.isFinite(sec) && sec >= 0) {
        nextDurationMs = Math.round(sec * 1000)
      }
    }

    let updatedSpeech = false
    let updatedNarr = false
    const nextOverlays = cut.visuals.overlays.map((ov) => {
      if (ov.type === 'speech_bubble' && !updatedSpeech && nextDialogue.trim()) {
        updatedSpeech = true
        return { ...ov, text: nextDialogue }
      }
      if (ov.type === 'narration_box' && !updatedNarr && nextNarration.trim()) {
        updatedNarr = true
        return { ...ov, text: nextNarration }
      }
      return ov
    })

    changes.push({
      cutId: cut.id,
      cutIndexBefore: idx,
      cutIndexAfter: idx,
      previousDurationMs: prevDurationMs,
      nextDurationMs: nextDurationMs ?? 2500,
      durationDeltaMs:
        prevDurationMs !== undefined && nextDurationMs !== undefined
          ? nextDurationMs - prevDurationMs
          : 0,
      reordered: false,
    })

    return {
      ...cut,
      narrative: {
        ...cut.narrative,
        ...(validAct ? { act: validAct } : {}),
        action: nextAction,
        dialogue: nextDialogue,
        narration: nextNarration,
        sfx: nextSfx,
      },
      direction: {
        ...cut.direction,
        ...(nextShot ? { shotSize: nextShot } : {}),
        ...(nextAngle !== undefined ? { cameraAngle: nextAngle } : {}),
        ...(nextMove !== undefined ? { cameraMove: nextMove } : {}),
        ...(nextDurationMs !== undefined ? { durationMs: nextDurationMs } : {}),
      },
      visuals: {
        ...cut.visuals,
        overlays: nextOverlays,
      },
      ...(nextBrief !== undefined ? { externalBrief: nextBrief } : {}),
    }
  })

  if (matchedCuts === 0) {
    return { ok: false, reason: 'No rows in CSV matched any cuts in the current storyboard.' }
  }

  return {
    ok: true,
    doc: {
      ...existingDoc,
      cuts: reindexCuts(nextCuts),
      updatedAt: Date.now(),
    },
    matchedCuts,
    unmatchedClips: Math.max(0, rows.length - 1 - matchedCuts),
    preservedUnmatchedCuts: existingDoc.cuts.length - matchedCuts,
    changes,
    report: {
      adapterId: 'csv-conform',
      targetLabel: CSV_CONFORM_ADAPTER_DESCRIPTOR.name,
      direction: 'conform',
      losslessFields: [
        'narrative (action, dialogue, narration, sfx, act conformed)',
        'direction (shot, angle, move, duration conformed)',
        'visuals (sketches, takes, overlay coordinates preserved)',
      ],
      approximatedFields: [],
      droppedFields: [],
      diagnostics: [],
    },
  }
}
