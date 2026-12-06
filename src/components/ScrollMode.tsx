import { useRef, useState } from 'react'
import { Moon, Plus, Sun } from 'lucide-react'
import { fileToDataUrl } from '@/adapters/browserStorage'
import { getAspectRatioClass } from '@/core/presets'
import { getActiveCutVisual } from '@/core/schema'
import { CutOverlaysLayer } from '@/components/CutOverlaysLayer'
import { CutSketchCanvas } from '@/components/CutSketchCanvas'
import { StoryBeatPlaceholder } from '@/components/StoryBeatPlaceholder'
import { useFrameieaStore } from '@/store/useFrameieaStore'

export function ScrollMode() {
  const {
    doc,
    tool,
    toolLock,
    selectedCutId,
    selectCut,
    setTool,
    addCut,
    insertCutAt,
    updateSketch,
    updateDirection,
    addOverlay,
    attachImage,
    toggleWebtoonBg,
    showToast,
  } = useFrameieaStore()
  const isDarkBg = doc.webtoonBackground === 'dark'

  const [dragGutter, setDragGutter] = useState<{ cutId: string; px: number } | null>(null)
  const gutterDragRef = useRef<{ cutId: string; startY: number; basePx: number } | null>(null)

  const handleDropImage = async (cutId: string, e: React.DragEvent) => {
    const file = e.dataTransfer.files?.[0]
    if (!file || !file.type.startsWith('image/')) return
    e.preventDefault()
    e.stopPropagation()
    const url = await fileToDataUrl(file)
    attachImage(cutId, url)
    selectCut(cutId)
    showToast('이미지를 컷에 추가했습니다.')
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-zinc-200 py-8 pb-28 dark:bg-zinc-950">
      <div className="no-print mx-auto mb-4 flex w-[390px] items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
        <span>모바일 기준 폭: 390px · {doc.cuts.length}컷</span>
        <button
          type="button"
          onClick={toggleWebtoonBg}
          className="flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        >
          {isDarkBg ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          {isDarkBg ? '화이트 배경' : '다크 배경'}
        </button>
      </div>

      <div
        className={`mx-auto w-[390px] shadow-2xl transition ${
          isDarkBg ? 'bg-zinc-950 text-zinc-100' : 'bg-white text-zinc-900'
        }`}
      >
        {doc.cuts.length === 0 && (
          <div className="flex aspect-[3/4] flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-xs text-zinc-500">아직 컷이 없습니다.</p>
            <button
              type="button"
              onClick={addCut}
              className="flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              첫 번째 컷 추가하기
            </button>
          </div>
        )}
        {doc.cuts.map((cut, idx) => {
          const visual = getActiveCutVisual(cut)
          const savedGutter = cut.direction.gutterAfterPx ?? doc.defaultGutterPx ?? 64
          const gutter = dragGutter?.cutId === cut.id ? dragGutter.px : savedGutter
          const ratio = cut.direction.aspectRatio ?? doc.defaultAspectRatio
          const isSelected = cut.id === selectedCutId
          const prevSketch = idx > 0 ? doc.cuts[idx - 1]?.visuals.sketch : undefined

          return (
            <div key={cut.id}>
              <div
                onClick={(e) => {
                  selectCut(cut.id)
                  if (tool !== 'bubble') return
                  const rect = e.currentTarget.getBoundingClientRect()
                  const x = Math.round(((e.clientX - rect.left) / rect.width) * 100)
                  const y = Math.round(((e.clientY - rect.top) / rect.height) * 100)
                  addOverlay(cut.id, { type: 'speech_bubble', x, y, text: '새 말풍선' })
                  if (!toolLock) setTool('select')
                }}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes('Files')) e.preventDefault()
                }}
                onDrop={(e) => void handleDropImage(cut.id, e)}
                className={`relative w-full overflow-hidden border-y transition ${getAspectRatioClass(
                  ratio,
                )} ${
                  isSelected ? 'border-indigo-500 ring-2 ring-indigo-500/30' : 'border-zinc-200/30'
                }`}
              >
                {visual?.url ? (
                  <img src={visual.url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <StoryBeatPlaceholder
                    cut={cut}
                    index={idx}
                    defaultAspectRatio={doc.defaultAspectRatio}
                    darkSurface={isDarkBg}
                    dimmed={Boolean(cut.visuals.sketch?.strokes.length)}
                  />
                )}
                <CutSketchCanvas
                  sketch={cut.visuals.sketch}
                  prevSketch={prevSketch}
                  aspectRatio={ratio}
                  editable={tool === 'sketch'}
                  onChange={(next) => updateSketch(cut.id, next)}
                />
                <CutOverlaysLayer cutId={cut.id} overlays={cut.visuals.overlays} />
              </div>
              <div
                style={{ height: Math.max(24, gutter) }}
                title="위아래로 드래그하여 여백 직접 조절"
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest('button, input')) return
                  e.preventDefault()
                  e.currentTarget.setPointerCapture(e.pointerId)
                  gutterDragRef.current = {
                    cutId: cut.id,
                    startY: e.clientY,
                    basePx: savedGutter,
                  }
                  setDragGutter({ cutId: cut.id, px: savedGutter })
                }}
                onPointerMove={(e) => {
                  const st = gutterDragRef.current
                  if (!st || st.cutId !== cut.id) return
                  const dy = e.clientY - st.startY
                  const raw = Math.max(0, Math.min(240, st.basePx + dy))
                  const snapped = Math.round(raw / 4) * 4
                  setDragGutter({ cutId: cut.id, px: snapped })
                }}
                onPointerUp={() => {
                  const st = gutterDragRef.current
                  if (st && st.cutId === cut.id && dragGutter?.cutId === cut.id) {
                    if (dragGutter.px !== savedGutter) {
                      updateDirection(cut.id, { gutterAfterPx: dragGutter.px })
                    }
                  }
                  gutterDragRef.current = null
                  setDragGutter(null)
                }}
                className={`no-print group relative flex cursor-ns-resize select-none items-center justify-center gap-2 border-y transition ${
                  dragGutter?.cutId === cut.id
                    ? 'border-dashed border-indigo-500 bg-indigo-500/10'
                    : 'border-transparent hover:border-dashed hover:border-indigo-300/60'
                }`}
              >
                <div
                  className={`flex items-center gap-2 rounded-full bg-zinc-900/85 px-2.5 py-1 text-[10px] text-white shadow transition dark:bg-zinc-800 ${
                    dragGutter?.cutId === cut.id
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100'
                  }`}
                >
                  <span className="w-8 text-center font-mono">{gutter}px</span>
                  <input
                    type="range"
                    min={0}
                    max={240}
                    step={8}
                    value={gutter}
                    onChange={(e) => updateDirection(cut.id, { gutterAfterPx: Number(e.target.value) })}
                    className="w-24 accent-indigo-400"
                    title={`컷 여백 ${gutter}px`}
                  />
                  <button
                    type="button"
                    onClick={() => insertCutAt(idx + 1)}
                    className="flex items-center gap-0.5 rounded-full bg-indigo-500 px-2 py-0.5 font-medium text-white hover:bg-indigo-400"
                    title="여기에 새 컷 삽입"
                  >
                    <Plus className="h-3 w-3" />
                    컷 삽입
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
