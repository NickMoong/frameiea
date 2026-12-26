/**
 * ComfyUI Production Adapter for AUF v3:
 * 1. Native ComfyUI PNG Metadata Extractor (`extractComfyMetadataFromPngBytes`):
 *    Parses ComfyUI's `prompt` (execution API graph) and `workflow` PNG `tEXt` chunks,
 *    extracting positive/negative prompts, seed, steps, CFG, sampler, model checkpoint,
 *    and C2PA-aligned provenance automatically when a user drops a ComfyUI PNG onto a cut!
 * 2. ComfyUI API Workflow Template Injector + FLF2V Continuity Compiler (`compileComfyWorkflowBatch`):
 *    Generates runnable ComfyUI API JSON graphs per cut (Text-to-Image SDXL/Flux, First-Last-Frame
 *    Video FLF2V Wan/LTX with inter-cut continuity pointers, or custom user workflow templates).
 *
 * Zero DOM dependencies — 100% pure TypeScript.
 */
import type {
  AdapterExportResult,
  AdapterFormatDescriptor,
} from '@/core/adapters/types'
import { inferFormatFromDoc, projectStoryForFormat } from '@/core/formats'
import { formatCutForExternalTool } from '@/core/handoff'
import { extractPngTextChunk, isPngBytes } from '@/core/pngMeta'
import { msToFrames } from '@/core/time'
import type {
  AufAssetProvenance,
  FrameieaFormatId,
  StoryboardAspectRatio,
  StoryboardDocument,
} from '@/types/storyboard'

export const COMFYUI_ADAPTER_DESCRIPTOR: AdapterFormatDescriptor = {
  id: 'comfyui',
  name: 'ComfyUI Workflow & FLF2V (.json)',
  extensions: ['.json'],
  supportsImport: false,
  supportsExport: true,
  supportsConform: false,
  compatibleApps: ['ComfyUI', 'Wan 2.1 / 2.2', 'LTX-Video', 'Flux / SDXL Pipelines'],
}

export interface ComfyPngMetadata {
  positivePrompt?: string
  negativePrompt?: string
  seed?: number
  steps?: number
  cfg?: number
  sampler?: string
  scheduler?: string
  model?: string
  hasPromptGraph: boolean
  hasWorkflowGraph: boolean
  provenance: AufAssetProvenance
}

type ComfyPromptNode = {
  class_type?: string
  inputs?: Record<string, unknown>
}

function resolveLinkedText(
  graph: Record<string, ComfyPromptNode>,
  ref: unknown,
  depth = 0,
): string | undefined {
  if (depth > 5) return undefined
  if (typeof ref === 'string') return ref.trim() || undefined
  if (!Array.isArray(ref) || ref.length < 1) return undefined
  const nodeId = String(ref[0])
  const node = graph[nodeId]
  if (!node?.inputs) return undefined

  for (const key of ['text', 'clip_l', 't5xxl', 'prompt', 'string', 'positive']) {
    const val = node.inputs[key]
    if (typeof val === 'string' && val.trim()) return val.trim()
    if (Array.isArray(val)) {
      const nested = resolveLinkedText(graph, val, depth + 1)
      if (nested) return nested
    }
  }
  return undefined
}

/**
 * Extracts ComfyUI generation parameters & C2PA-aligned provenance from raw PNG bytes.
 * Returns `null` if the PNG does not carry ComfyUI `prompt` or `workflow` chunks.
 */
