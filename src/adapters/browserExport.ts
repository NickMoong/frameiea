import JSZip from 'jszip'
import {
  formatTimecode,
  generateSnsCarouselCopy,
  generateSrtFromDoc,
  getFormatMeta,
  inferFormatFromDoc,
  projectStoryForFormat,
  type FrameieaFormatId,
} from '@/core/formats'
import { formatAllCutsForExternalTool, type ExternalHandoffTarget } from '@/core/handoff'
import { getActiveCutVisual, parseStoryboardDocument, serializeStoryboardDocument } from '@/core/schema'
import { parseSketchViewBox, renderSketchStroke } from '@/core/sketchSvg'
import { getActLabel } from '@/core/storyArc'
import { t, type Lang } from '@/i18n'
import type {
  CutOverlay,
  StoryboardAct,
  StoryboardAspectRatio,
  StoryboardCut,
  StoryboardDocument,
} from '@/types/storyboard'

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function safeFilenameBase(title: string | undefined, fallback: string): string {
  const cleaned = (title || fallback).trim().replace(/[^\w가-힣\-]+/g, '_')
  return cleaned || fallback
}

export function exportAufJson(doc: StoryboardDocument): void {
  const json = serializeStoryboardDocument(doc)
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-board')
  triggerDownload(blob, `${safeTitle}.auf.json`)
}

export async function importAufJsonFile(file: File): Promise<StoryboardDocument> {
  const text = await file.text()
  const res = parseStoryboardDocument(text)
  if (!res.ok) {
    throw new Error(res.reason || 'Not a valid .auf.json storyboard file.')
  }
  return res.doc
}

function aspectRatioHeightFactor(ratio?: StoryboardAspectRatio): number {
  switch (ratio) {
    case '16:9':
      return 9 / 16
    case '9:16':
      return 16 / 9
    case '1:1':
      return 1
    case 'webtoon':
      return 4 / 3
    case '4:3':
    default:
      return 3 / 4
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Image load failed'))
    img.src = src
  })
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius)
  } else {
    ctx.moveTo(x + radius, y)
    ctx.arcTo(x + w, y, x + w, y + h, radius)
    ctx.arcTo(x + w, y + h, x, y + h, radius)
    ctx.arcTo(x, y + h, x, y, radius)
    ctx.arcTo(x, y, x + w, y, radius)
    ctx.closePath()
  }
}

function isDarkBackground(bgColor: string): boolean {
  const hex = bgColor.trim().toLowerCase()
  if (hex === '#09090b' || hex === '#18181b' || hex === '#000000' || hex === '#000') {
    return true
  }
  const match = hex.match(/^#([0-9a-f]{6})$/)
  if (!match) return false
  const num = Number.parseInt(match[1], 16)
  const r = (num >> 16) & 255
  const g = (num >> 8) & 255
  const b = num & 255
  const lum = 0.299 * r + 0.587 * g + 0.114 * b
  return lum < 128
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const normalized = text.trim()
  if (!normalized) return []

  const paragraphs = normalized.split(/\r?\n/)
  const lines: string[] = []

  for (const para of paragraphs) {
    const trimmedPara = para.trim()
    if (!trimmedPara) continue

    let current = ''
    // Tokenize keeping spaces so both English words and CJK characters wrap cleanly
    const tokens = trimmedPara.split(/(\s+)/)
    for (const token of tokens) {
      const candidate = current + token
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate
      } else {
        if (current.trim()) {
          lines.push(current.trimEnd())
          current = ''
          if (lines.length >= maxLines) break
        }
        const trimmedToken = token.trimStart()
        if (!trimmedToken) continue
        if (ctx.measureText(trimmedToken).width <= maxWidth) {
          current = trimmedToken
        } else {
          // Long unbroken word / CJK string: break by character
          for (const ch of trimmedToken) {
            if (ctx.measureText(current + ch).width <= maxWidth) {
              current += ch
            } else {
              if (current.trim()) lines.push(current.trimEnd())
              current = ch
              if (lines.length >= maxLines) break
            }
          }
        }
      }
      if (lines.length >= maxLines) break
    }

    if (lines.length < maxLines && current.trim()) {
      lines.push(current.trimEnd())
    }
    if (lines.length >= maxLines) break
  }

  if (lines.length > maxLines) {
    lines.length = maxLines
  }
  return lines
}

