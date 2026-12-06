/**
 * Local persistence for installed Open Community Packs (Stamp Packs & Template Packs).
 * Stored in IndexedDB (`frameiea:community-packs:v1`) with an injectable KV backend for tests.
 */
import { get as idbGet, set as idbSet } from 'idb-keyval'
import {
  normalizeCommunityPackUrl,
  parseCommunityPackJson,
  type CommunityPack,
  type CommunityStampDefinition,
  type CommunityTemplateDefinition,
} from '@/core/communityHub'

export const COMMUNITY_PACKS_KEY = 'frameiea:community-packs:v1'

export interface CommunityHubKvBackend {
  get<T>(key: string): Promise<T | undefined>
  set<T>(key: string, value: T): Promise<void>
}

const defaultKv: CommunityHubKvBackend = {
  get: <T>(key: string) => idbGet<T>(key),
  set: <T>(key: string, value: T) => idbSet(key, value),
}

export class CommunityHubStore {
  private readonly kv: CommunityHubKvBackend

  constructor(kv: CommunityHubKvBackend = defaultKv) {
    this.kv = kv
  }

  async listInstalledPacks(): Promise<CommunityPack[]> {
    try {
      const raw = await this.kv.get<CommunityPack[]>(COMMUNITY_PACKS_KEY)
      return Array.isArray(raw) ? raw : []
    } catch {
      return []
    }
  }

  async installPack(pack: CommunityPack): Promise<CommunityPack[]> {
    const existing = await this.listInstalledPacks()
    const next = [pack, ...existing.filter((p) => p.id !== pack.id)]
    await this.kv.set(COMMUNITY_PACKS_KEY, next)
    return next
  }

  async uninstallPack(packId: string): Promise<CommunityPack[]> {
    const existing = await this.listInstalledPacks()
    const next = existing.filter((p) => p.id !== packId)
    await this.kv.set(COMMUNITY_PACKS_KEY, next)
    return next
  }

  async installFromJson(rawJson: string, sourceUrl?: string): Promise<{
    pack: CommunityPack
    packs: CommunityPack[]
  }> {
    const pack = parseCommunityPackJson(rawJson, sourceUrl)
    const packs = await this.installPack(pack)
    return { pack, packs }
  }

  async installFromUrl(
    rawUrl: string,
    fetchImpl: typeof fetch = fetch,
  ): Promise<{ pack: CommunityPack; packs: CommunityPack[] }> {
    const normalizedUrl = normalizeCommunityPackUrl(rawUrl)
    const res = await fetchImpl(normalizedUrl, { method: 'GET' })
    if (!res.ok) {
      throw new Error(`Failed to fetch community pack (HTTP ${res.status}).`)
    }
    const text = await res.text()
    return this.installFromJson(text, normalizedUrl)
  }
}

export function collectInstalledStamps(
  packs: CommunityPack[],
): Array<CommunityStampDefinition & { packId: string; packTitle: string }> {
  const out: Array<CommunityStampDefinition & { packId: string; packTitle: string }> = []
  for (const pack of packs) {
    if (pack.kind !== 'stamp_pack' || !pack.stamps) continue
    for (const stamp of pack.stamps) {
      out.push({ ...stamp, packId: pack.id, packTitle: pack.title })
    }
  }
  return out
}

export function collectInstalledTemplates(
  packs: CommunityPack[],
): Array<CommunityTemplateDefinition & { packId: string; packTitle: string }> {
  const out: Array<CommunityTemplateDefinition & { packId: string; packTitle: string }> = []
  for (const pack of packs) {
    if (pack.kind !== 'template_pack' || !pack.templates) continue
    for (const tpl of pack.templates) {
      out.push({ ...tpl, packId: pack.id, packTitle: pack.title })
    }
  }
  return out
}

export const communityHubStore = new CommunityHubStore()
