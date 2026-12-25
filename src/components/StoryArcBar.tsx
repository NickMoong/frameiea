import { projectStoryForFormat } from '@/core/formats'
import { ACT_META, getActLabel } from '@/core/storyArc'
import { useT } from '@/i18n/useT'
import { FormatDiagnosticsBanner } from '@/components/FormatDiagnosticsBanner'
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
  const totalSec = (projection.totalDurationMs / 1000).toFixed(1)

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

        <div className="relative flex h-8 min-w-0 flex-1 items-center gap-1 overflow-hidden px-0.5">
          <span className="absolute inset-x-0 h-2.5 rounded-full bg-zinc-200/70 dark:bg-zinc-800" />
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
                aria-pressed={isSelected}
                className="relative flex h-full items-center"
              >
                <span
                  className={`h-1.5 w-full rounded-full transition ${barClass} ${
                    isSelected
                      ? 'ring-2 ring-zinc-900 ring-offset-1 dark:ring-white dark:ring-offset-zinc-900'
                      : ''
                  }`}
                />
              </button>
            )
          })}
        </div>

        {selectedCut && (
          <button
            type="button"
            onClick={() => cycleCutAct(selectedCut.id, selectedCut.narrative.act)}
            title={t('arc.cycleActHint')}
            className={`hidden shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium transition md:inline-flex ${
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
        <span className="hidden font-mono text-zinc-500 dark:text-zinc-400 sm:inline">
          {t('arc.cutsSummary', { count: doc.cuts.length, sec: totalSec })}
        </span>
        <FormatDiagnosticsBanner />
      </div>
    </div>
  )
}
