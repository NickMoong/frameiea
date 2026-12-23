import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  AlertTriangle,
  CopyPlus,
  Eraser,
  GitMerge,
  GripVertical,
  ImagePlus,
  Maximize2,
  MoreHorizontal,
  PlusSquare,
  Scissors,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { isSupportedMediaFile } from '@/adapters/browserStorage'
import {
  AI_VIDEO_ENGINE_SPECS,
  inferAiVideoEngineFromFilename,
} from '@/core/handoff'
import {
  aspectRatioHeightFactor,
  getAspectRatioClass,
  getVisibleOverlaysForFormat,
  projectStoryForFormat,
  type ProjectedCutView,
} from '@/core/formats'
import { moveFocusWithArrows } from '@/core/keyboard'
import { getActiveCutVisual } from '@/core/schema'
import { ACT_META, STORY_ACT_ORDER, getActLabel } from '@/core/storyArc'
import { useT } from '@/i18n/useT'
import { CutOverlaysLayer } from '@/components/CutOverlaysLayer'
import { CutSketchCanvas } from '@/components/CutSketchCanvas'
import { CutVisualMedia } from '@/components/CutVisualMedia'
import { ReviewPinsLayer } from '@/components/ReviewPinsLayer'
import { EmptyLaunchpad, StoryBeatPlaceholder } from '@/components/StoryBeatPlaceholder'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import type { CutSketch, StoryboardAct, StoryboardCut } from '@/types/storyboard'

export interface BoardModeProps {
  onOpenScriptImport?: () => void
}

interface SortableCutCardProps {
  cut: StoryboardCut
  prevSketch?: CutSketch
  idx: number
  isLast: boolean
  isSelected: boolean
  projected?: ProjectedCutView
  onUpload: (cutId: string, file?: File) => void
}

function getNextAct(current?: StoryboardAct): StoryboardAct | undefined {
  if (!current) return STORY_ACT_ORDER[0]
  const idx = STORY_ACT_ORDER.indexOf(current)
  if (idx === -1 || idx === STORY_ACT_ORDER.length - 1) return undefined
  return STORY_ACT_ORDER[idx + 1]
}

