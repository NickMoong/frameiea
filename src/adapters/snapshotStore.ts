/**
 * Local IndexedDB store for named Storyboard Version Snapshots (`frameiea:snapshots:v1`).
 * Injectable KV backend keeps tests 100% deterministic in Node without DOM.
 */
import { get as idbGet, set as idbSet } from 'idb-keyval'
import {
  createStoryboardSnapshot,
  type StoryboardSnapshot,
} from '@/core/snapshots'
import type { StoryboardDocument } from '@/types/storyboard'

export const SNAPSHOTS_STORAGE_KEY = 'frameiea:snapshots:v1'
const MAX_SNAPSHOTS_PER_DOC = 30

export interface SnapshotKvBackend {
  get<T>(key: string): Promise<T | undefined>
  set<T>(key: string, value: T): Promise<void>
}

const defaultKv: SnapshotKvBackend = {
  get: <T>(key: string) => idbGet<T>(key),
  set: <T>(key: string, value: T) => idbSet(key, value),
}

export class SnapshotStore {
  private readonly kv: SnapshotKvBackend

  constructor(kv: SnapshotKvBackend = defaultKv) {
    this.kv = kv
  }

  private async readAll(): Promise<StoryboardSnapshot[]> {
    try {
      const raw = await this.kv.get<StoryboardSnapshot[]>(SNAPSHOTS_STORAGE_KEY)
      return Array.isArray(raw) ? raw : []
    } catch {
      return []
    }
  }

  async listForDoc(docId: string): Promise<StoryboardSnapshot[]> {
    const all = await this.readAll()
    return all
      .filter((s) => s.docId === docId)
      .sort((a, b) => b.createdAt - a.createdAt)
  }

  async saveSnapshot(
    doc: StoryboardDocument,
    label: string,
    opts: { note?: string; author?: string } = {},
  ): Promise<{ snapshot: StoryboardSnapshot; docSnapshots: StoryboardSnapshot[] }> {
    const snapshot = createStoryboardSnapshot(doc, label, opts)
    const all = await this.readAll()
    const others = all.filter((s) => s.docId !== doc.id)
    const sameDoc = [snapshot, ...all.filter((s) => s.docId === doc.id)].slice(
      0,
      MAX_SNAPSHOTS_PER_DOC,
    )
    await this.kv.set(SNAPSHOTS_STORAGE_KEY, [...sameDoc, ...others])
    return { snapshot, docSnapshots: sameDoc }
  }

  async deleteSnapshot(docId: string, snapshotId: string): Promise<StoryboardSnapshot[]> {
    const all = await this.readAll()
    const next = all.filter((s) => s.id !== snapshotId)
    await this.kv.set(SNAPSHOTS_STORAGE_KEY, next)
    return next
      .filter((s) => s.docId === docId)
      .sort((a, b) => b.createdAt - a.createdAt)
  }
}

export const snapshotStore = new SnapshotStore()