const ACT_CANVAS_COLORS: Record<StoryboardAct, { bg: string; fg: string }> = {
  intro: { bg: 'rgba(16, 185, 129, 0.18)', fg: '#059669' },
  event: { bg: 'rgba(14, 165, 233, 0.18)', fg: '#0284c7' },
  tension: { bg: 'rgba(245, 158, 11, 0.2)', fg: '#d97706' },
  climax: { bg: 'rgba(244, 63, 94, 0.2)', fg: '#e11d48' },
}

const ACT_CANVAS_COLORS_DARK: Record<StoryboardAct, { bg: string; fg: string }> = {
  intro: { bg: 'rgba(16, 185, 129, 0.24)', fg: '#6ee7b7' },
  event: { bg: 'rgba(14, 165, 233, 0.24)', fg: '#7dd3fc' },
  tension: { bg: 'rgba(245, 158, 11, 0.24)', fg: '#fcd34d' },
  climax: { bg: 'rgba(244, 63, 94, 0.24)', fg: '#fda4af' },
}

function drawStoryBeatCard(
  ctx: CanvasRenderingContext2D,
  cut: StoryboardCut,
  index: number,
  total: number,
  width: number,
  height: number,
  bgColor: string,
  formatId: FrameieaFormatId | undefined,
  lang: Lang,
): void {
  const dark = isDarkBackground(bgColor)
  const minDim = Math.min(width, height)
  const pad = Math.round(minDim * 0.065)
  const innerW = width - pad * 2

  // Surface gradient & crisp frame
  const grad = ctx.createLinearGradient(0, 0, width, height)
  if (dark) {
    grad.addColorStop(0, '#18181b')
    grad.addColorStop(1, '#09090b')
  } else {
    grad.addColorStop(0, '#ffffff')
    grad.addColorStop(1, '#f4f4f5')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = dark ? '#27272a' : '#e4e4e7'
  ctx.lineWidth = Math.max(2, Math.round(minDim * 0.004))
  ctx.strokeRect(1, 1, width - 2, height - 2)

  // Header bar: Beat #01 + Act pill + Shot/Angle/Duration metadata
  const headerFontPx = Math.max(14, Math.round(minDim * 0.028))
  ctx.font = `700 ${headerFontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'

  const beatLabel = `BEAT #${String(index + 1).padStart(2, '0')}`
  const beatY = pad + headerFontPx * 0.7
  ctx.fillStyle = dark ? '#a1a1aa' : '#52525b'
  ctx.fillText(beatLabel, pad, beatY)
  const beatW = ctx.measureText(beatLabel).width

  const act = cut.narrative.act
  if (act) {
    const actLabel = getActLabel(act, lang)
    const palette = dark ? ACT_CANVAS_COLORS_DARK[act] : ACT_CANVAS_COLORS[act]
    const pillFontPx = Math.max(12, Math.round(minDim * 0.024))
    ctx.font = `700 ${pillFontPx}px sans-serif`
    const actPadX = Math.round(pillFontPx * 0.7)
    const actW = ctx.measureText(actLabel).width + actPadX * 2
    const actH = Math.round(pillFontPx * 1.6)
    const actX = pad + beatW + Math.round(minDim * 0.022)
    drawRoundRect(ctx, actX, beatY - actH / 2, actW, actH, actH / 2)
    ctx.fillStyle = palette.bg
    ctx.fill()
    ctx.fillStyle = palette.fg
    ctx.textAlign = 'center'
    ctx.fillText(actLabel, actX + actW / 2, beatY)
  }

  // Right metadata
  const defaultDur = formatId ? getFormatMeta(formatId).defaultDurationMs : 2500
  const durSec = ((cut.direction.durationMs ?? defaultDur) / 1000).toFixed(1)
  const shot = cut.direction.shotSize || 'MS'
  const angle = cut.direction.cameraAngle ? ` · ${cut.direction.cameraAngle}` : ''
  const slidePart = formatId === 'sns' && total > 0 ? ` · ${index + 1}/${total}` : ''
  const metaText = `${shot}${angle} · ${durSec}s${slidePart}`

  ctx.font = `600 ${Math.max(12, Math.round(minDim * 0.024))}px ui-monospace, SFMono-Regular, Menlo, monospace`
  ctx.fillStyle = dark ? '#71717a' : '#71717a'
  ctx.textAlign = 'right'
  ctx.fillText(metaText, width - pad, beatY)

  // Subtle header divider
  const dividerY = pad + headerFontPx * 1.9
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(24,24,27,0.08)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(pad, dividerY)
  ctx.lineTo(width - pad, dividerY)
  ctx.stroke()

  // Center Beat Narrative Content
  const bodyTop = dividerY + Math.round(minDim * 0.05)
  const bodyBottom = height - pad
  const bodyFontPx = Math.max(16, Math.round(minDim * 0.038))
  const bodyLineH = Math.round(bodyFontPx * 1.45)

  const captionText = cut.narrative.caption.trim()
  const actionText = cut.narrative.action.trim()
  const dialogueText = cut.narrative.dialogue.trim()
  const narrationText = cut.narrative.narration.trim()
  const sfxText = cut.narrative.sfx.trim()

  const hasAnyStory = Boolean(captionText || actionText || dialogueText || narrationText || sfxText)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'

  if (!hasAnyStory) {
    ctx.font = `500 ${Math.max(14, Math.round(minDim * 0.028))}px sans-serif`
    ctx.fillStyle = dark ? '#71717a' : '#a1a1aa'
    const fallbackLines = wrapCanvasText(ctx, t(lang, 'placeholder.tagline'), innerW * 0.86, 3)
    const startY = (bodyTop + bodyBottom - fallbackLines.length * bodyLineH) / 2
    fallbackLines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, startY + idx * bodyLineH)
    })
    return
  }

  interface TextBlock {
    lines: string[]
    font: string
    lineH: number
    color: string
    isSfx?: boolean
  }

  const blocks: TextBlock[] = []

  if (captionText) {
    const capPx = Math.max(17, Math.round(bodyFontPx * 1.05))
    const f = `700 ${capPx}px sans-serif`
    ctx.font = f
    blocks.push({
      lines: wrapCanvasText(ctx, captionText, innerW * 0.9, 3),
      font: f,
      lineH: Math.round(capPx * 1.38),
      color: dark ? '#ffffff' : '#09090b',
    })
  }

  if (actionText) {
    const f = `600 ${bodyFontPx}px sans-serif`
    ctx.font = f
    blocks.push({
      lines: wrapCanvasText(ctx, actionText, innerW * 0.9, 5),
      font: f,
      lineH: bodyLineH,
      color: dark ? '#f4f4f5' : '#18181b',
    })
  }

  if (dialogueText) {
    const subPx = Math.max(14, Math.round(bodyFontPx * 0.88))
    const f = `700 ${subPx}px sans-serif`
    ctx.font = f
    blocks.push({
      lines: wrapCanvasText(ctx, `“${dialogueText}”`, innerW * 0.88, 3),
      font: f,
      lineH: Math.round(subPx * 1.4),
      color: dark ? '#a5b4fc' : '#4338ca',
    })
  }

  if (narrationText) {
    const narPx = Math.max(13, Math.round(bodyFontPx * 0.8))
    const f = `italic 500 ${narPx}px sans-serif`
    ctx.font = f
    blocks.push({
      lines: wrapCanvasText(ctx, narrationText, innerW * 0.88, 3),
      font: f,
      lineH: Math.round(narPx * 1.4),
      color: dark ? '#a1a1aa' : '#52525b',
    })
  }

  if (sfxText) {
    const sfxPx = Math.max(12, Math.round(bodyFontPx * 0.72))
    const f = `700 ${sfxPx}px sans-serif`
    blocks.push({
      lines: [`SFX: ${sfxText}`],
      font: f,
      lineH: Math.round(sfxPx * 1.7),
      color: dark ? '#e4e4e7' : '#3f3f46',
      isSfx: true,
    })
  }

  const blockGap = Math.round(minDim * 0.032)
  const totalContentH =
    blocks.reduce((sum, b) => sum + b.lines.length * b.lineH, 0) +
    Math.max(0, blocks.length - 1) * blockGap

  let cursorY = Math.max(bodyTop, bodyTop + (bodyBottom - bodyTop - totalContentH) / 2)

  for (const block of blocks) {
    ctx.font = block.font
    if (block.isSfx) {
      const label = block.lines[0]
      const textW = Math.min(innerW * 0.8, ctx.measureText(label).width)
      const pillPadX = Math.round(minDim * 0.028)
      const pillW = textW + pillPadX * 2
      const pillH = block.lineH
      const pillX = (width - pillW) / 2
      drawRoundRect(ctx, pillX, cursorY, pillW, pillH, Math.round(pillH * 0.3))
      ctx.fillStyle = dark ? 'rgba(39, 39, 42, 0.85)' : 'rgba(255, 255, 255, 0.9)'
      ctx.fill()
      ctx.strokeStyle = dark ? '#3f3f46' : '#d4d4d8'
      ctx.lineWidth = 1.5
      ctx.stroke()

      ctx.fillStyle = block.color
      ctx.textBaseline = 'middle'
      ctx.fillText(label, width / 2, cursorY + pillH / 2, innerW * 0.78)
      ctx.textBaseline = 'top'
      cursorY += pillH + blockGap
      continue
    }

    ctx.fillStyle = block.color
    for (const line of block.lines) {
      ctx.fillText(line, width / 2, cursorY)
      cursorY += block.lineH
    }
    cursorY += blockGap
  }
}

