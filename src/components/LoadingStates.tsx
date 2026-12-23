import { useEffect, useState } from 'react'
import { useT } from '@/i18n/useT'

const SLOW_LOAD_MS = 8_000

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-300 border-t-indigo-500 dark:border-zinc-700 dark:border-t-indigo-400"
    />
  )
}

/** Shown while a screen is being downloaded. Fades in late so fast loads do not flicker. */
export function ScreenLoading() {
  const { t } = useT()
  return (
    <div
      role="progressbar"
      aria-label={t('load.screen')}
      className="appear-late no-print pointer-events-none fixed inset-0 z-40 flex items-center justify-center"
    >
      <span className="rounded-2xl bg-white p-3 shadow-lg dark:bg-zinc-900">
        <Spinner />
      </span>
    </div>
  )
}

interface WorkspaceLoadingProps {
  failed: boolean
  /** Opens the studio although the saved boards could not be read. */
  onContinue: () => void
}

/** Stands in for the studio until the saved board is there, so nobody edits the wrong one. */
export function WorkspaceLoading({ failed, onContinue }: WorkspaceLoadingProps) {
  const { t } = useT()
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_LOAD_MS)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div
      data-testid="workspace-loading"
      className="flex h-full flex-1 flex-col items-center justify-center gap-3 p-6 text-center"
    >
      {!failed && (
        <div className="appear-late flex flex-col items-center gap-3">
          <Spinner />
          <p role="status" className="text-xs text-zinc-600 dark:text-zinc-300">
            {t(slow ? 'load.workspaceSlow' : 'load.workspace')}
          </p>
        </div>
      )}
      {failed && (
        <div role="alert" className="max-w-sm">
          <h1 className="text-sm font-semibold">{t('load.workspaceFailedTitle')}</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
            {t('load.workspaceFailedBody')}
          </p>
        </div>
      )}
      {(failed || slow) && (
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {t('load.reload')}
          </button>
          {failed && (
            <button
              type="button"
              onClick={onContinue}
              className="rounded-xl border border-zinc-300 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {t('load.continueAnyway')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
