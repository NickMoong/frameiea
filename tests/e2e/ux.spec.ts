import { devices, expect, test, type Page } from '@playwright/test'

const saveStatus = (page: Page) => page.locator('[data-save-status]')
const modal = (page: Page) => page.locator('.fixed.inset-0.z-50')
const cards = (page: Page) => page.locator('main [data-cut-id]')
const toast = (page: Page) => page.locator('[role="status"][aria-live="polite"]')
const title = (page: Page) => page.getByRole('textbox', { name: 'Board title' })
const undoButton = (page: Page) => page.getByRole('button', { name: /^Undo/ }).first()

const cutIds = (page: Page) =>
  cards(page).evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.cutId))

async function openStudio(page: Page) {
  await page.goto('/app')
  await expect(saveStatus(page)).toHaveAttribute('data-save-status', 'saved')
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('shortcuts leave browser keys alone and work with a Korean input on', async ({ page }) => {
    await openStudio(page)
    await expect(cards(page)).toHaveCount(3)
    await page.keyboard.press('Control+c')
    await page.keyboard.press('Alt+1')
    await expect(cards(page)).toHaveCount(3)

    await page.evaluate(() =>
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ㅊ', code: 'KeyC', bubbles: true }),
      ),
    )
    await expect(cards(page)).toHaveCount(4)
  })

  test('modal windows take, keep and return the focus', async ({ page }) => {
    await openStudio(page)
    const exportButton = page.getByRole('button', { name: 'Export', exact: true })
    await exportButton.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    const focusInside = () => dialog.evaluate((el) => el.contains(document.activeElement))
    await expect.poll(focusInside).toBe(true)
    await page.keyboard.press('Shift+Tab')
    expect(await focusInside()).toBe(true)
    for (let i = 0; i < 40; i++) await page.keyboard.press('Tab')
    expect(await focusInside()).toBe(true)

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(exportButton).toBeFocused()
  })

  test('a pasted script survives a drag out of the window and closing it', async ({ page }) => {
    await openStudio(page)
    await page.getByTestId('topbar-script-btn').click()
    const script = modal(page).locator('textarea')
    await script.fill('A long script. '.repeat(30))
    const box = (await script.boundingBox())!
    await page.mouse.move(box.x + 100, box.y + 20)
    await page.mouse.down()
    await page.mouse.move(40, box.y + 20, { steps: 5 })
    await page.mouse.up()
    await expect(script).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(modal(page)).toHaveCount(0)
    await page.getByTestId('topbar-script-btn').click()
    await expect(script).toHaveValue(/^A long script\./)
  })

  test('a pasted screenplay becomes scenes and cuts, and one undo takes it back', async ({ page }) => {
    await openStudio(page)
    await page.getByTestId('topbar-script-btn').click()
    await modal(page)
      .locator('textarea')
      .fill('S#1. 골목 / 밤\n비가 내린다.\n민수: 미안해, 늦었어.\n지연: 왜 이제 와?\n\nS#2. 카페 / 낮\n커피가 식는다.')
    await expect(modal(page)).toContainText('3 cuts detected')
    await page.getByTestId('script-subdivide').uncheck()
    await expect(modal(page)).toContainText('2 cuts detected')
    await page.getByTestId('script-subdivide').check()
    await page.getByRole('button', { name: 'Create 3 Cuts' }).click()

    await expect(cards(page)).toHaveCount(6)
    const headings = page.getByRole('textbox', { name: 'Scene heading' })
    await expect(headings).toHaveCount(2)
    await expect(headings.first()).toHaveValue('S#1. 골목 / 밤')

    await undoButton(page).click()
    await expect(cards(page)).toHaveCount(3)
    await expect(headings).toHaveCount(0)
  })

  test('deleting a project asks first, deleting a cut can be undone', async ({ page }) => {
    await openStudio(page)
    await cards(page).first().hover()
    await cards(page).first().getByTestId('cut-card-more-btn').click()
    await cards(page).first().getByRole('menuitem', { name: 'Delete cut' }).click()
    await expect(cards(page)).toHaveCount(2)
    await page.getByTestId('toast-undo-btn').click()
    await expect(cards(page)).toHaveCount(3)

    await page.locator('aside[aria-label="Story Outline"] button').first().click()
    const rows = modal(page).getByTitle('Delete project')
    await expect(rows).toHaveCount(1)
    const confirm = page.getByTestId('confirm-dialog')
    await rows.first().click()
    await expect(confirm).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(confirm).toHaveCount(0)
    await expect(modal(page)).toBeVisible()
    await expect(rows).toHaveCount(1)

    await rows.first().click()
    await page.getByTestId('confirm-accept-btn').click()
    await expect(toast(page)).toContainText('Deleted project.')
  })

  test('messages stay readable above an open window', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await openStudio(page)
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    await modal(page).getByRole('button', { name: /Copy shareable link/ }).click()
    await expect(toast(page)).not.toBeEmpty()
    // Messages let clicks through, so hit testing only finds them with that switched off.
    const onTop = await toast(page).evaluate((el) => {
      const message = el.firstElementChild as HTMLElement
      el.style.pointerEvents = message.style.pointerEvents = 'auto'
      const box = message.getBoundingClientRect()
      const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
      return el.contains(top)
    })
    expect(onTop).toBe(true)
  })

  test('typing is undone by phrase and a duration can be typed digit by digit', async ({ page }) => {
    await openStudio(page)
    const text = cards(page).first().locator('textarea').first()
    const before = await text.inputValue()
    await text.press('End')
    await text.pressSequentially(' hello world', { delay: 10 })
    await undoButton(page).click()
    await expect(text).toHaveValue(before)

    await page.getByRole('button', { name: 'Toggle Cut Inspector' }).click()
    const duration = page.locator('aside[aria-label="Cut Inspector"] input[type="number"]').first()
    await duration.selectText()
    await duration.pressSequentially('4.5', { delay: 30 })
    await expect(duration).toHaveValue('4.5')
    await duration.blur()
    await expect(duration).toHaveValue('4.5')
    await expect(cards(page).first().getByTestId('cut-duration-btn')).toContainText('4.5')
  })

  test('cuts can be reordered with the keyboard', async ({ page }) => {
    await openStudio(page)
    const [first, second, third] = await cutIds(page)
    await cards(page).first().locator('button:has(svg.lucide-grip-vertical)').focus()
    await page.keyboard.press('Space')
    await expect(page.locator('#DndLiveRegion-0')).toContainText('Picked up cut 1')
    // dnd-kit starts listening for the arrow keys a moment after the cut was picked up.
    await page.waitForTimeout(250)
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('#DndLiveRegion-0')).toContainText('position 2')
    await page.keyboard.press('Space')
    await expect.poll(() => cutIds(page)).toEqual([second, first, third])
  })

  test('the sample is never shown in place of a board that is still loading', async ({ page }) => {
    await openStudio(page)
    await title(page).fill('My real board')
    await expect(saveStatus(page)).toHaveAttribute('data-save-status', 'saved')
    await page.addInitScript(() => {
      const open = IDBFactory.prototype.open
      IDBFactory.prototype.open = function (...args) {
        const request = open.apply(this, args)
        const listen = request.addEventListener.bind(request)
        Object.defineProperty(request, 'onsuccess', {
          set: (handler: (e: Event) => void) =>
            listen('success', (e) => setTimeout(() => handler.call(request, e), 1200)),
        })
        return request
      }
    })
    await page.reload()
    await expect(page.getByTestId('workspace-loading')).toBeVisible()
    await expect(title(page)).toHaveCount(0)
    await expect(title(page)).toHaveValue('My real board')
  })
})

