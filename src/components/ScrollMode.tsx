import { useEffect, useMemo, useRef, useState } from 'react'
import { Maximize2, Moon, Plus, ShieldAlert, Sun } from 'lucide-react'
import { isSupportedMediaFile } from '@/adapters/browserStorage'
import {
  aspectRatioHeightFactor,
  getAspectRatioClass,
  getFormatMeta,
  getVisibleOverlaysForFormat,
  projectStoryForFormat,
} from '@/core/formats'
import { AI_VIDEO_ENGINE_SPECS, inferAiVideoEngineFromFilename } from '@/core/handoff'
import { getActiveCutVisual } from '@/core/schema'
import { CutOverlaysLayer } from '@/components/CutOverlaysLayer'
import { CutSketchCanvas } from '@/components/CutSketchCanvas'
import { CutVisualMedia } from '@/components/CutVisualMedia'
import { ReviewPinsLayer } from '@/components/ReviewPinsLayer'
import { EmptyLaunchpad, StoryBeatPlaceholder } from '@/components/StoryBeatPlaceholder'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

export interface ScrollModeProps {
  onOpenScriptImport?: () => void
}

const WEBTOON_BASIS_WIDTH_PX = 800

export function ScrollMode({ onOpenScriptImport }: ScrollModeProps = {}) {
  const {
    doc,
    activeFormat,
    tool,
    toolLock,
    overlayToolType,
    selectedCutId,
    selectCut,
    setTool,
    setFocusCutId,
    insertCutAt,
    insertStampToCut,
    updateSketch,
    updateDirection,
    addOverlay,
    attachImageFile,
    toggleWebtoonBg,
    showToast,
  } = useFrameieaStore()
  const { t } = useT()
  const isDarkBg = doc.webtoonBackground === 'dark'

  const [dragGutter, setDragGutter] = useState<{ cutId: string; px: number } | null>(null)
  const gutterDragRef = useRef<{ cutId: string; startY: number; basePx: number } | null>(null)
  const [stripWidth, setStripWidth] = useState<390 | 560 | 720>(
    () => getFormatMeta(activeFormat).defaultScrollWidth,
  )
  const [showShortsHud, setShowShortsHud] = useState(true)

  useEffect(() => {
    setStripWidth(getFormatMeta(activeFormat).defaultScrollWidth)
  }, [activeFormat])

  const projection = useMemo(
    () => projectStoryForFormat(doc, activeFormat),
    [doc, activeFormat],
  )

  const handleDropImage = async (cutId: string, e: React.DragEvent) => {
    const file = e.dataTransfer.files?.[0]
    if (!file || !isSupportedMediaFile(file)) return
    e.preventDefault()
    e.stopPropagation()
    try {
      const isVideo = file.type.startsWith('video/')
      const inferredEngine = isVideo ? inferAiVideoEngineFromFilename(file.name) : null
      const inferredSpec = inferredEngine ? AI_VIDEO_ENGINE_SPECS[inferredEngine] : null
      const kind = await attachImageFile(cutId, file, {
        source: inferredSpec ? 'cloud_ai' : 'upload',
        ...(inferredEngine ? { adapterId: inferredEngine } : {}),
        ...(isVideo
          ? { label: inferredSpec ? inferredSpec.shortName : file.name.replace(/\.[^.]+$/, '') }
          : {}),
      })
      selectCut(cutId)
      showToast(t(kind === 'video' ? 'inspector.videoTakeAdded' : 'scroll.imageAdded'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('inspector.uploadError'), 'error')
    }
  }

  if (doc.cuts.length === 0) {
    return <EmptyLaunchpad onOpenScriptImport={onOpenScriptImport} />
  }

  let runningWebtoonY = 0

  return (
    <div className="min-h-full bg-zinc-200/80 py-6 pb-28 dark:bg-zinc-950">
      <div
        style={{ width: stripWidth }}
        className="no-print mx-auto mb-4 flex max-w-[calc(100%-2rem)] flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400"
      >
        <div className="flex items-center gap-1 rounded-lg border border-zinc-300/80 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
          {([
            { w: 390 as const, label: t('scroll.widthMobile') },
            { w: 560 as const, label: t('scroll.widthTablet') },
            { w: 720 as const, label: t('scroll.widthWide') },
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

        <div className="flex items-center gap-1.5">
          {activeFormat === 'shorts' && (
            <button
              type="button"
              onClick={() => setShowShortsHud((v) => !v)}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                showShortsHud
                  ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                  : 'border-zinc-300 bg-white text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {t('scroll.shortsSafeToggle')}
            </button>
          )}
          <button
            type="button"
            onClick={toggleWebtoonBg}
            className="flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            {isDarkBg ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {isDarkBg ? t('scroll.whiteBg') : t('scroll.darkBg')}
          </button>
        </div>
      </div>

      <div
        style={{ width: stripWidth }}
        className={`mx-auto max-w-[calc(100%-2rem)] shadow-2xl transition-colors ${
          isDarkBg ? 'bg-zinc-950 text-zinc-100' : 'bg-white text-zinc-900'
        }`}
      >
        {doc.cuts.map((cut, idx) => {
          const visual = getActiveCutVisual(cut)
          const projected = projection.cuts[idx]
          const savedGutter = projected?.effectiveGutterPx ?? cut.direction.gutterAfterPx ?? doc.defaultGutterPx ?? 56
          const gutter = dragGutter?.cutId === cut.id ? dragGutter.px : savedGutter
          const ratio = projected?.effectiveAspectRatio ?? cut.direction.aspectRatio ?? doc.defaultAspectRatio
          const isSelected = cut.id === selectedCutId
          const prevSketch = idx > 0 ? doc.cuts[idx - 1]?.visuals.sketch : undefined

          const panelHeight800 = Math.round(WEBTOON_BASIS_WIDTH_PX * aspectRatioHeightFactor(ratio))
          const panelTop800 = runningWebtoonY
          const panelBottom800 = panelTop800 + panelHeight800
          runningWebtoonY = panelBottom800 + savedGutter

          const panelSeams =
            activeFormat === 'webtoon'
              ? projection.sliceBoundariesPx.filter(
                  (seam) => seam > panelTop800 && seam <= panelBottom800,
                )
              : []
          const gutterSeams =
            activeFormat === 'webtoon'
              ? projection.sliceBoundariesPx.filter(
                  (seam) => seam > panelBottom800 && seam <= panelBottom800 + savedGutter,
                )
              : []

          return (
            <div key={cut.id} data-cut-id={cut.id}>
              <div
                onClick={(e) => {
                  selectCut(cut.id)
                  if (tool === 'bubble') {
                    const rect = e.currentTarget.getBoundingClientRect()
                    const x = Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100)
                    const y = Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 100)
                    const defaultText =
                      overlayToolType === 'speech_bubble'
                        ? t('scroll.newBubble')
                        : overlayToolType === 'arrow'
                          ? t('overlayType.note')
                          : t(`overlayType.${overlayToolType}`)
                    addOverlay(cut.id, { type: overlayToolType, x, y, text: defaultText })
                    if (!toolLock) setTool('select')
                    return
                  }
                  if (tool === 'stamp') {
                    insertStampToCut(cut.id, 'bust')
                    showToast(t('toolbar.stampAdded', { label: t('stamp.bust') }))
                    if (!toolLock) setTool('select')
                  }
                }}
                onDoubleClick={() => {
                  if (tool !== 'select') return
                  selectCut(cut.id)
                  setFocusCutId(cut.id)
                }}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes('Files')) e.preventDefault()
                }}
                onDrop={(e) => void handleDropImage(cut.id, e)}
                className={`group relative w-full overflow-hidden border-y transition ${getAspectRatioClass(
                  ratio,
                )} ${
                  isSelected ? 'border-indigo-500 ring-2 ring-indigo-500/30' : 'border-zinc-200/30'
                }`}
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
                    projectedAspectRatio={ratio}
                    projectedDurationMs={projected?.effectiveDurationMs}
                    slideBadge={projected?.slideBadge}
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

                <CutOverlaysLayer
                  cutId={cut.id}
                  overlays={getVisibleOverlaysForFormat(cut, activeFormat)}
                />

                <ReviewPinsLayer cutId={cut.id} />

                {/* SNS 1/N Slide Badge */}
                {activeFormat === 'sns' && projected?.slideBadge && (
                  <span className="no-print pointer-events-none absolute left-2.5 top-2.5 z-20 rounded-md bg-indigo-600/85 px-2 py-0.5 font-mono text-[11px] font-semibold text-white shadow">
                    {t('scroll.slideBadge', { badge: projected.slideBadge })}
                  </span>
                )}

                {/* Shorts HUD Safe-Zone Preview Overlay */}
                {activeFormat === 'shorts' && showShortsHud && (
                  <div className="no-print pointer-events-none absolute inset-0 z-10">
                    <div className="absolute bottom-[6%] left-[4%] h-[22%] w-[72%] rounded-xl border border-dashed border-rose-500/70 bg-rose-500/10" />
                    <div className="absolute bottom-[18%] right-[3%] h-[42%] w-[16%] rounded-xl border border-dashed border-rose-500/70 bg-rose-500/10" />
                  </div>
                )}

                {/* Webtoon 1280px Slice Seam Indicators inside Panel */}
                {panelSeams.map((seam) => {
                  const pct = ((seam - panelTop800) / Math.max(1, panelHeight800)) * 100
                  const seamNum = Math.round(seam / 1280)
                  return (
                    <div
                      key={seam}
                      style={{ top: `${pct}%` }}
                      className="no-print pointer-events-none absolute inset-x-0 z-20 flex items-center border-t-2 border-dashed border-amber-500"
                    >
                      <span className="ml-2 -translate-y-1/2 rounded bg-amber-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white shadow">
                        {t('scroll.sliceSeam', { num: seamNum })}
                      </span>
                    </div>
                  )
                })}

                {/* Quick Focus Stage button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    selectCut(cut.id)
                    setFocusCutId(cut.id)
                  }}
                  title={t('board.focusStage')}
                  aria-label={t('board.focusStage')}
                  className="tap reveal-on-hover no-print absolute right-2 top-2 z-20 rounded-lg bg-black/65 p-1.5 text-white hover:bg-indigo-600"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Draggable Cut Gutter */}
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
                onPointerCancel={() => {
                  gutterDragRef.current = null
                  setDragGutter(null)
                }}
                className={`no-print group relative flex cursor-ns-resize select-none items-center justify-center gap-2 border-y transition ${
                  dragGutter?.cutId === cut.id
                    ? 'border-dashed border-indigo-500 bg-indigo-500/10'
                    : 'border-transparent hover:border-dashed hover:border-indigo-300/60'
                }`}
              >
                {gutterSeams.map((seam) => {
                  const pct = ((seam - panelBottom800) / Math.max(1, savedGutter)) * 100
                  const seamNum = Math.round(seam / 1280)
                  return (
                    <div
                      key={seam}
                      style={{ top: `${Math.max(4, Math.min(96, pct))}%` }}
                      className="pointer-events-none absolute inset-x-0 flex items-center border-t border-dashed border-amber-500/80"
                    >
                      <span className="ml-2 -translate-y-1/2 rounded bg-amber-500/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                        {t('scroll.sliceSeam', { num: seamNum })}
                      </span>
                    </div>
                  )
                })}

                <div
                  className={`flex items-center gap-2 rounded-full bg-zinc-900/85 px-2.5 py-1 text-[11px] text-white shadow dark:bg-zinc-800 ${
                    dragGutter?.cutId === cut.id ? '' : 'reveal-on-hover'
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
                    aria-label={t('scroll.gutterTitle', { px: gutter })}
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
