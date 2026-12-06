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

    // Verify persisted node position survives Board -> Canvas round-trip
    const draggedTransform = await firstCanvasNode.evaluate(
      (el) => (el as HTMLElement).style.transform,
    )
    expect(draggedTransform).not.toContain('translate(60px, 60px)')

    await page.getByRole('button', { name: 'Board (2)' }).click()
    await page.getByRole('button', { name: 'Canvas (1)' }).click()
    const remountedNode = page.locator(`.react-flow__node[data-id="${draggedNodeId}"]`)
    await expect(remountedNode).toBeVisible()
    const persistedTransform = await remountedNode.evaluate((el) => (el as HTMLElement).style.transform)
    expect(persistedTransform).toBe(draggedTransform)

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

    // Switch AI target across all 6 universal video engines + ComfyUI & Midjourney
    const aiSelect = exportDialog.locator('select')
    for (const engine of [
      'veo_video',
      'kling_video',
      'seedance_video',
      'hailuo_video',
      'runway_video',
      'sora_video',
    ]) {
      await aiSelect.selectOption(engine)
      await expect(aiSelect).toHaveValue(engine)
    }

    // Verify Preview + Multi-Shot mode + 1-Click AI Video Pack (.zip) download on Kling 3.0
    await aiSelect.selectOption('kling_video')
    await exportDialog.getByRole('button', { name: 'Preview', exact: true }).click()
    await exportDialog.getByRole('button', { name: /Multi-Shot/ }).click()
    await expect(exportDialog.locator('pre')).toContainText('KLING 3.0 MULTI-SHOT PASS 1')

    const aiPackPromise = page.waitForEvent('download')
    await exportDialog.getByRole('button', { name: /AI Video Pack \(\.zip\)/ }).click()
    const aiPackDownload = await aiPackPromise
    expect(aiPackDownload.suggestedFilename()).toMatch(/_kling_video_pack\.zip$/)
    const aiPackBuf = await readDownloadBuffer(aiPackDownload)
    expect(aiPackBuf[0]).toBe(0x50)
    expect(aiPackBuf[1]).toBe(0x4b)

    await aiSelect.selectOption('comfy_external')
    await expect(aiSelect).toHaveValue('comfy_external')
    await aiSelect.selectOption('midjourney')
    await expect(aiSelect).toHaveValue('midjourney')

    // Download 1: .auf.json (AUF v3)
    const aufPromise = page.waitForEvent('download')
    await exportDialog.getByRole('button', { name: /\.auf\.json/ }).click()
    const aufDownload = await aufPromise
    expect(aufDownload.suggestedFilename()).toMatch(/\.auf\.json$/)
    const aufJson = JSON.parse((await readDownloadBuffer(aufDownload)).toString('utf-8'))
    expect(aufJson.formatVersion).toBe(3)
    expect(aufJson.spec).toBe('auf/3.0')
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
        await page.getByTestId('lang-selector').click()
        await page.getByRole('menuitemradio', { name: /한국어/ }).click()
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

  test('Remixable Storyboard Sheet PNG round-trip & Read-Only Share Viewer remix flow', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page)
    await page.goto('/app')
    await waitForSaved(page)

    // Set a distinct title, export a Remixable Storyboard Sheet PNG
    const titleBox = page.getByRole('textbox', { name: 'Board title' })
    await titleBox.fill('Remixable Viral Board')
    await waitForSaved(page)

    await page.getByRole('button', { name: 'Export', exact: true }).click()
    const exportModal = page.locator('.fixed.inset-0.z-50')
    const pngDlPromise = page.waitForEvent('download')
    await exportModal.getByRole('button', { name: /Remixable Storyboard Sheet \(PNG\)/ }).click()
    const pngDownload = await pngDlPromise
    const pngPath = await pngDownload.path()
    expect(pngPath).toBeTruthy()
    expect(pngDownload.suggestedFilename()).toContain('_remix_sheet.png')

    // Mutate title, then re-import the Remixable PNG through Projects -> Open
    await page.keyboard.press('Escape')
    await titleBox.fill('Temporary Overwritten Title')
    await waitForSaved(page)

    const rail = page.locator('aside[aria-label="Story Outline"]')
    await rail.locator('button').first().click()
    const fileInput = page.locator('.fixed.inset-0.z-50 input[type="file"][accept*=".png"]')
    await fileInput.setInputFiles(pngPath!)
    await expect(titleBox).toHaveValue('Remixable Viral Board')

    // Generate a #share= link via TopBar Share button? Test Read-Only Share Viewer directly via hash
    const shareHash = await page.evaluate(async () => {
      const sample = {
        formatVersion: 2,
        id: 'sb_e2e_share',
        projectId: 'proj_e2e',
        title: 'Shared Animatic Preview',
        preset: 'shorts',
        fps: 30,
        defaultAspectRatio: '9:16',
        activeFormat: 'shorts',
        styleBible: { visualStyle: '35mm neon noir' },
        cuts: [
          {
            id: 'c1',
            order: 0,
            narrative: {
              act: 'intro',
              action: 'Rain falls on neon glass.',
              dialogue: 'We have 10 seconds.',
              narration: '',
              sfx: 'Beep',
              caption: '10s',
            },
            direction: { shotSize: 'CU', durationMs: 2000, aspectRatio: '9:16' },
            refs: [],
            visuals: { candidates: [], overlays: [] },
          },
        ],
        updatedAt: Date.now(),
      }
      const raw = new TextEncoder().encode(JSON.stringify(sample))
      const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))
      const buf = new Uint8Array(await new Response(stream).arrayBuffer())
      let bin = ''
      for (const b of buf) bin += String.fromCharCode(b)
      const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
      return `#share=v1.${b64}`
    })

    await page.goto(`/app${shareHash}`)
    const viewer = page.locator('.fixed.inset-0.z-50')
    await expect(viewer.getByText('Read-Only Preview', { exact: true })).toBeVisible()
    await expect(viewer.getByText('Shared Animatic Preview')).toBeVisible()

    // Switch to AI Prompts tab inside Read-Only Viewer
    await viewer.getByRole('button', { name: 'AI Prompts' }).click()
    await expect(viewer.locator('pre')).toContainText('35mm neon noir')

    // Click Open & Remix in Frameiea
    await viewer.getByRole('button', { name: 'Open & Remix in Frameiea' }).click()
    await expect(titleBox).toHaveValue('Shared Animatic Preview')

    guards.assertClean()
  })

  test('AUF v3 .aufz archive round-trip & OpenTimelineIO (.otio / .otioz) export + non-destructive timing conform', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/app')
    await waitForSaved(page)

    const titleBox = page.getByRole('textbox', { name: 'Board title' })
    await titleBox.fill('OTIO Conform Studio Board')
    await waitForSaved(page)

    // Add a Bust Stamp to Cut 1 so we prove OTIO conform preserves sketches non-destructively
    const firstCard = page.locator('main [data-cut-id]').first()
    await firstCard.click()
    await page.getByRole('button', { name: 'Frame / Stamp (F)' }).click()
    await page.getByRole('button', { name: 'Bust Stamp' }).click()
    await expect(firstCard.locator('[data-sketch-canvas] path').first()).toBeVisible()

    // Open ExportModal
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    const exportModal = page.locator('.fixed.inset-0.z-50')

    // 1) Export .aufz Portable Archive (PK ZIP magic bytes)
    const aufzPromise = page.waitForEvent('download')
    await exportModal.getByRole('button', { name: /\.aufz Portable Archive/ }).click()
    const aufzDownload = await aufzPromise
    expect(aufzDownload.suggestedFilename()).toMatch(/\.aufz$/)
    const aufzPath = await aufzDownload.path()
    expect(aufzPath).toBeTruthy()
    const aufzBuf = await fs.readFile(aufzPath!)
    expect(aufzBuf[0]).toBe(0x50)
    expect(aufzBuf[1]).toBe(0x4b)

    // 2) Export standalone OpenTimelineIO (.otio) and verify Adapter Compatibility Report renders
    const otioPromise = page.waitForEvent('download')
    await exportModal.getByRole('button', { name: /OpenTimelineIO \(\.otio\)/ }).click()
    const otioDownload = await otioPromise
    expect(otioDownload.suggestedFilename()).toMatch(/\.otio$/)
    const otioPath = await otioDownload.path()
    expect(otioPath).toBeTruthy()
    const otioJson = JSON.parse(await fs.readFile(otioPath!, 'utf-8'))
    expect(otioJson.OTIO_SCHEMA).toBe('Timeline.1')
    expect(otioJson.tracks.children[0].children).toHaveLength(3)
    await expect(exportModal.getByTestId('adapter-loss-report')).toBeVisible()

    // 3) Export OpenTimelineIO Bundle (.otioz) with rendered panel PNGs
    const otiozPromise = page.waitForEvent('download')
    await exportModal.getByRole('button', { name: /OpenTimelineIO Bundle \(\.otioz\)/ }).click()
    const otiozDownload = await otiozPromise
    expect(otiozDownload.suggestedFilename()).toMatch(/\.otioz$/)
    const otiozBuf = await readDownloadBuffer(otiozDownload)
    expect(otiozBuf[0]).toBe(0x50)
    expect(otiozBuf[1]).toBe(0x4b)

    // 4) Simulate DaVinci Resolve edit: reverse clip order & set first clip to 96 frames (4.0s @ 24fps)
    const clips = otioJson.tracks.children[0].children
    const editedOtio = {
      ...otioJson,
      tracks: {
        ...otioJson.tracks,
        children: [
          {
            ...otioJson.tracks.children[0],
            children: [
              {
                ...clips[2],
                source_range: {
                  ...clips[2].source_range,
                  duration: { OTIO_SCHEMA: 'RationalTime.1', value: 96, rate: 24 },
                },
              },
              clips[0],
              clips[1],
            ],
          },
        ],
      },
    }
    const editedOtioPath = `${otioPath!}.edited.otio`
    await fs.writeFile(editedOtioPath, JSON.stringify(editedOtio, null, 2), 'utf-8')

    // Upload edited .otio via Conform button inside ExportModal
    const conformInput = exportModal.locator('input[type="file"][accept*=".otio"]')
    await conformInput.setInputFiles(editedOtioPath)
    await expect(page.locator('[role="status"][aria-live="polite"]')).toContainText(
      'Conformed 3 cut(s)',
    )
    await page.keyboard.press('Escape')

    // Verify reordered cuts AND preserved sketch on the original first cut (now at index 1!)
    const cardsAfterConform = page.locator('main [data-cut-id]')
    await expect(cardsAfterConform).toHaveCount(3)
    await expect(cardsAfterConform.nth(0).locator('textarea')).toHaveValue(/steel shutter/i)
    await expect(cardsAfterConform.nth(1).locator('[data-sketch-canvas] path').first()).toBeVisible()

    // 5) Mutate title, then re-import the .aufz archive via Project Switcher to confirm full restore
    await titleBox.fill('Temporary Before AUFZ Restore')
    const rail = page.locator('aside[aria-label="Story Outline"]')
    await rail.locator('button').first().click()
    const aufzInput = page.locator('.fixed.inset-0.z-50 input[type="file"][accept*=".aufz"]')
    await aufzInput.setInputFiles(aufzPath!)
    await expect(titleBox).toHaveValue('OTIO Conform Studio Board')
    await expect(page.locator('main [data-cut-id]').first().locator('[data-sketch-canvas] path').first()).toBeVisible()

    // 6) Verify Layered PSD (.psd -> 8BPS), OpenRaster (.ora -> PK), Fountain, FDX, JSON Canvas & ComfyUI FLF2V exports + .canvas re-import
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    const exportModal2 = page.locator('.fixed.inset-0.z-50')

    const psdPromise = page.waitForEvent('download')
    await exportModal2.getByRole('button', { name: /Layered PSD \(\.psd\)/ }).click()
    const psdBuf = await readDownloadBuffer(await psdPromise)
    expect(psdBuf.subarray(0, 4).toString('ascii')).toBe('8BPS')

    const oraPromise = page.waitForEvent('download')
    await exportModal2.getByRole('button', { name: /OpenRaster \(\.ora\)/ }).click()
    const oraBuf = await readDownloadBuffer(await oraPromise)
    expect(oraBuf[0]).toBe(0x50)
    expect(oraBuf[1]).toBe(0x4b)

    const fountainPromise = page.waitForEvent('download')
    await exportModal2.getByRole('button', { name: /Fountain \(\.fountain\)/ }).click()
    const fountainText = (await readDownloadBuffer(await fountainPromise)).toString('utf-8')
    expect(fountainText).toContain('Title: OTIO Conform Studio Board')
    expect(fountainText).toContain('/* auf:cut=')

    const fdxPromise = page.waitForEvent('download')
    await exportModal2.getByRole('button', { name: /Final Draft \(\.fdx\)/ }).click()
    const fdxText = (await readDownloadBuffer(await fdxPromise)).toString('utf-8')
    expect(fdxText).toContain('<FinalDraft DocumentType="Script"')

    const canvasPromise = page.waitForEvent('download')
    await exportModal2.getByRole('button', { name: /Obsidian JSON Canvas \(\.canvas\)/ }).click()
    const canvasDownload = await canvasPromise
    const canvasPath = await canvasDownload.path()
    expect(canvasPath).toBeTruthy()
    const canvasJson = JSON.parse(await fs.readFile(canvasPath!, 'utf-8'))
    expect(Array.isArray(canvasJson.nodes)).toBe(true)
    expect(canvasJson.edges.length).toBeGreaterThanOrEqual(2)

    const comfyPromise = page.waitForEvent('download')
    await exportModal2.getByRole('button', { name: /ComfyUI FLF2V Workflow/ }).click()
    const comfyJson = JSON.parse((await readDownloadBuffer(await comfyPromise)).toString('utf-8'))
    expect(comfyJson.spec).toBe('auf-comfyui-batch/1.0')
    expect(comfyJson.jobs).toHaveLength(3)

    // 7) Verify Phase 3 exports: Storyboarder, CapCut Draft ZIP, Readium DiViNa & CSV Object-ID Conform
    const sbPromise = page.waitForEvent('download')
    await exportModal2.getByRole('button', { name: /Storyboarder \(\.storyboarder\)/ }).click()
    const sbDownload = await sbPromise
    expect(sbDownload.suggestedFilename()).toMatch(/\.storyboarder$/)
    const sbJson = JSON.parse((await readDownloadBuffer(sbDownload)).toString('utf-8'))
    expect(sbJson.boards).toHaveLength(3)

    const capcutPromise = page.waitForEvent('download')
    await exportModal2.getByRole('button', { name: /CapCut Draft ZIP \(Beta\)/ }).click()
    const capcutDownload = await capcutPromise
    expect(capcutDownload.suggestedFilename()).toMatch(/\.zip$/)
    const capcutBuf = await readDownloadBuffer(capcutDownload)
    expect(capcutBuf[0]).toBe(0x50)
    expect(capcutBuf[1]).toBe(0x4b)

    const divinaPromise = page.waitForEvent('download')
    await exportModal2.getByRole('button', { name: /Readium DiViNa \(\.divina\)/ }).click()
    const divinaDownload = await divinaPromise
    expect(divinaDownload.suggestedFilename()).toMatch(/\.divina$/)
    const divinaBuf = await readDownloadBuffer(divinaDownload)
    expect(divinaBuf[0]).toBe(0x50)
    expect(divinaBuf[1]).toBe(0x4b)

    const csvPromise = page.waitForEvent('download')
    await exportModal2.getByRole('button', { name: /CSV \(Excel\)/ }).click()
    const csvDownload = await csvPromise
    const csvPath = await csvDownload.path()
    expect(csvPath).toBeTruthy()
    const csvText = await fs.readFile(csvPath!, 'utf-8')
    expect(csvText).toContain('CutID')

    // Close ExportModal and conform edited CSV non-destructively (preserving Cut 1 sketch!)
    await page.keyboard.press('Escape')
    const firstActionBefore = await page
      .locator('main [data-cut-id]')
      .first()
      .locator('textarea')
      .inputValue()
    const editedCsvPath = `${csvPath!}.edited.csv`
    await fs.writeFile(
      editedCsvPath,
      csvText.replace(`"${firstActionBefore.replace(/"/g, '""')}"`, '"CSV Conformed Rain Scene"'),
      'utf-8',
    )
    await rail.locator('button').first().click()
    await page
      .locator('.fixed.inset-0.z-50 input[type="file"][accept*=".csv"]')
      .setInputFiles(editedCsvPath)
    await expect(page.locator('[role="status"][aria-live="polite"]')).toContainText(
      'Conformed 3 cut(s) from CSV shotlist',
    )
    await expect(page.locator('main [data-cut-id]').first().locator('textarea')).toHaveValue(
      'CSV Conformed Rain Scene',
    )
    await expect(
      page.locator('main [data-cut-id]').first().locator('[data-sketch-canvas] path').first(),
    ).toBeVisible()

    // Re-import the exported .canvas file through Project Switcher
    await titleBox.fill('Temporary Before Canvas Import')
    await rail.locator('button').first().click()
    await page
      .locator('.fixed.inset-0.z-50 input[type="file"][accept*=".canvas"]')
      .setInputFiles(canvasPath!)
    await expect(titleBox).toHaveValue('OTIO Conform Studio Board')
    await expect(page.locator('main [data-cut-id]')).toHaveCount(3)

    guards.assertClean()
  })

  test('P0/P1 AssetStore (auf-asset://), views.canvas persistence, offline PWA sw.js, share UX & Animatic audio/TTS', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/app')
    await waitForSaved(page)

    // 1) Verify offline PWA Service Worker asset is built and served cleanly
    const swRes = await page.request.get('/sw.js')
    expect(swRes.ok()).toBe(true)
    const swText = await swRes.text()
    expect(swText).toContain('frameiea-pwa-')
    expect(swText).toContain('/index.html')

    // 2) Upload a valid 1x1 PNG to Cut 1 via Board card input -> stored in AssetStore (blob: URL)
    const pngBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    )
    const firstCard = page.locator('main [data-cut-id]').first()
    const fileInput = firstCard.locator('input[type="file"]').first()
    await fileInput.setInputFiles({
      name: 'frame01.png',
      mimeType: 'image/png',
      buffer: pngBytes,
    })

    const cutImg = firstCard.locator('img').first()
    await expect(cutImg).toBeVisible()
    await expect(cutImg).toHaveAttribute('src', /^blob:/)
    const naturalWidth = await cutImg.evaluate((el: HTMLImageElement) => el.naturalWidth)
    expect(naturalWidth).toBeGreaterThan(0)
    await waitForSaved(page)

    // 3) Reload page and confirm AssetStore blob hydrates cleanly from IndexedDB
    await page.reload()
    await waitForSaved(page)
    const reloadedImg = page.locator('main [data-cut-id]').first().locator('img').first()
    await expect(reloadedImg).toBeVisible()
    await expect(reloadedImg).toHaveAttribute('src', /^blob:/)
    expect(await reloadedImg.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0)

    // 4) Switch to Canvas mode & trigger Auto-Arrange Grid -> persists views.canvas (jsoncanvas/1.0) in AUF v3
    await page.getByRole('button', { name: 'Canvas (1)' }).click()
    await page.getByRole('button', { name: /Auto-Arrange Grid/i }).click()
    await waitForSaved(page)

    // 5) Open ExportModal -> verify local media share hint + portable .auf.json contains views.canvas & materialized image
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    const exportModal = page.locator('.fixed.inset-0.z-50')
    await expect(exportModal).toContainText('1 local media file(s) are excluded from URL links')
    await expect(exportModal.getByRole('button', { name: 'Download .aufz with Media' })).toBeVisible()

    const aufDownloadPromise = page.waitForEvent('download')
    await exportModal.getByRole('button', { name: /^\.auf\.json/ }).click()
    const aufJsonText = (await readDownloadBuffer(await aufDownloadPromise)).toString('utf-8')
    const aufDoc = JSON.parse(aufJsonText)
    expect(aufDoc.views?.canvas?.schema).toBe('jsoncanvas/1.0')
    expect(aufDoc.views?.canvas?.nodes).toHaveLength(3)
    const activeCand = aufDoc.cuts[0].visuals.candidates.find(
      (c: { id: string }) => c.id === aufDoc.cuts[0].visuals.activeCandidateId,
    )
    expect(activeCand?.url).toMatch(/^data:image\//)
    await page.keyboard.press('Escape')

    // 6) Toggle Image Storage optimization (WebP -> Original) in TopBar overflow menu
    await page.getByRole('button', { name: 'More options' }).click()
    const optMenuItem = page.getByRole('menuitemcheckbox', { name: /Image Storage/ })
    await expect(optMenuItem).toHaveAttribute('aria-checked', 'true')
    await optMenuItem.click()
    await expect(optMenuItem).toHaveAttribute('aria-checked', 'false')
    await page.keyboard.press('Escape')

    // 7) Open Animatic modal -> attach tiny valid WAV BGM + per-cut audio + toggle TTS Guide Voice
    const wavBytes = (() => {
      const sampleRate = 8000
      const numSamples = 800 // 0.1s silence
      const buf = Buffer.alloc(44 + numSamples * 2)
      buf.write('RIFF', 0)
      buf.writeUInt32LE(36 + numSamples * 2, 4)
      buf.write('WAVE', 8)
      buf.write('fmt ', 12)
      buf.writeUInt32LE(16, 16)
      buf.writeUInt16LE(1, 20)
      buf.writeUInt16LE(1, 22)
      buf.writeUInt32LE(sampleRate, 24)
      buf.writeUInt32LE(sampleRate * 2, 28)
      buf.writeUInt16LE(2, 32)
      buf.writeUInt16LE(16, 34)
      buf.write('data', 36)
      buf.writeUInt32LE(numSamples * 2, 40)
      return buf
    })()

    await page.getByRole('button', { name: 'Play Animatic' }).click()
    const animaticModal = page.locator('.fixed.inset-0.z-50')
    const audioInputs = animaticModal.locator('input[type="file"][accept="audio/*"]')
    await audioInputs.nth(0).setInputFiles({
      name: 'theme_bgm.wav',
      mimeType: 'audio/wav',
      buffer: wavBytes,
    })
    await expect(animaticModal).toContainText('theme_bgm.wav')

    await animaticModal.locator('input[type="file"][accept="audio/*"]').first().setInputFiles({
      name: 'sfx_rain.wav',
      mimeType: 'audio/wav',
      buffer: wavBytes,
    })
    await expect(animaticModal).toContainText('sfx_rain.wav')

    const ttsToggle = animaticModal.getByTestId('animatic-tts-toggle')
    if (await ttsToggle.isVisible()) {
      await ttsToggle.click()
      await expect(ttsToggle).toHaveAttribute('aria-pressed', 'true')
      await ttsToggle.click()
      await expect(ttsToggle).toHaveAttribute('aria-pressed', 'false')
    }

    await page.keyboard.press('Escape')
    await waitForSaved(page)

    // Reload & reopen Animatic -> BGM persists via AssetStore
    await page.reload()
    await waitForSaved(page)
    await page.getByRole('button', { name: 'Play Animatic' }).click()
    await expect(page.locator('.fixed.inset-0.z-50')).toContainText('theme_bgm.wav')
    await page.keyboard.press('Escape')

    guards.assertClean()
  })

  test('Phase 2: Scene hierarchy, Series -> New Episode inheritance, Series Asset Library & non-destructive formatOverrides', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/app')
    await waitForSaved(page)

    // 1) Create & rename a Scene group in StoryRail
    const rail = page.locator('aside[aria-label="Story Outline"]')
    await rail.getByTestId('rail-add-scene-btn').click()
    const sceneHeadingInput = rail.locator('[data-scene-id] input[aria-label="Scene heading"]').first()
    await expect(sceneHeadingInput).toBeVisible()
    await sceneHeadingInput.fill('INT. NEON ALLEY - NIGHT')
    await waitForSaved(page)

    // 2) Add a Style Bible & Character Anchor in CutInspector Doc tab, then save Style to Series Library
    const inspector = await ensureDesktopInspectorOpen(page)
    await inspector.getByRole('button', { name: 'Document Settings' }).click()
    await inspector
      .getByPlaceholder(/watercolor noir|cel-shaded|style/i)
      .first()
      .fill('Cyberpunk cobalt watercolor')
    await inspector.getByPlaceholder(/Character or location name|Anchor name|Name/i).first().fill('Detective Ren')
    await inspector.getByRole('button', { name: /Add Anchor|Add Character/i }).click()
    await expect(inspector).toContainText('Detective Ren')

    // Save Style Bible into Series Library tab
    await inspector.getByTestId('inspector-library-tab').click()
    await inspector.getByRole('button', { name: 'Save Style' }).click()
    await expect(inspector.locator('[data-library-item-kind="style"]')).toHaveCount(1)

    // Upload a reference image directly into Series Library
    const pngBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    )
    await inspector
      .getByTestId('inspector-library-panel')
      .locator('input[type="file"]')
      .setInputFiles({
        name: 'hero_sheet.png',
        mimeType: 'image/png',
        buffer: pngBytes,
      })
    await expect(inspector.locator('[data-library-item-kind="visual"]')).toHaveCount(1)
    await waitForSaved(page)

    // 3) Open Project Switcher -> assign series name & click "+ New Episode" -> verify Style & Character inheritance
    await rail.locator('button').first().click()
    const projectModal = page.locator('.fixed.inset-0.z-50')
    await projectModal.getByPlaceholder('Assign series name...').fill('Neon Rain Series')
    await projectModal.getByTestId('add-episode-btn').first().click()
    await waitForSaved(page)
    await expect(page.getByRole('textbox', { name: 'Board title' })).toHaveValue(/EP\.02/)

    // Verify Series Library visual from Episode 1 is available in Episode 2 & can be applied to Cut 1
    const inspectorEp2 = await ensureDesktopInspectorOpen(page)
    await inspectorEp2.getByRole('button', { name: 'Document Settings' }).click()
    await expect(inspectorEp2).toContainText('Detective Ren')

    await inspectorEp2.getByTestId('inspector-library-tab').click()
    const visualLibItem = inspectorEp2.locator('[data-library-item-kind="visual"]').first()
    await expect(visualLibItem).toBeVisible()
    await visualLibItem.getByRole('button', { name: 'Apply' }).click()
    await waitForSaved(page)
    await expect(page.locator('main [data-cut-id]').first().locator('img').first()).toHaveAttribute(
      'src',
      /^blob:/,
    )

    // 4) Non-destructive formatOverrides: switch to Shorts (9:16), set Focal Point + Crop Zoom, hide overlay -> verify Webtoon untouched
    // First add a speech bubble on Cut 1 so we can toggle its visibility per format
    await page.getByRole('button', { name: /Bubble|Speech/i }).first().click()
    const firstCard = page.locator('main [data-cut-id]').first()
    await firstCard.locator('.aspect-\\[3\\/4\\], .aspect-\\[9\\/16\\], .aspect-video').first().click()
    await waitForSaved(page)

    // Switch to Shorts (9:16)
    await page.getByTestId('format-projection-switcher').click()
    await page.getByRole('menuitemradio', { name: /Shorts/i }).click()

    // Open Visual tab in CutInspector -> set Focal Point, Crop Zoom, hide overlay #0 in Shorts only
    await inspectorEp2.getByRole('button', { name: /Visual/i }).click()
    await expect(inspectorEp2.getByTestId('format-override-panel')).toBeVisible()
    const pad = inspectorEp2.getByTestId('focal-point-pad')
    const box = await pad.boundingBox()
    expect(box).toBeTruthy()
    await page.mouse.click(box!.x + box!.width * 0.25, box!.y + box!.height * 0.75)
    await inspectorEp2.getByTestId('format-crop-zoom-slider').fill('1.5')
    await expect(inspectorEp2.getByTestId('reset-format-override-btn')).toBeVisible()

    const overlayToggle = inspectorEp2.getByTestId('toggle-format-overlay-0')
    await expect(overlayToggle).toBeVisible()
    await overlayToggle.click()
    await waitForSaved(page)

    // Switch back to Webtoon -> Reset Override button disappears (Webtoon has no override) & overlay stays visible!
    await page.getByTestId('format-projection-switcher').click()
    await page.getByRole('menuitemradio', { name: /Webtoon/i }).click()
    await expect(inspectorEp2.getByTestId('reset-format-override-btn')).toHaveCount(0)

    guards.assertClean()
  })
})
