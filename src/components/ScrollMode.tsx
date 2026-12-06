import { useRef, useState } from 'react'
import { Moon, Plus, Sun } from 'lucide-react'
import { fileToDataUrl } from '@/adapters/browserStorage'
import { getAspectRatioClass } from '@/core/presets'
import { getActiveCutVisual } from '@/core/schema'
import { CutOverlaysLayer } from '@/components/CutOverlaysLayer'
import { CutSketchCanvas } from '@/components/CutSketchCanvas'
import { StoryBeatPlaceholder } from '@/components/StoryBeatPlaceholder'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import { useT } from '@/i18n/useT'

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
  const { t, lang } = useT()
  const isDarkBg = doc.webtoonBackground === 'dark'

  const [dragGutter, setDragGutter] = useState<{ cutId: string; px: number } | null>(null)
  const gutterDragRef = useRef<{ cutId: string; startY: number; basePx: number } | null>(null)
  const defaultStripW =
    doc.defaultAspectRatio === 'webtoon' || doc.defaultAspectRatio === '9:16' ? 390 : 560
  const [stripWidth, setStripWidth] = useState<390 | 560 | 720>(defaultStripW)

  const handleDropImage = async (cutId: string, e: React.DragEvent) => {
    const file = e.dataTransfer.files?.[0]
    if (!file || !file.type.startsWith('image/')) return
    e.preventDefault()
    e.stopPropagation()
    const url = await fileToDataUrl(file)
    attachImage(cutId, url)
    selectCut(cutId)
    showToast(t('scroll.imageAdded'))
  }

  return (
    <div className="min-h-full bg-zinc-200/80 py-6 pb-28 dark:bg-zinc-950">
      <div
        style={{ width: stripWidth }}
        className="no-print mx-auto mb-4 flex max-w-[calc(100%-2rem)] items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400"
      >
        <div className="flex items-center gap-1 rounded-lg border border-zinc-300/80 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
          {([
            { w: 390 as const, label: lang === 'ko' ? '390 모바일' : '390 Mobile' },
            { w: 560 as const, label: lang === 'ko' ? '560 태블릿' : '560 Tablet' },
            { w: 720 as const, label: lang === 'ko' ? '720 와이드' : '720 Wide' },
          ]).map((opt) => (
            <button
              key={opt.w}
              type="button"
              onClick={() => setStripWidth(opt.w)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                stripWidth === opt.w
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={toggleWebtoonBg}
          className="flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        >
          {isDarkBg ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          {isDarkBg ? t('scroll.whiteBg') : t('scroll.darkBg')}
        </button>
      </div>

      <div
        style={{ width: stripWidth }}
        className={`mx-auto max-w-[calc(100%-2rem)] shadow-2xl transition-colors ${
          isDarkBg ? 'bg-zinc-950 text-zinc-100' : 'bg-white text-zinc-900'
        }`}
      >
        {doc.cuts.length === 0 && (
          <div className="flex aspect-[3/4] flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-xs text-zinc-500">{t('scroll.empty')}</p>
            <button
              type="button"
              onClick={addCut}
              className="flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('scroll.addFirstCut')}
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
            <div key={cut.id} data-cut-id={cut.id}>
              <div
                onClick={(e) => {
                  selectCut(cut.id)
                  if (tool !== 'bubble') return
                  const rect = e.currentTarget.getBoundingClientRect()
                  const x = Math.round(((e.clientX - rect.left) / rect.width) * 100)
                  const y = Math.round(((e.clientY - rect.top) / rect.height) * 100)
                  addOverlay(cut.id, { type: 'speech_bubble', x, y, text: t('scroll.newBubble') })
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
                title={t('scroll.dragGutter')}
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
                    title={t('scroll.gutterTitle', { px: gutter })}
                  />
                  <button
                    type="button"
                    onClick={() => insertCutAt(idx + 1)}
                    className="flex items-center gap-0.5 rounded-full bg-indigo-500 px-2 py-0.5 font-medium text-white hover:bg-indigo-400"
                    title={t('scroll.insertCutTitle')}
                  >
                    <Plus className="h-3 w-3" />
                    {t('scroll.insertCut')}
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
