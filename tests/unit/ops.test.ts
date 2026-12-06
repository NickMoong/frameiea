import { describe, expect, it } from 'vitest'
import {
  opAddAudioClip,
  opAddCharacterAnchor,
  opAddCut,
  opAddCutRef,
  opApplyFormatToAllCuts,
  opDuplicateCut,
  opInsertCutAt,
  opMergeWithNextCut,
  opPruneUnusedDocumentAssets,
  opRemoveAudioClip,
  opRemoveCharacterAnchor,
  opRemoveCut,
  opRemoveCutRef,
  opSplitCut,
  opToggleAudioTrackMute,
  opUpdateAudioClipGain,
  opUpdateStyleBible,
  opUpsertDocumentAsset,
} from '@/core/ops'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'
import type { StoryboardCut } from '@/types/storyboard'

describe('Storyboard pure operations (ops)', () => {
  it('adds and inserts cuts without pre-stamping aspectRatio or gutterAfterPx', () => {
    let doc = createEmptyStoryboard('p1', { preset: 'webtoon' })
    doc = opAddCut(doc, { narrative: { action: 'First' } })
    doc = opInsertCutAt(doc, 0, { narrative: { action: 'Prepended' } })

    expect(doc.cuts).toHaveLength(2)
    expect(doc.cuts[0].narrative.action).toBe('Prepended')
    expect(doc.cuts[0].order).toBe(0)
    expect(doc.cuts[1].order).toBe(1)
    expect(doc.cuts[0].direction.aspectRatio).toBeUndefined()
    expect(doc.cuts[0].direction.gutterAfterPx).toBeUndefined()
  })

  it('splits a cut cleanly across lines or action/dialogue while preserving refs and act', () => {
    let doc = createEmptyStoryboard('p1')
    doc = opAddCut(doc, {
      narrative: {
        act: 'tension',
        action: 'Line one happens.\nLine two follows.',
        dialogue: 'Stay back!',
      },
      direction: { durationMs: 4000, shotSize: 'MS' },
      refs: [{ id: 'char_1', title: 'Mira', type: 'Character' }],
    })

    const cutId = doc.cuts[0].id
    const { doc: nextDoc, newCutId } = opSplitCut(doc, cutId)
    expect(newCutId).toBeTruthy()
    expect(nextDoc.cuts).toHaveLength(2)
    expect(nextDoc.cuts[0].narrative.action).toBe('Line one happens.')
    expect(nextDoc.cuts[1].narrative.action).toBe('Line two follows.')
    expect(nextDoc.cuts[1].narrative.act).toBe('tension')
    expect(nextDoc.cuts[1].refs).toHaveLength(1)
    expect(nextDoc.cuts[0].direction.durationMs).toBe(2000)
    expect(nextDoc.cuts[1].direction.durationMs).toBe(2000)

    // Split single-line action + dialogue
    let doc2 = createEmptyStoryboard('p2')
    doc2 = opAddCut(doc2, {
      narrative: { action: 'Door opens.', dialogue: 'Who is it?' },
    })
    const { doc: split2 } = opSplitCut(doc2, doc2.cuts[0].id)
    expect(split2.cuts[0].narrative.dialogue).toBe('')
    expect(split2.cuts[1].narrative.dialogue).toBe('Who is it?')
  })

  it('merges a cut with the next cut, joining text, deduping refs, summing duration, and preserving passthrough', () => {
    const doc = createEmptyStoryboard('p1')
    const c1 = {
      ...createEmptyCut(0, {
        narrative: { action: 'Part A', dialogue: 'Hi', sfx: 'Bang' },
        direction: { durationMs: 1500 },
        refs: [{ id: 'r1', title: 'Mira' }],
        visuals: {
          candidates: [{ id: 'v1', kind: 'image', url: 'https://ex.com/1.png', source: 'upload', createdAt: 1 }],
          overlays: [],
        },
      }),
      customMeta: 'keep',
    } as StoryboardCut & { customMeta: string }
    const c2 = createEmptyCut(1, {
      narrative: { action: 'Part B', narration: 'Later...' },
      direction: { durationMs: 2500 },
      refs: [{ id: 'r1', title: 'Mira' }, { id: 'r2', title: 'Alley' }],
      visuals: {
        candidates: [{ id: 'v2', kind: 'image', url: 'https://ex.com/2.png', source: 'upload', createdAt: 2 }],
        overlays: [{ id: 'ov2', type: 'note', x: 50, y: 50, text: 'Note' }],
      },
    })
    doc.cuts = [c1, c2]

    const { doc: mergedDoc, merged } = opMergeWithNextCut(doc, c1.id)
    expect(merged).toBe(true)
    expect(mergedDoc.cuts).toHaveLength(1)
    const m = mergedDoc.cuts[0] as StoryboardCut & { customMeta?: string }
    expect(m.narrative.action).toBe('Part A\nPart B')
    expect(m.narrative.dialogue).toBe('Hi')
    expect(m.narrative.narration).toBe('Later...')
    expect(m.direction.durationMs).toBe(4000)
    expect(m.refs.map((r) => r.id)).toEqual(['r1', 'r2'])
    expect(m.visuals.candidates).toHaveLength(2)
    expect(m.visuals.overlays).toHaveLength(1)
    expect(m.customMeta).toBe('keep')
  })

  it('manages cut refs, styleBible, characterAnchors, and opApplyFormatToAllCuts', () => {
    let doc = createEmptyStoryboard('p1', { preset: 'webtoon', defaultAspectRatio: 'webtoon', defaultGutterPx: 56 })
    doc = opAddCut(doc, { direction: { aspectRatio: '16:9', gutterAfterPx: 100, shotSize: 'CU' } })
    const cutId = doc.cuts[0].id

    doc = opAddCutRef(doc, cutId, { id: 'ref_1', title: 'Mira', type: 'Character' })
    expect(doc.cuts[0].refs).toHaveLength(1)
    doc = opRemoveCutRef(doc, cutId, 'ref_1')
    expect(doc.cuts[0].refs).toHaveLength(0)

    doc = opUpdateStyleBible(doc, { visualStyle: 'watercolor', genre: 'drama' })
    expect(doc.styleBible?.visualStyle).toBe('watercolor')

    doc = opAddCharacterAnchor(doc, { id: 'char_mira', title: 'Mira', summary: 'silver hair' })
    expect(doc.characterAnchors).toHaveLength(1)
    doc = opRemoveCharacterAnchor(doc, 'char_mira')
    expect(doc.characterAnchors).toHaveLength(0)

    doc = opApplyFormatToAllCuts(doc, 'shorts')
    expect(doc.activeFormat).toBe('shorts')
    expect(doc.preset).toBe('shorts')
    expect(doc.defaultAspectRatio).toBe('9:16')
    expect(doc.fps).toBe(30)
    expect(doc.cuts[0].direction.aspectRatio).toBeUndefined()
    expect(doc.cuts[0].direction.gutterAfterPx).toBeUndefined()
    expect(doc.cuts[0].direction.shotSize).toBe('CU')
  })

  it('duplicates cuts preserving passthrough fields and tracks orphan urls on removal', () => {
    const doc = createEmptyStoryboard('p1')
    const cut = {
      ...createEmptyCut(0, {
        sourceNodeId: 'old_node',
        visuals: {
          candidates: [{ id: 'c1', kind: 'image', url: 'blob:123', source: 'upload', createdAt: 1 }],
          overlays: [],
        },
      }),
      extraField: 42,
    } as StoryboardCut & { extraField: number }
    doc.cuts = [cut]

    const dupDoc = opDuplicateCut(doc, cut.id)
    expect(dupDoc.cuts).toHaveLength(2)
    const duplicated = dupDoc.cuts[1] as StoryboardCut & { extraField?: number }
    expect(duplicated.id).not.toBe(cut.id)
    expect(duplicated.sourceNodeId).toBeUndefined()
    expect(duplicated.extraField).toBe(42)

    const { doc: afterRemoveFirst, removedUrls: urls1 } = opRemoveCut(dupDoc, cut.id)
    expect(urls1).toEqual([]) // still referenced by duplicate
    const { removedUrls: urls2 } = opRemoveCut(afterRemoveFirst, duplicated.id)
    expect(urls2).toEqual(['blob:123'])
  })

  it('manages AUF v3 audioTracks (add, replace BGM, mute, gain, remove) and prunes unused document assets', () => {
    const base = createEmptyStoryboard('proj-audio')
    const c1 = createEmptyCut(0)
    const doc0 = { ...base, cuts: [c1] }

    const bgmAsset = {
      id: 'ast_bgm',
      kind: 'audio' as const,
      mime: 'audio/mpeg',
      uri: 'auf-asset://assets/bgm.mp3',
    }
    const { doc: doc1, clipId: bgmClipId, trackId: bgmTrackId } = opAddAudioClip(
      doc0,
      'music',
      { name: 'theme.mp3', assetId: bgmAsset.id, uri: bgmAsset.uri, startMs: 0, durationMs: 5000 },
      { asset: bgmAsset, replaceTrackClips: true },
    )
    expect(doc1.audioTracks).toHaveLength(1)
    expect(doc1.assets?.ast_bgm?.uri).toBe('auf-asset://assets/bgm.mp3')

    const muted = opToggleAudioTrackMute(doc1, bgmTrackId)
    expect(muted.audioTracks?.[0].muted).toBe(true)

    const gained = opUpdateAudioClipGain(muted, bgmClipId, -6.5)
    expect(gained.audioTracks?.[0].clips[0].gainDb).toBe(-6.5)

    const withUnusedAsset = opUpsertDocumentAsset(gained, {
      id: 'ast_orphan',
      kind: 'image',
      mime: 'image/webp',
      uri: 'auf-asset://assets/orphan.webp',
    })
    const pruned = opPruneUnusedDocumentAssets(withUnusedAsset)
    expect(pruned.assets?.ast_orphan).toBeUndefined()
    expect(pruned.assets?.ast_bgm).toBeDefined()

    const removed = opRemoveAudioClip(pruned, bgmClipId)
    expect(removed.audioTracks).toBeUndefined()
    expect(removed.assets).toBeUndefined()
  })
})
