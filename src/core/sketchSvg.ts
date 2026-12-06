/**
 * sketchSvg — perfect-freehand 기반 컷 러프 스케치 SVG 패스 헬퍼
 *
 * CutSketchPad(인터랙티브), CutVisualFrame(렌더링), storyboardExport(PDF/Webtoon 출력)가
 * 단일 경로 공식을 공유한다.
 */
import { getStroke } from 'perfect-freehand'
import type { SketchStroke, StoryboardAspectRatio } from '@/types/storyboard'

export const SKETCH_VIEWBOX_W = 400
export const SKETCH_VIEWBOX_H = 225
export const DEFAULT_SKETCH_VIEWBOX = `0 0 ${SKETCH_VIEWBOX_W} ${SKETCH_VIEWBOX_H}`

/** 컷 비율에 맞춘 기본 러프 스케치 viewBox (그리기 패드 ↔ 컷 프레임 비율 일치) */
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

/** perfect-freehand 외곽 점 배열 → 매끄러운 닫힌 SVG path 문자열 */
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

/** SketchStroke → SVG 렌더링용 정규화 객체 (신규 포인트 스트로크 + 레거시 SVG path 호환) */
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
      // 단일 클릭 점은 작은 원형 닷 path로 표현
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

/** viewBox 문자열(`0 0 400 225`)을 안전하게 숫자 튜플로 파싱 */
export function parseSketchViewBox(viewBox?: string): [number, number, number, number] {
  if (viewBox) {
    const parts = viewBox.trim().split(/\s+/).map(Number)
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n)) && parts[2] > 0 && parts[3] > 0) {
      return [parts[0], parts[1], parts[2], parts[3]]
    }
  }
  return [0, 0, SKETCH_VIEWBOX_W, SKETCH_VIEWBOX_H]
}