function drawOverlayToCanvas(
  ctx: CanvasRenderingContext2D,
  ov: CutOverlay,
  width: number,
  height: number,
): void {
  const rawText = ov.text?.trim()
  if (!rawText) return

  const minDim = Math.min(width, height)
  const fontPx = Math.max(13, Math.round(minDim * 0.034))
  const lineH = Math.round(fontPx * 1.35)
  const padX = Math.round(fontPx * 0.85)
  const padY = Math.round(fontPx * 0.55)

  ctx.save()
  ctx.font = `600 ${fontPx}px sans-serif`

  const maxBoxTextW = width * 0.74
  const lines = wrapCanvasText(ctx, rawText, maxBoxTextW, 5)
  if (lines.length === 0) {
    ctx.restore()
    return
  }

  const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width))
  const boxW = Math.min(width * 0.86, maxLineW + padX * 2)
  const boxH = lines.length * lineH + padY * 2

  const margin = Math.round(minDim * 0.03)
  const rawCenterX = (ov.x / 100) * width
  const rawCenterY = (ov.y / 100) * height
  const centerX = Math.max(margin + boxW / 2, Math.min(width - margin - boxW / 2, rawCenterX))
  const centerY = Math.max(margin + boxH / 2, Math.min(height - margin - boxH / 2, rawCenterY))
  const left = centerX - boxW / 2
  const top = centerY - boxH / 2

  let fillStyle = '#ffffff'
  let strokeStyle = '#18181b'
  let textColor = '#18181b'
  let radius = 22
  let lineWidth = Math.max(2, Math.round(minDim * 0.004))

  if (ov.type === 'narration_box') {
    fillStyle = '#18181b'
    strokeStyle = '#52525b'
    textColor = '#ffffff'
    radius = 6
  } else if (ov.type === 'subtitle') {
    fillStyle = 'rgba(9, 9, 11, 0.86)'
    strokeStyle = 'rgba(255, 255, 255, 0.25)'
    textColor = '#fafafa'
    radius = 8
    lineWidth = 1.5
  } else if (ov.type === 'note') {
    fillStyle = '#fef3c7'
    strokeStyle = '#d97706'
    textColor = '#78350f'
    radius = 8
    lineWidth = 2
  } else if (ov.type === 'arrow') {
    fillStyle = '#eef2ff'
    strokeStyle = '#6366f1'
    textColor = '#312e81'
    radius = 12
    lineWidth = 2
  }

  drawRoundRect(ctx, left, top, boxW, boxH, radius)
  ctx.fillStyle = fillStyle
  ctx.fill()
  ctx.strokeStyle = strokeStyle
  ctx.lineWidth = lineWidth
  ctx.stroke()

  ctx.fillStyle = textColor
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  lines.forEach((line, idx) => {
    ctx.fillText(line, centerX, top + padY + lineH * (idx + 0.5), boxW - padX * 1.5)
  })
  ctx.restore()
}

