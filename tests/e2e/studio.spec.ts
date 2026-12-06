import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test, type Download, type Page } from '@playwright/test'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const LEGACY_FIXTURE_PATH = path.resolve(__dirname, 'fixtures', 'legacy-auf-v2.json')

function attachRuntimeGuards(page: Page) {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []

  page.on('pageerror', (err) => {
    pageErrors.push(err.message)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text())
    }
  })

  return {
    assertClean() {
      expect(pageErrors, `Unexpected uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([])
      expect(consoleErrors, `Unexpected console errors: ${consoleErrors.join(' | ')}`).toEqual([])
    },
  }
}

async function readDownloadBuffer(download: Download): Promise<Buffer> {
  const filePath = await download.path()
  expect(filePath, 'Download path should exist').toBeTruthy()
  return fs.readFile(filePath!)
}

async function waitForSaved(page: Page) {
  await expect(page.locator('[data-save-status]')).toHaveAttribute('data-save-status', 'saved', {
    timeout: 10_000,
  })
}

async function ensureDesktopInspectorOpen(page: Page) {
  const inspector = page.locator('aside[aria-label="Cut Inspector"]')
  if (!(await inspector.isVisible())) {
    await page.getByRole('button', { name: 'Toggle Cut Inspector' }).click()
  }
  await expect(inspector).toBeVisible()
  return inspector
}

test.describe('Frameiea Studio E2E Verification', () => {
  test('landing page renders cleanly, switches localized previews, and launches into Studio', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await expect(page.getByTestId('landing-launch-studio')).toBeVisible()
    await expect(page.getByTestId('landing-preview-image')).toHaveAttribute(
      'src',
      './previews/en/board.png',
    )

    // Switch language to Korean and verify localized screenshot updates
    await page.getByTestId('landing-lang-switcher').click()
    await page.getByRole('menuitemradio', { name: /한국어/ }).click()
    await expect(page.getByTestId('landing-preview-image')).toHaveAttribute(
      'src',
      './previews/ko/board.png',
    )

    // Switch back to English before entering Studio
    await page.getByTestId('landing-lang-switcher').click()
    await page.getByRole('menuitemradio', { name: /English/ }).click()

    await page.getByTestId('landing-launch-studio').click()
    await waitForSaved(page)
    await expect(page.getByRole('textbox', { name: 'Board title' })).toBeVisible()
    guards.assertClean()
  })

  test('zero-drawing story-first workflow, stamps, overlays, cut stage, IndexedDB persistence & empty launchpad', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/app')
    await waitForSaved(page)

    // Initial sample storyboard loads with zero modal blocker
    const titleInput = page.getByRole('textbox', { name: 'Board title' })
    await expect(titleInput).toHaveValue('Frameiea Sample Storyboard')
    const cards = page.locator('main [data-cut-id]')
    await expect(cards).toHaveCount(3)

    // Select Cut 1 and edit inline Action & Dialogue
    const firstCard = cards.first()
    await firstCard.click()
    await firstCard
      .getByPlaceholder('Scene direction / action...')
      .fill('A lone detective steps onto the rain-slicked roof.')
    await firstCard.getByPlaceholder('Dialogue...').fill('Nobody leaves before midnight.')

    // Edit Narration, SFX, Story Act, and Shot Size via Cut Inspector
    const inspector = await ensureDesktopInspectorOpen(page)
    await inspector.getByPlaceholder('Narration...').fill('Thunder echoed across the harbor.')
    await inspector.getByPlaceholder('e.g. Whoosh—, Slam!').fill('CRACK—')
    await inspector.getByRole('button', { name: 'Event' }).click()
    await inspector.locator('select').nth(1).selectOption('CU')

    // Split Beat & Merge Next
    await inspector.getByRole('button', { name: 'Split Beat' }).click()
    await expect(cards).toHaveCount(4)
    // After split, Cut 1 is the first half; select Cut 1 and merge it back with Cut 2
    await cards.first().click()
    await inspector.getByRole('button', { name: 'Merge Next' }).click()
    await expect(cards).toHaveCount(3)

    // Apply 1-click Bust Stamp via Frame / Stamp (F) toolbar
    await page.getByRole('button', { name: 'Frame / Stamp (F)' }).click()
    await page.getByRole('button', { name: 'Bust Stamp' }).click()
    await expect(firstCard.locator('[data-sketch-canvas] path').first()).toBeVisible()

    // Add a Speech Bubble via Bubble / Caption (T)
    await page.getByRole('button', { name: 'Bubble / Caption (T)' }).click()
    await firstCard.locator('.aspect-\\[3\\/4\\]').click({ position: { x: 40, y: 40 } })
    const speechBubbles = firstCard.locator('[data-overlay-type="speech_bubble"]')
    await expect(speechBubbles).toHaveCount(2)

    // Open Cut Focus Stage (E), edit overlay & cancel with Escape (must not close stage or commit text), then edit beat & close
    await firstCard.click()
    await page.keyboard.press('e')
    const stageModal = page.locator('.fixed.inset-0.z-50')
    const stageHeading = stageModal.getByText('Cut Focus Stage').first()
    await expect(stageHeading).toBeVisible()

    const stageOverlay = stageModal.locator('[data-overlay-id]').first()
    const origOverlayText = (await stageOverlay.innerText()).trim()
    await stageOverlay.dblclick()
    const overlayEditor = stageOverlay.locator('textarea')
    await expect(overlayEditor).toBeVisible()
    await overlayEditor.fill('CANCELLED_OVERLAY_EDIT')
    await overlayEditor.press('Escape')
    await expect(overlayEditor).toHaveCount(0)
    await expect(stageModal).toBeVisible()
    await expect(stageOverlay).toHaveText(origOverlayText)
    await expect(stageOverlay).not.toContainText('CANCELLED_OVERLAY_EDIT')

    const stageAction = stageModal.locator('textarea').first()
    await stageAction.fill('Persisted beat action from Cut Focus Stage.')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Close Stage (Esc)' })).toHaveCount(0)

    // Wait for IndexedDB persistence and verify across reload
    await page.waitForTimeout(350)
    await waitForSaved(page)
    await page.reload()
    await waitForSaved(page)

    const reloadedFirstCard = page.locator('main [data-cut-id]').first()
    await expect(reloadedFirstCard.locator('textarea')).toHaveValue(
      'Persisted beat action from Cut Focus Stage.',
    )
    await expect(reloadedFirstCard.locator('[data-sketch-canvas] path').first()).toBeVisible()
    await expect(reloadedFirstCard.locator('[data-overlay-type="speech_bubble"]')).toHaveCount(2)

    // Test Empty 3-Action Launchpad when all cuts are removed
    for (let i = 0; i < 3; i += 1) {
      await page.locator('main [data-cut-id]').first().getByTitle('Delete cut').click()
    }
    await expect(page.getByText('Story First, Drawing Optional.')).toBeVisible()

    // 1) + Add First Beat (C)
    await page.getByRole('button', { name: 'Add First Beat (C)' }).click()
    await expect(page.locator('main [data-cut-id]')).toHaveCount(1)
    await page.locator('main [data-cut-id]').first().getByTitle('Delete cut').click()

    // 2) Split Script / Novel -> Cuts
    await page.getByRole('button', { name: /Split Script \/ Novel/ }).click()
    await page.getByRole('button', { name: 'Load Sample Script' }).click()
    await page.getByRole('button', { name: 'Create 3 Cuts' }).click()
    await expect(page.locator('main [data-cut-id]')).toHaveCount(3)
    for (let i = 0; i < 3; i += 1) {
      await page.locator('main [data-cut-id]').first().getByTitle('Delete cut').click()
    }

    // 3) Quick Format Starter
    await page.getByRole('button', { name: /Quick .* Starter/ }).click()
    await expect(page.locator('main [data-cut-id]')).toHaveCount(3)

    // 4) CanvasMode live node drag moves during mousemove (before mouseup) and persists after release
    await page.getByRole('button', { name: 'Canvas (1)' }).click()
    const firstCanvasNode = page.locator('.react-flow__node').first()
    await expect(firstCanvasNode).toBeVisible()
    const draggedNodeId = await firstCanvasNode.getAttribute('data-id')
    expect(draggedNodeId).toBeTruthy()
    const beforeBox = await firstCanvasNode.boundingBox()
    expect(beforeBox).not.toBeNull()
    const dragStartX = beforeBox!.x + beforeBox!.width / 2
    const dragStartY = beforeBox!.y + beforeBox!.height / 2
    await page.mouse.move(dragStartX, dragStartY)
    await page.mouse.down()
    await page.mouse.move(dragStartX + 120, dragStartY + 80, { steps: 10 })
    const midDragBox = await firstCanvasNode.boundingBox()
    expect(midDragBox).not.toBeNull()
    expect(Math.abs(midDragBox!.x - beforeBox!.x)).toBeGreaterThan(40)
    expect(Math.abs(midDragBox!.y - beforeBox!.y)).toBeGreaterThan(25)
    await page.mouse.up()
    const afterDropBox = await firstCanvasNode.boundingBox()
    expect(afterDropBox).not.toBeNull()
    expect(Math.abs(afterDropBox!.x - beforeBox!.x)).toBeGreaterThan(40)
    expect(Math.abs(afterDropBox!.y - beforeBox!.y)).toBeGreaterThan(25)

    // Verify persisted node position in localStorage and across Board -> Canvas round-trip
    const savedCanvasPos = await page.evaluate((nodeId) => {
      const key = Object.keys(localStorage).find((k) => k.startsWith('frameiea_canvas_pos_'))
      if (!key) return null
      const parsed = JSON.parse(localStorage.getItem(key) || '{}') as Record<
        string,
        { x: number; y: number }
      >
      return parsed[nodeId] ?? null
    }, draggedNodeId!)
    expect(savedCanvasPos).not.toBeNull()
    expect(savedCanvasPos!.x).not.toBe(60)
    expect(savedCanvasPos!.y).not.toBe(60)

    await page.getByRole('button', { name: 'Board (2)' }).click()
    await page.getByRole('button', { name: 'Canvas (1)' }).click()
    const remountedNode = page.locator(`.react-flow__node[data-id="${draggedNodeId}"]`)
    await expect(remountedNode).toBeVisible()
    const persistedTransform = await remountedNode.evaluate((el) => (el as HTMLElement).style.transform)
    expect(persistedTransform).toContain(`translate(${savedCanvasPos!.x}px, ${savedCanvasPos!.y}px)`)

    guards.assertClean()
  })

  test('multi-format projection across all 5 formats & real ExportModal deliverables', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/app')
    await waitForSaved(page)

    const switcher = page.getByTestId('format-projection-switcher')

    // Webtoon (3:4) -> Board & Scroll 1280px slice seams
    await expect(page.locator('main [data-cut-id] .aspect-\\[3\\/4\\]')).toHaveCount(3)
    await page.getByRole('button', { name: 'Scroll (3)' }).click()
    await expect(page.getByText(/1280px Slice Seam #1/).first()).toBeVisible()

    // Film (16:9) -> Board aspect-video
    await page.getByRole('button', { name: 'Board (2)' }).click()
    await switcher.click()
    await page.getByRole('menuitemradio', { name: /Film \/ Video/ }).click()
    await expect(page.locator('main [data-cut-id] .aspect-video')).toHaveCount(3)

    // Shorts (9:16) -> Board aspect-[9/16] + Format Audit diagnostic + Scroll HUD Safe Zone
    await switcher.click()
    await page.getByRole('menuitemradio', { name: /Shorts \/ Reels/ }).click()
    await expect(page.locator('main [data-cut-id] .aspect-\\[9\\/16\\]')).toHaveCount(3)
    await expect(page.getByText(/warning\(s\)/)).toBeVisible()
    await page.getByRole('button', { name: 'Scroll (3)' }).click()
    await expect(page.getByRole('button', { name: 'HUD Safe Zone' })).toBeVisible()

    // SNS (1:1) -> Slide 1/3 badge + aspect-square
    await page.getByRole('button', { name: 'Board (2)' }).click()
    await switcher.click()
    await page.getByRole('menuitemradio', { name: /Carousel \/ SNS/ }).click()
    await expect(page.locator('main [data-cut-id] .aspect-square')).toHaveCount(3)
    await expect(page.locator('main [data-cut-id]').first().getByText('1/3')).toBeVisible()

    // Animation (4:3) -> aspect-[4/3]
    await switcher.click()
    await page.getByRole('menuitemradio', { name: /Animation/ }).click()
    await expect(page.locator('main [data-cut-id] .aspect-\\[4\\/3\\]')).toHaveCount(3)

    // Open ExportModal & populate Style Bible + inspect AI Targets
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    const exportDialog = page.locator('.fixed.inset-0.z-50')
    await expect(exportDialog.getByText(/Multi-Format Export/)).toBeVisible()

    await exportDialog
      .getByPlaceholder('e.g. Moody cyberpunk webtoon lineart, cel-shaded neon')
      .fill('Watercolor noir ink')
    await exportDialog.getByPlaceholder('e.g. Noir Thriller').fill('Mystery')
    await exportDialog.getByPlaceholder('e.g. blurry, extra fingers, watermark').fill('blurry')

    // Switch AI target to ComfyUI & Midjourney
    const aiSelect = exportDialog.locator('select')
    await aiSelect.selectOption('comfy_external')
    await expect(aiSelect).toHaveValue('comfy_external')
    await aiSelect.selectOption('midjourney')
    await expect(aiSelect).toHaveValue('midjourney')

    // Download 1: .auf.json
    const aufPromise = page.waitForEvent('download')
    await exportDialog.getByRole('button', { name: /\.auf\.json/ }).click()
    const aufDownload = await aufPromise
    expect(aufDownload.suggestedFilename()).toMatch(/\.auf\.json$/)
    const aufJson = JSON.parse((await readDownloadBuffer(aufDownload)).toString('utf-8'))
    expect(aufJson.formatVersion).toBe(2)
    expect(aufJson.styleBible?.visualStyle).toBe('Watercolor noir ink')
    expect(aufJson.cuts).toHaveLength(3)

    // Download 2: .srt
    const srtPromise = page.waitForEvent('download')
    await exportDialog.getByRole('button', { name: /Timed Subtitles \(\.srt\)/ }).click()
    const srtDownload = await srtPromise
    expect(srtDownload.suggestedFilename()).toMatch(/\.srt$/)
    const srtText = (await readDownloadBuffer(srtDownload)).toString('utf-8')
    expect(srtText).toContain('-->')
    expect(srtText.trim().length).toBeGreaterThan(20)

    // Download 3: Markdown (.md)
    const mdPromise = page.waitForEvent('download')
    await exportDialog.getByRole('button', { name: /Markdown \(\.md\)/ }).click()
    const mdDownload = await mdPromise
    expect(mdDownload.suggestedFilename()).toMatch(/\.md$/)
    const mdText = (await readDownloadBuffer(mdDownload)).toString('utf-8')
    expect(mdText).toContain('| Cut | Timecode |')

    // Download 4: CSV (Excel)
    const csvPromise = page.waitForEvent('download')
    await exportDialog.getByRole('button', { name: /CSV \(Excel\)/ }).click()
    const csvDownload = await csvPromise
    expect(csvDownload.suggestedFilename()).toMatch(/\.csv$/)
    const csvText = (await readDownloadBuffer(csvDownload)).toString('utf-8')
    expect(csvText).toContain('Cut,Timecode,Act')

    // Download 5: Individual Cuts PNG ZIP (starts with PK magic bytes)
    const zipPromise = page.waitForEvent('download')
    await exportDialog.getByRole('button', { name: /Individual Cuts PNG ZIP/ }).click()
    const zipDownload = await zipPromise
    expect(zipDownload.suggestedFilename()).toMatch(/\.zip$/)
    const zipBuf = await readDownloadBuffer(zipDownload)
    expect(zipBuf.byteLength).toBeGreaterThan(100)
    expect(zipBuf[0]).toBe(0x50) // 'P'
    expect(zipBuf[1]).toBe(0x4b) // 'K'

    guards.assertClean()
  })

  test('AUF v2 .auf.json import, passthrough metadata preservation & re-import round-trip', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/app')
    await waitForSaved(page)

    // Open Project Switcher via StoryRail project button
    const rail = page.locator('aside[aria-label="Story Outline"]')
    await expect(rail).toBeVisible()
    await rail.locator('button').first().click()

    // Import legacy-auf-v2.json
    const projectModal = page.locator('.fixed.inset-0.z-50')
    await expect(projectModal.getByText('Local Projects & Format Presets')).toBeVisible()
    const fileInput = projectModal.locator('input[type="file"][accept*=".auf.json"]')
    await fileInput.setInputFiles(LEGACY_FIXTURE_PATH)

    // Verify legacy project & cuts restored cleanly with inferred Film 16:9 projection
    await expect(page.getByRole('textbox', { name: 'Board title' })).toHaveValue(
      'Legacy External Neon Episode',
    )
    const cards = page.locator('main [data-cut-id]')
    await expect(cards).toHaveCount(2)
    await expect(cards.first().locator('textarea')).toHaveValue(
      'Wide skyline of Neo-Seoul under heavy rain.',
    )
    await expect(page.getByTestId('format-projection-switcher')).toContainText('Film 16:9')

    // Export .auf.json and verify passthrough metadata is preserved
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    const exportModal = page.locator('.fixed.inset-0.z-50')
    const dlPromise = page.waitForEvent('download')
    await exportModal.getByRole('button', { name: /\.auf\.json/ }).click()
    const exportedDownload = await dlPromise
    const exportedPath = await exportedDownload.path()
    expect(exportedPath).toBeTruthy()
    const exportedJson = JSON.parse(await fs.readFile(exportedPath!, 'utf-8'))
    expect(exportedJson.externalMeta).toEqual({
      pipeline: 'legacy-v2',
      customTag: 'keep-me',
    })
    expect(exportedJson.cuts[0].externalMeta).toEqual({
      nodeRef: 'node-1',
      customTag: 'keep-cut-meta',
    })

    // Close ExportModal, mutate title, then re-import the exported .auf.json to verify round-trip
    await page.keyboard.press('Escape')
    await page.getByRole('textbox', { name: 'Board title' }).fill('Temporary Mutated Title')
    await rail.locator('button').first().click()
    await page
      .locator('.fixed.inset-0.z-50 input[type="file"][accept*=".auf.json"]')
      .setInputFiles(exportedPath!)
    await expect(page.getByRole('textbox', { name: 'Board title' })).toHaveValue(
      'Legacy External Neon Episode',
    )
    await expect(page.locator('main [data-cut-id]')).toHaveCount(2)

    guards.assertClean()
  })

  test('bilingual (EN / KO) & responsive layout integrity across 1440x900, 768x1024 & 390x844', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page)
    await page.goto('/app')
    await waitForSaved(page)

    const viewports = [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]

    for (const locale of ['en', 'ko'] as const) {
      if (locale === 'ko') {
        await page.getByRole('button', { name: /Switch language/ }).click()
        await expect(page.getByRole('button', { name: '내보내기', exact: true })).toBeVisible()
        await expect(page.getByText('스토리 아크')).toBeVisible()
        await expect(page.getByTestId('format-projection-switcher')).toContainText(/웹툰 3:4|3:4/)
      }

      for (const vp of viewports) {
        await page.setViewportSize(vp)
        await page.waitForTimeout(100)

        // Zero horizontal page overflow
        const dims = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }))
        expect(
          dims.scrollWidth,
          `Overflow at ${locale} ${vp.width}x${vp.height}: ${dims.scrollWidth} > ${dims.innerWidth}`,
        ).toBeLessThanOrEqual(dims.innerWidth)

        // Header scrollWidth <= clientWidth and every visible header button within viewport
        const headerAudit = await page.evaluate(() => {
          const header = document.querySelector('header')
          if (!header) return null
          const buttons = Array.from(header.querySelectorAll('button'))
            .map((btn) => {
              const r = btn.getBoundingClientRect()
              const style = window.getComputedStyle(btn)
              return {
                label: btn.getAttribute('aria-label') || btn.textContent?.trim() || '',
                visible:
                  style.display !== 'none' &&
                  style.visibility !== 'hidden' &&
                  r.width > 0 &&
                  r.height > 0,
                left: r.left,
                right: r.right,
              }
            })
            .filter((b) => b.visible)
          return {
            scrollWidth: header.scrollWidth,
            clientWidth: header.clientWidth,
            innerWidth: window.innerWidth,
            buttons,
          }
        })
        expect(headerAudit).not.toBeNull()
        expect(
          headerAudit!.scrollWidth,
          `Header overflow at ${locale} ${vp.width}: ${headerAudit!.scrollWidth} > ${headerAudit!.clientWidth}`,
        ).toBeLessThanOrEqual(headerAudit!.clientWidth)
        expect(headerAudit!.buttons.length).toBeGreaterThan(0)
        for (const btn of headerAudit!.buttons) {
          expect(
            btn.left,
            `Header button "${btn.label}" left < 0 at ${locale} ${vp.width}`,
          ).toBeGreaterThanOrEqual(0)
          expect(
            btn.right,
            `Header button "${btn.label}" right > innerWidth at ${locale} ${vp.width}`,
          ).toBeLessThanOrEqual(headerAudit!.innerWidth)
        }

        // Primary TopBar & FloatingToolbar controls have non-zero bounding boxes inside viewport
        const exportBtnName = locale === 'en' ? 'Export' : '내보내기'
        const animaticBtnName = locale === 'en' ? 'Play Animatic' : '애니매틱 재생'
        const exportBox = await page
          .getByRole('button', { name: exportBtnName, exact: true })
          .boundingBox()
        const animaticBox = await page.getByRole('button', { name: animaticBtnName }).boundingBox()
        const switcherBox = await page.getByTestId('format-projection-switcher').boundingBox()

        for (const [label, box] of [
          ['Export', exportBox],
          ['Animatic', animaticBox],
          ['FormatSwitcher', switcherBox],
        ] as const) {
          expect(box, `${label} missing at ${locale} ${vp.width}`).not.toBeNull()
          expect(box!.width).toBeGreaterThan(0)
          expect(box!.height).toBeGreaterThan(0)
          expect(box!.x).toBeGreaterThanOrEqual(0)
          expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 1)
        }

        // Verify FloatingToolbar buttons fit cleanly inside viewport width
        const toolLabels =
          locale === 'en'
            ? [
                'Select (V)',
                'Pan (H)',
                'Add Cut (C)',
                'Frame / Stamp (F)',
                'Sketch (B)',
                'Bubble / Caption (T)',
              ]
            : [
                '선택 (V)',
                '이동 (H)',
                '컷 추가 (C)',
                '구도 / 스탬프 (F)',
                '스케치 (B)',
                '말풍선 / 자막 (T)',
              ]

        for (const tLabel of toolLabels) {
          const box = await page.locator(`button[aria-label="${tLabel}"]`).boundingBox()
          expect(box, `Tool ${tLabel} missing at ${locale} ${vp.width}`).not.toBeNull()
          expect(box!.width).toBeGreaterThan(0)
          expect(box!.x).toBeGreaterThanOrEqual(0)
          expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 1)
        }

        // On narrower viewports (< 1024px), drawers open & dismiss cleanly via backdrop click
        if (vp.width < 1024) {
          const railLabel = locale === 'en' ? 'Story Outline' : '스토리 아웃라인'
          const inspectorLabel = locale === 'en' ? 'Cut Inspector' : '컷 인스펙터'
          const rail = page.locator(`aside[aria-label="${railLabel}"]`)
          const inspector = page.locator(`aside[aria-label="${inspectorLabel}"]`)

          // Dismiss any drawers that were open from a wider desktop viewport
          if ((await rail.count()) > 0 || (await inspector.count()) > 0) {
            await page.keyboard.press('Escape')
            await expect(rail).toHaveCount(0)
            await expect(inspector).toHaveCount(0)
          }

          // Open StoryRail and dismiss via backdrop click on the right side
          await page.getByRole('button', { name: railLabel }).click()
          await expect(rail).toBeVisible()
          await page
            .locator('.fixed.inset-0.top-12.z-20')
            .first()
            .click({ position: { x: vp.width - 20, y: 200 } })
          await expect(rail).toHaveCount(0)

          // Open CutInspector and dismiss via backdrop click on the left side
          const inspectorBtnLabel =
            locale === 'en' ? 'Toggle Cut Inspector' : '컷 인스펙터 열기/닫기'
          await page.getByRole('button', { name: inspectorBtnLabel }).click()
          await expect(inspector).toBeVisible()
          await page
            .locator('.fixed.inset-0.top-12.z-20')
            .first()
            .click({ position: { x: 20, y: 200 } })
          await expect(inspector).toHaveCount(0)
        }
      }

      // Open ExportModal on 390x844 mobile viewport and verify action buttons are not clipped
      await page.setViewportSize({ width: 390, height: 844 })
      const exportBtnName = locale === 'en' ? 'Export' : '내보내기'
      await page.getByRole('button', { name: exportBtnName, exact: true }).click()
      const aufBtn = page.getByRole('button', { name: /\.auf\.json/ })
      const aufBox = await aufBtn.boundingBox()
      expect(aufBox).not.toBeNull()
      expect(aufBox!.width).toBeGreaterThan(100)
      expect(aufBox!.x + aufBox!.width).toBeLessThanOrEqual(390)
      await page.keyboard.press('Escape')
    }

    guards.assertClean()
  })
})
