/**
 * sketchSvg — perfect-freehand SVG path helpers for cut rough sketches.
 *
 * Shared single path formula across CutSketchPad (interactive), CutVisualFrame (rendering),
 * and storyboardExport (PDF/Webtoon output).
 */
import { getStroke } from 'perfect-freehand'
import type { SketchStroke, StoryboardAspectRatio } from '@/types/storyboard'

export const SKETCH_VIEWBOX_W = 400
export const SKETCH_VIEWBOX_H = 225
export const DEFAULT_SKETCH_VIEWBOX = `0 0 ${SKETCH_VIEWBOX_W} ${SKETCH_VIEWBOX_H}`

/** Default rough-sketch viewBox matching the cut aspect ratio (keeps drawing pad and cut frame aligned). */
export function getDefaultSketchViewBox(aspectRatio?: StoryboardAspectRatio): string {
  switch (aspectRatio) {
    case '16:9': return '0 0 400 225'
    case '9:16': return '0 0 225 400'
    case '1:1': return '0 0 400 400'
    case 'webtoon': return '0 0 300 400'
    case '4:3':
    default: return '0 0 400 300'
  }
}

function average(a: number, b: number): number {
  return (a + b) / 2
}

/** Convert perfect-freehand outline points into a smooth closed SVG path string. */
export function getSvgPathFromStroke(points: number[][], closed = true): string {
  const len = points.length
  if (len < 2) return ''

  let a = points[0]
  let b = points[1]
  let result = `M${a[0].toFixed(2)},${a[1].toFixed(2)} Q${a[0].toFixed(2)},${a[1].toFixed(2)} ${average(a[0], b[0]).toFixed(2)},${average(a[1], b[1]).toFixed(2)} T`

  for (let i = 2; i < len; i++) {
    a = points[i - 1]
    b = points[i]
    result += `${average(a[0], b[0]).toFixed(2)},${average(a[1], b[1]).toFixed(2)} `
  }

  if (closed) result += 'Z'
  return result
}

export interface RenderedSketchStroke {
  id: string
  d: string
  color: string
  strokeWidth: number
  isFilledPolygon: boolean
}

/** Normalize a SketchStroke into an SVG-renderable descriptor (supports point strokes and legacy SVG paths). */
export function renderSketchStroke(stroke: SketchStroke): RenderedSketchStroke | null {
  if (stroke.points.length > 0) {
    const outline = getStroke(stroke.points, {
      size: Math.max(1.5, stroke.width * 2),
      thinning: 0.45,
      smoothing: 0.5,
      streamline: 0.45,
      simulatePressure: stroke.points.every((p) => p.length < 3),
    })
    if (outline.length < 2) {
      // Render a single-click dot as a small circular SVG path.
      const [x, y] = stroke.points[0]
      const r = Math.max(1.2, stroke.width)
      const d = `M${(x - r).toFixed(2)},${y.toFixed(2)} a${r},${r} 0 1,0 ${(r * 2).toFixed(2)},0 a${r},${r} 0 1,0 -${(r * 2).toFixed(2)},0 Z`
      return { id: stroke.id, d, color: stroke.color, strokeWidth: stroke.width, isFilledPolygon: true }
    }
    const d = getSvgPathFromStroke(outline)
    if (!d) return null
    return { id: stroke.id, d, color: stroke.color, strokeWidth: stroke.width, isFilledPolygon: true }
  }

  if (stroke.path && stroke.path.trim()) {
    return {
      id: stroke.id,
      d: stroke.path,
      color: stroke.color,
      strokeWidth: stroke.width,
      isFilledPolygon: false,
    }
  }

  return null
}

/** Safely parse a viewBox string (e.g. `0 0 400 225`) into a 4-number tuple. */
export function parseSketchViewBox(viewBox?: string): [number, number, number, number] {
  if (viewBox) {
    const parts = viewBox.trim().split(/\s+/).map(Number)
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n)) && parts[2] > 0 && parts[3] > 0) {
      return [parts[0], parts[1], parts[2], parts[3]]
    }
  }
  return [0, 0, SKETCH_VIEWBOX_W, SKETCH_VIEWBOX_H]
}
