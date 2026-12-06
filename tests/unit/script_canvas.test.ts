import { describe, expect, it } from 'vitest'
import { exportStoryboardToFdx, importFdxToStoryboard } from '@/core/adapters/fdx'
import {
  conformStoryboardFromFountain,
  exportStoryboardToFountain,
  importFountainToStoryboard,
} from '@/core/adapters/fountain'
import {
  exportStoryboardToJsonCanvas,
  importJsonCanvasToStoryboard,
  serializeJsonCanvas,
} from '@/core/adapters/jsonCanvas'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'

function buildNarrativeDoc() {
  const doc = createEmptyStoryboard('proj_script', {
    title: 'Neon Rain & Shadows',
    preset: 'standard',
    fps: 24,
    defaultAspectRatio: '16:9',
    activeFormat: 'film',
    styleBible: { visualStyle: '35mm noir rain', genre: 'Thriller' },
    scenes: [
      { id: 'scn_1', heading: 'EXT. SKYLINE ROOFTOP - NIGHT', act: 'intro', cutIds: ['cut_1', 'cut_2'] },
    ],
  })
  doc.cuts = [
    createEmptyCut(0, {
      id: 'cut_1',
      sceneId: 'scn_1',
      direction: { shotSize: 'EWS', cameraMove: 'Slow Push', durationMs: 2500 },
      narrative: {
        act: 'intro',
        action: 'Heavy rain batters the glass skylight.',
        dialogue: 'You are three minutes late.',
        speaker: 'MINJUN',
        narration: 'Midnight always felt colder up here.',
        sfx: 'THUNDER—',
      },
      visuals: {
        candidates: [
          { id: 'c1', kind: 'image', url: 'https://example.com/1.png', source: 'upload', createdAt: 1 },
        ],
        activeCandidateId: 'c1',
        sketch: {
          viewBox: '0 0 800 450',
          strokes: [{ id: 's1', points: [[10, 10], [80, 80]], color: '#000', width: 3 }],
        },
        overlays: [{ id: 'ov_1', type: 'speech_bubble', x: 72, y: 18, text: 'You are three minutes late.' }],
      },
    }),
    createEmptyCut(1, {
      id: 'cut_2',
      sceneId: 'scn_1',
      direction: { shotSize: 'CU', transition: 'Fade Out', durationMs: 3000 },
      narrative: {
        act: 'climax',
        action: 'He checks his silver watch & turns away.',
        dialogue: 'Move now!',
        speaker: 'SORA',
      },
    }),
  ]
  return doc
}

