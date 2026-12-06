import JSZip from 'jszip'
import { formatAllCutsForExternalTool, type ExternalHandoffTarget } from '@/core/handoff'
import { parseSketchViewBox, renderSketchStroke } from '@/core/sketchSvg'
import { getActiveCutVisual, parseStoryboardDocument, serializeStoryboardDocument } from '@/core/schema'
import type { StoryboardAspectRatio, StoryboardCut, StoryboardDocument } from '@/types/storyboard'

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

export function exportAufJson(doc: StoryboardDocument): void {
  const json = serializeStoryboardDocument(doc)
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
  const safeTitle = (doc.title || 'frameiea-board').replace(/[^\w가-힣\-]+/g, '_')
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
    case '16:9': return 9 / 16
    case '9:16': return 16 / 9
    case '1:1': return 1
    case 'webtoon': return 4 / 3
    case '4:3':
    default: return 3 / 4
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

async function renderCutToCanvas(cut: StoryboardCut, width: number, bgColor: string): Promise<HTMLCanvasElement> {
  const height = Math.round(width * aspectRatioHeightFactor(cut.direction.aspectRatio ?? 'webtoon'))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = bgColor
  ctx.fillRect(0, 0, width, height)

  const visual = getActiveCutVisual(cut)
  if (visual?.url && visual.kind === 'image') {
    try {
      const img = await loadImage(visual.url)
      const scale = Math.max(width / img.width, height / img.height)
      const dw = img.width * scale
      const dh = img.height * scale
      ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh)
    } catch {
      // keep background if image cannot be decoded
    }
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
      ctx.fillStyle = rendered.color || '#18181b'
      ctx.fill(new Path2D(rendered.d))
    }
    ctx.restore()
  }

  for (const ov of cut.visuals.overlays) {
    if (!ov.text?.trim()) continue
    const ox = (ov.x / 100) * width
    const oy = (ov.y / 100) * height
    ctx.save()
    ctx.font = `600 ${Math.round(width * 0.032)}px sans-serif`
    const lines = ov.text.split('\n')
    const lineH = Math.round(width * 0.044)
    const padX = Math.round(width * 0.024)
    const padY = Math.round(width * 0.016)
    const boxW = Math.max(...lines.map((l) => ctx.measureText(l).width)) + padX * 2
    const boxH = lines.length * lineH + padY * 2

    ctx.fillStyle = ov.type === 'narration_box' ? '#18181b' : '#ffffff'
    ctx.strokeStyle = '#18181b'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.roundRect(ox - boxW / 2, oy - boxH / 2, boxW, boxH, ov.type === 'narration_box' ? 6 : 24)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = ov.type === 'narration_box' ? '#ffffff' : '#18181b'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    lines.forEach((line, idx) => {
      ctx.fillText(line, ox, oy - boxH / 2 + padY + lineH * (idx + 0.5))
    })
    ctx.restore()
  }

  return canvas
}

export async function exportWebtoonZip(doc: StoryboardDocument, sliceWidth: 800 | 1600 = 800): Promise<void> {
  const zip = new JSZip()
  const bg = doc.webtoonBackground === 'dark' ? '#09090b' : '#ffffff'
  const sliceMaxHeight = sliceWidth === 800 ? 1280 : 2560

  const cutCanvases: { canvas: HTMLCanvasElement; gutter: number }[] = []
  for (const cut of doc.cuts) {
    const c = await renderCutToCanvas(cut, sliceWidth, bg)
    cutCanvases.push({ canvas: c, gutter: cut.direction.gutterAfterPx ?? doc.defaultGutterPx ?? 64 })
  }

  const totalH = cutCanvases.reduce((acc, item) => acc + item.canvas.height + item.gutter, 0) || sliceMaxHeight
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
  const safeTitle = (doc.title || 'frameiea-webtoon').replace(/[^\w가-힣\-]+/g, '_')
  triggerDownload(zipBlob, `${safeTitle}_${sliceWidth}px.zip`)
}