test.describe('unavailable screens', () => {
  // The offline cache would otherwise serve the code whose download this test breaks.
  test.use({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })

  test('a window that cannot be downloaded leaves the board usable', async ({ page }) => {
    await openStudio(page)
    await page.route('**/assets/ExportModal-*.js', (route) => route.abort())
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    const notice = page.getByTestId('screen-load-error')
    await expect(notice).toBeVisible()
    await notice.getByRole('button', { name: 'Cancel' }).click()
    await expect(notice).toHaveCount(0)
    await title(page).fill('Still editable')
    await expect(saveStatus(page)).toHaveAttribute('data-save-status', 'saved')
    await page.getByTestId('topbar-script-btn').click()
    await expect(modal(page).locator('textarea')).toBeVisible()
  })
})

test.describe('phone', () => {
  const { viewport, hasTouch, isMobile, userAgent } = devices['Pixel 7']
  test.use({ viewport, hasTouch, isMobile, userAgent })

  test('undo and the outline actions are reachable by touch', async ({ page }) => {
    await openStudio(page)
    await page.locator('header button').first().tap()
    const remove = page.locator('aside[aria-label="Story Outline"] button:has(svg.lucide-trash-2)')
    await expect(remove.first()).toBeVisible()
    await expect(remove.first().locator('xpath=..')).toHaveCSS('opacity', '1')
    await remove.first().tap()
    await expect(cards(page)).toHaveCount(2)
    await page.getByTestId('toast-undo-btn').tap()
    await expect(cards(page)).toHaveCount(3)
    await expect(page.getByTestId('toolbar-undo-btn')).toBeAttached()
  })

  test('cuts can be dragged by touch', async ({ page, context }) => {
    await openStudio(page)
    const before = await cutIds(page)
    const grip = cards(page).first().locator('button:has(svg.lucide-grip-vertical)')
    const box = (await grip.boundingBox())!
    const touch = await context.newCDPSession(page)
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let step = 1; step <= 25; step++) {
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y + step * 18 }],
      })
      await page.waitForTimeout(20)
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(() => cutIds(page)).not.toEqual(before)
    expect([...(await cutIds(page))].sort()).toEqual([...before].sort())
  })
})
