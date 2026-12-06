import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { projectStoryForFormat } from '@/core/formats'
import { generateAufV3JsonSchema } from '@/core/jsonSchema'
import { opSetCutFormatOverride, opClearCutFormatOverride } from '@/core/ops'
import {
  AUF_CURRENT_VERSION,
  AUF_SPEC_ID,
  AUF_V3_SCHEMA_URI,
  createEmptyCut,
  createEmptyStoryboard,
  downgradeAufV3ToV2,
  parseStoryboardDocument,
  reindexCuts,
  serializeStoryboardDocument,
} from '@/core/schema'
import type { StoryboardCut } from '@/types/storyboard'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DOCS_SCHEMA_PATH = path.resolve(__dirname, '..', '..', 'docs', 'schemas', 'auf-v3.schema.json')
const PUBLIC_SCHEMA_PATH = path.resolve(__dirname, '..', '..', 'public', 'schemas', 'auf-v3.schema.json')

describe('AUF v3 canonical schema, v2 lossless migration & JSON Schema parity', () => {
  it('losslessly migrates a minimal legacy AUF v2 document to AUF v3 without inventing activeFormat', () => {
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
    expect(res.migratedFromVersion).toBe(2)
    expect(res.doc.formatVersion).toBe(3)
    expect(res.doc.spec).toBe(AUF_SPEC_ID)
    expect(res.doc.$schema).toBe(AUF_V3_SCHEMA_URI)
    expect(res.doc.timing?.fps).toEqual({ num: 24, den: 1 })
    expect(res.doc.title).toBe('Legacy Project')
    expect(res.doc.cuts).toHaveLength(1)
    expect(res.doc.cuts[0].order).toBe(0)
    expect(res.doc.activeFormat).toBeUndefined()
  })

  it('preserves unknown external AUF v2 passthrough metadata across v2->v3 parse & serialize round-trip', () => {
    const externalDoc = {
      formatVersion: 2,
      id: 'sb_ext_1',
      projectId: 'proj_ext',
      title: 'External Pipeline Export',
      preset: 'standard',
      fps: 24,
      defaultAspectRatio: '16:9',
      externalMeta: { workspace: 'studio-x', revision: 7 },
      styleBible: {
        visualStyle: 'cinematic noir',
        negativePrompt: 'blurry',
        customPalette: ['#111', '#f43f5e'],
      },
      cuts: [
        {
          id: 'cut_a',
          order: 0,
          externalNodeTag: 'scene-01',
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
    expect(reserialized.formatVersion).toBe(3)
    expect(reserialized.externalMeta).toEqual({ workspace: 'studio-x', revision: 7 })
    expect(reserialized.styleBible.customPalette).toEqual(['#111', '#f43f5e'])
    expect(reserialized.cuts[0].externalNodeTag).toBe('scene-01')
    expect(reserialized.cuts[0].narrative.speaker).toBe('Mira')
    expect(reserialized.cuts[0].narrative.customBeatScore).toBe(92)
    expect(reserialized.cuts[0].direction.lensMm).toBe(50)
    expect(reserialized.cuts[0].refs[0].encyclopediaRev).toBe(3)
    expect(reserialized.cuts[0].visuals.layerLock).toBe(true)
    expect(reserialized.cuts[0].visuals.candidates[0].comfyWorkflowId).toBe('wf-99')
    expect(reserialized.cuts[0].visuals.overlays[0].customAnchor).toBe('bottom')

    // Explicit v2 downgrade preserves core data and passthrough metadata
    const v2Downgraded = downgradeAufV3ToV2(parsed.doc)
    expect(v2Downgraded.formatVersion).toBe(2)
    const v2Json = JSON.parse(serializeStoryboardDocument(parsed.doc, { targetVersion: 2 }))
    expect(v2Json.formatVersion).toBe(2)
    expect(v2Json.externalMeta).toEqual({ workspace: 'studio-x', revision: 7 })
  })

  it('enforces glTF-style extensionsRequired capability negotiation and accepts known extensions', () => {
    const base = createEmptyStoryboard('p_ext', { title: 'Ext Probe' })

    const okExt = parseStoryboardDocument(
      JSON.stringify({
        ...base,
        extensionsUsed: ['auf_webtoon', 'ext_otio', 'vendor_future_optional'],
        extensionsRequired: ['ext_otio'],
        extensions: {
          ext_otio: { timelineRate: 24 },
          vendor_future_optional: { flag: true },
        },
        extras: { studio: 'IndieLab' },
      }),
    )
    expect(okExt.ok).toBe(true)
    if (okExt.ok) {
      expect(okExt.doc.extensions?.ext_otio).toEqual({ timelineRate: 24 })
      expect(okExt.doc.extras).toEqual({ studio: 'IndieLab' })
    }

    const unsupportedRequired = parseStoryboardDocument(
      JSON.stringify({
        ...base,
        extensionsUsed: ['VENDOR_impossible_3d_sim'],
        extensionsRequired: ['VENDOR_impossible_3d_sim'],
      }),
    )
    expect(unsupportedRequired.ok).toBe(false)
    if (!unsupportedRequired.ok) {
      expect(unsupportedRequired.reason).toContain('VENDOR_impossible_3d_sim')
    }
  })

  it('applies OpenUSD-style per-format formatOverrides non-destructively in projectStoryForFormat', () => {
    let doc = createEmptyStoryboard('p_usd', {
      preset: 'standard',
      defaultAspectRatio: '16:9',
    })
    doc.cuts = [
      createEmptyCut(0, {
        id: 'cut_variant',
        direction: { durationMs: 2500 },
        narrative: { action: 'Hero stands on rooftop.' },
      }),
    ]

    doc = opSetCutFormatOverride(doc, 'cut_variant', 'shorts', {
      durationMs: 1400,
      focalPoint: { x: 0.65, y: 0.3 },
      cropZoom: 1.25,
    })
    doc = opSetCutFormatOverride(doc, 'cut_variant', 'webtoon', {
      gutterAfterPx: 140,
    })

    const filmProj = projectStoryForFormat(doc, 'film')
    const shortsProj = projectStoryForFormat(doc, 'shorts')
    const webtoonProj = projectStoryForFormat(doc, 'webtoon')

    expect(filmProj.cuts[0].effectiveDurationMs).toBe(2500)
    expect(filmProj.cuts[0].hasFormatOverride).toBe(false)

    expect(shortsProj.cuts[0].effectiveDurationMs).toBe(1400)
    expect(shortsProj.cuts[0].hasFormatOverride).toBe(true)
    expect(shortsProj.cuts[0].focalPoint).toEqual({ x: 0.65, y: 0.3 })
    expect(shortsProj.cuts[0].cropZoom).toBe(1.25)

    expect(webtoonProj.cuts[0].effectiveDurationMs).toBe(2500)
    expect(webtoonProj.cuts[0].effectiveGutterPx).toBe(140)
    expect(webtoonProj.cuts[0].hasFormatOverride).toBe(true)

    const cleared = opClearCutFormatOverride(doc, 'cut_variant', 'shorts')
    expect(projectStoryForFormat(cleared, 'shorts').cuts[0].effectiveDurationMs).toBe(2500)
    expect(projectStoryForFormat(cleared, 'webtoon').cuts[0].effectiveGutterPx).toBe(140)
  })

  it('rejects malformed JSON and invalid core fields without silent fallback', () => {
    const badJson = parseStoryboardDocument('{not-valid-json')
    expect(badJson.ok).toBe(false)

    const wrongVersion = parseStoryboardDocument(
      JSON.stringify({
        formatVersion: 1,
        id: 'x',
        projectId: 'p',
        title: 't',
        preset: 'standard',
        fps: 24,
        defaultAspectRatio: '16:9',
        cuts: [],
        updatedAt: 1,
      }),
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

  it('createEmptyStoryboard produces canonical AUF v3 without pre-stamping cut overrides', () => {
    const doc = createEmptyStoryboard('p1', { preset: 'webtoon' })
    const cut = createEmptyCut(0)
    expect(doc.formatVersion).toBe(AUF_CURRENT_VERSION)
    expect(doc.spec).toBe(AUF_SPEC_ID)
    expect(doc.$schema).toBe(AUF_V3_SCHEMA_URI)
    expect(doc.timing?.fps).toEqual({ num: 24, den: 1 })
    expect(cut.direction.aspectRatio).toBeUndefined()
    expect(cut.direction.gutterAfterPx).toBeUndefined()
  })

  it('keeps docs/schemas/auf-v3.schema.json and public/schemas/auf-v3.schema.json in 100% sync with Zod SSOT', () => {
    const live = generateAufV3JsonSchema()
    expect(live.$schema).toBe('https://json-schema.org/draft/2020-12/schema')
    expect(live.$id).toBe(AUF_V3_SCHEMA_URI)

    const docsDisk = JSON.parse(fs.readFileSync(DOCS_SCHEMA_PATH, 'utf-8'))
    const publicDisk = JSON.parse(fs.readFileSync(PUBLIC_SCHEMA_PATH, 'utf-8'))
    expect(docsDisk).toEqual(live)
    expect(publicDisk).toEqual(live)
  })
})
