import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LOCAL_AI_SETTINGS,
  isProviderConfigured,
} from '@/adapters/aiSettingsStore'
import {
  generateWithFalByok,
  generateWithGeminiByok,
  generateWithOpenAiCompatibleByok,
} from '@/adapters/byokAiAdapter'
import { checkComfyConnection, generateCutViaComfyUI } from '@/adapters/comfyuiBridge'
import {
  CommunityHubStore,
  collectInstalledStamps,
  collectInstalledTemplates,
  type CommunityHubKvBackend,
} from '@/adapters/communityHubStore'
import {
  buildGenerationRequestForCut,
  mapAspectRatioToFalSize,
  mapAspectRatioToOpenAiSize,
} from '@/core/aiGeneration'
import {
  BUILT_IN_COMMUNITY_CATALOG,
  COMMUNITY_PACK_SPEC,
  createTemplatePackFromDocument,
  instantiateCommunityTemplate,
  normalizeCommunityPackUrl,
  parseCommunityPackJson,
  scaleStampStrokesToViewBox,
} from '@/core/communityHub'
import { injectPngTextChunk } from '@/core/pngMeta'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

function makeTinyPngBytes(): Uint8Array {
  return Uint8Array.from(Buffer.from(TINY_PNG_BASE64, 'base64'))
}

function createMemoryHubKv(): CommunityHubKvBackend {
  const map = new Map<string, unknown>()
  return {
    async get<T>(key: string) {
      return map.get(key) as T | undefined
    },
    async set<T>(key: string, value: T) {
      map.set(key, value)
    },
  }
}

