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
