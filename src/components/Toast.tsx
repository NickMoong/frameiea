import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

/** Status messages. Sits above every dialog, and stays mounted so screen readers announce it. */
export function Toast() {
  const toast = useFrameieaStore((s) => s.toast)
  const doc = useFrameieaStore((s) => s.doc)
  const undo = useFrameieaStore((s) => s.undo)
  const clearToast = useFrameieaStore((s) => s.clearToast)
  const { t } = useT()
  // Once the board changed again, "undo" would revert that later edit instead.
  const canUndo = Boolean(toast?.undoFor && toast.undoFor === doc)

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print pointer-events-none fixed inset-x-4 top-16 z-[70] flex justify-center"
    >
      {toast && (
        <div
          className={`pointer-events-auto flex max-w-full items-center gap-3 rounded-2xl px-4 py-2 text-center text-xs font-medium shadow-lg ${
            toast.tone === 'error'
              ? 'bg-red-600 text-white'
              : 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
          }`}
        >
          <span>{toast.message}</span>
          {canUndo && (
            <button
              type="button"
              data-testid="toast-undo-btn"
              onClick={() => {
                undo()
                clearToast()
              }}
              className="shrink-0 rounded-lg bg-white/15 px-2 py-1 font-semibold underline-offset-2 hover:underline dark:bg-zinc-900/10"
            >
              {t('toast.undo')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
