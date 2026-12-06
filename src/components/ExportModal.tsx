import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Captions,
  CheckCircle2,
  Copy,
  Download,
  FileCode,
  FileSpreadsheet,
  FileText,
  Image,
  Printer,
  Share2,
  Sparkles,
  Star,
  X,
} from 'lucide-react'
import { trackEvent } from '@/adapters/analytics'
import { SITE_CONFIG } from '@/config/site'
import {
  exportAufJson,
  exportBatchPrompts,
  exportCsvShotlist,
  exportCutsPngZip,
  exportMarkdownShotlist,
  exportSnsPack,
  exportSrtSubtitles,
  exportStoryboardSheetPng,
  exportWebtoonZip,
} from '@/adapters/browserExport'
import {
  FRAMEIEA_FORMATS,
  formatTimecode,
  generateSrtFromDoc,
  getFormatDisplay,
  getFormatMeta,
  projectStoryForFormat,
  type FrameieaFormatId,
} from '@/core/formats'
import { formatAllCutsForExternalTool, type ExternalHandoffTarget } from '@/core/handoff'
import type { MessageKey } from '@/i18n'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface ExportModalProps {
  open: boolean
  onClose: () => void
}

const AI_TARGETS: ExternalHandoffTarget[] = [
  'midjourney',
  'kling_video',
  'runway_video',
  'veo_video',
  'comfy_external',
  'generic',
]

