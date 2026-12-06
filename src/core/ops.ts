/**
 * storyboardOps — AUF Storyboard v2 immutable document operations (pure state transitions).
 *
 * Kept decoupled from UI and store layers so all cut, visual take, overlay, reference,
 * and orphaned image URL calculations remain testable in a single pure module.
 */
import { addCellRef, removeCellRef, type CellRef } from '@/core/cellRefs'
import { getFormatMeta } from '@/core/formats'
import {
  createEmptyCut,
  makeStoryboardId,
  reindexCuts,
  type CreateEmptyCutOverrides,
} from '@/core/schema'
import type {
  CutOverlay,
  CutSketch,
  CutVisualCandidate,
  FrameieaFormatId,
  StoryboardCut,
  StoryboardCutDirection,
  StoryboardCutNarrative,
  StoryboardDocument,
  StoryStyleBible,
} from '@/types/storyboard'

function withTimestamp(doc: StoryboardDocument, cuts?: StoryboardCut[]): StoryboardDocument {
  return {
    ...doc,
    ...(cuts !== undefined ? { cuts: reindexCuts(cuts) } : {}),
    updatedAt: Date.now(),
  }
}

function mapCut(
  doc: StoryboardDocument,
  cutId: string,
  fn: (cut: StoryboardCut) => StoryboardCut,
): StoryboardDocument {
  let changed = false
  const nextCuts = doc.cuts.map((c) => {
    if (c.id !== cutId) return c
    changed = true
    return fn(c)
  })
  return changed ? withTimestamp(doc, nextCuts) : doc
}

function collectRemainingCandidateUrls(cuts: StoryboardCut[]): Set<string> {
  const urls = new Set<string>()
  for (const cut of cuts) {
    for (const cand of cut.visuals.candidates) {
      if (cand.url) urls.add(cand.url)
    }
  }
  return urls
}

export function opUpdateStoryboardMeta(
  doc: StoryboardDocument,
  patch: Partial<
    Pick<
      StoryboardDocument,
      | 'title'
      | 'preset'
      | 'fps'
      | 'defaultAspectRatio'
      | 'episodeId'
      | 'defaultGutterPx'
      | 'webtoonBackground'
      | 'activeFormat'
      | 'styleBible'
      | 'characterAnchors'
    >
  >,
): StoryboardDocument {
  return withTimestamp({ ...doc, ...patch })
}

export function opUpdateStyleBible(
  doc: StoryboardDocument,
  patch: Partial<StoryStyleBible>,
): StoryboardDocument {
  return withTimestamp({
    ...doc,
    styleBible: {
      ...(doc.styleBible ?? {}),
      ...patch,
    },
  })
}

export function opAddCharacterAnchor(
  doc: StoryboardDocument,
  anchor: CellRef,
): StoryboardDocument {
  const nextAnchors = addCellRef(doc.characterAnchors ?? [], anchor)
  if (nextAnchors === doc.characterAnchors) return doc
  return withTimestamp({
    ...doc,
    characterAnchors: nextAnchors,
  })
}

export function opRemoveCharacterAnchor(
  doc: StoryboardDocument,
  anchorId: string,
): StoryboardDocument {
  const existing = doc.characterAnchors ?? []
  const nextAnchors = removeCellRef(existing, anchorId)
  if (nextAnchors.length === existing.length) return doc
  return withTimestamp({
    ...doc,
    characterAnchors: nextAnchors,
  })
}

export function opApplyFormatToAllCuts(
  doc: StoryboardDocument,
  formatId: FrameieaFormatId,
): StoryboardDocument {
  const meta = getFormatMeta(formatId)
  const nextCuts = doc.cuts.map((cut) => {
    const nextDirection: StoryboardCutDirection = { ...cut.direction }
    delete nextDirection.aspectRatio
    delete nextDirection.gutterAfterPx
    return {
      ...cut,
      direction: nextDirection,
    }
  })

  return withTimestamp(
    {
      ...doc,
      activeFormat: meta.id,
      preset: meta.preset,
      fps: meta.defaultFps,
      defaultAspectRatio: meta.targetAspectRatio,
      defaultGutterPx: meta.defaultGutterPx,
    },
    nextCuts,
  )
}

