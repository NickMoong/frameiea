import { useEffect, useState } from 'react'
import { FolderOpen, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react'
import { trackEvent } from '@/adapters/analytics'
import { importAufJsonFile } from '@/adapters/browserExport'
import { inferFormatFromDoc } from '@/core/formats'
import { FRAMEIEA_PRESETS, getPresetDisplay, type FrameieaPresetKey } from '@/core/presets'
import {
  createTemplateDocument,
  STARTER_TEMPLATES,
  type StarterTemplateId,
} from '@/core/templates'
import type { MessageKey } from '@/i18n'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface ProjectSwitcherModalProps {
  open: boolean
  onClose: () => void
}

export function ProjectSwitcherModal({ open, onClose }: ProjectSwitcherModalProps) {
  const {
    doc,
    projects,
    createProject,
    switchProject,
    deleteProject,
    replaceDocument,
    showToast,
  } = useFrameieaStore()
  const { t, lang } = useT()
  const [newTitle, setNewTitle] = useState('')

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        e.stopImmediatePropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, open])

  if (!open) return null

  const handleCreate = async (presetKey: FrameieaPresetKey) => {
    await createProject(presetKey, newTitle.trim() || undefined)
    setNewTitle('')
    showToast(t('project.created'))
    onClose()
  }

  const handleLoadTemplate = (templateId: StarterTemplateId) => {
    const tplDoc = createTemplateDocument(templateId, lang)
    replaceDocument(tplDoc)
    trackEvent('template_loaded', { template: templateId, source: 'modal' })
    showToast(t('project.templateLoaded', { title: tplDoc.title }))
    onClose()
  }

  const handleImportAuf = async (file?: File) => {
    if (!file) return
    try {
      const imported = await importAufJsonFile(file)
      replaceDocument(imported)
      showToast(t('app.docLoaded', { title: imported.title }))
      onClose()
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 font-semibold">
            <FolderOpen className="h-4 w-4 shrink-0 text-indigo-500" />
            <span className="truncate">{t('project.title')}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800">
              <Upload className="h-3.5 w-3.5 text-indigo-500" />
              <span>{t('topbar.openAuf')}</span>
              <input
                type="file"
                accept=".json,.auf.json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  void handleImportAuf(file)
                }}
              />
            </label>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('script.cancel')}
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 1-Click Starter Templates */}
        <div className="mb-6">
          <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <Sparkles className="h-3.5 w-3.5" />
            {t('project.templatesSection')}
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {STARTER_TEMPLATES.map((tpl) => {
              const title = lang === 'ko' ? tpl.titleKo : tpl.title
              const badge = lang === 'ko' ? tpl.badgeKo : tpl.badge
              const desc = lang === 'ko' ? tpl.descriptionKo : tpl.description
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleLoadTemplate(tpl.id)}
                  className="flex flex-col items-start rounded-xl border border-indigo-200/80 bg-indigo-50/30 p-3 text-left transition hover:border-indigo-500 hover:bg-indigo-50/70 dark:border-indigo-900/60 dark:bg-indigo-950/20 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/40"
                >
                  <div className="mb-1 flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {title}
                    </span>
                    <span className="shrink-0 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-200">
                      {badge}
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug text-zinc-600 dark:text-zinc-400">
                    {desc}
                  </p>
                  <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                    <Sparkles className="h-3 w-3" />
                    {t('project.useTemplateBtn')}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* New Project by Format Preset */}
        <div className="mb-6">
          <div className="mb-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              {t('project.newSection')}
            </h3>
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={t('project.titlePlaceholder')}
              className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 sm:w-52"
            />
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
                    <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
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

        {/* Existing Projects */}
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            {t('project.savedSection', { count: projects.length })}
          </h3>
          <div className="space-y-1.5">
            {projects.map((p) => {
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
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${
                    isCurrent
                      ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/20'
                      : 'border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-semibold">{p.title}</span>
                      <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {t('project.formatBadge', { format: formatLabel })}
                      </span>
                      {isCurrent && (
                        <span className="shrink-0 rounded-full bg-indigo-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          {t('project.currentBadge')}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                      {p.preset} · {p.defaultAspectRatio} ·{' '}
                      {t('project.cutsCount', { count: p.cutCount })} ·{' '}
                      {new Date(p.updatedAt).toLocaleString(lang === 'ko' ? 'ko-KR' : 'en-US')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      void deleteProject(p.id)
                      showToast(t('project.deleted'))
                    }}
                    className="shrink-0 rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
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
      </div>
    </div>
  )
}
