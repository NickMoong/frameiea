/**
 * Pure Version Snapshots & Cut-Level Structural Diff Engine (AUF v3).
 *
 * Allows directors & webtoon creators to save named milestones (e.g. "1차 러프 콘티",
 * "Client Feedback Pass") and inspect exact cut-level additions, removals, reorders,
 * timing deltas, and field-level changes before restoring.
 */
import { getActiveCutVisual, makeStoryboardId } from '@/core/schema'
import type { StoryboardCut, StoryboardDocument } from '@/types/storyboard'

export interface StoryboardSnapshot {
  id: string
  docId: string
  label: string
  note?: string
  author?: string
  createdAt: number
  cutCount: number
  totalDurationMs: number
  doc: StoryboardDocument
}

export type CutDiffField =
  | 'order'
  | 'action'
  | 'dialogue'
  | 'narration'
  | 'sfx'
  | 'shotSize'
  | 'cameraMove'
  | 'durationMs'
  | 'visual'
  | 'overlays'
  | 'formatOverrides'

export interface CutDiffItem {
  cutId: string
  status: 'added' | 'removed' | 'modified' | 'unchanged'
  baseIndex: number | null
  targetIndex: number | null
  changedFields: CutDiffField[]
  basePreview: string
  targetPreview: string
}

export interface SnapshotDiffSummary {
  added: number
  removed: number
  modified: number
  unchanged: number
  durationDeltaMs: number
  items: CutDiffItem[]
}

export function computeDocDurationMs(doc: StoryboardDocument): number {
  return doc.cuts.reduce((sum, cut) => sum + (cut.direction.durationMs ?? 2500), 0)
}

export function createStoryboardSnapshot(
  doc: StoryboardDocument,
  label: string,
  opts: { note?: string; author?: string } = {},
): StoryboardSnapshot {
  const cloned = JSON.parse(JSON.stringify(doc)) as StoryboardDocument
  return {
    id: makeStoryboardId('snap'),
    docId: doc.id,
    label: label.trim() || `Snapshot (${doc.cuts.length} cuts)`,
    ...(opts.note?.trim() ? { note: opts.note.trim() } : {}),
    ...(opts.author?.trim() ? { author: opts.author.trim() } : {}),
    createdAt: Date.now(),
    cutCount: doc.cuts.length,
    totalDurationMs: computeDocDurationMs(doc),
    doc: cloned,
  }
}

function cutPreviewText(cut?: StoryboardCut): string {
  if (!cut) return ''
  return (
    cut.narrative.action.trim() ||
    cut.narrative.dialogue.trim() ||
    cut.narrative.narration.trim() ||
    '(Empty cut)'
  ).slice(0, 72)
}

function compareCutFields(
  baseCut: StoryboardCut,
  baseIdx: number,
  targetCut: StoryboardCut,
  targetIdx: number,
): CutDiffField[] {
  const fields: CutDiffField[] = []
  if (baseIdx !== targetIdx) fields.push('order')
  if (baseCut.narrative.action.trim() !== targetCut.narrative.action.trim()) fields.push('action')
  if (baseCut.narrative.dialogue.trim() !== targetCut.narrative.dialogue.trim())
    fields.push('dialogue')
  if (baseCut.narrative.narration.trim() !== targetCut.narrative.narration.trim())
    fields.push('narration')
  if (baseCut.narrative.sfx.trim() !== targetCut.narrative.sfx.trim()) fields.push('sfx')
  if ((baseCut.direction.shotSize || '') !== (targetCut.direction.shotSize || ''))
    fields.push('shotSize')
  if ((baseCut.direction.cameraMove || '') !== (targetCut.direction.cameraMove || ''))
    fields.push('cameraMove')
  if ((baseCut.direction.durationMs ?? 2500) !== (targetCut.direction.durationMs ?? 2500))
    fields.push('durationMs')

  const baseVis = getActiveCutVisual(baseCut)?.url ?? ''
  const targetVis = getActiveCutVisual(targetCut)?.url ?? ''
  if (baseVis !== targetVis) fields.push('visual')

  if (JSON.stringify(baseCut.visuals.overlays) !== JSON.stringify(targetCut.visuals.overlays)) {
    fields.push('overlays')
  }
  if (JSON.stringify(baseCut.formatOverrides ?? {}) !== JSON.stringify(targetCut.formatOverrides ?? {})) {
    fields.push('formatOverrides')
  }
  return fields
}

/**
 * Computes a cut-level structural diff from `baseDoc` (e.g. saved snapshot)
 * to `targetDoc` (e.g. current working storyboard).
 */
export function diffStoryboardSnapshots(
  baseDoc: StoryboardDocument,
  targetDoc: StoryboardDocument,
): SnapshotDiffSummary {
  const baseById = new Map<string, { cut: StoryboardCut; index: number }>()
  baseDoc.cuts.forEach((cut, index) => baseById.set(cut.id, { cut, index }))

  const targetById = new Map<string, { cut: StoryboardCut; index: number }>()
  targetDoc.cuts.forEach((cut, index) => targetById.set(cut.id, { cut, index }))

  const items: CutDiffItem[] = []
  let added = 0
  let removed = 0
  let modified = 0
  let unchanged = 0

  // 1) Inspect target cuts in current order (added / modified / unchanged)
  targetDoc.cuts.forEach((targetCut, targetIdx) => {
    const baseEntry = baseById.get(targetCut.id)
    if (!baseEntry) {
      added += 1
      items.push({
        cutId: targetCut.id,
        status: 'added',
        baseIndex: null,
        targetIndex: targetIdx,
        changedFields: [],
        basePreview: '',
        targetPreview: cutPreviewText(targetCut),
      })
      return
    }
    const changedFields = compareCutFields(baseEntry.cut, baseEntry.index, targetCut, targetIdx)
    if (changedFields.length > 0) {
      modified += 1
      items.push({
        cutId: targetCut.id,
        status: 'modified',
        baseIndex: baseEntry.index,
        targetIndex: targetIdx,
        changedFields,
        basePreview: cutPreviewText(baseEntry.cut),
        targetPreview: cutPreviewText(targetCut),
      })
    } else {
      unchanged += 1
      items.push({
        cutId: targetCut.id,
        status: 'unchanged',
        baseIndex: baseEntry.index,
        targetIndex: targetIdx,
        changedFields: [],
        basePreview: cutPreviewText(baseEntry.cut),
        targetPreview: cutPreviewText(targetCut),
      })
    }
  })

  // 2) Append cuts that existed in baseDoc but were removed in targetDoc
  baseDoc.cuts.forEach((baseCut, baseIdx) => {
    if (!targetById.has(baseCut.id)) {
      removed += 1
      items.push({
        cutId: baseCut.id,
        status: 'removed',
        baseIndex: baseIdx,
        targetIndex: null,
        changedFields: [],
        basePreview: cutPreviewText(baseCut),
        targetPreview: '',
      })
    }
  })

  return {
    added,
    removed,
    modified,
    unchanged,
    durationDeltaMs: computeDocDurationMs(targetDoc) - computeDocDurationMs(baseDoc),
    items,
  }
}
