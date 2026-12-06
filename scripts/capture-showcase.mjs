/**
 * Captures 100% real, live-rendered Frameiea studio screenshots, genuine exported Remixable PNGs,
 * .auf.json demo files, and real workflow GIFs using Playwright + ffmpeg against `vite preview`.
 */
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PORT = 4179
const BASE_URL = `http://127.0.0.1:${PORT}`

const PREVIEW_LANGS = ['en', 'ko', 'ja', 'zh', 'es']
const SOCIAL_SHOWCASE_DIR = path.join(ROOT, 'social', 'showcase')
const PUBLIC_SHOWCASE_DIR = path.join(ROOT, 'public', 'showcase')
const PUBLIC_DEMOS_DIR = path.join(ROOT, 'public', 'samples', 'demos')
const DOCS_SCREENSHOTS_DIR = path.join(ROOT, 'docs', 'screenshots')

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true })
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`Preview server did not respond at ${url} within ${timeoutMs}ms`)
}

function startPreviewServer() {
  const isWin = process.platform === 'win32'
  const cmd = isWin ? 'npx.cmd' : 'npx'
  const child = spawn(cmd, ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    cwd: ROOT,
    stdio: 'ignore',
    shell: isWin,
  })
  return child
}

async function waitForStudioReady(page) {
  await page.waitForSelector('[data-save-status="saved"]', { timeout: 15000 })
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll('img'))
    await Promise.all(
      imgs.map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve()
        return new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true })
          img.addEventListener('error', resolve, { once: true })
          setTimeout(resolve, 4000)
        })
      }),
    )
    if (document.fonts?.ready) await document.fonts.ready
  })
  // Dismiss transient toast notifications cleanly before taking screenshots
  await page.evaluate(() => {
    document.querySelectorAll('.fixed.bottom-20, .fixed.bottom-16, [role="status"]').forEach((el) => {
      if (el instanceof HTMLElement && el.textContent && el.className.includes('fixed')) {
        el.style.display = 'none'
      }
    })
  })
  await page.waitForTimeout(250)
}

async function openTemplate(context, { lang = 'en', template = 'webtoon-ep1', dark = true } = {}) {
  const page = await context.newPage()
  await page.addInitScript(
    ({ theme, language }) => {
      localStorage.setItem('frameiea_theme', theme)
      localStorage.setItem('frameiea_lang', language)
    },
    { theme: dark ? 'dark' : 'light', language: lang },
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`${BASE_URL}/app?lang=${lang}&template=${template}`, { waitUntil: 'networkidle' })
  await waitForStudioReady(page)
  return page
}

