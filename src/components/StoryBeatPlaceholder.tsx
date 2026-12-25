import { FileText, PlusSquare, Sparkles } from 'lucide-react'
import { getFormatDisplay, getFormatMeta } from '@/core/formats'
import { ACT_META, getActLabel } from '@/core/storyArc'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import type { StoryboardAspectRatio, StoryboardCut } from '@/types/storyboard'

interface StoryBeatPlaceholderProps {
  cut: StoryboardCut
  index: number
  defaultAspectRatio: StoryboardAspectRatio
  compact?: boolean
  minimal?: boolean
  dimmed?: boolean
  darkSurface?: boolean
  projectedAspectRatio?: StoryboardAspectRatio
  projectedDurationMs?: number
  slideBadge?: string
}

export function StoryBeatPlaceholder({
  cut,
  index,
  defaultAspectRatio,
  compact = false,
  minimal = false,
  dimmed = false,
  darkSurface,
  projectedAspectRatio,
  projectedDurationMs,
  slideBadge,
}: StoryBeatPlaceholderProps) {
  const { t, lang } = useT()
  const act = cut.narrative.act
  const actMeta = act ? ACT_META[act] : null
  const shot = cut.direction.shotSize || 'MS'
  const angle = cut.direction.cameraAngle
  const dur = ((projectedDurationMs ?? cut.direction.durationMs ?? 2500) / 1000).toFixed(1)
  const ratio = projectedAspectRatio ?? cut.direction.aspectRatio ?? defaultAspectRatio
  const hasAction = Boolean(cut.narrative.action.trim())
  const hasDialogue = Boolean(cut.narrative.dialogue.trim())
  const hasNarration = Boolean(cut.narrative.narration.trim())

  const surfaceCls =
    darkSurface === true
      ? 'bg-zinc-900 text-zinc-100'
      : darkSurface === false
        ? 'bg-gradient-to-br from-zinc-50 via-white to-zinc-100 text-zinc-800'
        : 'bg-gradient-to-br from-zinc-50 via-white to-zinc-100/80 text-zinc-800 dark:from-zinc-900 dark:via-zinc-950 dark:to-zinc-900 dark:text-zinc-100'

  return (
    <div
      className={`flex h-full w-full flex-col justify-between overflow-hidden transition ${
        compact ? 'p-2.5' : 'p-4 sm:p-5'
      } ${surfaceCls} ${dimmed ? 'opacity-25' : 'opacity-100'}`}
    >
      <div className="flex items-center justify-between gap-1.5 text-[10px]">
        <div className="flex min-w-0 shrink-0 items-center gap-1">
          <span className="font-mono font-bold text-zinc-500 dark:text-zinc-400">
            #{String(index + 1).padStart(2, '0')}
          </span>
          {actMeta && act && (
            <span
              className={`shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 font-semibold ${actMeta.badgeClass}`}
            >
              {getActLabel(act, lang)}
            </span>
          )}
          {slideBadge && (
            <span className="shrink-0 rounded-full bg-indigo-500/15 px-1.5 py-0.5 font-mono font-semibold text-indigo-600 dark:text-indigo-300">
              {slideBadge}
            </span>
          )}
        </div>
        <span className="truncate font-mono text-zinc-500 dark:text-zinc-400">
          {shot}
          {angle ? ` · ${angle}` : ''} · {ratio} · {dur}s
        </span>
      </div>

      {minimal ? (
        <div className="my-auto flex flex-col items-center justify-center px-2 text-center">
          {!dimmed && cut.visuals.overlays.length === 0 && (
            <span className="text-[11px] text-zinc-400/80 dark:text-zinc-500">
              {t('placeholder.minimalHint')}
            </span>
          )}
        </div>
      ) : (
        <div className="my-auto flex flex-col items-center justify-center gap-1.5 px-1.5 text-center">
          {hasAction ? (
            <p
              className={`font-medium leading-relaxed ${
                compact ? 'line-clamp-3 text-[11px]' : 'line-clamp-4 text-xs sm:text-sm'
              }`}
            >
              {cut.narrative.action}
            </p>
          ) : (
            <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              {t('placeholder.tagline')}
            </p>
          )}

          {!compact && hasDialogue && (
            <p className="line-clamp-2 max-w-[90%] rounded-lg bg-zinc-200/60 px-2.5 py-1 text-[11px] font-semibold text-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-100">
              “{cut.narrative.dialogue}”
            </p>
          )}

          {!compact && hasNarration && (
            <p className="line-clamp-2 max-w-[90%] text-[11px] italic text-indigo-600 dark:text-indigo-300">
              {cut.narrative.narration}
            </p>
          )}

          {cut.narrative.sfx && (
            <span className="rounded-md border border-zinc-200 bg-white/70 px-2 py-0.5 text-[10px] font-semibold italic text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-300">
              SFX: {cut.narrative.sfx}
            </span>
          )}
        </div>
      )}

      {minimal && cut.narrative.sfx ? (
        <div className="flex justify-start">
          <span className="rounded-md border border-zinc-200/80 bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold italic text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300">
            SFX: {cut.narrative.sfx}
          </span>
        </div>
      ) : (
        <div className="h-0.5" />
      )}
    </div>
  )
}

interface EmptyLaunchpadProps {
  onOpenScriptImport?: () => void
}

export function EmptyLaunchpad({ onOpenScriptImport }: EmptyLaunchpadProps) {
  const { activeFormat, addCut, loadFormatStarter, showUndoToast } = useFrameieaStore()
  const { t, lang } = useT()
  const formatMeta = getFormatMeta(activeFormat)
  const formatDisplay = getFormatDisplay(formatMeta, lang)

  return (
    <div className="flex h-full min-h-[320px] w-full items-center justify-center p-6">
      <div
        data-testid="empty-launchpad"
        className="w-full max-w-lg rounded-3xl border border-zinc-200 bg-white/95 p-6 text-center shadow-lg dark:border-zinc-800 dark:bg-zinc-900/95 sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/10 px-3 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">
            {formatDisplay.label}
          </span>
          <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[10px] font-medium text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-400">
            {t('launchpad.privacyBadge')}
          </span>
        </div>
        <h2 className="mt-3 text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-lg">
          {t('launchpad.title')}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          {t('launchpad.subtitle')}
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:grid sm:grid-cols-3">
          <button
            type="button"
            onClick={addCut}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <PlusSquare className="h-4 w-4 shrink-0" />
            <span className="truncate">{t('launchpad.addBeat')}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenScriptImport?.()}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <FileText className="h-4 w-4 shrink-0 text-indigo-500" />
            <span className="truncate">{t('launchpad.splitScript')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              loadFormatStarter(activeFormat)
              showUndoToast(t('launchpad.starterLoaded', { format: formatDisplay.label }))
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300 dark:hover:bg-indigo-950/70"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {t('launchpad.formatStarter', { format: formatDisplay.label })}
            </span>
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-zinc-100 pt-3.5 text-[10px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          <span>{t('launchpad.loopStep1')}</span>
          <span aria-hidden="true">→</span>
          <span>{t('launchpad.loopStep2')}</span>
          <span aria-hidden="true">→</span>
          <span>{t('launchpad.loopStep3')}</span>
        </div>
      </div>
    </div>
  )
}
