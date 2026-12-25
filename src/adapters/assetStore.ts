import { del, get, keys, set } from 'idb-keyval'
import type {
  AssetPutOptions,
  AssetStore,
  StoredAssetHandle,
} from '@/adapters/ports/assetStore'
import {
  AUF_ASSET_URI_PREFIX,
  binaryToDataUrl,
  extensionToMime,
  mimeToExtension,
  parseDataUrl,
} from '@/core/archive'
import { resolvePublicUrl } from '@/config/publicUrl'
import { isAufAssetUri } from '@/core/canvasView'
import { t, type Lang } from '@/i18n'
import type { AufAsset, AufAssetOrigin, StoryboardDocument } from '@/types/storyboard'

export const MAX_IMAGE_FILE_BYTES = 12 * 1024 * 1024
export const MAX_VIDEO_FILE_BYTES = 50 * 1024 * 1024
export const MAX_AUDIO_FILE_BYTES = 25 * 1024 * 1024
export const DEFAULT_MAX_IMAGE_DIMENSION_PX = 2048
export const DEFAULT_WEBP_QUALITY = 0.88

const OPTIMIZE_PREF_KEY = 'frameiea:optimize-raster-assets:v1'
export const ASSET_BLOB_KEY_PREFIX = 'frameiea:asset-blob:'
export const ASSET_URI_KEY_PREFIX = 'frameiea:asset-uri:'

const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i
const VIDEO_EXT_REGEX = /\.(mp4|webm|mov|m4v|ogv)$/i
const AUDIO_EXT_REGEX = /\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i
const OPTIMIZABLE_RASTER_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/bmp',
  'image/avif',
])

export interface AssetKvBackend {
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  del(key: string): Promise<void>
  keys(): Promise<string[]>
}

const defaultKvBackend: AssetKvBackend = {
  get: <T>(key: string) => get<T>(key),
  set: (key: string, value: unknown) => set(key, value),
  del: (key: string) => del(key),
  keys: async () => (await keys()).map((k) => String(k)),
}

interface StoredBlobRecord {
  blob: Blob
  mime: string
  sha256: string
  bytes: number
  width?: number
  height?: number
  durationMs?: number
}

interface UriIndexRecord {
  sha256: string
  mime: string
}

export function getOptimizeRasterPreference(): boolean {
  try {
    const raw = localStorage.getItem(OPTIMIZE_PREF_KEY)
    if (raw === 'false') return false
    return true
  } catch {
    return true
  }
}

export function setOptimizeRasterPreference(enabled: boolean): void {
  try {
    localStorage.setItem(OPTIMIZE_PREF_KEY, enabled ? 'true' : 'false')
  } catch {
    // ignore storage errors
  }
}

export function isSupportedImageFile(file: File): boolean {
  if (file.type) {
    return file.type.startsWith('image/')
  }
  return IMAGE_EXT_REGEX.test(file.name)
}

export function isSupportedVideoFile(file: File): boolean {
  if (file.type) {
    return file.type.startsWith('video/')
  }
  return VIDEO_EXT_REGEX.test(file.name)
}

export function isSupportedMediaFile(file: File): boolean {
  return isSupportedImageFile(file) || isSupportedVideoFile(file)
}

export function isSupportedAudioFile(file: File): boolean {
  if (file.type) {
    return file.type.startsWith('audio/')
  }
  return AUDIO_EXT_REGEX.test(file.name)
}

export function inferAssetKindFromMime(mime: string): 'image' | 'video' | 'audio' {
  const lower = mime.toLowerCase()
  if (lower.startsWith('audio/')) return 'audio'
  if (lower.startsWith('video/')) return 'video'
  return 'image'
}

