import { describe, expect, it } from 'vitest'
import {
  AI_VIDEO_ENGINE_ORDER,
  compileUniversalAiVideoManifest,
  formatAllCutsForExternalTool,
  formatCutForExternalTool,
  groupCutsIntoMultiShotPasses,
  inferAiVideoEngineFromFilename,
  mapCameraMoveToHailuoBrackets,
  matchFilenameToCutIndex,
  resolveEngineAspectRatio,
  snapDurationForEngine,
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

  it('compiles native syntax for all 6 flagship AI video engines (Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo, Runway Gen-4.5, OpenAI Sora)', () => {
    const doc = createEmptyStoryboard('p_6engines', {
      title: 'Dawn Signal',
      preset: 'standard',
      defaultAspectRatio: '16:9',
      activeFormat: 'film',
      fps: 24,
      styleBible: {
        visualStyle: '35mm anamorphic blue-hour neon cinema',
        genre: 'Sci-Fi Noir',
        negativePrompt: 'watermark, extra fingers, text artifacts',
        continuityNotes: 'Mina wears olive parka throughout',
      },
      characterAnchors: [
        { id: 'c_mina', title: 'Mina', type: 'Character', summary: 'short dark bob, olive technical parka' },
      ],
    })

    doc.cuts = [
      createEmptyCut(0, {
        id: 'cut_1',
        narrative: {
          act: 'intro',
          action: 'Mina stands at the wet rooftop railing watching the skyline.',
          dialogue: 'Answer this time.',
          narration: '05:12 AM.',
          sfx: 'Pre-dawn wind',
          speaker: 'Mina',
        },
        direction: { shotSize: 'EWS', cameraAngle: 'High', cameraMove: 'Push In', durationMs: 3200 },
      }),
      createEmptyCut(1, {
        id: 'cut_2',
        narrative: {
          act: 'tension',
          action: 'She pulls the brass flare pin as golden sparks erupt.',
          dialogue: '',
          narration: '',
          sfx: 'Flare hiss—',
        },
        direction: { shotSize: 'CU', cameraAngle: 'Low', cameraMove: 'Orbit Left', durationMs: 4000 },
      }),
      createEmptyCut(2, {
        id: 'cut_3',
        narrative: {
          act: 'climax',
          action: 'A dark orbital ship breaks through the golden clouds.',
          dialogue: '',
          narration: 'Signal received.',
          sfx: 'Deep sub-bass rumble',
        },
        direction: { shotSize: 'WS', cameraAngle: 'Eye', cameraMove: 'Pull Out', durationMs: 4500 },
      }),
    ]

    const baseOpts = {
      defaultAspectRatio: doc.defaultAspectRatio,
      formatId: 'film' as const,
      styleBible: doc.styleBible,
      characterAnchors: doc.characterAnchors,
      mode: 'paste_ready' as const,
    }

    // 1. Google Veo 3.1: 5-part cinema + synchronized audio/dialogue/VO
    const veoPaste = formatCutForExternalTool(doc.cuts[0], 0, 'veo_video', baseOpts)
    expect(veoPaste).toContain('Extreme wide establishing shot')
    expect(veoPaste).toContain('Audio:')
    expect(veoPaste).toContain('Mina says "Answer this time."')
    expect(veoPaste).toContain('Pre-dawn wind')
    expect(veoPaste).not.toContain('[CUT_001]')

    // 2. Kling 3.0: @Element refs + Multi-Shot AI Director packing (3 cuts = 11.7s <= 15s -> 1 pass)
    const klingPaste = formatCutForExternalTool(doc.cuts[0], 0, 'kling_video', baseOpts)
    expect(klingPaste).toContain('@Element1 Mina')
    const klingPasses = groupCutsIntoMultiShotPasses(doc, 'kling_video', { formatId: 'film' })
    expect(klingPasses).toHaveLength(1)
    expect(klingPasses[0].cutIndices).toEqual([0, 1, 2])
    expect(klingPasses[0].snappedDurationSec).toBe(15)
    expect(klingPasses[0].prompt).toContain('KLING 3.0 MULTI-SHOT PASS 1')
    expect(klingPasses[0].prompt).toContain('Shot 1 [0.0s-3.2s]')
    expect(klingPasses[0].prompt).toContain('Shot 3 [7.2s-11.7s]')

    // 3. Seedance 2.5: @Image multimodal ref + extended sequence
    const seedancePaste = formatCutForExternalTool(doc.cuts[0], 0, 'seedance_video', baseOpts)
    expect(seedancePaste).toContain('@Image1 (Mina')
    expect(seedancePaste).toContain('Synchronized audio:')
    const seedanceMulti = formatAllCutsForExternalTool(doc, 'seedance_video', {
      formatId: 'film',
      mode: 'multishot',
    })
    expect(seedanceMulti).toContain('SEEDANCE 2.5 EXTENDED SEQUENCE 1')
    expect(seedanceMulti).toContain('@Keyframe1=keyframes/CUT_001.png')

    // 4. Hailuo (MiniMax): Official [Camera] bracket strictly at start of prompt
    const hailuoPaste = formatCutForExternalTool(doc.cuts[0], 0, 'hailuo_video', baseOpts)
    expect(hailuoPaste.startsWith('[Push in] ')).toBe(true)
    const hailuoCut2 = formatCutForExternalTool(doc.cuts[1], 1, 'hailuo_video', baseOpts)
    expect(hailuoCut2.startsWith('[Orbit left] ')).toBe(true)
    expect(mapCameraMoveToHailuoBrackets('Slide Left')).toBe('[Truck left]')
    expect(mapCameraMoveToHailuoBrackets('Handheld')).toBe('[Shake]')
    expect(mapCameraMoveToHailuoBrackets('Static')).toBe('[Static shot]')

    // 5. Runway Gen-4.5: Positive-only DP motion phrasing — NEVER emits Negative prompt text
    const runwayPaste = formatCutForExternalTool(doc.cuts[0], 0, 'runway_video', baseOpts)
    const runwayStructured = formatCutForExternalTool(doc.cuts[0], 0, 'runway_video', {
      ...baseOpts,
      mode: 'structured',
    })
    expect(runwayPaste).toContain('Extreme wide establishing shot')
    expect(runwayPaste).not.toContain('watermark')
    expect(runwayStructured).not.toContain('Negative:')
    expect(runwayStructured).not.toContain('watermark')

    // 6. OpenAI Sora: World-sim prose + Storyboard multi-card timeline
    const soraPaste = formatCutForExternalTool(doc.cuts[0], 0, 'sora_video', baseOpts)
    expect(soraPaste).toContain('Continuous cinematic shot')
    expect(soraPaste).toContain('Action progression:')
    const soraMulti = formatAllCutsForExternalTool(doc, 'sora_video', {
      formatId: 'film',
      mode: 'multishot',
    })
    expect(soraMulti).toContain('OPENAI SORA STORYBOARD 1')
    expect(soraMulti).toContain('[0.0s] Card 1 (CUT_001')
    expect(soraMulti).toContain('[7.2s] Card 3 (CUT_003')

    // Universal manifest & compatibility diagnostics across all 6 engines
    for (const engineId of AI_VIDEO_ENGINE_ORDER) {
      const manifest = compileUniversalAiVideoManifest(doc, engineId, { formatId: 'film' })
      expect(manifest.spec).toBe('auf-ai-video-pack/1.0')
      expect(manifest.cuts).toHaveLength(3)
      expect(manifest.cuts[0].keyframes.startFrame).toBe('keyframes/CUT_001.png')
      expect(manifest.cuts[0].keyframes.endFrame).toBe('keyframes/CUT_002.png')
      expect(manifest.cuts[2].keyframes.endFrame).toBeNull()
    }

    // Duration snapping & aspect ratio adaptation
    expect(snapDurationForEngine(2500, 'veo_video')).toEqual({
      requestedSec: 2.5,
      snappedSec: 4,
      needsExtension: false,
    })
    expect(snapDurationForEngine(11000, 'veo_video').needsExtension).toBe(true)
    expect(resolveEngineAspectRatio('webtoon', 'veo_video')).toEqual({
      requested: 'webtoon',
      resolved: '9:16',
      adapted: true,
    })

    // Filename engine inference for dropped video takes
    expect(inferAiVideoEngineFromFilename('veo3_CUT_001.mp4')).toBe('veo_video')
    expect(inferAiVideoEngineFromFilename('kling3_shot02.mp4')).toBe('kling_video')
    expect(inferAiVideoEngineFromFilename('seedance_25_scene3.webm')).toBe('seedance_video')
    expect(inferAiVideoEngineFromFilename('minimax_hailuo_01.mp4')).toBe('hailuo_video')
    expect(inferAiVideoEngineFromFilename('runway_gen45_cut04.mp4')).toBe('runway_video')
    expect(inferAiVideoEngineFromFilename('sora2_clip01.mp4')).toBe('sora_video')
    expect(inferAiVideoEngineFromFilename('CUT_001.mp4')).toBeNull()
  })
})
