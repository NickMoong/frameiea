/**
 * Fountain (`.fountain`) Bidirectional Screenplay Adapter + Non-Destructive Script Conform.
 *
 * Implements the open Fountain 1.1 plain-text screenplay specification with round-trip
 * boneyard ID markers (`/* auf:cut=... *\/`) so screenwriters can edit scripts in Highland,
 * Beat, VS Code, or Obsidian and conform dialogue/action back into Frameiea without losing
 * sketches, visual takes, overlays, or timing.
 *
 * Zero DOM dependencies — 100% pure TypeScript.
 */
import type {
  AdapterConformChange,
  AdapterConformResult,
  AdapterExportResult,
  AdapterFormatDescriptor,
  AdapterImportResult,
} from '@/core/adapters/types'
import { stripOuterDialogueQuotes } from '@/core/dialogue'
import { inferFormatFromDoc, projectStoryForFormat } from '@/core/formats'
import { createEmptyCut, createEmptyStoryboard, makeStoryboardId, reindexCuts } from '@/core/schema'
import type {
  AufScene,
  FrameieaFormatId,
  StoryboardAct,
  StoryboardCut,
  StoryboardDocument,
} from '@/types/storyboard'

export const FOUNTAIN_ADAPTER_DESCRIPTOR: AdapterFormatDescriptor = {
  id: 'fountain',
  name: 'Fountain Screenplay (.fountain)',
  extensions: ['.fountain'],
  supportsImport: true,
  supportsExport: true,
  supportsConform: true,
  compatibleApps: ['Highland 2', 'Beat', 'Fade In', 'Obsidian', 'VS Code (Better Fountain)'],
}

