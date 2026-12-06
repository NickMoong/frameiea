/**
 * Local ComfyUI HTTP Bridge (`http://127.0.0.1:8188`).
 *
 * Allows local GPU creators to:
 * 1. Check live ComfyUI connectivity & auto-discover installed checkpoints.
 * 2. Queue a compiled AUF v3 cut workflow directly to `POST /prompt`.
 * 3. Poll `/history/{prompt_id}`, fetch the generated PNG/video from `/view`,
 *    and automatically parse ComfyUI PNG metadata into C2PA provenance!
 */
import type { LocalAiSettings } from '@/adapters/aiSettingsStore'
import type { AiGenerationResult, AiGeneratorContext } from '@/adapters/ports/aiGenerator'
import {
  compileComfyWorkflowBatch,
  extractComfyMetadataFromPngBytes,
} from '@/core/adapters/comfyui'
import { buildAiProvenance, type CutGenerationRequest } from '@/core/aiGeneration'
import type { StoryboardDocument } from '@/types/storyboard'

export interface ComfyConnectionStatus {
  online: boolean
  baseUrl: string
  comfyVersion?: string
  checkpoints: string[]
  error?: string
  corsHint?: boolean
}

function normalizeBaseUrl(raw: string): string {
  return (raw.trim() || 'http://127.0.0.1:8188').replace(/\/+$/, '')
}

function isLikelyCorsOrNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  return /failed to fetch|networkerror|load failed|cors/i.test(err.message)
}

export async function checkComfyConnection(
  baseUrlRaw: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ComfyConnectionStatus> {
  const baseUrl = normalizeBaseUrl(baseUrlRaw)
  try {
    const statsRes = await fetchImpl(`${baseUrl}/system_stats`, { method: 'GET' })
    if (!statsRes.ok) {
      return {
        online: false,
        baseUrl,
        checkpoints: [],
        error: `ComfyUI returned HTTP ${statsRes.status}`,
      }
    }
    let comfyVersion: string | undefined
    try {
      const stats = (await statsRes.json()) as {
        system?: { comfyui_version?: string }
      }
      comfyVersion = stats.system?.comfyui_version
    } catch {
      // ignore stats shape variance
    }

    // Best-effort checkpoint list discovery
    let checkpoints: string[] = []
    try {
      const infoRes = await fetchImpl(`${baseUrl}/object_info/CheckpointLoaderSimple`, {
        method: 'GET',
      })
      if (infoRes.ok) {
        const info = (await infoRes.json()) as {
          CheckpointLoaderSimple?: {
            input?: {
              required?: {
                ckpt_name?: [string[]]
              }
            }
          }
        }
        const list = info.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0]
        if (Array.isArray(list)) {
          checkpoints = list.filter((x): x is string => typeof x === 'string')
        }
      }
    } catch {
      // optional discovery failure is fine
    }

    return {
      online: true,
      baseUrl,
      ...(comfyVersion ? { comfyVersion } : {}),
      checkpoints,
    }
  } catch (err) {
    return {
      online: false,
      baseUrl,
      checkpoints: [],
      error: err instanceof Error ? err.message : 'Unable to reach ComfyUI server.',
      corsHint: isLikelyCorsOrNetworkError(err),
    }
  }
}

interface ComfyHistoryOutputFile {
  filename: string
  subfolder?: string
  type?: string
}

interface ComfyHistoryEntry {
  status?: { completed?: boolean; status_str?: string }
  outputs?: Record<
    string,
    {
      images?: ComfyHistoryOutputFile[]
      gifs?: ComfyHistoryOutputFile[]
      videos?: ComfyHistoryOutputFile[]
    }
  >
}