describe('Phase 3: BYOK AI Generation, Local ComfyUI Bridge & Community Hub', () => {
  it('compiles cut generation request with Style Bible, character anchors, framing & aspect ratio', () => {
    const doc = {
      ...createEmptyStoryboard('sb_ai', {
        title: 'Neon Signal',
        activeFormat: 'film',
        defaultAspectRatio: '16:9',
        styleBible: {
          visualStyle: '35mm anamorphic cyberpunk watercolor',
          negativePrompt: 'blurry, watermark',
          genre: 'Noir Sci-Fi',
        },
        characterAnchors: [
          { id: 'ref_1', type: 'Character', title: 'Mina', summary: 'Olive parka, dark bob hair' },
        ],
      }),
      cuts: [
        createEmptyCut(0, {
          direction: { shotSize: 'CU', cameraAngle: 'Low', durationMs: 3000, aspectRatio: '16:9' },
          narrative: {
            act: 'intro',
            action: 'Mina raises a brass signal flare on a rainy rooftop.',
            dialogue: '',
            narration: '',
            sfx: '',
            caption: '',
          },
        }),
      ],
    }

    const req = buildGenerationRequestForCut(doc, doc.cuts[0].id, { seed: 424242 })
    expect(req).not.toBeNull()
    expect(req?.cutCode).toBe('CUT_001')
    expect(req?.aspectRatioLabel).toBe('16:9')
    expect(req?.width).toBe(1280)
    expect(req?.height).toBe(720)
    expect(req?.seed).toBe(424242)
    expect(req?.positivePrompt).toContain('35mm anamorphic cyberpunk watercolor')
    expect(req?.positivePrompt).toContain('Mina')
    expect(req?.negativePrompt).toContain('watermark')
    expect(mapAspectRatioToOpenAiSize('16:9')).toBe('1536x1024')
    expect(mapAspectRatioToOpenAiSize('webtoon')).toBe('1024x1536')
    expect(mapAspectRatioToFalSize('9:16')).toBe('portrait_16_9')
  })

  it('generates takes via BYOK Gemini, OpenAI, and Fal (image & video) with C2PA provenance', async () => {
    const doc = {
      ...createEmptyStoryboard('sb_byok', {
        title: 'BYOK Test',
      }),
      cuts: [createEmptyCut(0, { narrative: { act: 'intro', action: 'Rainy neon street', dialogue: '', narration: '', sfx: '', caption: '' } })],
    }
    const req = buildGenerationRequestForCut(doc, doc.cuts[0].id, { seed: 777 })!

    // 1) Gemini multimodal inlineData
    const geminiFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ inlineData: { mimeType: 'image/png', data: TINY_PNG_BASE64 } }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    const gemRes = await generateWithGeminiByok(
      req,
      { apiKey: 'AIza-test-key', model: 'gemini-2.5-flash-image' },
      { fetchImpl: geminiFetch },
    )
    expect(gemRes.kind).toBe('image')
    expect(gemRes.source).toBe('cloud_ai')
    expect(gemRes.adapterId).toBe('gemini_image')
    expect(gemRes.provenance.generator).toBe('gemini/gemini-2.5-flash-image')
    expect(gemRes.provenance.c2paDigitalSourceType).toBe('trainedAlgorithmicMedia')
    expect(gemRes.blob.size).toBeGreaterThan(20)

    // 2) OpenAI b64_json
    const openaiFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ data: [{ b64_json: TINY_PNG_BASE64 }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    const oaiRes = await generateWithOpenAiCompatibleByok(
      req,
      { apiKey: 'sk-test', model: 'gpt-image-1', baseUrl: 'https://api.openai.com/v1' },
      'openai_image',
      { fetchImpl: openaiFetch },
    )
    expect(oaiRes.kind).toBe('image')
    expect(oaiRes.provenance.generator).toBe('openai/gpt-image-1')

    // 3) Fal.ai video response
    const falFetch: typeof fetch = async (input) => {
      const url = String(input)
      if (url.includes('fal.run')) {
        return new Response(
          JSON.stringify({
            video: { url: 'https://cdn.example.com/clip.mp4', content_type: 'video/mp4' },
            seed: 9991,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(new Uint8Array([0, 0, 0, 24]), {
        status: 200,
        headers: { 'Content-Type': 'video/mp4' },
      })
    }
    const falRes = await generateWithFalByok(
      req,
      { apiKey: 'fal-key', model: 'fal-ai/kling-video/v2/master/text-to-video' },
      { fetchImpl: falFetch },
    )
    expect(falRes.kind).toBe('video')
    expect(falRes.seed).toBe(9991)
    expect(falRes.provenance.generator).toContain('fal/')

    // Provider readiness helper
    expect(isProviderConfigured(DEFAULT_LOCAL_AI_SETTINGS, 'gemini_image')).toBe(false)
    expect(isProviderConfigured(DEFAULT_LOCAL_AI_SETTINGS, 'comfyui_local')).toBe(true)
  })

  it('connects to local ComfyUI, queues a cut workflow, and extracts embedded PNG C2PA provenance', async () => {
    const comfyPromptGraph = {
      '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'animagineXL_v31.safetensors' } },
      '2': { class_type: 'CLIPTextEncode', inputs: { text: 'cyberpunk alley hero shot' } },
      '3': { class_type: 'CLIPTextEncode', inputs: { text: 'lowres, bad anatomy' } },
      '5': {
        class_type: 'KSampler',
        inputs: {
          seed: 77742,
          steps: 28,
          cfg: 7.0,
          sampler_name: 'dpmpp_2m',
          positive: ['2', 0],
          negative: ['3', 0],
        },
      },
    }
    const comfyPng = injectPngTextChunk(
      makeTinyPngBytes(),
      'prompt',
      JSON.stringify(comfyPromptGraph),
    )

    let pollCount = 0
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input)
      if (url.endsWith('/system_stats')) {
        return new Response(JSON.stringify({ system: { comfyui_version: '0.3.26' } }), { status: 200 })
      }
      if (url.includes('/object_info/CheckpointLoaderSimple')) {
        return new Response(
          JSON.stringify({
            CheckpointLoaderSimple: {
              input: { required: { ckpt_name: [['animagineXL_v31.safetensors', 'flux_dev.safetensors']] } },
            },
          }),
          { status: 200 },
        )
      }
      if (url.endsWith('/prompt')) {
        return new Response(JSON.stringify({ prompt_id: 'pid_local_123' }), { status: 200 })
      }
      if (url.includes('/history/pid_local_123')) {
        pollCount += 1
        if (pollCount < 2) {
          return new Response(JSON.stringify({}), { status: 200 })
        }
        return new Response(
          JSON.stringify({
            pid_local_123: {
              status: { completed: true, status_str: 'success' },
              outputs: {
                '7': {
                  images: [{ filename: 'CUT_001_00001_.png', subfolder: '', type: 'output' }],
                },
              },
            },
          }),
          { status: 200 },
        )
      }
      if (url.includes('/view?')) {
        return new Response(comfyPng, { status: 200, headers: { 'Content-Type': 'image/png' } })
      }
      return new Response('Not found', { status: 404 })
    }

    const status = await checkComfyConnection('http://127.0.0.1:8188', mockFetch)
    expect(status.online).toBe(true)
    expect(status.comfyVersion).toBe('0.3.26')
    expect(status.checkpoints).toContain('animagineXL_v31.safetensors')

    const doc = {
      ...createEmptyStoryboard('sb_comfy', {
        title: 'Comfy Local Test',
      }),
      cuts: [createEmptyCut(0, { narrative: { act: 'intro', action: 'Cyberpunk alley', dialogue: '', narration: '', sfx: '', caption: '' } })],
    }
    const req = buildGenerationRequestForCut(doc, doc.cuts[0].id, { seed: 100001 })!
    const result = await generateCutViaComfyUI(
      doc,
      req,
      {
        baseUrl: 'http://127.0.0.1:8188',
        preset: 't2i_sdxl',
        checkpoint: 'animagineXL_v31.safetensors',
        customTemplateJson: '',
      },
      { fetchImpl: mockFetch, pollIntervalMs: 5, maxPollAttempts: 5 },
    )

    expect(result.source).toBe('local_ai')
    expect(result.adapterId).toBe('comfyui_local')
    expect(result.seed).toBe(77742)
    expect(result.promptUsed).toBe('cyberpunk alley hero shot')
    expect(result.provenance.generator).toBe('comfyui/animagineXL_v31.safetensors')
    expect(result.provenance.c2paDigitalSourceType).toBe('trainedAlgorithmicMedia')
  })

  it('normalizes GitHub pack URLs, scales community stamps, instantiates templates, and persists CommunityHubStore', async () => {
    expect(
      normalizeCommunityPackUrl('https://github.com/frameiea/packs/blob/main/stamps/action.json'),
    ).toBe('https://raw.githubusercontent.com/frameiea/packs/main/stamps/action.json')

    const actionPack = BUILT_IN_COMMUNITY_CATALOG.find((p) => p.id === 'pack_action_dynamics')!
    expect(actionPack.stamps?.length).toBe(4)

    // Scale a 1000x1000 community stamp into a 16:9 viewBox (800x450)
    const scaled = scaleStampStrokesToViewBox(
      actionPack.stamps![0].strokes,
      actionPack.stamps![0].viewBox,
      '0 0 800 450',
      '#2563eb',
    )
    expect(scaled.length).toBe(actionPack.stamps![0].strokes.length)
    expect(scaled[0].color).toBe('#2563eb')
    expect(scaled[0].id).not.toBe(actionPack.stamps![0].strokes[0].id)

    // CommunityHubStore install / URL install / export round-trip
    const store = new CommunityHubStore(createMemoryHubKv())
    await store.installPack(actionPack)
    const templatePack = BUILT_IN_COMMUNITY_CATALOG.find((p) => p.id === 'pack_genre_templates')!
    await store.installPack(templatePack)

    const installed = await store.listInstalledPacks()
    expect(collectInstalledStamps(installed).length).toBe(4)
    expect(collectInstalledTemplates(installed).length).toBe(3)

    // Instantiate a template -> fresh IDs
    const tpl = collectInstalledTemplates(installed)[0]
    const instDoc = instantiateCommunityTemplate(tpl)
    expect(instDoc.id).not.toBe(tpl.document.id)
    expect(instDoc.cuts.length).toBe(5)

    // Export current board as a clean community template pack & parse back via JSON
    const exportedPack = createTemplatePackFromDocument(instDoc, { author: 'Tester' })
    expect(exportedPack.spec).toBe(COMMUNITY_PACK_SPEC)
    const parsedBack = parseCommunityPackJson(JSON.stringify(exportedPack))
    expect(parsedBack.kind).toBe('template_pack')
    expect(parsedBack.templates?.[0].document.cuts.length).toBe(5)
  })
})
