import { useMemo, useState } from 'react'
import {
  ArchiveRestore,
  FolderOpen,
  FolderSync,
  Layers,
  PackagePlus,
  Plus,
  Sparkles,
  Trash2,
  Unlink,
  Upload,
  X,
} from 'lucide-react'
import { trackEvent } from '@/adapters/analytics'
import { importUnifiedStoryboardFile, isInPlaceImport } from '@/adapters/browserExport'
import { collectInstalledTemplates } from '@/adapters/communityHubStore'
import { isFileSystemAccessSupported } from '@/adapters/fileSystemWorkspace'
import { getDocumentSeriesTitle, isQuotaExceededError } from '@/adapters/indexedDbWorkspace'
import type { ProjectSummary } from '@/adapters/ports/storageAdapter'
import { InvalidBackupError } from '@/adapters/workspaceBackup'
import { Dialog } from '@/components/Dialog'
import { inferFormatFromDoc } from '@/core/formats'
import { FRAMEIEA_PRESETS, getPresetDisplay, type FrameieaPresetKey } from '@/core/presets'
import {
  createTemplateDocument,
  getStarterTemplateDisplay,
  STARTER_TEMPLATES,
  type StarterTemplateId,
} from '@/core/templates'
import { getLocaleTag, type MessageKey } from '@/i18n'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

/** Boards listed before "show all", so that starting a new one stays within reach. */
const COLLAPSED_GROUPS = 5

const fileButtonCls =
  'relative inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 focus-within:ring-2 focus-within:ring-indigo-500 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800'

interface ProjectSwitcherModalProps {
  open: boolean
  onClose: () => void
  onOpenCommunityHub?: (tab?: 'stamps' | 'templates' | 'import') => void
}

