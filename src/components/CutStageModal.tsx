import { useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Download,
  Eraser,
  GitMerge,
  Grid3X3,
  ImagePlus,
  Layers,
  Maximize2,
  MessageSquarePlus,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Scissors,
  Sparkles,
  Square,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react'
import { exportCleanKeyframePng } from '@/adapters/browserExport'
import { isSupportedVideoFile } from '@/adapters/browserStorage'
import {
  aspectRatioHeightFactor,
  getAspectRatioClass,
  getFormatDisplay,
  getFormatMeta,
  getVisibleOverlaysForFormat,
  projectStoryForFormat,
} from '@/core/formats'
import {
  AI_VIDEO_ENGINE_SPECS,
  CAMERA_MOVE_OPTIONS,
  formatCutForExternalTool,
  getAiVideoEngineSpec,
  inferAiVideoEngineFromFilename,
  isAiVideoEngine,
  snapDurationForEngine,
  type ExternalHandoffTarget,
  type PromptOutputMode,
} from '@/core/handoff'
import { getActiveCutVisual } from '@/core/schema'
import { getDefaultSketchViewBox } from '@/core/sketchSvg'
import type { StoryStampId } from '@/core/stamps'
import { ACT_META, STORY_ACT_ORDER, getActLabel } from '@/core/storyArc'
import type { MessageKey } from '@/i18n'
import { useT } from '@/i18n/useT'
import { CutOverlaysLayer } from '@/components/CutOverlaysLayer'
import { CutSketchCanvas } from '@/components/CutSketchCanvas'
import { CutVisualMedia } from '@/components/CutVisualMedia'
import { StoryBeatPlaceholder } from '@/components/StoryBeatPlaceholder'
import {
  useFrameieaStore,
  type GuideMode,
  type SketchSubTool,
} from '@/store/useFrameieaStore'
import type { CutOverlayType } from '@/types/storyboard'

type StageLevel = 0 | 1 | 2 | 3

const SHOT_OPTIONS = ['EWS', 'WS', 'MS', 'CU', 'ECU']
const ANGLE_OPTIONS = ['Eye', 'High', 'Low', 'Dutch', "Bird's Eye"]
const MOVE_OPTIONS: readonly string[] = CAMERA_MOVE_OPTIONS

const STAMP_ITEMS: { id: StoryStampId; key: MessageKey; icon: typeof User }[] = [
  { id: 'bust', key: 'stamp.bust', icon: User },
  { id: 'two_shot', key: 'stamp.two_shot', icon: Users },
  { id: 'full_body', key: 'stamp.full_body', icon: Maximize2 },
  { id: 'focus_lines', key: 'stamp.focus_lines', icon: Sparkles },
]

const GUIDE_ITEMS: { id: GuideMode; key: MessageKey }[] = [
  { id: 'none', key: 'guide.none' },
  { id: 'thirds', key: 'guide.thirds' },
  { id: 'shorts_safe', key: 'guide.shorts_safe' },
  { id: 'center_cross', key: 'guide.center_cross' },
]

const SKETCH_MODES: { id: SketchSubTool; key: MessageKey; icon: typeof PenTool }[] = [
  { id: 'pen', key: 'sketch.pen', icon: PenTool },
  { id: 'arrow', key: 'sketch.arrow', icon: ArrowUpRight },
  { id: 'rect', key: 'sketch.rect', icon: Square },
  { id: 'eraser', key: 'sketch.eraser', icon: Eraser },
]

const SKETCH_COLORS = ['#18181b', '#2563eb', '#dc2626', '#16a34a']
const SKETCH_WIDTHS = [2, 4, 8]

const OVERLAY_ADD_TYPES: ('speech_bubble' | 'narration_box' | 'subtitle' | 'note')[] = [
  'speech_bubble',
  'narration_box',
  'subtitle',
  'note',
]

const AI_TARGETS: { value: ExternalHandoffTarget; label: string }[] = [
  { value: 'veo_video', label: 'Google Veo 3.1' },
  { value: 'kling_video', label: 'Kling 3.0' },
  { value: 'seedance_video', label: 'Seedance 2.5' },
  { value: 'hailuo_video', label: 'Hailuo (MiniMax)' },
  { value: 'runway_video', label: 'Runway Gen-4.5' },
  { value: 'sora_video', label: 'OpenAI Sora' },
  { value: 'midjourney', label: 'Midjourney' },
  { value: 'comfy_external', label: 'ComfyUI JSON' },
]

export function CutStageModal() {
  const {
    doc,
    activeFormat,
    preferredAiTarget,
    setPreferredAiTarget,
    focusCutId,
    setFocusCutId,
    selectCut,
    tool,
    toolLock,
    overlayToolType,
    guideMode,
    onionSkin,
    sketchTool,
    setTool,
    setGuideMode,
    setOnionSkin,
    setSketchTool,
    updateNarrative,
    updateDirection,
    updateSketch,
    updateExternalBrief,
    addOverlay,
    insertStampToCut,
    attachImageFile,
    setActiveCandidate,
    removeCandidate,
    splitCut,
    mergeWithNextCut,
    showToast,
  } = useFrameieaStore()
  const { t, lang } = useT()

  const [level, setLevel] = useState<StageLevel>(0)
  const [promptMode, setPromptMode] = useState<PromptOutputMode>('paste_ready')
  const [compareMode, setCompareMode] = useState(false)
  const [compareAId, setCompareAId] = useState('')
  const [compareBId, setCompareBId] = useState('')
  const [comparePlaying, setComparePlaying] = useState(false)
  const [compareRestartSeq, setCompareRestartSeq] = useState(0)
  const aiTarget = preferredAiTarget
  const setAiTarget = setPreferredAiTarget

  const projection = useMemo(
    () => projectStoryForFormat(doc, activeFormat),
    [doc, activeFormat],
  )

  const cutIdx = focusCutId ? doc.cuts.findIndex((c) => c.id === focusCutId) : -1
  const cut = cutIdx >= 0 ? doc.cuts[cutIdx] : undefined

  useEffect(() => {
    if (!focusCutId || !cut) return
    const isTypingTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null
      return Boolean(el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable))
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setFocusCutId(null)
        return
      }
      if (isTypingTarget(e.target)) return
      if (e.key === 'ArrowLeft' && cutIdx > 0) {
        e.preventDefault()
        const prev = doc.cuts[cutIdx - 1]
        if (prev) {
          selectCut(prev.id)
          setFocusCutId(prev.id)
        }
      } else if (e.key === 'ArrowRight' && cutIdx < doc.cuts.length - 1) {
        e.preventDefault()
        const next = doc.cuts[cutIdx + 1]
        if (next) {
          selectCut(next.id)
          setFocusCutId(next.id)
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cut, cutIdx, doc.cuts, focusCutId, selectCut, setFocusCutId])

  if (!focusCutId || !cut) return null

  const projected = projection.cuts[cutIdx]
  const effectiveRatio = projected?.effectiveAspectRatio ?? cut.direction.aspectRatio ?? doc.defaultAspectRatio
  const formatMeta = getFormatMeta(activeFormat)
  const formatDisplay = getFormatDisplay(formatMeta, lang)
  const visual = getActiveCutVisual(cut)
  const candidates = cut.visuals.candidates
  const canCompare = candidates.length >= 2
  const isComparing = compareMode && canCompare
  const compareA = candidates.find((c) => c.id === compareAId) ?? visual ?? candidates[0]
  const compareB =
    candidates.find((c) => c.id === compareBId && c.id !== compareA?.id) ??
    candidates.find((c) => c.id !== compareA?.id) ??
    candidates[1]
  const compareHasVideo = Boolean(compareA?.kind === 'video' || compareB?.kind === 'video')
  const formatTakeLabel = (cand: (typeof candidates)[number], idx: number) => {
    const code = cand.kind === 'video' ? `V${idx + 1}` : `T${idx + 1}`
    const tag = cand.provenance?.generator || cand.label
    return tag ? `${code} · ${tag}` : code
  }
  const activePromptUsed = visual?.provenance?.promptUsed || visual?.promptUsed
  const activeGenerator = visual?.provenance?.generator || visual?.label
  const activeSeed = visual?.provenance?.seed ?? visual?.seed
  const prevSketch = cutIdx > 0 ? doc.cuts[cutIdx - 1]?.visuals.sketch : undefined
  const maxStageWidthPx = Math.round(320 / aspectRatioHeightFactor(effectiveRatio))

  const effectiveDurationMs =
    projected?.effectiveDurationMs ?? cut.direction.durationMs ?? formatMeta.defaultDurationMs
  const engineSpec = getAiVideoEngineSpec(aiTarget)
  const durationSnap = isAiVideoEngine(aiTarget)
    ? snapDurationForEngine(effectiveDurationMs, aiTarget)
    : null

  const aiPromptPreview = formatCutForExternalTool(cut, cutIdx, aiTarget, {
    defaultAspectRatio: doc.defaultAspectRatio,
    styleBible: doc.styleBible,
    characterAnchors: doc.characterAnchors,
    formatId: activeFormat,
    fps: doc.fps,
    mode: isAiVideoEngine(aiTarget) ? promptMode : 'structured',
  })

  const handleUploadImage = async (file?: File) => {
    if (!file) return
    try {
      const isVideo = isSupportedVideoFile(file)
      const inferredEngine = isVideo ? inferAiVideoEngineFromFilename(file.name) : null
      const inferredSpec = inferredEngine ? AI_VIDEO_ENGINE_SPECS[inferredEngine] : null
      const kind = await attachImageFile(cut.id, file, {
        source: inferredSpec ? 'cloud_ai' : 'upload',
        ...(inferredEngine ? { adapterId: inferredEngine } : {}),
        ...(isVideo
          ? { label: inferredSpec ? inferredSpec.shortName : file.name.replace(/\.[^.]+$/, '') }
          : {}),
      })
      showToast(t(kind === 'video' ? 'inspector.videoTakeAdded' : 'inspector.takeAdded'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('inspector.uploadError'), 'error')
    }
  }

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(aiPromptPreview)
      const label = AI_TARGETS.find((tgt) => tgt.value === aiTarget)?.label ?? aiTarget
      showToast(t('inspector.promptCopied', { target: label }))
    } catch {
      showToast(t('inspector.clipboardError'), 'error')
    }
  }

  const handleDownloadKeyframe = async () => {
    try {
      await exportCleanKeyframePng(doc, cutIdx, activeFormat, lang)
      showToast(t('inspector.keyframeSaved'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    }
  }

  const handleAddOverlayPreset = (type: CutOverlayType) => {
    const count = cut.visuals.overlays.length
    const defaultPos =
      type === 'subtitle'
        ? { x: 50, y: 84 }
        : type === 'narration_box'
          ? { x: 50, y: 18 }
          : { x: 35 + ((count * 15) % 40), y: 28 + ((count * 14) % 44) }
    const defaultText =
      type === 'speech_bubble'
        ? t('board.defaultBubble')
        : type === 'arrow'
          ? t('overlayType.note')
          : t(`overlayType.${type}`)
    addOverlay(cut.id, { type, x: defaultPos.x, y: defaultPos.y, text: defaultText })
  }

  const inputCls =
    'w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-800'
  const selectCls =
    'w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-900'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-4"
      onClick={() => setFocusCutId(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
          <div className="flex min-w-0 items-center gap-2">
            <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
              {t('stage.title')}
            </span>
            <h2 className="text-sm font-bold">CUT {String(cutIdx + 1).padStart(2, '0')}</h2>
            <span className="hidden rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300 sm:inline">
              {formatDisplay.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {canCompare && (
              <button
                type="button"
                data-testid="stage-ab-compare-toggle"
                onClick={() => {
                  setCompareMode((v) => !v)
                  setComparePlaying(false)
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  isComparing
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                <span>{isComparing ? t('take.exitCompare') : t('take.compareAb')}</span>
              </button>
            )}
            <button
              type="button"
              disabled={cutIdx <= 0}
              onClick={() => {
                const prev = doc.cuts[cutIdx - 1]
                if (prev) {
                  selectCut(prev.id)
                  setFocusCutId(prev.id)
                }
              }}
              title={t('stage.prevCut')}
              className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 transition hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={cutIdx >= doc.cuts.length - 1}
              onClick={() => {
                const next = doc.cuts[cutIdx + 1]
                if (next) {
                  selectCut(next.id)
                  setFocusCutId(next.id)
                }
              }}
              title={t('stage.nextCut')}
              className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 transition hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setFocusCutId(null)}
              title={t('stage.close')}
              className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Stage Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[1.2fr_1fr] lg:overflow-hidden">
          {/* Left: Spacious Frame Preview (or Side-by-Side A/B Take Compare) */}
          <div className="flex flex-col items-center justify-center bg-zinc-100/80 p-4 dark:bg-zinc-900/70 sm:p-6">
            {isComparing && compareA && compareB ? (
              <div data-testid="stage-ab-compare-panel" className="flex w-full max-w-2xl flex-col gap-3">
                {compareHasVideo && (
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setComparePlaying((p) => !p)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
                    >
                      {comparePlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      <span>{comparePlaying ? t('take.syncPause') : t('take.syncPlay')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCompareRestartSeq((s) => s + 1)
                        setComparePlaying(true)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{t('take.syncRestart')}</span>
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(
                    [
                      { slot: 'A' as const, cand: compareA, setId: setCompareAId },
                      { slot: 'B' as const, cand: compareB, setId: setCompareBId },
                    ] as const
                  ).map(({ slot, cand, setId }) => {
                    const isActive = (cut.visuals.activeCandidateId ?? candidates[0]?.id) === cand.id
                    const candGen = cand.provenance?.generator || cand.label
                    const candSeed = cand.provenance?.seed ?? cand.seed
                    return (
                      <div
                        key={slot}
                        className={`flex flex-col gap-2 rounded-xl border bg-white p-2.5 shadow-sm dark:bg-zinc-950 ${
                          isActive
                            ? 'border-indigo-500 ring-2 ring-indigo-500/25'
                            : 'border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-900">
                            {slot}
                          </span>
                          <select
                            aria-label={`Take ${slot}`}
                            value={cand.id}
                            onChange={(e) => setId(e.target.value)}
                            className="min-w-0 flex-1 rounded-md border border-zinc-200 bg-white px-1.5 py-1 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900"
                          >
                            {candidates.map((opt, optIdx) => (
                              <option key={opt.id} value={opt.id}>
                                {formatTakeLabel(opt, optIdx)}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div
                          className={`relative overflow-hidden rounded-lg border border-zinc-200 bg-zinc-950 dark:border-zinc-800 ${getAspectRatioClass(
                            effectiveRatio,
                          )}`}
                        >
                          <CutVisualMedia
                            visual={cand}
                            focalPoint={projected?.focalPoint}
                            cropZoom={projected?.cropZoom}
                            className="h-full w-full object-cover"
                            previewMode={cand.kind === 'video' ? 'static' : 'static'}
                            playback={
                              cand.kind === 'video'
                                ? {
                                    playing: comparePlaying,
                                    speed: 1,
                                    muted: slot === 'B',
                                    restartKey: `${cand.id}:${compareRestartSeq}`,
                                  }
                                : undefined
                            }
                            showBadge={false}
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate text-zinc-500 dark:text-zinc-400">
                            {candGen || (cand.kind === 'video' ? 'Video' : 'Image')}
                            {typeof candSeed === 'number' ? ` · #${candSeed}` : ''}
                          </span>
                          {isActive ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              <Check className="h-3 w-3" />
                              {t('take.activeBadge')}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActiveCandidate(cut.id, cand.id)}
                              className="shrink-0 rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white transition hover:bg-indigo-500"
                            >
                              {t('take.pickActive')}
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : (
            <div
              style={{ width: '100%', maxWidth: `${maxStageWidthPx}px` }}
              onClick={(e) => {
                if (tool === 'bubble') {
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
                  insertStampToCut(cut.id, 'bust')
                  showToast(t('toolbar.stampAdded', { label: t('stamp.bust') }))
                  if (!toolLock) setTool('select')
                }
              }}
              className={`relative overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-950 ${getAspectRatioClass(
                effectiveRatio,
              )}`}
            >
              {visual?.url ? (
                <CutVisualMedia
                  visual={visual}
                  focalPoint={projected?.focalPoint}
                  cropZoom={projected?.cropZoom}
                  className="h-full w-full object-cover"
                  previewMode="controls"
                />
              ) : (
                <StoryBeatPlaceholder
                  cut={cut}
                  index={cutIdx}
                  defaultAspectRatio={doc.defaultAspectRatio}
                  projectedAspectRatio={effectiveRatio}
                  projectedDurationMs={projected?.effectiveDurationMs}
                  slideBadge={projected?.slideBadge}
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
              />
            </div>
            )}
          </div>

          {/* Right: Progressive Fidelity Panel */}
          <div className="flex min-h-0 flex-col border-t border-zinc-200 dark:border-zinc-800 lg:border-l lg:border-t-0">
            <div className="grid grid-cols-2 gap-1 border-b border-zinc-200 p-2 sm:grid-cols-4 dark:border-zinc-800">
              {([
                { id: 0 as const, key: 'stage.level0' as const },
                { id: 1 as const, key: 'stage.level1' as const },
                { id: 2 as const, key: 'stage.level2' as const },
                { id: 3 as const, key: 'stage.level3' as const },
              ]).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLevel(tab.id)}
                  className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                    level === tab.id
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900'
                  }`}
                >
                  {t(tab.key)}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 text-xs">
              {level === 0 && (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1.5 block font-semibold text-zinc-700 dark:text-zinc-200">
                      {t('inspector.storyAct')}
                    </label>
                    <div className="grid grid-cols-4 gap-1">
                      {STORY_ACT_ORDER.map((act) => {
                        const meta = ACT_META[act]
                        const active = cut.narrative.act === act
                        return (
                          <button
                            key={act}
                            type="button"
                            onClick={() => updateNarrative(cut.id, { act: active ? undefined : act })}
                            className={`rounded-lg border px-1.5 py-1 text-[11px] font-medium transition ${
                              active
                                ? `${meta.badgeClass} ${meta.borderClass}`
                                : 'border-zinc-200 text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900'
                            }`}
                          >
                            {getActLabel(act, lang)}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">
                      {t('inspector.actionLabel')}
                    </label>
                    <textarea
                      rows={3}
                      value={cut.narrative.action}
                      onChange={(e) => updateNarrative(cut.id, { action: e.target.value })}
                      placeholder={t('inspector.actionPlaceholder')}
                      className={`${inputCls} resize-none`}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">
                      {t('inspector.dialogueLabel')}
                    </label>
                    <input
                      value={cut.narrative.dialogue}
                      onChange={(e) => updateNarrative(cut.id, { dialogue: e.target.value })}
                      placeholder={t('inspector.dialoguePlaceholder')}
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">
                      {t('inspector.narrationLabel')}
                    </label>
                    <input
                      value={cut.narrative.narration}
                      onChange={(e) => updateNarrative(cut.id, { narration: e.target.value })}
                      placeholder={t('inspector.narrationPlaceholder')}
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">
                      {t('inspector.captionLabel')}
                    </label>
                    <input
                      value={cut.narrative.caption}
                      onChange={(e) => updateNarrative(cut.id, { caption: e.target.value })}
                      placeholder={t('inspector.captionPlaceholder')}
                      className={inputCls}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-zinc-500">
                        {t('inspector.sfxLabel')}
                      </label>
                      <input
                        value={cut.narrative.sfx}
                        onChange={(e) => updateNarrative(cut.id, { sfx: e.target.value })}
                        placeholder={t('inspector.sfxPlaceholder')}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-zinc-500">
                        {t('inspector.durationSec')}
                      </label>
                      <input
                        type="number"
                        min={0.3}
                        max={30}
                        step={0.5}
                        value={((cut.direction.durationMs ?? formatMeta.defaultDurationMs) / 1000).toFixed(1)}
                        onChange={(e) => {
                          const sec = Math.max(0.3, Number.parseFloat(e.target.value) || 2.5)
                          updateDirection(cut.id, { durationMs: Math.round(sec * 1000) })
                        }}
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-zinc-500">
                        {t('inspector.shotSize')}
                      </label>
                      <select
                        value={cut.direction.shotSize || 'MS'}
                        onChange={(e) => updateDirection(cut.id, { shotSize: e.target.value })}
                        className={selectCls}
                      >
                        {SHOT_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-zinc-500">
                        {t('inspector.cameraAngle')}
                      </label>
                      <select
                        value={cut.direction.cameraAngle || 'Eye'}
                        onChange={(e) => updateDirection(cut.id, { cameraAngle: e.target.value })}
                        className={selectCls}
                      >
                        {ANGLE_OPTIONS.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-zinc-500">
                        {t('inspector.cameraMove')}
                      </label>
                      <select
                        value={cut.direction.cameraMove || 'Static'}
                        onChange={(e) => updateDirection(cut.id, { cameraMove: e.target.value })}
                        className={selectCls}
                      >
                        {cut.direction.cameraMove &&
                          !MOVE_OPTIONS.includes(cut.direction.cameraMove) && (
                            <option value={cut.direction.cameraMove}>
                              {cut.direction.cameraMove}
                            </option>
                          )}
                        {MOVE_OPTIONS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => {
                        splitCut(cut.id)
                        showToast(t('inspector.splitDone'))
                      }}
                      className="flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-[11px] font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
                    >
                      <Scissors className="h-3.5 w-3.5" />
                      {t('stage.splitCut')}
                    </button>
                    <button
                      type="button"
                      disabled={cutIdx >= doc.cuts.length - 1}
                      onClick={() => {
                        mergeWithNextCut(cut.id)
                        showToast(t('inspector.mergeDone'))
                      }}
                      className="flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-[11px] font-medium hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:hover:bg-zinc-900"
                    >
                      <GitMerge className="h-3.5 w-3.5" />
                      {t('stage.mergeNext')}
                    </button>
                  </div>
                </div>
              )}

              {level === 1 && (
                <div className="space-y-4">
                  <section>
                    <h3 className="mb-2 font-semibold text-zinc-700 dark:text-zinc-200">
                      {t('stage.stampsTitle')}
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      {STAMP_ITEMS.map((st) => {
                        const Icon = st.icon
                        const label = t(st.key)
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              insertStampToCut(cut.id, st.id)
                              showToast(t('toolbar.stampAdded', { label }))
                            }}
                            className="flex items-center gap-2 rounded-xl border border-zinc-200 px-3 py-2.5 text-left text-xs font-medium transition hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-zinc-800 dark:hover:bg-indigo-950/30"
                          >
                            <Icon className="h-4 w-4 text-indigo-500" />
                            <span>{label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </section>

                  <section className="border-t border-zinc-100 pt-4 dark:border-zinc-800">
                    <h3 className="mb-2 flex items-center gap-1.5 font-semibold text-zinc-700 dark:text-zinc-200">
                      <Grid3X3 className="h-3.5 w-3.5 text-indigo-500" />
                      {t('stage.guidesTitle')}
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      {GUIDE_ITEMS.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setGuideMode(g.id)}
                          className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                            guideMode === g.id
                              ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
                              : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900'
                          }`}
                        >
                          {t(g.key)}
                        </button>
                      ))}
                    </div>
                  </section>

                  <section className="border-t border-zinc-100 pt-4 dark:border-zinc-800">
                    <h3 className="mb-2 font-semibold text-zinc-700 dark:text-zinc-200">
                      {t('inspector.shotSize')}
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {SHOT_OPTIONS.map((shot) => (
                        <button
                          key={shot}
                          type="button"
                          onClick={() => updateDirection(cut.id, { shotSize: shot })}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                            (cut.direction.shotSize || 'MS') === shot
                              ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                              : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900'
                          }`}
                        >
                          {shot}
                        </button>
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {level === 2 && (
                <div className="space-y-4">
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-zinc-700 dark:text-zinc-200">
                        {t('stage.sketchTitle')}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setTool(tool === 'sketch' ? 'select' : 'sketch')}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          tool === 'sketch'
                            ? 'bg-indigo-600 text-white'
                            : 'border border-zinc-200 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900'
                        }`}
                      >
                        <PenTool className="h-3.5 w-3.5" />
                        {t('tool.sketch')}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 p-2 dark:border-zinc-800">
                      <div className="flex items-center gap-1">
                        {SKETCH_MODES.map((m) => {
                          const Icon = m.icon
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setTool('sketch')
                                setSketchTool({ mode: m.id })
                              }}
                              title={t(m.key)}
                              className={`rounded-lg p-1.5 transition ${
                                tool === 'sketch' && sketchTool.mode === m.id
                                  ? 'bg-indigo-600 text-white'
                                  : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </button>
                          )
                        })}
                      </div>
                      <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700" />
                      <div className="flex items-center gap-1.5">
                        {SKETCH_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => {
                              setTool('sketch')
                              setSketchTool({
                                color: c,
                                mode: sketchTool.mode === 'eraser' ? 'pen' : sketchTool.mode,
                              })
                            }}
                            style={{ backgroundColor: c }}
                            title={t('toolbar.colorTitle', { color: c })}
                            className={`h-4 w-4 rounded-full border ${
                              sketchTool.color === c && sketchTool.mode !== 'eraser'
                                ? 'scale-110 border-indigo-500 ring-2 ring-indigo-500/40'
                                : 'border-zinc-300 dark:border-zinc-600'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700" />
                      <div className="flex items-center gap-1">
                        {SKETCH_WIDTHS.map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => {
                              setTool('sketch')
                              setSketchTool({ width: w })
                            }}
                            title={t('toolbar.widthTitle', { width: w })}
                            className={`flex h-6 w-6 items-center justify-center rounded-lg ${
                              sketchTool.width === w
                                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <span
                              className="rounded-full bg-current"
                              style={{ width: Math.min(12, w + 2), height: Math.min(12, w + 2) }}
                            />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOnionSkin(!onionSkin)}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                          onionSkin
                            ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
                            : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900'
                        }`}
                      >
                        <Layers className="h-3.5 w-3.5" />
                        {t('toolbar.onionTitle')}
                      </button>

                      <button
                        type="button"
                        disabled={!cut.visuals.sketch?.strokes.length}
                        onClick={() => {
                          updateSketch(cut.id, {
                            viewBox:
                              cut.visuals.sketch?.viewBox || getDefaultSketchViewBox(effectiveRatio),
                            strokes: [],
                          })
                          showToast(t('toolbar.sketchCleared'))
                        }}
                        className="flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t('stage.clearSketch')}
                      </button>
                    </div>
                  </section>

                  <section className="border-t border-zinc-100 pt-4 dark:border-zinc-800">
                    <h3 className="mb-2 font-semibold text-zinc-700 dark:text-zinc-200">
                      {t('stage.overlaysTitle')}
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      {OVERLAY_ADD_TYPES.map((ovType) => {
                        const label = t(`overlayType.${ovType}`)
                        return (
                          <button
                            key={ovType}
                            type="button"
                            onClick={() => handleAddOverlayPreset(ovType)}
                            className="flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-left text-xs font-medium hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-zinc-800 dark:hover:bg-indigo-950/30"
                          >
                            <MessageSquarePlus className="h-3.5 w-3.5 text-indigo-500" />
                            <span className="truncate">{t('stage.addOverlay', { type: label })}</span>
                          </button>
                        )
                      })}
                    </div>
                  </section>
                </div>
              )}

              {level === 3 && (
                <div className="space-y-4">
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-zinc-700 dark:text-zinc-200">
                        {t('stage.takesTitle')} ({cut.visuals.candidates.length})
                      </h3>
                      <div className="flex items-center gap-1.5">
                        {canCompare && (
                          <button
                            type="button"
                            onClick={() => {
                              setCompareMode((v) => !v)
                              setComparePlaying(false)
                            }}
                            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                              isComparing
                                ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
                                : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900'
                            }`}
                          >
                            <Columns2 className="h-3 w-3" />
                            <span>{isComparing ? t('take.exitCompare') : t('take.compareAb')}</span>
                          </button>
                        )}
                        <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
                          <ImagePlus className="h-3.5 w-3.5" />
                          {t('stage.uploadImage')}
                          <input
                            type="file"
                            accept="image/*,video/mp4,video/webm,video/quicktime"
                            className="hidden"
                            onChange={(e) => {
                              void handleUploadImage(e.target.files?.[0])
                              e.target.value = ''
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    {cut.visuals.candidates.length > 0 ? (
                      <>
                        <div className="grid grid-cols-3 gap-2">
                          {cut.visuals.candidates.map((cand, idx) => {
                            const active =
                              (cut.visuals.activeCandidateId ?? cut.visuals.candidates[0]?.id) ===
                              cand.id
                            const engineTag = cand.provenance?.generator || cand.label
                            return (
                              <div
                                key={cand.id}
                                onClick={() => setActiveCandidate(cut.id, cand.id)}
                                className={`group relative cursor-pointer overflow-hidden rounded-lg border transition ${
                                  active
                                    ? 'border-indigo-500 ring-2 ring-indigo-500/30'
                                    : 'border-zinc-200 opacity-75 hover:opacity-100 dark:border-zinc-800'
                                }`}
                              >
                                <CutVisualMedia
                                  visual={cand}
                                  className="h-16 w-full object-cover"
                                  previewMode="hover"
                                  showBadge={false}
                                />
                                <span className="absolute bottom-1 left-1 max-w-[calc(100%-0.5rem)] truncate rounded bg-black/75 px-1 font-mono text-[9px] font-semibold text-white">
                                  {cand.kind === 'video' ? `V${idx + 1}` : `T${idx + 1}`}
                                  {engineTag ? ` · ${engineTag}` : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    removeCandidate(cut.id, cand.id)
                                  }}
                                  title={t('inspector.deleteTake')}
                                  className="absolute right-1 top-1 rounded bg-black/75 p-0.5 text-white opacity-0 transition hover:bg-red-600 group-hover:opacity-100"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              </div>
                            )
                          })}
                        </div>
                        {(activeGenerator || activePromptUsed || typeof activeSeed === 'number') && (
                          <div className="space-y-1 rounded-xl border border-zinc-200 bg-zinc-50/70 p-2.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900/60">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {activeGenerator && (
                                  <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                                    {activeGenerator}
                                  </span>
                                )}
                                {typeof activeSeed === 'number' && (
                                  <span className="font-mono text-[10px] text-zinc-500">
                                    seed #{activeSeed}
                                  </span>
                                )}
                              </div>
                              {activePromptUsed && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard
                                      .writeText(activePromptUsed)
                                      .then(() => showToast(t('inspector.promptCopied', { target: activeGenerator || 'Take' })))
                                      .catch(() => {})
                                  }}
                                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                                >
                                  <Copy className="h-2.5 w-2.5" />
                                  {t('take.provenancePrompt')}
                                </button>
                              )}
                            </div>
                            {activePromptUsed && (
                              <p className="line-clamp-3 font-mono text-[10px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                                {activePromptUsed}
                              </p>
                            )}
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-[11px] text-zinc-400 dark:border-zinc-800">
                        {t('inspector.dropHint')}
                      </p>
                    )}
                  </section>

                  <section className="space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-zinc-700 dark:text-zinc-200">
                        {t('stage.aiPromptTitle')}
                      </h3>
                      {engineSpec && durationSnap && (
                        <span className="rounded bg-brand-subtle px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-brand">
                          {durationSnap.requestedSec.toFixed(1)}s → {engineSpec.shortName}{' '}
                          {durationSnap.snappedSec}s
                        </span>
                      )}
                    </div>
                    <textarea
                      rows={3}
                      value={cut.externalBrief ?? ''}
                      onChange={(e) => updateExternalBrief(cut.id, e.target.value)}
                      placeholder={t('inspector.aiBriefPlaceholder')}
                      className={`${inputCls} resize-none`}
                    />

                    <div className="flex items-center gap-1.5">
                      <select
                        value={aiTarget}
                        onChange={(e) => setAiTarget(e.target.value as ExternalHandoffTarget)}
                        className={selectCls}
                      >
                        {AI_TARGETS.map((tgt) => (
                          <option key={tgt.value} value={tgt.value}>
                            {tgt.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleCopyPrompt()}
                        className="flex shrink-0 items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                      >
                        <Copy className="h-3 w-3" />
                        {t('inspector.copy')}
                      </button>
                    </div>

                    {isAiVideoEngine(aiTarget) && (
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                          <button
                            type="button"
                            onClick={() => setPromptMode('paste_ready')}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                              promptMode === 'paste_ready'
                                ? 'bg-brand text-white'
                                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                            }`}
                          >
                            {t('export.modePasteReady')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPromptMode('structured')}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                              promptMode === 'structured'
                                ? 'bg-brand text-white'
                                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                            }`}
                          >
                            {t('export.modeStructured')}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDownloadKeyframe()}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2 py-1 text-[10px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
                        >
                          <Download className="h-3 w-3 text-brand" />
                          {t('inspector.saveKeyframe')}
                        </button>
                      </div>
                    )}

                    <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 font-mono text-[10px] leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                      {aiPromptPreview}
                    </pre>
                  </section>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
