import { vi } from 'vitest'
import type { StoryboardDocument } from '@/types/storyboard'

export const DOC_KEY = 'frameiea:doc:'
export const BLOB_KEY = 'frameiea:asset-blob:'
export const LIST_KEY = 'frameiea:project-list:v1'

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let isSaving = () => false
/** Waits out the 250 ms save debounce, then for the write of the last opened studio to finish. */
export const savesSettled = async () => {
  await sleep(320)
  await vi.waitFor(
    () => {
      if (isSaving()) throw new Error('the board is still being saved')
    },
    { timeout: 4000, interval: 10 },
  )
}

type FailRule = (key: string) => Error | null

/** In-memory stand-in for `idb-keyval` whose reads and writes can be made to fail. */
function createFakeIdb(entries: Iterable<[string, unknown]>, failGet?: FailRule) {
  const mem = new Map(entries)
  const hooks: { failSet?: FailRule; failGet?: FailRule } = { failGet }
  const tick = () => new Promise<void>((resolve) => setImmediate(resolve))

  const setMany = async (writes: [IDBValidKey, unknown][]) => {
    await tick()
    for (const [key] of writes) {
      const err = hooks.failSet?.(String(key))
      if (err) throw err
    }
    for (const [key, value] of writes) mem.set(String(key), value)
  }
  return {
    mem,
    hooks,
    setMany,
    set: (key: IDBValidKey, value: unknown) => setMany([[key, value]]),
    get: async (key: IDBValidKey) => {
      await tick()
      const err = hooks.failGet?.(String(key))
      if (err) throw err
      return mem.get(String(key))
    },
    del: async (key: IDBValidKey) => {
      await tick()
      mem.delete(String(key))
    },
    keys: async () => {
      await tick()
      return [...mem.keys()]
    },
    clear: async () => mem.clear(),
  }
}

/** Starts the app store with its own copy of the given storage contents, like a freshly opened tab. */
export async function openStudio(storage: Iterable<[string, unknown]> = [], failGet?: FailRule) {
  const idb = createFakeIdb(storage, failGet)
  vi.resetModules()
  vi.doMock('idb-keyval', () => idb)
  const { useFrameieaStore } = await import('@/store/useFrameieaStore')
  await useFrameieaStore.getState().hydrate()
  isSaving = () => useFrameieaStore.getState().saveStatus === 'saving'
  return {
    state: () => useFrameieaStore.getState(),
    mem: idb.mem,
    hooks: idb.hooks,
    stored: (id: string) => {
      const json = idb.mem.get(DOC_KEY + id) as string | undefined
      return json === undefined ? undefined : (JSON.parse(json) as StoryboardDocument)
    },
    storedTitles: () =>
      [...idb.mem]
        .filter(([key]) => key.startsWith(DOC_KEY))
        .map(([, json]) => (JSON.parse(json as string) as StoryboardDocument).title),
    blobCount: () => [...idb.mem.keys()].filter((key) => key.startsWith(BLOB_KEY)).length,
  }
}

export type Studio = Awaited<ReturnType<typeof openStudio>>

/** Opens the studio with boards A (active) and B. */
export async function openWithTwoBoards() {
  const studio = await openStudio()
  const a = studio.state().doc.id
  await studio.state().createProject('film', 'B')
  const b = studio.state().doc.id
  await studio.state().switchProject(a)
  return { studio, a, b }
}

/**
 * Deletes a project and waits until the image clean-up has run. A planted orphan image, stored last
 * and therefore examined last, proves that the clean-up really got through all of them.
 */
export async function deleteAndCleanUp(studio: Studio, projectId: string) {
  const orphan = `${BLOB_KEY}orphan`
  studio.mem.set(orphan, { blob: new Blob(['x']) })
  await studio.state().deleteProject(projectId)
  await vi.waitFor(() => {
    if (studio.mem.has(orphan)) throw new Error('image clean-up has not finished')
  })
}

let imageSeed = 0
export async function attachImage(studio: Studio) {
  imageSeed += 1
  const bytes = new Uint8Array([137, 80, 78, 71, imageSeed, 7])
  const file = new File([bytes], 'a.png', { type: 'image/png' })
  await studio.state().attachImageFile(studio.state().doc.cuts[0].id, file)
}
