import { formatTimecode, projectStoryForFormat } from '@/core/formats'
import { ACT_META, computeStoryArcStats, getActLabel, STORY_ACT_ORDER } from '@/core/storyArc'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import type { StoryboardAct } from '@/types/storyboard'

const ACT_CYCLE: (StoryboardAct | undefined)[] = [
  undefined,
  'intro',
  'event',
  'tension',
  'climax',
]

export function StoryArcBar() {
  const { doc, activeFormat, selectedCutId, selectCut, updateNarrative } = useFrameieaStore()
  const { t, lang } = useT()

  if (doc.cuts.length === 0) return null

  const projection = projectStoryForFormat(doc, activeFormat)
  const stats = computeStoryArcStats(doc.cuts, projection.meta.defaultDurationMs)
  const totalSec = (projection.totalDurationMs / 1000).toFixed(1)
  const timecode = formatTimecode(projection.totalDurationMs)

  const cycleCutAct = (cutId: string, currentAct?: StoryboardAct) => {
    const idx = ACT_CYCLE.indexOf(currentAct)
    const nextAct = ACT_CYCLE[(idx + 1) % ACT_CYCLE.length]
    updateNarrative(cutId, { act: nextAct })
  }

  const selectedCut = doc.cuts.find((c) => c.id === selectedCutId)

  return (
    <div className="no-print flex h-9 shrink-0 items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50/90 px-3 text-[11px] dark:border-zinc-800 dark:bg-zinc-900/60 sm:px-4">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 font-semibold text-zinc-500 dark:text-zinc-400">
          {t('arc.title')}
        </span>

        <div className="flex h-2.5 min-w-0 flex-1 items-center gap-1 overflow-hidden rounded-full bg-zinc-200/70 p-0.5 dark:bg-zinc-800">
          {doc.cuts.map((cut, idx) => {
            const view = projection.cuts[idx]
            const effectiveDurationMs = view?.effectiveDurationMs ?? projection.meta.defaultDurationMs
            const act = cut.narrative.act
            const isSelected = cut.id === selectedCutId
            const actLabel = act ? getActLabel(act, lang) : t('arc.unassigned')
            const dur = (effectiveDurationMs / 1000).toFixed(1)
            const barClass = act
              ? ACT_META[act].barClass
              : 'bg-zinc-300 hover:bg-zinc-400 dark:bg-zinc-600 dark:hover:bg-zinc-500'

            return (
              <button
                key={cut.id}
                type="button"
                onClick={(e) => {
                  if (e.altKey) {
                    cycleCutAct(cut.id, act)
                  } else {
                    selectCut(cut.id)
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  cycleCutAct(cut.id, act)
                }}
                style={{
                  flexGrow: Math.max(0.6, effectiveDurationMs / 1000),
                  flexBasis: 0,
                  minWidth: '6px',
                }}
                title={`CUT #${idx + 1} · ${actLabel} · ${dur}s (${t('arc.cycleActHint')})`}
                aria-label={`CUT #${idx + 1} · ${actLabel} · ${dur}s`}
                className={`h-full rounded-full transition ${barClass} ${
                  isSelected
                    ? 'ring-2 ring-zinc-900 ring-offset-1 dark:ring-white dark:ring-offset-zinc-900'
                    : ''
                }`}
              />
            )
          })}
        </div>

        {selectedCut && (
          <button
            type="button"
            onClick={() => cycleCutAct(selectedCut.id, selectedCut.narrative.act)}
            title={t('arc.cycleActHint')}
            className={`hidden shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-medium transition md:inline-flex ${
              selectedCut.narrative.act
                ? ACT_META[selectedCut.narrative.act].badgeClass
                : 'bg-zinc-200/80 text-zinc-600 hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            {selectedCut.narrative.act
              ? getActLabel(selectedCut.narrative.act, lang)
              : t('arc.unassigned')}
          </button>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div className="hidden items-center gap-1 md:flex">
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
        <span className="hidden rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 sm:inline">
          {timecode}
        </span>
      </div>
    </div>
  )
}