const SCENE_HEADING_RE = /^(?:\.(?=[^\s.])|(?:INT|EXT|EST|INT\.?\/EXT|EXT\.?\/INT|I\/E)[\.\s])/i
const TRANSITION_RE = /^(?:>\s*(?!.*<\s*$)(.+)|([A-Z0-9\s]+TO:))$/
const BONEYARD_AUF_RE = /\/\*\s*auf:([^\*]+)\*\//i
const NOTE_RE = /\[\[([^\]]+)\]\]/g
const CHARACTER_CUE_RE = /^(?:@(.+)|([A-Z0-9][A-Z0-9\s.'\-]{0,30})(?:\s*\(([^)]+)\))?)$/
const SECTION_RE = /^(#{1,6})\s+(.+)$/

function parseAufBoneyardTag(raw: string): {
  cutId?: string
  shotSize?: string
  durationMs?: number
  act?: StoryboardAct
} {
  const out: { cutId?: string; shotSize?: string; durationMs?: number; act?: StoryboardAct } = {}
  const pairs = raw.trim().split(/\s+/)
  for (const pair of pairs) {
    const eq = pair.indexOf('=')
    if (eq <= 0) continue
    const key = pair.slice(0, eq).trim().toLowerCase()
    const val = pair.slice(eq + 1).trim()
    if (!val) continue
    if (key === 'cut') out.cutId = val
    else if (key === 'shot') out.shotSize = val
    else if (key === 'dur') {
      const ms = Number.parseInt(val.replace(/ms$/i, ''), 10)
      if (Number.isFinite(ms) && ms >= 0) out.durationMs = ms
    } else if (
      key === 'act' &&
      (val === 'intro' || val === 'event' || val === 'tension' || val === 'climax')
    ) {
      out.act = val
    }
  }
  return out
}

export function exportStoryboardToFountain(
  doc: StoryboardDocument,
  opts: { formatId?: FrameieaFormatId; includeRoundTripTags?: boolean } = {},
): AdapterExportResult<string> {
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, formatId)
  const includeTags = opts.includeRoundTripTags !== false

  const lines: string[] = []

  // Fountain Title Page
  lines.push(`Title: ${doc.title || 'Untitled Storyboard'}`)
  lines.push(`Format: ${formatId} (${projection.meta.targetAspectRatio} · ${doc.fps}fps)`)
  if (doc.styleBible?.visualStyle || doc.styleBible?.genre) {
    const styleDesc = [doc.styleBible.genre, doc.styleBible.visualStyle].filter(Boolean).join(' — ')
    lines.push(`Notes: Style Bible: ${styleDesc}`)
  }
  lines.push('')

  const sceneById = new Map<string, AufScene>()
  for (const sc of doc.scenes ?? []) {
    sceneById.set(sc.id, sc)
  }

  let currentSceneId: string | undefined
  let currentAct: StoryboardAct | undefined

  doc.cuts.forEach((cut, idx) => {
    const view = projection.cuts[idx]
    const durMs = view?.effectiveDurationMs ?? cut.direction.durationMs ?? projection.meta.defaultDurationMs

    if (cut.narrative.act && cut.narrative.act !== currentAct) {
      currentAct = cut.narrative.act
      lines.push(`# ACT: ${currentAct.toUpperCase()}`)
      lines.push('')
    }

    if (cut.sceneId && cut.sceneId !== currentSceneId) {
      currentSceneId = cut.sceneId
      const sc = sceneById.get(cut.sceneId)
      if (sc?.heading) {
        const heading = SCENE_HEADING_RE.test(sc.heading) ? sc.heading : `.${sc.heading}`
        lines.push(heading.toUpperCase())
        lines.push('')
      }
    } else if (idx === 0 && !cut.sceneId) {
      lines.push('INT. SCENE 1 - CONTINUOUS')
      lines.push('')
    }

    if (includeTags) {
      const tagParts = [
        `cut=${cut.id}`,
        ...(cut.direction.shotSize ? [`shot=${cut.direction.shotSize}`] : []),
        `dur=${durMs}ms`,
        ...(cut.narrative.act ? [`act=${cut.narrative.act}`] : []),
      ]
      lines.push(`/* auf:${tagParts.join(' ')} */`)
    }

    const cameraHeader = [cut.direction.shotSize, cut.direction.cameraAngle, cut.direction.cameraMove]
      .filter(Boolean)
      .join(' · ')
    if (cameraHeader) {
      lines.push(`[[CAMERA: ${cameraHeader}]]`)
    }

    const action = cut.narrative.action.trim()
    if (action) {
      lines.push(action)
      lines.push('')
    }

    const narration = cut.narrative.narration.trim()
    if (narration) {
      lines.push('NARRATOR (V.O.)')
      lines.push(narration)
      lines.push('')
    }

    const dialogue = stripOuterDialogueQuotes(cut.narrative.dialogue)
    if (dialogue) {
      const rawSpeaker = cut.narrative.speaker?.trim() || 'CHARACTER'
      const cue = /^[A-Z0-9\s.'\-]+$/.test(rawSpeaker) ? rawSpeaker : `@${rawSpeaker}`
      lines.push(cue)
      lines.push(dialogue)
      lines.push('')
    }

    const sfx = cut.narrative.sfx.trim()
    if (sfx) {
      lines.push(`[[SFX: ${sfx}]]`)
      lines.push('')
    }

    const notes = cut.narrative.notes?.trim()
    if (notes) {
      lines.push(`[[NOTE: ${notes}]]`)
      lines.push('')
    }

    const transition = cut.direction.transition?.trim()
    if (transition && transition.toLowerCase() !== 'cut') {
      lines.push(`> ${transition.toUpperCase()}`)
      lines.push('')
    }
  })

  const output = `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`

  return {
    ok: true,
    output,
    mimeType: 'text/plain;charset=utf-8',
    suggestedExtension: '.fountain',
    report: {
      adapterId: 'fountain',
      targetLabel: FOUNTAIN_ADAPTER_DESCRIPTOR.name,
      direction: 'export',
      losslessFields: [
        'title',
        'scenes',
        'narrative.action',
        'narrative.dialogue & speaker',
        'narrative.narration (V.O.)',
        'narrative.sfx & notes ([[Notes]])',
        'cuts.id (boneyard round-trip tags)',
      ],
      approximatedFields: ['direction.shotSize/camera (stored as [[CAMERA]] notes)'],
      droppedFields: ['visuals.candidates (images)', 'visuals.sketch', 'visuals.overlays coordinates'],
      diagnostics: [],
    },
  }
}

interface ParsedFountainBeat {
  cutId?: string
  sceneId?: string
  act?: StoryboardAct
  shotSize?: string
  durationMs?: number
  transition?: string
  actionLines: string[]
  dialogueLines: string[]
  narrationLines: string[]
  sfxLines: string[]
  noteLines: string[]
  speaker?: string
}

function parseFountainText(rawText: string): {
  title: string
  styleBibleNotes?: string
  scenes: AufScene[]
  beats: ParsedFountainBeat[]
} {
  const normalized = rawText.replace(/\r\n/g, '\n').trim()
  const rawLines = normalized.split('\n')

  let lineIdx = 0
  let title = 'Imported Fountain Script'
  let styleBibleNotes: string | undefined

  // Parse optional Fountain Title Page (Key: Value block before first blank line)
  if (rawLines.length > 0 && /^[A-Za-z][A-Za-z0-9\s]*:/.test(rawLines[0])) {
    while (lineIdx < rawLines.length && rawLines[lineIdx].trim() !== '') {
      const m = rawLines[lineIdx].match(/^([A-Za-z][A-Za-z0-9\s]*):\s*(.*)$/)
      if (m) {
        const key = m[1].trim().toLowerCase()
        const val = m[2].trim()
        if (key === 'title' && val) title = val
        else if (key === 'notes' && val) styleBibleNotes = val
      }
      lineIdx += 1
    }
    while (lineIdx < rawLines.length && rawLines[lineIdx].trim() === '') {
      lineIdx += 1
    }
  }

  const scenes: AufScene[] = []
  const beats: ParsedFountainBeat[] = []
  let activeScene: AufScene | undefined
  let activeAct: StoryboardAct | undefined
  let currentBeat: ParsedFountainBeat | null = null

  const flushBeat = () => {
    if (!currentBeat) return
    const hasContent =
      currentBeat.actionLines.length > 0 ||
      currentBeat.dialogueLines.length > 0 ||
      currentBeat.narrationLines.length > 0 ||
      currentBeat.sfxLines.length > 0
    if (hasContent) {
      beats.push(currentBeat)
    }
    currentBeat = null
  }

  const ensureBeat = (): ParsedFountainBeat => {
    if (!currentBeat) {
      currentBeat = {
        sceneId: activeScene?.id,
        act: activeAct,
        actionLines: [],
        dialogueLines: [],
        narrationLines: [],
        sfxLines: [],
        noteLines: [],
      }
    }
    return currentBeat
  }

  for (let i = lineIdx; i < rawLines.length; i += 1) {
    const rawLine = rawLines[i]
    const trimmed = rawLine.trim()

    if (!trimmed) continue

    // Boneyard AUF round-trip tag starts a new explicit beat
    const boneyardMatch = trimmed.match(BONEYARD_AUF_RE)
    if (boneyardMatch) {
      flushBeat()
      const tag = parseAufBoneyardTag(boneyardMatch[1])
      if (tag.act) activeAct = tag.act
      currentBeat = {
        cutId: tag.cutId,
        sceneId: activeScene?.id,
        act: tag.act ?? activeAct,
        shotSize: tag.shotSize,
        durationMs: tag.durationMs,
        actionLines: [],
        dialogueLines: [],
        narrationLines: [],
        sfxLines: [],
        noteLines: [],
      }
      continue
    }

    // Section heading (`# ACT: TENSION`)
    const secMatch = trimmed.match(SECTION_RE)
    if (secMatch) {
      const label = secMatch[2].trim().toLowerCase()
      if (label.includes('intro')) activeAct = 'intro'
      else if (label.includes('event')) activeAct = 'event'
      else if (label.includes('tension')) activeAct = 'tension'
      else if (label.includes('climax')) activeAct = 'climax'
      continue
    }

    // Scene Heading (`INT. ...`, `EXT. ...`, `.FORCED`)
    if (SCENE_HEADING_RE.test(trimmed)) {
      flushBeat()
      const heading = trimmed.startsWith('.') ? trimmed.slice(1).trim() : trimmed
      activeScene = {
        id: makeStoryboardId('scn'),
        heading,
        ...(activeAct ? { act: activeAct } : {}),
        cutIds: [],
      }
      scenes.push(activeScene)
      continue
    }

    // Transition (`> FADE OUT.` or `CUT TO:`)
    const transMatch = trimmed.match(TRANSITION_RE)
    if (transMatch) {
      const b = ensureBeat()
      b.transition = (transMatch[1] ?? transMatch[2] ?? '').trim()
      continue
    }

    // Standalone [[Notes]]
    if (trimmed.startsWith('[[') && trimmed.endsWith(']]')) {
      const b = ensureBeat()
      const inner = trimmed.slice(2, -2).trim()
      const sfxM = inner.match(/^SFX\s*:\s*(.+)$/i)
      const camM = inner.match(/^CAMERA\s*:\s*(.+)$/i)
      const noteM = inner.match(/^NOTE\s*:\s*(.+)$/i)
      if (sfxM) b.sfxLines.push(sfxM[1].trim())
      else if (camM) {
        const firstToken = camM[1].split(/[·/]/)[0]?.trim()
        if (firstToken && !b.shotSize) b.shotSize = firstToken
      } else if (noteM) b.noteLines.push(noteM[1].trim())
      else b.noteLines.push(inner)
      continue
    }

    // Character cue followed by dialogue line(s)
    const nextLine = rawLines[i + 1]?.trim() ?? ''
    const charMatch = nextLine ? trimmed.match(CHARACTER_CUE_RE) : null
    if (charMatch && !SCENE_HEADING_RE.test(trimmed)) {
      const rawName = (charMatch[1] ?? charMatch[2] ?? '').trim()
      const extension = (charMatch[3] ?? '').trim().toUpperCase()
      const isNarrator =
        extension === 'V.O.' ||
        extension === 'VO' ||
        rawName.toUpperCase() === 'NARRATOR' ||
        rawName === '나레이션'

      const b = ensureBeat()
      const spokenLines: string[] = []
      let j = i + 1
      while (j < rawLines.length && rawLines[j].trim() !== '') {
        const dLine = rawLines[j].trim()
        if (!dLine.startsWith('(') || !dLine.endsWith(')')) {
          spokenLines.push(dLine)
        }
        j += 1
      }
      if (isNarrator) {
        b.narrationLines.push(spokenLines.join('\n'))
      } else {
        if (!b.speaker) b.speaker = rawName
        b.dialogueLines.push(spokenLines.join('\n'))
      }
      i = j - 1
      continue
    }

    // Action line: if current beat already has dialogue/narration and no explicit boneyard tag, start a new beat!
    if (
      currentBeat &&
      !currentBeat.cutId &&
      (currentBeat.dialogueLines.length > 0 || currentBeat.narrationLines.length > 0)
    ) {
      flushBeat()
    }

    const b = ensureBeat()
    let cleanAction = trimmed
    cleanAction = cleanAction
      .replace(NOTE_RE, (_full, inner: string) => {
        const sfxM = inner.trim().match(/^SFX\s*:\s*(.+)$/i)
        if (sfxM) b.sfxLines.push(sfxM[1].trim())
        else b.noteLines.push(inner.trim())
        return ''
      })
      .trim()
    if (cleanAction) {
      b.actionLines.push(cleanAction)
    }
  }

  flushBeat()
  return { title, styleBibleNotes, scenes, beats }
}

export function importFountainToStoryboard(rawText: string): AdapterImportResult {
  if (!rawText || !rawText.trim()) {
    return { ok: false, reason: 'Empty Fountain script.' }
  }

  const parsed = parseFountainText(rawText)
  if (parsed.beats.length === 0) {
    return { ok: false, reason: 'No screenplay beats detected in Fountain file.' }
  }

  const doc = createEmptyStoryboard('fountain-import', {
    title: parsed.title,
    preset: 'standard',
    defaultAspectRatio: '16:9',
    activeFormat: 'film',
    ...(parsed.styleBibleNotes ? { styleBible: { visualStyle: parsed.styleBibleNotes } } : {}),
  })

  const sceneCutMap = new Map<string, string[]>()
  const cuts: StoryboardCut[] = parsed.beats.map((beat, idx) => {
    const dialogue = beat.dialogueLines.join('\n')
    const narration = beat.narrationLines.join('\n')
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
    if (narration) {
      overlays.push({
        id: makeStoryboardId('ov'),
        type: 'narration_box' as const,
        x: 50,
        y: 80,
        text: narration,
      })
    }

    const cut = createEmptyCut(idx, {
      ...(beat.cutId ? { id: beat.cutId } : {}),
      ...(beat.sceneId ? { sceneId: beat.sceneId } : {}),
      narrative: {
        ...(beat.act ? { act: beat.act } : {}),
        action: beat.actionLines.join(' '),
        dialogue,
        narration,
        sfx: beat.sfxLines.join(' '),
        caption: '',
        ...(beat.speaker ? { speaker: beat.speaker } : {}),
        ...(beat.noteLines.length > 0 ? { notes: beat.noteLines.join('\n') } : {}),
      },
      direction: {
        shotSize: beat.shotSize || 'MS',
        ...(beat.durationMs !== undefined ? { durationMs: beat.durationMs } : {}),
        ...(beat.transition ? { transition: beat.transition } : {}),
      },
      visuals: {
        candidates: [],
        overlays,
      },
    })

    if (beat.sceneId) {
      const arr = sceneCutMap.get(beat.sceneId) ?? []
      arr.push(cut.id)
      sceneCutMap.set(beat.sceneId, arr)
    }

    return cut
  })

  const scenes: AufScene[] = parsed.scenes
    .map((sc) => ({ ...sc, cutIds: sceneCutMap.get(sc.id) ?? [] }))
    .filter((sc) => sc.cutIds.length > 0)

  return {
    ok: true,
    doc: {
      ...doc,
      ...(scenes.length > 0 ? { scenes } : {}),
      cuts: reindexCuts(cuts),
      updatedAt: Date.now(),
    },
    report: {
      adapterId: 'fountain',
      targetLabel: FOUNTAIN_ADAPTER_DESCRIPTOR.name,
      direction: 'import',
      losslessFields: ['title', 'scenes', 'narrative.action', 'dialogue', 'narration', 'sfx'],
      approximatedFields: ['dialogue/narration -> default speech_bubble / narration_box overlays'],
      droppedFields: ['page formatting & dual-dialogue columns'],
      diagnostics: [],
    },
  }
}

/**
 * Non-destructive round-trip Fountain conform:
 * Updates narrative text (action, dialogue, narration, sfx, speaker) by matching `/* auf:cut=... *\/`
 * IDs while keeping every sketch, visual take, overlay position, timing, and Style Bible untouched.
 */
export function conformStoryboardFromFountain(
  existingDoc: StoryboardDocument,
  rawText: string,
): AdapterConformResult {
  const parsed = parseFountainText(rawText)
  if (parsed.beats.length === 0) {
    return { ok: false, reason: 'No beats found in Fountain script.' }
  }

  const beatByCutId = new Map<string, ParsedFountainBeat>()
  for (const beat of parsed.beats) {
    if (beat.cutId) beatByCutId.set(beat.cutId, beat)
  }

  if (beatByCutId.size === 0) {
    return {
      ok: false,
      reason: 'No Frameiea round-trip markers (/* auf:cut=... */) found in Fountain script.',
    }
  }

  const changes: AdapterConformChange[] = []
  let matchedCuts = 0

  const nextCuts = existingDoc.cuts.map((cut, idx) => {
    const beat = beatByCutId.get(cut.id)
    if (!beat) return cut
    matchedCuts += 1

    const nextDialogue = beat.dialogueLines.join('\n')
    const nextNarration = beat.narrationLines.join('\n')
    const nextAction = beat.actionLines.join(' ')
    const nextSfx = beat.sfxLines.join(' ')

    // Update existing speech_bubble / narration_box text in-place while preserving coordinates & styles
    let updatedSpeech = false
    let updatedNarr = false
    const nextOverlays = cut.visuals.overlays.map((ov) => {
      if (ov.type === 'speech_bubble' && !updatedSpeech && nextDialogue) {
        updatedSpeech = true
        return { ...ov, text: nextDialogue }
      }
      if (ov.type === 'narration_box' && !updatedNarr && nextNarration) {
        updatedNarr = true
        return { ...ov, text: nextNarration }
      }
      return ov
    })

    const durationMs = cut.direction.durationMs ?? 2500
    changes.push({
      cutId: cut.id,
      cutIndexBefore: idx,
      cutIndexAfter: idx,
      previousDurationMs: durationMs,
      nextDurationMs: durationMs,
      durationDeltaMs: 0,
      reordered: false,
    })

    return {
      ...cut,
      narrative: {
        ...cut.narrative,
        action: nextAction,
        dialogue: nextDialogue,
        narration: nextNarration,
        sfx: nextSfx,
        ...(beat.speaker ? { speaker: beat.speaker } : {}),
        ...(beat.noteLines.length > 0 ? { notes: beat.noteLines.join('\n') } : {}),
      },
      visuals: {
        ...cut.visuals,
        overlays: nextOverlays,
      },
    }
  })

  if (matchedCuts === 0) {
    return { ok: false, reason: 'No Fountain markers matched cuts in the current storyboard.' }
  }

  return {
    ok: true,
    doc: {
      ...existingDoc,
      cuts: reindexCuts(nextCuts),
      updatedAt: Date.now(),
    },
    matchedCuts,
    unmatchedClips: Math.max(0, parsed.beats.length - matchedCuts),
    preservedUnmatchedCuts: existingDoc.cuts.length - matchedCuts,
    changes,
    report: {
      adapterId: 'fountain',
      targetLabel: FOUNTAIN_ADAPTER_DESCRIPTOR.name,
      direction: 'conform',
      losslessFields: [
        'narrative (action, dialogue, narration, sfx, speaker conformed)',
        'visuals (sketches, takes, overlay coordinates preserved)',
        'direction & timing (preserved)',
      ],
      approximatedFields: [],
      droppedFields: [],
      diagnostics: [],
    },
  }
}
