import { describe, expect, it } from 'vitest'
import {
  formatAllCutsForExternalTool,
  formatCutForExternalTool,
  matchFilenameToCutIndex,
} from '@/core/handoff'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'

describe('AI pipeline handoff synthesis', () => {
  it('synthesizes styleBible, characterAnchors, cut refs, act mood, and format-resolved aspect ratio', () => {
    const doc = createEmptyStoryboard('p1', {
      preset: 'webtoon',
      defaultAspectRatio: 'webtoon',
      activeFormat: 'shorts',
      fps: 30,
      styleBible: {
        visualStyle: 'cel-shaded anime noir',
        genre: 'cyberpunk thriller',
        negativePrompt: 'watermark, blurry',
        continuityNotes: 'consistent neon rain lighting',
      },
      characterAnchors: [
        { id: 'char_mira', title: 'Mira', type: 'Character', summary: 'black trench coat, silver bob hair' },
      ],
    })

    doc.cuts = [
      createEmptyCut(0, {
        narrative: {
          act: 'tension',
          action: 'Mira turns sharply toward the alley shutter.',
          dialogue: '"Wait!"',
          narration: 'The clock was ticking.',
          sfx: 'Creeeak—',
        },
        direction: {
          shotSize: 'CU',
          cameraAngle: 'Low',
          cameraMove: 'Push In',
          durationMs: 2200,
        },
        refs: [
          { id: 'char_mira', title: 'Mira', type: 'Character', summary: 'black trench coat, silver bob hair' },
          { id: 'loc_alley', title: 'Neon Alley', type: 'Location', summary: 'wet asphalt, red signage' },
        ],
      }),
    ]

    const mj = formatCutForExternalTool(doc.cuts[0], 0, 'midjourney', {
      defaultAspectRatio: doc.defaultAspectRatio,
      formatId: 'shorts',
      styleBible: doc.styleBible,
      characterAnchors: doc.characterAnchors,
    })
    expect(mj).toContain('--ar 9:16')
    expect(mj).toContain('--no watermark, blurry')
    expect(mj).toContain('cel-shaded anime noir')
    expect(mj).toContain('dramatic rising tension')
    expect(mj).toContain('Mira: black trench coat')
    expect(mj).toContain('Neon Alley: wet asphalt')

    const kling = formatCutForExternalTool(doc.cuts[0], 0, 'kling_video', {
      defaultAspectRatio: doc.defaultAspectRatio,
      formatId: 'shorts',
      styleBible: doc.styleBible,
      characterAnchors: doc.characterAnchors,
    })
    expect(kling).toContain('(2.2s · 9:16)')
    expect(kling).toContain('Dialogue Cue: "Wait!"')
    expect(kling).toContain('Audio/SFX: Creeeak—')
    expect(kling).toContain('Style Bible: cel-shaded anime noir')

    const veo = formatCutForExternalTool(doc.cuts[0], 0, 'veo_video', {
      defaultAspectRatio: doc.defaultAspectRatio,
      formatId: 'film',
      styleBible: doc.styleBible,
    })
    expect(veo).toContain('(2.2s · 16:9)')
    expect(veo).toContain('Voiceover: The clock was ticking.')
  })

  it('produces valid parseable JSON for comfy_external batch export', () => {
    const doc = createEmptyStoryboard('p1', {
      title: 'Comfy Test',
      preset: 'standard',
      defaultAspectRatio: '16:9',
      activeFormat: 'film',
      fps: 24,
      styleBible: { visualStyle: '35mm film grain', negativePrompt: 'text' },
      characterAnchors: [{ id: 'c1', title: 'Hero', summary: 'red scarf' }],
    })
    doc.cuts = [
      createEmptyCut(0, { narrative: { action: 'Hero stands on rooftop.', dialogue: 'Ready.', sfx: 'Wind' } }),
    ]

    const batchJson = formatAllCutsForExternalTool(doc, 'comfy_external')
    const parsed = JSON.parse(batchJson) as {
      title: string
      formatId: string
      cuts: Array<{
        cut: string
        aspectRatio: string
        positivePrompt: string
        negativePrompt: string
        fps: number
        refs: Array<{ title: string }>
      }>
    }
    expect(parsed.title).toBe('Comfy Test')
    expect(parsed.formatId).toBe('film')
    expect(parsed.cuts).toHaveLength(1)
    expect(parsed.cuts[0].aspectRatio).toBe('16:9')
    expect(parsed.cuts[0].positivePrompt).toContain('35mm film grain')
    expect(parsed.cuts[0].negativePrompt).toBe('text')
    expect(parsed.cuts[0].fps).toBe(24)
    expect(parsed.cuts[0].refs.map((r) => r.title)).toContain('Hero')
  })

  it('matches common cut filenames to zero-based cut indices', () => {
    expect(matchFilenameToCutIndex('CUT_001.png', 5)).toBe(0)
    expect(matchFilenameToCutIndex('scene-03_final.jpg', 5)).toBe(2)
    expect(matchFilenameToCutIndex('02_alley.webp', 5)).toBe(1)
    expect(matchFilenameToCutIndex('CUT_010.png', 3)).toBeNull()
    expect(matchFilenameToCutIndex('random.png', 3)).toBeNull()
  })
})
