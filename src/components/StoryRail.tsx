import { useRef } from 'react'
import {
  ChevronRight,
  CopyPlus,
  FileText,
  FileUp,
  FolderOpen,
  Keyboard,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { importAufJsonFile } from '@/adapters/browserExport'
import { getFormatDisplay, getFormatMeta } from '@/core/formats'
import { getActiveCutVisual } from '@/core/schema'
import { ACT_META, computeStoryArcStats, getActLabel } from '@/core/storyArc'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface StoryRailProps {
  onOpenProjects: () => void
  onOpenScriptImport: () => void
  onOpenShortcuts: () => void
  onOpenAetherModal: () => void
}

export function StoryRail({
  onOpenProjects,
  onOpenScriptImport,
  onOpenShortcuts,
  onOpenAetherModal,
}: StoryRailProps) {
  const {
    doc,
    activeFormat,
    projects,
    leftRailOpen,
    selectedCutId,
    setLeftRailOpen,
    selectCut,
    addCut,
    duplicateCut,
    removeCut,
    replaceDocument,
    resetSample,
    showToast,
  } = useFrameieaStore()

  const { lang, t } = useT()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  if (!leftRailOpen) return null

  const formatMeta = getFormatMeta(activeFormat)
  const formatDisplay = getFormatDisplay(formatMeta, lang)
  const stats = computeStoryArcStats(doc.cuts, formatMeta.defaultDurationMs)
  const totalSec = (stats.totalDurationMs / 1000).toFixed(1)

  const handleSelectCut = (cutId: string) => {
    selectCut(cutId)
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-cut-id="${cutId}"]`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const imported = await importAufJsonFile(file)
      replaceDocument(imported)
      showToast(t('app.docLoaded', { title: imported.title }))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      e.target.value = ''
    }
  }

  return (
    <>
      <div
        onClick={() => setLeftRailOpen(false)}
        aria-hidden="true"
        className="no-print fixed inset-0 top-12 z-20 bg-black/40 backdrop-blur-[1px] lg:hidden"
      />

      <aside
        aria-label={t('rail.outline')}
        className="no-print flex h-full w-64 shrink-0 flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950 max-lg:fixed max-lg:bottom-0 max-lg:left-0 max-lg:top-12 max-lg:z-30 max-lg:shadow-2xl"
      >
        {/* Header: Project Switcher + Pacing Summary */}
        <div className="border-b border-zinc-100 p-3 dark:border-zinc-800/80">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenProjects}
              className="flex min-w-0 flex-1 items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50/70 px-2.5 py-2 text-left transition hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:border-indigo-500/60"
            >
              <div className="flex min-w-0 items-center gap-2">
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold">{doc.title}</div>
                  <div className="truncate text-[10px] text-zinc-500">
                    {formatDisplay.label} · {t('rail.projectsCount', { count: projects.length || 1 })}
                  </div>
                </div>
              </div>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            </button>

            <button
              type="button"
              onClick={() => setLeftRailOpen(false)}
              title={t('inspector.closePanel')}
              aria-label={t('inspector.closePanel')}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 lg:hidden"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-500">
            <span className="font-semibold text-zinc-600 dark:text-zinc-300">
              {t('rail.outline')}
            </span>
            <span className="font-mono">
              {t('rail.cutsSummary', { count: stats.totalCuts, sec: totalSec })}
            </span>
          </div>

          {doc.cuts.length > 0 && (
            <div className="mt-1.5 flex h-1.5 w-full items-center gap-0.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              {doc.cuts.map((cut) => {
                const act = cut.narrative.act
                const barClass = act ? ACT_META[act].barClass : 'bg-zinc-300 dark:bg-zinc-600'
                return <span key={cut.id} className={`h-full flex-1 ${barClass}`} />
              })}
            </div>
          )}
        </div>

        {/* Body: Scrollable Cut List */}
        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {doc.cuts.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-zinc-400">{t('rail.empty')}</div>
          ) : (
            doc.cuts.map((cut, idx) => {
              const isSelected = cut.id === selectedCutId
              const visual = getActiveCutVisual(cut)
              const act = cut.narrative.act
              const actBarClass = act ? ACT_META[act].barClass : 'bg-zinc-300 dark:bg-zinc-700'
              const previewText =
                cut.narrative.action.trim() ||
                cut.narrative.dialogue.trim() ||
                cut.narrative.narration.trim() ||
                t('rail.noContent')

              return (
                <div
                  key={cut.id}
                  onClick={() => handleSelectCut(cut.id)}
                  className={`group relative flex cursor-pointer items-center gap-2 rounded-xl border p-2 transition ${
                    isSelected
                      ? 'border-indigo-500/40 bg-indigo-50/70 dark:border-indigo-500/40 dark:bg-indigo-950/35'
                      : 'border-transparent hover:border-zinc-200 hover:bg-zinc-50 dark:hover:border-zinc-800 dark:hover:bg-zinc-900/60'
                  }`}
                >
                  <span className={`h-8 w-1 shrink-0 rounded-full ${actBarClass}`} />

                  {visual?.url ? (
                    <img
                      src={visual.url}
                      alt=""
                      className="h-8 w-10 shrink-0 rounded-md border border-zinc-200 object-cover dark:border-zinc-700"
                    />
                  ) : null}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span className="font-mono font-bold text-zinc-500">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="rounded bg-zinc-100 px-1 py-0.5 font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {cut.direction.shotSize || 'MS'}
                      </span>
                      {act && (
                        <span
                          className={`shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 font-medium ${ACT_META[act].badgeClass}`}
                        >
                          {getActLabel(act, lang)}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-zinc-700 dark:text-zinc-300">
                      {previewText}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        duplicateCut(cut.id)
                      }}
                      title={t('board.duplicateCut')}
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    >
                      <CopyPlus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        removeCut(cut.id)
                      }}
                      title={t('board.deleteCut')}
                      className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Footer: Primary Actions + Secondary Utilities */}
        <div className="border-t border-zinc-100 p-2.5 dark:border-zinc-800/80">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={addCut}
              className="flex items-center justify-center gap-1 rounded-xl bg-zinc-900 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('rail.newCut')}
            </button>
            <button
              type="button"
              onClick={onOpenScriptImport}
              className="flex items-center justify-center gap-1 rounded-xl border border-zinc-200 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              <FileText className="h-3.5 w-3.5 text-indigo-500" />
              {t('rail.scriptImport')}
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.auf.json"
            onChange={handleImport}
            className="hidden"
          />

          <div className="mt-2.5 flex items-center justify-between px-1 text-[11px] text-zinc-400">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 hover:text-zinc-700 dark:hover:text-zinc-200"
              title={t('topbar.openAuf')}
            >
              <FileUp className="h-3 w-3" />
              {t('rail.open')}
            </button>
            <button
              type="button"
              onClick={onOpenShortcuts}
              className="flex items-center gap-1 hover:text-zinc-700 dark:hover:text-zinc-200"
              title={t('rail.shortcutsTitle')}
            >
              <Keyboard className="h-3 w-3" />
              {t('rail.shortcuts')}
            </button>
            <button
              type="button"
              onClick={resetSample}
              className="flex items-center gap-1 hover:text-zinc-700 dark:hover:text-zinc-200"
              title={t('app.resetSampleTitle')}
            >
              <RotateCcw className="h-3 w-3" />
              {t('rail.reset')}
            </button>
            <button
              type="button"
              onClick={onOpenAetherModal}
              className="flex items-center gap-1 text-indigo-500 hover:text-indigo-400"
              title={t('rail.aetherTitle')}
            >
              <Sparkles className="h-3 w-3" />
              Aether
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
