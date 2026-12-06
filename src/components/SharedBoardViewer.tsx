import { useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  ImagePlus,
  Pause,
  Play,
  Share2,
  Sparkles,
  X,
} from 'lucide-react'
import { CutVisualMedia } from '@/components/CutVisualMedia'
import {
  formatTimecode,
  getFormatMeta,
  inferFormatFromDoc,
  projectStoryForFormat,
} from '@/core/formats'
import {
  EXTERNAL_HANDOFF_TARGETS,
  formatAllCutsForExternalTool,
  getAiVideoEngineSpec,
  isAiVideoEngine,
  type ExternalHandoffTarget,
  type PromptOutputMode,
} from '@/core/handoff'
import { getActiveCutVisual } from '@/core/schema'
import { renderSketchStroke } from '@/core/sketchSvg'
import { getActLabel } from '@/core/storyArc'
import type { MessageKey } from '@/i18n'
import { useT } from '@/i18n/useT'
import type { StoryboardDocument } from '@/types/storyboard'

export interface SharedPreviewPayload {
  doc: StoryboardDocument
  source: 'link' | 'png'
  fallbackImageFile?: File
}

interface SharedBoardViewerProps {
  payload: SharedPreviewPayload | null
  onDismiss: () => void
  onRemix: (doc: StoryboardDocument, source: 'link' | 'png') => void
  onAttachImageInstead?: (file: File) => void
  onToast: (message: string, tone?: 'info' | 'error') => void
}

const AI_TARGETS: ExternalHandoffTarget[] = EXTERNAL_HANDOFF_TARGETS