export function opAddCut(doc: StoryboardDocument, overrides?: CreateEmptyCutOverrides): StoryboardDocument {
  const cut = createEmptyCut(doc.cuts.length, overrides)
  return withTimestamp(doc, [...doc.cuts, cut])
}

export function opInsertCutAt(
  doc: StoryboardDocument,
  index: number,
  overrides?: CreateEmptyCutOverrides,
): StoryboardDocument {
  const clamped = Math.max(0, Math.min(index, doc.cuts.length))
  const cut = createEmptyCut(clamped, overrides)
  const nextCuts = [...doc.cuts]
  nextCuts.splice(clamped, 0, cut)
  return withTimestamp(doc, nextCuts)
}

export function opDuplicateCut(doc: StoryboardDocument, cutId: string): StoryboardDocument {
  const idx = doc.cuts.findIndex((c) => c.id === cutId)
  if (idx === -1) return doc
  const orig = doc.cuts[idx]

  const candidateIdMap = new Map<string, string>()
  const clonedCandidates: CutVisualCandidate[] = orig.visuals.candidates.map((cand) => {
    const nextId = makeStoryboardId('cand')
    candidateIdMap.set(cand.id, nextId)
    return { ...cand, id: nextId }
  })

  const clonedActiveId = orig.visuals.activeCandidateId
    ? candidateIdMap.get(orig.visuals.activeCandidateId)
    : undefined

  const clonedOverlays: CutOverlay[] = orig.visuals.overlays.map((ov) => ({
    ...ov,
    id: makeStoryboardId('ov'),
    ...(ov.style ? { style: { ...ov.style } } : {}),
  }))

  const clonedSketch: CutSketch | undefined = orig.visuals.sketch
    ? {
        viewBox: orig.visuals.sketch.viewBox,
        strokes: orig.visuals.sketch.strokes.map((st) => ({
          ...st,
          id: makeStoryboardId('stk'),
          points: st.points.map((pt) => [...pt] as typeof pt),
        })),
      }
    : undefined

  // A duplicated cut is independent, so clear v1 migration tracking IDs (sourceNodeId/sourceCellId).
  const { sourceNodeId: _sn, sourceCellId: _sc, ...restOrig } = orig
  const copy: StoryboardCut = {
    ...restOrig,
    id: makeStoryboardId('cut'),
    order: idx + 1,
    narrative: { ...orig.narrative },
    direction: { ...orig.direction },
    refs: orig.refs.map((r) => ({ ...r })),
    visuals: {
      ...orig.visuals,
      candidates: clonedCandidates,
      ...(clonedActiveId ? { activeCandidateId: clonedActiveId } : {}),
      ...(clonedSketch ? { sketch: clonedSketch } : {}),
      overlays: clonedOverlays,
    },
    ...(orig.externalBrief !== undefined ? { externalBrief: orig.externalBrief } : {}),
  }

  const nextCuts = [...doc.cuts]
  nextCuts.splice(idx + 1, 0, copy)
  return withTimestamp(doc, nextCuts)
}

export function opRemoveCut(
  doc: StoryboardDocument,
  cutId: string,
): { doc: StoryboardDocument; removedUrls: string[] } {
  const target = doc.cuts.find((c) => c.id === cutId)
  if (!target) return { doc, removedUrls: [] }

  const remainingCuts = doc.cuts.filter((c) => c.id !== cutId)
  const stillReferenced = collectRemainingCandidateUrls(remainingCuts)
  const removedUrls = [
    ...new Set(
      target.visuals.candidates
        .map((c) => c.url)
        .filter((u) => Boolean(u) && !stillReferenced.has(u)),
    ),
  ]

  return {
    doc: withTimestamp(doc, remainingCuts),
    removedUrls,
  }
}

export function opReorderCuts(
  doc: StoryboardDocument,
  fromIndex: number,
  toIndex: number,
): StoryboardDocument {
  const len = doc.cuts.length
  if (fromIndex < 0 || fromIndex >= len || toIndex < 0 || toIndex >= len || fromIndex === toIndex) {
    return doc
  }
  const nextCuts = [...doc.cuts]
  const [moved] = nextCuts.splice(fromIndex, 1)
  nextCuts.splice(toIndex, 0, moved)
  return withTimestamp(doc, nextCuts)
}