function fallbackHexDigest(bytes: Uint8Array): string {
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

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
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

function resolveMime(input: Blob | File): string {
  if (input.type && input.type.trim()) return input.type.trim().toLowerCase()
  if ('name' in input && typeof input.name === 'string') {
    const ext = input.name.split('.').pop() ?? ''
    const inferred = extensionToMime(ext)
    if (inferred !== 'application/octet-stream') return inferred
  }
  return 'application/octet-stream'
}

async function optimizeRasterImageBlob(
  blob: Blob,
  mime: string,
  maxDimensionPx: number,
  webpQuality: number,
): Promise<{
  blob: Blob
  mime: string
  width?: number
  height?: number
  optimized: boolean
}> {
  if (
    !OPTIMIZABLE_RASTER_MIMES.has(mime) ||
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return { blob, mime, optimized: false }
  }

  const tempUrl = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Image decode failed'))
      el.src = tempUrl
    })

    const naturalW = img.naturalWidth || img.width
    const naturalH = img.naturalHeight || img.height
    if (!naturalW || !naturalH) {
      return { blob, mime, optimized: false }
    }

    const longest = Math.max(naturalW, naturalH)
    const scale = longest > maxDimensionPx ? maxDimensionPx / longest : 1
    const targetW = Math.max(1, Math.round(naturalW * scale))
    const targetH = Math.max(1, Math.round(naturalH * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return { blob, mime, width: naturalW, height: naturalH, optimized: false }
    }

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, targetW, targetH)

    const encoded = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((res) => resolve(res), 'image/webp', webpQuality)
    })

    if (
      encoded &&
      encoded.type === 'image/webp' &&
      (scale < 1 || encoded.size < blob.size)
    ) {
      return {
        blob: encoded,
        mime: 'image/webp',
        width: targetW,
        height: targetH,
        optimized: true,
      }
    }

    return {
      blob,
      mime,
      width: naturalW,
      height: naturalH,
      optimized: false,
    }
  } catch {
    return { blob, mime, optimized: false }
  } finally {
    URL.revokeObjectURL(tempUrl)
  }
}

async function probeImageDimensions(
  blob: Blob,
  mime: string,
): Promise<{ width?: number; height?: number }> {
  if (
    !mime.startsWith('image/') ||
    typeof Image === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return {}
  }
  const url = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Image probe failed'))
      el.src = url
    })
    return {
      width: img.naturalWidth || img.width || undefined,
      height: img.naturalHeight || img.height || undefined,
    }
  } catch {
    return {}
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function probeAudioDurationMs(blob: Blob): Promise<number | undefined> {
  if (
    typeof Audio === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return undefined
  }
  const url = URL.createObjectURL(blob)
  try {
    const durationSec = await new Promise<number>((resolve, reject) => {
      const audio = new Audio()
      audio.preload = 'metadata'
      const cleanup = () => {
        audio.onloadedmetadata = null
        audio.onerror = null
      }
      audio.onloadedmetadata = () => {
        const d = audio.duration
        cleanup()
        resolve(Number.isFinite(d) && d > 0 ? d : 0)
      }
      audio.onerror = () => {
        cleanup()
        reject(new Error('Audio metadata probe failed'))
      }
      audio.src = url
    })
    return durationSec > 0 ? Math.round(durationSec * 1000) : undefined
  } catch {
    return undefined
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function blobToUint8Array(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer())
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result))
      } else {
        reject(new Error('Failed to read blob bytes'))
      }
    }
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob bytes'))
    reader.readAsArrayBuffer(blob)
  })
}

export function buildContentAddressedAssetUri(sha256: string, mime: string): string {
  const ext = mimeToExtension(mime)
  return `${AUF_ASSET_URI_PREFIX}assets/${sha256.slice(0, 32)}.${ext}`
}

export function buildAssetIdFromHash(sha256: string): string {
  return `ast_${sha256.slice(0, 16)}`
}

export class IndexedDBAssetStore implements AssetStore {
  private readonly kv: AssetKvBackend
  private readonly objectUrlCache = new Map<string, string>()
  private readonly shaToUri = new Map<string, string>()
  private readonly listeners = new Set<(uri: string, objectUrl: string) => void>()

  constructor(kv: AssetKvBackend = defaultKvBackend) {
    this.kv = kv
  }

  subscribe(listener: (uri: string, objectUrl: string) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private createAndCacheObjectUrl(uri: string, blob: Blob): string {
    const existing = this.objectUrlCache.get(uri)
    if (existing) return existing
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return uri
    }
    const objectUrl = URL.createObjectURL(blob)
    this.objectUrlCache.set(uri, objectUrl)
    for (const listener of this.listeners) {
      listener(uri, objectUrl)
    }
    return objectUrl
  }

  peekObjectUrl(uri: string): string | null {
    return this.objectUrlCache.get(uri) ?? null
  }

