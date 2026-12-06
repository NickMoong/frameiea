import type { AssetStore } from '@/adapters/ports/assetStore'
import type {
  ShareAdapter,
  SharePrivacyMode,
  SharePublishResult,
  ShareResolveResult,
} from '@/adapters/ports/shareAdapter'
import { createShareLink, parseShareHash } from '@/core/shareLink'
import type { StoryboardDocument } from '@/types/storyboard'

/**
 * Zero-server ShareAdapter implementation (Phase 0 / Stage 1).
 * Encodes text/sketch/overlay/external-URL boards into `#share=v1.<deflate-base64url>` hashes.
 * Future Phase 4 `E2EEShortLinkShareAdapter` will implement the exact same `ShareAdapter` port.
 */
export class ZeroServerShareAdapter implements ShareAdapter {
  readonly supportedModes = ['url_hash'] as const

  async publish(
    doc: StoryboardDocument,
    _assets?: AssetStore,
    mode: SharePrivacyMode = 'url_hash',
    baseUrl?: string,
  ): Promise<SharePublishResult> {
    if (mode !== 'url_hash') {
      throw new Error(`Share mode "${mode}" requires an optional cloud ShareAdapter`)
    }
    const res = await createShareLink(doc, baseUrl)
    return {
      mode: 'url_hash',
      url: res.url,
      hash: res.hash,
      strippedAssetsCount: res.strippedImagesCount,
      tooLarge: res.tooLarge,
      payloadChars: res.payloadChars,
    }
  }

  async resolve(locationOrToken: string): Promise<ShareResolveResult | null> {
    const hashStart = locationOrToken.indexOf('#share=')
    const hash = hashStart >= 0 ? locationOrToken.slice(hashStart) : locationOrToken
    const doc = await parseShareHash(hash)
    if (!doc) return null
    return {
      doc,
      readOnly: true,
      mode: 'url_hash',
    }
  }
}

export const zeroServerShareAdapter = new ZeroServerShareAdapter()
