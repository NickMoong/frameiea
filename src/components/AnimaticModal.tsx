import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, Repeat, X } from 'lucide-react'
import { getAspectRatioClass } from '@/core/presets'
import { getActiveCutVisual } from '@/core/schema'
import { CutSketchCanvas } from '@/components/CutSketchCanvas'
import { StoryBeatPlaceholder } from '@/components/StoryBeatPlaceholder'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import { useT } from '@/i18n/useT'

interface AnimaticModalProps {
  open: boolean
  onClose: () => void
}

export function AnimaticModal({ open, onClose }: AnimaticModalProps) {
  const { doc, selectedCutId } = useFrameieaStore()
  const { t } = useT()
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [loop, setLoop] = useState(true)
  const [speed, setSpeed] = useState<0.5 | 1 | 1.5>(1)

  useEffect(() => {
    if (!open) return
    const startIdx = doc.cuts.findIndex((c) => c.id === selectedCutId)
    setIndex(startIdx >= 0 ? startIdx : 0)
    setPlaying(true)
  }, [doc.cuts, open, selectedCutId])

  useEffect(() => {
    if (!open || !playing || doc.cuts.length === 0) return
    const current = doc.cuts[index]
    const ms = Math.round((current?.direction.durationMs ?? 2500) / speed)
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
  }, [doc.cuts, index, loop, open, playing, speed])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.code === 'Space') {
        e.preventDefault()
        setPlaying((p) => !p)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        setIndex((i) => (i + 1 < doc.cuts.length ? i + 1 : loop ? 0 : i))
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setIndex((i) => (i - 1 >= 0 ? i - 1 : loop ? Math.max(0, doc.cuts.length - 1) : 0))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [doc.cuts.length, loop, onClose, open])

  if (!open) return null

  const cut = doc.cuts[index]
  const visual = cut ? getActiveCutVisual(cut) : undefined
  const ratio = cut?.direction.aspectRatio ?? doc.defaultAspectRatio
  const totalSec = (
    doc.cuts.reduce((acc, c) => acc + (c.direction.durationMs ?? 2500), 0) / 1000
  ).toFixed(1)

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950/95 text-white backdrop-blur-md">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-3">
        <div className="flex items-center gap-3 text-xs">
          <span className="rounded-md bg-indigo-600 px-2 py-0.5 font-semibold">ANIMATIC</span>
          <span className="font-semibold">{doc.title}</span>
          <span className="text-zinc-400">
            {t('animatic.status', {
              current: doc.cuts.length > 0 ? index + 1 : 0,
              total: doc.cuts.length,
              sec: totalSec,
            })}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          title={t('animatic.close')}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Stage */}
      <div className="flex flex-1 flex-col items-center justify-center overflow-hidden p-6">
        {cut ? (
          <div className="flex max-h-full w-full max-w-3xl flex-col items-center gap-4">
            <div
              className={`relative max-h-[60vh] w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl ${getAspectRatioClass(
                ratio,
              )}`}
            >
              {visual?.url ? (
                <img src={visual.url} alt="" className="h-full w-full object-cover" />
              ) : (
                <StoryBeatPlaceholder
                  cut={cut}
                  index={index}
                  defaultAspectRatio={doc.defaultAspectRatio}
                  darkSurface
                  dimmed={Boolean(cut.visuals.sketch?.strokes.length)}
                />
              )}
              <CutSketchCanvas
                sketch={cut.visuals.sketch}
                aspectRatio={ratio}
                editable={false}
                onChange={() => {}}
              />
              {cut.visuals.overlays.map((ov) => (
                <div
                  key={ov.id}
                  style={{ left: `${ov.x}%`, top: `${ov.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-pre-wrap px-3.5 py-2 text-center text-xs font-semibold shadow-md ${
                    ov.type === 'narration_box'
                      ? 'rounded-md bg-zinc-900 text-white'
                      : 'rounded-full border-2 border-zinc-900 bg-white text-zinc-900'
                  }`}
                >
                  {ov.text}
                </div>
              ))}
            </div>

            <div className="w-full max-w-xl rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 text-center">
              <div className="mb-1 flex items-center justify-center gap-2 text-[11px] text-zinc-400">
                <span>{cut.direction.shotSize || 'MS'}</span>
                {cut.direction.cameraAngle && <span>· {cut.direction.cameraAngle}</span>}
                {cut.direction.cameraMove && <span>· {cut.direction.cameraMove}</span>}
                <span>· {((cut.direction.durationMs ?? 2500) / 1000).toFixed(1)}s</span>
              </div>
              {cut.narrative.dialogue && (
                <p className="text-sm font-semibold text-white">“{cut.narrative.dialogue}”</p>
              )}
              {cut.narrative.narration && (
                <p className="mt-1 text-xs text-indigo-300">{cut.narrative.narration}</p>
              )}
              {cut.narrative.action && (
                <p className="mt-1 text-xs text-zinc-400">{cut.narrative.action}</p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-zinc-400">{t('animatic.empty')}</p>
        )}
      </div>

      {/* Controls */}
      <div className="border-t border-zinc-800 px-6 py-4">
        <div className="mx-auto flex max-w-2xl flex-col gap-3">
          <div className="flex items-center gap-1">
            {doc.cuts.map((c, i) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setIndex(i)}
                className={`h-1.5 flex-1 rounded-full transition ${
                  i === index
                    ? 'bg-indigo-500'
                    : i < index
                      ? 'bg-indigo-900'
                      : 'bg-zinc-800 hover:bg-zinc-700'
                }`}
                title={`CUT ${i + 1}`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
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
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setIndex((i) => (i - 1 >= 0 ? i - 1 : loop ? Math.max(0, doc.cuts.length - 1) : 0))
                }
                className="rounded-xl p-2 text-zinc-300 hover:bg-zinc-800"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-white hover:bg-indigo-500"
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <button
                type="button"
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
