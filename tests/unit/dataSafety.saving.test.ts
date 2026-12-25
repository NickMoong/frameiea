/** Regression tests: edits, and the images they use, must never be lost silently. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPresetDocument } from '@/core/presets'
import { parseStoryboardDocument } from '@/core/schema'
import {
  attachImage,
  deleteAndCleanUp,
  DOC_KEY,
  LIST_KEY,
  openStudio,
  openWithTwoBoards,
  savesSettled,
  sleep,
  type Studio,
} from './helpers/studio'

const breakStorage = (studio: Studio) => {
  studio.hooks.failSet = () => new Error('Internal error opening backing store')
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('saving', () => {
  it('stores a normal edit', async () => {
    const studio = await openStudio()
    studio.state().setTitle('Kept')
    await savesSettled()
    expect(studio.stored(studio.state().doc.id)?.title).toBe('Kept')
    expect(studio.state().saveStatus).toBe('saved')
  })

  it('reports a failed save instead of "saved", and recovers on retry', async () => {
    const studio = await openStudio()
    breakStorage(studio)
    studio.state().setTitle('Unsaved')
    await savesSettled()
    expect(studio.state().saveStatus).toBe('error')
    expect(studio.state().toast?.tone).toBe('error')

    studio.hooks.failSet = undefined
    studio.state().retrySave()
    await savesSettled()
    expect(studio.state().saveStatus).toBe('saved')
    expect(studio.stored(studio.state().doc.id)?.title).toBe('Unsaved')
  })

  it('writes a save completely or not at all', async () => {
    const studio = await openStudio()
    const { id, title } = studio.state().doc
    studio.hooks.failSet = (key) => (key.includes('project-list') ? new Error('write failed') : null)
    studio.state().setTitle('Half written')
    await savesSettled()
    expect(studio.stored(id)?.title).toBe(title)

    studio.hooks.failSet = undefined
    studio.state().setTitle('Second try')
    await savesSettled()
    expect(studio.stored(id)?.title).toBe('Second try')
    expect(studio.storedTitles()).toHaveLength(1) // no false conflict copy
  })

  it('does not shrink the project list to one entry when reading it fails', async () => {
    const { studio } = await openWithTwoBoards()
    studio.hooks.failGet = (key) => (key.includes('project-list') ? new Error('read failed') : null)
    studio.state().setTitle('Edited')
    await savesSettled()
    expect(studio.state().saveStatus).toBe('error')
    expect(studio.mem.get(LIST_KEY)).toHaveLength(2)
  })
})

describe('edits made right before leaving a board', () => {
  it('survive switching to another project', async () => {
    const { studio, a, b } = await openWithTwoBoards()
    studio.state().setTitle('Last second edit')
    await studio.state().switchProject(b)
    expect(studio.state().doc.id).toBe(b)
    expect(studio.stored(a)?.title).toBe('Last second edit')
  })

  it('survive an edit that lands while the other project is loading', async () => {
    const { studio, a, b } = await openWithTwoBoards()
    studio.hooks.failGet = (key) => {
      if (key === DOC_KEY + b) {
        studio.hooks.failGet = undefined
        studio.state().setTitle('Mid-switch edit')
      }
      return null
    }
    await studio.state().switchProject(b)
    await savesSettled()
    expect(studio.state().doc.id).toBe(b)
    expect(studio.stored(a)?.title).toBe('Mid-switch edit')
    expect(studio.mem.get('frameiea:active-id:v1')).toBe(b)
  })

  it('survive creating a project, opening a template, and resetting to the sample', async () => {
    const studio = await openStudio()
    const leaveBy: (() => unknown)[] = [
      () => studio.state().createProject('film', 'New'),
      () => studio.state().replaceDocument(createPresetDocument('film', 'Template', 'en')),
      () => studio.state().resetSample(),
    ]
    for (const [i, leave] of leaveBy.entries()) {
      const { id } = studio.state().doc
      studio.state().setTitle(`Edit ${i}`)
      await leave()
      await savesSettled()
      expect(studio.state().doc.id).not.toBe(id)
      expect(studio.stored(id)?.title).toBe(`Edit ${i}`)
    }
  })

  it('survive deleting a different project', async () => {
    const { studio, a, b } = await openWithTwoBoards()
    studio.state().setTitle('Last second edit')
    await studio.state().deleteProject(b)
    await savesSettled()
    expect(studio.stored(a)?.title).toBe('Last second edit')
    expect(studio.state().saveStatus).toBe('saved')
    expect(studio.state().projects.map((p) => p.id)).toEqual([a])
  })

  it('keep the board open when they cannot be stored, unless the user gives them up', async () => {
    const { studio, a, b } = await openWithTwoBoards()
    breakStorage(studio)
    studio.state().setTitle('Unsaved')
    const confirm = vi.fn(() => false)
    vi.stubGlobal('window', { confirm })

    await studio.state().switchProject(b)
    expect(confirm).toHaveBeenCalledOnce()
    expect(studio.state().doc).toMatchObject({ id: a, title: 'Unsaved' })

    confirm.mockReturnValue(true)
    await studio.state().switchProject(b)
    expect(studio.state().doc.id).toBe(b)
  })
})

describe('image clean-up after deleting a project', () => {
  it('removes images nobody uses any more', async () => {
    const { studio, a, b } = await openWithTwoBoards()
    await attachImage(studio)
    await savesSettled()
    await studio.state().switchProject(b)
    expect(studio.blobCount()).toBe(1)
    await deleteAndCleanUp(studio, a)
    expect(studio.blobCount()).toBe(0)
  })

  it('keeps images that only a snapshot refers to', async () => {
    const { studio, b } = await openWithTwoBoards()
    await attachImage(studio)
    await studio.state().createSnapshot('v1')
    const cut = studio.state().doc.cuts[0]
    studio.state().removeCandidate(cut.id, cut.visuals.candidates.at(-1)!.id)
    await savesSettled()
    // Reopen, so that the undo history does not hold on to the image either.
    const reopened = await openStudio(studio.mem)
    await deleteAndCleanUp(reopened, b)
    expect(reopened.blobCount()).toBe(1)
  })

  it('keeps images that only the undo history refers to', async () => {
    const { studio, b } = await openWithTwoBoards()
    await attachImage(studio)
    studio.state().undo()
    await savesSettled()
    await deleteAndCleanUp(studio, b)
    studio.state().redo()
    expect(studio.state().doc.cuts[0].visuals.candidates.length).toBeGreaterThan(0)
    expect(studio.blobCount()).toBe(1)
  })

  it('keeps images of a project that cannot be opened or is missing from the list', async () => {
    const { studio, a, b } = await openWithTwoBoards()
    await attachImage(studio)
    await savesSettled()
    await studio.state().createProject('film', 'C')
    const broken = studio.stored(a)!
    broken.cuts[0].direction.gutterAfterPx = 999
    studio.mem.set(DOC_KEY + a, JSON.stringify(broken))
    expect(parseStoryboardDocument(JSON.stringify(broken)).ok).toBe(false)
    const list = studio.mem.get(LIST_KEY) as { id: string }[]
    studio.mem.set(LIST_KEY, list.filter((p) => p.id !== a))

    await deleteAndCleanUp(studio, b)
    expect(studio.blobCount()).toBe(1)
  })

  it('removes nothing when any stored board cannot be read', async () => {
    const { studio, a, b } = await openWithTwoBoards()
    await attachImage(studio)
    await savesSettled()
    await studio.state().createProject('film', 'C')
    studio.hooks.failGet = (key) => (key === DOC_KEY + a ? new Error('read failed') : null)
    await studio.state().deleteProject(b)
    await sleep(200)
    expect(studio.blobCount()).toBe(1)
  })
})
