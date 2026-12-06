import { describe, expect, it } from 'vitest'
import {
  createEmptyCut,
  createEmptyStoryboard,
  parseStoryboardDocument,
  reindexCuts,
  serializeStoryboardDocument,
} from '@/core/schema'
import type { StoryboardCut } from '@/types/storyboard'

describe('AUF v2 schema & passthrough compatibility', () => {
  it('parses a minimal legacy AUF v2 document without new Frameiea fields', () => {
    const legacy = {
      formatVersion: 2,
      id: 'sb_legacy_1',
      projectId: 'proj_legacy',
      title: 'Legacy Project',
      preset: 'webtoon',
      fps: 24,
      defaultAspectRatio: 'webtoon',
      cuts: [
        {
          id: 'cut_1',
          order: 5,
          narrative: {
            action: 'Hero walks in.',
            dialogue: 'Hello.',
            narration: '',
            sfx: '',
            caption: '',
          },
          direction: {
            shotSize: 'WS',
            aspectRatio: 'webtoon',
          },
          refs: [],
          visuals: {
            candidates: [],
            overlays: [],
          },
        },
      ],
      updatedAt: 1700000000000,
    }

    const res = parseStoryboardDocument(JSON.stringify(legacy))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.doc.title).toBe('Legacy Project')
    expect(res.doc.cuts).toHaveLength(1)
    expect(res.doc.cuts[0].order).toBe(0)
    expect(res.doc.activeFormat).toBeUndefined()
  })

  it('preserves unknown external AUF v2 passthrough metadata across parse & serialize round-trip', () => {
    const externalDoc = {
      formatVersion: 2,
      id: 'sb_ext_1',
      projectId: 'proj_ext',
      title: 'Aether Export',
      preset: 'standard',
      fps: 24,
      defaultAspectRatio: '16:9',
      aetherMeta: { workspace: 'studio-x', revision: 7 },
      styleBible: {
        visualStyle: 'cinematic noir',
        negativePrompt: 'blurry',
        customPalette: ['#111', '#f43f5e'],
      },
      cuts: [
        {
          id: 'cut_a',
          order: 0,
          aetherNodeTag: 'scene-01',
          narrative: {
            action: 'Neon reflection on puddle.',
            dialogue: '',
            narration: '',
            sfx: '',
            caption: '',
            speaker: 'Mira',
            customBeatScore: 92,
          },
          direction: {
            shotSize: 'CU',
            lensMm: 50,
          },
          refs: [
            {
              id: 'ref_1',
              title: 'Mira',
              type: 'Character',
              encyclopediaRev: 3,
            },
          ],
          visuals: {
            candidates: [
              {
                id: 'cand_1',
                kind: 'image',
                url: 'data:image/png;base64,AAA',
                source: 'external',
                createdAt: 1700000001000,
                comfyWorkflowId: 'wf-99',
              },
            ],
            activeCandidateId: 'cand_1',
            overlays: [
              {
                id: 'ov_1',
                type: 'subtitle',
                x: 50,
                y: 85,
                text: 'Line 1',
                customAnchor: 'bottom',
              },
            ],
            layerLock: true,
          },
        },
      ],
      updatedAt: 1700000002000,
    }

    const parsed = parseStoryboardDocument(JSON.stringify(externalDoc))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    const reserialized = JSON.parse(serializeStoryboardDocument(parsed.doc))
    expect(reserialized.aetherMeta).toEqual({ workspace: 'studio-x', revision: 7 })
    expect(reserialized.styleBible.customPalette).toEqual(['#111', '#f43f5e'])
    expect(reserialized.cuts[0].aetherNodeTag).toBe('scene-01')
    expect(reserialized.cuts[0].narrative.speaker).toBe('Mira')
    expect(reserialized.cuts[0].narrative.customBeatScore).toBe(92)
    expect(reserialized.cuts[0].direction.lensMm).toBe(50)
    expect(reserialized.cuts[0].refs[0].encyclopediaRev).toBe(3)
    expect(reserialized.cuts[0].visuals.layerLock).toBe(true)
    expect(reserialized.cuts[0].visuals.candidates[0].comfyWorkflowId).toBe('wf-99')
    expect(reserialized.cuts[0].visuals.overlays[0].customAnchor).toBe('bottom')
  })

  it('rejects malformed JSON and invalid core fields without silent fallback', () => {
    const badJson = parseStoryboardDocument('{not-valid-json')
    expect(badJson.ok).toBe(false)

    const wrongVersion = parseStoryboardDocument(
      JSON.stringify({ formatVersion: 1, id: 'x', projectId: 'p', title: 't', preset: 'standard', fps: 24, defaultAspectRatio: '16:9', cuts: [], updatedAt: 1 }),
    )
    expect(wrongVersion.ok).toBe(false)
  })

  it('reindexCuts preserves extra cut properties and repairs missing activeCandidateId', () => {
    const cut = {
      ...createEmptyCut(4, {
        visuals: {
          candidates: [
            { id: 'c1', kind: 'image', url: 'https://example.com/1.png', source: 'upload', createdAt: 1 },
          ],
          activeCandidateId: 'missing_id',
          overlays: [],
        },
      }),
      extraTag: 'preserve-me',
    } as StoryboardCut & { extraTag: string }

    const result = reindexCuts([cut]) as Array<StoryboardCut & { extraTag?: string }>
    expect(result[0].order).toBe(0)
    expect(result[0].visuals.activeCandidateId).toBe('c1')
    expect(result[0].extraTag).toBe('preserve-me')
  })

  it('createEmptyStoryboard and createEmptyCut do not pre-stamp aspectRatio or gutterAfterPx', () => {
    const doc = createEmptyStoryboard('p1', { preset: 'webtoon' })
    const cut = createEmptyCut(0)
    expect(doc.formatVersion).toBe(2)
    expect(cut.direction.aspectRatio).toBeUndefined()
    expect(cut.direction.gutterAfterPx).toBeUndefined()
  })
})
