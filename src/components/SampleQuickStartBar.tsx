import { FilePlus2, FileText, Play, X } from 'lucide-react'
import { trackEvent } from '@/adapters/analytics'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface SampleQuickStartBarProps {
  onOpenScriptImport: () => void
  onOpenAnimatic: () => void
  onDismiss: () => void
}

/** Non-blocking quick-start banner shown on the initial sample board before any user edit. */
export function SampleQuickStartBar({
  onOpenScriptImport,
  onOpenAnimatic,
  onDismiss,
}: SampleQuickStartBarProps) {
  const { activeFormat, createProject, showToast } = useFrameieaStore()
  const { t } = useT()

  const handleStartBlank = () => {
    void createProject(activeFormat).then((created) => {
      if (created) showToast(t('quickstart.blankCreatedToast'))
    })
  }

  return (
    <div
      data-testid="sample-quickstart-bar"
      className="no-print flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-indigo-200/70 bg-indigo-50/70 px-3 py-1.5 text-xs dark:border-indigo-900/50 dark:bg-indigo-950/30 sm:px-4"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="shrink-0 rounded-full bg-indigo-600/10 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300">
          {t('quickstart.badge')}
        </span>
        <span className="truncate text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
          {t('quickstart.hint')}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          data-testid="quickstart-script-btn"
          onClick={onOpenScriptImport}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-indigo-500"
        >
          <FileText className="h-3 w-3 shrink-0" />
          <span>{t('quickstart.pasteScript')}</span>
        </button>

        <button
          type="button"
          data-testid="quickstart-animatic-btn"
          onClick={() => {
            trackEvent('animatic_play')
            onOpenAnimatic()
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-indigo-800/70 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-indigo-500"
        >
          <Play className="h-3 w-3 shrink-0 text-indigo-500" />
          <span>{t('quickstart.playAnimatic')}</span>
        </button>

        <button
          type="button"
          data-testid="quickstart-blank-btn"
          onClick={handleStartBlank}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
        >
          <FilePlus2 className="h-3 w-3 shrink-0" />
          <span>{t('quickstart.startBlank')}</span>
        </button>

        <button
          type="button"
          data-testid="quickstart-dismiss-btn"
          onClick={onDismiss}
          title={t('quickstart.dismiss')}
          aria-label={t('quickstart.dismiss')}
          className="tap rounded-lg p-1 text-zinc-500 dark:text-zinc-400 transition hover:bg-indigo-100/80 hover:text-zinc-700 dark:hover:bg-indigo-900/50 dark:hover:text-zinc-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}