  async putBlob(input: Blob | File, options: AssetPutOptions = {}): Promise<StoredAssetHandle> {
    const originalMime = resolveMime(input)
    const originalBytes = input.size
    const shouldOptimize = options.optimizeRaster ?? getOptimizeRasterPreference()

    let finalBlob: Blob = input
    let finalMime = originalMime
    let width: number | undefined
    let height: number | undefined
    let durationMs: number | undefined
    let optimized = false

    if (shouldOptimize && OPTIMIZABLE_RASTER_MIMES.has(originalMime)) {
      const opt = await optimizeRasterImageBlob(
        input,
        originalMime,
        options.maxDimensionPx ?? DEFAULT_MAX_IMAGE_DIMENSION_PX,
        options.webpQuality ?? DEFAULT_WEBP_QUALITY,
      )
      finalBlob = opt.blob
      finalMime = opt.mime
      width = opt.width
      height = opt.height
      optimized = opt.optimized
    } else if (originalMime.startsWith('image/')) {
      const dims = await probeImageDimensions(input, originalMime)
      width = dims.width
      height = dims.height
    } else if (originalMime.startsWith('audio/')) {
      durationMs = await probeAudioDurationMs(input)
    }

    const bytes = await blobToUint8Array(finalBlob)
    const sha256 = await computeSha256Hex(bytes)
    const uri = buildContentAddressedAssetUri(sha256, finalMime)
    const id = buildAssetIdFromHash(sha256)

    const existing = await this.kv.get<StoredBlobRecord>(`${ASSET_BLOB_KEY_PREFIX}${sha256}`)
    if (!existing) {
      const record: StoredBlobRecord = {
        blob: finalBlob,
        mime: finalMime,
        sha256,
        bytes: bytes.byteLength,
        ...(width ? { width } : {}),
        ...(height ? { height } : {}),
        ...(durationMs ? { durationMs } : {}),
      }
      await this.kv.set(`${ASSET_BLOB_KEY_PREFIX}${sha256}`, record)
    }

    await this.kv.set(`${ASSET_URI_KEY_PREFIX}${uri}`, {
      sha256,
      mime: finalMime,
    } satisfies UriIndexRecord)
    this.shaToUri.set(sha256, uri)

    const objectUrl = this.createAndCacheObjectUrl(uri, existing?.blob ?? finalBlob)
    const label =
      options.label ?? ('name' in input && typeof input.name === 'string' ? input.name : undefined)
    const origin: AufAssetOrigin = options.origin ?? 'human_upload'

    const asset: AufAsset = {
      id,
      kind: inferAssetKindFromMime(finalMime),
      mime: finalMime,
      uri,
      sha256,
      bytes: existing?.bytes ?? bytes.byteLength,
      ...(width ?? existing?.width ? { width: width ?? existing?.width } : {}),
      ...(height ?? existing?.height ? { height: height ?? existing?.height } : {}),
      ...(durationMs ?? existing?.durationMs
        ? { durationMs: durationMs ?? existing?.durationMs }
        : {}),
      ...(label ? { label } : {}),
      provenance: {
        origin,
        createdAt: Date.now(),
      },
    }

    return {
      asset,
      objectUrl,
      optimized,
      originalBytes,
    }
  }

