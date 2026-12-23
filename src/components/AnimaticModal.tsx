import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Film,
  Mic,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Trash2,
  Video,
  Volume2,
  Wand2,
  VolumeX,
  X,
} from 'lucide-react'
import { trackEvent } from '@/adapters/analytics'
import { exportAnimaticVideo, getPreferredAnimaticContainer } from '@/adapters/browserExport'
import { CutSketchCanvas } from '@/components/CutSketchCanvas'
import { CutVisualMedia } from '@/components/CutVisualMedia'
import { StoryBeatPlaceholder } from '@/components/StoryBeatPlaceholder'
import {
  aspectRatioHeightFactor,
  computeAnimaticRhythmSummary,
  formatTimecode,
  getAspectRatioClass,
  getVisibleOverlaysForFormat,
  nudgeCutDurationMs,
  projectStoryForFormat,
} from '@/core/formats'
import { getActiveCutVisual } from '@/core/schema'
import { spaceBelongsToControl } from '@/core/keyboard'
import { ACT_META, getActLabel } from '@/core/storyArc'
import { useAssetUrl } from '@/hooks/useAssetUrl'
import { useDialog } from '@/hooks/useDialog'
import type { Lang, MessageKey } from '@/i18n'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

const TTS_LOCALE_BY_LANG: Record<Lang, string> = {
  en: 'en-US',
  ko: 'ko-KR',
  ja: 'ja-JP',
  zh: 'zh-CN',
  es: 'es-ES',
}

function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
}

interface AnimaticModalProps {
  open: boolean
  onClose: () => void
}