export function opUpdateCutNarrative(
  doc: StoryboardDocument,
  cutId: string,
  patch: Partial<StoryboardCutNarrative>,
): StoryboardDocument {
  return mapCut(doc, cutId, (c) => ({
    ...c,
    narrative: { ...c.narrative, ...patch },
  }))
}

export function opUpdateCutDirection(
  doc: StoryboardDocument,
  cutId: string,
  patch: Partial<StoryboardCutDirection>,
): StoryboardDocument {
  return mapCut(doc, cutId, (c) => ({
    ...c,
    direction: { ...c.direction, ...patch },
  }))
}

export function opUpdateCutExternalBrief(
  doc: StoryboardDocument,
  cutId: string,
  brief: string,
): StoryboardDocument {
  return mapCut(doc, cutId, (c) => ({
    ...c,
    externalBrief: brief,
  }))
}

export function opAddCutRef(
  doc: StoryboardDocument,
  cutId: string,
  ref: CellRef,
): StoryboardDocument {
  return mapCut(doc, cutId, (c) => ({
    ...c,
    refs: addCellRef(c.refs, ref),
  }))
}

export function opRemoveCutRef(
  doc: StoryboardDocument,
  cutId: string,
  refId: string,
): StoryboardDocument {
  return mapCut(doc, cutId, (c) => ({
    ...c,
    refs: removeCellRef(c.refs, refId),
  }))
}

export function opAddVisualCandidate(
  doc: StoryboardDocument,
  cutId: string,
  input: Omit<CutVisualCandidate, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
  activate: boolean = true,
): { doc: StoryboardDocument; candidateId: string | null } {
  const exists = doc.cuts.some((c) => c.id === cutId)
  if (!exists) return { doc, candidateId: null }

  const candidate: CutVisualCandidate = {
    ...input,
    id: input.id || makeStoryboardId('cand'),
    createdAt: input.createdAt ?? Date.now(),
  }

  const nextDoc = mapCut(doc, cutId, (c) => ({
    ...c,
    visuals: {
      ...c.visuals,
      candidates: [...c.visuals.candidates, candidate],
      activeCandidateId: activate || !c.visuals.activeCandidateId
        ? candidate.id
        : c.visuals.activeCandidateId,
    },
  }))

  return { doc: nextDoc, candidateId: candidate.id }
}

export function opSetActiveVisualCandidate(
  doc: StoryboardDocument,
  cutId: string,
  candidateId: string,
): StoryboardDocument {
  return mapCut(doc, cutId, (c) => {
    if (!c.visuals.candidates.some((cand) => cand.id === candidateId)) return c
    return {
      ...c,
      visuals: { ...c.visuals, activeCandidateId: candidateId },
    }
  })
}

export function opRemoveVisualCandidate(
  doc: StoryboardDocument,
  cutId: string,
  candidateId: string,
): { doc: StoryboardDocument; removedUrls: string[] } {
  const targetCut = doc.cuts.find((c) => c.id === cutId)
  const targetCand = targetCut?.visuals.candidates.find((cand) => cand.id === candidateId)
  if (!targetCut || !targetCand) return { doc, removedUrls: [] }

  const nextDoc = mapCut(doc, cutId, (c) => {
    const remaining = c.visuals.candidates.filter((cand) => cand.id !== candidateId)
    const nextActive = c.visuals.activeCandidateId === candidateId
      ? remaining[0]?.id
      : c.visuals.activeCandidateId
    return {
      ...c,
      visuals: {
        ...c.visuals,
        candidates: remaining,
        activeCandidateId: nextActive,
      },
    }
  })

  const stillReferenced = collectRemainingCandidateUrls(nextDoc.cuts)
  const removedUrls = targetCand.url && !stillReferenced.has(targetCand.url) ? [targetCand.url] : []
  return { doc: nextDoc, removedUrls }
}

export function opUpdateCutSketch(
  doc: StoryboardDocument,
  cutId: string,
  sketch: CutSketch | undefined,
): StoryboardDocument {
  return mapCut(doc, cutId, (c) => ({
    ...c,
    visuals: {
      ...c.visuals,
      sketch,
    },
  }))
}

