/**
 * Zero-backend URL hash sharing for Frameiea storyboards.
 *
 * Encodes a StoryboardDocument (stripping heavy inline data-URL images so the URL stays compact)
 * into a compressed `#share=v1.<base64url>` hash (with plain `v0.<base64url>` fallback when
 * CompressionStream is unavailable).
 */
import { AUF_ASSET_URI_PREFIX } from '@/core/archive'
import { makeStoryboardId, parseStoryboardDocument, reindexCuts } from '@/core/schema'
import type { AufAsset, AufAudioTrack, StoryboardDocument } from '@/types/storyboard'

export const SHARE_HASH_PREFIX = '#share='
export const MAX_SHARE_PAYLOAD_CHARS = 28_000

export interface ShareLinkResult {
  url: string
  hash: string
  strippedImagesCount: number
  tooLarge: boolean
  payloadChars: number
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...chunk)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4)
  const binary = atob(padded)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

async function compressBytes(bytes: Uint8Array): Promise<{ version: 'v1' | 'v0'; data: Uint8Array }> {
  if (typeof CompressionStream === 'undefined') {
    return { version: 'v0', data: bytes }
  }
  try {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'))
    const buf = await new Response(stream).arrayBuffer()
    return { version: 'v1', data: new Uint8Array(buf) }
  } catch {
    return { version: 'v0', data: bytes }
  }
}

async function decompressBytes(version: string, bytes: Uint8Array): Promise<Uint8Array | null> {
  if (version === 'v0') return bytes
  if (version !== 'v1' || typeof DecompressionStream === 'undefined') return null
  try {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    const buf = await new Response(stream).arrayBuffer()
    return new Uint8Array(buf)
  } catch {
    return null
  }
}

/**
 * Strip heavy inline `data:` and local `auf-asset://` binary URIs so the shared link remains
 * copyable in chat/social apps.
 * External `https://` URLs, sketches, overlays, style bible, and all text/direction fields stay intact.
 */
function isLocalBinaryUri(uri: string | undefined): boolean {
  if (!uri) return false
  return uri.startsWith('data:') || uri.startsWith(AUF_ASSET_URI_PREFIX)
}

export function sanitizeDocumentForShare(doc: StoryboardDocument): {
  sanitized: StoryboardDocument
  strippedImagesCount: number
} {
  let strippedImagesCount = 0

  const cuts = doc.cuts.map((cut) => {
    const keptCandidates = cut.visuals.candidates.filter((candidate) => {
      if (isLocalBinaryUri(candidate.url)) {
        strippedImagesCount += 1
        return false
      }
      return true
    })

    return {
      ...cut,
      visuals: {
        ...cut.visuals,
        candidates: keptCandidates,
        activeCandidateId: keptCandidates.some((c) => c.id === cut.visuals.activeCandidateId)
          ? cut.visuals.activeCandidateId
          : keptCandidates[0]?.id,
      },
    }
  })

  // Also strip local-only binary audio clips (keeping external https:// clips intact)
  let keptAudioTracks: AufAudioTrack[] | undefined
  if (doc.audioTracks && doc.audioTracks.length > 0) {
    const nextTracks: AufAudioTrack[] = []
    for (const track of doc.audioTracks) {
      const keptClips = track.clips.filter((clip) => !isLocalBinaryUri(clip.uri))
      if (keptClips.length > 0) {
        nextTracks.push({ ...track, clips: keptClips })
      }
    }
    if (nextTracks.length > 0) {
      keptAudioTracks = nextTracks
    }
  }

  // Keep only external asset records (prune local `data:` / `auf-asset://` entries)
  let keptAssets: Record<string, AufAsset> | undefined
  if (doc.assets) {
    const filtered: Record<string, AufAsset> = {}
    for (const [id, asset] of Object.entries(doc.assets)) {
      if (!isLocalBinaryUri(asset.uri)) {
        filtered[id] = asset
      }
    }
    if (Object.keys(filtered).length > 0) {
      keptAssets = filtered
    }
  }

  const sanitized: StoryboardDocument = {
    ...doc,
    cuts: reindexCuts(cuts),
  }
  if (keptAssets) {
    sanitized.assets = keptAssets
  } else {
    delete sanitized.assets
  }
  if (keptAudioTracks) {
    sanitized.audioTracks = keptAudioTracks
  } else {
    delete sanitized.audioTracks
  }

  return {
    sanitized,
    strippedImagesCount,
  }
}

export async function encodeDocumentPayload(doc: StoryboardDocument): Promise<{
  payload: string
  strippedImagesCount: number
  payloadChars: number
}> {
  const { sanitized, strippedImagesCount } = sanitizeDocumentForShare(doc)
  const json = JSON.stringify(sanitized)
  const rawBytes = new TextEncoder().encode(json)
  const { version, data } = await compressBytes(rawBytes)
  const payload = `${version}.${bytesToBase64Url(data)}`
  return {
    payload,
    strippedImagesCount,
    payloadChars: payload.length,
  }
}

export async function decodeDocumentPayload(payload: string): Promise<StoryboardDocument | null> {
  const trimmed = payload.trim()
  const dotIdx = trimmed.indexOf('.')
  if (dotIdx <= 0) return null

  const version = trimmed.slice(0, dotIdx)
  const encoded = trimmed.slice(dotIdx + 1)
  if (!encoded) return null

  try {
    const bytes = base64UrlToBytes(encoded)
    const plainBytes = await decompressBytes(version, bytes)
    if (!plainBytes) return null
    const json = new TextDecoder().decode(plainBytes)
    const parsed = parseStoryboardDocument(json)
    if (!parsed.ok) return null
    return {
      ...parsed.doc,
      id: makeStoryboardId('shared'),
      updatedAt: Date.now(),
    }
  } catch {
    return null
  }
}

export async function createShareLink(
  doc: StoryboardDocument,
  baseUrl?: string,
): Promise<ShareLinkResult> {
  const { payload: encoded, strippedImagesCount, payloadChars } = await encodeDocumentPayload(doc)
  const hash = `${SHARE_HASH_PREFIX}${encoded}`

  const resolvedBase =
    baseUrl ??
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://frameiea.com/')

  return {
    url: `${resolvedBase}${hash}`,
    hash,
    strippedImagesCount,
    tooLarge: payloadChars > MAX_SHARE_PAYLOAD_CHARS,
    payloadChars,
  }
}

export async function parseShareHash(hash: string): Promise<StoryboardDocument | null> {
  if (!hash || !hash.startsWith(SHARE_HASH_PREFIX)) return null
  return decodeDocumentPayload(hash.slice(SHARE_HASH_PREFIX.length))
}