export function extractComfyMetadataFromPngBytes(pngBytes: Uint8Array): ComfyPngMetadata | null {
  if (!isPngBytes(pngBytes)) return null

  const promptRaw = extractPngTextChunk(pngBytes, 'prompt')
  const workflowRaw = extractPngTextChunk(pngBytes, 'workflow')
  if (!promptRaw && !workflowRaw) return null

  let positivePrompt: string | undefined
  let negativePrompt: string | undefined
  let seed: number | undefined
  let steps: number | undefined
  let cfg: number | undefined
  let sampler: string | undefined
  let scheduler: string | undefined
  let model: string | undefined
  let hasPromptGraph = false

  if (promptRaw) {
    try {
      const graph = JSON.parse(promptRaw) as Record<string, ComfyPromptNode>
      if (graph && typeof graph === 'object' && !Array.isArray(graph)) {
        hasPromptGraph = true
        const nodes = Object.values(graph)

        // 1. Inspect samplers first so positive/negative links resolve unambiguously
        for (const node of nodes) {
          const ct = String(node.class_type ?? '')
          const inputs = node.inputs ?? {}
          if (/sampler/i.test(ct)) {
            if (seed === undefined) {
              const s = inputs.seed ?? inputs.noise_seed
              if (typeof s === 'number' && Number.isFinite(s)) seed = s
            }
            if (steps === undefined && typeof inputs.steps === 'number') steps = inputs.steps
            if (cfg === undefined && typeof inputs.cfg === 'number') cfg = inputs.cfg
            if (!sampler && typeof inputs.sampler_name === 'string') sampler = inputs.sampler_name
            if (!scheduler && typeof inputs.scheduler === 'string') scheduler = inputs.scheduler
            if (!positivePrompt && inputs.positive !== undefined) {
              positivePrompt = resolveLinkedText(graph, inputs.positive)
            }
            if (!negativePrompt && inputs.negative !== undefined) {
              negativePrompt = resolveLinkedText(graph, inputs.negative)
            }
          }
          if (!model && /(CheckpointLoader|UNETLoader|DiffusionModelLoader|ModelLoader)/i.test(ct)) {
            const name = inputs.ckpt_name ?? inputs.unet_name ?? inputs.model_name
            if (typeof name === 'string' && name.trim()) model = name.trim()
          }
        }

        // 2. Fallback scan of CLIPTextEncode nodes if sampler links weren't standard
        if (!positivePrompt) {
          const textNodes = nodes.filter(
            (n) => /CLIPTextEncode|TextEncode/i.test(String(n.class_type ?? '')) && typeof n.inputs?.text === 'string',
          )
          if (textNodes[0]?.inputs?.text) {
            positivePrompt = String(textNodes[0].inputs.text).trim() || undefined
          }
          if (!negativePrompt && textNodes[1]?.inputs?.text) {
            negativePrompt = String(textNodes[1].inputs.text).trim() || undefined
          }
        }
      }
    } catch {
      // Ignore malformed prompt JSON
    }
  }

  let hasWorkflowGraph = false
  if (workflowRaw) {
    try {
      const wf = JSON.parse(workflowRaw)
      if (wf && typeof wf === 'object') hasWorkflowGraph = true
    } catch {
      // ignore
    }
  }

  if (!hasPromptGraph && !hasWorkflowGraph) return null

  return {
    ...(positivePrompt ? { positivePrompt } : {}),
    ...(negativePrompt ? { negativePrompt } : {}),
    ...(seed !== undefined ? { seed } : {}),
    ...(steps !== undefined ? { steps } : {}),
    ...(cfg !== undefined ? { cfg } : {}),
    ...(sampler ? { sampler } : {}),
    ...(scheduler ? { scheduler } : {}),
    ...(model ? { model } : {}),
    hasPromptGraph,
    hasWorkflowGraph,
    provenance: {
      origin: 'ai_generated',
      generator: model ? `comfyui/${model}` : 'comfyui',
      c2paDigitalSourceType: 'trainedAlgorithmicMedia',
      ...(positivePrompt ? { promptUsed: positivePrompt } : {}),
      ...(negativePrompt ? { negativeUsed: negativePrompt } : {}),
      ...(seed !== undefined ? { seed } : {}),
      createdAt: Date.now(),
    },
  }
}

export type ComfyWorkflowPreset = 't2i_sdxl' | 'flf2v_video' | 'custom_template'

export interface CompileComfyWorkflowOptions {
  formatId?: FrameieaFormatId
  preset?: ComfyWorkflowPreset
  baseSeed?: number
  checkpoint?: string
  /** Optional user ComfyUI API JSON template using `{{positive_prompt}}`, `{{negative_prompt}}`, `{{seed}}`, `{{width}}`, `{{height}}`, `{{frames}}`, `{{first_frame}}`, `{{last_frame}}`, `{{cut_code}}`. */
  customTemplateJson?: string
}

export interface ComfyCutWorkflowJob {
  cutId: string
  cutCode: string
  formatId: FrameieaFormatId
  width: number
  height: number
  fps: number
  frames: number
  seed: number
  positivePrompt: string
  negativePrompt: string
  continuity: {
    prevCutId: string | null
    nextCutId: string | null
    firstFrameRef: string | null
    lastFrameRef: string
  }
  promptGraph: Record<string, unknown>
}

export interface ComfyWorkflowBatch {
  spec: 'auf-comfyui-batch/1.0'
  aufFormatVersion: 3
  title: string
  preset: ComfyWorkflowPreset
  formatId: FrameieaFormatId
  fps: number
  jobs: ComfyCutWorkflowJob[]
}

