/**
 * Direct browser-to-provider BYOK (Bring Your Own Key) AI image & video adapters.
 * Zero Frameiea server involvement — requests go directly from the user's browser
 * to the provider endpoint they configured using their own API key.
 */
import type { LocalAiSettings } from '@/adapters/aiSettingsStore'
import type { AiGenerationResult, AiGeneratorContext } from '@/adapters/ports/aiGenerator'
import {
  buildAiProvenance,
  mapAspectRatioToFalSize,
  mapAspectRatioToOpenAiSize,
  type CutGenerationRequest,
} from '@/core/aiGeneration'

function base64ToBlob(base64: string, mime: string): Blob {
  const clean = base64.includes(',') ? base64.slice(base64.indexOf(',') + 1) : base64
  const binary = atob(clean)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mime })
}

async function fetchMediaBlob(
  url: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
  fallbackMime = 'image/png',
): Promise<{ blob: Blob; mime: string }> {
  if (url.startsWith('data:')) {
    const match = url.match(/^data:([^;]+);base64,(.+)$/)
    if (!match) throw new Error('Invalid inline data URL returned by provider.')
    const mime = match[1] || fallbackMime
    return { blob: base64ToBlob(match[2], mime), mime }
  }
  const res = await fetchImpl(url, { signal })
  if (!res.ok) {
    throw new Error(`Failed to download generated media (HTTP ${res.status}).`)
  }
  const blob = await res.blob()
  return { blob, mime: blob.type || fallbackMime }
}

function buildCombinedPrompt(request: CutGenerationRequest): string {
  const parts = [request.positivePrompt.trim()]
  if (request.negativePrompt.trim()) {
    parts.push(`Avoid: ${request.negativePrompt.trim()}`)
  }
  return parts.filter(Boolean).join('\n')
}

async function readErrorSummary(res: Response): Promise<string> {
  try {
    const text = await res.text()
    if (!text) return `HTTP ${res.status}`
    try {
      const parsed = JSON.parse(text) as {
        error?: { message?: string } | string
        detail?: string
        message?: string
      }
      if (typeof parsed.error === 'string') return parsed.error
      if (parsed.error?.message) return parsed.error.message
      if (parsed.detail) return parsed.detail
      if (parsed.message) return parsed.message
    } catch {
      // plain text error
    }
    return text.slice(0, 220)
  } catch {
    return `HTTP ${res.status}`
  }
}