function encodeGifFromFrames(frameSpecs, outputPath, width = 1280) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'frameiea-gif-'))
  try {
    const concatLines = []
    for (let i = 0; i < frameSpecs.length; i += 1) {
      const spec = frameSpecs[i]
      const dst = path.join(tmpDir, `frame_${String(i).padStart(3, '0')}.png`)
      fs.copyFileSync(spec.file, dst)
      concatLines.push(`file '${dst.replace(/\\/g, '/')}'`)
      concatLines.push(`duration ${spec.durationSec.toFixed(2)}`)
    }
    // Repeat last frame per ffmpeg concat demuxer spec
    const lastIdx = frameSpecs.length - 1
    const lastPath = path.join(tmpDir, `frame_${String(lastIdx).padStart(3, '0')}.png`)
    concatLines.push(`file '${lastPath.replace(/\\/g, '/')}'`)

    const listPath = path.join(tmpDir, 'frames.txt')
    fs.writeFileSync(listPath, concatLines.join('\n') + '\n', 'utf8')

    const filter = `fps=10,scale=${width}:-2:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=192:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3`
    const res = spawnSync(
      'ffmpeg',
      ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listPath, '-vf', filter, '-loop', '0', outputPath],
      { stdio: 'inherit' },
    )
    if (res.status !== 0) {
      throw new Error(`ffmpeg failed generating ${outputPath} with status ${res.status}`)
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

async function triggerExportDownload(page, buttonMatcher, outPath) {
  const downloadPromise = page.waitForEvent('download', { timeout: 30000 })
  await page.locator('.fixed.inset-0.z-50').getByRole('button', { name: buttonMatcher }).first().click()
  const download = await downloadPromise
  await download.saveAs(outPath)
  return outPath
}

async function main() {
  ensureDir(SOCIAL_SHOWCASE_DIR)
  ensureDir(PUBLIC_SHOWCASE_DIR)
  ensureDir(PUBLIC_DEMOS_DIR)
  ensureDir(DOCS_SCREENSHOTS_DIR)

  const server = startPreviewServer()
  let browser

  try {
    await waitForServer(BASE_URL)
    console.log(`Preview server live at ${BASE_URL}`)

    browser = await chromium.launch()

    // ------------------------------------------------------------------
    // 1. All 5 Localized Landing Page Previews (Board / Canvas / Scroll)
    // ------------------------------------------------------------------
    for (const lang of PREVIEW_LANGS) {
      const outDir = path.join(ROOT, 'public', 'previews', lang)
      ensureDir(outDir)

      const context = await browser.newContext({ acceptDownloads: true })
      const page = await openTemplate(context, { lang, template: 'webtoon-ep1', dark: true })

      // Board view (default)
      await page.screenshot({ path: path.join(outDir, 'board.png') })

      // Canvas view (shortcut '1')
      await page.keyboard.press('1')
      await page.waitForTimeout(700)
      await waitForStudioReady(page)
      await page.screenshot({ path: path.join(outDir, 'canvas.png') })

      // Scroll view (shortcut '3') — scroll gently so Cut 01 + speech bubble + 1280px Slice Seam + Cut 02 top all show cleanly
      await page.keyboard.press('3')
      await page.waitForTimeout(500)
      await waitForStudioReady(page)
      await page.evaluate(() => {
        const main = document.querySelector('main')
        if (main) main.scrollTop = 95
      })
      await page.waitForTimeout(250)
      await page.screenshot({ path: path.join(outDir, 'scroll.png') })

      // Export genuine Remixable PNG + .auf.json for EN and KO
      if (lang === 'en' || lang === 'ko') {
        await page.keyboard.press('2')
        await page.waitForTimeout(300)
        // Open Export modal via top bar Export button
        const exportBtnLabel = lang === 'ko' ? '내보내기' : 'Export'
        await page.getByRole('button', { name: exportBtnLabel, exact: true }).click()
        await page.waitForSelector('.fixed.inset-0.z-50', { timeout: 10000 })
        await page.waitForTimeout(300)

        const sheetMatcher =
          lang === 'ko' ? /리믹스 가능 스토리보드 시트 \(PNG\)/ : /Remixable Storyboard Sheet \(PNG\)/
        const sheetName = lang === 'ko' ? 'webtoon-remixable-sheet-ko.png' : 'webtoon-remixable-sheet.png'
        await triggerExportDownload(page, sheetMatcher, path.join(SOCIAL_SHOWCASE_DIR, sheetName))
        fs.copyFileSync(path.join(SOCIAL_SHOWCASE_DIR, sheetName), path.join(PUBLIC_SHOWCASE_DIR, sheetName))

        if (lang === 'en') {
          await triggerExportDownload(page, /\.auf\.json/, path.join(PUBLIC_DEMOS_DIR, 'webtoon-neon-alley.auf.json'))
        }
        await page.keyboard.press('Escape')
      }

      await context.close()
      console.log(`Captured localized previews for [${lang}]`)
    }

    // Mirror EN previews to docs/screenshots/ for README & Product Hunt
    for (const file of ['board.png', 'canvas.png', 'scroll.png']) {
      fs.copyFileSync(
        path.join(ROOT, 'public', 'previews', 'en', file),
        path.join(DOCS_SCREENSHOTS_DIR, file),
      )
    }
    fs.copyFileSync(
      path.join(ROOT, 'public', 'previews', 'ko', 'scroll.png'),
      path.join(SOCIAL_SHOWCASE_DIR, 'webtoon-scroll-ko.png'),
    )
    fs.copyFileSync(
      path.join(ROOT, 'public', 'previews', 'ko', 'scroll.png'),
      path.join(PUBLIC_SHOWCASE_DIR, 'webtoon-scroll-ko.png'),
    )

    // ------------------------------------------------------------------
    // 2. Showcase B: 16:9 Sci-Fi AI Film ("Dawn Signal" — Kling/Veo/Runway)
    // ------------------------------------------------------------------
    {
      const context = await browser.newContext({ acceptDownloads: true })
      const page = await openTemplate(context, { lang: 'en', template: 'youtube-ad', dark: true })

      // Board view (4 cinematic 16:9 keyframes)
      await page.screenshot({ path: path.join(SOCIAL_SHOWCASE_DIR, 'aivideo-film-board.png') })
      fs.copyFileSync(
        path.join(SOCIAL_SHOWCASE_DIR, 'aivideo-film-board.png'),
        path.join(PUBLIC_SHOWCASE_DIR, 'aivideo-film-board.png'),
      )

      // Open Export modal -> select Kling AI Video -> scroll to Style Bible + AI Handoff
      await page.getByRole('button', { name: 'Export', exact: true }).click()
      const dialog = page.locator('.fixed.inset-0.z-50')
      await dialog.waitFor({ state: 'visible', timeout: 10000 })
      await page.waitForTimeout(250)

      // Export genuine 16:9 Remixable Sheet PNG + .auf.json
      await triggerExportDownload(
        page,
        /Remixable Storyboard Sheet \(PNG\)/,
        path.join(SOCIAL_SHOWCASE_DIR, 'aivideo-remixable-sheet.png'),
      )
      fs.copyFileSync(
        path.join(SOCIAL_SHOWCASE_DIR, 'aivideo-remixable-sheet.png'),
        path.join(PUBLIC_SHOWCASE_DIR, 'aivideo-remixable-sheet.png'),
      )
      await triggerExportDownload(page, /\.auf\.json/, path.join(PUBLIC_DEMOS_DIR, 'aivideo-dawn-signal.auf.json'))

      // Select Kling AI Video target and scroll modal down to show Style Bible + Kling prompts
      const aiSelect = dialog.locator('select').first()
      await aiSelect.selectOption('kling_video')
      await page.evaluate(() => {
        const scroller = document.querySelector('.fixed.inset-0.z-50 .overflow-y-auto')
        if (scroller) scroller.scrollTop = scroller.scrollHeight
      })
      await page.waitForTimeout(300)
      // Hide download toast so modal is spotless
      await page.evaluate(() => {
        document.querySelectorAll('.fixed.bottom-20, .fixed.bottom-16, [role="status"]').forEach((el) => {
          if (el instanceof HTMLElement && el.className.includes('fixed')) el.style.display = 'none'
        })
      })
      await page.screenshot({ path: path.join(SOCIAL_SHOWCASE_DIR, 'aivideo-kling-export.png') })
      fs.copyFileSync(
        path.join(SOCIAL_SHOWCASE_DIR, 'aivideo-kling-export.png'),
        path.join(PUBLIC_SHOWCASE_DIR, 'aivideo-kling-export.png'),
      )

      // Capture Share Link (#share=v1...) directly from Frameiea and open Zero-Backend Shared Viewer!
      await page.keyboard.press('Escape')
      await page.waitForTimeout(200)
      await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE_URL })
      await page.getByRole('button', { name: 'More options' }).click()
      await page.getByTestId('share-link-button').click()
      await page.waitForTimeout(500)
      const shareUrl = await page.evaluate(() => navigator.clipboard.readText())
      if (shareUrl && shareUrl.includes('#share=')) {
        const viewerPage = await context.newPage()
        await viewerPage.addInitScript(() => {
          localStorage.setItem('frameiea_theme', 'dark')
          localStorage.setItem('frameiea_lang', 'en')
        })
        await viewerPage.setViewportSize({ width: 1440, height: 900 })
        const hashPart = shareUrl.slice(shareUrl.indexOf('#share='))
        await viewerPage.goto(`${BASE_URL}/${hashPart}`, { waitUntil: 'networkidle' })
        await viewerPage.waitForTimeout(700)
        await viewerPage.evaluate(async () => {
          const imgs = Array.from(document.querySelectorAll('img'))
          await Promise.all(
            imgs.map((img) =>
              img.complete && img.naturalWidth > 0
                ? Promise.resolve()
                : new Promise((r) => {
                    img.addEventListener('load', r, { once: true })
                    img.addEventListener('error', r, { once: true })
                    setTimeout(r, 3000)
                  }),
            ),
          )
        })
        await viewerPage.screenshot({ path: path.join(SOCIAL_SHOWCASE_DIR, 'mcp-shared-viewer.png') })
        fs.copyFileSync(
          path.join(SOCIAL_SHOWCASE_DIR, 'mcp-shared-viewer.png'),
          path.join(PUBLIC_SHOWCASE_DIR, 'mcp-shared-viewer.png'),
        )
        await viewerPage.close()
        console.log('Captured live #share= Zero-Backend Animatic Viewer screenshot')
      }

      await context.close()
      console.log('Captured 16:9 AI Film showcase assets')
    }

    // ------------------------------------------------------------------
    // 3. Showcase C: 9:16 Shorts 3s Hook ("Morning Iced Latte" + HUD Safe Zone)
    // ------------------------------------------------------------------
    for (const lang of ['en', 'ko']) {
      const context = await browser.newContext({ acceptDownloads: true })
      const page = await openTemplate(context, { lang, template: 'ai-shorts', dark: true })

      if (lang === 'en') {
        await page.screenshot({ path: path.join(SOCIAL_SHOWCASE_DIR, 'shorts-board-9x16.png') })
        fs.copyFileSync(
          path.join(SOCIAL_SHOWCASE_DIR, 'shorts-board-9x16.png'),
          path.join(PUBLIC_SHOWCASE_DIR, 'shorts-board-9x16.png'),
        )

        // Export .auf.json demo
        await page.getByRole('button', { name: 'Export', exact: true }).click()
        await page.waitForSelector('.fixed.inset-0.z-50', { timeout: 10000 })
        await triggerExportDownload(page, /\.auf\.json/, path.join(PUBLIC_DEMOS_DIR, 'shorts-iced-latte.auf.json'))
        await page.keyboard.press('Escape')
        await page.waitForTimeout(250)
      }

      // Switch to Scroll view -> HUD Safe-Zone overlay is ON by default in Shorts format!
      await page.keyboard.press('3')
      await page.waitForTimeout(450)
      await waitForStudioReady(page)
      const hudName = lang === 'ko' ? 'shorts-hud-safezone-ko.png' : 'shorts-hud-safezone.png'
      await page.screenshot({ path: path.join(SOCIAL_SHOWCASE_DIR, hudName) })
      fs.copyFileSync(path.join(SOCIAL_SHOWCASE_DIR, hudName), path.join(PUBLIC_SHOWCASE_DIR, hudName))

      await context.close()
      console.log(`Captured 9:16 Shorts HUD showcase [${lang}]`)
    }

    // ------------------------------------------------------------------
    // 4. Real Live-Studio Animated Workflow GIFs (demo.gif + remix-png-drop.gif)
    // ------------------------------------------------------------------
    {
      const gifTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'frameiea-demo-frames-'))
      try {
        const context = await browser.newContext()
        const page = await openTemplate(context, { lang: 'en', template: 'webtoon-ep1', dark: true })
        await page.setViewportSize({ width: 1280, height: 720 })
        await page.waitForTimeout(300)

        const f = (name) => path.join(gifTmp, `${name}.png`)
        const demoFrames = []

        // Scene 1: Webtoon 6-Cut Board
        await page.screenshot({ path: f('01_board') })
        demoFrames.push({ file: f('01_board'), durationSec: 2.0 })

        // Scene 2: Cut Focus Stage on Cut 01
        await page.keyboard.press('e')
        await page.waitForTimeout(450)
        await page.screenshot({ path: f('02_stage') })
        demoFrames.push({ file: f('02_stage'), durationSec: 1.5 })
        await page.keyboard.press('Escape')
        await page.waitForTimeout(300)

        // Scene 3: Canvas Mode (6 visual thumbnail nodes)
        await page.keyboard.press('1')
        await page.waitForTimeout(700)
        await page.screenshot({ path: f('03_canvas') })
        demoFrames.push({ file: f('03_canvas'), durationSec: 1.8 })

        // Scene 4: Webtoon Vertical Scroll (smooth scroll across cuts 1 -> 2 -> 3)
        await page.keyboard.press('3')
        await page.waitForTimeout(450)
        await page.screenshot({ path: f('04_scroll_a') })
        demoFrames.push({ file: f('04_scroll_a'), durationSec: 1.0 })

        for (const [idx, y] of [180, 380, 620].entries()) {
          await page.evaluate((top) => {
            const main = document.querySelector('main')
            if (main) main.scrollTop = top
          }, y)
          await page.waitForTimeout(220)
          const p = f(`04_scroll_${idx}`)
          await page.screenshot({ path: p })
          demoFrames.push({ file: p, durationSec: 0.55 })
        }

        // Scene 5: Switch to 16:9 Sci-Fi AI Film ("Dawn Signal")
        await page.goto(`${BASE_URL}/app?lang=en&template=youtube-ad`, { waitUntil: 'networkidle' })
        await waitForStudioReady(page)
        await page.screenshot({ path: f('05_aifilm_board') })
        demoFrames.push({ file: f('05_aifilm_board'), durationSec: 1.8 })

        // Scene 6: Open Export Modal -> Kling AI Video prompts
        await page.getByRole('button', { name: 'Export', exact: true }).click()
        const dialog = page.locator('.fixed.inset-0.z-50')
        await dialog.waitFor({ state: 'visible', timeout: 10000 })
        await dialog.locator('select').first().selectOption('kling_video')
        await page.evaluate(() => {
          const scroller = document.querySelector('.fixed.inset-0.z-50 .overflow-y-auto')
          if (scroller) scroller.scrollTop = scroller.scrollHeight
        })
        await page.waitForTimeout(300)
        await page.screenshot({ path: f('06_export_kling') })
        demoFrames.push({ file: f('06_export_kling'), durationSec: 1.8 })

        // Scene 7: 9:16 Shorts HUD Safe-Zone Scroll
        await page.goto(`${BASE_URL}/app?lang=en&template=ai-shorts`, { waitUntil: 'networkidle' })
        await waitForStudioReady(page)
        await page.keyboard.press('3')
        await page.waitForTimeout(450)
        await page.screenshot({ path: f('07_shorts_hud') })
        demoFrames.push({ file: f('07_shorts_hud'), durationSec: 1.8 })

        encodeGifFromFrames(demoFrames, path.join(DOCS_SCREENSHOTS_DIR, 'demo.gif'), 1120)
        console.log('Generated real live-studio docs/screenshots/demo.gif')

        // ------------------------------------------------------------------
        // 5. Real Remixable PNG Import Proof GIF (social/showcase/remix-png-drop.gif)
        // ------------------------------------------------------------------
        // Frame A: Show the real exported Remixable Storyboard Sheet PNG in a clean viewer frame
        const sheetDataUri = `data:image/png;base64,${fs
          .readFileSync(path.join(SOCIAL_SHOWCASE_DIR, 'webtoon-remixable-sheet.png'))
          .toString('base64')}`
        const remixPage = await context.newPage()
        await remixPage.setViewportSize({ width: 1080, height: 675 })
        await remixPage.setContent(`<!doctype html><html><body style="margin:0;width:1080px;height:675px;background:#09090b;display:flex;align-items:center;justify-content:center;gap:28px;font-family:-apple-system,Inter,sans-serif;color:#f4f4f5;padding:32px;box-sizing:border-box;">
          <div style="max-width:360px;">
            <div style="display:inline-block;padding:6px 12px;border-radius:999px;background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.4);color:#7dd3fc;font-size:13px;font-weight:700;margin-bottom:14px;">1. Exported Remixable PNG</div>
            <h1 style="margin:0 0 12px;font-size:34px;line-height:1.12;letter-spacing:-0.02em;">Full .auf.json lives inside the PNG.</h1>
            <p style="margin:0;font-size:16px;line-height:1.5;color:#a1a1aa;">Drop this exact image back into Frameiea to restore every cut, speech bubble &amp; Style Bible — zero server.</p>
          </div>
          <div style="height:590px;border-radius:16px;overflow:hidden;border:1px solid rgba(56,189,248,0.35);box-shadow:0 24px 64px rgba(0,0,0,0.8);background:#fff;">
            <img src="${sheetDataUri}" style="height:100%;width:auto;display:block;" />
          </div>
        </body></html>`)
        await remixPage.waitForTimeout(300)
        await remixPage.screenshot({ path: f('remix_01_sheet') })
        await remixPage.close()

        // Frame B: Actually import that exact Remixable PNG into a fresh Frameiea studio via Project Switcher!
        const importPage = await context.newPage()
        await importPage.addInitScript(() => {
          localStorage.setItem('frameiea_theme', 'dark')
          localStorage.setItem('frameiea_lang', 'en')
        })
        await importPage.setViewportSize({ width: 1080, height: 675 })
        await importPage.goto(`${BASE_URL}/app`, { waitUntil: 'networkidle' })
        await waitForStudioReady(importPage)

        // Open Project Switcher & upload our real webtoon-remixable-sheet.png!
        await importPage.locator('aside button').first().click()
        await importPage.waitForTimeout(300)
        const fileInput = importPage.locator('input[type="file"]').first()
        await fileInput.setInputFiles(path.join(SOCIAL_SHOWCASE_DIR, 'webtoon-remixable-sheet.png'))
        await importPage.waitForTimeout(900)
        // Close Project Switcher modal if still visible
        if (await importPage.locator('.fixed.inset-0.z-50').isVisible()) {
          await importPage.keyboard.press('Escape')
          await importPage.waitForTimeout(300)
        }
        await waitForStudioReady(importPage)
        // Verify 6 cuts restored from the PNG!
        const restoredCount = await importPage.locator('main [data-cut-id]').count()
        console.log(`Remixable PNG round-trip restored ${restoredCount} cuts live in Studio!`)
        if (restoredCount !== 6) {
          throw new Error(`Expected Remixable PNG import to restore 6 cuts, got ${restoredCount}`)
        }
        await importPage.screenshot({ path: f('remix_02_restored') })

        // Frame C: Open Animatic playback on the restored storyboard!
        await importPage.getByRole('button', { name: 'Play Animatic', exact: true }).click()
        await importPage.waitForTimeout(600)
        await importPage.screenshot({ path: f('remix_03_animatic') })

        encodeGifFromFrames(
          [
            { file: f('remix_01_sheet'), durationSec: 2.2 },
            { file: f('remix_02_restored'), durationSec: 2.2 },
            { file: f('remix_03_animatic'), durationSec: 2.0 },
          ],
          path.join(SOCIAL_SHOWCASE_DIR, 'remix-png-drop.gif'),
          960,
        )
        fs.copyFileSync(
          path.join(SOCIAL_SHOWCASE_DIR, 'remix-png-drop.gif'),
          path.join(PUBLIC_SHOWCASE_DIR, 'remix-png-drop.gif'),
        )
        console.log('Generated real Remixable PNG round-trip GIF')

        await context.close()
      } finally {
        fs.rmSync(gifTmp, { recursive: true, force: true })
      }
    }
  } finally {
    if (browser) await browser.close()
    if (server && !server.killed) {
      server.kill()
      if (process.platform === 'win32' && server.pid) {
        spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
      }
    }
  }
}

main().catch((err) => {
  console.error('Capture showcase failed:', err)
  process.exit(1)
})