  async putRawBytes(
    uri: string,
    bytes: Uint8Array,
    mime: string,
    meta?: Partial<Omit<AufAsset, 'uri' | 'mime'>>,
  ): Promise<StoredAssetHandle> {
    const normalizedMime = mime.toLowerCase().trim() || 'application/octet-stream'
    const sha256 = meta?.sha256 || (await computeSha256Hex(bytes))
    const blob = new Blob([bytes as BlobPart], { type: normalizedMime })

    const existing = await this.kv.get<StoredBlobRecord>(`${ASSET_BLOB_KEY_PREFIX}${sha256}`)
    if (!existing) {
      await this.kv.set(`${ASSET_BLOB_KEY_PREFIX}${sha256}`, {
        blob,
        mime: normalizedMime,
        sha256,
        bytes: bytes.byteLength,
        ...(meta?.width ? { width: meta.width } : {}),
        ...(meta?.height ? { height: meta.height } : {}),
        ...(meta?.durationMs ? { durationMs: meta.durationMs } : {}),
      } satisfies StoredBlobRecord)
    }

    const canonicalUri = isAufAssetUri(uri) ? uri : buildContentAddressedAssetUri(sha256, normalizedMime)
    await this.kv.set(`${ASSET_URI_KEY_PREFIX}${canonicalUri}`, {
      sha256,
      mime: normalizedMime,
    } satisfies UriIndexRecord)
    this.shaToUri.set(sha256, canonicalUri)

    const objectUrl = this.createAndCacheObjectUrl(canonicalUri, existing?.blob ?? blob)
    const asset: AufAsset = {
      id: meta?.id || buildAssetIdFromHash(sha256),
      kind: meta?.kind || inferAssetKindFromMime(normalizedMime),
      mime: normalizedMime,
      uri: canonicalUri,
      sha256,
      bytes: bytes.byteLength,
      ...(meta?.width ? { width: meta.width } : {}),
      ...(meta?.height ? { height: meta.height } : {}),
      ...(meta?.durationMs ? { durationMs: meta.durationMs } : {}),
      ...(meta?.label ? { label: meta.label } : {}),
      ...(meta?.provenance ? { provenance: meta.provenance } : {}),
    }

    return {
      asset,
      objectUrl,
      optimized: false,
      originalBytes: bytes.byteLength,
    }
  }

  private async resolveShaForUriOrHash(uriOrSha256: string): Promise<string | null> {
    if (!uriOrSha256) return null
    if (isAufAssetUri(uriOrSha256)) {
      const meta = await this.kv.get<UriIndexRecord>(`${ASSET_URI_KEY_PREFIX}${uriOrSha256}`)
      if (meta?.sha256) return meta.sha256
      return null
    }
    return uriOrSha256
  }

  async getBlob(uriOrSha256: string): Promise<Blob | null> {
    const sha = await this.resolveShaForUriOrHash(uriOrSha256)
    if (!sha) return null
    const rec = await this.kv.get<StoredBlobRecord>(`${ASSET_BLOB_KEY_PREFIX}${sha}`)
    return rec?.blob ?? null
  }

  async resolveObjectUrl(uri: string): Promise<string | null> {
    if (!isAufAssetUri(uri)) return uri
    const cached = this.objectUrlCache.get(uri)
    if (cached) return cached
    const blob = await this.getBlob(uri)
    if (!blob) return null
    return this.createAndCacheObjectUrl(uri, blob)
  }

  async has(uriOrSha256: string): Promise<boolean> {
    const sha = await this.resolveShaForUriOrHash(uriOrSha256)
    if (!sha) return false
    const rec = await this.kv.get<StoredBlobRecord>(`${ASSET_BLOB_KEY_PREFIX}${sha}`)
    return Boolean(rec)
  }

  async gcUnreferenced(referencedUris: Set<string>): Promise<number> {
    const allKeys = await this.kv.keys()
    const keptShas = new Set<string>()
    const orphanUriKeys: string[] = []

    for (const key of allKeys) {
      if (key.startsWith(ASSET_URI_KEY_PREFIX)) {
        const uri = key.slice(ASSET_URI_KEY_PREFIX.length)
        const meta = await this.kv.get<UriIndexRecord>(key)
        if (referencedUris.has(uri) && meta?.sha256) {
          keptShas.add(meta.sha256)
        } else {
          orphanUriKeys.push(key)
          const cached = this.objectUrlCache.get(uri)
          if (cached && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
            URL.revokeObjectURL(cached)
          }
          this.objectUrlCache.delete(uri)
        }
      }
    }

    for (const key of orphanUriKeys) {
      await this.kv.del(key)
    }

    let deletedBlobs = 0
    for (const key of allKeys) {
      if (key.startsWith(ASSET_BLOB_KEY_PREFIX)) {
        const sha = key.slice(ASSET_BLOB_KEY_PREFIX.length)
        if (!keptShas.has(sha)) {
          await this.kv.del(key)
          this.shaToUri.delete(sha)
          deletedBlobs += 1
        }
      }
    }

    return deletedBlobs
  }
}

export const assetStore = new IndexedDBAssetStore()

export async function storeImageFileToAsset(
  file: File,
  lang: Lang = 'en',
  options?: AssetPutOptions,
  store: AssetStore = assetStore,
): Promise<StoredAssetHandle> {
  if (!isSupportedImageFile(file)) {
    throw new Error(t(lang, 'storage.invalidFileType'))
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error(t(lang, 'storage.fileTooLarge'))
  }
  return store.putBlob(file, options)
}

