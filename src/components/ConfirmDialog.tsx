import { Dialog } from '@/components/Dialog'
import { useT } from '@/i18n/useT'
import { useFrameieaStore, type ConfirmRequest } from '@/store/useFrameieaStore'

export function ConfirmDialog({ request }: { request: ConfirmRequest }) {
  const answerConfirm = useFrameieaStore((s) => s.answerConfirm)
  const { t } = useT()

  return (
    <Dialog
      role="alertdialog"
      label={request.title}
      onClose={() => answerConfirm(false)}
      testId="confirm-dialog"
      overlayClassName="z-[60] items-center bg-black/50 p-3 sm:p-4"
      className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h2 className="break-words text-sm font-semibold text-zinc-900 dark:text-zinc-100">
        {request.title}
      </h2>
      <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
        {request.body}
      </p>
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          autoFocus
          onClick={() => answerConfirm(false)}
          className="rounded-xl border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          {t('script.cancel')}
        </button>
        <button
          type="button"
          data-testid="confirm-accept-btn"
          onClick={() => answerConfirm(true)}
          className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500"
        >
          {request.confirmLabel}
        </button>
      </div>
    </Dialog>
  )
}
