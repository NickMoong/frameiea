/**
 * Pure `.aufz` Dual Packager (dotLottie / Penpot / OTIOZ pattern).
 *
 * Packages an AUF v3 StoryboardDocument into a standard ZIP archive (`.aufz`):
 *   - `manifest.json`    (table of contents, feature flags, extensionsUsed/Required, counts)
 *   - `board.auf.json`   (lightweight human/Git/AI-readable JSON referencing `auf-asset://assets/...`)
 *   - `assets/...`       (deduplicated binary media files extracted from inline `data:` URIs)
 *   - `preview/cover.png` (optional thumbnail)
 *
 * Zero DOM or Node-fs dependencies — runs identically in browsers and Node tests.
 */
import JSZip from 'jszip'
import { AUF_CURRENT_VERSION, AUF_SPEC_ID, parseStoryboardDocument } from '@/core/schema'
import type {
  AufAsset,
  AufAssetOrigin,
  CutVisualSource,
  StoryboardDocument,
} from '@/types/storyboard'

export const AUFZ_MANIFEST_VERSION = '1.0' as const
export const AUFZ_MIME_TYPE = 'application/vnd.frameiea.auf+zip'
export const AUF_ASSET_URI_PREFIX = 'auf-asset://'

export interface AufArchiveManifest {
  manifestVersion: typeof AUFZ_MANIFEST_VERSION
  spec: typeof AUF_SPEC_ID
  formatVersion: typeof AUF_CURRENT_VERSION
  boardPath: string
  title: string
  documentId: string
  createdAt: number
  generator: {
    name: string
    version: string
  }
  featureFlags: string[]
  extensionsUsed: string[]
  extensionsRequired: string[]
  assetCount: number
  cutCount: number
  coverPath?: string
}

export interface PackAufArchiveOptions {
  generatorVersion?: string
  coverPngBytes?: Uint8Array
  prettyBoardJson?: boolean
  /** Optional resolver for already-externalized `auf-asset://...` binary assets (images & audio). */
  resolveAssetBytes?: (uri: string) => Promise<{ bytes: Uint8Array; mime: string } | null>
}

export interface UnpackAufArchiveOptions {
  /**
   * Optional sink to persist extracted binary assets directly (e.g. into `AssetStore`)
   * while keeping lightweight `auf-asset://...` URIs on the restored document.
   * When omitted, assets are hydrated back into inline `data:` URLs for standalone compatibility.
   */
  storeAssetBytes?: (uri: string, bytes: Uint8Array, mime: string) => Promise<string | void>
}

export interface PackAufArchiveResult {
  bytes: Uint8Array
  manifest: AufArchiveManifest
  boardJson: string
  extractedAssetsCount: number
  deduplicatedAssetsCount: number
  savedJsonBytes: number
}

export type UnpackAufArchiveResult =
  | {
      ok: true
      doc: StoryboardDocument
      manifest: AufArchiveManifest | null
      restoredAssetsCount: number
      warnings: string[]
      migratedFromVersion?: 2
    }
  | {
      ok: false
      reason: string
    }

const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]

export function isZipBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false
  return (
    bytes[0] === ZIP_MAGIC[0] &&
    bytes[1] === ZIP_MAGIC[1] &&
    bytes[2] === ZIP_MAGIC[2] &&
    bytes[3] === ZIP_MAGIC[3]
  )
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...chunk)
  }
  return btoa(binary)
}

export function base64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/\s+/g, '')
  const binary = atob(cleaned)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

export function parseDataUrl(
  dataUrl: string,
): { mime: string; bytes: Uint8Array } | null {
  if (!dataUrl.startsWith('data:')) return null
  const commaIdx = dataUrl.indexOf(',')
  if (commaIdx <= 5) return null
  const header = dataUrl.slice(5, commaIdx)
  const payload = dataUrl.slice(commaIdx + 1)
  const isBase64 = /;base64$/i.test(header)
  const mime = header.replace(/;base64$/i, '').split(';')[0].trim() || 'application/octet-stream'

  try {
    if (isBase64) {
      return { mime, bytes: base64ToBytes(payload) }
    }
    const decoded = decodeURIComponent(payload)
    return { mime, bytes: new TextEncoder().encode(decoded) }
  } catch {
    return null
  }
}