export async function renderCutToCanvas(
  cut: StoryboardCut,
  index: number,
  total: number,
  width: number,
  bgColor: string,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
): Promise<HTMLCanvasElement> {
  const ratio =
    cut.direction.aspectRatio ?? (formatId ? getFormatMeta(formatId).targetAspectRatio : 'webtoon')
  const height = Math.round(width * aspectRatioHeightFactor(ratio))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  ctx.fillStyle = bgColor
  ctx.fillRect(0, 0, width, height)

  let imageDrawn = false
  const visual = getActiveCutVisual(cut)
  if (visual?.url && visual.kind === 'image') {
    try {
      const img = await loadImage(visual.url)
      const scale = Math.max(width / img.width, height / img.height)
      const dw = img.width * scale
      const dh = img.height * scale
      ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh)
      imageDrawn = true
    } catch {
      imageDrawn = false
    }
  }

  if (!imageDrawn) {
    drawStoryBeatCard(ctx, cut, index, total, width, height, bgColor, formatId, lang)
  }

  if (cut.visuals.sketch?.strokes.length) {
    const [, , vbW, vbH] = parseSketchViewBox(cut.visuals.sketch.viewBox)
    const sx = width / vbW
    const sy = height / vbH
    ctx.save()
    ctx.scale(sx, sy)
    for (const s of cut.visuals.sketch.strokes) {
      const rendered = renderSketchStroke(s)
      if (!rendered?.d) continue
      const path = new Path2D(rendered.d)
      if (rendered.isFilledPolygon) {
        ctx.fillStyle = rendered.color || '#18181b'
        ctx.fill(path)
      } else {
        ctx.strokeStyle = rendered.color || '#18181b'
        ctx.lineWidth = rendered.strokeWidth || 3
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.stroke(path)
      }
    }
    ctx.restore()
  }

  for (const ov of cut.visuals.overlays) {
    drawOverlayToCanvas(ctx, ov, width, height)
  }

  return canvas
}

