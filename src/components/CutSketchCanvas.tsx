import { useRef, useState } from 'react'
import { getDefaultSketchViewBox, parseSketchViewBox, renderSketchStroke } from '@/core/sketchSvg'
import { makeStoryboardId } from '@/core/schema'
import { useFrameieaStore, type GuideMode } from '@/store/useFrameieaStore'
import type { CutSketch, SketchPoint, SketchStroke, StoryboardAspectRatio } from '@/types/storyboard'

interface CutSketchCanvasProps {
  sketch?: CutSketch
  prevSketch?: CutSketch
  aspectRatio?: StoryboardAspectRatio
  editable: boolean
  onChange: (next: CutSketch) => void
  showGuides?: boolean
  guideModeOverride?: GuideMode
  darkSurface?: boolean
}

function isAdaptiveInkColor(color?: string): boolean {
  if (!color) return true
  const normalized = color.trim().toLowerCase()
  return normalized === '#18181b' || normalized === '#09090b' || normalized === '#000000'
}

function interpolateSegment(a: SketchPoint, b: SketchPoint, steps = 8): SketchPoint[] {
  const pts: SketchPoint[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    pts.push([
      Math.round((a[0] + (b[0] - a[0]) * t) * 10) / 10,
      Math.round((a[1] + (b[1] - a[1]) * t) * 10) / 10,
      0.5,
    ])
  }
  return pts
}

function buildArrowPoints(start: SketchPoint, end: SketchPoint): SketchPoint[] {
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  const len = Math.hypot(dx, dy)
  if (len < 4) return [start, end]
  const angle = Math.atan2(dy, dx)
  const headLen = Math.min(22, Math.max(10, len * 0.25))
  const wing1: SketchPoint = [
    Math.round((end[0] - headLen * Math.cos(angle - Math.PI / 6)) * 10) / 10,
    Math.round((end[1] - headLen * Math.sin(angle - Math.PI / 6)) * 10) / 10,
    0.5,
  ]
  const wing2: SketchPoint = [
    Math.round((end[0] - headLen * Math.cos(angle + Math.PI / 6)) * 10) / 10,
    Math.round((end[1] - headLen * Math.sin(angle + Math.PI / 6)) * 10) / 10,
    0.5,
  ]
  return [
    ...interpolateSegment(start, end, 10),
    ...interpolateSegment(end, wing1, 4),
    ...interpolateSegment(wing1, end, 3),
    ...interpolateSegment(end, wing2, 4),
  ]
}

function buildRectPoints(start: SketchPoint, end: SketchPoint): SketchPoint[] {
  const tl: SketchPoint = [start[0], start[1], 0.5]
  const tr: SketchPoint = [end[0], start[1], 0.5]
  const br: SketchPoint = [end[0], end[1], 0.5]
  const bl: SketchPoint = [start[0], end[1], 0.5]
  return [
    ...interpolateSegment(tl, tr, 6),
    ...interpolateSegment(tr, br, 6),
    ...interpolateSegment(br, bl, 6),
    ...interpolateSegment(bl, tl, 6),
  ]
}

function isPointNearStroke(pt: SketchPoint, stroke: SketchStroke, radius = 14): boolean {
  for (const sp of stroke.points) {
    if (Math.hypot(pt[0] - sp[0], pt[1] - sp[1]) <= radius + stroke.width) {
      return true
    }
  }
  return false
}