export function opAddCutOverlay(
  doc: StoryboardDocument,
  cutId: string,
  input: Omit<CutOverlay, 'id'> & { id?: string },
): { doc: StoryboardDocument; overlayId: string | null } {
  const exists = doc.cuts.some((c) => c.id === cutId)
  if (!exists) return { doc, overlayId: null }

  const overlay: CutOverlay = {
    ...input,
    id: input.id || makeStoryboardId('ov'),
  }

  const nextDoc = mapCut(doc, cutId, (c) => ({
    ...c,
    visuals: {
      ...c.visuals,
      overlays: [...c.visuals.overlays, overlay],
    },
  }))

  return { doc: nextDoc, overlayId: overlay.id }
}

export function opUpdateCutOverlay(
  doc: StoryboardDocument,
  cutId: string,
  overlayId: string,
  patch: Partial<Omit<CutOverlay, 'id'>>,
): StoryboardDocument {
  return mapCut(doc, cutId, (c) => {
    if (!c.visuals.overlays.some((ov) => ov.id === overlayId)) return c
    return {
      ...c,
      visuals: {
        ...c.visuals,
        overlays: c.visuals.overlays.map((ov) => (ov.id === overlayId ? { ...ov, ...patch } : ov)),
      },
    }
  })
}

export function opRemoveCutOverlay(
  doc: StoryboardDocument,
  cutId: string,
  overlayId: string,
): StoryboardDocument {
  return mapCut(doc, cutId, (c) => {
    const nextOverlays = c.visuals.overlays.filter((ov) => ov.id !== overlayId)
    if (nextOverlays.length === c.visuals.overlays.length) return c
    return {
      ...c,
      visuals: {
        ...c.visuals,
        overlays: nextOverlays,
      },
    }
  })
}

export function opSplitCut(
  doc: StoryboardDocument,
  cutId: string,
): { doc: StoryboardDocument; newCutId: string | null } {
  const idx = doc.cuts.findIndex((c) => c.id === cutId)
  if (idx === -1) return { doc, newCutId: null }
  const orig = doc.cuts[idx]

  const action = orig.narrative.action
  const dialogue = orig.narrative.dialogue
  const lines = action.split('\n').map((l) => l.trimEnd())
  let firstAction = action
  let firstDialogue = dialogue
  let secondAction = ''
  let secondDialogue = ''

  if (lines.filter((l) => l.trim()).length >= 2) {
    const mid = Math.ceil(lines.length / 2)
    firstAction = lines.slice(0, mid).join('\n').trim()
    secondAction = lines.slice(mid).join('\n').trim()
  } else if (action.trim() && dialogue.trim()) {
    firstDialogue = ''
    secondDialogue = dialogue
  } else if (action.trim().length >= 24) {
    const mid = Math.floor(action.length / 2)
    const periodIdx = action.indexOf('.', mid)
    const spaceIdx = action.indexOf(' ', mid)
    const splitAt = periodIdx >= 0 && periodIdx < action.length - 4
      ? periodIdx + 1
      : spaceIdx >= 0
        ? spaceIdx
        : mid
    firstAction = action.slice(0, splitAt).trim()
    secondAction = action.slice(splitAt).trim()
  }

  const splitDurationMs =
    typeof orig.direction.durationMs === 'number'
      ? Math.max(500, Math.round(orig.direction.durationMs / 2))
      : undefined

  const updatedOrig: StoryboardCut = {
    ...orig,
    narrative: {
      ...orig.narrative,
      action: firstAction,
      dialogue: firstDialogue,
    },
    direction: {
      ...orig.direction,
      ...(splitDurationMs !== undefined ? { durationMs: splitDurationMs } : {}),
    },
  }

  const secondCut = createEmptyCut(idx + 1, {
    narrative: {
      episodeId: orig.narrative.episodeId,
      sceneOffset: orig.narrative.sceneOffset,
      act: orig.narrative.act,
      action: secondAction,
      dialogue: secondDialogue,
    },
    direction: {
      ...orig.direction,
      ...(splitDurationMs !== undefined ? { durationMs: splitDurationMs } : {}),
    },
    refs: orig.refs.map((r) => ({ ...r })),
  })

  const nextCuts = [...doc.cuts]
  nextCuts[idx] = updatedOrig
  nextCuts.splice(idx + 1, 0, secondCut)
  return {
    doc: withTimestamp(doc, nextCuts),
    newCutId: secondCut.id,
  }
}