export async function storeMediaFileToAsset(
  file: File,
  lang: Lang = 'en',
  options?: AssetPutOptions,
  store: AssetStore = assetStore,
): Promise<{ handle: StoredAssetHandle; kind: 'image' | 'video' }> {
  if (isSupportedVideoFile(file)) {
    if (file.size > MAX_VIDEO_FILE_BYTES) {
      throw new Error(t(lang, 'storage.fileTooLarge'))
    }
    const handle = await store.putBlob(file, {
      ...options,
      optimizeRaster: false,
      label: options?.label ?? file.name,
    })
    return { handle, kind: 'video' }
  }
  const handle = await storeImageFileToAsset(file, lang, options, store)
  return { handle, kind: 'image' }
}

export async function storeAudioFileToAsset(
  file: File,
  lang: Lang = 'en',
  store: AssetStore = assetStore,
): Promise<StoredAssetHandle> {
  if (!isSupportedAudioFile(file)) {
    throw new Error(t(lang, 'animatic.audioInvalidType'))
  }
  if (file.size > MAX_AUDIO_FILE_BYTES) {
    throw new Error(t(lang, 'animatic.audioTooLarge'))
  }
  return store.putBlob(file, { optimizeRaster: false, label: file.name, origin: 'human_upload' })
}

/**
 * Migrate any legacy inline `data:` image/audio URIs inside a document into `AssetStore`
 * (`auf-asset://assets/<sha256>.<ext>` + root `doc.assets`), drastically shrinking stored JSON size.
 */
