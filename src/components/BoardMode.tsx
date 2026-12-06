import { useState } from 'react'
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CopyPlus, Eraser, GripVertical, ImagePlus, PlusSquare, Trash2 } from 'lucide-react'
import { fileToDataUrl } from '@/adapters/browserStorage'
import { getAspectRatioClass } from '@/core/presets'
import { getActiveCutVisual } from '@/core/schema'
import { ACT_META, getActLabel } from '@/core/storyArc'
import { useT } from '@/i18n/useT'
import { CutOverlaysLayer } from '@/components/CutOverlaysLayer'
import { CutSketchCanvas } from '@/components/CutSketchCanvas'
import { StoryBeatPlaceholder } from '@/components/StoryBeatPlaceholder'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import type { CutSketch, StoryboardCut } from '@/types/storyboard'

interface SortableCutCardProps {
  cut: StoryboardCut
  prevSketch?: CutSketch
  idx: number
  isSelected: boolean
  onUpload: (cutId: string, file?: File) => void
}

function SortableCutCard({
  cut,
  prevSketch,
  idx,
  isSelected,
  onUpload,
}: SortableCutCardProps) {
  const {
    doc,
    tool,
    toolLock,
    selectCut,
    setTool,
    updateNarrative,
    updateDirection,
    updateSketch,
    addOverlay,
    duplicateCut,
    removeCut,
  } = useFrameieaStore()
  const { t, lang } = useT()

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: cut.id,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : undefined,
  }

  const visual = getActiveCutVisual(cut)
  const ratioClass = getAspectRatioClass(cut.direction.aspectRatio ?? doc.defaultAspectRatio)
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

  return (
    <div
      ref={setNodeRef}
      data-cut-id={cut.id}
      style={style}
      onClick={() => selectCut(cut.id)}
      className={`group flex flex-col overflow-hidden rounded-2xl border bg-white transition dark:bg-zinc-900 ${
        isDragging ? 'opacity-80 shadow-2xl' : ''
      } ${
        isSelected
          ? 'border-indigo-500 ring-2 ring-indigo-500/20'
          : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'
      }`}
    >
      <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-2 dark:border-zinc-800">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500">
          <button
            type="button"
            {...attributes}
            {...listeners}
            onClick={(e) => e.stopPropagation()}
            className="cursor-grab rounded p-0.5 hover:bg-zinc-100 active:cursor-grabbing dark:hover:bg-zinc-800"
            title={t('board.dragReorder')}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
          <span>CUT {String(idx + 1).padStart(2, '0')}</span>
          {cut.narrative.act && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                ACT_META[cut.narrative.act].badgeClass
              }`}
            >
              {getActLabel(cut.narrative.act, lang)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <select
            value={cut.direction.shotSize || 'MS'}
            onChange={(e) => updateDirection(cut.id, { shotSize: e.target.value })}
            className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px] dark:border-zinc-700 dark:bg-zinc-900"
          >
            <option value="EWS">EWS</option>
            <option value="WS">WS</option>
            <option value="MS">MS</option>
            <option value="CU">CU</option>
            <option value="ECU">ECU</option>
          </select>
          <div className="flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                duplicateCut(cut.id)
              }}
              className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              title={t('board.duplicateCut')}
            >
              <CopyPlus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                removeCut(cut.id)
              }}
              className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
              title={t('board.deleteCut')}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div
        className={`relative mx-auto max-h-64 w-full bg-zinc-100 dark:bg-zinc-950 ${ratioClass}`}
        onClick={(e) => {
          if (tool !== 'bubble') return
          e.stopPropagation()
          const rect = e.currentTarget.getBoundingClientRect()
          const x = Math.round(((e.clientX - rect.left) / rect.width) * 100)
          const y = Math.round(((e.clientY - rect.top) / rect.height) * 100)
          addOverlay(cut.id, { type: 'speech_bubble', x, y, text: t('board.defaultBubble') })
          if (!toolLock) setTool('select')
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) e.preventDefault()
        }}
        onDrop={(e) => {
          const file = e.dataTransfer.files?.[0]
          if (!file || !file.type.startsWith('image/')) return
          e.preventDefault()
          e.stopPropagation()
          onUpload(cut.id, file)
        }}
      >
        {visual?.url ? (
          <img src={visual.url} alt="" className="h-full w-full object-cover" />
        ) : (
          <StoryBeatPlaceholder
            cut={cut}
            index={idx}
            defaultAspectRatio={doc.defaultAspectRatio}
            compact
            dimmed={Boolean(cut.visuals.sketch?.strokes.length)}
          />
        )}
        {takeCount > 1 && (
          <span className="no-print absolute left-2 top-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
            Take {activeTakeIdx + 1}/{takeCount}
          </span>
        )}
        <CutSketchCanvas
          sketch={cut.visuals.sketch}
          prevSketch={prevSketch}
          aspectRatio={cut.direction.aspectRatio}
          editable={tool === 'sketch'}
          onChange={(next) => updateSketch(cut.id, next)}
        />
        <CutOverlaysLayer cutId={cut.id} overlays={cut.visuals.overlays} compact />
        <div className="no-print absolute bottom-2 right-2 flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
          {cut.visuals.sketch && cut.visuals.sketch.strokes.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                updateSketch(cut.id, { viewBox: cut.visuals.sketch!.viewBox, strokes: [] })
              }}
              className="flex items-center gap-1 rounded-lg bg-black/65 px-2 py-1 text-[11px] text-white hover:bg-black/80"
              title={t('board.clearSketchTitle')}
            >
              <Eraser className="h-3 w-3" />
              {t('board.clearSketch')}
            </button>
          )}
          <label className="flex cursor-pointer items-center gap-1 rounded-lg bg-black/65 px-2 py-1 text-[11px] text-white hover:bg-black/80">
            <ImagePlus className="h-3 w-3" />
            {t('board.image')}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => onUpload(cut.id, e.target.files?.[0])}
            />
          </label>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-2.5">
        <textarea
          value={cut.narrative.action}
          onChange={(e) => updateNarrative(cut.id, { action: e.target.value })}
          placeholder={t('board.actionPlaceholder')}
          rows={2}
          className="w-full resize-none rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs transition hover:border-zinc-200 focus:border-indigo-500 focus:bg-zinc-50/50 focus:outline-none dark:hover:border-zinc-800 dark:focus:bg-zinc-950/50"
        />
        <input
          value={cut.narrative.dialogue}
          onChange={(e) => updateNarrative(cut.id, { dialogue: e.target.value })}
          placeholder={t('board.dialoguePlaceholder')}
          className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs font-medium text-zinc-700 transition hover:border-zinc-200 focus:border-indigo-500 focus:bg-zinc-50/50 focus:outline-none dark:text-zinc-200 dark:hover:border-zinc-800 dark:focus:bg-zinc-950/50"
        />
      </div>
    </div>
  )
}

export function BoardMode() {
  const { doc, selectedCutId, selectCut, addCut, reorderCuts, attachImage, showToast } =
    useFrameieaStore()
  const { t } = useT()
  const [dragActive, setDragActive] = useState(false)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  )

  const handleUpload = async (cutId: string, file?: File) => {
    if (!file) return
    const url = await fileToDataUrl(file)
    attachImage(cutId, url)
    selectCut(cutId)
    showToast(t('board.imageAdded'))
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
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {t('board.empty')}
        </p>
        <button
          type="button"
          onClick={addCut}
          className="flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          <PlusSquare className="h-4 w-4" />
          {t('board.addFirstCut')}
        </button>
      </div>
    )
  }

  return (
    <div className={`mx-auto max-w-6xl px-5 py-6 pb-28 ${dragActive ? 'select-none' : ''}`}>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={() => setDragActive(true)}
        onDragCancel={() => setDragActive(false)}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={doc.cuts.map((c) => c.id)} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {doc.cuts.map((cut, idx) => (
              <SortableCutCard
                key={cut.id}
                cut={cut}
                prevSketch={idx > 0 ? doc.cuts[idx - 1]?.visuals.sketch : undefined}
                idx={idx}
                isSelected={cut.id === selectedCutId}
                onUpload={(id, f) => void handleUpload(id, f)}
              />
            ))}

            <button
              type="button"
              onClick={addCut}
              className="no-print flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-zinc-200 bg-transparent p-6 text-xs font-medium text-zinc-400 transition hover:border-indigo-400 hover:bg-indigo-50/30 hover:text-indigo-600 dark:border-zinc-800 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-950/20 dark:hover:text-indigo-400"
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