export function binaryToDataUrl(bytes: Uint8Array, mime: string): string {
  return `data:${mime};base64,${bytesToBase64(bytes)}`
}

export function mimeToExtension(mime: string): string {
  const normalized = mime.toLowerCase().trim()
  switch (normalized) {
    case 'image/png':
      return 'png'
    case 'image/jpeg':
    case 'image/jpg':
      return 'jpg'
    case 'image/webp':
      return 'webp'
    case 'image/gif':
      return 'gif'
    case 'image/svg+xml':
      return 'svg'
    case 'image/bmp':
      return 'bmp'
    case 'image/avif':
      return 'avif'
    case 'video/mp4':
      return 'mp4'
    case 'video/webm':
      return 'webm'
    case 'video/quicktime':
      return 'mov'
    case 'video/ogg':
      return 'ogv'
    case 'audio/mpeg':
      return 'mp3'
    case 'audio/wav':
    case 'audio/x-wav':
      return 'wav'
    case 'audio/ogg':
      return 'ogg'
    default:
      return 'bin'
  }
}

export function extensionToMime(ext: string): string {
  switch (ext.toLowerCase().replace(/^\./, '')) {
    case 'png':
      return 'image/png'
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg'
    case 'webp':
      return 'image/webp'
    case 'gif':
      return 'image/gif'
    case 'svg':
      return 'image/svg+xml'
    case 'bmp':
      return 'image/bmp'
    case 'avif':
      return 'image/avif'
    case 'mp4':
    case 'm4v':
      return 'video/mp4'
    case 'webm':
      return 'video/webm'
    case 'mov':
      return 'video/quicktime'
    case 'ogv':
      return 'video/ogg'
    case 'mp3':
      return 'audio/mpeg'
    case 'wav':
      return 'audio/wav'
    case 'ogg':
      return 'audio/ogg'
    default:
      return 'application/octet-stream'
  }
}

function isPreCompressedMime(mime: string): boolean {
  const lower = mime.toLowerCase()
  return (
    lower === 'image/png' ||
    lower === 'image/jpeg' ||
    lower === 'image/webp' ||
    lower === 'image/gif' ||
    lower === 'image/avif' ||
    lower === 'video/mp4' ||
    lower === 'video/webm' ||
    lower === 'video/quicktime' ||
    lower === 'video/ogg' ||
    lower === 'audio/mpeg' ||
    lower === 'audio/ogg'
  )
}

