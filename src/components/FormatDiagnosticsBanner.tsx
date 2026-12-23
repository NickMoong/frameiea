import { useEffect, useRef, useState } from 'react'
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
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!expanded) return
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setExpanded(false)
      }
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [expanded])

  if (doc.cuts.length === 0) return null

  const projection = projectStoryForFormat(doc, activeFormat)
  const warnings = projection.diagnostics.filter((d) => d.severity === 'warn')

  const jumpToCut = (cutId?: string) => {
    if (!cutId) return
    selectCut(cutId)
    setExpanded(false)
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-cut-id="${cutId}"]`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  if (warnings.length === 0) {
    return (
      <span
        title={`${t('diag.bannerTitle')}: ${t('diag.healthy')}`}
        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
      >
        <CheckCircle2 className="h-3 w-3" />
        <span className="font-mono">{projection.meta.shortBadge}</span>
      </span>
    )
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={t('diag.bannerTitle')}
        title={t('diag.bannerTitle')}
        className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-500/25 dark:text-amber-300"
      >
        <AlertTriangle className="h-3 w-3 shrink-0" />
        <span>{t('diag.warningsCount', { count: warnings.length })}</span>
        {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
      </button>

      {expanded && (
        <div className="absolute right-0 top-full z-40 mt-1.5 w-80 overflow-hidden rounded-xl border border-amber-200 bg-white shadow-xl dark:border-amber-900/60 dark:bg-zinc-900 sm:w-96">
          <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-2 text-[11px] font-semibold text-zinc-700 dark:border-zinc-800 dark:text-zinc-200">
            <span>{t('diag.bannerTitle')}</span>
            <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              {projection.meta.shortBadge}
            </span>
          </div>
          <div className="max-h-56 space-y-1 overflow-y-auto p-2">
            {warnings.map((d, idx) => {
              const msg = t(DIAG_KEY_MAP[d.code], { detail: d.detail ?? '' })
              if (d.cutId && d.cutIndex !== undefined) {
                return (
                  <button
                    key={`${d.code}-${idx}`}
                    type="button"
                    onClick={() => jumpToCut(d.cutId)}
                    className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] text-amber-800 transition hover:bg-amber-50 dark:text-amber-200 dark:hover:bg-amber-950/40"
                  >
                    <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                      {t('diag.cutRef', { num: d.cutIndex + 1 })}
                    </span>
                    <span className="leading-snug">{msg}</span>
                  </button>
                )
              }
              return (
                <div
                  key={`${d.code}-${idx}`}
                  className="px-2 py-1.5 text-[11px] text-amber-800 dark:text-amber-200"
                >
                  {msg}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
