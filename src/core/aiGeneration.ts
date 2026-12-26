/**
 * Pure AI generation request compiler & provenance helpers (100% DOM-free).
 * Compiles Frameiea's Style Bible, character anchors, cut direction, and narrative
 * into structured generation payloads for BYOK Cloud APIs and Local ComfyUI.
 */
import { inferFormatFromDoc, projectStoryForFormat } from '@/core/formats'
import { formatCutForExternalTool } from '@/core/handoff'
import type {
  AufAssetProvenance,
  FrameieaFormatId,
  StoryboardAspectRatio,
  StoryboardDocument,
} from '@/types/storyboard'

export type AiProviderId =
  | 'gemini_image'
  | 'openai_image'
  | 'fal_media'
  | 'comfyui_local'
  | 'custom_openai'

export interface CutGenerationRequest {
  cutId: string
  cutIndex: number
  cutCode: string
  formatId: FrameieaFormatId
  positivePrompt: string
  negativePrompt: string
  aspectRatio: StoryboardAspectRatio
  aspectRatioLabel: '16:9' | '9:16' | '4:3' | '1:1' | '3:4'
  width: number
  height: number
  seed: number
  durationSec: number
}

const ASPECT_RATIO_LABEL: Record<StoryboardAspectRatio, '16:9' | '9:16' | '4:3' | '1:1' | '3:4'> = {
  '16:9': '16:9',
  '9:16': '9:16',
  '4:3': '4:3',
  '1:1': '1:1',
  webtoon: '3:4',
}

const GENERATION_DIMENSIONS: Record<StoryboardAspectRatio, { width: number; height: number }> = {
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '4:3': { width: 1024, height: 768 },
  '1:1': { width: 1024, height: 1024 },
  webtoon: { width: 832, height: 1104 },
}

export function mapAspectRatioToOpenAiSize(
  ratio: StoryboardAspectRatio,
): '1024x1024' | '1536x1024' | '1024x1536' {
  if (ratio === '16:9' || ratio === '4:3') return '1536x1024'
  if (ratio === '9:16' || ratio === 'webtoon') return '1024x1536'
  return '1024x1024'
}

export function mapAspectRatioToFalSize(
  ratio: StoryboardAspectRatio,
): 'landscape_16_9' | 'portrait_16_9' | 'portrait_4_3' | 'landscape_4_3' | 'square_hd' {
  if (ratio === '16:9') return 'landscape_16_9'
  if (ratio === '9:16') return 'portrait_16_9'
  if (ratio === '4:3') return 'landscape_4_3'
  if (ratio === 'webtoon') return 'portrait_4_3'
  return 'square_hd'
}

export function buildGenerationRequestForCut(
  doc: StoryboardDocument,
  cutId: string,
  opts: {
    formatId?: FrameieaFormatId
    seed?: number
    customPromptOverride?: string
  } = {},
): CutGenerationRequest | null {
  const cutIndex = doc.cuts.findIndex((c) => c.id === cutId)
  if (cutIndex === -1) return null

  const cut = doc.cuts[cutIndex]
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, formatId)
  const view = projection.cuts[cutIndex]
  const aspectRatio = view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio
  const dims = GENERATION_DIMENSIONS[aspectRatio] ?? GENERATION_DIMENSIONS['16:9']
  const durationMs = view?.effectiveDurationMs ?? projection.meta.defaultDurationMs
  const cutCode = `CUT_${String(cutIndex + 1).padStart(3, '0')}`

  const compiled = JSON.parse(
    formatCutForExternalTool(cut, cutIndex, 'comfy_external', {
      defaultAspectRatio: doc.defaultAspectRatio,
      styleBible: doc.styleBible,
      characterAnchors: doc.characterAnchors,
      scenes: doc.scenes,
      formatId,
      fps: doc.fps,
    }),
  ) as { positivePrompt: string; negativePrompt?: string }

  const override = opts.customPromptOverride?.trim()
  const positivePrompt = override || compiled.positivePrompt || cut.narrative.action.trim() || doc.title
  const negativePrompt = compiled.negativePrompt ?? doc.styleBible?.negativePrompt ?? ''
  const existingSeed = cut.visuals.candidates[0]?.seed
  const seed =
    typeof opts.seed === 'number' && Number.isFinite(opts.seed)
      ? Math.max(0, Math.floor(opts.seed))
      : existingSeed ?? (100001 + cutIndex * 97)

  return {
    cutId: cut.id,
    cutIndex,
    cutCode,
    formatId,
    positivePrompt,
    negativePrompt,
    aspectRatio,
    aspectRatioLabel: ASPECT_RATIO_LABEL[aspectRatio] ?? '16:9',
    width: dims.width,
    height: dims.height,
    seed,
    durationSec: Math.max(0.5, Math.round((durationMs / 1000) * 10) / 10),
  }
}

export function buildAiProvenance(params: {
  generator: string
  promptUsed: string
  negativeUsed?: string
  seed?: number
  createdAt?: number
}): AufAssetProvenance {
  return {
    origin: 'ai_generated',
    generator: params.generator,
    c2paDigitalSourceType: 'trainedAlgorithmicMedia',
    promptUsed: params.promptUsed,
    ...(params.negativeUsed?.trim() ? { negativeUsed: params.negativeUsed.trim() } : {}),
    ...(params.seed !== undefined && Number.isFinite(params.seed) ? { seed: params.seed } : {}),
    createdAt: params.createdAt ?? Date.now(),
  }
}