export function SharedBoardViewer({
  payload,
  onDismiss,
  onRemix,
  onAttachImageInstead,
  onToast,
}: SharedBoardViewerProps) {
  const { t, lang } = useT()
  const [tab, setTab] = useState<'cuts' | 'prompts'>('cuts')
  const [activeIdx, setActiveIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [aiTarget, setAiTarget] = useState<ExternalHandoffTarget>('veo_video')
  const [promptMode, setPromptMode] = useState<PromptOutputMode>('paste_ready')

  const doc = payload?.doc ?? null
  const formatId = useMemo(() => (doc ? inferFormatFromDoc(doc) : 'film'), [doc])
  const projection = useMemo(
    () => (doc ? projectStoryForFormat(doc, formatId) : null),
    [doc, formatId],
  )

  useEffect(() => {
    setActiveIdx(0)
    setPlaying(false)
    setTab('cuts')
  }, [payload?.doc.id])

  useEffect(() => {
    if (!payload) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onDismiss()
      } else if (e.key === 'ArrowRight' && doc && doc.cuts.length > 0) {
        setPlaying(false)
        setActiveIdx((i) => Math.min(doc.cuts.length - 1, i + 1))
      } else if (e.key === 'ArrowLeft' && doc && doc.cuts.length > 0) {
        setPlaying(false)
        setActiveIdx((i) => Math.max(0, i - 1))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [doc, onDismiss, payload])

  useEffect(() => {
    if (!playing || !doc || !projection || doc.cuts.length === 0) return
    const currentView = projection.cuts[activeIdx]
    const delay = Math.max(800, currentView?.effectiveDurationMs ?? 2500)
    const timer = window.setTimeout(() => {
      if (activeIdx >= doc.cuts.length - 1) {
        setPlaying(false)
        setActiveIdx(0)
      } else {
        setActiveIdx((i) => i + 1)
      }
    }, delay)
    return () => window.clearTimeout(timer)
  }, [activeIdx, doc, playing, projection])

  if (!payload || !doc || !projection) return null

  const formatMeta = getFormatMeta(formatId)
  const formatShort = t(`format.${formatId}.short` as MessageKey)
  const currentCut = doc.cuts[activeIdx] ?? doc.cuts[0]
  const currentView = projection.cuts[activeIdx] ?? projection.cuts[0]
  const currentVisual = currentCut ? getActiveCutVisual(currentCut) : undefined
  const engineSpec = getAiVideoEngineSpec(aiTarget)
  const compiledPrompts = formatAllCutsForExternalTool(doc, aiTarget, {
    formatId,
    mode: isAiVideoEngine(aiTarget) ? promptMode : 'structured',
  })

  const getAiTargetLabel = (target: ExternalHandoffTarget): string => {
    switch (target) {
      case 'veo_video':
        return t('export.veoLabel')
      case 'kling_video':
        return t('export.klingLabel')
      case 'seedance_video':
        return t('export.seedanceLabel')
      case 'hailuo_video':
        return t('export.hailuoLabel')
      case 'runway_video':
        return t('export.runwayLabel')
      case 'sora_video':
        return t('export.soraLabel')
      case 'midjourney':
        return t('export.mjLabel')
      case 'comfy_external':
        return t('export.comfyLabel')
      case 'generic':
      default:
        return t('export.genericLabel')
    }
  }

  const handleCopyPrompts = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(compiledPrompts)
      onToast(t('share.promptsCopied', { count: doc.cuts.length }))
    } catch {
      onToast(t('clipboard.copyFailed'), 'error')
    }
  }

  return (
    <div
      onClick={onDismiss}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300">
                {payload.source === 'png' ? (
                  <Sparkles className="h-3 w-3" />
                ) : (
                  <Share2 className="h-3 w-3" />
                )}
                {payload.source === 'png' ? t('share.pngBadge') : t('share.viewerBadge')}
              </span>
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                {formatShort} · {formatMeta.targetAspectRatio}
              </span>
              <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                {doc.cuts.length} cuts · {formatTimecode(projection.totalDurationMs)}
              </span>
            </div>
            <h2 className="truncate text-lg font-bold text-zinc-900 dark:text-zinc-100">
              {doc.title || 'Untitled Storyboard'}
            </h2>
            {doc.styleBible?.visualStyle && (
              <p className="mt-1 line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">
                <strong className="text-zinc-700 dark:text-zinc-300">Style Bible:</strong>{' '}
                {doc.styleBible.visualStyle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label={t('share.dismissBtn')}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-Toolbar: Tabs + Animatic Playback */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50/80 px-5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('cuts')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'cuts'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              {t('share.allCutsTab', { count: doc.cuts.length })}
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false)
                setTab('prompts')
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'prompts'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {t('share.promptsTab')}
            </button>
          </div>

          {tab === 'cuts' && doc.cuts.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPlaying(false)
                  setActiveIdx((i) => Math.max(0, i - 1))
                }}
                disabled={activeIdx <= 0}
                className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-600 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                aria-label="Previous cut"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[54px] text-center font-mono text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                {activeIdx + 1} / {doc.cuts.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false)
                  setActiveIdx((i) => Math.min(doc.cuts.length - 1, i + 1))
                }}
                disabled={activeIdx >= doc.cuts.length - 1}
                className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-600 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                aria-label="Next cut"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className={`ml-1 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  playing
                    ? 'bg-rose-600 text-white hover:bg-rose-500'
                    : 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200'
                }`}
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? t('share.stopAnimatic') : t('share.playAnimatic')}
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {tab === 'cuts' && currentCut && (
            <div className="space-y-4">
              {/* Featured Active Cut Stage */}
              <div className="grid grid-cols-1 gap-4 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 md:grid-cols-5">
                <div className="relative flex min-h-[200px] items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950 md:col-span-3">
                  {currentVisual ? (
                    <CutVisualMedia
                      visual={currentVisual}
                      alt={`Cut ${activeIdx + 1}`}
                      className="max-h-64 w-full rounded-lg object-contain"
                      playback={playing ? { playing: true } : undefined}
                      previewMode="controls"
                    />
                  ) : currentCut.visuals.sketch?.strokes.length ? (
                    <svg
                      viewBox={currentCut.visuals.sketch.viewBox || '0 0 800 600'}
                      className="max-h-64 w-full"
                    >
                      {currentCut.visuals.sketch.strokes.map((stroke) => {
                        const rendered = renderSketchStroke(stroke)
                        if (!rendered) return null
                        return rendered.isFilledPolygon ? (
                          <path key={rendered.id} d={rendered.d} fill={rendered.color} />
                        ) : (
                          <path
                            key={rendered.id}
                            d={rendered.d}
                            fill="none"
                            stroke={rendered.color}
                            strokeWidth={rendered.strokeWidth}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )
                      })}
                    </svg>
                  ) : (
                    <div className="max-w-md space-y-2 text-center">
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300">
                        CUT #{activeIdx + 1}
                        {currentCut.direction.shotSize ? ` · ${currentCut.direction.shotSize}` : ''}
                        {currentCut.direction.cameraMove
                          ? ` · ${currentCut.direction.cameraMove}`
                          : ''}
                      </div>
                      <p className="text-sm font-medium leading-relaxed text-zinc-800 dark:text-zinc-100">
                        {currentCut.narrative.action ||
                          currentCut.narrative.dialogue ||
                          currentCut.narrative.narration ||
                          '—'}
                      </p>
                      {currentCut.narrative.dialogue && (
                        <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs italic text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                          “{currentCut.narrative.dialogue}”
                        </p>
                      )}
                    </div>
                  )}

                  {playing && (
                    <div className="absolute right-2.5 top-2.5 rounded-full bg-rose-600/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      LIVE
                    </div>
                  )}
                </div>

                {/* Cut Script & Direction Breakdown */}
                <div className="flex flex-col justify-between space-y-2.5 text-xs md:col-span-2">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        CUT #{activeIdx + 1}
                      </span>
                      {currentCut.narrative.act && (
                        <span className="rounded bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                          {getActLabel(currentCut.narrative.act, lang)}
                        </span>
                      )}
                      <span className="font-mono text-[11px] text-zinc-500">
                        {((currentView?.effectiveDurationMs ?? 2500) / 1000).toFixed(1)}s
                      </span>
                    </div>

                    {currentCut.narrative.action && (
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          Action
                        </div>
                        <p className="mt-0.5 leading-relaxed text-zinc-800 dark:text-zinc-200">
                          {currentCut.narrative.action}
                        </p>
                      </div>
                    )}

                    {currentCut.narrative.dialogue && (
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          Dialogue
                        </div>
                        <p className="mt-0.5 font-medium text-zinc-900 dark:text-zinc-100">
                          “{currentCut.narrative.dialogue}”
                        </p>
                      </div>
                    )}

                    {currentCut.narrative.narration && (
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          Narration
                        </div>
                        <p className="mt-0.5 text-zinc-700 dark:text-zinc-300">
                          {currentCut.narrative.narration}
                        </p>
                      </div>
                    )}

                    {currentCut.narrative.sfx && (
                      <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                        SFX: {currentCut.narrative.sfx}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 border-t border-zinc-200/80 pt-2 font-mono text-[10px] text-zinc-500 dark:border-zinc-800">
                    {currentCut.direction.shotSize && <span>{currentCut.direction.shotSize}</span>}
                    {currentCut.direction.cameraAngle && (
                      <span>· {currentCut.direction.cameraAngle}</span>
                    )}
                    {currentCut.direction.cameraMove && (
                      <span>· {currentCut.direction.cameraMove}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Full Storyboard Filmstrip Grid */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {doc.cuts.map((cut, idx) => {
                  const selected = idx === activeIdx
                  const view = projection.cuts[idx]
                  return (
                    <button
                      key={cut.id}
                      type="button"
                      onClick={() => {
                        setPlaying(false)
                        setActiveIdx(idx)
                      }}
                      className={`flex flex-col rounded-xl border p-3 text-left transition ${
                        selected
                          ? 'border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500/40 dark:bg-indigo-950/30'
                          : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/60 dark:hover:border-zinc-700'
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          CUT #{idx + 1}
                          {cut.direction.shotSize ? ` · ${cut.direction.shotSize}` : ''}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-400">
                          {((view?.effectiveDurationMs ?? 2500) / 1000).toFixed(1)}s
                        </span>
                      </div>
                      <p className="line-clamp-2 text-xs text-zinc-700 dark:text-zinc-200">
                        {cut.narrative.action ||
                          cut.narrative.dialogue ||
                          cut.narrative.narration ||
                          '—'}
                      </p>
                      {cut.narrative.dialogue && cut.narrative.action && (
                        <p className="mt-1 line-clamp-1 text-[11px] italic text-zinc-500 dark:text-zinc-400">
                          “{cut.narrative.dialogue}”
                        </p>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {tab === 'prompts' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {AI_TARGETS.map((target) => (
                    <button
                      key={target}
                      type="button"
                      onClick={() => setAiTarget(target)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        aiTarget === target
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:border-indigo-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
                      }`}
                    >
                      {getAiTargetLabel(target)}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyPrompts()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {t('share.copyPromptsBtn')}
                </button>
              </div>
              {engineSpec && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                    {(
                      [
                        { id: 'paste_ready' as const, label: t('export.modePasteReady') },
                        {
                          id: 'multishot' as const,
                          label: engineSpec.multiShot
                            ? t('export.modeMultiShot')
                            : t('export.modeFlfChain'),
                        },
                        { id: 'structured' as const, label: t('export.modeStructured') },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPromptMode(opt.id)}
                        className={`rounded-md px-2 py-1 text-[10px] font-semibold transition ${
                          promptMode === opt.id
                            ? 'bg-brand text-white'
                            : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                    {engineSpec.syntaxHighlight}
                  </span>
                </div>
              )}
              <pre className="max-h-[46vh] overflow-auto whitespace-pre-wrap rounded-xl border border-zinc-200 bg-zinc-50 p-4 font-mono text-xs leading-relaxed text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                {compiledPrompts}
              </pre>
            </div>
          )}
        </div>

        {/* Footer CTA Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50/90 px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-900/80">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{t('share.safeNotice')}</p>
          <div className="flex flex-wrap items-center gap-2">
            {payload.source === 'png' && payload.fallbackImageFile && onAttachImageInstead && (
              <button
                type="button"
                onClick={() => onAttachImageInstead(payload.fallbackImageFile!)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {t('share.attachImageInstead')}
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {t('share.dismissBtn')}
            </button>
            <button
              type="button"
              onClick={() => onRemix(doc, payload.source)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {t('share.remixCta')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
