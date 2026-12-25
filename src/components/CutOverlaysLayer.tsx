import { useEffect, useRef, useState } from 'react'
import { Captions, MessageSquare, Repeat2, Square, StickyNote, Trash2 } from 'lucide-react'
import { isImeKey } from '@/core/keyboard'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import type { CutOverlay, CutOverlayType } from '@/types/storyboard'

interface CutOverlaysLayerProps {
  cutId: string
  overlays: CutOverlay[]
  compact?: boolean
}

const CYCLE_ORDER: ('speech_bubble' | 'narration_box' | 'subtitle' | 'note')[] = [
  'speech_bubble',
  'narration_box',
  'subtitle',
  'note',
]

function getOverlayTypeClasses(type: CutOverlayType, compact: boolean): string {
  switch (type) {
    case 'narration_box':
      return `rounded-md border border-zinc-700 bg-zinc-900 text-white shadow-md ${
        compact ? 'px-2.5 py-1 text-[10px]' : 'px-3.5 py-2 text-xs'
      }`
    case 'subtitle':
      return `rounded-lg border border-white/20 bg-black/80 text-white shadow-md backdrop-blur-sm ${
        compact ? 'px-2.5 py-1 text-[10px]' : 'px-4 py-1.5 text-xs tracking-wide'
      }`
    case 'note':
      return `rounded-md border border-amber-400/80 bg-amber-100 text-amber-950 shadow-sm ${
        compact ? 'px-2 py-1 text-[10px]' : 'px-3 py-1.5 text-xs'
      }`
    case 'arrow':
      return `rounded-md border border-indigo-400 bg-indigo-600/90 text-white shadow-md ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1 text-xs'
      }`
    case 'speech_bubble':
    default:
      return `rounded-2xl border-2 border-zinc-900 bg-white text-zinc-900 shadow-md ${
        compact ? 'px-2.5 py-1 text-[10px]' : 'px-3.5 py-2 text-xs'
      }`
  }
}

function getNextOverlayType(current: CutOverlayType): CutOverlayType {
  const idx = CYCLE_ORDER.indexOf(current as (typeof CYCLE_ORDER)[number])
  if (idx === -1) return 'speech_bubble'
  return CYCLE_ORDER[(idx + 1) % CYCLE_ORDER.length]
}

function OverlayTypeIcon({ type }: { type: CutOverlayType }) {
  if (type === 'narration_box') return <Square className="h-3 w-3" />
  if (type === 'subtitle') return <Captions className="h-3 w-3" />
  if (type === 'note') return <StickyNote className="h-3 w-3" />
  return <MessageSquare className="h-3 w-3" />
}

