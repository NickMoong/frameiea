import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Eye,
  EyeOff,
  GitCompare,
  History,
  MessageSquare,
  MessageSquarePlus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  X,
} from 'lucide-react'
import { Dialog } from '@/components/Dialog'
import { isImeKey } from '@/core/keyboard'
import { getBoardPrivacyMode, getReviewComments } from '@/core/review'
import { diffStoryboardSnapshots } from '@/core/snapshots'
import { getLocaleTag } from '@/i18n'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface ReviewAndHistoryModalProps {
  open: boolean
  onClose: () => void
  initialTab?: 'review' | 'snapshots'
}

export function ReviewAndHistoryModal({
  open,
  onClose,
  initialTab = 'review',
}: ReviewAndHistoryModalProps) {
  const {
    doc,
    selectedCutId,
    reviewPinsVisible,
    reviewPinMode,
    reviewerNickname,
    snapshots,
    selectCut,
    setReviewPinsVisible,
    setReviewPinMode,
    setReviewerNickname,
    addReviewComment,
    replyReviewComment,
    toggleResolveReviewComment,
    removeReviewComment,
    refreshSnapshots,
    createSnapshot,
    restoreSnapshot,
    deleteSnapshot,
    showToast,
    showUndoToast,
    askConfirm,
  } = useFrameieaStore()
  const { t, lang } = useT()

  const [tab, setTab] = useState<'review' | 'snapshots'>(initialTab)
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all')
  const [quickComment, setQuickComment] = useState('')
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({})
  const [snapLabel, setSnapLabel] = useState('')
  const [snapNote, setSnapNote] = useState('')
  const [selectedSnapId, setSelectedSnapId] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setTab(initialTab)
    void refreshSnapshots(doc.id)
  }, [doc.id, initialTab, open, refreshSnapshots])

  const comments = useMemo(() => getReviewComments(doc), [doc])
  const filteredComments = useMemo(() => {
    if (filter === 'open') return comments.filter((c) => !c.resolved)
    if (filter === 'resolved') return comments.filter((c) => c.resolved)
    return comments
  }, [comments, filter])

  const selectedSnapshot = useMemo(
    () => snapshots.find((s) => s.id === selectedSnapId) ?? snapshots[0] ?? null,
    [selectedSnapId, snapshots],
  )

  const diffSummary = useMemo(
    () => (selectedSnapshot ? diffStoryboardSnapshots(selectedSnapshot.doc, doc) : null),
    [doc, selectedSnapshot],
  )

  if (!open) return null

  const targetCut = doc.cuts.find((c) => c.id === selectedCutId) ?? doc.cuts[0]
  const privacyMode = getBoardPrivacyMode(doc)
  const openCount = comments.filter((c) => !c.resolved).length

  const handleQuickAddComment = () => {
    if (!targetCut || !quickComment.trim()) return
    const id = addReviewComment(targetCut.id, 50, 50, quickComment)
    if (id) {
      setQuickComment('')
      showToast(t('review.pinAddedToast'))
    }
  }

  const handleDeleteSnapshot = async (snapshotId: string, label: string) => {
    const accepted = await askConfirm({
      title: t('confirm.deleteSnapshotTitle', { label }),
      body: t('confirm.deleteSnapshotBody'),
      confirmLabel: t('confirm.delete'),
    })
    if (accepted) await deleteSnapshot(snapshotId)
  }

  const handleSaveSnapshot = async () => {
    const label = snapLabel.trim() || `v${snapshots.length + 1} (${t('project.cutsCount', { count: doc.cuts.length })})`
    const snap = await createSnapshot(label, snapNote)
    setSnapLabel('')
    setSnapNote('')
    setSelectedSnapId(snap.id)
    showToast(t('snapshot.savedToast', { label: snap.label }))
  }

  return (
    <Dialog
      label={t('review.modalTitle')}
      onClose={onClose}
      testId="review-history-modal"
      className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
    >
      {/* Header */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 font-semibold">
          <History className="h-4 w-4 shrink-0 text-indigo-500" />
          <span className="truncate">{t('review.modalTitle')}</span>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
            {privacyMode === 'collab_review' ? t('cloud.modeCollabShort') : t('cloud.modeE2eeShort')}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('script.cancel')}
          className="tap rounded-lg p-1 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <div className="flex gap-1.5">
          <button
            type="button"
            data-testid="review-tab-btn"
            onClick={() => setTab('review')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'review'
                ? 'bg-indigo-600 text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>{t('review.tabComments', { count: openCount })}</span>
          </button>
          <button
            type="button"
            data-testid="snapshots-tab-btn"
            onClick={() => setTab('snapshots')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'snapshots'
                ? 'bg-indigo-600 text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            <GitCompare className="h-3.5 w-3.5" />
            <span>{t('snapshot.tabTitle', { count: snapshots.length })}</span>
          </button>
        </div>

        {tab === 'review' && (
          <button
            type="button"
            onClick={() => setReviewPinsVisible(!reviewPinsVisible)}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {reviewPinsVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>{reviewPinsVisible ? t('review.hidePins') : t('review.showPins')}</span>
          </button>
        )}
      </div>

      {/* Tab 1: Async Pin Comments Review */}
      {tab === 'review' && (
        <div className="space-y-4">
          {/* Guest Nickname + Drop Pin Action (Zero Login Required) */}
          <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 dark:border-zinc-800 dark:bg-zinc-950/40 sm:flex-row sm:items-center">
            <div className="flex-1">
              <label className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                {t('review.nicknameLabel')}
              </label>
              <input
                aria-label={t('review.nicknameLabel')}
                data-testid="reviewer-nickname-input"
                value={reviewerNickname}
                onChange={(e) => setReviewerNickname(e.target.value)}
                placeholder={t('review.nicknamePlaceholder')}
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>
            <button
              type="button"
              data-testid="toggle-drop-pin-mode-btn"
              onClick={() => {
                setReviewPinMode(!reviewPinMode)
                onClose()
              }}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 sm:mt-4"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>{t('review.dropPinModeBtn')}</span>
            </button>
          </div>

          {/* Quick Add Comment on Selected Cut */}
          {targetCut && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                data-testid="quick-add-review-input"
                value={quickComment}
                onChange={(e) => setQuickComment(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isImeKey(e.nativeEvent)) {
                    e.preventDefault()
                    handleQuickAddComment()
                  }
                }}
                placeholder={t('review.quickAddPlaceholder', {
                  num: String(targetCut.order + 1).padStart(2, '0'),
                })}
                aria-label={t('review.quickAddPlaceholder', {
                  num: String(targetCut.order + 1).padStart(2, '0'),
                })}
                className="flex-1 rounded-lg border border-zinc-200 bg-transparent px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
              />
              <button
                type="button"
                data-testid="quick-add-review-btn"
                disabled={!quickComment.trim()}
                onClick={handleQuickAddComment}
                className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-600 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900"
              >
                <Send className="h-3 w-3" />
                <span>{t('review.postBtn')}</span>
              </button>
            </div>
          )}

          {/* Filter pills */}
          <div className="flex items-center gap-1.5 text-[11px]">
            {(['all', 'open', 'resolved'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                  filter === f
                    ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {t(`review.filter.${f}`)}
              </button>
            ))}
          </div>

          {filteredComments.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-500 dark:text-zinc-400 dark:border-zinc-800">
              {t('review.empty')}
            </p>
          ) : (
            <div className="space-y-2.5">
              {filteredComments.map((pin) => {
                const cutIdx = doc.cuts.findIndex((c) => c.id === pin.cutId)
                const cutLabel =
                  cutIdx >= 0 ? `CUT ${String(cutIdx + 1).padStart(2, '0')}` : 'CUT'
                const draft = replyDrafts[pin.id] ?? ''
                return (
                  <div
                    key={pin.id}
                    data-review-item-id={pin.id}
                    className={`rounded-xl border p-3 text-xs ${
                      pin.resolved
                        ? 'border-emerald-200/80 bg-emerald-50/30 dark:border-emerald-900/40 dark:bg-emerald-950/10'
                        : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            selectCut(pin.cutId)
                            onClose()
                          }}
                          className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 hover:bg-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300"
                        >
                          {cutLabel} ({Math.round(pin.x)}%, {Math.round(pin.y)}%)
                        </button>
                        <span className="font-semibold text-zinc-800 dark:text-zinc-100">
                          {pin.author}
                        </span>
                        {pin.resolved && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                            {t('review.resolvedBadge')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          data-testid="review-resolve-btn"
                          onClick={() => toggleResolveReviewComment(pin.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-0.5 text-[11px] font-medium text-zinc-600 hover:border-emerald-400 hover:text-emerald-600 dark:border-zinc-700 dark:text-zinc-300"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>{pin.resolved ? t('review.reopenBtn') : t('review.resolveBtn')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            removeReviewComment(pin.id)
                            showUndoToast(t('review.deleted'))
                          }}
                          aria-label={t('review.deleteBtn')}
                          className="rounded p-1 text-zinc-500 dark:text-zinc-400 hover:bg-red-50 hover:text-red-500"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-1.5 text-zinc-700 dark:text-zinc-200">{pin.text}</p>

                    {pin.replies.length > 0 && (
                      <div className="mt-2 space-y-1 border-l-2 border-indigo-200 pl-2.5 dark:border-indigo-900">
                        {pin.replies.map((rep) => (
                          <div key={rep.id} className="text-[11px]">
                            <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                              {rep.author}:{' '}
                            </span>
                            <span className="text-zinc-600 dark:text-zinc-400">{rep.text}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-2 flex items-center gap-1.5">
                      <input
                        data-testid="review-reply-input"
                        value={draft}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [pin.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !isImeKey(e.nativeEvent) && draft.trim()) {
                            e.preventDefault()
                            replyReviewComment(pin.id, draft)
                            setReplyDrafts((prev) => ({ ...prev, [pin.id]: '' }))
                          }
                        }}
                        placeholder={t('review.replyPlaceholder')}
                        aria-label={t('review.replyPlaceholder')}
                        className="flex-1 rounded-lg border border-zinc-200 bg-transparent px-2 py-1 text-[11px] focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
                      />
                      <button
                        type="button"
                        disabled={!draft.trim()}
                        onClick={() => {
                          if (!draft.trim()) return
                          replyReviewComment(pin.id, draft)
                          setReplyDrafts((prev) => ({ ...prev, [pin.id]: '' }))
                        }}
                        className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
                      >
                        {t('review.replyBtn')}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Version Snapshots & Cut-Level Diff */}
      {tab === 'snapshots' && (
        <div className="space-y-4">
          {/* Save New Milestone Snapshot */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 dark:border-zinc-800 dark:bg-zinc-950/40">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                data-testid="snapshot-label-input"
                value={snapLabel}
                onChange={(e) => setSnapLabel(e.target.value)}
                placeholder={t('snapshot.labelPlaceholder')}
                aria-label={t('snapshot.labelPlaceholder')}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
              />
              <input
                value={snapNote}
                onChange={(e) => setSnapNote(e.target.value)}
                placeholder={t('snapshot.notePlaceholder')}
                aria-label={t('snapshot.notePlaceholder')}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
              />
              <button
                type="button"
                data-testid="snapshot-save-btn"
                onClick={() => void handleSaveSnapshot()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{t('snapshot.saveBtn')}</span>
              </button>
            </div>
          </div>

          {snapshots.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-500 dark:text-zinc-400 dark:border-zinc-800">
              {t('snapshot.empty')}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
              {/* Snapshot List */}
              <div className="space-y-1.5 md:col-span-2">
                {snapshots.map((snap) => {
                  const active = selectedSnapshot?.id === snap.id
                  return (
                    <div
                      key={snap.id}
                      data-snapshot-id={snap.id}
                      onClick={() => setSelectedSnapId(snap.id)}
                      className={`relative cursor-pointer rounded-xl border p-2.5 text-xs transition ${
                        active
                          ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                          : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800'
                      }`}
                    >
                      <button
                        type="button"
                        aria-label={snap.label}
                        aria-pressed={active}
                        className="pointer-events-none absolute inset-0 rounded-xl"
                      />
                      <div className="flex items-start justify-between gap-1">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {snap.label}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void handleDeleteSnapshot(snap.id, snap.label)
                          }}
                          aria-label={t('review.deleteBtn')}
                          className="tap rounded p-1 text-zinc-500 dark:text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      {snap.note && (
                        <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">{snap.note}</p>
                      )}
                      <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span>
                          {t('rail.cutsSummary', {
                            count: snap.cutCount,
                            sec: (snap.totalDurationMs / 1000).toFixed(1),
                          })}
                        </span>
                        <span>
                          {new Date(snap.createdAt).toLocaleString(getLocaleTag(lang), {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Cut-Level Structural Diff Inspector */}
              {selectedSnapshot && diffSummary && (
                <div
                  data-testid="snapshot-diff-panel"
                  className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/40 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950/40 md:col-span-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {t('snapshot.diffTitle', { label: selectedSnapshot.label })}
                      </h4>
                      <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[11px]">
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          +{t('snapshot.added', { count: diffSummary.added })}
                        </span>
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                          ~{t('snapshot.modified', { count: diffSummary.modified })}
                        </span>
                        <span className="rounded bg-red-100 px-1.5 py-0.5 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                          -{t('snapshot.removed', { count: diffSummary.removed })}
                        </span>
                        <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                          Δ {(diffSummary.durationDeltaMs / 1000).toFixed(1)}s
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="snapshot-restore-btn"
                      onClick={() => {
                        if (restoreSnapshot(selectedSnapshot.id)) {
                          showUndoToast(t('snapshot.restoredToast', { label: selectedSnapshot.label }))
                          onClose()
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-indigo-600 dark:bg-zinc-100 dark:text-zinc-900"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{t('snapshot.restoreBtn')}</span>
                    </button>
                  </div>

                  <div className="max-h-60 space-y-1.5 overflow-y-auto">
                    {diffSummary.items.map((item) => (
                      <div
                        key={`${item.status}:${item.cutId}`}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                          item.status === 'added'
                            ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/50 dark:bg-emerald-950/20'
                            : item.status === 'removed'
                              ? 'border-red-200 bg-red-50/50 dark:border-red-900/50 dark:bg-red-950/20'
                              : item.status === 'modified'
                                ? 'border-amber-200 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20'
                                : 'border-zinc-200/70 bg-white/70 opacity-65 dark:border-zinc-800 dark:bg-zinc-900/50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-mono font-semibold">
                            {item.status === 'added'
                              ? `+ CUT ${String((item.targetIndex ?? 0) + 1).padStart(2, '0')}`
                              : item.status === 'removed'
                                ? `- CUT ${String((item.baseIndex ?? 0) + 1).padStart(2, '0')}`
                                : `CUT ${String((item.targetIndex ?? 0) + 1).padStart(2, '0')}`}
                          </span>
                          {item.changedFields.length > 0 && (
                            <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300">
                              {item.changedFields.join(', ')}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-zinc-600 dark:text-zinc-300">
                          {item.targetPreview || item.basePreview}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Dialog>
  )
}