export async function exportWebtoonZip(
  doc: StoryboardDocument,
  sliceWidth: 800 | 1600 = 800,
  lang: Lang = 'en',
): Promise<void> {
  if (doc.cuts.length === 0) return

  const zip = new JSZip()
  const bg = doc.webtoonBackground === 'dark' ? '#09090b' : '#ffffff'
  const sliceMaxHeight = sliceWidth === 800 ? 1280 : 2560
  const projection = projectStoryForFormat(doc, 'webtoon')
  const scaleFactor = sliceWidth / 800

  const cutCanvases: { canvas: HTMLCanvasElement; gutter: number }[] = []
  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const view = projection.cuts[i]
    const cutForRender: StoryboardCut = {
      ...cut,
      direction: {
        ...cut.direction,
        aspectRatio: view?.effectiveAspectRatio ?? 'webtoon',
      },
    }
    const c = await renderCutToCanvas(
      cutForRender,
      i,
      doc.cuts.length,
      sliceWidth,
      bg,
      'webtoon',
      lang,
    )
    const baseGutter = view?.effectiveGutterPx ?? doc.defaultGutterPx ?? 56
    cutCanvases.push({ canvas: c, gutter: Math.round(baseGutter * scaleFactor) })
  }

  const totalH =
    cutCanvases.reduce((acc, item) => acc + item.canvas.height + item.gutter, 0) || sliceMaxHeight
  const master = document.createElement('canvas')
  master.width = sliceWidth
  master.height = totalH
  const mctx = master.getContext('2d')!
  mctx.fillStyle = bg
  mctx.fillRect(0, 0, sliceWidth, totalH)

  let y = 0
  for (const item of cutCanvases) {
    mctx.drawImage(item.canvas, 0, y)
    y += item.canvas.height + item.gutter
  }

  let idx = 1
  for (let sy = 0; sy < totalH; sy += sliceMaxHeight) {
    const sh = Math.min(sliceMaxHeight, totalH - sy)
    const slice = document.createElement('canvas')
    slice.width = sliceWidth
    slice.height = sh
    slice.getContext('2d')!.drawImage(master, 0, sy, sliceWidth, sh, 0, 0, sliceWidth, sh)
    const blob = await new Promise<Blob>((res) => slice.toBlob((b) => res(b!), 'image/png'))
    zip.file(`cut_slice_${String(idx).padStart(3, '0')}.png`, blob)
    idx += 1
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-webtoon')
  triggerDownload(zipBlob, `${safeTitle}_${sliceWidth}px.zip`)
}

