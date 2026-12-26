import { get, set } from 'idb-keyval'
import { assetStore as defaultAssetStore } from '@/adapters/assetStore'
import type { AssetStore } from '@/adapters/ports/assetStore'
import { isAufAssetUri } from '@/core/canvasView'
import type { CellRef } from '@/core/cellRefs'
import { makeStoryboardId } from '@/core/schema'
import type { CutSketch, StoryStyleBible } from '@/types/storyboard'

export const PROJECT_LIBRARY_KEY = 'frameiea:asset-library:v1'

export type LibraryItemKind = 'visual' | 'character' | 'style' | 'stamp'

interface LibraryItemBase {
  id: string
  projectId: string
  title: string
  createdAt: number
  updatedAt: number
}

export interface VisualLibraryItem extends LibraryItemBase {
  kind: 'visual'
  mediaKind: 'image' | 'video'
  uri: string
  assetId?: string
  promptUsed?: string
  negativeUsed?: string
  seed?: number
  adapterId?: string
}

export interface CharacterLibraryItem extends LibraryItemBase {
  kind: 'character'
  ref: CellRef
  imageUri?: string
  assetId?: string
}

export interface StyleLibraryItem extends LibraryItemBase {
  kind: 'style'
  styleBible: StoryStyleBible
}

export interface StampLibraryItem extends LibraryItemBase {
  kind: 'stamp'
  sketch: CutSketch
}

export type ProjectLibraryItem =
  | VisualLibraryItem
  | CharacterLibraryItem
  | StyleLibraryItem
  | StampLibraryItem

export interface LibraryKvBackend {
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
}

const defaultLibraryKv: LibraryKvBackend = {
  get: <T>(key: string) => get<T>(key),
  set: (key: string, value: unknown) => set(key, value),
}

export class ProjectLibraryStore {
  private readonly kv: LibraryKvBackend
  private readonly assets: AssetStore

  constructor(
    kv: LibraryKvBackend = defaultLibraryKv,
    assets: AssetStore = defaultAssetStore,
  ) {
    this.kv = kv
    this.assets = assets
  }

  async listAll(): Promise<ProjectLibraryItem[]> {
    try {
      const items = await this.kv.get<ProjectLibraryItem[]>(PROJECT_LIBRARY_KEY)
      return Array.isArray(items) ? items : []
    } catch {
      return []
    }
  }

  async listByProject(projectId: string): Promise<ProjectLibraryItem[]> {
    const all = await this.listAll()
    return all.filter((item) => item.projectId === projectId)
  }

  async addItem(
    input:
      | Omit<VisualLibraryItem, 'id' | 'createdAt' | 'updatedAt'>
      | Omit<CharacterLibraryItem, 'id' | 'createdAt' | 'updatedAt'>
      | Omit<StyleLibraryItem, 'id' | 'createdAt' | 'updatedAt'>
      | Omit<StampLibraryItem, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<{ item: ProjectLibraryItem; items: ProjectLibraryItem[] }> {
    const now = Date.now()
    const item: ProjectLibraryItem = {
      ...input,
      id: makeStoryboardId('lib'),
      createdAt: now,
      updatedAt: now,
    } as ProjectLibraryItem

    const existing = await this.listAll()
    const next = [item, ...existing]
    await this.kv.set(PROJECT_LIBRARY_KEY, next)

    // Pre-warm object URL if visual/character points to local AssetStore
    if (item.kind === 'visual' && isAufAssetUri(item.uri)) {
      void this.assets.resolveObjectUrl(item.uri)
    } else if (item.kind === 'character' && isAufAssetUri(item.imageUri)) {
      void this.assets.resolveObjectUrl(item.imageUri)
    }

    return { item, items: next }
  }

  async removeItem(id: string): Promise<ProjectLibraryItem[]> {
    const existing = await this.listAll()
    const next = existing.filter((item) => item.id !== id)
    await this.kv.set(PROJECT_LIBRARY_KEY, next)
    return next
  }

  async hydrateItemAssetUrls(items?: ProjectLibraryItem[]): Promise<void> {
    const list = items ?? (await this.listAll())
    const uris = new Set<string>()
    for (const item of list) {
      if (item.kind === 'visual' && isAufAssetUri(item.uri)) {
        uris.add(item.uri)
      } else if (item.kind === 'character' && isAufAssetUri(item.imageUri)) {
        uris.add(item.imageUri)
      }
    }
    await Promise.allSettled([...uris].map((u) => this.assets.resolveObjectUrl(u)))
  }

  async collectReferencedAssetUris(): Promise<Set<string>> {
    const list = await this.listAll()
    const uris = new Set<string>()
    for (const item of list) {
      if (item.kind === 'visual' && isAufAssetUri(item.uri)) {
        uris.add(item.uri)
      } else if (item.kind === 'character' && isAufAssetUri(item.imageUri)) {
        uris.add(item.imageUri)
      }
    }
    return uris
  }
}

export const projectLibraryStore = new ProjectLibraryStore()
