/**
 * Zero-backend URL hash sharing for Frameiea storyboards.
 *
 * Encodes a StoryboardDocument (stripping heavy inline data-URL images so the URL stays compact)
 * into a compressed `#share=v1.<base64url>` hash (with plain `v0.<base64url>` fallback when
 * CompressionStream is unavailable).
 */
import { makeStoryboardId, parseStoryboardDocument, reindexCuts } from '@/core/schema'
import type { StoryboardDocument } from '@/types/storyboard'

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
 * Strip heavy inline `data:` image URLs so the shared link remains copyable in chat/social apps.
 * External `https://` URLs, sketches, overlays, style bible, and all text/direction fields stay intact.
 */
export function sanitizeDocumentForShare(doc: StoryboardDocument): {
  sanitized: StoryboardDocument
  strippedImagesCount: number
} {
  let strippedImagesCount = 0

  const cuts = doc.cuts.map((cut) => {
    const keptCandidates = cut.visuals.candidates.filter((candidate) => {
      if (candidate.url.startsWith('data:')) {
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

  return {
    sanitized: {
      ...doc,
      cuts: reindexCuts(cuts),
    },
    strippedImagesCount,
  }
}

export async function createShareLink(
  doc: StoryboardDocument,
  baseUrl?: string,
): Promise<ShareLinkResult> {
  const { sanitized, strippedImagesCount } = sanitizeDocumentForShare(doc)
  const json = JSON.stringify(sanitized)
  const rawBytes = new TextEncoder().encode(json)
  const { version, data } = await compressBytes(rawBytes)
  const encoded = `${version}.${bytesToBase64Url(data)}`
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
    tooLarge: encoded.length > MAX_SHARE_PAYLOAD_CHARS,
    payloadChars: encoded.length,
  }
}

export async function parseShareHash(hash: string): Promise<StoryboardDocument | null> {
  if (!hash || !hash.startsWith(SHARE_HASH_PREFIX)) return null
  const payload = hash.slice(SHARE_HASH_PREFIX.length).trim()
  const dotIdx = payload.indexOf('.')
  if (dotIdx <= 0) return null

  const version = payload.slice(0, dotIdx)
  const encoded = payload.slice(dotIdx + 1)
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
