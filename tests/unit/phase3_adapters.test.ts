import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import {
  buildComicInfoXml,
  buildDivinaManifest,
  conformStoryboardFromCsv,
  DIVINA_PROFILE_URI,
  exportStoryboardToCapCutDraft,
  exportStoryboardToCapCutDraftZip,
  exportStoryboardToConformCsv,
  exportStoryboardToDivinaPackage,
  exportStoryboardToStoryboarder,
  importStoryboarderToStoryboard,
  msToCapCutMicros,
  parseCsvRows,
  REGISTERED_ADAPTERS,
} from '@/core/adapters'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'

function buildFixtureDoc() {
  const doc = createEmptyStoryboard('phase3_proj', {
    title: 'Midnight Express · 미드나잇 익스프레스',
    preset: 'webtoon',
    fps: 24,
    defaultAspectRatio: 'webtoon',
    activeFormat: 'webtoon',
  })
  doc.styleBible = {
    visualStyle: 'Atmospheric watercolor ink, moody cyan neon',
    genre: 'Thriller',
  }
  doc.cuts = [
    createEmptyCut(0, {
      id: 'cut_alpha',
      direction: {
        shotSize: 'EWS',
        cameraAngle: 'High Angle',
        cameraMove: 'Push In',
        durationMs: 2500,
      },
      narrative: {
        act: 'intro',
        action: 'Rain falls over the silent subway platform.',
        dialogue: '"Wait for me!"',
        narration: 'The last train never arrived.',
        sfx: 'Rumble—',
        caption: 'EPISODE 01',
        notes: 'Keep coat wet',
      },
      visuals: {
        candidates: [
          {
            id: 'take_1',
            url: 'https://example.com/take1.png',
            source: 'upload',
            createdAt: 1000,
          },
        ],
        activeCandidateId: 'take_1',
        sketch: {
          strokes: [
            {
              id: 'st_1',
              color: '#111111',
              size: 4,
              points: [
                { x: 0.1, y: 0.1 },
                { x: 0.5, y: 0.5 },
              ],
            },
          ],
        },
        overlays: [
          {
            id: 'ov_speech',
            type: 'speech_bubble',
            x: 33,
            y: 44,
            text: 'Wait for me!',
          },
          {
            id: 'ov_narr',
            type: 'narration_box',
            x: 66,
            y: 77,
            text: 'The last train never arrived.',
          },
        ],
      },
      externalBrief: 'Custom brief A',
    }),
    createEmptyCut(1, {
      id: 'cut_beta',
      direction: {
        shotSize: 'CU',
        durationMs: 1800,
      },
      narrative: {
        act: 'climax',
        action: 'Headlights pierce the dark tunnel.',
        dialogue: 'Here it comes.',
        narration: '',
        sfx: 'Screech!',
        caption: '',
      },
    }),
  ]
  return doc
}

const TINY_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00])

