import { useState } from 'react'
import { Copy, Download, FileCode, FileSpreadsheet, FileText, Image, Printer, X } from 'lucide-react'
import {
  exportAufJson,
  exportBatchPrompts,
  exportCsvShotlist,
  exportCutsPngZip,
  exportMarkdownShotlist,
  exportWebtoonZip,
} from '@/adapters/browserExport'
import { formatAllCutsForExternalTool, type ExternalHandoffTarget } from '@/core/handoff'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import { useT } from '@/i18n/useT'

interface ExportModalProps {
  open: boolean
  onClose: () => void
}

const AI_EXPORT_TARGETS: { value: ExternalHandoffTarget; label: string }[] = [
  { value: 'midjourney', label: 'Midjourney (--ar 포함)' },
  { value: 'kling_video', label: 'Kling Video Prompt' },
  { value: 'runway_video', label: 'Runway Gen-3/4 Prompt' },
  { value: 'veo_video', label: 'Google Veo Prompt' },
  { value: 'comfy_external', label: 'ComfyUI Batch JSON' },
]

export function ExportModal({ open, onClose }: ExportModalProps) {
  const { doc, showToast } = useFrameieaStore()
  const { t } = useT()
  const [aiTarget, setAiTarget] = useState<ExternalHandoffTarget>('midjourney')
  const [busy, setBusy] = useState(false)

  if (!open) return null

  const runZip = async (fn: () => Promise<void>, label: string) => {
    setBusy(true)
    try {
      await fn()
      showToast(t('export.zipDone', { label }))
    } finally {
      setBusy(false)
    }
  }

  const handleCopyAllPrompts = async () => {
    const text = formatAllCutsForExternalTool(doc, aiTarget)
    await navigator.clipboard.writeText(text)
    showToast(t('export.promptsCopied', { count: doc.cuts.length, target: aiTarget }))
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold">
            <Download className="h-4 w-4 text-indigo-500" />
            <span>{t('export.title', { count: doc.cuts.length })}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 text-xs">
          {/* Visuals */}
          <section>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {t('export.sectionVisual')}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void runZip(() => exportCutsPngZip(doc, 1280), t('export.cutsPng'))}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 p-3 text-left hover:border-indigo-500 dark:border-zinc-800"
              >
                <Image className="h-4 w-4 text-indigo-500" />
                <div>
                  <div className="font-semibold">{t('export.cutsPng')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.cutsPngDesc')}</div>
                </div>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runZip(() => exportWebtoonZip(doc, 800), t('export.webtoon800'))}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 p-3 text-left hover:border-indigo-500 dark:border-zinc-800"
              >
                <Image className="h-4 w-4 text-indigo-500" />
                <div>
                  <div className="font-semibold">{t('export.webtoon800')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.webtoon800Desc')}</div>
                </div>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runZip(() => exportWebtoonZip(doc, 1600), t('export.webtoon1600'))}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 p-3 text-left hover:border-indigo-500 dark:border-zinc-800"
              >
                <Image className="h-4 w-4 text-indigo-500" />
                <div>
                  <div className="font-semibold">{t('export.webtoon1600')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.webtoon1600Desc')}</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  window.print()
                }}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 p-3 text-left hover:border-indigo-500 dark:border-zinc-800"
              >
                <Printer className="h-4 w-4 text-indigo-500" />
                <div>
                  <div className="font-semibold">{t('export.pdf')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.pdfDesc')}</div>
                </div>
              </button>
            </div>
          </section>

          {/* Production Docs */}
          <section>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {t('export.sectionDocs')}
            </h3>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  exportMarkdownShotlist(doc)
                  showToast(t('export.mdSaved'))
                }}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 p-2.5 text-left hover:border-indigo-500 dark:border-zinc-800"
              >
                <FileText className="h-4 w-4 text-emerald-500" />
                <div>
                  <div className="font-semibold">Markdown</div>
                  <div className="text-[10px] text-zinc-500">{t('export.mdDesc')}</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  exportCsvShotlist(doc)
                  showToast(t('export.csvSaved'))
                }}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 p-2.5 text-left hover:border-indigo-500 dark:border-zinc-800"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
                <div>
                  <div className="font-semibold">CSV (Excel)</div>
                  <div className="text-[10px] text-zinc-500">{t('export.csvDesc')}</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  exportAufJson(doc)
                  showToast(t('export.aufSaved'))
                }}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 p-2.5 text-left hover:border-indigo-500 dark:border-zinc-800"
              >
                <FileCode className="h-4 w-4 text-emerald-500" />
                <div>
                  <div className="font-semibold">.auf.json</div>
                  <div className="text-[10px] text-zinc-500">{t('export.aufDesc')}</div>
                </div>
              </button>
            </div>
          </section>

          {/* AI Batch Export */}
          <section>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {t('export.sectionAi')}
            </h3>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
              <select
                value={aiTarget}
                onChange={(e) => setAiTarget(e.target.value as ExternalHandoffTarget)}
                className="flex-1 rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 dark:border-zinc-700"
              >
                {AI_EXPORT_TARGETS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.value === 'midjourney' ? t('export.mjLabel') : item.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleCopyAllPrompts()}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {t('export.copyAll')}
              </button>
              <button
                type="button"
                onClick={() => {
                  exportBatchPrompts(doc, aiTarget)
                  showToast(t('export.promptsSaved', { target: aiTarget }))
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
              >
                <Download className="h-3.5 w-3.5" />
                {t('export.saveFile')}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