describe('Fountain, Final Draft (.fdx), and Obsidian JSON Canvas (.canvas) Bidirectional Adapters', () => {
  it('round-trips Fountain (.fountain) export/import and non-destructively conforms edited dialogue & action', () => {
    const doc = buildNarrativeDoc()
    const exported = exportStoryboardToFountain(doc, { formatId: 'film' })
    expect(exported.output).toContain('Title: Neon Rain & Shadows')
    expect(exported.output).toContain('/* auf:cut=cut_1')
    expect(exported.output).toContain('EXT. SKYLINE ROOFTOP - NIGHT')

    // Fresh import preserves scenes, cuts, dialogue, narration, SFX, and cut IDs
    const imported = importFountainToStoryboard(exported.output)
    expect(imported.ok).toBe(true)
    if (!imported.ok) return
    expect(imported.doc.title).toBe('Neon Rain & Shadows')
    expect(imported.doc.cuts).toHaveLength(2)
    expect(imported.doc.cuts[0].id).toBe('cut_1')
    expect(imported.doc.cuts[0].narrative.dialogue).toBe('You are three minutes late.')
    expect(imported.doc.cuts[0].narrative.narration).toBe('Midnight always felt colder up here.')
    expect(imported.doc.cuts[0].narrative.sfx).toBe('THUNDER—')
    expect(imported.doc.scenes).toHaveLength(1)

    // Non-destructive Fountain Conform: writer edits dialogue in Beat/Highland -> sketches, takes & overlay coordinates survive!
    const editedScript = exported.output
      .replace('You are three minutes late.', 'You are five minutes late!')
      .replace('Heavy rain batters the glass skylight.', 'Acid rain pours onto the skylight.')

    const conformed = conformStoryboardFromFountain(doc, editedScript)
    expect(conformed.ok).toBe(true)
    if (!conformed.ok) return
    expect(conformed.matchedCuts).toBe(2)
    expect(conformed.doc.cuts[0].narrative.dialogue).toBe('You are five minutes late!')
    expect(conformed.doc.cuts[0].narrative.action).toBe('Acid rain pours onto the skylight.')
    expect(conformed.doc.cuts[0].visuals.sketch?.strokes).toHaveLength(1)
    expect(conformed.doc.cuts[0].visuals.candidates[0].url).toBe('https://example.com/1.png')
    expect(conformed.doc.cuts[0].visuals.overlays[0].x).toBe(72)
    expect(conformed.doc.cuts[0].visuals.overlays[0].text).toBe('You are five minutes late!')
  })

  it('round-trips Final Draft XML (.fdx) cleanly including XML entity escaping (&, <, >)', () => {
    const doc = buildNarrativeDoc()
    const exported = exportStoryboardToFdx(doc)
    expect(exported.output).toContain('<FinalDraft DocumentType="Script"')
    expect(exported.output).toContain('Neon Rain &amp; Shadows')
    expect(exported.output).toContain('He checks his silver watch &amp; turns away.')

    const imported = importFdxToStoryboard(exported.output)
    expect(imported.ok).toBe(true)
    if (!imported.ok) return
    expect(imported.doc.title).toBe('Neon Rain & Shadows')
    expect(imported.doc.scenes?.[0].heading).toBe('EXT. SKYLINE ROOFTOP - NIGHT')
    expect(imported.doc.cuts).toHaveLength(2)
    expect(imported.doc.cuts[0].narrative.dialogue).toBe('You are three minutes late.')
    expect(imported.doc.cuts[0].narrative.narration).toBe('Midnight always felt colder up here.')
    expect(imported.doc.cuts[1].narrative.action).toContain('watch & turns away')
    expect(imported.doc.cuts[1].direction.transition).toBe('FADE OUT')
  })

  it('round-trips Obsidian JSON Canvas 1.0 (.canvas) with graph-ordered reading sequence and preserved spatial view coordinates', () => {
    const doc = buildNarrativeDoc()
    const exported = exportStoryboardToJsonCanvas(doc, {
      formatId: 'film',
      canvasPositions: {
        cut_1: { x: 100, y: 200 },
        cut_2: { x: 520, y: 260 },
      },
    })
    expect(exported.output.nodes.length).toBe(3) // 1 meta card + 2 cuts
    expect(exported.output.edges).toHaveLength(1)
    expect(exported.output.nodes.find((n) => n.id === 'cut_1')?.color).toBe('4') // intro green
    expect(exported.output.nodes.find((n) => n.id === 'cut_2')?.color).toBe('1') // climax red

    const imported = importJsonCanvasToStoryboard(serializeJsonCanvas(exported.output))
    expect(imported.ok).toBe(true)
    if (!imported.ok) return
    expect(imported.doc.title).toBe('Neon Rain & Shadows')
    expect(imported.doc.cuts.map((c) => c.id)).toEqual(['cut_1', 'cut_2'])
    expect(imported.doc.cuts[0].narrative.act).toBe('intro')
    expect(imported.doc.cuts[0].narrative.dialogue).toBe('You are three minutes late.')
    expect(imported.doc.cuts[1].narrative.act).toBe('climax')
    expect(imported.doc.views?.canvas?.schema).toBe('jsoncanvas/1.0')
    expect(imported.doc.views?.canvas?.nodes.find((n) => n.cutId === 'cut_2')).toMatchObject({
      x: 520,
      y: 260,
    })

    // Verify graph edge order overrides reverse coordinate positions
    const reversedCoordsCanvas = {
      nodes: [
        { id: 'n_second', type: 'text', x: 0, y: 0, width: 200, height: 100, text: 'Second beat' },
        { id: 'n_first', type: 'text', x: 600, y: 600, width: 200, height: 100, text: 'First beat' },
      ],
      edges: [{ id: 'e1', fromNode: 'n_first', toNode: 'n_second' }],
    }
    const graphImported = importJsonCanvasToStoryboard(JSON.stringify(reversedCoordsCanvas))
    expect(graphImported.ok).toBe(true)
    if (graphImported.ok) {
      expect(graphImported.doc.cuts.map((c) => c.narrative.action)).toEqual([
        'First beat',
        'Second beat',
      ])
    }
  })
})