export async function generateWithGeminiByok(
  request: CutGenerationRequest,
  config: LocalAiSettings['gemini'],
  ctx: AiGeneratorContext = {},
): Promise<AiGenerationResult> {
  const apiKey = config.apiKey.trim()
  if (!apiKey) {
    throw new Error('Gemini API key is required. Configure it in AI Studio Settings.')
  }
  const model = config.model.trim() || 'gemini-2.5-flash-image'
  const fetchImpl = ctx.fetchImpl ?? fetch
  const promptText = buildCombinedPrompt(request)

  ctx.onProgress?.({ phase: 'submitting', message: `Calling Gemini (${model})...` })

  // Imagen models use `:predict`, Gemini multimodal image models use `:generateContent`
  if (/^imagen-/i.test(model)) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:predict?key=${encodeURIComponent(apiKey)}`
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctx.signal,
      body: JSON.stringify({
        instances: [{ prompt: promptText }],
        parameters: {
          sampleCount: 1,
          aspectRatio: request.aspectRatioLabel,
        },
      }),
    })
    if (!res.ok) {
      throw new Error(`Gemini Imagen error (${res.status}): ${await readErrorSummary(res)}`)
    }
    const data = (await res.json()) as {
      predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>
    }
    const pred = data.predictions?.[0]
    if (!pred?.bytesBase64Encoded) {
      throw new Error('Gemini Imagen response did not contain image data.')
    }
    const mime = pred.mimeType || 'image/png'
    const blob = base64ToBlob(pred.bytesBase64Encoded, mime)
    return {
      blob,
      kind: 'image',
      mime,
      source: 'cloud_ai',
      adapterId: 'gemini_image',
      label: `Gemini · ${model}`,
      promptUsed: request.positivePrompt,
      negativeUsed: request.negativePrompt || undefined,
      seed: request.seed,
      provenance: buildAiProvenance({
        generator: `gemini/${model}`,
        promptUsed: request.positivePrompt,
        negativeUsed: request.negativePrompt,
        seed: request.seed,
      }),
    }
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: ctx.signal,
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: `${promptText}\nAspect ratio: ${request.aspectRatioLabel}.`,
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ['IMAGE'],
        imageConfig: {
          aspectRatio: request.aspectRatioLabel,
        },
      },
    }),
  })

  if (!res.ok) {
    throw new Error(`Gemini API error (${res.status}): ${await readErrorSummary(res)}`)
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string }
          inline_data?: { mime_type?: string; data?: string }
        }>
      }
    }>
  }

  const parts = data.candidates?.[0]?.content?.parts ?? []
  let b64: string | undefined
  let mime = 'image/png'
  for (const part of parts) {
    const inline = part.inlineData ?? part.inline_data
    if (inline?.data) {
      b64 = inline.data
      mime =
        ('mimeType' in inline ? inline.mimeType : undefined) ??
        ('mime_type' in inline ? inline.mime_type : undefined) ??
        'image/png'
      break
    }
  }
  if (!b64) {
    throw new Error('Gemini response did not include an inline image.')
  }

  const blob = base64ToBlob(b64, mime)
  return {
    blob,
    kind: 'image',
    mime,
    source: 'cloud_ai',
    adapterId: 'gemini_image',
    label: `Gemini · ${model}`,
    promptUsed: request.positivePrompt,
    negativeUsed: request.negativePrompt || undefined,
    seed: request.seed,
    provenance: buildAiProvenance({
      generator: `gemini/${model}`,
      promptUsed: request.positivePrompt,
      negativeUsed: request.negativePrompt,
      seed: request.seed,
    }),
  }
}

export async function generateWithOpenAiCompatibleByok(
  request: CutGenerationRequest,
  config: { apiKey: string; model: string; baseUrl: string },
  adapterId: 'openai_image' | 'custom_openai',
  ctx: AiGeneratorContext = {},
): Promise<AiGenerationResult> {
  const apiKey = config.apiKey.trim()
  if (adapterId === 'openai_image' && !apiKey) {
    throw new Error('OpenAI API key is required. Configure it in AI Studio Settings.')
  }
  const baseUrl = (config.baseUrl.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '')
  const model = config.model.trim() || 'gpt-image-1'
  const fetchImpl = ctx.fetchImpl ?? fetch
  const size = mapAspectRatioToOpenAiSize(request.aspectRatio)

  ctx.onProgress?.({ phase: 'submitting', message: `Calling ${model}...` })

  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`

  const payload: Record<string, unknown> = {
    model,
    prompt: buildCombinedPrompt(request),
    n: 1,
    size,
  }
  if (!/^gpt-image-/i.test(model)) {
    payload.response_format = 'b64_json'
  }

  const res = await fetchImpl(`${baseUrl}/images/generations`, {
    method: 'POST',
    headers,
    signal: ctx.signal,
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    throw new Error(`Image API error (${res.status}): ${await readErrorSummary(res)}`)
  }

  const data = (await res.json()) as {
    data?: Array<{ b64_json?: string; url?: string; revised_prompt?: string }>
  }
  const first = data.data?.[0]
  if (!first) {
    throw new Error('Image API response did not contain any image entries.')
  }

  let blob: Blob
  let mime = 'image/png'
  if (first.b64_json) {
    blob = base64ToBlob(first.b64_json, 'image/png')
  } else if (first.url) {
    ctx.onProgress?.({ phase: 'downloading', message: 'Downloading generated image...' })
    const downloaded = await fetchMediaBlob(first.url, fetchImpl, ctx.signal)
    blob = downloaded.blob
    mime = downloaded.mime
  } else {
    throw new Error('Image API response had neither b64_json nor url.')
  }

  const prefix = adapterId === 'openai_image' ? 'openai' : 'custom-openai'
  return {
    blob,
    kind: 'image',
    mime,
    source: adapterId === 'openai_image' ? 'cloud_ai' : 'local_ai',
    adapterId,
    label: `${adapterId === 'openai_image' ? 'OpenAI' : 'Custom'} · ${model}`,
    promptUsed: request.positivePrompt,
    negativeUsed: request.negativePrompt || undefined,
    seed: request.seed,
    provenance: buildAiProvenance({
      generator: `${prefix}/${model}`,
      promptUsed: request.positivePrompt,
      negativeUsed: request.negativePrompt,
      seed: request.seed,
    }),
  }
}

export async function generateWithFalByok(
  request: CutGenerationRequest,
  config: LocalAiSettings['fal'],
  ctx: AiGeneratorContext = {},
): Promise<AiGenerationResult> {
  const apiKey = config.apiKey.trim()
  if (!apiKey) {
    throw new Error('Fal.ai API key is required. Configure it in AI Studio Settings.')
  }
  const model = (config.model.trim() || 'fal-ai/flux/schnell').replace(/^\/+/, '')
  const fetchImpl = ctx.fetchImpl ?? fetch

  ctx.onProgress?.({ phase: 'submitting', message: `Calling Fal.ai (${model})...` })

  const res = await fetchImpl(`https://fal.run/${model}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Key ${apiKey}`,
    },
    signal: ctx.signal,
    body: JSON.stringify({
      prompt: request.positivePrompt,
      ...(request.negativePrompt ? { negative_prompt: request.negativePrompt } : {}),
      image_size: mapAspectRatioToFalSize(request.aspectRatio),
      aspect_ratio: request.aspectRatioLabel,
      seed: request.seed,
    }),
  })
  if (!res.ok) {
    throw new Error(`Fal.ai error (${res.status}): ${await readErrorSummary(res)}`)
  }

  const data = (await res.json()) as {
    images?: Array<{ url?: string; content_type?: string }>
    image?: { url?: string; content_type?: string }
    video?: { url?: string; content_type?: string }
    seed?: number
  }

  const resolvedSeed = typeof data.seed === 'number' ? data.seed : request.seed

  if (data.video?.url) {
    ctx.onProgress?.({ phase: 'downloading', message: 'Downloading generated video take...' })
    const { blob, mime } = await fetchMediaBlob(
      data.video.url,
      fetchImpl,
      ctx.signal,
      data.video.content_type || 'video/mp4',
    )
    return {
      blob,
      kind: 'video',
      mime,
      source: 'cloud_ai',
      adapterId: 'fal_media',
      label: `Fal · ${model.split('/').pop() || model}`,
      promptUsed: request.positivePrompt,
      negativeUsed: request.negativePrompt || undefined,
      seed: resolvedSeed,
      provenance: buildAiProvenance({
        generator: `fal/${model}`,
        promptUsed: request.positivePrompt,
        negativeUsed: request.negativePrompt,
        seed: resolvedSeed,
      }),
    }
  }

  const imgEntry = data.images?.[0] ?? data.image
  if (!imgEntry?.url) {
    throw new Error('Fal.ai response did not include an image or video URL.')
  }

  ctx.onProgress?.({ phase: 'downloading', message: 'Downloading generated image...' })
  const { blob, mime } = await fetchMediaBlob(
    imgEntry.url,
    fetchImpl,
    ctx.signal,
    imgEntry.content_type || 'image/png',
  )

  return {
    blob,
    kind: 'image',
    mime,
    source: 'cloud_ai',
    adapterId: 'fal_media',
    label: `Fal · ${model.split('/').pop() || model}`,
    promptUsed: request.positivePrompt,
    negativeUsed: request.negativePrompt || undefined,
    seed: resolvedSeed,
    provenance: buildAiProvenance({
      generator: `fal/${model}`,
      promptUsed: request.positivePrompt,
      negativeUsed: request.negativePrompt,
      seed: resolvedSeed,
    }),
  }
}