export function opMergeWithNextCut(
  doc: StoryboardDocument,
  cutId: string,
): { doc: StoryboardDocument; merged: boolean } {
  const idx = doc.cuts.findIndex((c) => c.id === cutId)
  if (idx === -1 || idx >= doc.cuts.length - 1) return { doc, merged: false }
  const first = doc.cuts[idx]
  const second = doc.cuts[idx + 1]

  const joinField = (a: string, b: string) => [a.trim(), b.trim()].filter(Boolean).join('\n')
  let mergedRefs = first.refs.map((r) => ({ ...r }))
  for (const r of second.refs) {
    mergedRefs = addCellRef(mergedRefs, r)
  }

  const mergedCandidates = [...first.visuals.candidates, ...second.visuals.candidates]
  const activeCandidateId = first.visuals.activeCandidateId
    ?? second.visuals.activeCandidateId
    ?? mergedCandidates[0]?.id

  const mergedDurationMs =
    typeof first.direction.durationMs === 'number' || typeof second.direction.durationMs === 'number'
      ? (first.direction.durationMs ?? 2500) + (second.direction.durationMs ?? 2500)
      : undefined

  const mergedBrief = [first.externalBrief?.trim(), second.externalBrief?.trim()]
    .filter(Boolean)
    .join(' ')

  const mergedNotes = joinField(first.narrative.notes ?? '', second.narrative.notes ?? '')

  const mergedCut: StoryboardCut = {
    ...first,
    narrative: {
      ...first.narrative,
      action: joinField(first.narrative.action, second.narrative.action),
      dialogue: joinField(first.narrative.dialogue, second.narrative.dialogue),
      narration: joinField(first.narrative.narration, second.narrative.narration),
      sfx: joinField(first.narrative.sfx, second.narrative.sfx),
      caption: joinField(first.narrative.caption, second.narrative.caption),
      ...(mergedNotes ? { notes: mergedNotes } : {}),
    },
    direction: {
      ...first.direction,
      ...(mergedDurationMs !== undefined ? { durationMs: mergedDurationMs } : {}),
    },
    refs: mergedRefs,
    visuals: {
      ...first.visuals,
      candidates: mergedCandidates,
      ...(activeCandidateId ? { activeCandidateId } : {}),
      ...(first.visuals.sketch ? { sketch: first.visuals.sketch } : second.visuals.sketch ? { sketch: second.visuals.sketch } : {}),
      overlays: [...first.visuals.overlays, ...second.visuals.overlays],
    },
    ...(mergedBrief ? { externalBrief: mergedBrief } : {}),
  }

  const nextCuts = [...doc.cuts]
  nextCuts.splice(idx, 2, mergedCut)
  return {
    doc: withTimestamp(doc, nextCuts),
    merged: true,
  }
}

export function opRemoveCutsBulk(
  doc: StoryboardDocument,
  cutIds: string[],
): { doc: StoryboardDocument; removedUrls: string[] } {
  const idSet = new Set(cutIds)
  if (idSet.size === 0) return { doc, removedUrls: [] }
  const removedTargets = doc.cuts.filter((c) => idSet.has(c.id))
  if (removedTargets.length === 0) return { doc, removedUrls: [] }

  const remainingCuts = doc.cuts.filter((c) => !idSet.has(c.id))
  const stillReferenced = collectRemainingCandidateUrls(remainingCuts)
  const removedUrls = [
    ...new Set(
      removedTargets
        .flatMap((c) => c.visuals.candidates.map((cand) => cand.url))
        .filter((u) => Boolean(u) && !stillReferenced.has(u)),
    ),
  ]

  return {
    doc: withTimestamp(doc, remainingCuts),
    removedUrls,
  }
}

export function opUpdateCutsBulk(
  doc: StoryboardDocument,
  cutIds: string[],
  patch: {
    narrative?: Partial<Pick<StoryboardCutNarrative, 'act' | 'episodeId'>>
    direction?: Partial<StoryboardCutDirection>
  },
): StoryboardDocument {
  const idSet = new Set(cutIds)
  if (idSet.size === 0) return doc
  let changed = false
  const nextCuts = doc.cuts.map((c) => {
    if (!idSet.has(c.id)) return c
    changed = true
    return {
      ...c,
      narrative: patch.narrative ? { ...c.narrative, ...patch.narrative } : c.narrative,
      direction: patch.direction ? { ...c.direction, ...patch.direction } : c.direction,
    }
  })
  return changed ? withTimestamp(doc, nextCuts) : doc
}