export function ExportModal({ open, onClose }: ExportModalProps) {
  const { doc, activeFormat, updateStyleBible, showToast } = useFrameieaStore()
  const { t, lang } = useT()
  const [previewFormat, setPreviewFormat] = useState<FrameieaFormatId>(activeFormat)
  const [aiTarget, setAiTarget] = useState<ExternalHandoffTarget>('midjourney')
  const [busy, setBusy] = useState(false)
  const [justExported, setJustExported] = useState(false)

  useEffect(() => {
    if (open) {
      setPreviewFormat(activeFormat)
      setJustExported(false)
    }
  }, [activeFormat, open])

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

  const projection = useMemo(
    () => projectStoryForFormat(doc, previewFormat),
    [doc, previewFormat],
  )

  if (!open) return null

  const hasCuts = doc.cuts.length > 0
  const formatMeta = getFormatMeta(previewFormat)
  const formatDisplay = getFormatDisplay(formatMeta, lang)
  const activeFormatShort = t(`format.${activeFormat}.short` as MessageKey)
  const previewFormatShort = t(`format.${previewFormat}.short` as MessageKey)

  const warnDiagnostics = projection.diagnostics.filter((d) => d.severity === 'warn')
  const seamWarningsCount = warnDiagnostics.filter((d) => d.code === 'webtoon_slice_seam').length
  const anchorCount = doc.characterAnchors?.length ?? 0

  const getAiTargetLabel = (target: ExternalHandoffTarget): string => {
    switch (target) {
      case 'midjourney':
        return t('export.mjLabel')
      case 'kling_video':
        return t('export.klingLabel')
      case 'runway_video':
        return t('export.runwayLabel')
      case 'veo_video':
        return t('export.veoLabel')
      case 'comfy_external':
        return t('export.comfyLabel')
      case 'generic':
      default:
        return t('export.genericLabel')
    }
  }

  const markExported = (exportType: string) => {
    setJustExported(true)
    trackEvent('export_done', { type: exportType, format: previewFormat })
  }

  const runZip = async (fn: () => Promise<void>, label: string, exportType: string) => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    setBusy(true)
    try {
      await fn()
      markExported(exportType)
      showToast(t('export.zipDone', { label }))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleExportSrt = () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    const srt = generateSrtFromDoc(doc, previewFormat)
    if (!srt.trim()) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    exportSrtSubtitles(doc, previewFormat)
    markExported('srt')
    showToast(t('export.srtSaved'))
  }

  const handleCopyAllPrompts = async () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    const text = formatAllCutsForExternalTool(doc, aiTarget, { formatId: previewFormat })
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable')
      }
      await navigator.clipboard.writeText(text)
      markExported(`ai_copy_${aiTarget}`)
      showToast(
        t('export.promptsCopied', {
          count: doc.cuts.length,
          target: getAiTargetLabel(aiTarget),
        }),
      )
    } catch {
      showToast(t('clipboard.copyFailed'), 'error')
    }
  }

  const handleSavePrompts = () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    exportBatchPrompts(doc, aiTarget, previewFormat)
    markExported(`ai_file_${aiTarget}`)
    showToast(t('export.promptsSaved', { target: getAiTargetLabel(aiTarget) }))
  }

  const cardBtnCls =
    'flex items-start gap-2.5 rounded-xl border border-zinc-200 p-3 text-left transition hover:border-brand hover:bg-brand-subtle disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-zinc-200 disabled:hover:bg-transparent dark:border-zinc-800 dark:hover:border-brand dark:hover:bg-brand-subtle dark:disabled:hover:border-zinc-800'

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
      >
        {/* Header */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 font-semibold">
            <Download className="h-4 w-4 shrink-0 text-brand" />
            <span className="truncate">{t('export.title', { count: doc.cuts.length })}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('animatic.close')}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Format Projection Summary & Preview Switcher */}
        <div className="mb-5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950/60">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {t('format.projectionLabel')}
              </span>
              <span className="rounded-full bg-brand-subtle px-2 py-0.5 text-[10px] font-semibold text-brand">
                {activeFormatShort}
              </span>
            </div>
            <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              {t('rail.cutsSummary', {
                count: doc.cuts.length,
                sec: (projection.totalDurationMs / 1000).toFixed(1),
              })}{' '}
              · {formatTimecode(projection.totalDurationMs)} · {formatMeta.targetAspectRatio}
            </span>
          </div>

          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {FRAMEIEA_FORMATS.map((fmt) => {
              const selected = previewFormat === fmt.id
              const shortLabel = t(`format.${fmt.id}.short` as MessageKey)
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setPreviewFormat(fmt.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    selected
                      ? 'border-brand bg-brand text-white'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-brand dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
                  }`}
                >
                  {shortLabel}
                </button>
              )
            })}
          </div>

          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            <strong className="text-zinc-700 dark:text-zinc-200">{formatDisplay.label}</strong> —{' '}
            {formatDisplay.description}
          </p>

          {/* Format Diagnostics Summary */}
          {hasCuts && (
            <div className="mt-2 border-t border-zinc-200/80 pt-2 dark:border-zinc-800">
              {warnDiagnostics.length === 0 ? (
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{t('diag.healthy')}</span>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {previewFormat === 'webtoon' && seamWarningsCount > 0
                        ? t('export.seamWarningSummary', { count: seamWarningsCount })
                        : t('diag.warningsCount', { count: warnDiagnostics.length })}
                    </span>
                  </div>
                  <ul className="space-y-0.5 pl-5 text-[11px] text-zinc-600 dark:text-zinc-300">
                    {warnDiagnostics.slice(0, 3).map((d, idx) => (
                      <li key={`${d.code}-${d.cutId ?? idx}`} className="list-disc">
                        {typeof d.cutIndex === 'number' && (
                          <span className="mr-1 font-mono font-semibold text-amber-600 dark:text-amber-400">
                            [{t('diag.cutRef', { num: d.cutIndex + 1 })}]
                          </span>
                        )}
                        {t(`diag.${d.code}` as MessageKey, { detail: d.detail ?? '' })}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Empty-Doc Guard */}
        {!hasCuts && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
            <span>{t('export.emptyDisabled')}</span>
          </div>
        )}

        <div className="space-y-5 text-xs">
          {/* Visual & Video Deliverables */}
          <section>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {t('export.sectionVisual')}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={busy || !hasCuts}
                onClick={async () => {
                  if (!hasCuts) {
                    showToast(t('export.noCutsError'), 'error')
                    return
                  }
                  setBusy(true)
                  try {
                    await exportStoryboardSheetPng(doc, previewFormat, lang)
                    markExported('remix_sheet_png')
                    showToast(t('export.remixSheetDone'))
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : t('app.loadFailed'),
                      'error',
                    )
                  } finally {
                    setBusy(false)
                  }
                }}
                className={`${cardBtnCls} border-indigo-200 bg-indigo-50/40 dark:border-indigo-900/70 dark:bg-indigo-950/20 sm:col-span-2`}
              >
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                <div className="min-w-0">
                  <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                    {t('export.remixSheet')} ({previewFormatShort})
                  </div>
                  <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                    {t('export.remixSheetDesc')}
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy || !hasCuts}
                onClick={() =>
                  void runZip(
                    () => exportCutsPngZip(doc, 1280, previewFormat, lang),
                    `${t('export.cutsPng')} (${previewFormatShort})`,
                    'cuts_png_zip',
                  )
                }
                className={cardBtnCls}
              >
                <Image className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                <div className="min-w-0">
                  <div className="font-semibold">
                    {t('export.cutsPng')} ({previewFormatShort})
                  </div>
                  <div className="text-[11px] text-zinc-500">{t('export.cutsPngDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy || !hasCuts}
                onClick={() =>
                  void runZip(
                    () => exportWebtoonZip(doc, 800, lang),
                    t('export.webtoon800'),
                    'webtoon_800_zip',
                  )
                }
                className={cardBtnCls}
              >
                <Image className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.webtoon800')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.webtoon800Desc')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy || !hasCuts}
                onClick={() =>
                  void runZip(
                    () => exportWebtoonZip(doc, 1600, lang),
                    t('export.webtoon1600'),
                    'webtoon_1600_zip',
                  )
                }
                className={cardBtnCls}
              >
                <Image className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.webtoon1600')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.webtoon1600Desc')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={!hasCuts}
                onClick={() => {
                  markExported('pdf_print')
                  onClose()
                  window.print()
                }}
                className={cardBtnCls}
              >
                <Printer className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.pdf')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.pdfDesc')}</div>
                </div>
              </button>
            </div>
          </section>

          {/* Subtitles & SNS Pack */}
          <section>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {t('export.sectionCaptions')}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={!hasCuts}
                onClick={handleExportSrt}
                className={cardBtnCls}
              >
                <Captions className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.srt')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.srtDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={!hasCuts}
                onClick={() => {
                  exportSnsPack(doc, lang)
                  markExported('sns_pack')
                  showToast(t('export.snsPackSaved'))
                }}
                className={cardBtnCls}
              >
                <Share2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.snsPack')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.snsPackDesc')}</div>
                </div>
              </button>
            </div>
          </section>

          {/* Production Docs & Project Backup */}
          <section>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {t('export.sectionDocs')}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={!hasCuts}
                onClick={() => {
                  exportMarkdownShotlist(doc, previewFormat)
                  markExported('markdown')
                  showToast(t('export.mdSaved'))
                }}
                className={cardBtnCls}
              >
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <div className="min-w-0">
                  <div className="font-semibold">Markdown (.md)</div>
                  <div className="text-[11px] text-zinc-500">{t('export.mdDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={!hasCuts}
                onClick={() => {
                  exportCsvShotlist(doc, previewFormat)
                  markExported('csv')
                  showToast(t('export.csvSaved'))
                }}
                className={cardBtnCls}
              >
                <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <div className="min-w-0">
                  <div className="font-semibold">CSV (Excel)</div>
                  <div className="text-[11px] text-zinc-500">{t('export.csvDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  exportAufJson(doc)
                  markExported('auf_json')
                  showToast(t('export.aufSaved'))
                }}
                className={`${cardBtnCls} sm:col-span-2`}
              >
                <FileCode className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <div className="min-w-0">
                  <div className="font-semibold">.auf.json</div>
                  <div className="text-[11px] text-zinc-500">{t('export.aufDesc')}</div>
                </div>
              </button>
            </div>
          </section>

          {/* AI Production Pipeline */}
          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                <span>{t('export.sectionAi')}</span>
              </h3>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {t('export.styleBibleApplied', { count: anchorCount })}
              </span>
            </div>

            <div className="space-y-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
              <div className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
                {t('inspector.styleBibleTitle')}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.visualStyle')}
                  </label>
                  <input
                    value={doc.styleBible?.visualStyle ?? ''}
                    onChange={(e) => updateStyleBible({ visualStyle: e.target.value })}
                    placeholder={t('inspector.visualStylePlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.genre')}
                  </label>
                  <input
                    value={doc.styleBible?.genre ?? ''}
                    onChange={(e) => updateStyleBible({ genre: e.target.value })}
                    placeholder={t('inspector.genrePlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.negativePrompt')}
                  </label>
                  <input
                    value={doc.styleBible?.negativePrompt ?? ''}
                    onChange={(e) => updateStyleBible({ negativePrompt: e.target.value })}
                    placeholder={t('inspector.negativePromptPlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.continuityNotes')}
                  </label>
                  <input
                    value={doc.styleBible?.continuityNotes ?? ''}
                    onChange={(e) => updateStyleBible({ continuityNotes: e.target.value })}
                    placeholder={t('inspector.continuityPlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <select
                  value={aiTarget}
                  onChange={(e) => setAiTarget(e.target.value as ExternalHandoffTarget)}
                  className="min-w-[160px] flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                >
                  {AI_TARGETS.map((target) => (
                    <option key={target} value={target}>
                      {getAiTargetLabel(target)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!hasCuts}
                  onClick={() => void handleCopyAllPrompts()}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 font-medium hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {t('export.copyAll')}
                </button>
                <button
                  type="button"
                  disabled={!hasCuts}
                  onClick={handleSavePrompts}
                  className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-zinc-100 dark:text-zinc-900"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t('export.saveFile')}
                </button>
              </div>
            </div>
          </section>

          {/* Subtle Open-Source Star Footer */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-[11px] transition ${
              justExported
                ? 'border-amber-300/80 bg-amber-50/70 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200'
                : 'border-zinc-200/80 bg-zinc-50/60 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-400'
            }`}
          >
            <span className="min-w-0 flex-1">
              {justExported ? t('export.starPromptDone') : t('export.starPrompt')}
            </span>
            <a
              href={SITE_CONFIG.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent('github_star_click', { placement: 'export_modal' })}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-400/70 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-900 shadow-sm transition hover:bg-amber-50 dark:border-amber-500/50 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-amber-950/50"
            >
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
              {t('export.starButton')}
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
