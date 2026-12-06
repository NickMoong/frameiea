import { useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react'
import { projectStoryForFormat, type FormatDiagnosticCode } from '@/core/formats'
import type { MessageKey } from '@/i18n'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

const DIAG_KEY_MAP: Record<FormatDiagnosticCode, MessageKey> = {
  shorts_hook_too_long: 'diag.shorts_hook_too_long',
  shorts_runtime_over_60s: 'diag.shorts_runtime_over_60s',
  shorts_hud_collision: 'diag.shorts_hud_collision',
  webtoon_slice_seam: 'diag.webtoon_slice_seam',
  sns_text_dense: 'diag.sns_text_dense',
  film_repeat_shot: 'diag.film_repeat_shot',
  empty_story: 'diag.empty_story',
}

export function FormatDiagnosticsBanner() {
  const { doc, activeFormat, selectCut } = useFrameieaStore()
  const { t } = useT()
  const [expanded, setExpanded] = useState(false)

  if (doc.cuts.length === 0) return null

  const projection = projectStoryForFormat(doc, activeFormat)
  const warnings = projection.diagnostics.filter((d) => d.severity === 'warn')

  const jumpToCut = (cutId?: string) => {
    if (!cutId) return
    selectCut(cutId)
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-cut-id="${cutId}"]`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  if (warnings.length === 0) {
    return (
      <div className="no-print flex min-h-[26px] shrink-0 items-center justify-between gap-2 border-b border-zinc-200/80 bg-white/70 px-3 py-1 text-[11px] text-zinc-500 dark:border-zinc-800/80 dark:bg-zinc-950/70 dark:text-zinc-400 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          <span className="font-medium text-zinc-600 dark:text-zinc-300">
            {t('diag.bannerTitle')}:
          </span>
          <span className="truncate text-emerald-700 dark:text-emerald-400">
            {t('diag.healthy')}
          </span>
        </div>
        <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
          {projection.meta.shortBadge}
        </span>
      </div>
    )
  }

  const first = warnings[0]
  const firstMsg = t(DIAG_KEY_MAP[first.code], { detail: first.detail ?? '' })

  return (
    <div className="no-print shrink-0 border-b border-amber-200/80 bg-amber-50/70 text-[11px] dark:border-amber-900/50 dark:bg-amber-950/25">
      <div className="flex min-h-[28px] items-center justify-between gap-2 px-3 py-1 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          <span className="shrink-0 font-semibold text-amber-800 dark:text-amber-300">
            {t('diag.bannerTitle')}
          </span>
          <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
            {t('diag.warningsCount', { count: warnings.length })}
          </span>
          {!expanded && (
            <button
              type="button"
              onClick={() => (first.cutId ? jumpToCut(first.cutId) : setExpanded(true))}
              className="min-w-0 truncate text-left text-amber-800/90 hover:underline dark:text-amber-200/90"
              title={firstMsg}
            >
              {first.cutIndex !== undefined ? `${t('diag.cutRef', { num: first.cutIndex + 1 })} · ` : ''}
              {firstMsg}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={t('diag.bannerTitle')}
          className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-amber-800 hover:bg-amber-200/50 dark:text-amber-300 dark:hover:bg-amber-900/40"
        >
          <span className="font-mono">{projection.meta.shortBadge}</span>
          {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>

      {expanded && (
        <div className="max-h-32 space-y-1 overflow-y-auto border-t border-amber-200/60 px-3 py-1.5 dark:border-amber-900/40 sm:px-4">
          {warnings.map((d, idx) => {
            const msg = t(DIAG_KEY_MAP[d.code], { detail: d.detail ?? '' })
            if (d.cutId && d.cutIndex !== undefined) {
              return (
                <button
                  key={`${d.code}-${d.cutId}-${idx}`}
                  type="button"
                  onClick={() => jumpToCut(d.cutId)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-amber-900 transition hover:bg-amber-200/50 dark:text-amber-200 dark:hover:bg-amber-900/40"
                >
                  <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                    {t('diag.cutRef', { num: d.cutIndex + 1 })}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{msg}</span>
                </button>
              )
            }
            return (
              <div
                key={`${d.code}-${idx}`}
                className="flex items-center gap-2 px-2 py-1 text-amber-900 dark:text-amber-200"
              >
                <span className="min-w-0 flex-1">{msg}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