export async function exportCutsPngZip(
  doc: StoryboardDocument,
  baseWidth = 1280,
  formatId?: FrameieaFormatId,
  lang: Lang = 'en',
): Promise<void> {
  if (doc.cuts.length === 0) return

  const zip = new JSZip()
  const bg = doc.webtoonBackground === 'dark' ? '#09090b' : '#ffffff'
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, effectiveFormat)

  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const view = projection.cuts[i]
    const cutWithRatio: StoryboardCut = {
      ...cut,
      direction: {
        ...cut.direction,
        aspectRatio: view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio,
        durationMs: view?.effectiveDurationMs ?? projection.meta.defaultDurationMs,
      },
    }
    const canvas = await renderCutToCanvas(
      cutWithRatio,
      i,
      doc.cuts.length,
      baseWidth,
      bg,
      effectiveFormat,
      lang,
    )
    const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/png'))
    zip.file(`CUT_${String(i + 1).padStart(3, '0')}.png`, blob)
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-cuts')
  triggerDownload(zipBlob, `${safeTitle}_cuts.zip`)
}

export function exportSrtSubtitles(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
): void {
  if (doc.cuts.length === 0) return
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const srt = generateSrtFromDoc(doc, effectiveFormat)
  if (!srt.trim()) return

  const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-subtitles')
  triggerDownload(blob, `${safeTitle}.srt`)
}

export function exportSnsPack(doc: StoryboardDocument, lang: Lang = 'en'): void {
  if (doc.cuts.length === 0) return
  const content = generateSnsCarouselCopy(doc, lang)
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-sns')
  triggerDownload(blob, `${safeTitle}_sns_pack.md`)
}

function escapeMdCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br/>')
}

