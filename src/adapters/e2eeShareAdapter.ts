/**
 * Zero-Knowledge E2EE Share Adapter (`E2EEShortLinkShareAdapter`) + Offline `.aufz.enc` Bundles.
 *
 * Security design:
 * 1. Packs the complete AUF v3 storyboard + deduplicated `assets/` into a binary `.aufz` ZIP.
 * 2. Generates a fresh 256-bit AES-GCM key in the browser and encrypts the `.aufz` payload.
 * 3. Uploads ONLY opaque encrypted bytes (`FAUF_E2EE_V1`) to the configured Share Endpoint
 *    (Cloudflare R2 / Firebase Storage / Supabase / Self-Hosted), receiving a short `shareId`.
 * 4. Returns `https://<origin>/s/<shareId>#key=<43-char-base64url>` — the decryption key lives
 *    strictly in the URL hash fragment and is NEVER transmitted to any server.
 * 5. Also supports zero-server offline encrypted `.aufz.enc` file export & decryption.
 */
import { assetStore, resolveAssetBytesForPack } from '@/adapters/assetStore'
import type { AssetStore } from '@/adapters/ports/assetStore'
import type {
  ShareAdapter,
  SharePrivacyMode,
  SharePublishResult,
  ShareResolveResult,
} from '@/adapters/ports/shareAdapter'
import { packAufArchive, unpackAufArchive } from '@/core/archive'
import {
  buildE2eeShareUrl,
  decryptBytesE2ee,
  encryptBytesE2ee,
  parseE2eeShareLocation,
} from '@/core/e2ee'
import type { StoryboardDocument } from '@/types/storyboard'

export const E2EE_MAX_SHARE_BYTES = 25 * 1024 * 1024 // 25 MiB guard for anonymous links
export const E2EE_DEFAULT_TTL_DAYS = 30
export const AUFZ_ENC_EXTENSION = '.aufz.enc'

export interface EncryptedAufzBundleResult {
  envelopeBytes: Uint8Array
  keyBase64Url: string
  assetCount: number
  bytes: number
}

/**
 * Packs a storyboard + all its `auf-asset://` media into `.aufz` and encrypts it
 * client-side with a fresh (or supplied) 256-bit AES-GCM key.
 */
export async function createEncryptedAufzBundle(
  doc: StoryboardDocument,
  assets: AssetStore = assetStore,
  existingKeyBase64Url?: string,
): Promise<EncryptedAufzBundleResult> {
  const packed = await packAufArchive(doc, {
    resolveAssetBytes: (uri) => resolveAssetBytesForPack(uri, assets),
  })
  const { envelopeBytes, keyBase64Url } = await encryptBytesE2ee(
    packed.bytes,
    existingKeyBase64Url,
  )
  return {
    envelopeBytes,
    keyBase64Url,
    assetCount: packed.manifest.assetCount,
    bytes: envelopeBytes.byteLength,
  }
}

/**
 * Decrypts a `.aufz.enc` envelope with the supplied 256-bit base64url key,
 * unpacks the `.aufz` archive, and restores every bundled media file into `AssetStore`.
 */
export async function decryptEncryptedAufzBundle(
  envelopeBytes: Uint8Array,
  keyBase64Url: string,
  assets: AssetStore = assetStore,
): Promise<{ doc: StoryboardDocument; restoredAssetsCount: number }> {
  const plainZip = await decryptBytesE2ee(envelopeBytes, keyBase64Url)
  const unpacked = await unpackAufArchive(plainZip, {
    storeAssetBytes: async (_uri, bytes, mime) => {
      const copy = new Uint8Array(bytes.byteLength)
      copy.set(bytes)
      const handle = await assets.putBlob(new Blob([copy], { type: mime }), {
        optimizeRaster: false,
      })
      return handle.asset.uri
    },
  })
  if (!unpacked.ok) {
    throw new Error(unpacked.reason || 'Decrypted archive is not a valid .aufz storyboard.')
  }
  return { doc: unpacked.doc, restoredAssetsCount: unpacked.restoredAssetsCount }
}

export interface E2eeShareAdapterOptions {
  /** Base URL of any Open-Core / R2 / Firebase / Supabase share endpoint (e.g. `https://share.frameiea.com`). */
  endpointUrl: string
  /** Optional public origin for generated viewer URLs (defaults to `window.location.origin`). */
  viewerOrigin?: string
  /** Expiration window for anonymous E2EE links in days (default: 30). */
  ttlDays?: number
  /** Maximum encrypted payload size in bytes (default: 25 MiB). */
  maxBytes?: number
  /** Optional Bearer token if user is authenticated for permanent links. */
  authToken?: string
  fetchImpl?: typeof fetch
}

