import type { AiProviderId, CutGenerationRequest } from '@/core/aiGeneration'
import type { AufAssetProvenance, CutVisualSource } from '@/types/storyboard'

export interface AiGenerationResult {
  blob: Blob
  kind: 'image' | 'video'
  mime: string
  source: CutVisualSource
  adapterId: AiProviderId
  label: string
  promptUsed: string
  negativeUsed?: string
  seed?: number
  provenance: AufAssetProvenance
}

export interface AiGenerationProgress {
  phase: 'preparing' | 'submitting' | 'polling' | 'downloading'
  message: string
}

export interface AiGeneratorContext {
  fetchImpl?: typeof fetch
  signal?: AbortSignal
  onProgress?: (progress: AiGenerationProgress) => void
}

export interface AiProviderAdapter {
  readonly id: AiProviderId
  generate(
    request: CutGenerationRequest,
    ctx?: AiGeneratorContext,
  ): Promise<AiGenerationResult>
}
