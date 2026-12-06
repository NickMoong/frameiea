import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import {
  conformStoryboardFromOtio,
  exportStoryboardToOtio,
  exportStoryboardToOtioz,
  importOtioToStoryboard,
  OTIOZ_SPEC_VERSION,
  readOtioPayload,
  serializeOtioTimeline,
} from '@/core/adapters/otio'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'

const TINY_PNG_BYTES = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
  0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 248, 207, 192, 80, 15, 0, 4,
  133, 1, 128, 132, 169, 140, 33, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
])

function buildRichSampleDoc() {
  const doc = createEmptyStoryboard('proj_otio', {
    title: 'Neon Chase Edit',
    preset: 'standard',
    fps: 24,
    defaultAspectRatio: '16:9',
    activeFormat: 'film',
    styleBible: { visualStyle: '35mm anamorphic rain' },
    characterAnchors: [{ id: 'char_1', title: 'Minjun', type: 'Character', summary: 'Dark coat' }],
  })

  doc.cuts = [
    createEmptyCut(0, {
      id: 'cut_intro',
      narrative: {
        act: 'intro',
        action: 'Rain hits the skylight.',
        dialogue: 'Three minutes late.',
        speaker: 'Minjun',
      },
      direction: { shotSize: 'EWS', cameraMove: 'Slow Push', durationMs: 2500 },
      visuals: {
        candidates: [
          {
            id: 'cand_ext',
            kind: 'image',
            url: 'https://example.com/panels/cut1.png',
            source: 'external',
            createdAt: 1700000000000,
          },
        ],
        activeCandidateId: 'cand_ext',
        sketch: {
          viewBox: '0 0 800 450',
          strokes: [{ id: 'stk_1', points: [[10, 10], [200, 200]], color: '#000', width: 4 }],
        },
        overlays: [{ id: 'ov_1', type: 'speech_bubble', x: 50, y: 20, text: 'Three minutes late.' }],
      },
    }),
    createEmptyCut(1, {
      id: 'cut_tension',
      narrative: {
        act: 'tension',
        action: 'Footsteps echo behind the door.',
        sfx: 'THUD—',
      },
      direction: { shotSize: 'CU', durationMs: 1500 },
    }),
    createEmptyCut(2, {
      id: 'cut_climax',
      narrative: {
        act: 'climax',
        action: 'Shutter flies open in crimson neon.',
      },
      direction: { shotSize: 'WS', durationMs: 3000 },
    }),
  ]
  return doc
}