function SortableCutCard({
  cut,
  prevSketch,
  idx,
  isLast,
  isSelected,
  projected,
  onUpload,
}: SortableCutCardProps) {
  const {
    doc,
    activeFormat,
    tool,
    toolLock,
    overlayToolType,
    selectCut,
    setTool,
    setFocusCutId,
    setInspectorOpen,
    updateNarrative,
    updateDirection,
    updateSketch,
    addOverlay,
    setActiveCandidate,
    insertStampToCut,
    splitCut,
    mergeWithNextCut,
    duplicateCut,
    removeCut,
    showToast,
    showUndoToast,
  } = useFrameieaStore()
  const { t, lang } = useT()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [editingDuration, setEditingDuration] = useState(false)
  const [durationDraft, setDurationDraft] = useState('')

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setMenuOpen(false)
        menuRef.current?.querySelector('button')?.focus()
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [menuOpen])

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: cut.id,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging || menuOpen ? 30 : undefined,
  }

  const cutName = `CUT ${String(idx + 1).padStart(2, '0')}`
  const visual = getActiveCutVisual(cut)
  const effectiveRatio = projected?.effectiveAspectRatio ?? cut.direction.aspectRatio ?? doc.defaultAspectRatio
  const ratioClass = getAspectRatioClass(effectiveRatio)
  const maxFrameWidthPx = Math.round(232 / aspectRatioHeightFactor(effectiveRatio))
  const effectiveDurationMs = projected?.effectiveDurationMs ?? cut.direction.durationMs ?? 2500
  const takeCount = cut.visuals.candidates.length
  const activeTakeIdx =
    takeCount > 0
      ? Math.max(
          0,
          cut.visuals.candidates.findIndex(
            (c) => c.id === (cut.visuals.activeCandidateId ?? cut.visuals.candidates[0]?.id),
          ),
        )
      : 0

  const handleCycleTake = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (takeCount <= 1) return
    const nextIdx = (activeTakeIdx + 1) % takeCount
    const nextCand = cut.visuals.candidates[nextIdx]
    if (nextCand) setActiveCandidate(cut.id, nextCand.id)
  }

  const handleFrameClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (tool === 'bubble') {
      e.stopPropagation()
      const rect = e.currentTarget.getBoundingClientRect()
      const x = Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100)
      const y = Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 100)
      const defaultText =
        overlayToolType === 'speech_bubble'
          ? t('board.defaultBubble')
          : overlayToolType === 'arrow'
            ? t('overlayType.note')
            : t(`overlayType.${overlayToolType}`)
      addOverlay(cut.id, { type: overlayToolType, x, y, text: defaultText })
      if (!toolLock) setTool('select')
      return
    }
    if (tool === 'stamp') {
      e.stopPropagation()
      insertStampToCut(cut.id, 'bust')
      showToast(t('toolbar.stampAdded', { label: t('stamp.bust') }))
      if (!toolLock) setTool('select')
    }
  }

  const commitDurationEdit = () => {
    const parsed = Number.parseFloat(durationDraft)
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(0.3, Math.min(30, parsed))
      updateDirection(cut.id, { durationMs: Math.round(clamped * 1000) })
    }
    setEditingDuration(false)
  }

  return (
    <div
      ref={setNodeRef}
      data-cut-id={cut.id}
      style={style}
      onClick={() => selectCut(cut.id)}
      className={`group relative flex flex-col rounded-2xl border bg-white transition dark:bg-zinc-900 ${
        isDragging ? 'opacity-80 shadow-2xl' : ''
      } ${
        isSelected
          ? 'border-indigo-500 ring-2 ring-indigo-500/20'
          : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'
      }`}
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-t-2xl border-b border-zinc-100 px-3 py-2 dark:border-zinc-800">
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          <button
            type="button"
            {...attributes}
            {...listeners}
            onClick={(e) => e.stopPropagation()}
            className="tap cursor-grab touch-none rounded p-0.5 hover:bg-zinc-100 active:cursor-grabbing dark:hover:bg-zinc-800"
            title={t('board.dragReorder')}
            aria-label={`${t('board.dragReorder')} · ${cutName}`}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
          <span className="shrink-0">{cutName}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              updateNarrative(cut.id, { act: getNextAct(cut.narrative.act) })
            }}
            title={t('inspector.storyAct')}
            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-medium transition ${
              cut.narrative.act
                ? ACT_META[cut.narrative.act].badgeClass
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400'
            }`}
          >
            {cut.narrative.act ? getActLabel(cut.narrative.act, lang) : t('arc.unassigned')}
          </button>
          {projected && projected.warnings.length > 0 && (
            <span
              className="inline-flex items-center rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400"
              title={projected.warnings.map((w) => t(`diag.${w}`, { detail: '' })).join(' · ')}
            >
              <AlertTriangle className="h-3 w-3" />
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <select
            value={cut.direction.shotSize || 'MS'}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => updateDirection(cut.id, { shotSize: e.target.value })}
            aria-label={t('inspector.shotSize')}
            className="tap rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px] dark:border-zinc-700 dark:bg-zinc-900"
          >
            <option value="EWS">EWS</option>
            <option value="WS">WS</option>
            <option value="MS">MS</option>
            <option value="CU">CU</option>
            <option value="ECU">ECU</option>
          </select>

          {editingDuration ? (
            <input
              type="number"
              min={0.3}
              max={30}
              step={0.5}
              autoFocus
              aria-label={t('inspector.durationSec')}
              value={durationDraft}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setDurationDraft(e.target.value)}
              onBlur={commitDurationEdit}
              onKeyDown={(e) => {
                e.stopPropagation()
                if (e.key === 'Enter') {
                  commitDurationEdit()
                } else if (e.key === 'Escape') {
                  setEditingDuration(false)
                }
              }}
              className="w-14 rounded border border-indigo-500 bg-white px-1 py-0.5 font-mono text-[11px] text-zinc-900 focus:outline-none dark:bg-zinc-900 dark:text-zinc-100"
            />
          ) : (
            <button
              type="button"
              data-testid="cut-duration-btn"
              title={t('board.editDuration')}
              onClick={(e) => {
                e.stopPropagation()
                setDurationDraft((effectiveDurationMs / 1000).toFixed(1))
                setEditingDuration(true)
              }}
              className="tap rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-600 transition hover:bg-indigo-50 hover:text-indigo-600 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300"
            >
              {(effectiveDurationMs / 1000).toFixed(1)}s
            </button>
          )}

          <div
            className={`flex items-center gap-0.5 ${menuOpen ? '' : 'reveal-on-hover'}`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                selectCut(cut.id)
                setFocusCutId(cut.id)
              }}
              className="tap rounded p-1 text-zinc-500 dark:text-zinc-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300"
              title={t('board.focusStage')}
              aria-label={t('board.focusStage')}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>

            <div ref={menuRef} onKeyDown={moveFocusWithArrows} className="relative">
              <button
                type="button"
                data-testid="cut-card-more-btn"
                aria-label={t('board.moreActions')}
                aria-expanded={menuOpen}
                title={t('board.moreActions')}
                onClick={(e) => {
                  e.stopPropagation()
                  setMenuOpen((v) => !v)
                }}
                className="tap rounded p-1 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-full z-40 mt-1 w-44 rounded-xl border border-zinc-200 bg-white p-1 text-xs shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <button
                    type="button"
                    role="menuitem"
                    title={t('board.details')}
                    onClick={(e) => {
                      e.stopPropagation()
                      setMenuOpen(false)
                      selectCut(cut.id)
                      setInspectorOpen(true)
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span>{t('board.details')}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    title={t('board.splitBeat')}
                    onClick={(e) => {
                      e.stopPropagation()
                      setMenuOpen(false)
                      splitCut(cut.id)
                      showUndoToast(t('inspector.splitDone'))
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900"
                  >
                    <Scissors className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span>{t('board.splitBeat')}</span>
                  </button>
                  {!isLast && (
                    <button
                      type="button"
                      role="menuitem"
                      title={t('board.mergeNext')}
                      onClick={(e) => {
                        e.stopPropagation()
                        setMenuOpen(false)
                        mergeWithNextCut(cut.id)
                        showUndoToast(t('inspector.mergeDone'))
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900"
                    >
                      <GitMerge className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                      <span>{t('board.mergeNext')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    title={t('board.duplicateCut')}
                    onClick={(e) => {
                      e.stopPropagation()
                      setMenuOpen(false)
                      duplicateCut(cut.id)
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900"
                  >
                    <CopyPlus className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span>{t('board.duplicateCut')}</span>
                  </button>
                  <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
                  <button
                    type="button"
                    role="menuitem"
                    title={t('board.deleteCut')}
                    onClick={(e) => {
                      e.stopPropagation()
                      setMenuOpen(false)
                      removeCut(cut.id)
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{t('board.deleteCut')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Aspect-Preserving Centered Frame Container */}
      <div
        className="relative flex h-60 w-full items-center justify-center bg-zinc-100/75 p-2.5 dark:bg-zinc-950"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) e.preventDefault()
        }}
        onDrop={(e) => {
          const file = e.dataTransfer.files?.[0]
          if (!file || !isSupportedMediaFile(file)) return
          e.preventDefault()
          e.stopPropagation()
          onUpload(cut.id, file)
        }}
      >
        <div
          style={{ width: '100%', maxWidth: `${maxFrameWidthPx}px` }}
          onClick={handleFrameClick}
          onDoubleClick={(e) => {
            if (tool !== 'select') return
            e.stopPropagation()
            selectCut(cut.id)
            setFocusCutId(cut.id)
          }}
          className={`relative overflow-hidden rounded-lg border border-zinc-200/80 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900 ${ratioClass}`}
        >
          {visual?.url ? (
            <CutVisualMedia
              visual={visual}
              focalPoint={projected?.focalPoint}
              cropZoom={projected?.cropZoom}
              className="h-full w-full object-cover"
              previewMode="hover"
            />
          ) : (
            <StoryBeatPlaceholder
              cut={cut}
              index={idx}
              defaultAspectRatio={doc.defaultAspectRatio}
              projectedAspectRatio={effectiveRatio}
              projectedDurationMs={projected?.effectiveDurationMs}
              slideBadge={projected?.slideBadge}
              compact
              minimal
              dimmed={Boolean(cut.visuals.sketch?.strokes.length)}
            />
          )}

          <CutSketchCanvas
            sketch={cut.visuals.sketch}
            prevSketch={prevSketch}
            aspectRatio={effectiveRatio}
            editable={tool === 'sketch'}
            onChange={(next) => updateSketch(cut.id, next)}
          />

          <CutOverlaysLayer
            cutId={cut.id}
            overlays={getVisibleOverlaysForFormat(cut, activeFormat)}
            compact
          />

          {takeCount > 1 && (
            <button
              type="button"
              onClick={handleCycleTake}
              className="no-print absolute left-1.5 top-1.5 z-20 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white transition hover:bg-indigo-600"
            >
              {t('board.takeBadge', { current: activeTakeIdx + 1, total: takeCount })}
            </button>
          )}

          {projected?.slideBadge && visual?.url && (
            <span className="no-print absolute right-1.5 top-1.5 z-20 rounded-md bg-indigo-600/85 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
              {projected.slideBadge}
            </span>
          )}

          <ReviewPinsLayer cutId={cut.id} />
        </div>

        {/* Frame Floating Actions */}
        <div className="no-print absolute bottom-2 right-2 z-20 reveal-on-hover flex items-center gap-1">
          {cut.visuals.sketch && cut.visuals.sketch.strokes.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                updateSketch(cut.id, { viewBox: cut.visuals.sketch!.viewBox, strokes: [] })
                showUndoToast(t('toolbar.sketchCleared'))
              }}
              className="flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-[11px] text-white hover:bg-black/85"
              title={t('board.clearSketchTitle')}
            >
              <Eraser className="h-3 w-3" />
              {t('board.clearSketch')}
            </button>
          )}
          <label
            onClick={(e) => e.stopPropagation()}
            className="relative flex cursor-pointer items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-[11px] text-white focus-within:ring-2 focus-within:ring-indigo-400 hover:bg-black/85"
          >
            <ImagePlus className="h-3 w-3" />
            {t('board.image')}
            <input
              type="file"
              accept="image/*,video/mp4,video/webm,video/quicktime"
              className="sr-only"
              onChange={(e) => {
                onUpload(cut.id, e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
        </div>
      </div>

      {/* Inline Story Fields */}
      <div className="flex flex-1 flex-col gap-1.5 rounded-b-2xl p-2.5">
        <textarea
          value={cut.narrative.action}
          onChange={(e) => updateNarrative(cut.id, { action: e.target.value })}
          onFocus={() => selectCut(cut.id)}
          placeholder={t('board.actionPlaceholder')}
          aria-label={`${cutName} · ${t('inspector.actionLabel')}`}
          rows={3}
          className="w-full resize-none rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs leading-[1.45] transition hover:border-zinc-200 focus:border-indigo-500 focus:bg-zinc-50/50 focus:outline-none dark:hover:border-zinc-800 dark:focus:bg-zinc-950/50"
        />
        <input
          value={cut.narrative.dialogue}
          onChange={(e) => updateNarrative(cut.id, { dialogue: e.target.value })}
          onFocus={() => selectCut(cut.id)}
          placeholder={t('board.dialoguePlaceholder')}
          aria-label={`${cutName} · ${t('inspector.dialogueLabel')}`}
          className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs font-medium text-zinc-700 transition hover:border-zinc-200 focus:border-indigo-500 focus:bg-zinc-50/50 focus:outline-none dark:text-zinc-200 dark:hover:border-zinc-800 dark:focus:bg-zinc-950/50"
        />
      </div>
    </div>
  )
}

export function BoardMode({ onOpenScriptImport }: BoardModeProps = {}) {
  const {
    doc,
    activeFormat,
    selectedCutId,
    selectCut,
    addCut,
    reorderCuts,
    attachImageFile,
    showToast,
  } = useFrameieaStore()
  const { t } = useT()
  const [dragActive, setDragActive] = useState(false)

  const projection = useMemo(
    () => projectStoryForFormat(doc, activeFormat),
    [doc, activeFormat],
  )

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const lastOverRef = useRef<UniqueIdentifier | null>(null)
  const positionOf = (id: UniqueIdentifier) => doc.cuts.findIndex((c) => c.id === id) + 1
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      lastOverRef.current = null
      return t('board.dragStarted', { num: positionOf(active.id) })
    },
    onDragOver: ({ active, over }) => {
      // Reported right after picking a cut up as well, which would cut off that announcement.
      const pickedUpJustNow = lastOverRef.current === null && over?.id === active.id
      lastOverRef.current = over?.id ?? null
      if (!over || pickedUpJustNow) return undefined
      return t('board.dragOver', { num: positionOf(active.id), pos: positionOf(over.id) })
    },
    onDragEnd: ({ active, over }) =>
      over
        ? t('board.dragEnded', { num: positionOf(active.id), pos: positionOf(over.id) })
        : t('board.dragCancelled'),
    onDragCancel: () => t('board.dragCancelled'),
  }

  const handleUpload = async (cutId: string, file?: File) => {
    if (!file) return
    try {
      const inferredEngine = file.type.startsWith('video/')
        ? inferAiVideoEngineFromFilename(file.name)
        : null
      const inferredSpec = inferredEngine ? AI_VIDEO_ENGINE_SPECS[inferredEngine] : null
      const kind = await attachImageFile(cutId, file, {
        source: inferredSpec ? 'cloud_ai' : 'upload',
        ...(inferredEngine ? { adapterId: inferredEngine } : {}),
        ...(file.type.startsWith('video/')
          ? { label: inferredSpec ? inferredSpec.shortName : file.name.replace(/\.[^.]+$/, '') }
          : {}),
      })
      selectCut(cutId)
      showToast(t(kind === 'video' ? 'inspector.videoTakeAdded' : 'board.imageAdded'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('inspector.uploadError'), 'error')
    }
  }

  const handleDragEnd = (event: DragEndEvent) => {
    setDragActive(false)
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIdx = doc.cuts.findIndex((c) => c.id === active.id)
    const newIdx = doc.cuts.findIndex((c) => c.id === over.id)
    if (oldIdx !== -1 && newIdx !== -1) {
      reorderCuts(oldIdx, newIdx)
    }
  }

  if (doc.cuts.length === 0) {
    return <EmptyLaunchpad onOpenScriptImport={onOpenScriptImport} />
  }

  return (
    <div className={`mx-auto max-w-6xl px-4 py-5 pb-28 sm:px-5 ${dragActive ? 'select-none' : ''}`}>
      <DndContext
        sensors={sensors}
        accessibility={{
          announcements,
          screenReaderInstructions: { draggable: t('board.dragInstructions') },
        }}
        collisionDetection={closestCenter}
        onDragStart={() => setDragActive(true)}
        onDragCancel={() => setDragActive(false)}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={doc.cuts.map((c) => c.id)} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {doc.cuts.map((cut, idx) => (
              <SortableCutCard
                key={cut.id}
                cut={cut}
                prevSketch={idx > 0 ? doc.cuts[idx - 1]?.visuals.sketch : undefined}
                idx={idx}
                isLast={idx === doc.cuts.length - 1}
                isSelected={cut.id === selectedCutId}
                projected={projection.cuts[idx]}
                onUpload={(id, f) => void handleUpload(id, f)}
              />
            ))}

            <button
              type="button"
              onClick={addCut}
              className="no-print flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-zinc-200 bg-transparent p-6 text-xs font-medium text-zinc-500 dark:text-zinc-400 transition hover:border-indigo-400 hover:bg-indigo-50/30 hover:text-indigo-600 dark:border-zinc-800 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-950/20 dark:hover:text-indigo-400"
            >
              <PlusSquare className="h-6 w-6" />
              <span>{t('tool.cut')} (C)</span>
            </button>
          </div>
        </SortableContext>
      </DndContext>
    </div>
  )
}
