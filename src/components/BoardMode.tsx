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
import { Copy, CopyPlus, Eraser, GripVertical, ImagePlus, PlusSquare, Trash2 } from 'lucide-react'
import { fileToDataUrl } from '@/adapters/browserStorage'
import { formatCutForExternalTool } from '@/core/handoff'
import { getAspectRatioClass } from '@/core/presets'
import { getActiveCutVisual } from '@/core/schema'
import { ACT_META } from '@/core/storyArc'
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
  copiedId: string | null
  onCopyPrompt: (cutId: string, idx: number, target: 'midjourney' | 'kling_video') => void
  onUpload: (cutId: string, file?: File) => void
}

function SortableCutCard({
  cut,
  prevSketch,
  idx,
  isSelected,
  copiedId,
  onCopyPrompt,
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
            title="드래그하여 순서 변경"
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
              {ACT_META[cut.narrative.act].label}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <select
            value={cut.direction.shotSize || 'MS'}
            onChange={(e) => updateDirection(cut.id, { shotSize: e.target.value })}
            className="rounded border border-zinc-200 bg-transparent px-1.5 py-0.5 text-[11px] dark:border-zinc-700"
          >
            <option value="EWS">EWS</option>
            <option value="WS">WS</option>
            <option value="MS">MS</option>
            <option value="CU">CU</option>
            <option value="ECU">ECU</option>
          </select>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              duplicateCut(cut.id)
            }}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            title="컷 복제"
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
            title="컷 삭제"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        className={`relative mx-auto max-h-72 w-full bg-zinc-100 dark:bg-zinc-950 ${ratioClass}`}
        onClick={(e) => {
          if (tool !== 'bubble') return
          e.stopPropagation()
          const rect = e.currentTarget.getBoundingClientRect()
          const x = Math.round(((e.clientX - rect.left) / rect.width) * 100)
          const y = Math.round(((e.clientY - rect.top) / rect.height) * 100)
          addOverlay(cut.id, { type: 'speech_bubble', x, y, text: '대사 입력' })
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
              title="이 컷의 스케치 지우기"
            >
              <Eraser className="h-3 w-3" />
              스케치 비우기
            </button>
          )}
          <label className="flex cursor-pointer items-center gap-1 rounded-lg bg-black/65 px-2 py-1 text-[11px] text-white hover:bg-black/80">
            <ImagePlus className="h-3 w-3" />
            이미지
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => onUpload(cut.id, e.target.files?.[0])}
            />
          </label>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <textarea
          value={cut.narrative.action}
          onChange={(e) => updateNarrative(cut.id, { action: e.target.value })}
          placeholder="장면 연출 / 지문..."
          rows={2}
          className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
        />
        <input
          value={cut.narrative.dialogue}
          onChange={(e) => updateNarrative(cut.id, { dialogue: e.target.value })}
          placeholder="대사..."
          className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
        />
        <div className="no-print mt-1 flex items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => onCopyPrompt(cut.id, idx, 'midjourney')}
            className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-zinc-200 py-1 text-[11px] text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Copy className="h-3 w-3" />
            {copiedId === `${cut.id}:midjourney` ? '복사됨!' : 'MJ 프롬프트'}
          </button>
          <button
            type="button"
            onClick={() => onCopyPrompt(cut.id, idx, 'kling_video')}
            className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-zinc-200 py-1 text-[11px] text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Copy className="h-3 w-3" />
            {copiedId === `${cut.id}:kling_video` ? '복사됨!' : 'Kling 프롬프트'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function BoardMode() {
  const { doc, selectedCutId, selectCut, addCut, reorderCuts, attachImage, showToast } = useFrameieaStore()
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  )

  const handleCopyPrompt = async (cutId: string, idx: number, target: 'midjourney' | 'kling_video') => {
    const cut = doc.cuts[idx]
    if (!cut) return
    const text = formatCutForExternalTool(cut, idx, target, { defaultAspectRatio: doc.defaultAspectRatio })
    await navigator.clipboard.writeText(text)
    setCopiedId(`${cutId}:${target}`)
    setTimeout(() => setCopiedId(null), 1500)
  }

  const handleUpload = async (cutId: string, file?: File) => {
    if (!file) return
    const url = await fileToDataUrl(file)
    attachImage(cutId, url)
    selectCut(cutId)
    showToast('이미지를 컷에 추가했습니다.')
  }

  const handleDragEnd = (event: DragEndEvent) => {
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
      <div className="flex min-h-[calc(100vh-3.5rem)] flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">아직 컷이 없습니다. 첫 번째 콘티 컷을 추가해보세요.</p>
        <button
          type="button"
          onClick={addCut}
          className="flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          <PlusSquare className="h-4 w-4" />
          첫 번째 컷 추가하기
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-8 pb-28">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={doc.cuts.map((c) => c.id)} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {doc.cuts.map((cut, idx) => (
              <SortableCutCard
                key={cut.id}
                cut={cut}
                prevSketch={idx > 0 ? doc.cuts[idx - 1]?.visuals.sketch : undefined}
                idx={idx}
                isSelected={cut.id === selectedCutId}
                copiedId={copiedId}
                onCopyPrompt={(id, i, t) => void handleCopyPrompt(id, i, t)}
                onUpload={(id, f) => void handleUpload(id, f)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  )
}
