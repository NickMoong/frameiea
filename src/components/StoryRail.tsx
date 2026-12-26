import { useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Clapperboard,
  CopyPlus,
  FileText,
  FileUp,
  FolderOpen,
  Keyboard,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { trackEvent } from '@/adapters/analytics'
import { importUnifiedStoryboardFile, isInPlaceImport } from '@/adapters/browserExport'
import { getDocumentSeriesTitle } from '@/adapters/indexedDbWorkspace'
import { AssetImg } from '@/components/AssetImg'
import { getFormatDisplay, getFormatMeta } from '@/core/formats'
import { getActiveCutVisual } from '@/core/schema'
import { ACT_META, computeStoryArcStats, getActLabel } from '@/core/storyArc'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import type { StoryboardCut } from '@/types/storyboard'

interface StoryRailProps {
  onOpenProjects: () => void
  onOpenScriptImport: () => void
  onOpenShortcuts: () => void
}

export function StoryRail({
  onOpenProjects,
  onOpenScriptImport,
  onOpenShortcuts,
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
    addScene,
    updateScene,
    removeScene,
    assignCutToScene,
    replaceDocument,
    importDocument,
    resetSample,
    setTitle,
    showToast,
    showUndoToast,
  } = useFrameieaStore()

  const { lang, t } = useT()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [collapsedScenes, setCollapsedScenes] = useState<Record<string, boolean>>({})

  if (!leftRailOpen) return null

  const formatMeta = getFormatMeta(activeFormat)
  const formatDisplay = getFormatDisplay(formatMeta, lang)
  const stats = computeStoryArcStats(doc.cuts, formatMeta.defaultDurationMs)
  const totalSec = (stats.totalDurationMs / 1000).toFixed(1)
  const seriesTitle = getDocumentSeriesTitle(doc)
  const scenes = doc.scenes ?? []

  const handleAddScene = () => {
    const nextNum = scenes.length + 1
    const targetCuts = selectedCutId ? [selectedCutId] : doc.cuts[0] ? [doc.cuts[0].id] : []
    addScene(t('scene.defaultHeading', { num: nextNum }), targetCuts)
    showToast(t('scene.created'))
  }

  const toggleSceneCollapse = (sceneId: string) => {
    setCollapsedScenes((prev) => ({ ...prev, [sceneId]: !prev[sceneId] }))
  }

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
      const result = await importUnifiedStoryboardFile(file, doc)
      if (result.kind === 'png_plain') {
        showToast(t('share.pngNoBoardError'), 'error')
        return
      }
      const outcome = isInPlaceImport(result.kind)
        ? null
        : await importDocument(result.doc)
      if (outcome?.status === 'blocked') return
      if (!outcome) replaceDocument(result.doc)
      if (result.kind === 'aufz') {
        trackEvent('aufz_loaded', {
          cuts: result.doc.cuts.length,
          assets: result.restoredAssetsCount,
        })
        showToast(
          t('app.aufzLoaded', { title: result.doc.title, assets: result.restoredAssetsCount }),
        )
      } else if (result.kind === 'otio_conform') {
        trackEvent('otio_conform_done', { matched: result.matchedCuts })
        showToast(t('export.otioConformDone', { count: result.matchedCuts }))
      } else if (result.kind === 'otio_import') {
        trackEvent('otio_imported', { cuts: result.doc.cuts.length })
        showToast(t('app.otioImported', { title: result.doc.title, count: result.doc.cuts.length }))
      } else if (result.kind === 'fountain_conform') {
        trackEvent('fountain_conformed', { matched: result.matchedCuts })
        showToast(t('app.fountainConformed', { count: result.matchedCuts }))
      } else if (result.kind === 'csv_conform') {
        trackEvent('csv_conformed', { matched: result.matchedCuts })
        showToast(t('app.csvConformed', { count: result.matchedCuts }))
      } else if (result.kind === 'storyboarder_import') {
        trackEvent('storyboarder_imported', { cuts: result.doc.cuts.length })
        showToast(
          t('app.storyboarderImported', {
            title: result.doc.title,
            count: result.doc.cuts.length,
          }),
        )
      } else if (result.kind === 'script_import') {
        trackEvent('script_file_imported', { cuts: result.doc.cuts.length })
        showToast(
          t('app.scriptFileImported', { title: result.doc.title, count: result.doc.cuts.length }),
        )
      } else if (result.kind === 'canvas_import') {
        trackEvent('canvas_imported', { cuts: result.doc.cuts.length })
        showToast(
          t('app.canvasImported', { title: result.doc.title, count: result.doc.cuts.length }),
        )
      } else if (result.kind === 'png_remix') {
        trackEvent('png_remix_loaded', { cuts: result.doc.cuts.length, source: 'rail_open' })
        showToast(t('app.docLoaded', { title: result.doc.title }))
      } else {
        showToast(t('app.docLoaded', { title: result.doc.title }))
      }
      if (outcome?.status === 'copied') {
        showToast(t('store.importedAsCopy', { title: outcome.title }))
      }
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
                  <div className="truncate text-xs font-semibold">
                    {doc.episodeId ? `${doc.episodeId} · ` : ''}
                    {doc.title}
                  </div>
                  <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                    {seriesTitle ? `${seriesTitle} · ` : ''}
                    {formatDisplay.label} · {t('rail.projectsCount', { count: projects.length || 1 })}
                  </div>
                </div>
              </div>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
            </button>

            <button
              type="button"
              onClick={() => setLeftRailOpen(false)}
              title={t('inspector.closePanel')}
              aria-label={t('inspector.closePanel')}
              className="tap rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 lg:hidden"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* The header has no room for the title field on phones. */}
          <input
            value={doc.title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label={t('topbar.boardTitleAria')}
            className="mt-2 w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-2 text-xs font-medium focus:border-indigo-500 focus:outline-none dark:border-zinc-800 sm:hidden"
          />

          <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="font-semibold text-zinc-600 dark:text-zinc-300">
              {t('rail.outline')}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono">
                {t('rail.cutsSummary', { count: stats.totalCuts, sec: totalSec })}
              </span>
              <button
                type="button"
                data-testid="rail-add-scene-btn"
                onClick={handleAddScene}
                title={t('scene.addTitle')}
                className="inline-flex items-center gap-0.5 rounded-md border border-zinc-200 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
              >
                <Clapperboard className="h-2.5 w-2.5" />
                <span>{t('scene.addShort')}</span>
              </button>
            </div>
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

        {/* Body: Scrollable Cut List (grouped by Scenes when defined) */}
        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {doc.cuts.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">{t('rail.empty')}</div>
          ) : (
            (() => {
              const renderCutRow = (cut: StoryboardCut, idx: number) => {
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
                    {/* Keyboard access to the row; pressing it bubbles up as a click on the row. */}
                    <button
                      type="button"
                      aria-label={`CUT ${String(idx + 1).padStart(2, '0')} · ${previewText}`}
                      aria-pressed={isSelected}
                      className="pointer-events-none absolute inset-0 rounded-xl"
                    />
                    <span className={`h-8 w-1 shrink-0 rounded-full ${actBarClass}`} />

                    {visual?.url ? (
                      <AssetImg
                        src={visual.url}
                        alt=""
                        className="h-8 w-10 shrink-0 rounded-md border border-zinc-200 object-cover dark:border-zinc-700"
                      />
                    ) : null}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="font-mono font-bold text-zinc-600 dark:text-zinc-400">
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
                      {scenes.length > 0 && isSelected && (
                        <select
                          aria-label={t('scene.assignLabel')}
                          value={cut.sceneId ?? ''}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => assignCutToScene(cut.id, e.target.value || null)}
                          className="mt-1 w-full rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px] text-zinc-600 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                        >
                          <option value="">{t('scene.unassigned')}</option>
                          {scenes.map((sc) => (
                            <option key={sc.id} value={sc.id}>
                              {sc.heading}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="reveal-on-hover flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          duplicateCut(cut.id)
                        }}
                        title={t('board.duplicateCut')}
                        aria-label={t('board.duplicateCut')}
                        className="tap rounded p-1 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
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
                        aria-label={t('board.deleteCut')}
                        className="tap rounded p-1 text-zinc-500 dark:text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )
              }

              if (scenes.length === 0) {
                return doc.cuts.map((cut, idx) => renderCutRow(cut, idx))
              }

              const cutIndexById = new Map(doc.cuts.map((c, i) => [c.id, i]))
              const assignedIds = new Set(scenes.flatMap((s) => s.cutIds))
              const unassignedCuts = doc.cuts.filter((c) => !assignedIds.has(c.id))

              return (
                <div className="space-y-2">
                  {scenes.map((scene) => {
                    const collapsed = Boolean(collapsedScenes[scene.id])
                    const sceneCuts = scene.cutIds
                      .map((id) => doc.cuts.find((c) => c.id === id))
                      .filter((c): c is StoryboardCut => Boolean(c))

                    return (
                      <div
                        key={scene.id}
                        data-scene-id={scene.id}
                        className="rounded-xl border border-zinc-200/70 bg-zinc-50/50 p-1 dark:border-zinc-800/80 dark:bg-zinc-900/30"
                      >
                        <div className="flex items-center gap-1 px-1 py-0.5">
                          <button
                            type="button"
                            onClick={() => toggleSceneCollapse(scene.id)}
                            aria-label={scene.heading}
                            aria-expanded={!collapsed}
                            className="tap rounded p-0.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                          >
                            {collapsed ? (
                              <ChevronRight className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </button>
                          <Clapperboard className="h-3 w-3 shrink-0 text-indigo-500" />
                          <input
                            value={scene.heading}
                            onChange={(e) => updateScene(scene.id, { heading: e.target.value })}
                            aria-label={t('scene.headingAria')}
                            className="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 text-[11px] font-semibold text-zinc-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:text-zinc-200 dark:focus:bg-zinc-900"
                          />
                          <span className="shrink-0 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                            {sceneCuts.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              removeScene(scene.id)
                              showUndoToast(t('scene.deleted'))
                            }}
                            title={t('scene.deleteTitle')}
                            aria-label={t('scene.deleteTitle')}
                            className="tap rounded p-0.5 text-zinc-500 dark:text-zinc-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>

                        {!collapsed && (
                          <div className="mt-1 space-y-1">
                            {sceneCuts.length > 0 ? (
                              sceneCuts.map((cut) =>
                                renderCutRow(cut, cutIndexById.get(cut.id) ?? cut.order),
                              )
                            ) : (
                              <div className="px-2 py-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                                {t('scene.emptyScene')}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}

                  {unassignedCuts.length > 0 && (
                    <div className="space-y-1">
                      <div className="px-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        {t('scene.unassigned')} ({unassignedCuts.length})
                      </div>
                      {unassignedCuts.map((cut) =>
                        renderCutRow(cut, cutIndexById.get(cut.id) ?? cut.order),
                      )}
                    </div>
                  )}
                </div>
              )
            })()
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
            accept=".json,.auf.json,.aufz,.otio,.otioz,.fountain,.fdx,.canvas,.storyboarder,.csv,.png,application/json,application/zip,application/xml,text/plain,text/csv,image/png"
            onChange={handleImport}
            className="hidden"
          />

          <div className="mt-2.5 flex items-center justify-between px-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="tap flex items-center gap-1 hover:text-zinc-700 dark:hover:text-zinc-200"
              title={t('topbar.openAuf')}
            >
              <FileUp className="h-3 w-3" />
              {t('rail.open')}
            </button>
            <button
              type="button"
              onClick={onOpenShortcuts}
              className="tap flex items-center gap-1 hover:text-zinc-700 dark:hover:text-zinc-200"
              title={t('rail.shortcutsTitle')}
            >
              <Keyboard className="h-3 w-3" />
              {t('rail.shortcuts')}
            </button>
            <button
              type="button"
              onClick={() => {
                resetSample()
                showUndoToast(t('store.sampleOpened'))
              }}
              className="tap flex items-center gap-1 hover:text-zinc-700 dark:hover:text-zinc-200"
              title={t('app.resetSampleTitle')}
            >
              <RotateCcw className="h-3 w-3" />
              {t('rail.reset')}
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