function findFirstOutputFile(
  entry: ComfyHistoryEntry | undefined,
): { file: ComfyHistoryOutputFile; kind: 'image' | 'video' } | null {
  if (!entry?.outputs) return null
  for (const nodeOutput of Object.values(entry.outputs)) {
    if (Array.isArray(nodeOutput.videos) && nodeOutput.videos.length > 0) {
      return { file: nodeOutput.videos[0], kind: 'video' }
    }
    if (Array.isArray(nodeOutput.gifs) && nodeOutput.gifs.length > 0) {
      const f = nodeOutput.gifs[0]
      const isVid = /\.(mp4|webm|mov)$/i.test(f.filename)
      return { file: f, kind: isVid ? 'video' : 'image' }
    }
    if (Array.isArray(nodeOutput.images) && nodeOutput.images.length > 0) {
      return { file: nodeOutput.images[0], kind: 'image' }
    }
  }
  return null
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Generation cancelled.'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new Error('Generation cancelled.'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export async function generateCutViaComfyUI(
  doc: StoryboardDocument,
  request: CutGenerationRequest,
  config: LocalAiSettings['comfyui'],
  ctx: AiGeneratorContext & { pollIntervalMs?: number; maxPollAttempts?: number } = {},
): Promise<AiGenerationResult> {
  const baseUrl = normalizeBaseUrl(config.baseUrl)
  const fetchImpl = ctx.fetchImpl ?? fetch
  const pollIntervalMs = ctx.pollIntervalMs ?? 800
  const maxPollAttempts = ctx.maxPollAttempts ?? 150

  ctx.onProgress?.({ phase: 'preparing', message: 'Compiling ComfyUI workflow graph...' })

  const batchResult = compileComfyWorkflowBatch(doc, {
    formatId: request.formatId,
    preset: config.preset,
    baseSeed: request.seed,
    checkpoint: config.checkpoint || undefined,
    customTemplateJson:
      config.preset === 'custom_template' && config.customTemplateJson.trim()
        ? config.customTemplateJson
        : undefined,
  })
  const job =
    batchResult.output.jobs.find((j) => j.cutId === request.cutId) ?? batchResult.output.jobs[0]
  if (!job) {
    throw new Error('Could not compile ComfyUI workflow for the selected cut.')
  }

  ctx.onProgress?.({ phase: 'submitting', message: `Queueing job on ${baseUrl}...` })

  let queueRes: Response
  try {
    queueRes = await fetchImpl(`${baseUrl}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctx.signal,
      body: JSON.stringify({
        prompt: job.promptGraph,
        client_id: `frameiea_${Date.now()}`,
      }),
    })
  } catch (err) {
    if (isLikelyCorsOrNetworkError(err)) {
      throw new Error(
        `Cannot reach ComfyUI at ${baseUrl}. Ensure ComfyUI is running with: --enable-cors-header "*"`,
      )
    }
    throw err
  }

  if (!queueRes.ok) {
    const errBody = await queueRes.text().catch(() => '')
    throw new Error(`ComfyUI /prompt error (${queueRes.status}): ${errBody.slice(0, 200)}`)
  }

  const queueJson = (await queueRes.json()) as { prompt_id?: string; error?: unknown }
  const promptId = queueJson.prompt_id
  if (!promptId) {
    throw new Error('ComfyUI did not return a prompt_id.')
  }

  ctx.onProgress?.({ phase: 'polling', message: `ComfyUI rendering (${promptId.slice(0, 8)})...` })

  let outputFound: { file: ComfyHistoryOutputFile; kind: 'image' | 'video' } | null = null
  for (let attempt = 0; attempt < maxPollAttempts; attempt += 1) {
    if (ctx.signal?.aborted) throw new Error('Generation cancelled.')
    const histRes = await fetchImpl(`${baseUrl}/history/${encodeURIComponent(promptId)}`, {
      method: 'GET',
      signal: ctx.signal,
    })
    if (histRes.ok) {
      const historyMap = (await histRes.json()) as Record<string, ComfyHistoryEntry>
      const entry = historyMap[promptId]
      if (entry?.status?.status_str === 'error') {
        throw new Error('ComfyUI workflow execution failed. Check the ComfyUI console log.')
      }
      const found = findFirstOutputFile(entry)
      if (found) {
        outputFound = found
        break
      }
    }
    await sleep(pollIntervalMs, ctx.signal)
  }

  if (!outputFound) {
    throw new Error('Timed out waiting for ComfyUI output.')
  }

  ctx.onProgress?.({ phase: 'downloading', message: `Fetching ${outputFound.file.filename}...` })

  const viewParams = new URLSearchParams({
    filename: outputFound.file.filename,
    subfolder: outputFound.file.subfolder ?? '',
    type: outputFound.file.type ?? 'output',
  })
  const viewRes = await fetchImpl(`${baseUrl}/view?${viewParams.toString()}`, {
    method: 'GET',
    signal: ctx.signal,
  })
  if (!viewRes.ok) {
    throw new Error(`Failed to fetch ComfyUI output image (HTTP ${viewRes.status}).`)
  }

  const blob = await viewRes.blob()
  const mime =
    blob.type ||
    (outputFound.kind === 'video' ? 'video/mp4' : 'image/png')

  // Automatically extract embedded ComfyUI PNG metadata into C2PA provenance!
  let provenance = buildAiProvenance({
    generator: config.checkpoint ? `comfyui/${config.checkpoint}` : 'comfyui',
    promptUsed: request.positivePrompt,
    negativeUsed: request.negativePrompt,
    seed: request.seed,
  })
  let resolvedPrompt = request.positivePrompt
  let resolvedNegative = request.negativePrompt || undefined
  let resolvedSeed = request.seed

  if (outputFound.kind === 'image') {
    try {
      const bytes = new Uint8Array(await blob.arrayBuffer())
      const parsedMeta = extractComfyMetadataFromPngBytes(bytes)
      if (parsedMeta) {
        provenance = parsedMeta.provenance
        resolvedPrompt = parsedMeta.positivePrompt ?? resolvedPrompt
        resolvedNegative = parsedMeta.negativePrompt ?? resolvedNegative
        resolvedSeed = parsedMeta.seed ?? resolvedSeed
      }
    } catch {
      // Keep fallback provenance
    }
  }

  return {
    blob,
    kind: outputFound.kind,
    mime,
    source: 'local_ai',
    adapterId: 'comfyui_local',
    label: `ComfyUI · ${outputFound.file.filename.replace(/\.[^.]+$/, '').slice(0, 24)}`,
    promptUsed: resolvedPrompt,
    negativeUsed: resolvedNegative,
    seed: resolvedSeed,
    provenance,
  }
}
