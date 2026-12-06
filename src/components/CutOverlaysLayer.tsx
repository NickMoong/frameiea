import { useEffect, useRef, useState } from 'react'
import { MessageSquare, Square, Trash2 } from 'lucide-react'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import { useT } from '@/i18n/useT'
import type { CutOverlay } from '@/types/storyboard'

interface CutOverlaysLayerProps {
  cutId: string
  overlays: CutOverlay[]
  compact?: boolean
}

export function CutOverlaysLayer({ cutId, overlays, compact = false }: CutOverlaysLayerProps) {
  const { tool, updateOverlay, removeOverlay } = useFrameieaStore()
  const { t } = useT()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftText, setDraftText] = useState('')
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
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
        removeOverlay(cutId, selectedId)
        setSelectedId(null)
      } else if (e.key === 'Escape') {
        setSelectedId(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cutId, editingId, removeOverlay, selectedId])

  const commitEdit = (ovId: string) => {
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
    const nextX = Math.max(5, Math.min(95, Math.round(origin.origX + (dx / rect.width) * 100)))
    const nextY = Math.max(5, Math.min(95, Math.round(origin.origY + (dy / rect.height) * 100)))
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

        return (
          <div
            key={ov.id}
            style={{ left: `${x}%`, top: `${y}%` }}
            onPointerDown={(e) => handlePointerDown(e, ov)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => {
              if (!interactive) return
              e.stopPropagation()
              setSelectedId(ov.id)
              setEditingId(ov.id)
              setDraftText(ov.text ?? '')
            }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 select-none whitespace-pre-wrap text-center font-semibold shadow-md transition-shadow ${
              interactive ? 'pointer-events-auto cursor-grab active:cursor-grabbing' : 'pointer-events-none'
            } ${compact ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-2 text-xs'} ${
              ov.type === 'narration_box'
                ? 'rounded-md bg-zinc-900 text-white'
                : 'rounded-full border-2 border-zinc-900 bg-white text-zinc-900'
            } ${isSelected ? 'ring-2 ring-indigo-500 ring-offset-1' : ''}`}
          >
            {isSelected && !isEditing && interactive && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="no-print absolute -top-8 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-zinc-200 bg-white p-0.5 text-zinc-700 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <button
                  type="button"
                  onClick={() =>
                    updateOverlay(cutId, ov.id, {
                      type: ov.type === 'narration_box' ? 'speech_bubble' : 'narration_box',
                    })
                  }
                  className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  title={ov.type === 'narration_box' ? t('overlay.toBubble') : t('overlay.toNarration')}
                >
                  {ov.type === 'narration_box' ? (
                    <MessageSquare className="h-3 w-3" />
                  ) : (
                    <Square className="h-3 w-3" />
                  )}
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
                rows={Math.max(1, draftText.split('\n').length)}
                onChange={(e) => setDraftText(e.target.value)}
                onBlur={() => commitEdit(ov.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    commitEdit(ov.id)
                  } else if (e.key === 'Escape') {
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