function fallbackHexDigest(bytes: Uint8Array): string {
  // Dual 32-bit FNV-1a lanes for environments without Web Crypto subtle digest (e.g. insecure LAN HTTP).
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < bytes.length; i += 1) {
    h1 ^= bytes[i]
    h1 = Math.imul(h1, 0x01000193) >>> 0
    h2 ^= bytes[bytes.length - 1 - i] ^ (i & 0xff)
    h2 = Math.imul(h2, 0x01000193) >>> 0
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}_${bytes.length.toString(16)}`
}

async function computeContentHash(bytes: Uint8Array): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    try {
      const copy = new Uint8Array(bytes.byteLength)
      copy.set(bytes)
      const buf = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer)
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
    } catch {
      return fallbackHexDigest(bytes)
    }
  }
  return fallbackHexDigest(bytes)
}

function inferOriginFromSource(source: CutVisualSource): AufAssetOrigin {
  switch (source) {
    case 'local_ai':
    case 'cloud_ai':
      return 'ai_generated'
    case 'upload':
      return 'human_upload'
    case 'external':
    case 'library':
      return 'external_ref'
    default:
      return 'unknown'
  }
}

function detectFeatureFlags(doc: StoryboardDocument, assetCount: number): string[] {
  const flags: string[] = []
  if (assetCount > 0) flags.push('assets')
  if (doc.scenes && doc.scenes.length > 0) flags.push('scenes')
  if (doc.audioTracks && doc.audioTracks.length > 0) flags.push('audioTracks')
  if (doc.views?.canvas) flags.push('canvasView')
  if (doc.styleBible && Object.values(doc.styleBible).some(Boolean)) flags.push('styleBible')
  if (doc.cuts.some((c) => c.formatOverrides && Object.keys(c.formatOverrides).length > 0)) {
    flags.push('formatOverrides')
  }
  if (doc.cuts.some((c) => Boolean(c.visuals.sketch?.strokes.length))) flags.push('sketches')
  if (doc.cuts.some((c) => c.visuals.overlays.length > 0)) flags.push('overlays')
  return flags
}

/**
 * Packs a StoryboardDocument into a portable `.aufz` ZIP archive.
 * Extracts & deduplicates inline `data:` URLs into `assets/` and keeps `board.auf.json` compact.
 */
export async function packAufArchive(
  doc: StoryboardDocument,
  opts: PackAufArchiveOptions = {},
): Promise<PackAufArchiveResult> {
  const zip = new JSZip()
  const rawInlineJsonBytes = new TextEncoder().encode(JSON.stringify(doc)).byteLength

  const nextAssets: Record<string, AufAsset> = { ...(doc.assets ?? {}) }
  const hashToAssetId = new Map<string, string>()

  for (const existing of Object.values(nextAssets)) {
    if (existing.sha256) {
      hashToAssetId.set(existing.sha256, existing.id)
    }
  }

  let extractedAssetsCount = 0
  let deduplicatedAssetsCount = 0
  let assetCounter = 1

  const writtenZipPaths = new Set<string>()
  const nextCuts = []
  for (const cut of doc.cuts) {
    const nextCandidates = []
    for (const cand of cut.visuals.candidates) {
      let resolved: { mime: string; bytes: Uint8Array } | null = parseDataUrl(cand.url)
      if (!resolved && cand.url.startsWith(AUF_ASSET_URI_PREFIX) && opts.resolveAssetBytes) {
        resolved = await opts.resolveAssetBytes(cand.url)
      }
      if (!resolved) {
        nextCandidates.push({ ...cand })
        continue
      }

      const digest = await computeContentHash(resolved.bytes)
      let assetId = hashToAssetId.get(digest)

      if (assetId && nextAssets[assetId]) {
        const existingUri = nextAssets[assetId].uri
        const existingRelPath = existingUri.startsWith(AUF_ASSET_URI_PREFIX)
          ? existingUri.slice(AUF_ASSET_URI_PREFIX.length).replace(/^\/+/, '')
          : ''
        if (existingRelPath && !writtenZipPaths.has(existingRelPath)) {
          zip.file(existingRelPath, resolved.bytes, {
            compression: isPreCompressedMime(resolved.mime) ? 'STORE' : 'DEFLATE',
          })
          writtenZipPaths.add(existingRelPath)
          extractedAssetsCount += 1
        } else {
          deduplicatedAssetsCount += 1
        }
      } else {
        const shortHash = digest.slice(0, 12)
        const ext = mimeToExtension(resolved.mime)
        assetId = `ast_${String(assetCounter).padStart(3, '0')}_${shortHash}`
        assetCounter += 1

        const relPath = `assets/${assetId}.${ext}`
        const uri = `${AUF_ASSET_URI_PREFIX}${relPath}`

        zip.file(relPath, resolved.bytes, {
          compression: isPreCompressedMime(resolved.mime) ? 'STORE' : 'DEFLATE',
        })
        writtenZipPaths.add(relPath)

        const origin = cand.provenance?.origin ?? inferOriginFromSource(cand.source)
        nextAssets[assetId] = {
          id: assetId,
          kind: cand.kind,
          mime: resolved.mime,
          uri,
          sha256: digest,
          bytes: resolved.bytes.byteLength,
          ...(cand.label ? { label: cand.label } : {}),
          provenance: cand.provenance ?? {
            origin,
            ...(cand.adapterId ? { generator: cand.adapterId } : {}),
            ...(origin === 'ai_generated'
              ? { c2paDigitalSourceType: 'trainedAlgorithmicMedia' }
              : {}),
            ...(cand.promptUsed ? { promptUsed: cand.promptUsed } : {}),
            ...(cand.negativeUsed ? { negativeUsed: cand.negativeUsed } : {}),
            ...(cand.seed !== undefined ? { seed: cand.seed } : {}),
            createdAt: cand.createdAt,
          },
        }
        hashToAssetId.set(digest, assetId)
        extractedAssetsCount += 1
      }

      nextCandidates.push({
        ...cand,
        assetId,
        url: nextAssets[assetId].uri,
      })
    }

    nextCuts.push({
      ...cut,
      visuals: {
        ...cut.visuals,
        candidates: nextCandidates,
      },
    })
  }

  // Also pack any audio track clips (`data:` or `auf-asset://`) into `assets/`
  let nextAudioTracks = doc.audioTracks
  if (doc.audioTracks && doc.audioTracks.length > 0) {
    const packedTracks = []
    for (const track of doc.audioTracks) {
      const packedClips = []
      for (const clip of track.clips) {
        const rawUri = clip.uri
        let resolved: { mime: string; bytes: Uint8Array } | null = rawUri ? parseDataUrl(rawUri) : null
        if (!resolved && rawUri && rawUri.startsWith(AUF_ASSET_URI_PREFIX) && opts.resolveAssetBytes) {
          resolved = await opts.resolveAssetBytes(rawUri)
        }
        if (!resolved) {
          packedClips.push({ ...clip })
          continue
        }

        const digest = await computeContentHash(resolved.bytes)
        let assetId = hashToAssetId.get(digest)
        if (assetId && nextAssets[assetId]) {
          const existingUri = nextAssets[assetId].uri
          const existingRelPath = existingUri.startsWith(AUF_ASSET_URI_PREFIX)
            ? existingUri.slice(AUF_ASSET_URI_PREFIX.length).replace(/^\/+/, '')
            : ''
          if (existingRelPath && !writtenZipPaths.has(existingRelPath)) {
            zip.file(existingRelPath, resolved.bytes, {
              compression: isPreCompressedMime(resolved.mime) ? 'STORE' : 'DEFLATE',
            })
            writtenZipPaths.add(existingRelPath)
            extractedAssetsCount += 1
          } else {
            deduplicatedAssetsCount += 1
          }
        } else {
          const shortHash = digest.slice(0, 12)
          const ext = mimeToExtension(resolved.mime)
          assetId = `ast_${String(assetCounter).padStart(3, '0')}_${shortHash}`
          assetCounter += 1
          const relPath = `assets/${assetId}.${ext}`
          const uri = `${AUF_ASSET_URI_PREFIX}${relPath}`
          zip.file(relPath, resolved.bytes, {
            compression: isPreCompressedMime(resolved.mime) ? 'STORE' : 'DEFLATE',
          })
          writtenZipPaths.add(relPath)
          nextAssets[assetId] = {
            id: assetId,
            kind: 'audio',
            mime: resolved.mime,
            uri,
            sha256: digest,
            bytes: resolved.bytes.byteLength,
            durationMs: clip.durationMs,
            ...(clip.name ? { label: clip.name } : {}),
          }
          hashToAssetId.set(digest, assetId)
          extractedAssetsCount += 1
        }

        packedClips.push({
          ...clip,
          assetId,
          uri: nextAssets[assetId].uri,
        })
      }
      packedTracks.push({ ...track, clips: packedClips })
    }
    nextAudioTracks = packedTracks
  }

  const assetCount = Object.keys(nextAssets).length
  const packedBoard: StoryboardDocument = {
    ...doc,
    formatVersion: AUF_CURRENT_VERSION,
    spec: AUF_SPEC_ID,
    ...(assetCount > 0 ? { assets: nextAssets } : {}),
    cuts: nextCuts,
    ...(nextAudioTracks ? { audioTracks: nextAudioTracks } : {}),
  }

  const boardJson =
    opts.prettyBoardJson === false
      ? JSON.stringify(packedBoard)
      : JSON.stringify(packedBoard, null, 2)

  let coverPath: string | undefined
  if (opts.coverPngBytes && opts.coverPngBytes.byteLength > 0) {
    coverPath = 'preview/cover.png'
    zip.file(coverPath, opts.coverPngBytes, { compression: 'STORE' })
  }

  const manifest: AufArchiveManifest = {
    manifestVersion: AUFZ_MANIFEST_VERSION,
    spec: AUF_SPEC_ID,
    formatVersion: AUF_CURRENT_VERSION,
    boardPath: 'board.auf.json',
    title: packedBoard.title,
    documentId: packedBoard.id,
    createdAt: Date.now(),
    generator: {
      name: 'Frameiea',
      version: opts.generatorVersion ?? '0.2.0',
    },
    featureFlags: detectFeatureFlags(packedBoard, assetCount),
    extensionsUsed: [...(packedBoard.extensionsUsed ?? [])],
    extensionsRequired: [...(packedBoard.extensionsRequired ?? [])],
    assetCount,
    cutCount: packedBoard.cuts.length,
    ...(coverPath ? { coverPath } : {}),
  }

  zip.file('manifest.json', JSON.stringify(manifest, null, 2), {
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })
  zip.file('board.auf.json', boardJson, {
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })

  const bytes = await zip.generateAsync({ type: 'uint8array' })
  const packedBoardBytes = new TextEncoder().encode(boardJson).byteLength

  return {
    bytes,
    manifest,
    boardJson,
    extractedAssetsCount,
    deduplicatedAssetsCount,
    savedJsonBytes: Math.max(0, rawInlineJsonBytes - packedBoardBytes),
  }
}