describe('Phase 3 Interoperability Adapters (CapCut, Storyboarder, DiViNa, CSV Conform)', () => {
  it('registers all 11 official AUF v3 adapters in REGISTERED_ADAPTERS', () => {
    const ids = REGISTERED_ADAPTERS.map((a) => a.id)
    expect(ids).toHaveLength(11)
    expect(ids).toEqual(
      expect.arrayContaining([
        'otio',
        'psd',
        'openraster',
        'fountain',
        'fdx',
        'json-canvas',
        'comfyui',
        'capcut',
        'storyboarder',
        'divina',
        'csv-conform',
      ]),
    )
  })

  it('exports CapCut draft_content.json with microsecond timing and packages local Draft ZIP', async () => {
    expect(msToCapCutMicros(2500)).toBe(2_500_000)

    const doc = buildFixtureDoc()
    const draftRes = exportStoryboardToCapCutDraft(doc, { formatId: 'shorts' })
    expect(draftRes.ok).toBe(true)
    expect(draftRes.output.canvas_config).toEqual({ width: 1080, height: 1920, ratio: '9:16' })
    expect(draftRes.output.materials.videos).toHaveLength(2)
    expect(draftRes.output.materials.texts).toHaveLength(2)
    expect(draftRes.output.tracks).toHaveLength(2)

    const [seg0, seg1] = draftRes.output.tracks[0].segments
    expect(seg0.target_timerange).toEqual({ start: 0, duration: 2_500_000 })
    expect(seg1.target_timerange).toEqual({ start: 2_500_000, duration: 1_800_000 })
    expect(draftRes.output.duration).toBe(4_300_000)

    const textPayload = JSON.parse(draftRes.output.materials.texts[0].content)
    expect(textPayload.text).toBe('Wait for me!')

    const zipRes = await exportStoryboardToCapCutDraftZip(doc, {
      formatId: 'shorts',
      renderedPanelPngByCutId: { cut_alpha: TINY_PNG, cut_beta: TINY_PNG },
    })
    expect(zipRes.ok).toBe(true)
    expect(zipRes.output[0]).toBe(0x50)
    expect(zipRes.output[1]).toBe(0x4b)

    const zip = await JSZip.loadAsync(zipRes.output)
    expect(zip.file('draft_content.json')).not.toBeNull()
    expect(zip.file('draft_meta_info.json')).not.toBeNull()
    expect(zip.file('README_CAPCUT.txt')).not.toBeNull()
    expect(zip.file('Resources/local/CUT_001.png')).not.toBeNull()
    expect(zip.file('Resources/local/CUT_002.png')).not.toBeNull()
  })

  it('round-trips Wonder Unit .storyboarder preserving uid, durations, dialogue, action, notes & aspect ratio', () => {
    const doc = buildFixtureDoc()
    const exported = exportStoryboardToStoryboarder(doc, { formatId: 'film' })
    expect(exported.ok).toBe(true)
    expect(exported.output.aspectRatio).toBeCloseTo(16 / 9, 3)
    expect(exported.output.boards).toHaveLength(2)
    expect(exported.output.boards[0].uid).toBe('cut_alpha')
    expect(exported.output.boards[0].duration).toBe(2500)
    expect(exported.output.boards[0].dialogue).toBe('Wait for me!')
    expect(exported.output.boards[0].notes).toContain('Shot: EWS')
    expect(exported.output.boards[0].notes).toContain('Narration: The last train never arrived.')

    const imported = importStoryboarderToStoryboard(JSON.stringify(exported.output), 'RoundTrip SB')
    expect(imported.ok).toBe(true)
    if (!imported.ok) return
    expect(imported.doc.activeFormat).toBe('film')
    expect(imported.doc.defaultAspectRatio).toBe('16:9')
    expect(imported.doc.cuts).toHaveLength(2)
    expect(imported.doc.cuts[0].id).toBe('cut_alpha')
    expect(imported.doc.cuts[0].direction.shotSize).toBe('EWS')
    expect(imported.doc.cuts[0].direction.durationMs).toBe(2500)
    expect(imported.doc.cuts[0].narrative.action).toBe('Rain falls over the silent subway platform.')
    expect(imported.doc.cuts[0].narrative.dialogue).toBe('Wait for me!')
    expect(imported.doc.cuts[0].narrative.narration).toBe('The last train never arrived.')
    expect(imported.doc.cuts[0].narrative.sfx).toBe('Rumble—')
    expect(imported.doc.cuts[0].narrative.notes).toContain('Keep coat wet')
  })

  it('generates Readium DiViNa manifest (ttb/scrolled for webtoon vs ltr/fixed for film), ComicInfo.xml & .divina ZIP', async () => {
    const doc = buildFixtureDoc()
    const webtoonManifest = buildDivinaManifest(doc, { formatId: 'webtoon', language: 'ko' })
    expect(webtoonManifest.metadata.conformsTo).toBe(DIVINA_PROFILE_URI)
    expect(webtoonManifest.metadata.readingProgression).toBe('ttb')
    expect(webtoonManifest.metadata.layout).toBe('scrolled')
    expect(webtoonManifest.metadata.language).toBe('ko')
    expect(webtoonManifest.readingOrder).toHaveLength(2)
    expect(webtoonManifest.readingOrder[0].href).toBe('images/CUT_001.png')
    expect(webtoonManifest.readingOrder[0].rel).toBe('cover')

    const filmManifest = buildDivinaManifest(doc, { formatId: 'film' })
    expect(filmManifest.metadata.readingProgression).toBe('ltr')
    expect(filmManifest.metadata.layout).toBe('fixed')

    const comicXml = buildComicInfoXml(doc, 'webtoon')
    expect(comicXml).toContain('<Title>Midnight Express · 미드나잇 익스프레스</Title>')
    expect(comicXml).toContain('<Genre>Thriller</Genre>')
    expect(comicXml).toContain('<PageCount>2</PageCount>')

    const pkg = await exportStoryboardToDivinaPackage(doc, {
      formatId: 'webtoon',
      renderedPanelPngByCutId: { cut_alpha: TINY_PNG, cut_beta: TINY_PNG },
    })
    expect(pkg.ok).toBe(true)
    expect(pkg.mimeType).toBe('application/divina+zip')
    const zip = await JSZip.loadAsync(pkg.output)
    expect(zip.file('manifest.json')).not.toBeNull()
    expect(zip.file('ComicInfo.xml')).not.toBeNull()
    expect(zip.file('images/CUT_001.png')).not.toBeNull()
    expect(zip.file('images/CUT_002.png')).not.toBeNull()
  })

  it('parses RFC 4180 multiline quoted CSV and non-destructively conforms text/timing by CutID while preserving visuals', () => {
    const rawSample = '\uFEFFCut,Action,Dialogue,CutID\r\n"CUT_001","Line 1\nLine ""2""","Hello, world","cut_alpha"\r\n'
    const parsed = parseCsvRows(rawSample)
    expect(parsed).toHaveLength(2)
    expect(parsed[1][1]).toBe('Line 1\nLine "2"')
    expect(parsed[1][2]).toBe('Hello, world')

    const doc = buildFixtureDoc()
    const csvRes = exportStoryboardToConformCsv(doc, { formatId: 'webtoon' })
    expect(csvRes.ok).toBe(true)
    expect(csvRes.output).toContain('Cut,Timecode,Act,Shot,Angle,Move,Aspect,Duration(s),Action,Dialogue,Narration,SFX,ExternalBrief,CutID')
    expect(csvRes.output).toContain('"cut_alpha"')

    // Simulate translator / director editing Dialogue, Action, Shot, Duration(s) in Excel
    const editedCsv = csvRes.output
      .replace('"Rain falls over the silent subway platform."', '"Heavy storm lashes\nthe empty platform."')
      .replace('"""Wait for me!"""', '"잠깐만 기다려!"')
      .replace('"2.5"', '"3.4"')
      .replace('"EWS"', '"WS"')

    const conform = conformStoryboardFromCsv(doc, editedCsv)
    expect(conform.ok).toBe(true)
    if (!conform.ok) return
    expect(conform.matchedCuts).toBe(2)

    const conformedCut = conform.doc.cuts[0]
    expect(conformedCut.id).toBe('cut_alpha')
    expect(conformedCut.narrative.action).toBe('Heavy storm lashes\nthe empty platform.')
    expect(conformedCut.narrative.dialogue).toBe('잠깐만 기다려!')
    expect(conformedCut.direction.shotSize).toBe('WS')
    expect(conformedCut.direction.durationMs).toBe(3400)

    // Non-destructive guarantees: sketches, takes, and overlay coordinates stay intact!
    expect(conformedCut.visuals.sketch?.strokes).toHaveLength(1)
    expect(conformedCut.visuals.candidates).toHaveLength(1)
    expect(conformedCut.visuals.activeCandidateId).toBe('take_1')
    expect(conformedCut.visuals.overlays[0].x).toBe(33)
    expect(conformedCut.visuals.overlays[0].y).toBe(44)
    expect(conformedCut.visuals.overlays[0].text).toBe('잠깐만 기다려!')
  })
})
