import fs from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import JSZip from 'jszip'

const saveStatus = (page: Page) => page.locator('[data-save-status]')

async function openStudio(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/app')
  await expect(saveStatus(page)).toHaveAttribute('data-save-status', 'saved')
}

async function openProjects(page: Page) {
  await page.locator('aside[aria-label="Story Outline"] button').first().click()
  return page.locator('.fixed.inset-0.z-50')
}

test('share links on nested routes load the app and its bundled images', async ({ page }) => {
  await page.goto(`/s/abc123def456#key=${'A'.repeat(43)}`)
  await expect(page.locator('main [data-cut-id]').first()).toBeVisible()
  // This build has no share server configured, which must be said rather than silently ignored.
  await expect(page.getByRole('status').filter({ hasText: 'share server' })).toBeVisible()

  const images = page.locator('main [data-cut-id] img')
  await expect(images.first()).toBeVisible()
  await expect
    .poll(() => images.evaluateAll((els) => els.every((el) => (el as HTMLImageElement).naturalWidth > 0)))
    .toBe(true)
})

test('a failed save is shown until a retry succeeds', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('Simulated storage failure', 'UnknownError')
    }
    Object.assign(window, { repairStorage: () => (IDBObjectStore.prototype.put = original) })
  })
  const title = page.getByRole('textbox', { name: 'Board title' })
  await title.fill('Must not get lost')
  await expect(saveStatus(page)).toHaveAttribute('data-save-status', 'error')
  await expect(saveStatus(page)).toContainText('Not saved')

  await page.evaluate(() => (window as unknown as { repairStorage: () => void }).repairStorage())
  await saveStatus(page).click()
  await expect(saveStatus(page)).toHaveAttribute('data-save-status', 'saved')
  await page.reload()
  await expect(title).toHaveValue('Must not get lost')
})

test.describe('error screen', () => {
  // The offline cache would otherwise serve the code that this test replaces.
  test.use({ serviceWorkers: 'block' })

  test('an emergency backup made there can be restored after a reset', async ({ page }) => {
    await openStudio(page)
    const title = page.getByRole('textbox', { name: 'Board title' })
    await title.fill('Rescued board')
    await expect(saveStatus(page)).toHaveAttribute('data-save-status', 'saved')

    // Provoke the error screen: a dialog that crashes while it is drawn.
    await page.route('**/assets/ExportModal-*.js', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: "export function ExportModal() { throw new Error('Broken on purpose') }",
      }),
    )
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export Emergency Workspace Backup' }).click()
    const backupPath = await (await download).path()
    page.once('dialog', (dialog) => void dialog.accept())
    await page.getByRole('button', { name: 'Reset Local Workspace' }).click()

    await expect(title).toHaveValue('Frameiea Sample Storyboard')
    const projects = await openProjects(page)
    await projects
      .getByTestId('restore-backup-input')
      .setInputFiles({ name: 'backup.zip', mimeType: 'application/zip', buffer: await fs.readFile(backupPath) })
    await projects.getByText('Rescued board').first().click()
    await expect(title).toHaveValue('Rescued board')
  })
})

test('long webtoons export without blank slices', async ({ page }, testInfo) => {
  test.slow()
  await openStudio(page)
  const cutCount = 40
  const board = {
    formatVersion: 2,
    id: 'sb_long_webtoon',
    projectId: 'p',
    title: 'Long episode',
    preset: 'webtoon',
    fps: 24,
    defaultAspectRatio: 'webtoon',
    updatedAt: 1735689600000,
    cuts: Array.from({ length: cutCount }, (_, i) => ({
      id: `cut_${i}`,
      order: i,
      narrative: { act: 'intro', action: `Action ${i}`, dialogue: `Line ${i}`, narration: '', sfx: '', caption: '' },
      direction: { shotSize: 'CU', cameraAngle: 'Low', cameraMove: 'Static', durationMs: 2000, aspectRatio: 'webtoon' },
      refs: [],
      visuals: { candidates: [], overlays: [] },
    })),
  }
  const projects = await openProjects(page)
  await projects.locator('input[type="file"][accept*=".auf.json"]').setInputFiles({
    name: 'long.auf.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(board)),
  })
  await expect(page.getByRole('textbox', { name: 'Board title' })).toHaveValue('Long episode')

  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const dialog = page.locator('.fixed.inset-0.z-50')
  await dialog.getByTestId('export-tab-visual').click()
  const download = page.waitForEvent('download', { timeout: testInfo.timeout })
  await dialog.getByRole('button', { name: /Webtoon HD Slice/ }).first().click()
  const zip = await JSZip.loadAsync(await fs.readFile(await (await download).path()))

  const names = Object.keys(zip.files)
  expect(names.length).toBeGreaterThan(30)
  const blank: string[] = []
  for (const name of names) {
    const png = await zip.file(name)!.async('base64')
    const isBlank = await page.evaluate(async (base64) => {
      const res = await fetch(`data:image/png;base64,${base64}`)
      const ctx = new OffscreenCanvas(64, 64).getContext('2d')!
      ctx.drawImage(await createImageBitmap(await res.blob()), 0, 0, 64, 64)
      const { data } = ctx.getImageData(0, 0, 64, 64)
      return data.every((value, i) => value === data[i % 4])
    }, png)
    if (isBlank) blank.push(name)
  }
  expect(blank).toEqual([])
})