export function CutOverlaysLayer({ cutId, overlays, compact = false }: CutOverlaysLayerProps) {
  const { tool, updateOverlay, removeOverlay } = useFrameieaStore()
  const { t } = useT()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftText, setDraftText] = useState('')
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const cancellingRef = useRef(false)
  const dragOriginRef = useRef<{
    id: string
    startX: number
    startY: number
    origX: number
    origY: number
    moved: boolean
  } | null>(null)

  const interactive = tool !== 'sketch' && tool !== 'pan'

  useEffect(() => {
    if (!selectedId) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (editingId) return
      const target = e.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        e.stopPropagation()
        e.stopImmediatePropagation()
        removeOverlay(cutId, selectedId)
        setSelectedId(null)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        e.stopImmediatePropagation()
        setSelectedId(null)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [cutId, editingId, removeOverlay, selectedId])

  const commitEdit = (ovId: string) => {
    if (cancellingRef.current) {
      cancellingRef.current = false
      return
    }
    const trimmed = draftText.trim()
    if (trimmed) {
      updateOverlay(cutId, ovId, { text: draftText })
    }
    setEditingId(null)
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>, ov: CutOverlay) => {
    if (!interactive || editingId === ov.id) return
    e.stopPropagation()
    setSelectedId(ov.id)
    e.currentTarget.setPointerCapture(e.pointerId)
    dragOriginRef.current = {
      id: ov.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: ov.x,
      origY: ov.y,
      moved: false,
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current
    const rect = containerRef.current?.getBoundingClientRect()
    if (!origin || !rect) return
    const dx = e.clientX - origin.startX
    const dy = e.clientY - origin.startY
    if (!origin.moved && Math.hypot(dx, dy) < 3) return
    origin.moved = true
    const safeW = Math.max(1, rect.width)
    const safeH = Math.max(1, rect.height)
    const nextX = Math.max(5, Math.min(95, Math.round(origin.origX + (dx / safeW) * 100)))
    const nextY = Math.max(5, Math.min(95, Math.round(origin.origY + (dy / safeH) * 100)))
    setDragPos({ id: origin.id, x: nextX, y: nextY })
  }

  const handlePointerUp = () => {
    const origin = dragOriginRef.current
    if (origin?.moved && dragPos && dragPos.id === origin.id) {
      updateOverlay(cutId, origin.id, { x: dragPos.x, y: dragPos.y })
    }
    dragOriginRef.current = null
    setDragPos(null)
  }

  return (
    <div
      ref={containerRef}
      onClick={() => setSelectedId(null)}
      className="pointer-events-none absolute inset-0"
    >
      {overlays.map((ov) => {
        const isSelected = selectedId === ov.id
        const isEditing = editingId === ov.id
        const x = dragPos?.id === ov.id ? dragPos.x : ov.x
        const y = dragPos?.id === ov.id ? dragPos.y : ov.y
        const toolbarPosCls = y < 22 ? '-bottom-8' : '-top-8'

        return (
          <div
            key={ov.id}
            data-overlay-id={ov.id}
            data-overlay-type={ov.type}
            style={{ left: `${x}%`, top: `${y}%` }}
            onPointerDown={(e) => handlePointerDown(e, ov)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => {
              if (!interactive) return
              e.stopPropagation()
              cancellingRef.current = false
              setSelectedId(ov.id)
              setEditingId(ov.id)
              setDraftText(ov.text ?? '')
            }}
            className={`absolute w-max max-w-[82%] -translate-x-1/2 -translate-y-1/2 select-none whitespace-pre-wrap text-center font-semibold leading-snug transition-shadow ${
              interactive ? 'pointer-events-auto cursor-grab active:cursor-grabbing' : 'pointer-events-none'
            } ${getOverlayTypeClasses(ov.type, compact)} ${
              isSelected ? 'z-20 ring-2 ring-indigo-500 ring-offset-1' : 'z-10'
            }`}
          >
            {isSelected && !isEditing && interactive && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className={`no-print absolute ${toolbarPosCls} left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-zinc-200 bg-white p-0.5 text-zinc-700 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200`}
              >
                <button
                  type="button"
                  onClick={() =>
                    updateOverlay(cutId, ov.id, {
                      type: getNextOverlayType(ov.type),
                    })
                  }
                  className="flex items-center gap-1 rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  title={t('overlay.cycleType')}
                >
                  <OverlayTypeIcon type={ov.type} />
                  <Repeat2 className="h-2.5 w-2.5 opacity-60" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    removeOverlay(cutId, ov.id)
                    setSelectedId(null)
                  }}
                  className="rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                  title={t('overlay.delete')}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )}

            {isEditing ? (
              <textarea
                autoFocus
                value={draftText}
                aria-label={t('overlay.doubleClickEdit')}
                rows={Math.max(1, draftText.split('\n').length)}
                onChange={(e) => setDraftText(e.target.value)}
                onBlur={() => commitEdit(ov.id)}
                onKeyDown={(e) => {
                  if (isImeKey(e.nativeEvent)) return
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    e.stopPropagation()
                    commitEdit(ov.id)
                  } else if (e.key === 'Escape') {
                    e.preventDefault()
                    e.stopPropagation()
                    cancellingRef.current = true
                    setEditingId(null)
                  }
                }}
                className="w-32 resize-none bg-transparent text-center text-inherit focus:outline-none"
              />
            ) : (
              ov.text || t('overlay.doubleClickEdit')
            )}
          </div>
        )
      })}
    </div>
  )
}