export async function extractInlineAssetsFromDocument(
  doc: StoryboardDocument,
  store: AssetStore = assetStore,
  options?: { optimizeRaster?: boolean },
): Promise<{ doc: StoryboardDocument; extractedCount: number; savedBytes: number }> {
  let extractedCount = 0
  let savedBytes = 0
  const nextAssets: Record<string, AufAsset> = { ...(doc.assets ?? {}) }

  const nextCuts = []
  for (const cut of doc.cuts) {
    const nextCandidates = []
    for (const cand of cut.visuals.candidates) {
      if (!cand.url.startsWith('data:')) {
        nextCandidates.push(cand)
        continue
      }
      const parsed = parseDataUrl(cand.url)
      if (!parsed) {
        nextCandidates.push(cand)
        continue
      }
      const blob = new Blob([parsed.bytes as BlobPart], { type: parsed.mime })
      const handle = await store.putBlob(blob, {
        optimizeRaster: options?.optimizeRaster ?? false,
        label: cand.label,
        origin: cand.provenance?.origin ?? 'human_upload',
      })
      nextAssets[handle.asset.id] = {
        ...handle.asset,
        ...(cand.provenance ? { provenance: cand.provenance } : {}),
      }
      savedBytes += Math.max(0, cand.url.length - handle.asset.uri.length)
      extractedCount += 1
      nextCandidates.push({
        ...cand,
        assetId: handle.asset.id,
        url: handle.asset.uri,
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

  let nextAudioTracks = doc.audioTracks
  if (doc.audioTracks && doc.audioTracks.length > 0) {
    const updatedTracks = []
    for (const track of doc.audioTracks) {
      const updatedClips = []
      for (const clip of track.clips) {
        if (!clip.uri || !clip.uri.startsWith('data:')) {
          updatedClips.push(clip)
          continue
        }
        const parsed = parseDataUrl(clip.uri)
        if (!parsed) {
          updatedClips.push(clip)
          continue
        }
        const blob = new Blob([parsed.bytes as BlobPart], { type: parsed.mime })
        const handle = await store.putBlob(blob, {
          optimizeRaster: false,
          label: clip.name,
          origin: 'human_upload',
        })
        nextAssets[handle.asset.id] = handle.asset
        savedBytes += Math.max(0, clip.uri.length - handle.asset.uri.length)
        extractedCount += 1
        updatedClips.push({
          ...clip,
          assetId: handle.asset.id,
          uri: handle.asset.uri,
        })
      }
      updatedTracks.push({ ...track, clips: updatedClips })
    }
    nextAudioTracks = updatedTracks
  }

  if (extractedCount === 0) {
    return { doc, extractedCount: 0, savedBytes: 0 }
  }

  return {
    doc: {
      ...doc,
      assets: nextAssets,
      cuts: nextCuts,
      ...(nextAudioTracks ? { audioTracks: nextAudioTracks } : {}),
    },
    extractedCount,
    savedBytes,
  }
}

/**
 * Pre-warm in-memory `blob:` Object URLs for all `auf-asset://` entries in a document.
 * Never rejects: one damaged blob must not keep the rest of the board from opening.
 * Resolves with the URIs whose bytes are missing or unreadable.
 */
export async function hydrateDocumentAssetUrls(
  doc: StoryboardDocument,
  store: AssetStore = assetStore,
): Promise<string[]> {
  const uris = new Set<string>()
  for (const cut of doc.cuts) {
    for (const cand of cut.visuals.candidates) {
      if (isAufAssetUri(cand.url)) uris.add(cand.url)
    }
  }
  for (const track of doc.audioTracks ?? []) {
    for (const clip of track.clips) {
      if (isAufAssetUri(clip.uri)) uris.add(clip.uri)
    }
  }
  const unreadable: string[] = []
  await Promise.all(
    [...uris].map(async (uri) => {
      const resolved = await store.resolveObjectUrl(uri).catch(() => null)
      if (!resolved) unreadable.push(uri)
    }),
  )
  return unreadable
}

/** Resolve any `auf-asset://` URI to a browser-renderable `blob:` URL; pass through other URLs. */
export async function resolveRenderableMediaUrl(
  url: string,
  store: AssetStore = assetStore,
): Promise<string> {
  if (!isAufAssetUri(url)) return resolvePublicUrl(url)
  const resolved = await store.resolveObjectUrl(url)
  return resolved ?? url
}

/** Resolve `auf-asset://` bytes for `.aufz` packing or folder writing. */
export async function resolveAssetBytesForPack(
  uri: string,
  store: AssetStore = assetStore,
): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (!isAufAssetUri(uri)) return null
  const blob = await store.getBlob(uri)
  if (!blob) return null
  const bytes = await blobToUint8Array(blob)
  const ext = uri.split('.').pop() ?? ''
  const mime = blob.type || extensionToMime(ext)
  return { bytes, mime }
}

/**
 * Materialize a standalone portable copy of a document where `auf-asset://` URIs are inlined as
 * `data:` URLs (used for portable `.auf.json` exports so recipients receive a self-contained file).
 */
export async function materializeDocumentWithDataUrls(
  doc: StoryboardDocument,
  store: AssetStore = assetStore,
): Promise<StoryboardDocument> {
  const dataUrlCache = new Map<string, string>()

  const toDataUrl = async (uri: string): Promise<string> => {
    if (!isAufAssetUri(uri)) return uri
    const hit = dataUrlCache.get(uri)
    if (hit) return hit
    const resolved = await resolveAssetBytesForPack(uri, store)
    if (!resolved) return uri
    const dataUrl = binaryToDataUrl(resolved.bytes, resolved.mime)
    dataUrlCache.set(uri, dataUrl)
    return dataUrl
  }

  const nextCuts = []
  for (const cut of doc.cuts) {
    const nextCandidates = []
    for (const cand of cut.visuals.candidates) {
      if (isAufAssetUri(cand.url)) {
        nextCandidates.push({
          ...cand,
          url: await toDataUrl(cand.url),
        })
      } else {
        nextCandidates.push(cand)
      }
    }
    nextCuts.push({
      ...cut,
      visuals: {
        ...cut.visuals,
        candidates: nextCandidates,
      },
    })
  }

  let nextAudioTracks = doc.audioTracks
  if (doc.audioTracks && doc.audioTracks.length > 0) {
    const materializedTracks = []
    for (const track of doc.audioTracks) {
      const materializedClips = []
      for (const clip of track.clips) {
        if (clip.uri && isAufAssetUri(clip.uri)) {
          materializedClips.push({
            ...clip,
            uri: await toDataUrl(clip.uri),
          })
        } else {
          materializedClips.push(clip)
        }
      }
      materializedTracks.push({ ...track, clips: materializedClips })
    }
    nextAudioTracks = materializedTracks
  }

  return {
    ...doc,
    cuts: nextCuts,
    ...(nextAudioTracks ? { audioTracks: nextAudioTracks } : {}),
  }
}