export function ProjectSwitcherModal({
  open,
  onClose,
  onOpenCommunityHub,
}: ProjectSwitcherModalProps) {
  const {
    doc,
    projects,
    installedCommunityPacks,
    boundFolderName,
    bindLocalFolder,
    disconnectLocalFolder,
    createProject,
    createEpisodeInSeries,
    setSeriesMeta,
    switchProject,
    deleteProject,
    replaceDocument,
    importDocument,
    restoreBackup,
    loadCommunityTemplate,
    showToast,
    showUndoToast,
    askConfirm,
  } = useFrameieaStore()
  const { t, lang } = useT()
  const [newTitle, setNewTitle] = useState('')
  const [newSeriesTitle, setNewSeriesTitle] = useState('')
  const [showAll, setShowAll] = useState(false)
  const fsSupported = isFileSystemAccessSupported()
  const activeSeriesTitle = getDocumentSeriesTitle(doc)
  const installedTemplates = useMemo(
    () => collectInstalledTemplates(installedCommunityPacks),
    [installedCommunityPacks],
  )

  const seriesGroups = useMemo(() => {
    const groups = new Map<
      string,
      { key: string; projectId: string; seriesTitle: string; episodes: ProjectSummary[] }
    >()
    for (const p of projects) {
      const pid = p.projectId || p.id
      const existing = groups.get(pid)
      if (existing) {
        existing.episodes.push(p)
        if (!existing.seriesTitle && p.seriesTitle) {
          existing.seriesTitle = p.seriesTitle
        }
      } else {
        groups.set(pid, {
          key: pid,
          projectId: pid,
          seriesTitle: p.seriesTitle || '',
          episodes: [p],
        })
      }
    }
    return [...groups.values()]
  }, [projects])

  const visibleGroups = showAll
    ? seriesGroups
    : seriesGroups.filter(
        (group, idx) => idx < COLLAPSED_GROUPS || group.episodes.some((p) => p.id === doc.id),
      )

  if (!open) return null

  const handleCreate = async (presetKey: FrameieaPresetKey) => {
    const trimmedSeries = newSeriesTitle.trim()
    const created = await createProject(
      presetKey,
      newTitle.trim() || undefined,
      trimmedSeries ? { seriesTitle: trimmedSeries, episodeId: 'EP.01' } : undefined,
    )
    if (!created) return
    setNewTitle('')
    setNewSeriesTitle('')
    showToast(t('project.created'))
    onClose()
  }

  const handleAddEpisode = async (projectId: string, seriesTitle: string) => {
    const created = await createEpisodeInSeries({
      projectId,
      seriesTitle: seriesTitle || undefined,
    })
    if (!created) return
    showToast(t('series.episodeCreated'))
    onClose()
  }

  const handleDelete = async (project: ProjectSummary) => {
    const accepted = await askConfirm({
      title: t('confirm.deleteProjectTitle', { title: project.title }),
      body: t('confirm.deleteProjectBody'),
      confirmLabel: t('confirm.delete'),
    })
    if (accepted && (await deleteProject(project.id))) showToast(t('project.deleted'))
  }

  const handleLoadTemplate = (templateId: StarterTemplateId) => {
    const tplDoc = createTemplateDocument(templateId, lang)
    replaceDocument(tplDoc)
    trackEvent('template_loaded', { template: templateId, source: 'modal' })
    showUndoToast(t('project.templateLoaded', { title: tplDoc.title }))
    onClose()
  }

  const handleImportAuf = async (file?: File) => {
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
        trackEvent('png_remix_loaded', { cuts: result.doc.cuts.length, source: 'file_picker' })
        showToast(t('app.docLoaded', { title: result.doc.title }))
      } else {
        showToast(t('app.docLoaded', { title: result.doc.title }))
      }
      if (outcome?.status === 'copied') {
        showToast(t('store.importedAsCopy', { title: outcome.title }))
      }
      onClose()
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    }
  }

  const handleRestoreBackup = async (file?: File) => {
    if (!file) return
    try {
      const { restored, copies, assets, unreadable, missingAssets } = await restoreBackup(file)
      const failed = unreadable + missingAssets
      if (failed > 0) {
        showToast(t('backup.partlyRestored', { projects: restored + copies, failed }), 'error')
      } else {
        showToast(t('backup.restored', { projects: restored, copies, assets }))
      }
    } catch (err) {
      showToast(
        err instanceof InvalidBackupError
          ? t('backup.invalid')
          : isQuotaExceededError(err)
            ? t('storage.quotaExceeded')
            : t('app.loadFailed'),
        'error',
      )
    }
  }

  return (
    <Dialog
      label={t('project.title')}
      onClose={onClose}
      className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
          <FolderOpen className="h-4 w-4 shrink-0 text-indigo-500" />
          <h2 className="truncate">{t('project.title')}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('script.cancel')}
          className="tap rounded-lg p-1 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 sm:order-last"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="flex basis-full flex-wrap items-center gap-1.5 sm:basis-auto">
          <label className={fileButtonCls}>
            <Upload className="h-3.5 w-3.5 text-indigo-500" />
            <span>{t('topbar.openAuf')}</span>
            <input
              type="file"
              accept=".json,.auf.json,.aufz,.otio,.otioz,.fountain,.fdx,.canvas,.storyboarder,.csv,.png,application/json,application/zip,application/xml,text/plain,text/csv,image/png"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                void handleImportAuf(file)
              }}
            />
          </label>
          <label className={fileButtonCls}>
            <ArchiveRestore className="h-3.5 w-3.5 text-indigo-500" />
            <span>{t('backup.restoreBtn')}</span>
            <input
              type="file"
              data-testid="restore-backup-input"
              accept=".zip,.json,application/zip,application/json"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                void handleRestoreBackup(file)
              }}
            />
          </label>
        </div>
      </div>

      {/* Existing Projects Grouped by Series -> Episodes */}
      <div className="mb-6">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t('project.savedSection', { count: projects.length })}
          </h3>
          <div className="flex items-center gap-1.5">
            <input
              value={activeSeriesTitle}
              onChange={(e) => setSeriesMeta(e.target.value)}
              placeholder={t('series.assignSeriesPlaceholder')}
              aria-label={t('series.namePlaceholder')}
              className="w-36 rounded-lg border border-zinc-200 bg-transparent px-2 py-1 text-[11px] focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
            />
            <input
              value={doc.episodeId ?? ''}
              onChange={(e) => setSeriesMeta(activeSeriesTitle, e.target.value)}
              placeholder="EP.01"
              aria-label={t('series.episodeLabel')}
              className="w-16 rounded-lg border border-zinc-200 bg-transparent px-2 py-1 text-[11px] font-mono focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
            />
          </div>
        </div>

        <div className="space-y-3">
          {visibleGroups.map((group) => {
            const displaySeries = group.seriesTitle || group.episodes[0]?.title || 'Series'
            return (
              <div
                key={group.key}
                data-series-id={group.projectId}
                className="rounded-xl border border-zinc-200/90 bg-zinc-50/40 p-2 dark:border-zinc-800 dark:bg-zinc-950/40"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
                  <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                    <Layers className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                    <span className="truncate">{displaySeries}</span>
                    <span className="shrink-0 rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                      {t('series.episodesCount', { count: group.episodes.length })}
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="add-episode-btn"
                    onClick={() => void handleAddEpisode(group.projectId, group.seriesTitle)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300 dark:hover:bg-indigo-950/70"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{t('series.newEpisodeBtn')}</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  {group.episodes.map((p) => {
                    const isCurrent = p.id === doc.id
                    const resolvedFormat =
                      p.activeFormat ??
                      inferFormatFromDoc({
                        activeFormat: p.activeFormat,
                        preset: p.preset,
                        defaultAspectRatio: p.defaultAspectRatio,
                      })
                    const formatLabel = t(`format.${resolvedFormat}.short` as MessageKey)
                    return (
                      <div
                        key={p.id}
                        onClick={() => {
                          void switchProject(p.id)
                          onClose()
                        }}
                        className={`relative flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                          isCurrent
                            ? 'border-indigo-500 bg-white shadow-sm dark:bg-zinc-900'
                            : 'border-zinc-200/80 bg-white/70 hover:bg-white dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:bg-zinc-800/60'
                        }`}
                      >
                        {/* Keyboard access to the row; pressing it bubbles up as a click on it. */}
                        <button
                          type="button"
                          aria-label={p.title}
                          aria-current={isCurrent}
                          className="pointer-events-none absolute inset-0 rounded-xl"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {p.episodeId && (
                              <span className="shrink-0 rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200">
                                {p.episodeId}
                              </span>
                            )}
                            <span className="truncate text-xs font-semibold">{p.title}</span>
                            <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                              {t('project.formatBadge', { format: formatLabel })}
                            </span>
                            {isCurrent && (
                              <span className="shrink-0 rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                {t('project.currentBadge')}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {t('project.cutsCount', { count: p.cutCount })} ·{' '}
                            {new Date(p.updatedAt).toLocaleString(getLocaleTag(lang), {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void handleDelete(p)
                          }}
                          className="tap relative shrink-0 rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
                          title={t('project.deleteTitle')}
                          aria-label={t('project.deleteTitle')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
          {visibleGroups.length < seriesGroups.length && (
            <button
              type="button"
              data-testid="show-all-projects-btn"
              onClick={() => setShowAll(true)}
              className="w-full rounded-xl border border-dashed border-zinc-300 py-2 text-xs font-medium text-zinc-600 hover:border-indigo-400 hover:text-indigo-600 dark:border-zinc-700 dark:text-zinc-300"
            >
              {t('project.showAll', { count: seriesGroups.length })}
            </button>
          )}
        </div>
      </div>

      {/* Local Folder Auto-Save Workspace (File System Access API) */}
      {fsSupported && (
        <div className="mb-5 flex flex-col gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              <FolderSync className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              <span>
                {boundFolderName
                  ? t('storage.folderConnectedTitle', { folder: boundFolderName })
                  : t('storage.folderSectionTitle')}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-emerald-800/80 dark:text-emerald-300/80">
              {t('storage.folderSectionDesc')}
            </p>
          </div>
          {boundFolderName ? (
            <button
              type="button"
              onClick={() => disconnectLocalFolder()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-50 dark:border-emerald-800 dark:bg-zinc-900 dark:text-emerald-200 dark:hover:bg-emerald-950/50"
            >
              <Unlink className="h-3.5 w-3.5" />
              <span>{t('storage.disconnectBtn')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                void bindLocalFolder().then((ok) => {
                  if (ok) onClose()
                })
              }}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-500"
            >
              <FolderSync className="h-3.5 w-3.5" />
              <span>{t('storage.linkFolder')}</span>
            </button>
          )}
        </div>
      )}

      {/* New Project by Format Preset */}
      <div className="mb-6">
        <div className="mb-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t('project.newSection')}
          </h3>
          <div className="flex flex-col gap-1.5 sm:flex-row">
            <input
              value={newSeriesTitle}
              onChange={(e) => setNewSeriesTitle(e.target.value)}
              placeholder={t('series.namePlaceholder')}
              aria-label={t('series.namePlaceholder')}
              className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 sm:w-40"
            />
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={t('project.titlePlaceholder')}
              aria-label={t('project.titlePlaceholder')}
              className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 sm:w-44"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {FRAMEIEA_PRESETS.map((preset) => {
            const display = getPresetDisplay(preset, lang)
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() => void handleCreate(preset.key)}
                className="flex flex-col items-start rounded-xl border border-zinc-200 p-3 text-left transition hover:border-indigo-500 hover:bg-indigo-50/40 dark:border-zinc-800 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/20"
              >
                <div className="mb-1 flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{display.label}</span>
                  <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    {display.badge}
                  </span>
                </div>
                <p className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                  {display.description}
                </p>
                <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  <Plus className="h-3 w-3" />
                  {t('project.createBtn')}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* 1-Click Starter Templates */}
      <div>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <Sparkles className="h-3.5 w-3.5" />
            {t('project.templatesSection')}
          </h3>
          {onOpenCommunityHub && (
            <button
              type="button"
              data-testid="switcher-open-hub-btn"
              onClick={() => onOpenCommunityHub('templates')}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300"
            >
              <PackagePlus className="h-3 w-3" />
              <span>{t('hub.browseCommunityBtn')}</span>
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {STARTER_TEMPLATES.map((tpl) => {
            const display = getStarterTemplateDisplay(tpl, lang)
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleLoadTemplate(tpl.id)}
                className="flex flex-col items-start rounded-xl border border-indigo-200/80 bg-indigo-50/30 p-3 text-left transition hover:border-indigo-500 hover:bg-indigo-50/70 dark:border-indigo-900/60 dark:bg-indigo-950/20 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/40"
              >
                <div className="mb-1 flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {display.title}
                  </span>
                  <span className="shrink-0 rounded bg-indigo-100 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-200">
                    {display.badge}
                  </span>
                </div>
                <p className="text-[11px] leading-snug text-zinc-600 dark:text-zinc-400">
                  {display.description}
                </p>
                <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  <Sparkles className="h-3 w-3" />
                  {t('project.useTemplateBtn')}
                </span>
              </button>
            )
          })}
          {installedTemplates.map((tpl) => {
            const title = lang === 'ko' && tpl.titleKo ? tpl.titleKo : tpl.title
            const badge = lang === 'ko' && tpl.badgeKo ? tpl.badgeKo : tpl.badge
            const desc = lang === 'ko' && tpl.descriptionKo ? tpl.descriptionKo : tpl.description
            return (
              <button
                key={`${tpl.packId}:${tpl.id}`}
                type="button"
                data-community-template-id={tpl.id}
                onClick={() => {
                  loadCommunityTemplate(tpl)
                  showUndoToast(t('project.templateLoaded', { title }))
                  onClose()
                }}
                className="flex flex-col items-start rounded-xl border border-emerald-200/80 bg-emerald-50/30 p-3 text-left transition hover:border-emerald-500 hover:bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/20 dark:hover:border-emerald-500"
              >
                <div className="mb-1 flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {title}
                  </span>
                  <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-900/70 dark:text-emerald-200">
                    {badge}
                  </span>
                </div>
                <p className="text-[11px] leading-snug text-zinc-600 dark:text-zinc-400">
                  {desc}
                </p>
                <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  <PackagePlus className="h-3 w-3" />
                  {t('project.useTemplateBtn')}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </Dialog>
  )
}
