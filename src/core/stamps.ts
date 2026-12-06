import { t, type Lang, type MessageKey } from '@/i18n'
import { makeStoryboardId } from '@/core/schema'
import { parseSketchViewBox } from '@/core/sketchSvg'
import type { SketchPoint, SketchStroke } from '@/types/storyboard'

export type StoryStampId = 'bust' | 'two_shot' | 'full_body' | 'focus_lines'

export const STORY_STAMPS: {
  id: StoryStampId
  label: string
  labelKo: string
  description: string
  descriptionKo: string
}[] = [
  { id: 'bust', label: 'Bust Shot', labelKo: '상반신', description: 'Close-up / medium character framing', descriptionKo: '인물 클로즈업/미디엄 샷 구도' },
  { id: 'two_shot', label: 'Two-Shot', labelKo: '2인 대치', description: 'Dialogue / confrontation two-shot', descriptionKo: '대화·대립 2인 투샷 구도' },
  { id: 'full_body', label: 'Full Body · Horizon', labelKo: '전신 · 지평선', description: 'Full figure with horizon line', descriptionKo: '배경과 전신 풀샷 구도' },
  { id: 'focus_lines', label: 'Focus Lines', labelKo: '집중선', description: 'Action & tension speed lines', descriptionKo: '시선 집중 · 긴장감 강조' },
]

export function getStampLabel(stamp: (typeof STORY_STAMPS)[number], lang: Lang): string {
  return t(lang, `stamp.${stamp.id}` as MessageKey)
}

function r1(n: number): number {
  return Math.round(n * 10) / 10
}

function linePoints(x1: number, y1: number, x2: number, y2: number, steps = 8): SketchPoint[] {
  const pts: SketchPoint[] = []
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    pts.push([r1(x1 + (x2 - x1) * t), r1(y1 + (y2 - y1) * t), 0.5])
  }
  return pts
}

function circlePoints(cx: number, cy: number, rx: number, ry: number, steps = 18): SketchPoint[] {
  const pts: SketchPoint[] = []
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI * 2
    pts.push([r1(cx + Math.cos(a) * rx), r1(cy + Math.sin(a) * ry), 0.5])
  }
  return pts
}

function arcPoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startRad: number,
  endRad: number,
  steps = 12,
): SketchPoint[] {
  const pts: SketchPoint[] = []
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    const a = startRad + (endRad - startRad) * t
    pts.push([r1(cx + Math.cos(a) * rx), r1(cy + Math.sin(a) * ry), 0.5])
  }
  return pts
}

function makeStroke(points: SketchPoint[], color: string, width: number): SketchStroke {
  return {
    id: makeStoryboardId('st'),
    points,
    color,
    width,
  }
}

export function buildStampStrokes(
  stampId: StoryStampId,
  viewBox: string,
  color = '#18181b',
): SketchStroke[] {
  const [, , vbW, vbH] = parseSketchViewBox(viewBox)
  const minDim = Math.min(vbW, vbH)
  const strokeW = Math.max(2, Math.round(minDim * 0.0085 * 10) / 10)

  if (stampId === 'bust') {
    const headR = minDim * 0.14
    const cx = vbW * 0.5
    const cy = vbH * 0.42
    return [
      makeStroke(circlePoints(cx, cy, headR, headR * 1.1), color, strokeW),
      makeStroke(
        arcPoints(cx, vbH * 0.96, vbW * 0.28, vbH * 0.34, Math.PI * 1.12, Math.PI * 1.88),
        color,
        strokeW,
      ),
    ]
  }

  if (stampId === 'two_shot') {
    const headR = minDim * 0.1
    const lx = vbW * 0.3
    const rx = vbW * 0.7
    const cy = vbH * 0.45
    return [
      makeStroke(circlePoints(lx, cy, headR, headR * 1.08), color, strokeW),
      makeStroke(
        arcPoints(lx, vbH * 0.95, vbW * 0.18, vbH * 0.32, Math.PI * 1.15, Math.PI * 1.85),
        color,
        strokeW,
      ),
      makeStroke(circlePoints(rx, cy, headR, headR * 1.08), color, strokeW),
      makeStroke(
        arcPoints(rx, vbH * 0.95, vbW * 0.18, vbH * 0.32, Math.PI * 1.15, Math.PI * 1.85),
        color,
        strokeW,
      ),
    ]
  }

  if (stampId === 'full_body') {
    const cx = vbW * 0.5
    const headR = minDim * 0.065
    const hy = vbH * 0.32
    return [
      makeStroke(linePoints(vbW * 0.05, vbH * 0.68, vbW * 0.95, vbH * 0.68), color, strokeW * 0.8),
      makeStroke(circlePoints(cx, hy, headR, headR * 1.1), color, strokeW),
      makeStroke(linePoints(cx, hy + headR * 1.1, cx, vbH * 0.64), color, strokeW),
      makeStroke(linePoints(cx - vbW * 0.09, vbH * 0.46, cx + vbW * 0.09, vbH * 0.46), color, strokeW),
      makeStroke(linePoints(cx, vbH * 0.64, cx - vbW * 0.06, vbH * 0.86), color, strokeW),
      makeStroke(linePoints(cx, vbH * 0.64, cx + vbW * 0.06, vbH * 0.86), color, strokeW),
    ]
  }

  // focus_lines
  const cx = vbW * 0.5
  const cy = vbH * 0.5
  const strokes: SketchStroke[] = []
  const count = 14
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + 0.1
    const rOuter = Math.hypot(vbW, vbH) * 0.55
    const rInner = minDim * 0.28 + (i % 2) * (minDim * 0.06)
    strokes.push(
      makeStroke(
        linePoints(
          cx + Math.cos(a) * rOuter,
          cy + Math.sin(a) * rOuter,
          cx + Math.cos(a) * rInner,
          cy + Math.sin(a) * rInner,
          6,
        ),
        color,
        strokeW * 0.85,
      ),
    )
  }
  return strokes
}