const ASPECT_DIMENSIONS: Record<StoryboardAspectRatio, { width: number; height: number }> = {
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '1:1': { width: 1024, height: 1024 },
  '4:3': { width: 1024, height: 768 },
  webtoon: { width: 832, height: 1104 },
}

function buildDefaultT2iGraph(params: {
  checkpoint: string
  positivePrompt: string
  negativePrompt: string
  width: number
  height: number
  seed: number
  cutCode: string
}): Record<string, unknown> {
  return {
    '1': {
      class_type: 'CheckpointLoaderSimple',
      inputs: { ckpt_name: params.checkpoint },
    },
    '2': {
      class_type: 'CLIPTextEncode',
      inputs: { text: params.positivePrompt, clip: ['1', 1] },
    },
    '3': {
      class_type: 'CLIPTextEncode',
      inputs: { text: params.negativePrompt, clip: ['1', 1] },
    },
    '4': {
      class_type: 'EmptyLatentImage',
      inputs: { width: params.width, height: params.height, batch_size: 1 },
    },
    '5': {
      class_type: 'KSampler',
      inputs: {
        seed: params.seed,
        steps: 25,
        cfg: 6.5,
        sampler_name: 'euler',
        scheduler: 'normal',
        denoise: 1,
        model: ['1', 0],
        positive: ['2', 0],
        negative: ['3', 0],
        latent_image: ['4', 0],
      },
    },
    '6': {
      class_type: 'VAEDecode',
      inputs: { samples: ['5', 0], vae: ['1', 2] },
    },
    '7': {
      class_type: 'SaveImage',
      inputs: { filename_prefix: params.cutCode, images: ['6', 0] },
    },
  }
}

function buildFlf2vGraph(params: {
  checkpoint: string
  positivePrompt: string
  negativePrompt: string
  width: number
  height: number
  fps: number
  frames: number
  seed: number
  cutCode: string
  firstFrameRef: string | null
  lastFrameRef: string
}): Record<string, unknown> {
  return {
    '1': {
      class_type: 'UNETLoader',
      inputs: { unet_name: params.checkpoint, weight_dtype: 'fp8_e4m3fn' },
    },
    '2': {
      class_type: 'CLIPTextEncode',
      inputs: { text: params.positivePrompt },
    },
    '3': {
      class_type: 'CLIPTextEncode',
      inputs: { text: params.negativePrompt },
    },
    '4': {
      class_type: 'FrameieaFLF2VConditioning',
      inputs: {
        width: params.width,
        height: params.height,
        length: params.frames,
        fps: params.fps,
        first_frame: params.firstFrameRef ?? '',
        last_frame_output: params.lastFrameRef,
        positive: ['2', 0],
        negative: ['3', 0],
      },
    },
    '5': {
      class_type: 'KSampler',
      inputs: {
        seed: params.seed,
        steps: 24,
        cfg: 6.0,
        sampler_name: 'uni_pc',
        scheduler: 'simple',
        denoise: 1,
        model: ['1', 0],
        positive: ['4', 0],
        negative: ['4', 1],
        latent_image: ['4', 2],
      },
    },
    '6': {
      class_type: 'VHS_VideoCombine',
      inputs: {
        frame_rate: params.fps,
        filename_prefix: params.cutCode,
        format: 'video/h264-mp4',
        images: ['5', 0],
      },
    },
  }
}

function injectTemplateSlots(
  node: unknown,
  slots: Record<string, string | number>,
): unknown {
  if (typeof node === 'string') {
    const exactMatch = node.match(/^\{\{([a-z0-9_]+)\}\}$/)
    if (exactMatch && exactMatch[1] in slots) {
      return slots[exactMatch[1]]
    }
    return node.replace(/\{\{([a-z0-9_]+)\}\}/g, (_m, key: string) =>
      key in slots ? String(slots[key]) : `{{${key}}}`,
    )
  }
  if (Array.isArray(node)) {
    return node.map((item) => injectTemplateSlots(item, slots))
  }
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(node)) {
      out[k] = injectTemplateSlots(v, slots)
    }
    return out
  }
  return node
}

/**
 * Compiles an AUF v3 storyboard into runnable ComfyUI API workflow jobs with
 * FLF2V (First-Last-Frame) continuity pointers and optional custom JSON template slot injection.
 */
