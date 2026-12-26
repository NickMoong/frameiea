import { useState } from 'react'
import { Check, CheckCircle2, MessageSquarePlus, Send, Trash2, X } from 'lucide-react'
import { isImeKey } from '@/core/keyboard'
import { getReviewComments, type ReviewPinComment } from '@/core/review'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface ReviewPinsLayerProps {
  cutId: string
}

export function ReviewPinsLayer({ cutId }: ReviewPinsLayerProps) {
  const {
    doc,
    reviewPinsVisible,
    reviewPinMode,
    setReviewPinMode,
    addReviewComment,
    replyReviewComment,
    toggleResolveReviewComment,
    removeReviewComment,
    showToast,
  } = useFrameieaStore()
  const { t } = useT()

  const [draftPos, setDraftPos] = useState<{ x: number; y: number } | null>(null)
  const [draftText, setDraftText] = useState('')
  const [openPinId, setOpenPinId] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')

  const allComments = getReviewComments(doc)
  const cutPins = allComments.filter((c) => c.cutId === cutId)

  if (!reviewPinMode && (!reviewPinsVisible || cutPins.length === 0)) {
    return null
  }

  const handleDropSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!reviewPinMode) return
    e.stopPropagation()
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100))
    const y = Math.max(5, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100))
    setDraftPos({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 })
    setDraftText('')
    setOpenPinId(null)
  }

  const handleSaveDraft = () => {
    if (!draftPos || !draftText.trim()) return
    const id = addReviewComment(cutId, draftPos.x, draftPos.y, draftText)
    if (id) {
      showToast(t('review.pinAddedToast'))
      setDraftPos(null)
      setDraftText('')
      setReviewPinMode(false)
      setOpenPinId(id)
    }
  }

  const activePin: ReviewPinComment | undefined = openPinId
    ? cutPins.find((p) => p.id === openPinId)
    : undefined

  return (
    <div
      data-testid="review-pins-layer"
      onClick={handleDropSurfaceClick}
      className={`no-print absolute inset-0 z-20 ${
        reviewPinMode ? 'cursor-crosshair bg-indigo-500/10 ring-2 ring-inset ring-indigo-500/70' : 'pointer-events-none'
      }`}
    >
      {reviewPinMode && !draftPos && (
        <div className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-indigo-600/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow">
          <MessageSquarePlus className="h-3 w-3" />
          <span>{t('review.dropPinHint')}</span>
        </div>
      )}

      {/* Existing Pins */}
      {reviewPinsVisible &&
        cutPins.map((pin, idx) => (
          <button
            key={pin.id}
            type="button"
            data-review-pin-id={pin.id}
            onClick={(e) => {
              e.stopPropagation()
              setDraftPos(null)
              setOpenPinId((cur) => (cur === pin.id ? null : pin.id))
              setReplyText('')
            }}
            style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
            title={`${pin.author}: ${pin.text}`}
            aria-label={`Review pin #${idx + 1}: ${pin.author}`}
            className={`pointer-events-auto absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-white shadow-md transition hover:scale-110 ${
              pin.resolved ? 'bg-emerald-500' : 'bg-indigo-600'
            }`}
          >
            {pin.resolved ? <Check className="h-3 w-3" /> : idx + 1}
          </button>
        ))}

      {/* Inline Draft Composer */}
      {draftPos && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            left: `${Math.min(72, Math.max(28, draftPos.x))}%`,
            top: `${Math.min(75, Math.max(22, draftPos.y))}%`,
          }}
          className="pointer-events-auto absolute z-30 w-56 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-indigo-300 bg-white p-2.5 text-xs shadow-xl dark:border-indigo-700 dark:bg-zinc-900"
        >
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">
            <span>{t('review.newPinTitle')}</span>
            <button
              type="button"
              onClick={() => setDraftPos(null)}
              aria-label={t('script.cancel')}
              className="rounded p-0.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-700"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          <textarea
            rows={2}
            autoFocus
            data-testid="pin-draft-textarea"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault()
                handleSaveDraft()
              }
            }}
            placeholder={t('review.commentPlaceholder')}
            aria-label={t('review.commentPlaceholder')}
            className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent p-1.5 text-[11px] focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
          />
          <div className="mt-1.5 flex justify-end gap-1">
            <button
              type="button"
              onClick={() => setDraftPos(null)}
              aria-label={t('script.cancel')}
              className="rounded-md px-2 py-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {t('script.cancel')}
            </button>
            <button
              type="button"
              data-testid="pin-draft-submit-btn"
              disabled={!draftText.trim()}
              onClick={handleSaveDraft}
              className="rounded-md bg-indigo-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
            >
              {t('review.postBtn')}
            </button>
          </div>
        </div>
      )}

      {/* Active Pin Thread Popover */}
      {activePin && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            left: `${Math.min(72, Math.max(28, activePin.x))}%`,
            top: `${Math.min(75, Math.max(24, activePin.y))}%`,
          }}
          className="pointer-events-auto absolute z-30 w-60 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-zinc-200 bg-white p-2.5 text-[11px] shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
        >
          <div className="mb-1 flex items-center justify-between gap-1">
            <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
              {activePin.author}
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => toggleResolveReviewComment(activePin.id)}
                title={activePin.resolved ? t('review.reopenBtn') : t('review.resolveBtn')}
                className={`rounded p-1 transition ${
                  activePin.resolved
                    ? 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                    : 'text-zinc-500 dark:text-zinc-400 hover:bg-emerald-50 hover:text-emerald-600'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  removeReviewComment(activePin.id)
                  setOpenPinId(null)
                }}
                title={t('review.deleteBtn')}
                className="rounded p-1 text-zinc-500 dark:text-zinc-400 hover:bg-red-50 hover:text-red-500"
              >
                <Trash2 className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setOpenPinId(null)}
                className="rounded p-1 text-zinc-500 dark:text-zinc-400 hover:text-zinc-700"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
          <p className="leading-snug text-zinc-700 dark:text-zinc-200">{activePin.text}</p>

          {activePin.replies.length > 0 && (
            <div className="mt-2 space-y-1 border-t border-zinc-100 pt-1.5 dark:border-zinc-800">
              {activePin.replies.map((rep) => (
                <div key={rep.id} className="rounded bg-zinc-50 px-1.5 py-1 dark:bg-zinc-950">
                  <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                    {rep.author}:{' '}
                  </span>
                  <span className="text-zinc-600 dark:text-zinc-400">{rep.text}</span>
                </div>
              ))}
            </div>
          )}

          <div className="mt-2 flex items-center gap-1">
            <input
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isImeKey(e.nativeEvent) && replyText.trim()) {
                  e.preventDefault()
                  replyReviewComment(activePin.id, replyText)
                  setReplyText('')
                }
              }}
              placeholder={t('review.replyPlaceholder')}
              aria-label={t('review.replyPlaceholder')}
              className="min-w-0 flex-1 rounded-md border border-zinc-200 bg-transparent px-1.5 py-1 text-[11px] focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
            />
            <button
              type="button"
              disabled={!replyText.trim()}
              onClick={() => {
                if (!replyText.trim()) return
                replyReviewComment(activePin.id, replyText)
                setReplyText('')
              }}
              className="rounded-md bg-indigo-600 p-1 text-white hover:bg-indigo-500 disabled:opacity-40"
              aria-label={t('review.replyBtn')}
            >
              <Send className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
