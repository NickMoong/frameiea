import type { AssetStore } from '@/adapters/ports/assetStore'
import type { StoryboardDocument } from '@/types/storyboard'

export type SharePrivacyMode = 'url_hash' | 'e2ee_link' | 'collab_review'

export interface SharePublishResult {
  mode: SharePrivacyMode
  url: string
  hash?: string
  expiresAt?: number
  strippedAssetsCount: number
  tooLarge: boolean
  payloadChars: number
}

export interface ShareResolveResult {
  doc: StoryboardDocument
  readOnly: boolean
  mode: SharePrivacyMode
}

export interface ShareAdapter {
  readonly supportedModes: readonly SharePrivacyMode[]
  publish(
    doc: StoryboardDocument,
    assets?: AssetStore,
    mode?: SharePrivacyMode,
    baseUrl?: string,
  ): Promise<SharePublishResult>
  resolve(locationOrToken: string): Promise<ShareResolveResult | null>
}