/**
 * Unpacks a `.aufz` ZIP archive back into a validated AUF v3 StoryboardDocument.
 * Resolves `auf-asset://...` URIs back into usable in-memory `data:` URLs while preserving asset metadata.
 */
export async function unpackAufArchive(
  bytes: Uint8Array,
  opts: UnpackAufArchiveOptions = {},
): Promise<UnpackAufArchiveResult> {
  if (!isZipBytes(bytes)) {
    return { ok: false, reason: 'Invalid .aufz archive: missing ZIP signature' }
  }

  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(bytes)
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? `Corrupt .aufz ZIP archive: ${err.message}` : 'Corrupt ZIP archive',
    }
  }

  const warnings: string[] = []
  let manifest: AufArchiveManifest | null = null
  let boardPath = 'board.auf.json'

  const manifestEntry = zip.file('manifest.json')
  if (manifestEntry) {
    try {
      const parsedManifest = JSON.parse(await manifestEntry.async('string')) as Partial<AufArchiveManifest>
      if (typeof parsedManifest.boardPath === 'string' && parsedManifest.boardPath.trim()) {
        boardPath = parsedManifest.boardPath.replace(/^\/+/, '')
      }
      manifest = parsedManifest as AufArchiveManifest
    } catch {
      warnings.push('manifest.json could not be parsed; falling back to board.auf.json')
    }
  }

  const boardEntry = zip.file(boardPath)
  if (!boardEntry) {
    return {
      ok: false,
      reason: `Invalid .aufz archive: missing "${boardPath}"`,
    }
  }

  const boardRaw = await boardEntry.async('string')
  const parsedBoard = parseStoryboardDocument(boardRaw)
  if (!parsedBoard.ok) {
    return { ok: false, reason: parsedBoard.reason }
  }

  const doc = parsedBoard.doc
  const assetDataUrlCache = new Map<string, string>()
  let restoredAssetsCount = 0

  const resolveAssetUri = async (uri: string, mimeHint?: string): Promise<string | null> => {
    if (!uri.startsWith(AUF_ASSET_URI_PREFIX)) return null
    const relPath = uri.slice(AUF_ASSET_URI_PREFIX.length).replace(/^\/+/, '')
    if (assetDataUrlCache.has(relPath)) {
      return assetDataUrlCache.get(relPath)!
    }
    const entry = zip.file(relPath)
    if (!entry) {
      warnings.push(`Missing archive asset "${relPath}"`)
      return null
    }
    const assetBytes = await entry.async('uint8array')
    const ext = relPath.split('.').pop() ?? ''
    const mime = mimeHint || extensionToMime(ext)
    let resolvedUrl: string
    if (opts.storeAssetBytes) {
      const storedUri = await opts.storeAssetBytes(uri, assetBytes, mime)
      resolvedUrl = typeof storedUri === 'string' && storedUri ? storedUri : uri
    } else {
      resolvedUrl = binaryToDataUrl(assetBytes, mime)
    }
    assetDataUrlCache.set(relPath, resolvedUrl)
    restoredAssetsCount += 1
    return resolvedUrl
  }

  const restoredCuts = []
  for (const cut of doc.cuts) {
    const restoredCandidates = []
    for (const cand of cut.visuals.candidates) {
      const assetMeta = cand.assetId ? doc.assets?.[cand.assetId] : undefined
      const lookupUri = cand.url.startsWith(AUF_ASSET_URI_PREFIX)
        ? cand.url
        : assetMeta?.uri ?? ''
      if (lookupUri.startsWith(AUF_ASSET_URI_PREFIX)) {
        const restoredUrl = await resolveAssetUri(lookupUri, assetMeta?.mime)
        if (restoredUrl) {
          restoredCandidates.push({
            ...cand,
            url: restoredUrl,
          })
          continue
        }
      }
      restoredCandidates.push(cand)
    }

    restoredCuts.push({
      ...cut,
      visuals: {
        ...cut.visuals,
        candidates: restoredCandidates,
      },
    })
  }

  let restoredAudioTracks = doc.audioTracks
  if (doc.audioTracks && doc.audioTracks.length > 0) {
    restoredAudioTracks = []
    for (const track of doc.audioTracks) {
      const restoredClips = []
      for (const clip of track.clips) {
        const assetMeta = clip.assetId ? doc.assets?.[clip.assetId] : undefined
        const lookupUri =
          clip.uri && clip.uri.startsWith(AUF_ASSET_URI_PREFIX)
            ? clip.uri
            : assetMeta?.uri ?? ''
        if (lookupUri.startsWith(AUF_ASSET_URI_PREFIX)) {
          const restoredUri = await resolveAssetUri(lookupUri, assetMeta?.mime)
          if (restoredUri) {
            restoredClips.push({ ...clip, uri: restoredUri })
            continue
          }
        }
        restoredClips.push(clip)
      }
      restoredAudioTracks.push({ ...track, clips: restoredClips })
    }
  }

  return {
    ok: true,
    doc: {
      ...doc,
      cuts: restoredCuts,
      ...(restoredAudioTracks ? { audioTracks: restoredAudioTracks } : {}),
    },
    manifest,
    restoredAssetsCount,
    warnings,
    ...(parsedBoard.migratedFromVersion
      ? { migratedFromVersion: parsedBoard.migratedFromVersion }
      : {}),
  }
}