export class E2EEShortLinkShareAdapter implements ShareAdapter {
  readonly supportedModes = ['e2ee_link'] as const
  private readonly endpointUrl: string
  private readonly viewerOrigin: string
  private readonly ttlDays: number
  private readonly maxBytes: number
  private readonly authToken?: string
  private readonly fetchImpl: typeof fetch

  constructor(options: E2eeShareAdapterOptions) {
    this.endpointUrl = options.endpointUrl.trim().replace(/\/+$/, '')
    this.viewerOrigin =
      options.viewerOrigin?.replace(/\/+$/, '') ||
      (typeof window !== 'undefined' ? window.location.origin : 'https://frameiea.com')
    this.ttlDays = options.ttlDays ?? E2EE_DEFAULT_TTL_DAYS
    this.maxBytes = options.maxBytes ?? E2EE_MAX_SHARE_BYTES
    this.authToken = options.authToken
    this.fetchImpl = options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init))
  }

  async publish(
    doc: StoryboardDocument,
    assets: AssetStore = assetStore,
    _mode: SharePrivacyMode = 'e2ee_link',
  ): Promise<SharePublishResult> {
    if (!this.endpointUrl) {
      throw new Error(
        'E2EE Share Endpoint URL is not configured. Set it in Cloud & E2EE settings or export an offline .aufz.enc bundle.',
      )
    }

    const bundle = await createEncryptedAufzBundle(doc, assets)
    if (bundle.bytes > this.maxBytes) {
      return {
        mode: 'e2ee_link',
        url: '',
        strippedAssetsCount: 0,
        tooLarge: true,
        payloadChars: bundle.bytes,
      }
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'X-Frameiea-Cipher': 'FAUF_E2EE_V1',
      'X-Frameiea-Expires-Days': String(this.ttlDays),
    }
    if (this.authToken) {
      headers.Authorization = `Bearer ${this.authToken}`
    }

    const bodyCopy = new Uint8Array(bundle.envelopeBytes.byteLength)
    bodyCopy.set(bundle.envelopeBytes)

    const res = await this.fetchImpl(`${this.endpointUrl}/shares`, {
      method: 'POST',
      headers,
      body: new Blob([bodyCopy], { type: 'application/octet-stream' }),
    })

    if (!res.ok) {
      const msg = await res.text().catch(() => '')
      throw new Error(`E2EE share upload failed (HTTP ${res.status}): ${msg.slice(0, 160)}`)
    }

    const data = (await res.json()) as {
      id?: string
      shareId?: string
      expiresAt?: number
    }
    const shareId = data.shareId || data.id
    if (!shareId) {
      throw new Error('Share server did not return a shareId.')
    }

    const url = buildE2eeShareUrl(this.viewerOrigin, shareId, bundle.keyBase64Url)
    return {
      mode: 'e2ee_link',
      url,
      expiresAt: data.expiresAt ?? Date.now() + this.ttlDays * 86_400_000,
      strippedAssetsCount: 0,
      tooLarge: false,
      payloadChars: url.length,
    }
  }

  async resolve(
    locationOrToken: string,
    assets: AssetStore = assetStore,
  ): Promise<ShareResolveResult | null> {
    if (!this.endpointUrl) return null
    let pathname = ''
    let hash = ''
    try {
      const parsed = new URL(locationOrToken, this.viewerOrigin)
      pathname = parsed.pathname
      hash = parsed.hash
    } catch {
      hash = locationOrToken
    }

    const parsedLink = parseE2eeShareLocation(pathname, hash)
    if (!parsedLink) return null

    const res = await this.fetchImpl(
      `${this.endpointUrl}/shares/${encodeURIComponent(parsedLink.shareId)}`,
      { method: 'GET' },
    )
    if (!res.ok) {
      throw new Error(`Encrypted share not found or expired (HTTP ${res.status}).`)
    }

    const buf = await res.arrayBuffer()
    const envelopeBytes = new Uint8Array(buf)
    const { doc } = await decryptEncryptedAufzBundle(
      envelopeBytes,
      parsedLink.keyBase64Url,
      assets,
    )
    return {
      doc,
      readOnly: true,
      mode: 'e2ee_link',
    }
  }
}
