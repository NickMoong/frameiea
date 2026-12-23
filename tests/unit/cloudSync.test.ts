/** Regression tests: the cloud must never claim to hold a board or image that did not arrive. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CloudEndpointConfig } from '@/adapters/cloudSyncAdapter'
import { attachImage, BLOB_KEY, openStudio, savesSettled, type Studio } from './helpers/studio'

type Respond = (method: string, path: string) => Response | Promise<Response>

/** A cloud server that keeps what it accepts. `respond` may answer a request differently. */
function fakeServer() {
  const boards = new Map<string, { title: string }>()
  const assets = new Set<string>()
  const server = { boards, assets, respond: undefined as Respond | undefined }
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET'
    const path = new URL(url).pathname
    const special = await server.respond?.(method, path)
    if (special && !special.ok) return special
    const id = decodeURIComponent(path.split('/').pop()!)
    if (method === 'PUT' && path.startsWith('/assets/')) assets.add(id)
    if (method === 'PUT' && path.startsWith('/projects/')) {
      boards.set(id, JSON.parse(init.body as string).summary)
    }
    return Response.json({ projects: [...boards.values()] })
  })
  return server
}

const failAssets =
  (status: number): Respond =>
  (_method, path) =>
    new Response(null, { status: path.startsWith('/assets/') ? status : 200 })

const REMOTE: Partial<CloudEndpointConfig> = { mode: 'remote_http', apiBaseUrl: 'https://cloud.test' }

async function openWithImage(config = REMOTE) {
  const studio = await openStudio()
  await attachImage(studio)
  await savesSettled()
  studio.state().updateCloudConfig(config)
  return studio
}
const toast = (studio: Studio) => studio.state().toast
const setOnline = (onLine: boolean) => vi.stubGlobal('navigator', { onLine, language: 'en' })

afterEach(() => vi.unstubAllGlobals())

describe('syncing a board', () => {
  it('uploads the images first and then the board', async () => {
    const server = fakeServer()
    const studio = await openWithImage()
    expect(await studio.state().syncActiveBoardToCloud()).toBe('saved')
    expect(server.assets.size).toBe(1)
    expect(server.boards.size).toBe(1)
  })

  it.each([
    ['the server refuses an image', failAssets(413), 'HTTP 413'],
    [
      'the connection drops during an image',
      ((_method, path) => {
        if (path.startsWith('/assets/')) throw new TypeError('Failed to fetch')
        return new Response()
      }) as Respond,
      'Failed to fetch',
    ],
  ])('fails when %s, without storing the board', async (_case, respond, reason) => {
    const server = fakeServer()
    server.respond = respond
    const studio = await openWithImage()
    expect(await studio.state().syncActiveBoardToCloud()).toBe('error')
    expect(studio.state().cloudSyncStatus).toBe('error')
    expect(toast(studio)).toMatchObject({ tone: 'error', message: expect.stringContaining(reason) })
    expect(server.boards.size).toBe(0)

    server.respond = undefined
    expect(await studio.state().syncActiveBoardToCloud()).toBe('saved')
    expect(server.assets.size).toBe(1)
  })

  it('says so when an image is gone from this browser, but still syncs the rest', async () => {
    const server = fakeServer()
    const studio = await openWithImage()
    studio.hooks.failGet = (key) => (key.startsWith(BLOB_KEY) ? new Error('read failed') : null)
    expect(await studio.state().syncActiveBoardToCloud()).toBe('partial')
    expect(toast(studio)).toMatchObject({ tone: 'error', message: expect.stringContaining('1') })
    expect(server.boards.size).toBe(1)
  })

  it('does not pretend to sync to a server without an address', async () => {
    fakeServer()
    const studio = await openWithImage({ mode: 'remote_http', apiBaseUrl: '' })
    expect(await studio.state().syncActiveBoardToCloud()).toBe('error')
    expect(toast(studio)?.tone).toBe('error')
    expect(studio.state().cloudProjects).toHaveLength(0)
    await expect(studio.state().migrateLocalProjectsToCloud()).rejects.toThrow(/address/)
  })
})

describe('the offline queue', () => {
  it('does not disguise a server error as "queued" because another board is waiting', async () => {
    const server = fakeServer()
    const studio = await openWithImage()
    setOnline(false)
    expect(await studio.state().syncActiveBoardToCloud()).toBe('queued')
    setOnline(true)
    await studio.state().createProject('film', 'Second')
    server.respond = () => new Response(null, { status: 500 })
    expect(await studio.state().syncActiveBoardToCloud()).toBe('error')
  })

  it('keeps a board whose image fails, and reports it', async () => {
    const server = fakeServer()
    const studio = await openWithImage()
    setOnline(false)
    await studio.state().syncActiveBoardToCloud()
    setOnline(true)
    server.respond = failAssets(500)
    await studio.state().flushCloudQueue()
    expect(studio.state().pendingCloudOps).toBe(1)
    expect(toast(studio)?.tone).toBe('error')

    server.respond = undefined
    await studio.state().flushCloudQueue()
    expect(studio.state().pendingCloudOps).toBe(0)
    expect(server.boards.size).toBe(1)
  })

  it('never replaces a newer synced version by an older queued one', async () => {
    const server = fakeServer()
    const studio = await openWithImage()
    studio.state().setTitle('Older')
    setOnline(false)
    await studio.state().syncActiveBoardToCloud()
    setOnline(true)
    studio.state().updateDocMeta({ title: 'Newer' })
    expect(await studio.state().syncActiveBoardToCloud()).toBe('saved')
    expect(studio.state().pendingCloudOps).toBe(0)
    await studio.state().flushCloudQueue()
    expect([...server.boards.values()].map((b) => b.title)).toEqual(['Newer'])
  })
})

describe('uploading all local boards', () => {
  it('counts the boards that did not arrive', async () => {
    const server = fakeServer()
    const studio = await openWithImage()
    await studio.state().createProject('film', 'No images')
    server.respond = failAssets(500)
    expect(await studio.state().migrateLocalProjectsToCloud()).toMatchObject({ migrated: 1, failed: 1 })
    expect(studio.state().cloudSyncStatus).toBe('error')
    expect([...server.boards.values()].map((b) => b.title)).toEqual(['No images'])
  })

  it('counts boards as queued while offline', async () => {
    fakeServer()
    const studio = await openWithImage()
    setOnline(false)
    expect(await studio.state().migrateLocalProjectsToCloud()).toMatchObject({ migrated: 0, queued: 1, failed: 0 })
    expect(studio.state().pendingCloudOps).toBe(1)
  })
})
