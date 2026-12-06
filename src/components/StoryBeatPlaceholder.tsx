import { ACT_META, getActLabel } from '@/core/storyArc'
import type { StoryboardAspectRatio, StoryboardCut } from '@/types/storyboard'
import { useT } from '@/i18n/useT'

interface StoryBeatPlaceholderProps {
  cut: StoryboardCut
  index: number
  defaultAspectRatio: StoryboardAspectRatio
  compact?: boolean
  dimmed?: boolean
  darkSurface?: boolean
}

export function StoryBeatPlaceholder({
  cut,
  index,
  defaultAspectRatio,
  compact = false,
  dimmed = false,
  darkSurface,
}: StoryBeatPlaceholderProps) {
  const { t, lang } = useT()
  const act = cut.narrative.act
  const actMeta = act ? ACT_META[act] : null
  const shot = cut.direction.shotSize || 'MS'
  const angle = cut.direction.cameraAngle
  const dur = ((cut.direction.durationMs ?? 2500) / 1000).toFixed(1)
  const ratio = cut.direction.aspectRatio ?? defaultAspectRatio
  const hasAction = Boolean(cut.narrative.action.trim())

  const surfaceCls =
    darkSurface === true
      ? 'bg-zinc-900 text-zinc-100'
      : darkSurface === false
        ? 'bg-gradient-to-br from-zinc-50 via-white to-zinc-100 text-zinc-800'
        : 'bg-gradient-to-br from-zinc-50 via-white to-zinc-100/80 text-zinc-800 dark:from-zinc-900 dark:via-zinc-950 dark:to-zinc-900 dark:text-zinc-100'

  return (
    <div
      className={`flex h-full w-full flex-col justify-between transition ${
        compact ? 'p-3' : 'p-5'
      } ${surfaceCls} ${dimmed ? 'opacity-25' : 'opacity-100'}`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="font-mono font-bold text-zinc-400">
            #{String(index + 1).padStart(2, '0')}
          </span>
          {actMeta && act && (
            <span
              className={`shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 font-semibold ${actMeta.badgeClass}`}
            >
              {getActLabel(act, lang)}
            </span>
          )}
        </div>
        <span className="truncate font-mono text-zinc-400">
          {shot}
          {angle ? ` · ${angle}` : ''} · {ratio} · {dur}s
        </span>
      </div>

      <div className="my-auto flex flex-col items-center justify-center px-2 text-center">
        {hasAction ? (
          <p
            className={`font-medium leading-relaxed ${
              compact ? 'line-clamp-3 text-xs' : 'line-clamp-5 text-sm'
            }`}
          >
            {cut.narrative.action}
          </p>
        ) : (
          <p className="text-[11px] leading-relaxed text-zinc-400">
            {t('placeholder.tagline')}
          </p>
        )}
        {cut.narrative.sfx && (
          <span className="mt-2 rounded-md border border-zinc-200 bg-white/70 px-2 py-0.5 text-[10px] font-semibold italic text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-300">
            SFX: {cut.narrative.sfx}
          </span>
        )}
      </div>

      <div className="h-1" />
    </div>
  )
}
