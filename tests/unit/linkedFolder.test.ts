/** Regression tests: what the user sees and keeps when the file in a linked folder is damaged or foreign. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEmptyStoryboard, serializeStoryboardDocument } from '@/core/schema'
import { createMockDirectory } from './helpers/folder'
import { openStudio, savesSettled } from './helpers/studio'

const BOARD = 'board.auf.json'
const encode = (text: string) => new TextEncoder().encode(text)

async function openWithFolder() {
  const { handle, node } = createMockDirectory('my-folder')
  const studio = await openStudio()
  vi.stubGlobal('window', { showDirectoryPicker: async () => handle, confirm: () => true })
  const read = (name = BOARD) => new TextDecoder().decode(node.files.get(name)!)
  const copies = () => [...node.files.keys()].filter((name) => name !== BOARD)
  return { studio, node, read, copies }
}

afterEach(() => vi.unstubAllGlobals())

describe('a linked folder', () => {
  it('keeps a file that got damaged and says where', async () => {
    const { studio, node, read, copies } = await openWithFolder()
    expect(await studio.state().bindLocalFolder()).toBe(true)
    node.files.set(BOARD, encode('{"title": "Cut o'))

    studio.state().setTitle('My edit')
    await savesSettled()
    expect(copies()).toHaveLength(1)
    expect(read(copies()[0])).toBe('{"title": "Cut o')
    expect(read()).toContain('My edit')
    expect(studio.state()).toMatchObject({ saveStatus: 'saved', doc: { title: 'My edit' } })
    expect(studio.state().toast).toMatchObject({
      tone: 'error',
      message: expect.stringContaining(copies()[0]),
    })
  })

  it('is not linked when its file is damaged, and stays untouched', async () => {
    const { studio, node, read, copies } = await openWithFolder()
    node.files.set(BOARD, encode('not json'))
    expect(await studio.state().bindLocalFolder()).toBe(false)
    expect(studio.state().toast).toMatchObject({
      tone: 'error',
      message: expect.stringContaining('my-folder'),
    })
    studio.state().setTitle('Only in the browser')
    await savesSettled()
    expect(studio.state().storageKind).toBe('indexeddb')
    expect(read()).toBe('not json')
    expect(copies()).toEqual([])
  })

  it('makes one conflict copy, not one per edit, when the file was replaced by another board', async () => {
    const { studio, node, read, copies } = await openWithFolder()
    await studio.state().bindLocalFolder()
    const other = createEmptyStoryboard('other-board', { title: 'Another board' })
    node.files.set(BOARD, encode(serializeStoryboardDocument(other)))

    studio.state().setTitle('My edit')
    await savesSettled()
    expect(studio.state().doc.title).toBe('Another board')
    expect(read(copies()[0])).toContain('My edit')

    studio.state().setTitle('Edited after that')
    await savesSettled()
    expect(read()).toContain('Edited after that')
    expect(copies()).toHaveLength(1)
  })
})