describe('OpenTimelineIO (.otio / .otioz) Adapter & Round-Trip Conform', () => {
  it('exports ASWF-compliant Timeline.1 / Track.1 / Clip.2 / Marker.2 JSON with accurate RationalTime', () => {
    const doc = buildRichSampleDoc()
    const res = exportStoryboardToOtio(doc, { formatId: 'film' })
    expect(res.ok).toBe(true)
    expect(res.suggestedExtension).toBe('.otio')

    const tl = res.output
    expect(tl.OTIO_SCHEMA).toBe('Timeline.1')
    expect(tl.name).toBe('Neon Chase Edit')
    expect(tl.global_start_time).toEqual({ OTIO_SCHEMA: 'RationalTime.1', value: 0, rate: 24 })
    expect(tl.tracks.OTIO_SCHEMA).toBe('Stack.1')

    const videoTrack = tl.tracks.children[0]
    expect(videoTrack.OTIO_SCHEMA).toBe('Track.1')
    expect(videoTrack.kind).toBe('Video')
    expect(videoTrack.children).toHaveLength(3)

    // Cut 0: 2500ms @ 24fps = 60 frames, ExternalReference, GREEN intro marker
    const clip0 = videoTrack.children[0]
    expect(clip0.OTIO_SCHEMA).toBe('Clip.2')
    expect(clip0.source_range.duration).toEqual({ OTIO_SCHEMA: 'RationalTime.1', value: 60, rate: 24 })
    expect(clip0.active_media_reference_key).toBe('DEFAULT_MEDIA')
    expect(clip0.media_references.DEFAULT_MEDIA.OTIO_SCHEMA).toBe('ExternalReference.1')
    expect(clip0.markers[0].OTIO_SCHEMA).toBe('Marker.2')
    expect(clip0.markers[0].color).toBe('GREEN')
    expect((clip0.metadata.frameiea as { cutId: string }).cutId).toBe('cut_intro')

    // Cut 1: zero-image cut uses MissingReference.1 cleanly, 1500ms @ 24fps = 36 frames, ORANGE tension marker
    const clip1 = videoTrack.children[1]
    expect(clip1.source_range.duration.value).toBe(36)
    expect(clip1.media_references.DEFAULT_MEDIA.OTIO_SCHEMA).toBe('MissingReference.1')
    expect(clip1.markers[0].color).toBe('ORANGE')

    // Explicit adapter loss report populated
    expect(res.report.losslessFields.length).toBeGreaterThan(0)
    expect(res.report.droppedFields.length).toBeGreaterThan(0)
  })

  it('builds ASWF-compliant .otioz bundle with version.txt, content.otio, and media/ relative paths', async () => {
    const doc = buildRichSampleDoc()
    const renderedPanelPngByCutId: Record<string, Uint8Array> = {
      cut_intro: TINY_PNG_BYTES,
      cut_tension: TINY_PNG_BYTES,
      cut_climax: TINY_PNG_BYTES,
    }

    const res = await exportStoryboardToOtioz(doc, {
      formatId: 'film',
      renderedPanelPngByCutId,
    })
    expect(res.ok).toBe(true)
    expect(res.suggestedExtension).toBe('.otioz')

    const zip = await JSZip.loadAsync(res.output)
    const versionText = (await zip.file('version.txt')?.async('string'))?.trim()
    expect(versionText).toBe(OTIOZ_SPEC_VERSION)

    const contentOtio = await zip.file('content.otio')?.async('string')
    expect(contentOtio).toBeTruthy()
    const parsed = JSON.parse(contentOtio!)
    const firstMediaRef = parsed.tracks.children[0].children[0].media_references.DEFAULT_MEDIA
    expect(firstMediaRef.OTIO_SCHEMA).toBe('ExternalReference.1')
    expect(firstMediaRef.target_url).toBe('media/CUT_001.png')
    expect(zip.file('media/CUT_001.png')).not.toBeNull()
    expect(zip.file('media/CUT_002.png')).not.toBeNull()
    expect(zip.file('media/CUT_003.png')).not.toBeNull()

    // readOtioPayload unpacks .otioz back cleanly
    const readBack = await readOtioPayload(res.output)
    expect(readBack.ok).toBe(true)
    if (readBack.ok) {
      expect(readBack.mediaByRelPath.size).toBe(3)
    }
  })

  it('non-destructively conforms cut order and trimmed durations from edited OTIO while preserving sketches, overlays, takes, and Style Bible', () => {
    const doc = buildRichSampleDoc()
    const exported = exportStoryboardToOtio(doc, { formatId: 'film' }).output

    // Simulate an editor in DaVinci Resolve / Premiere Pro:
    // 1) Moves cut_climax before cut_intro
    // 2) Trims cut_intro from 60f (2500ms) -> 48f (2000ms)
    // 3) Extends cut_climax from 72f (3000ms) -> 96f (4000ms)
    // 4) Leaves cut_tension untouched
    const clips = exported.tracks.children[0].children
    const editedTimeline = {
      ...exported,
      tracks: {
        ...exported.tracks,
        children: [
          {
            ...exported.tracks.children[0],
            children: [
              {
                ...clips[2], // cut_climax now first, extended to 96 frames (4000ms)
                source_range: {
                  ...clips[2].source_range,
                  duration: { OTIO_SCHEMA: 'RationalTime.1', value: 96, rate: 24 },
                },
              },
              {
                ...clips[0], // cut_intro now second, trimmed to 48 frames (2000ms)
                source_range: {
                  ...clips[0].source_range,
                  duration: { OTIO_SCHEMA: 'RationalTime.1', value: 48, rate: 24 },
                },
              },
              clips[1], // cut_tension now third
            ],
          },
        ],
      },
    }

    const conformed = conformStoryboardFromOtio(doc, JSON.stringify(editedTimeline))
    expect(conformed.ok).toBe(true)
    if (!conformed.ok) return

    expect(conformed.matchedCuts).toBe(3)
    expect(conformed.unmatchedClips).toBe(0)
    expect(conformed.doc.cuts.map((c) => c.id)).toEqual(['cut_climax', 'cut_intro', 'cut_tension'])
    expect(conformed.doc.cuts[0].direction.durationMs).toBe(4000)
    expect(conformed.doc.cuts[0].direction.durationFrames).toBe(96)
    expect(conformed.doc.cuts[1].direction.durationMs).toBe(2000)
    expect(conformed.doc.cuts[1].direction.durationFrames).toBe(48)

    // Non-destructive guarantee: sketches, overlays, visual takes, Style Bible & anchors 100% preserved!
    const introCut = conformed.doc.cuts[1]
    expect(introCut.visuals.sketch?.strokes).toHaveLength(1)
    expect(introCut.visuals.overlays).toHaveLength(1)
    expect(introCut.visuals.candidates[0].url).toBe('https://example.com/panels/cut1.png')
    expect(conformed.doc.styleBible?.visualStyle).toBe('35mm anamorphic rain')
    expect(conformed.doc.characterAnchors).toHaveLength(1)
    expect(conformed.doc.extensionsUsed).toContain('auf_nle_conform')
  })

  it('imports third-party external OTIO timelines (including legacy Clip.1 format) into a fresh AUF v3 document', () => {
    const externalOtio = {
      OTIO_SCHEMA: 'Timeline.1',
      name: 'Resolve Rough Cut',
      global_start_time: { OTIO_SCHEMA: 'RationalTime.1', value: 0, rate: 30 },
      tracks: {
        OTIO_SCHEMA: 'Stack.1',
        name: 'tracks',
        children: [
          {
            OTIO_SCHEMA: 'Track.1',
            name: 'V1',
            kind: 'Video',
            children: [
              {
                OTIO_SCHEMA: 'Clip.1',
                name: 'Shot_010_Alley',
                source_range: {
                  OTIO_SCHEMA: 'TimeRange.1',
                  start_time: { OTIO_SCHEMA: 'RationalTime.1', value: 0, rate: 30 },
                  duration: { OTIO_SCHEMA: 'RationalTime.1', value: 90, rate: 30 },
                },
                media_reference: {
                  OTIO_SCHEMA: 'ExternalReference.1',
                  target_url: 'https://cdn.example.com/shot010.png',
                },
                markers: [
                  {
                    OTIO_SCHEMA: 'Marker.2',
                    name: 'Beat 1',
                    color: 'RED',
                    comment: 'Fast push-in on detective.',
                  },
                ],
              },
            ],
          },
        ],
      },
    }

    const imported = importOtioToStoryboard(serializeOtioTimeline(externalOtio as never))
    expect(imported.ok).toBe(true)
    if (!imported.ok) return
    expect(imported.doc.formatVersion).toBe(3)
    expect(imported.doc.title).toBe('Resolve Rough Cut')
    expect(imported.doc.fps).toBe(30)
    expect(imported.doc.cuts).toHaveLength(1)
    expect(imported.doc.cuts[0].direction.durationMs).toBe(3000)
    expect(imported.doc.cuts[0].narrative.act).toBe('climax')
    expect(imported.doc.cuts[0].narrative.action).toBe('Fast push-in on detective.')
    expect(imported.doc.cuts[0].visuals.candidates[0].url).toBe('https://cdn.example.com/shot010.png')
  })
})