export function exportMarkdownShotlist(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
): void {
  if (doc.cuts.length === 0) return

  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, effectiveFormat)

  const lines: string[] = [
    `# ${doc.title || 'Untitled Storyboard'}`,
    '',
    `- **Format**: \`${effectiveFormat}\` · **Target Ratio**: \`${projection.meta.targetAspectRatio}\` · **FPS**: \`${doc.fps}\` · **Cuts**: ${doc.cuts.length} · **Runtime**: \`${formatTimecode(projection.totalDurationMs)}\``,
  ]

  if (doc.styleBible?.visualStyle || doc.styleBible?.genre) {
    lines.push(
      `- **Style Bible**: ${[doc.styleBible.genre, doc.styleBible.visualStyle].filter(Boolean).join(' · ')}`,
    )
  }

  lines.push(
    '',
    '| Cut | Timecode | Act | Shot | Angle | Move | Ratio | Duration | Action | Dialogue | Narration | SFX |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
  )

  doc.cuts.forEach((cut, idx) => {
    const view = projection.cuts[idx]
    const code = `CUT ${String(idx + 1).padStart(2, '0')}`
    const timecode = view ? formatTimecode(view.timecodeStartMs) : '00:00.0'
    const act = cut.narrative.act || '-'
    const ratio = view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio
    const dur = `${((view?.effectiveDurationMs ?? 2500) / 1000).toFixed(1)}s`
    lines.push(
      `| ${code} | ${timecode} | ${act} | ${cut.direction.shotSize || 'MS'} | ${
        cut.direction.cameraAngle || '-'
      } | ${cut.direction.cameraMove || '-'} | ${ratio} | ${dur} | ${escapeMdCell(
        cut.narrative.action || '-',
      )} | ${escapeMdCell(cut.narrative.dialogue || '-')} | ${escapeMdCell(
        cut.narrative.narration || '-',
      )} | ${escapeMdCell(cut.narrative.sfx || '-')} |`,
    )
  })

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-shotlist')
  triggerDownload(blob, `${safeTitle}_shotlist.md`)
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""')
  return `"${safe}"`
}

export function exportCsvShotlist(
  doc: StoryboardDocument,
  formatId?: FrameieaFormatId,
): void {
  if (doc.cuts.length === 0) return

  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, effectiveFormat)

  const header = [
    'Cut',
    'Timecode',
    'Act',
    'Shot',
    'Angle',
    'Move',
    'Aspect',
    'Duration(s)',
    'Action',
    'Dialogue',
    'Narration',
    'SFX',
    'ExternalBrief',
  ]
  const rows = doc.cuts.map((cut, idx) => {
    const view = projection.cuts[idx]
    return [
      `CUT_${String(idx + 1).padStart(3, '0')}`,
      view ? formatTimecode(view.timecodeStartMs) : '00:00.0',
      cut.narrative.act || '',
      cut.direction.shotSize || 'MS',
      cut.direction.cameraAngle || '',
      cut.direction.cameraMove || '',
      view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio,
      ((view?.effectiveDurationMs ?? 2500) / 1000).toFixed(1),
      cut.narrative.action || '',
      cut.narrative.dialogue || '',
      cut.narrative.narration || '',
      cut.narrative.sfx || '',
      cut.externalBrief || '',
    ]
      .map(escapeCsvCell)
      .join(',')
  })

  const csv = `\uFEFF${[header.join(','), ...rows].join('\r\n')}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-shotlist')
  triggerDownload(blob, `${safeTitle}_shotlist.csv`)
}

export function exportBatchPrompts(
  doc: StoryboardDocument,
  target: ExternalHandoffTarget,
  formatId?: FrameieaFormatId,
): void {
  if (doc.cuts.length === 0) return
  const effectiveFormat = formatId ?? inferFormatFromDoc(doc)
  const content = formatAllCutsForExternalTool(doc, target, { formatId: effectiveFormat })
  const isJson = target === 'comfy_external'
  const ext = isJson ? 'json' : 'txt'
  const mime = isJson ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8'
  const blob = new Blob([content], { type: mime })
  const safeTitle = safeFilenameBase(doc.title, 'frameiea-prompts')
  triggerDownload(blob, `${safeTitle}_${target}.${ext}`)
}