export function AnimaticModal({ open, onClose }: AnimaticModalProps) {
  const {
    doc,
    activeFormat,
    selectedCutId,
    setActiveCandidate,
    updateDirection,
    autoTimeCuts,
    setCutFormatOverride,
    attachAudioFile,
    removeAudioClip,
    toggleAudioTrackMute,
    showToast,
  } = useFrameieaStore()
  const { t, lang } = useT()
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [loop, setLoop] = useState(true)
  const [speed, setSpeed] = useState<0.5 | 1 | 1.5>(1)
  const [ttsEnabled, setTtsEnabled] = useState(false)
  const [clipAudioMuted, setClipAudioMuted] = useState(false)
  const [recordingPercent, setRecordingPercent] = useState<number | null>(null)
  const videoContainer = useMemo(() => getPreferredAnimaticContainer(), [])
  const canRecordVideo = videoContainer !== null
  const canSpeakTts = useMemo(() => isSpeechSynthesisSupported(), [])
  const hasAnyVideoTake = useMemo(
    () => doc.cuts.some((c) => c.visuals.candidates.some((cand) => cand.kind === 'video')),
    [doc.cuts],
  )
  const bgmAudioRef = useRef<HTMLAudioElement | null>(null)
  const cutAudioRef = useRef<HTMLAudioElement | null>(null)
  const wasOpenRef = useRef(false)
  const dialogRef = useDialog(onClose)

  const projection = useMemo(
    () => projectStoryForFormat(doc, activeFormat),
    [activeFormat, doc],
  )
  const rhythmSummary = useMemo(
    () => computeAnimaticRhythmSummary(projection),
    [projection],
  )

  const handleNudgeCurrentCutDuration = useCallback(
    (deltaMs: number) => {
      const targetCut = doc.cuts[index]
      const targetView = projection.cuts[index]
      if (!targetCut) return
      const currentMs =
        targetView?.effectiveDurationMs ??
        targetCut.direction.durationMs ??
        projection.meta.defaultDurationMs
      const nextMs = nudgeCutDurationMs(currentMs, deltaMs)
      if (nextMs === currentMs) return
      if (targetCut.formatOverrides?.[activeFormat]?.durationMs !== undefined) {
        setCutFormatOverride(targetCut.id, activeFormat, { durationMs: nextMs })
      } else {
        updateDirection(targetCut.id, { durationMs: nextMs })
      }
    },
    [
      activeFormat,
      doc.cuts,
      index,
      projection.cuts,
      projection.meta.defaultDurationMs,
      setCutFormatOverride,
      updateDirection,
    ],
  )

  const bgmTrack = useMemo(
    () => (doc.audioTracks ?? []).find((tr) => tr.role === 'music'),
    [doc.audioTracks],
  )
  const bgmClip = bgmTrack?.clips[0]
  const bgmUrl = useAssetUrl(bgmClip?.uri)

  const activeCutId = doc.cuts[index]?.id
  const cutAudioInfo = useMemo(() => {
    if (!activeCutId) return null
    for (const track of doc.audioTracks ?? []) {
      if (track.role === 'music') continue
      const found = track.clips.find((c) => c.cutId === activeCutId)
      if (found) return { track, clip: found }
    }
    return null
  }, [activeCutId, doc.audioTracks])
  const cutAudioUrl = useAssetUrl(cutAudioInfo?.clip.uri)

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const startIdx = doc.cuts.findIndex((c) => c.id === selectedCutId)
      setIndex(startIdx >= 0 ? startIdx : 0)
      setPlaying(true)
    }
    wasOpenRef.current = open
  }, [doc.cuts, open, selectedCutId])

  useEffect(() => {
    if (!open || doc.cuts.length === 0) return
    if (index >= doc.cuts.length) {
      setIndex(Math.max(0, doc.cuts.length - 1))
    }
  }, [doc.cuts.length, index, open])

  useEffect(() => {
    if (!open || !playing || doc.cuts.length === 0) return
    const view = projection.cuts[index]
    const baseMs = view?.effectiveDurationMs ?? projection.meta.defaultDurationMs
    const ms = Math.max(150, Math.round(baseMs / speed))
    const timer = setTimeout(() => {
      if (index + 1 < doc.cuts.length) {
        setIndex(index + 1)
      } else if (loop) {
        setIndex(0)
      } else {
        setPlaying(false)
      }
    }, ms)
    return () => clearTimeout(timer)
  }, [doc.cuts.length, index, loop, open, playing, projection.cuts, projection.meta.defaultDurationMs, speed])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'Space') {
        if (spaceBelongsToControl(e.target)) return
        e.preventDefault()
        setPlaying((p) => !p)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        setIndex((i) => (i + 1 < doc.cuts.length ? i + 1 : loop ? 0 : i))
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setIndex((i) => (i - 1 >= 0 ? i - 1 : loop ? Math.max(0, doc.cuts.length - 1) : 0))
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault()
        handleNudgeCurrentCutDuration(-500)
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        handleNudgeCurrentCutDuration(500)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [doc.cuts.length, handleNudgeCurrentCutDuration, loop, open])

  // Synchronize Web Speech TTS guide voice with active cut playback
  useEffect(() => {
    if (!canSpeakTts) return
    const synth = window.speechSynthesis
    synth.cancel()
    if (!open || !playing || !ttsEnabled) return
    const activeCut = doc.cuts[index]
    if (!activeCut) return
    const spoken = [activeCut.narrative.dialogue.trim(), activeCut.narrative.narration.trim()]
      .filter(Boolean)
      .join('. ')
    if (!spoken) return
    try {
      const utter = new SpeechSynthesisUtterance(spoken)
      utter.lang = TTS_LOCALE_BY_LANG[lang] ?? 'en-US'
      utter.rate = Math.max(0.5, Math.min(2, speed))
      synth.speak(utter)
    } catch {
      // Ignore speech synthesis errors on restricted platforms
    }
    return () => {
      synth.cancel()
    }
  }, [canSpeakTts, doc.cuts, index, lang, open, playing, speed, ttsEnabled])

  // Synchronize BGM track playback
  useEffect(() => {
    const el = bgmAudioRef.current
    if (!el || !bgmUrl) return
    el.muted = Boolean(bgmTrack?.muted)
    el.playbackRate = speed
    if (open && playing && !bgmTrack?.muted) {
      const targetSec = (projection.cuts[index]?.timecodeStartMs ?? 0) / 1000
      if (Math.abs(el.currentTime - targetSec) > 0.65 && Number.isFinite(el.duration) && el.duration > 0) {
        el.currentTime = targetSec % el.duration
      }
      void el.play().catch(() => {})
    } else {
      el.pause()
    }
  }, [bgmTrack?.muted, bgmUrl, index, open, playing, projection.cuts, speed])

  // Synchronize per-cut Voice/SFX clip playback on cut entry
  useEffect(() => {
    const el = cutAudioRef.current
    if (!el) return
    el.pause()
    el.currentTime = 0
    if (!open || !playing || !cutAudioUrl || cutAudioInfo?.track.muted) return
    el.playbackRate = speed
    void el.play().catch(() => {})
    return () => {
      el.pause()
    }
  }, [cutAudioInfo?.track.muted, cutAudioUrl, index, open, playing, speed])

  if (!open) return null

  const cut = doc.cuts[index]
  const projectedCut = projection.cuts[index]
  const visual = cut ? getActiveCutVisual(cut) : undefined
  const effectiveRatio = projectedCut?.effectiveAspectRatio ?? projection.meta.targetAspectRatio
  const effectiveDurationMs = projectedCut?.effectiveDurationMs ?? projection.meta.defaultDurationMs
  const isPortrait = aspectRatioHeightFactor(effectiveRatio) > 1
  const totalSec = (projection.totalDurationMs / 1000).toFixed(1)
  const formatShort = t(`format.${activeFormat}.short` as MessageKey)

  const handleScrubMs = (ms: number) => {
    if (projection.cuts.length === 0) return
    const targetIdx = projection.cuts.findIndex(
      (c, idx) =>
        (ms >= c.timecodeStartMs && ms < c.timecodeEndMs) ||
        idx === projection.cuts.length - 1,
    )
    if (targetIdx >= 0) {
      setIndex(targetIdx)
    }
  }

  const handleAttachBgm = async (file?: File) => {
    if (!file) return
    try {
      await attachAudioFile('music', file, { startMs: 0, replaceTrackClips: true, trackName: 'BGM' })
      showToast(t('animatic.bgmAttached', { name: file.name }))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('animatic.audioInvalidType'), 'error')
    }
  }

  const handleAttachCutAudio = async (file?: File) => {
    if (!file || !cut) return
    try {
      await attachAudioFile('sfx', file, {
        cutId: cut.id,
        startMs: projectedCut?.timecodeStartMs ?? 0,
        replaceTrackClips: false,
        trackName: 'Cut Audio',
      })
      showToast(t('animatic.cutAudioAttached', { name: file.name }))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('animatic.audioInvalidType'), 'error')
    }
  }

  const handleAutoTime = (e: MouseEvent<HTMLButtonElement>) => {
    // Plain click keeps hand-tuned durations; Shift+click re-times every cut.
    const force = e.shiftKey
    const res = autoTimeCuts({ force })
    const keptNote =
      res.skippedManualCount > 0 ? ` ${t('animatic.autoTimedKept', { count: res.skippedManualCount })}` : ''
    if (res.changedCount === 0) {
      showToast(
        res.skippedManualCount > 0
          ? t('animatic.autoTimedAllManual', { count: res.skippedManualCount })
          : t('animatic.autoTimedNone'),
      )
      return
    }
    trackEvent('animatic_auto_time', { cuts: res.changedCount, format: activeFormat, force })
    showToast(
      t('animatic.autoTimed', {
        count: res.changedCount,
        before: (res.totalBeforeMs / 1000).toFixed(1),
        after: (res.totalAfterMs / 1000).toFixed(1),
      }) + keptNote,
    )
  }

  const handleExportVideo = async () => {
    if (recordingPercent !== null || doc.cuts.length === 0) return
    setPlaying(false)
    setRecordingPercent(1)
    try {
      const res = await exportAnimaticVideo(doc, activeFormat, lang, (p) => {
        setRecordingPercent(p.percent)
      })
      trackEvent('export_done', { type: `animatic_${res.container}`, format: activeFormat })
      showToast(t('animatic.exportVideoDone', { ext: res.container }))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('animatic.exportUnsupported'), 'error')
    } finally {
      setRecordingPercent(null)
    }
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('topbar.animatic')}
      tabIndex={-1}
      className="dark fixed inset-0 z-50 flex flex-col bg-zinc-950/95 text-white backdrop-blur-md focus:outline-none"
    >
      {bgmUrl && <audio ref={bgmAudioRef} src={bgmUrl} loop preload="auto" className="hidden" />}
      {cutAudioUrl && <audio ref={cutAudioRef} src={cutAudioUrl} preload="auto" className="hidden" />}

      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-800 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs sm:gap-3">
          <span className="shrink-0 rounded-md bg-indigo-600 px-2 py-0.5 font-semibold">
            {t('animatic.badge')}
          </span>
          <span className="shrink-0 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
            {formatShort}
          </span>
          <span className="truncate font-semibold">{doc.title}</span>
          <span className="shrink-0 text-zinc-400">
            {t('animatic.status', {
              current: doc.cuts.length > 0 ? index + 1 : 0,
              total: doc.cuts.length,
              sec: totalSec,
            })}
          </span>
          {projectedCut && (
            <span className="hidden font-mono text-[11px] text-indigo-300 sm:inline">
              {t('animatic.timecode', {
                current: formatTimecode(projectedCut.timecodeStartMs),
                total: formatTimecode(projection.totalDurationMs),
              })}
            </span>
          )}
          {rhythmSummary.cutCount > 0 && (
            <span
              data-testid="animatic-rhythm-coach"
              className={`hidden items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium md:inline-flex ${
                rhythmSummary.hookStatus === 'warn' || !rhythmSummary.healthy
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                  : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
              }`}
            >
              {rhythmSummary.hookStatus === 'warn' || !rhythmSummary.healthy ? (
                <AlertTriangle className="h-3 w-3 shrink-0" />
              ) : (
                <CheckCircle2 className="h-3 w-3 shrink-0" />
              )}
              {rhythmSummary.hookStatus !== 'none' ? (
                <span>
                  {rhythmSummary.hookStatus === 'ok'
                    ? t('animatic.hookOk', { sec: (rhythmSummary.openingHookMs / 1000).toFixed(1) })
                    : t('animatic.hookWarn', { sec: (rhythmSummary.openingHookMs / 1000).toFixed(1) })}
                </span>
              ) : (
                <span>
                  {rhythmSummary.healthy
                    ? t('animatic.rhythmHealthy')
                    : t('animatic.rhythmWarnings', { count: rhythmSummary.warningCount })}
                </span>
              )}
              <span className="opacity-60">·</span>
              <span>
                {t('animatic.rhythmAvg', {
                  sec: (rhythmSummary.averageCutDurationMs / 1000).toFixed(1),
                })}
              </span>
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {canRecordVideo && doc.cuts.length > 0 && (
            <button
              type="button"
              disabled={recordingPercent !== null}
              onClick={() => void handleExportVideo()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:cursor-wait disabled:opacity-70"
            >
              <Video className="h-3.5 w-3.5" />
              <span>
                {recordingPercent !== null
                  ? t(videoContainer === 'mp4' ? 'animatic.renderingVideo' : 'animatic.exportingVideo', {
                      percent: recordingPercent,
                    })
                  : t('animatic.exportVideo', { ext: videoContainer ?? 'webm' })}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t('animatic.close')}
            className="tap shrink-0 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            title={t('animatic.close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Stage */}
      <div className="flex flex-1 flex-col items-center justify-center overflow-hidden p-3 sm:p-6">
        {cut ? (
          <div className="flex h-full w-full max-w-5xl flex-col items-center justify-center gap-3 sm:gap-4">
            <div className="flex h-[48vh] w-full items-center justify-center sm:h-[58vh]">
              <div
                className={`relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl ${getAspectRatioClass(
                  effectiveRatio,
                )} ${isPortrait ? 'h-full max-w-full' : 'max-h-full w-full max-w-3xl'}`}
              >
                {visual?.url ? (
                  <CutVisualMedia
                    visual={visual}
                    focalPoint={projectedCut?.focalPoint}
                    cropZoom={projectedCut?.cropZoom}
                    className="h-full w-full object-cover"
                    playback={{
                      playing,
                      speed,
                      muted: clipAudioMuted,
                      restartKey: `${cut.id}:${visual.id}`,
                    }}
                  />
                ) : (
                  <StoryBeatPlaceholder
                    cut={cut}
                    index={index}
                    defaultAspectRatio={effectiveRatio}
                    darkSurface
                    dimmed={Boolean(cut.visuals.sketch?.strokes.length)}
                  />
                )}
                <CutSketchCanvas
                  sketch={cut.visuals.sketch}
                  aspectRatio={effectiveRatio}
                  editable={false}
                  darkSurface
                  onChange={() => {}}
                />
                {getVisibleOverlaysForFormat(cut, activeFormat).map((ov) => (
                  <div
                    key={ov.id}
                    style={{ left: `${ov.x}%`, top: `${ov.y}%` }}
                    className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-pre-wrap px-3 py-1.5 text-center text-xs font-semibold shadow-md ${
                      ov.type === 'narration_box'
                        ? 'rounded-md border border-zinc-700 bg-zinc-900 text-white'
                        : ov.type === 'subtitle'
                          ? 'rounded-lg border border-white/25 bg-zinc-950/85 text-zinc-50'
                          : ov.type === 'note'
                            ? 'rounded-lg border border-amber-500 bg-amber-100 text-amber-950'
                            : 'rounded-full border-2 border-zinc-900 bg-white text-zinc-900'
                    }`}
                  >
                    {ov.text}
                  </div>
                ))}
                {projectedCut?.slideBadge && (
                  <span className="absolute right-2.5 top-2.5 rounded-full bg-black/70 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                    {projectedCut.slideBadge}
                  </span>
                )}
              </div>
            </div>

            {/* Live Multi-Take Switcher Strip (A/B compare in timeline rhythm) */}
            {cut.visuals.candidates.length > 1 && (
              <div
                data-testid="animatic-take-switcher"
                className="flex w-full max-w-xl flex-wrap items-center justify-center gap-1.5"
              >
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Film className="h-3 w-3 text-indigo-400" />
                  {t('animatic.takesLabel')}:
                </span>
                {cut.visuals.candidates.map((cand, candIdx) => {
                  const isActive =
                    (cut.visuals.activeCandidateId ?? cut.visuals.candidates[0]?.id) === cand.id
                  const tag =
                    cand.provenance?.generator ||
                    cand.label ||
                    (cand.kind === 'video' ? 'Video' : 'Image')
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => setActiveCandidate(cut.id, cand.id)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                        isActive
                          ? 'border-indigo-400 bg-indigo-600 text-white shadow-sm'
                          : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500 hover:text-white'
                      }`}
                    >
                      <span className="font-mono text-[11px]">
                        {cand.kind === 'video' ? `V${candIdx + 1}` : `T${candIdx + 1}`}
                      </span>
                      <span className="max-w-[9rem] truncate">{tag}</span>
                    </button>
                  )
                })}
              </div>
            )}

            {/* Dialogue / Subtitle / Action Strip */}
            <div className="w-full max-w-xl rounded-xl border border-zinc-800 bg-zinc-900/75 px-4 py-3 text-center">
              <div className="mb-1 flex flex-wrap items-center justify-center gap-2 text-[11px] text-zinc-400">
                {cut.narrative.act && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${ACT_META[cut.narrative.act].badgeClass}`}
                  >
                    {getActLabel(cut.narrative.act, lang)}
                  </span>
                )}
                <span>{cut.direction.shotSize || 'MS'}</span>
                {cut.direction.cameraAngle && <span>· {cut.direction.cameraAngle}</span>}
                {cut.direction.cameraMove && <span>· {cut.direction.cameraMove}</span>}
                <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700/80 bg-zinc-950/80 px-1.5 py-0.5">
                  <button
                    type="button"
                    data-testid="animatic-duration-minus"
                    onClick={() => handleNudgeCurrentCutDuration(-500)}
                    title={t('animatic.shorterCut')}
                    aria-label={t('animatic.shorterCut')}
                    className="tap rounded p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span
                    data-testid="animatic-cut-duration"
                    className="min-w-[2.4rem] font-mono text-[11px] font-semibold text-indigo-300"
                  >
                    {(effectiveDurationMs / 1000).toFixed(1)}s
                  </span>
                  <button
                    type="button"
                    data-testid="animatic-duration-plus"
                    onClick={() => handleNudgeCurrentCutDuration(500)}
                    title={t('animatic.longerCut')}
                    aria-label={t('animatic.longerCut')}
                    className="tap rounded p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </span>
                {projectedCut && (
                  <span className="font-mono text-zinc-400">
                    ({formatTimecode(projectedCut.timecodeStartMs)})
                  </span>
                )}
              </div>
              {cut.narrative.caption && (
                <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-amber-300">
                  {cut.narrative.caption}
                </p>
              )}
              {cut.narrative.dialogue && (
                <p className="text-sm font-semibold text-white">“{cut.narrative.dialogue}”</p>
              )}
              {cut.narrative.narration && (
                <p className="mt-1 text-xs text-indigo-300">{cut.narrative.narration}</p>
              )}
              {cut.narrative.action && (
                <p className="mt-1 line-clamp-2 text-xs text-zinc-400">{cut.narrative.action}</p>
              )}
              {cut.narrative.sfx && (
                <p className="mt-1 text-[11px] italic text-zinc-400">SFX: {cut.narrative.sfx}</p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-zinc-400">{t('animatic.empty')}</p>
        )}
      </div>

      {/* Controls & Timecode Scrubber */}
      <div className="border-t border-zinc-800 px-4 py-3 sm:px-6 sm:py-4">
        <div className="mx-auto flex max-w-2xl flex-col gap-2.5">
          {/* Interactive Beat Timeline Strip */}
          {projection.cuts.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1">
                {projection.cuts.map((view, i) => (
                  <button
                    key={view.cutId}
                    type="button"
                    onClick={() => setIndex(i)}
                    style={{ flexGrow: Math.max(0.6, view.effectiveDurationMs / 1000) }}
                    className="group flex h-6 min-w-[4px] basis-0 items-center"
                    title={`CUT ${i + 1} (${formatTimecode(view.timecodeStartMs)})`}
                    aria-label={`CUT ${i + 1} (${formatTimecode(view.timecodeStartMs)})`}
                    aria-current={i === index}
                  >
                    <span
                      className={`h-2 w-full rounded-full transition ${
                        i === index
                          ? 'bg-indigo-500'
                          : i < index
                            ? 'bg-indigo-900 group-hover:bg-indigo-800'
                            : 'bg-zinc-700 group-hover:bg-zinc-600'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400">
                <span className="w-12 shrink-0">
                  {formatTimecode(projectedCut?.timecodeStartMs ?? 0)}
                </span>
                <input
                  type="range"
                  aria-label={t('animatic.timecode', {
                    current: formatTimecode(projectedCut?.timecodeStartMs ?? 0),
                    total: formatTimecode(projection.totalDurationMs),
                  })}
                  min={0}
                  max={Math.max(1, projection.totalDurationMs - 1)}
                  value={projectedCut?.timecodeStartMs ?? 0}
                  onChange={(e) => handleScrubMs(Number(e.target.value))}
                  className="h-1 flex-1 cursor-pointer accent-indigo-500"
                />
                <span className="w-12 shrink-0 text-right">
                  {formatTimecode(projection.totalDurationMs)}
                </span>
              </div>
            </div>
          )}

          {/* Audio Tracks & TTS Guide Voice Strip */}
          {doc.cuts.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/90 bg-zinc-900/70 px-3 py-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                {bgmClip && bgmTrack ? (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-indigo-200">
                    <Music className="h-3 w-3 shrink-0 text-indigo-400" />
                    <span className="max-w-[9rem] truncate">{bgmClip.name || 'BGM'}</span>
                    <button
                      type="button"
                      onClick={() => toggleAudioTrackMute(bgmTrack.id)}
                      title={bgmTrack.muted ? t('animatic.unmuteTrack') : t('animatic.muteTrack')}
                      aria-label={bgmTrack.muted ? t('animatic.unmuteTrack') : t('animatic.muteTrack')}
                      className="tap rounded p-0.5 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                    >
                      {bgmTrack.muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeAudioClip(bgmClip.id)}
                      title={t('animatic.removeAudio')}
                      aria-label={t('animatic.removeAudio')}
                      className="tap rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-800/70 px-2 py-1 text-zinc-300 transition hover:border-indigo-500/60 hover:text-white">
                    <Music className="h-3 w-3 text-indigo-400" />
                    <span>{t('animatic.addBgm')}</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        e.target.value = ''
                        void handleAttachBgm(file)
                      }}
                    />
                  </label>
                )}

                {cut && (
                  cutAudioInfo ? (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-emerald-200">
                      <Mic className="h-3 w-3 shrink-0 text-emerald-400" />
                      <span className="max-w-[9rem] truncate">
                        {cutAudioInfo.clip.name || `CUT ${index + 1}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeAudioClip(cutAudioInfo.clip.id)}
                        title={t('animatic.removeAudio')}
                        aria-label={t('animatic.removeAudio')}
                        className="tap rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-red-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-800/70 px-2 py-1 text-zinc-300 transition hover:border-emerald-500/60 hover:text-white">
                      <Mic className="h-3 w-3 text-emerald-400" />
                      <span>{t('animatic.addCutAudio')}</span>
                      <input
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          e.target.value = ''
                          void handleAttachCutAudio(file)
                        }}
                      />
                    </label>
                  )
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {hasAnyVideoTake && (
                  <button
                    type="button"
                    data-testid="animatic-clip-audio-toggle"
                    onClick={() => setClipAudioMuted((m) => !m)}
                    aria-pressed={!clipAudioMuted}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                      !clipAudioMuted
                        ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40'
                        : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                    }`}
                  >
                    {clipAudioMuted ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                    <span>{t('animatic.clipAudio')}</span>
                  </button>
                )}

                {canSpeakTts && (
                  <button
                    type="button"
                    data-testid="animatic-tts-toggle"
                    onClick={() => setTtsEnabled((v) => !v)}
                    aria-pressed={ttsEnabled}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                      ttsEnabled
                        ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40'
                        : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>{t('animatic.guideVoice')}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {([0.5, 1, 1.5] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  className={`rounded-lg px-2 py-1 text-xs font-medium ${
                    speed === s ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {s}x
                </button>
              ))}
              <button
                type="button"
                data-testid="animatic-auto-time"
                onClick={handleAutoTime}
                title={t('animatic.autoTimeHint')}
                className="ml-1 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('animatic.autoTime')}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={t('animatic.prev')}
                title={t('animatic.prev')}
                onClick={() =>
                  setIndex((i) =>
                    i - 1 >= 0 ? i - 1 : loop ? Math.max(0, doc.cuts.length - 1) : 0,
                  )
                }
                className="rounded-xl p-2 text-zinc-300 hover:bg-zinc-800"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label={playing ? t('animatic.pause') : t('animatic.play')}
                title={playing ? t('animatic.pause') : t('animatic.play')}
                onClick={() => setPlaying((p) => !p)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-white hover:bg-indigo-500"
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <button
                type="button"
                aria-label={t('animatic.next')}
                title={t('animatic.next')}
                onClick={() =>
                  setIndex((i) => (i + 1 < doc.cuts.length ? i + 1 : loop ? 0 : i))
                }
                className="rounded-xl p-2 text-zinc-300 hover:bg-zinc-800"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setLoop((l) => !l)}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                loop ? 'bg-indigo-600/20 text-indigo-300' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
              {t('animatic.loop')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