export async function exportCutsPngZip(doc: StoryboardDocument, baseWidth = 1280): Promise<void> {
  const zip = new JSZip()
  const bg = doc.webtoonBackground === 'dark' ? '#09090b' : '#ffffff'

  for (let i = 0; i < doc.cuts.length; i += 1) {
    const cut = doc.cuts[i]
    const cutWithRatio: StoryboardCut = {
      ...cut,
      direction: {
        ...cut.direction,
        aspectRatio: cut.direction.aspectRatio ?? doc.defaultAspectRatio,
      },
    }
    const canvas = await renderCutToCanvas(cutWithRatio, baseWidth, bg)
    const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/png'))
    zip.file(`CUT_${String(i + 1).padStart(3, '0')}.png`, blob)
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  const safeTitle = (doc.title || 'frameiea-cuts').replace(/[^\w가-힣\-]+/g, '_')
  triggerDownload(zipBlob, `${safeTitle}_cuts.zip`)
}

function escapeMdCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br/>')
}

export function exportMarkdownShotlist(doc: StoryboardDocument): void {
  const lines: string[] = [
    `# ${doc.title || 'Untitled Storyboard'}`,
    '',
    `- **Preset**: \`${doc.preset}\` · **Aspect**: \`${doc.defaultAspectRatio}\` · **FPS**: \`${doc.fps}\` · **Cuts**: ${doc.cuts.length}`,
    '',
    '| Cut | Shot | Angle | Move | Ratio | Duration | Action | Dialogue | Narration | SFX |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
  ]

  doc.cuts.forEach((cut, idx) => {
    const code = `CUT ${String(idx + 1).padStart(2, '0')}`
    const dur = `${((cut.direction.durationMs ?? 2500) / 1000).toFixed(1)}s`
    lines.push(
      `| ${code} | ${cut.direction.shotSize || 'MS'} | ${cut.direction.cameraAngle || '-'} | ${
        cut.direction.cameraMove || '-'
      } | ${cut.direction.aspectRatio ?? doc.defaultAspectRatio} | ${dur} | ${escapeMdCell(
        cut.narrative.action || '-',
      )} | ${escapeMdCell(cut.narrative.dialogue || '-')} | ${escapeMdCell(
        cut.narrative.narration || '-',
      )} | ${escapeMdCell(cut.narrative.sfx || '-')} |`,
    )
  })

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' })
  const safeTitle = (doc.title || 'frameiea-shotlist').replace(/[^\w가-힣\-]+/g, '_')
  triggerDownload(blob, `${safeTitle}_shotlist.md`)
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""')
  return `"${safe}"`
}

export function exportCsvShotlist(doc: StoryboardDocument): void {
  const header = [
    'Cut',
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
  const rows = doc.cuts.map((cut, idx) =>
    [
      `CUT_${String(idx + 1).padStart(3, '0')}`,
      cut.direction.shotSize || 'MS',
      cut.direction.cameraAngle || '',
      cut.direction.cameraMove || '',
      cut.direction.aspectRatio ?? doc.defaultAspectRatio,
      ((cut.direction.durationMs ?? 2500) / 1000).toFixed(1),
      cut.narrative.action || '',
      cut.narrative.dialogue || '',
      cut.narrative.narration || '',
      cut.narrative.sfx || '',
      cut.externalBrief || '',
    ]
      .map(escapeCsvCell)
      .join(','),
  )

  const csv = `\uFEFF${[header.join(','), ...rows].join('\r\n')}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const safeTitle = (doc.title || 'frameiea-shotlist').replace(/[^\w가-힣\-]+/g, '_')
  triggerDownload(blob, `${safeTitle}_shotlist.csv`)
}

export function exportBatchPrompts(doc: StoryboardDocument, target: ExternalHandoffTarget): void {
  const content = formatAllCutsForExternalTool(doc, target)
  const isJson = target === 'comfy_external'
  const ext = isJson ? 'json' : 'txt'
  const mime = isJson ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8'
  const blob = new Blob([content], { type: mime })
  const safeTitle = (doc.title || 'frameiea-prompts').replace(/[^\w가-힣\-]+/g, '_')
  triggerDownload(blob, `${safeTitle}_${target}.${ext}`)
}