export function compileComfyWorkflowBatch(
  doc: StoryboardDocument,
  opts: CompileComfyWorkflowOptions = {},
): AdapterExportResult<ComfyWorkflowBatch> {
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const preset = opts.preset ?? 'flf2v_video'
  const projection = projectStoryForFormat(doc, formatId)
  const baseSeed = opts.baseSeed ?? 100001
  const checkpoint =
    opts.checkpoint ?? (preset === 'flf2v_video' ? 'wan2.1_flf2v_720p_14B.safetensors' : 'sd_xl_base_1.0.safetensors')

  let parsedCustomTemplate: Record<string, unknown> | null = null
  if (preset === 'custom_template' && opts.customTemplateJson) {
    parsedCustomTemplate = JSON.parse(opts.customTemplateJson) as Record<string, unknown>
  }

  const jobs: ComfyCutWorkflowJob[] = doc.cuts.map((cut, idx) => {
    const view = projection.cuts[idx]
    const cutCode = `CUT_${String(idx + 1).padStart(3, '0')}`
    const ratio = view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio
    const { width, height } = ASPECT_DIMENSIONS[ratio] ?? ASPECT_DIMENSIONS['16:9']
    const durationMs = view?.effectiveDurationMs ?? projection.meta.defaultDurationMs
    const frames = Math.max(1, msToFrames(durationMs, doc.fps))
    const seed = cut.visuals.candidates[0]?.seed ?? baseSeed + idx

    const comfySummary = JSON.parse(
      formatCutForExternalTool(cut, idx, 'comfy_external', {
        defaultAspectRatio: doc.defaultAspectRatio,
        styleBible: doc.styleBible,
        characterAnchors: doc.characterAnchors,
        scenes: doc.scenes,
        formatId,
        fps: doc.fps,
      }),
    ) as { positivePrompt: string; negativePrompt?: string }

    const positivePrompt = comfySummary.positivePrompt
    const negativePrompt = comfySummary.negativePrompt ?? doc.styleBible?.negativePrompt ?? ''

    const prevCut = idx > 0 ? doc.cuts[idx - 1] : null
    const nextCut = idx < doc.cuts.length - 1 ? doc.cuts[idx + 1] : null
    const prevCode = idx > 0 ? `CUT_${String(idx).padStart(3, '0')}` : null
    const firstFrameRef = prevCode ? `cache/${prevCode}_last_frame.png` : null
    const lastFrameRef = `cache/${cutCode}_last_frame.png`

    let promptGraph: Record<string, unknown>
    if (parsedCustomTemplate) {
      promptGraph = injectTemplateSlots(parsedCustomTemplate, {
        positive_prompt: positivePrompt,
        negative_prompt: negativePrompt,
        seed,
        width,
        height,
        fps: doc.fps,
        frames,
        cut_code: cutCode,
        first_frame: firstFrameRef ?? '',
        last_frame: lastFrameRef,
      }) as Record<string, unknown>
    } else if (preset === 't2i_sdxl') {
      promptGraph = buildDefaultT2iGraph({
        checkpoint,
        positivePrompt,
        negativePrompt,
        width,
        height,
        seed,
        cutCode,
      })
    } else {
      promptGraph = buildFlf2vGraph({
        checkpoint,
        positivePrompt,
        negativePrompt,
        width,
        height,
        fps: doc.fps,
        frames,
        seed,
        cutCode,
        firstFrameRef,
        lastFrameRef,
      })
    }

    return {
      cutId: cut.id,
      cutCode,
      formatId,
      width,
      height,
      fps: doc.fps,
      frames,
      seed,
      positivePrompt,
      negativePrompt,
      continuity: {
        prevCutId: prevCut?.id ?? null,
        nextCutId: nextCut?.id ?? null,
        firstFrameRef,
        lastFrameRef,
      },
      promptGraph,
    }
  })

  return {
    ok: true,
    output: {
      spec: 'auf-comfyui-batch/1.0',
      aufFormatVersion: 3,
      title: doc.title,
      preset,
      formatId,
      fps: doc.fps,
      jobs,
    },
    mimeType: 'application/json;charset=utf-8',
    suggestedExtension: '.comfy.json',
    report: {
      adapterId: 'comfyui',
      targetLabel: COMFYUI_ADAPTER_DESCRIPTOR.name,
      direction: 'export',
      losslessFields: [
        'styleBible & characterAnchors -> positive/negative prompts',
        'direction.durationMs -> exact frame counts',
        'FLF2V firstFrameRef / lastFrameRef continuity chain',
      ],
      approximatedFields: ['aspectRatio -> standard diffusion resolutions'],
      droppedFields: ['visuals.overlays (speech bubbles)', 'visuals.sketch (use ControlNet template)'],
      diagnostics: [],
    },
  }
}
