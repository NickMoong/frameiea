import type { AufAsset, AufAssetOrigin } from '@/types/storyboard'

export interface AssetPutOptions {
  /** Default true: downscale & encode raster PNG/JPG/BMP/WebP to max 2048px WebP (q=0.88). Skips GIF/SVG/audio/video. */
  optimizeRaster?: boolean
  maxDimensionPx?: number
  webpQuality?: number
  label?: string
  origin?: AufAssetOrigin
}

export interface StoredAssetHandle {
  asset: AufAsset
  /** Cached browser object URL (`blob:...`) ready for immediate `<img src>` or `<audio src>` rendering. */
  objectUrl: string
  /** True when raster optimization actually reduced file size. */
  optimized: boolean
  originalBytes: number
}

export interface AssetStore {
  /** Store a Blob/File under content-addressed `auf-asset://assets/<sha256>.<ext>` (deduplicated). */
  putBlob(input: Blob | File, options?: AssetPutOptions): Promise<StoredAssetHandle>
  /** Store raw bytes directly under an explicit `auf-asset://...` URI (e.g. when unpacking `.aufz` or local folders). */
  putRawBytes(
    uri: string,
    bytes: Uint8Array,
    mime: string,
    meta?: Partial<Omit<AufAsset, 'uri' | 'mime'>>,
  ): Promise<StoredAssetHandle>
  /** Retrieve the binary Blob for a given `auf-asset://...` URI or SHA-256 hash. */
  getBlob(uriOrSha256: string): Promise<Blob | null>
  /** Resolve an `auf-asset://...` URI to a cached `blob:` URL for DOM rendering. */
  resolveObjectUrl(uri: string): Promise<string | null>
  /** Synchronously return an already-cached `blob:` URL if warm in memory. */
  peekObjectUrl(uri: string): string | null
  /** Check whether an asset URI or SHA-256 already exists in the local store. */
  has(uriOrSha256: string): Promise<boolean>
  /** Remove blobs not referenced by any active project, returning deleted blob count. */
  gcUnreferenced(referencedUris: Set<string>): Promise<number>
}
