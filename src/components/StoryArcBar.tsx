import { ACT_META, computeStoryArcStats, getActLabel, STORY_ACT_ORDER } from '@/core/storyArc'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import { useT } from '@/i18n/useT'

export function StoryArcBar() {
  const { doc, selectedCutId, selectCut } = useFrameieaStore()
  const { t, lang } = useT()

  if (doc.cuts.length === 0) return null

  const stats = computeStoryArcStats(doc.cuts)
  const totalSec = (stats.totalDurationMs / 1000).toFixed(1)

  return (
    <div className="no-print flex h-9 items-center justify-between gap-4 border-b border-zinc-200 bg-zinc-50/90 px-4 text-[11px] dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 font-semibold text-zinc-500 dark:text-zinc-400">
          Story Arc
        </span>
        <div className="flex h-2.5 flex-1 items-center gap-1 overflow-hidden rounded-full bg-zinc-200/70 p-0.5 dark:bg-zinc-800">
          {doc.cuts.map((cut, idx) => {
            const act = cut.narrative.act
            const isSelected = cut.id === selectedCutId
            const actLabel = act ? getActLabel(act, lang) : t('arc.unassigned')
            const dur = ((cut.direction.durationMs ?? 2500) / 1000).toFixed(1)
            const barClass = act
              ? ACT_META[act].barClass
              : 'bg-zinc-300 hover:bg-zinc-400 dark:bg-zinc-600 dark:hover:bg-zinc-500'

            return (
              <button
                key={cut.id}
                type="button"
                onClick={() => selectCut(cut.id)}
                title={`CUT #${idx + 1} · ${actLabel} · ${dur}s`}
                className={`h-full flex-1 rounded-full transition ${barClass} ${
                  isSelected ? 'ring-2 ring-zinc-900 ring-offset-1 dark:ring-white dark:ring-offset-zinc-900' : ''
                }`}
              />
            )
          })}
        </div>
      </div>

      <div className="hidden shrink-0 items-center gap-2 sm:flex">
        <div className="flex items-center gap-1">
          {STORY_ACT_ORDER.map((act) => {
            const count = stats.actCounts[act]
            if (count === 0) return null
            const meta = ACT_META[act]
            return (
              <span
                key={act}
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${meta.badgeClass}`}
              >
                {getActLabel(act, lang)} {count}
              </span>
            )
          })}
        </div>
        <span className="font-mono text-zinc-500 dark:text-zinc-400">
          {t('arc.cutsSummary', { count: stats.totalCuts, sec: totalSec })}
        </span>
      </div>
    </div>
  )
}
