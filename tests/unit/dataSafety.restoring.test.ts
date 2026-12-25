/** Regression tests: damaged data, imported files, and backups must never replace good data. */
import { describe, expect, it } from 'vitest'
import { createPresetDocument } from '@/core/presets'
import { serializeStoryboardDocument } from '@/core/schema'
import type { StoryboardDocument } from '@/types/storyboard'
import {
  attachImage,
  BLOB_KEY,
  DOC_KEY,
  openStudio,
  openWithTwoBoards,
  savesSettled,
  type Studio,
} from './helpers/studio'

describe('opening damaged data', () => {
  it('opens a board whose image is unreadable, and says so', async () => {
    const before = await openStudio()
    await attachImage(before)
    before.state().setTitle('My work')
    await savesSettled()

    const after = await openStudio(before.mem, (key) =>
      key.startsWith(BLOB_KEY) ? new Error('Failed to read large IndexedDB value') : null,
    )
    expect(after.state().doc.title).toBe('My work')
    expect(after.state().toast?.tone).toBe('error')
  })

  it('opens the next project, not a new sample, when the last one is unreadable', async () => {
    const { studio, a, b } = await openWithTwoBoards()
    studio.mem.set(DOC_KEY + a, '{ broken')
    const after = await openStudio(studio.mem)
    expect(after.state().doc.id).toBe(b)
    expect(after.state().toast?.tone).toBe('error')
    expect(after.mem.get(DOC_KEY + a)).toBe('{ broken')
    expect(after.state().projects).toHaveLength(2)
  })
})

describe('importing a file', () => {
  const clone = (doc: StoryboardDocument): StoryboardDocument => JSON.parse(JSON.stringify(doc))

  it('opens an older export as a copy instead of overwriting the stored board', async () => {
    const studio = await openStudio()
    const old = clone(studio.state().doc)
    studio.state().setTitle('Newer work')
    await savesSettled()
    await studio.state().createProject('film', 'B')

    const outcome = await studio.state().importDocument(old)
    await savesSettled()
    expect(outcome.status).toBe('copied')
    expect(studio.stored(old.id)?.title).toBe('Newer work')
    expect(studio.state().doc.id).not.toBe(old.id)
    expect(studio.state().doc.cuts).toHaveLength(old.cuts.length)
  })

  it('does the same while that board is open, and labels a copy with the same title', async () => {
    const studio = await openStudio()
    const old = clone(studio.state().doc)
    studio.state().addCut()
    const outcome = await studio.state().importDocument(old)
    await savesSettled()
    expect(outcome.status).toBe('copied')
    expect(studio.stored(old.id)?.cuts).toHaveLength(old.cuts.length + 1)
    expect(studio.state().doc.title).not.toBe(old.title)
    expect(studio.state().doc.title).toContain(old.title)
  })

  it('reopens an unchanged board under its own ID', async () => {
    const studio = await openStudio()
    await attachImage(studio)
    await savesSettled()
    const same = { ...clone(studio.state().doc), updatedAt: 1 }
    expect((await studio.state().importDocument(same)).status).toBe('opened')
    expect(studio.state().doc.id).toBe(same.id)
  })

  it('creates no false conflict copy when the import is undone', async () => {
    const studio = await openStudio()
    studio.state().setTitle('A1')
    studio.state().updateDocMeta({ title: 'A2' })
    await savesSettled()
    await studio.state().importDocument(createPresetDocument('film', 'Imported', 'en'))
    await savesSettled()
    studio.state().undo()
    studio.state().undo()
    await savesSettled()
    expect(studio.state().doc.title).toBe('A1')
    expect(studio.storedTitles().sort()).toEqual(['A1', 'Imported'])
  })
})

describe('emergency backup', () => {
  async function backUp(studio: Studio) {
    const { createWorkspaceBackup } = await import('@/adapters/workspaceBackup')
    const backup = await createWorkspaceBackup()
    expect(studio.mem.size).toBeGreaterThan(0)
    return backup
  }

  it('brings back boards, images, and snapshots after a reset', async () => {
    const before = await openStudio()
    await attachImage(before)
    before.state().setTitle('Precious')
    await before.state().createSnapshot('v1')
    await savesSettled()
    const { id } = before.state().doc
    const uri = before.state().doc.cuts[0].visuals.candidates.at(-1)!.url
    const { assetStore } = await import('@/adapters/assetStore')
    const originalBytes = await (await assetStore.getBlob(uri))!.arrayBuffer()
    const backup = await backUp(before)

    const after = await openStudio()
    const result = await after.state().restoreBackup(backup.blob)
    expect(result).toMatchObject({ restored: 1, copies: 0, assets: 1, missingAssets: 0 })
    await after.state().switchProject(id)
    expect(after.state().doc.title).toBe('Precious')
    expect(after.state().snapshots).toHaveLength(0) // belongs to the sample shown until now
    await after.state().refreshSnapshots()
    expect(after.state().snapshots.map((s) => s.label)).toEqual(['v1'])

    const restoredStore = (await import('@/adapters/assetStore')).assetStore
    const restored = await restoredStore.getBlob(uri)
    expect(restored?.type).toBe('image/png')
    expect(await restored!.arrayBuffer()).toEqual(originalBytes)
  })

  it('never overwrites a board that has changed since, and can be restored twice', async () => {
    const studio = await openStudio()
    const { id } = studio.state().doc
    studio.state().setTitle('Old')
    await savesSettled()
    const backup = await backUp(studio)
    studio.state().setTitle('New')
    await savesSettled()

    expect(await studio.state().restoreBackup(backup.blob)).toMatchObject({ copies: 1 })
    expect(await studio.state().restoreBackup(backup.blob)).toMatchObject({ copies: 0 })
    expect(studio.stored(id)?.title).toBe('New')
    const titles = studio.state().projects.map((p) => p.title)
    expect(titles).toHaveLength(2)
    expect(titles.some((title) => title.startsWith('Old'))).toBe(true)
  })

  it('still backs up everything else when one entry is unreadable', async () => {
    const studio = await openStudio()
    await attachImage(studio)
    await savesSettled()
    studio.hooks.failGet = (key) => (key.startsWith(BLOB_KEY) ? new Error('read failed') : null)
    const backup = await backUp(studio)
    expect(backup.unreadableKeys).toHaveLength(1)

    const after = await openStudio()
    expect(await after.state().restoreBackup(backup.blob)).toMatchObject({ restored: 1 })
  })

  it('accepts the JSON backups of v0.2.0 and rejects unrelated files', async () => {
    const studio = await openStudio()
    const doc = createPresetDocument('film', 'From 0.2.0', 'en')
    const old = {
      app: 'Frameiea',
      indexedDb: {
        [DOC_KEY + doc.id]: serializeStoryboardDocument(doc),
        [`${BLOB_KEY}abc`]: { blob: {}, mime: 'image/png' },
      },
    }
    const result = await studio.state().restoreBackup(new Blob([JSON.stringify(old)]))
    expect(result).toMatchObject({ restored: 1, missingAssets: 1 })

    const { InvalidBackupError } = await import('@/adapters/workspaceBackup')
    for (const content of ['{"cuts":[]}', 'not json']) {
      await expect(studio.state().restoreBackup(new Blob([content]))).rejects.toBeInstanceOf(
        InvalidBackupError,
      )
    }
  })
})
