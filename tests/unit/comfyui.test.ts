import { describe, expect, it } from 'vitest'
import {
  compileComfyWorkflowBatch,
  extractComfyMetadataFromPngBytes,
} from '@/core/adapters/comfyui'
import { injectPngTextChunk } from '@/core/pngMeta'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'

const TINY_PNG_BYTES = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
  0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 248, 207, 192, 80, 15, 0, 4,
  133, 1, 128, 132, 169, 140, 33, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
])

describe('ComfyUI Production Adapter (PNG metadata extractor + FLF2V & custom template compiler)', () => {
  it('extracts positive/negative prompts, seed, steps, cfg, sampler, model, and C2PA provenance from ComfyUI PNG chunks', () => {
    const comfyPromptGraph = {
      '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'flux1-dev.safetensors' } },
      '2': { class_type: 'CLIPTextEncode', inputs: { text: 'neon alley rain detective, 35mm film' } },
      '3': { class_type: 'CLIPTextEncode', inputs: { text: 'blurry, watermark, extra fingers' } },
      '5': {
        class_type: 'KSampler',
        inputs: {
          seed: 987654321,
          steps: 28,
          cfg: 5.5,
          sampler_name: 'dpmpp_2m',
          scheduler: 'karras',
          positive: ['2', 0],
          negative: ['3', 0],
        },
      },
    }

    const withPrompt = injectPngTextChunk(TINY_PNG_BYTES, 'prompt', JSON.stringify(comfyPromptGraph))
    const withWorkflow = injectPngTextChunk(withPrompt, 'workflow', JSON.stringify({ nodes: [] }))

    const extracted = extractComfyMetadataFromPngBytes(withWorkflow)
    expect(extracted).not.toBeNull()
    expect(extracted?.positivePrompt).toBe('neon alley rain detective, 35mm film')
    expect(extracted?.negativePrompt).toBe('blurry, watermark, extra fingers')
    expect(extracted?.seed).toBe(987654321)
    expect(extracted?.steps).toBe(28)
    expect(extracted?.cfg).toBe(5.5)
    expect(extracted?.sampler).toBe('dpmpp_2m')
    expect(extracted?.model).toBe('flux1-dev.safetensors')
    expect(extracted?.provenance.origin).toBe('ai_generated')
    expect(extracted?.provenance.c2paDigitalSourceType).toBe('trainedAlgorithmicMedia')

    // Plain PNG without ComfyUI chunks returns null
    expect(extractComfyMetadataFromPngBytes(TINY_PNG_BYTES)).toBeNull()
  })

  it('compiles FLF2V continuity chains and injects custom ComfyUI JSON templates safely', () => {
    const doc = createEmptyStoryboard('proj_comfy', {
      title: 'AI Sci-Fi Short',
      preset: 'shorts',
      fps: 24,
      defaultAspectRatio: '9:16',
      activeFormat: 'shorts',
      styleBible: { visualStyle: 'cyberpunk anime', negativePrompt: 'watermark' },
    })
    doc.cuts = [
      createEmptyCut(0, {
        id: 'cut_01',
        direction: { shotSize: 'CU', durationMs: 2000 },
        narrative: { action: 'Hero looks up into the rain.' },
      }),
      createEmptyCut(1, {
        id: 'cut_02',
        direction: { shotSize: 'WS', durationMs: 3000 },
        narrative: { action: 'Drone flies overhead.' },
      }),
    ]

    const flf2v = compileComfyWorkflowBatch(doc, { formatId: 'shorts', preset: 'flf2v_video' })
    expect(flf2v.ok).toBe(true)
    expect(flf2v.output.jobs).toHaveLength(2)
    expect(flf2v.output.jobs[0].width).toBe(720)
    expect(flf2v.output.jobs[0].height).toBe(1280)
    expect(flf2v.output.jobs[0].frames).toBe(48)
    expect(flf2v.output.jobs[0].continuity.firstFrameRef).toBeNull()
    expect(flf2v.output.jobs[0].continuity.lastFrameRef).toBe('cache/CUT_001_last_frame.png')
    expect(flf2v.output.jobs[1].continuity.prevCutId).toBe('cut_01')
    expect(flf2v.output.jobs[1].continuity.firstFrameRef).toBe('cache/CUT_001_last_frame.png')

    // Custom template slot injection preserves numeric types for exact `{{seed}}` / `{{frames}}` tokens
    const customTemplate = JSON.stringify({
      '10': {
        class_type: 'CustomPromptNode',
        inputs: {
          prompt: 'PREFIX: {{positive_prompt}}',
          neg: '{{negative_prompt}}',
          seed: '{{seed}}',
          frames: '{{frames}}',
          prev: '{{first_frame}}',
        },
      },
    })
    const custom = compileComfyWorkflowBatch(doc, {
      formatId: 'shorts',
      preset: 'custom_template',
      baseSeed: 5000,
      customTemplateJson: customTemplate,
    })
    const node10 = custom.output.jobs[1].promptGraph['10'] as { inputs: Record<string, unknown> }
    expect(String(node10.inputs.prompt)).toContain('Drone flies overhead.')
    expect(node10.inputs.neg).toBe('watermark')
    expect(node10.inputs.seed).toBe(5001)
    expect(node10.inputs.frames).toBe(72)
    expect(node10.inputs.prev).toBe('cache/CUT_001_last_frame.png')
  })
})