export function CutSketchCanvas({
  sketch,
  prevSketch,
  aspectRatio,
  editable,
  onChange,
  showGuides = true,
  guideModeOverride,
  darkSurface = false,
}: CutSketchCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const sketchTool = useFrameieaStore((s) => s.sketchTool)
  const storeGuideMode = useFrameieaStore((s) => s.guideMode)
  const onionSkin = useFrameieaStore((s) => s.onionSkin)
  const [draftPoints, setDraftPoints] = useState<SketchPoint[] | null>(null)
  const [shapeOrigin, setShapeOrigin] = useState<SketchPoint | null>(null)
  const [erasedIds, setErasedIds] = useState<Set<string> | null>(null)

  const activeGuide = showGuides ? (guideModeOverride ?? storeGuideMode) : 'none'
  const viewBox = sketch?.viewBox || getDefaultSketchViewBox(aspectRatio)
  const [, , vbW, vbH] = parseSketchViewBox(viewBox)

  const toLocalPoint = (e: React.PointerEvent<SVGSVGElement>): SketchPoint => {
    const rect = svgRef.current!.getBoundingClientRect()
    const safeW = Math.max(1, rect.width)
    const safeH = Math.max(1, rect.height)
    const x = ((e.clientX - rect.left) / safeW) * vbW
    const y = ((e.clientY - rect.top) / safeH) * vbH
    const p = e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10, p]
  }

  const markErasedAt = (pt: SketchPoint, baseSet: Set<string>) => {
    const next = new Set(baseSet)
    for (const stroke of sketch?.strokes ?? []) {
      if (!next.has(stroke.id) && isPointNearStroke(pt, stroke)) {
        next.add(stroke.id)
      }
    }
    return next
  }

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!editable) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const pt = toLocalPoint(e)

    if (sketchTool.mode === 'eraser') {
      setErasedIds(markErasedAt(pt, new Set()))
      return
    }
    if (sketchTool.mode === 'arrow' || sketchTool.mode === 'rect') {
      setShapeOrigin(pt)
      setDraftPoints([pt])
      return
    }
    setDraftPoints([pt])
  }

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!editable) return
    const pt = toLocalPoint(e)

    if (sketchTool.mode === 'eraser') {
      if (!erasedIds) return
      setErasedIds((prev) => (prev ? markErasedAt(pt, prev) : null))
      return
    }
    if (shapeOrigin) {
      const pts =
        sketchTool.mode === 'arrow' ? buildArrowPoints(shapeOrigin, pt) : buildRectPoints(shapeOrigin, pt)
      setDraftPoints(pts)
      return
    }
    if (!draftPoints) return
    setDraftPoints((prev) => (prev ? [...prev, pt] : null))
  }

  const handlePointerUp = () => {
    if (!editable) return

    if (sketchTool.mode === 'eraser') {
      if (erasedIds && erasedIds.size > 0) {
        onChange({
          viewBox,
          strokes: (sketch?.strokes ?? []).filter((s) => !erasedIds.has(s.id)),
        })
      }
      setErasedIds(null)
      return
    }

    if (draftPoints && draftPoints.length > 1) {
      const nextStroke: SketchStroke = {
        id: makeStoryboardId('st'),
        points: draftPoints,
        color: sketchTool.color,
        width: sketchTool.width,
      }
      onChange({
        viewBox,
        strokes: [...(sketch?.strokes ?? []), nextStroke],
      })
    }
    setDraftPoints(null)
    setShapeOrigin(null)
  }

  const visibleStrokes = (sketch?.strokes ?? []).filter((s) => !erasedIds?.has(s.id))

  return (
    <svg
      ref={svgRef}
      data-sketch-canvas="true"
      viewBox={viewBox}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`absolute inset-0 h-full w-full ${
        editable
          ? sketchTool.mode === 'eraser'
            ? 'cursor-cell touch-none'
            : 'cursor-crosshair touch-none'
          : 'pointer-events-none'
      }`}
    >
      {/* Composition Guides */}
      {activeGuide === 'thirds' && (
        <g
          className="pointer-events-none"
          stroke="#6366f1"
          strokeOpacity={0.4}
          strokeWidth={1.2}
          strokeDasharray="4 4"
        >
          <line x1={vbW / 3} y1={0} x2={vbW / 3} y2={vbH} />
          <line x1={(vbW * 2) / 3} y1={0} x2={(vbW * 2) / 3} y2={vbH} />
          <line x1={0} y1={vbH / 3} x2={vbW} y2={vbH / 3} />
          <line x1={0} y1={(vbH * 2) / 3} x2={vbW} y2={(vbH * 2) / 3} />
        </g>
      )}
      {activeGuide === 'shorts_safe' && (
        <g className="pointer-events-none">
          <rect
            x={vbW * 0.78}
            y={vbH * 0.4}
            width={vbW * 0.2}
            height={vbH * 0.4}
            rx={6}
            fill="#ef4444"
            fillOpacity={0.14}
            stroke="#ef4444"
            strokeOpacity={0.5}
            strokeDasharray="3 3"
          />
          <rect
            x={vbW * 0.04}
            y={vbH * 0.72}
            width={vbW * 0.72}
            height={vbH * 0.24}
            rx={6}
            fill="#ef4444"
            fillOpacity={0.14}
            stroke="#ef4444"
            strokeOpacity={0.5}
            strokeDasharray="3 3"
          />
        </g>
      )}
      {activeGuide === 'center_cross' && (
        <g
          className="pointer-events-none"
          stroke="#0ea5e9"
          strokeOpacity={0.45}
          strokeWidth={1.2}
          strokeDasharray="5 4"
        >
          <line x1={vbW / 2} y1={0} x2={vbW / 2} y2={vbH} />
          <line x1={0} y1={vbH / 2} x2={vbW} y2={vbH / 2} />
          <circle
            cx={vbW / 2}
            cy={vbH / 2}
            r={Math.min(vbW, vbH) * 0.06}
            fill="none"
            strokeDasharray="none"
          />
        </g>
      )}

      {/* Onion Skin (previous cut ghost) */}
      {onionSkin &&
        editable &&
        (prevSketch?.strokes ?? []).map((stroke) => {
          const rendered = renderSketchStroke(stroke)
          return rendered?.d ? (
            <path key={`onion-${stroke.id}`} d={rendered.d} fill="#6366f1" opacity={0.22} />
          ) : null
        })}

      {visibleStrokes.map((stroke) => {
        const rendered = renderSketchStroke(stroke)
        if (!rendered?.d) return null
        const adaptive = isAdaptiveInkColor(rendered.color)
        return (
          <path
            key={stroke.id}
            d={rendered.d}
            fill={adaptive ? (darkSurface ? '#e4e4e7' : undefined) : rendered.color}
            className={adaptive && !darkSurface ? 'fill-zinc-900 dark:fill-zinc-200' : undefined}
          />
        )
      })}
      {draftPoints && draftPoints.length > 1 && (() => {
        const rendered = renderSketchStroke({
          id: 'draft',
          points: draftPoints,
          color: sketchTool.color,
          width: sketchTool.width,
        })
        if (!rendered?.d) return null
        const adaptive = isAdaptiveInkColor(sketchTool.color)
        return (
          <path
            d={rendered.d}
            fill={adaptive ? (darkSurface ? '#e4e4e7' : undefined) : sketchTool.color}
            className={adaptive && !darkSurface ? 'fill-zinc-900 dark:fill-zinc-200' : undefined}
            opacity={0.85}
          />
        )
      })()}
    </svg>
  )
}