test('a damaged board file in a linked folder is kept, on a real file system', async ({ page }) => {
  // The browser's private file system has the same folder handles as a folder picked by the user.
  await page.addInitScript(() => {
    Object.assign(window, {
      showDirectoryPicker: async () =>
        (await navigator.storage.getDirectory()).getDirectoryHandle('My folder', { create: true }),
    })
  })
  const listFiles = () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory()
      const dir = await root.getDirectoryHandle('My folder', { create: true })
      const files: Record<string, string> = {}
      for await (const entry of (dir as unknown as { values(): AsyncIterable<FileSystemHandle> }).values()) {
        if (entry.kind === 'file') files[entry.name] = await (await (entry as FileSystemFileHandle).getFile()).text()
      }
      return files
    })
  const damageBoard = () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory()
      const dir = await root.getDirectoryHandle('My folder', { create: true })
      const file = await dir.getFileHandle('board.auf.json', { create: true })
      const writable = await file.createWritable()
      await writable.write('{"title": "Cut o')
      await writable.close()
    })
  const linkFolder = async () => {
    const projects = await openProjects(page)
    await projects.getByRole('button', { name: 'Link Local Folder' }).click()
  }

  await openStudio(page)
  await damageBoard()
  await linkFolder()
  await expect(page.getByRole('status').filter({ hasText: 'Could not link "My folder"' })).toBeVisible()
  expect(await listFiles()).toEqual({ 'board.auf.json': '{"title": "Cut o' })
  await page.keyboard.press('Escape')

  await page.evaluate(async () => {
    await (await navigator.storage.getDirectory()).removeEntry('My folder', { recursive: true })
  })
  await linkFolder()
  await expect.poll(async () => Object.keys(await listFiles())).toEqual(['board.auf.json'])
  await damageBoard()
  await page.getByRole('textbox', { name: 'Board title' }).fill('Edited afterwards')
  await expect(page.getByRole('status').filter({ hasText: 'board.unreadable-' })).toBeVisible()
  await expect(saveStatus(page)).toHaveAttribute('data-save-status', 'saved')
  const { 'board.auf.json': saved, ...copies } = await listFiles()
  expect(saved).toContain('Edited afterwards')
  expect(Object.values(copies)).toEqual(['{"title": "Cut o'])
})

test('the cloud window reports boards whose images did not arrive', async ({ page }) => {
  let assetStatus = 413
  const stored: unknown[] = []
  await page.route('https://cloud.test/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (path === '/auth/session') {
      return route.fulfill({ headers, json: { session: { uid: 'u1', provider: 'github', displayName: 'Tester' } } })
    }
    if (path.startsWith('/assets/')) return route.fulfill({ status: assetStatus, headers })
    if (request.method() === 'PUT') stored.push(request.postDataJSON().summary)
    return route.fulfill({ headers, json: { projects: stored } })
  })

  await openStudio(page)
  const board = {
    formatVersion: 2,
    id: 'sb_with_image',
    projectId: 'p',
    title: 'Board with image',
    preset: 'standard',
    fps: 24,
    defaultAspectRatio: '16:9',
    updatedAt: 1735689600000,
    cuts: [
      {
        id: 'cut_1',
        order: 0,
        narrative: { act: 'intro', action: '', dialogue: '', narration: '', sfx: '', caption: '' },
        direction: { shotSize: 'CU', cameraAngle: 'Low', cameraMove: 'Static', durationMs: 2000, aspectRatio: '16:9' },
        refs: [],
        visuals: {
          candidates: [
            {
              id: 'take-1',
              kind: 'image',
              url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
              source: 'upload',
              createdAt: 1,
            },
          ],
          overlays: [],
        },
      },
    ],
  }
  const projects = await openProjects(page)
  await projects.locator('input[type="file"][accept*=".auf.json"]').setInputFiles({
    name: 'image.auf.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(board)),
  })
  await expect(page.getByRole('textbox', { name: 'Board title' })).toHaveValue('Board with image')
  await expect(saveStatus(page)).toHaveAttribute('data-save-status', 'saved')
  // Opened from storage, the board refers to its image instead of containing it.
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Board title' })).toHaveValue('Board with image')

  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByTestId('menu-advanced-toggle').click()
  await page.getByTestId('menu-cloud-workspace-btn').click()
  const cloud = page.getByTestId('cloud-workspace-modal')
  const message = (text: string | RegExp) => page.getByRole('status').filter({ hasText: text })
  await cloud.getByTestId('cloud-mode-remote').click()
  await cloud.getByTestId('cloud-api-url-input').fill('https://cloud.test')
  await cloud.getByTestId('auth-signin-github').click()
  await expect(cloud.getByTestId('auth-signout-btn')).toBeVisible()

  await cloud.getByTestId('cloud-sync-now-btn').click()
  await expect(message('HTTP 413')).toBeVisible()
  expect(stored).toHaveLength(0)
  await cloud.getByTestId('cloud-migrate-local-btn').click()
  await expect(message(/1 of \d board\(s\) could not be uploaded/)).toBeVisible()

  assetStatus = 200
  await cloud.getByTestId('cloud-sync-now-btn').click()
  await expect(message('Synced board to Cloud')).toBeVisible()
  expect(stored).toContainEqual(expect.objectContaining({ title: 'Board with image' }))
})
