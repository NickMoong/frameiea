import { useState } from 'react'
import {
  Copy,
  CopyPlus,
  ImagePlus,
  Maximize2,
  Merge,
  Plus,
  Scissors,
  Sparkles,
  Tag,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
import { fileToDataUrl } from '@/adapters/browserStorage'
import { FRAMEIEA_FORMATS, getFormatDisplay, getFormatMeta, projectStoryForFormat } from '@/core/formats'
import { formatCutForExternalTool, type ExternalHandoffTarget } from '@/core/handoff'
import { makeStoryboardId } from '@/core/schema'
import { ACT_META, getActLabel, STORY_ACT_ORDER } from '@/core/storyArc'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import type { FrameieaFormatId, StoryboardAspectRatio } from '@/types/storyboard'

const SHOT_OPTIONS = ['EWS', 'WS', 'MS', 'CU', 'ECU']
const ANGLE_OPTIONS = ['Eye', 'High', 'Low', 'Dutch', "Bird's Eye"]
const MOVE_OPTIONS = ['Static', 'Pan', 'Tilt', 'Zoom In', 'Zoom Out', 'Tracking']
const AI_TARGETS: { value: ExternalHandoffTarget; label: string }[] = [
  { value: 'midjourney', label: 'Midjourney' },
  { value: 'kling_video', label: 'Kling Video' },
  { value: 'runway_video', label: 'Runway Gen-3/4' },
  { value: 'veo_video', label: 'Google Veo' },
  { value: 'comfy_external', label: 'ComfyUI JSON' },
]

export function CutInspector() {
  const {
    doc,
    activeFormat,
    selectedCutId,
    inspectorOpen,
    setInspectorOpen,
    setActiveFormat,
    applyFormatToAllCuts,
    setFocusCutId,
    updateDocMeta,
    updateStyleBible,
    addCharacterAnchor,
    removeCharacterAnchor,
    updateDirection,
    updateNarrative,
    updateExternalBrief,
    addCutRef,
    removeCutRef,
    duplicateCut,
    splitCut,
    mergeWithNextCut,
    removeCut,
    attachImage,
    setActiveCandidate,
    removeCandidate,
    showToast,
  } = useFrameieaStore()

  const { lang, t } = useT()
  const [tab, setTab] = useState<'story' | 'visual' | 'doc'>('story')
  const [aiTarget, setAiTarget] = useState<ExternalHandoffTarget>('midjourney')
  const [anchorName, setAnchorName] = useState('')
  const [anchorSummary, setAnchorSummary] = useState('')
  const [cutRefTitle, setCutRefTitle] = useState('')

  if (!inspectorOpen) return null

  const aspectOptions: { value: StoryboardAspectRatio; label: string }[] = [
    { value: 'webtoon', label: t('ratio.webtoon') },
    { value: '16:9', label: t('ratio.16_9') },
    { value: '9:16', label: t('ratio.9_16') },
    { value: '4:3', label: t('ratio.4_3') },
    { value: '1:1', label: t('ratio.1_1') },
  ]

  const formatMeta = getFormatMeta(activeFormat)
  const formatDisplay = getFormatDisplay(formatMeta, lang)
  const projection = projectStoryForFormat(doc, activeFormat)

  const cutIdx = doc.cuts.findIndex((c) => c.id === selectedCutId)
  const cut = cutIdx >= 0 ? doc.cuts[cutIdx] : undefined
  const projectedCut = cutIdx >= 0 ? projection.cuts[cutIdx] : undefined

  const handleCopyBrief = async () => {
    if (!cut) return
    const promptText = formatCutForExternalTool(cut, cutIdx, aiTarget, {
      defaultAspectRatio: doc.defaultAspectRatio,
      styleBible: doc.styleBible,
      characterAnchors: doc.characterAnchors,
      formatId: activeFormat,
      fps: doc.fps,
    })
    try {
      await navigator.clipboard.writeText(promptText)
      showToast(t('inspector.promptCopied', { target: aiTarget }))
    } catch {
      showToast(t('clipboard.copyFailed'), 'error')
    }
  }

  const handleUploadTake = async (file?: File) => {
    if (!cut || !file) return
    try {
      const url = await fileToDataUrl(file)
      attachImage(cut.id, url)
      showToast(t('inspector.takeAdded'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('inspector.uploadError'), 'error')
    }
  }

  const handleAddAnchor = () => {
    const title = anchorName.trim()
    if (!title) return
    addCharacterAnchor({
      id: makeStoryboardId('ref'),
      title,
      type: 'Character',
      summary: anchorSummary.trim() || undefined,
    })
    setAnchorName('')
    setAnchorSummary('')
  }

  const handleAddCutRef = () => {
    if (!cut) return
    const title = cutRefTitle.trim()
    if (!title) return
    addCutRef(cut.id, {
      id: makeStoryboardId('ref'),
      title,
    })
    setCutRefTitle('')
  }

  const selectCls =
    'w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-900'

  const showDocumentPanel = !cut || tab === 'doc'

  const ratioOverrideValue =
    cut &&
    cut.direction.aspectRatio !== undefined &&
    cut.direction.aspectRatio !== doc.defaultAspectRatio
      ? cut.direction.aspectRatio
      : ''

  return (
    <>
      <div
        onClick={() => setInspectorOpen(false)}
        aria-hidden="true"
        className="no-print fixed inset-0 top-12 z-20 bg-black/40 backdrop-blur-[1px] lg:hidden"
      />

      <aside
        aria-label={t('inspector.header')}
        className="no-print flex h-full w-72 shrink-0 flex-col border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950 xl:w-80 max-lg:fixed max-lg:bottom-0 max-lg:right-0 max-lg:top-12 max-lg:z-30 max-lg:shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
          {cut ? (
            <>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {t('inspector.header')}
                </span>
                <h2 className="text-sm font-semibold">CUT {String(cutIdx + 1).padStart(2, '0')}</h2>
              </div>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => setFocusCutId(cut.id)}
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-400"
                  title={t('board.focusStage')}
                  aria-label={t('board.focusStage')}
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => duplicateCut(cut.id)}
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  title={t('board.duplicateCut')}
                  aria-label={t('board.duplicateCut')}
                >
                  <CopyPlus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeCut(cut.id)}
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
                  title={t('board.deleteCut')}
                  aria-label={t('board.deleteCut')}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorOpen(false)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  title={`${t('inspector.closePanel')} (])`}
                  aria-label={t('inspector.closePanel')}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          ) : (
            <>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  {t('inspector.docHeader')}
                </span>
                <h2 className="text-sm font-semibold">{t('inspector.docFormatTitle')}</h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                title={`${t('inspector.closePanel')} (])`}
                aria-label={t('inspector.closePanel')}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>

        {/* 3-Tab Switcher when a cut is selected */}
        {cut && (
          <div className="border-b border-zinc-100 px-3 py-2 dark:border-zinc-800">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-zinc-100 p-1 text-[11px] font-medium dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setTab('story')}
                className={`rounded-lg px-1.5 py-1.5 leading-tight transition ${
                  tab === 'story'
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {t('inspector.tabStory')}
              </button>
              <button
                type="button"
                onClick={() => setTab('visual')}
                className={`rounded-lg px-1.5 py-1.5 leading-tight transition ${
                  tab === 'visual'
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {t('inspector.tabVisual', { count: cut.visuals.candidates.length })}
              </button>
              <button
                type="button"
                onClick={() => setTab('doc')}
                className={`rounded-lg px-1.5 py-1.5 leading-tight transition ${
                  tab === 'doc'
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {t('inspector.docHeader')}
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 text-xs">
          {showDocumentPanel ? (
            <div className="space-y-5 pb-6">
              {/* Format Projection & Defaults */}
              <section className="space-y-3">
                <span className="block font-semibold text-zinc-700 dark:text-zinc-200">
                  {t('inspector.docFormatTitle')}
                </span>
                <div>
                  <label className="mb-1 block font-medium text-zinc-500">
                    {t('inspector.presetLabel')}
                  </label>
                  <select
                    value={activeFormat}
                    onChange={(e) => {
                      const nextFmt = e.target.value as FrameieaFormatId
                      setActiveFormat(nextFmt)
                      const nextDisplay = getFormatDisplay(getFormatMeta(nextFmt), lang)
                      showToast(t('format.switchToast', { label: nextDisplay.label }))
                    }}
                    className={selectCls}
                  >
                    {FRAMEIEA_FORMATS.map((fmt) => {
                      const display = getFormatDisplay(fmt, lang)
                      return (
                        <option key={fmt.id} value={fmt.id}>
                          {display.label} ({fmt.shortBadge})
                        </option>
                      )
                    })}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    applyFormatToAllCuts(activeFormat)
                    showToast(t('inspector.applyFormatDefaultsDone', { label: formatDisplay.label }))
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-50/70 px-3 py-2 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-950/40 dark:text-indigo-300 dark:hover:bg-indigo-950/70"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {t('inspector.applyFormatDefaults')}
                </button>

                <div>
                  <label className="mb-1 block font-medium text-zinc-500">
                    {t('inspector.defaultRatioLabel')}
                  </label>
                  <select
                    value={doc.defaultAspectRatio}
                    onChange={(e) =>
                      updateDocMeta({ defaultAspectRatio: e.target.value as StoryboardAspectRatio })
                    }
                    className={selectCls}
                  >
                    {aspectOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block font-medium text-zinc-500">FPS</label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={doc.fps}
                      onChange={(e) =>
                        updateDocMeta({ fps: Math.max(1, Number(e.target.value) || 24) })
                      }
                      className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 dark:border-zinc-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-zinc-500">
                      {t('inspector.defaultGutterLabel')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      step={8}
                      value={doc.defaultGutterPx ?? formatMeta.defaultGutterPx}
                      onChange={(e) => {
                        const raw = Number(e.target.value)
                        const clamped = Number.isFinite(raw) ? Math.max(0, Math.min(200, raw)) : 0
                        updateDocMeta({ defaultGutterPx: clamped })
                      }}
                      className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 dark:border-zinc-800"
                    />
                  </div>
                </div>
              </section>

              {/* Style Bible */}
              <section className="space-y-2.5 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                <span className="block font-semibold text-zinc-700 dark:text-zinc-200">
                  {t('inspector.styleBibleTitle')}
                </span>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.visualStyle')}
                  </label>
                  <textarea
                    rows={2}
                    value={doc.styleBible?.visualStyle ?? ''}
                    onChange={(e) => updateStyleBible({ visualStyle: e.target.value })}
                    placeholder={t('inspector.visualStylePlaceholder')}
                    className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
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
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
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
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.continuityNotes')}
                  </label>
                  <textarea
                    rows={2}
                    value={doc.styleBible?.continuityNotes ?? ''}
                    onChange={(e) => updateStyleBible({ continuityNotes: e.target.value })}
                    placeholder={t('inspector.continuityPlaceholder')}
                    className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>
              </section>

              {/* Character Anchors */}
              <section className="space-y-2.5 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                <span className="block font-semibold text-zinc-700 dark:text-zinc-200">
                  {t('inspector.characterAnchorsTitle', {
                    count: doc.characterAnchors?.length ?? 0,
                  })}
                </span>

                {(doc.characterAnchors ?? []).length > 0 && (
                  <div className="space-y-1.5">
                    {(doc.characterAnchors ?? []).map((anchor) => (
                      <div
                        key={anchor.id}
                        className="flex items-start justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-900/60"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold text-zinc-800 dark:text-zinc-100">
                            {anchor.title}
                          </div>
                          {anchor.summary && (
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                              {anchor.summary}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCharacterAnchor(anchor.id)}
                          className="shrink-0 rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
                          title={t('board.deleteCut')}
                          aria-label={anchor.title}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5 rounded-xl border border-dashed border-zinc-200 p-2.5 dark:border-zinc-800">
                  <input
                    value={anchorName}
                    onChange={(e) => setAnchorName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddAnchor()
                      }
                    }}
                    placeholder={t('inspector.anchorNamePlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                  <input
                    value={anchorSummary}
                    onChange={(e) => setAnchorSummary(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddAnchor()
                      }
                    }}
                    placeholder={t('inspector.anchorSummaryPlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                  <button
                    type="button"
                    onClick={handleAddAnchor}
                    disabled={!anchorName.trim()}
                    className="flex w-full items-center justify-center gap-1 rounded-lg bg-zinc-900 py-1.5 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                  >
                    <UserPlus className="h-3 w-3" />
                    {t('inspector.addAnchor')}
                  </button>
                </div>
              </section>
            </div>
          ) : tab === 'story' && cut ? (
            <div className="space-y-5 pb-6">
              {/* Quick Beat Actions: Focus Stage, Split, Merge */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setFocusCutId(cut.id)}
                  className="flex items-center justify-center gap-1 rounded-xl border border-indigo-500/30 bg-indigo-50/70 px-2 py-1.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-950/40 dark:text-indigo-300"
                  title={t('board.focusStage')}
                >
                  <Maximize2 className="h-3 w-3 shrink-0" />
                  <span className="truncate">{t('stage.title')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    splitCut(cut.id)
                    showToast(t('inspector.splitDone'))
                  }}
                  className="flex items-center justify-center gap-1 rounded-xl border border-zinc-200 px-2 py-1.5 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
                  title={t('inspector.splitBeat')}
                >
                  <Scissors className="h-3 w-3 shrink-0" />
                  <span className="truncate">{t('inspector.splitBeat')}</span>
                </button>
                <button
                  type="button"
                  disabled={cutIdx >= doc.cuts.length - 1}
                  onClick={() => {
                    mergeWithNextCut(cut.id)
                    showToast(t('inspector.mergeDone'))
                  }}
                  className="flex items-center justify-center gap-1 rounded-xl border border-zinc-200 px-2 py-1.5 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-35 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
                  title={t('inspector.mergeNext')}
                >
                  <Merge className="h-3 w-3 shrink-0" />
                  <span className="truncate">{t('inspector.mergeNext')}</span>
                </button>
              </div>

              {/* Story Act & Narrative */}
              <section className="space-y-2.5">
                <div>
                  <label className="mb-1.5 block font-semibold text-zinc-700 dark:text-zinc-200">
                    {t('inspector.storyAct')}
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {STORY_ACT_ORDER.map((act) => {
                      const meta = ACT_META[act]
                      const active = cut.narrative.act === act
                      return (
                        <button
                          key={act}
                          type="button"
                          onClick={() => updateNarrative(cut.id, { act: active ? undefined : act })}
                          className={`rounded-lg border px-1.5 py-1 text-[11px] font-medium transition ${
                            active
                              ? `${meta.badgeClass} ${meta.borderClass}`
                              : 'border-zinc-200 text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900'
                          }`}
                        >
                          {getActLabel(act, lang)}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.actionLabel')}
                  </label>
                  <textarea
                    rows={3}
                    value={cut.narrative.action}
                    onChange={(e) => updateNarrative(cut.id, { action: e.target.value })}
                    placeholder={t('inspector.actionPlaceholder')}
                    className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.dialogueLabel')}
                  </label>
                  <input
                    value={cut.narrative.dialogue}
                    onChange={(e) => updateNarrative(cut.id, { dialogue: e.target.value })}
                    placeholder={t('inspector.dialoguePlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.narrationLabel')}
                  </label>
                  <input
                    value={cut.narrative.narration}
                    onChange={(e) => updateNarrative(cut.id, { narration: e.target.value })}
                    placeholder={t('inspector.narrationPlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.sfxLabel')}
                  </label>
                  <input
                    value={cut.narrative.sfx}
                    onChange={(e) => updateNarrative(cut.id, { sfx: e.target.value })}
                    placeholder={t('inspector.sfxPlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.captionLabel')}
                  </label>
                  <input
                    value={cut.narrative.caption}
                    onChange={(e) => updateNarrative(cut.id, { caption: e.target.value })}
                    placeholder={t('inspector.captionPlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.notesLabel')}
                  </label>
                  <textarea
                    rows={2}
                    value={cut.narrative.notes ?? ''}
                    onChange={(e) => updateNarrative(cut.id, { notes: e.target.value })}
                    placeholder={t('inspector.notesPlaceholder')}
                    className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>
              </section>

              {/* Direction */}
              <section className="space-y-2.5 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                <span className="block font-semibold text-zinc-700 dark:text-zinc-200">
                  {t('inspector.directionTitle')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">
                      {t('inspector.aspectRatio')}
                    </label>
                    <select
                      value={ratioOverrideValue}
                      onChange={(e) =>
                        updateDirection(cut.id, {
                          aspectRatio: e.target.value
                            ? (e.target.value as StoryboardAspectRatio)
                            : undefined,
                        })
                      }
                      className={selectCls}
                    >
                      <option value="">
                        {t('inspector.inheritFormat', { ratio: formatMeta.shortBadge })}
                      </option>
                      {aspectOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">
                      {t('inspector.shotSize')}
                    </label>
                    <select
                      value={cut.direction.shotSize || 'MS'}
                      onChange={(e) => updateDirection(cut.id, { shotSize: e.target.value })}
                      className={selectCls}
                    >
                      {SHOT_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">
                      {t('inspector.cameraAngle')}
                    </label>
                    <select
                      value={cut.direction.cameraAngle || 'Eye'}
                      onChange={(e) => updateDirection(cut.id, { cameraAngle: e.target.value })}
                      className={selectCls}
                    >
                      {ANGLE_OPTIONS.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">
                      {t('inspector.cameraMove')}
                    </label>
                    <select
                      value={cut.direction.cameraMove || 'Static'}
                      onChange={(e) => updateDirection(cut.id, { cameraMove: e.target.value })}
                      className={selectCls}
                    >
                      {MOVE_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">
                      {t('inspector.durationSec')}
                    </label>
                    <input
                      type="number"
                      min={0.3}
                      max={30}
                      step={0.5}
                      value={(
                        (projectedCut?.effectiveDurationMs ??
                          cut.direction.durationMs ??
                          formatMeta.defaultDurationMs) / 1000
                      ).toFixed(1)}
                      onChange={(e) => {
                        const sec = Math.max(0.3, Number.parseFloat(e.target.value) || 2.5)
                        updateDirection(cut.id, { durationMs: Math.round(sec * 1000) })
                      }}
                      className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 dark:border-zinc-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">
                      {t('inspector.cutGutter', {
                        px:
                          projectedCut?.effectiveGutterPx ??
                          cut.direction.gutterAfterPx ??
                          formatMeta.defaultGutterPx,
                      })}
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={240}
                      step={8}
                      value={
                        projectedCut?.effectiveGutterPx ??
                        cut.direction.gutterAfterPx ??
                        formatMeta.defaultGutterPx
                      }
                      onChange={(e) =>
                        updateDirection(cut.id, { gutterAfterPx: Number(e.target.value) })
                      }
                      className="mt-2 w-full accent-indigo-600"
                    />
                  </div>
                </div>
              </section>
            </div>
          ) : cut ? (
            <div className="space-y-5 pb-6">
              {/* Visual Takes */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                    {t('inspector.visualTakes', { count: cut.visuals.candidates.length })}
                  </span>
                  <label className="flex cursor-pointer items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
                    <ImagePlus className="h-3 w-3" />
                    {t('inspector.addTake')}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadTake(e.target.files?.[0])
                        e.target.value = ''
                      }}
                    />
                  </label>
                </div>
                {cut.visuals.candidates.length > 0 ? (
                  <div className="grid grid-cols-3 gap-1.5">
                    {cut.visuals.candidates.map((cand, idx) => {
                      const active =
                        (cut.visuals.activeCandidateId ?? cut.visuals.candidates[0]?.id) === cand.id
                      return (
                        <div
                          key={cand.id}
                          onClick={() => setActiveCandidate(cut.id, cand.id)}
                          className={`group relative cursor-pointer overflow-hidden rounded-lg border transition ${
                            active
                              ? 'border-indigo-500 ring-2 ring-indigo-500/30'
                              : 'border-zinc-200 opacity-75 hover:opacity-100 dark:border-zinc-800'
                          }`}
                        >
                          <img src={cand.url} alt="" className="h-14 w-full object-cover" />
                          <span className="absolute bottom-0.5 left-0.5 rounded bg-black/70 px-1 text-[9px] font-medium text-white">
                            T{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              removeCandidate(cut.id, cand.id)
                            }}
                            className="absolute right-0.5 top-0.5 hidden rounded bg-black/70 p-0.5 text-white hover:bg-red-600 group-hover:block"
                            title={t('inspector.deleteTake')}
                            aria-label={t('inspector.deleteTake')}
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-[11px] leading-relaxed text-zinc-400 dark:border-zinc-800">
                    {t('inspector.dropHint')}
                  </p>
                )}
              </section>

              {/* Per-Cut Refs */}
              <section className="space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                <span className="block font-semibold text-zinc-700 dark:text-zinc-200">
                  {t('inspector.cutRefsTitle', { count: cut.refs.length })}
                </span>

                {cut.refs.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {cut.refs.map((ref) => (
                      <span
                        key={ref.id}
                        className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                      >
                        <Tag className="h-2.5 w-2.5 text-indigo-500" />
                        <span>{ref.title}</span>
                        <button
                          type="button"
                          onClick={() => removeCutRef(cut.id, ref.id)}
                          aria-label={ref.title}
                          className="rounded-full p-0.5 text-zinc-400 hover:text-red-500"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <input
                    value={cutRefTitle}
                    onChange={(e) => setCutRefTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddCutRef()
                      }
                    }}
                    placeholder={t('inspector.anchorNamePlaceholder')}
                    className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-transparent px-2 py-1 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                  <button
                    type="button"
                    onClick={handleAddCutRef}
                    disabled={!cutRefTitle.trim()}
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
                  >
                    <Plus className="h-3 w-3" />
                    {t('inspector.addCutRef')}
                  </button>
                </div>
              </section>

              {/* AI Handoff */}
              <section className="space-y-2.5 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                <span className="block font-semibold text-zinc-700 dark:text-zinc-200">
                  {t('inspector.aiHandoffTitle')}
                </span>
                <textarea
                  rows={4}
                  value={cut.externalBrief ?? ''}
                  onChange={(e) => updateExternalBrief(cut.id, e.target.value)}
                  placeholder={t('inspector.aiBriefPlaceholder')}
                  className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                />
                <div className="flex items-center gap-1.5">
                  <select
                    value={aiTarget}
                    onChange={(e) => setAiTarget(e.target.value as ExternalHandoffTarget)}
                    className={selectCls}
                  >
                    {AI_TARGETS.map((tgt) => (
                      <option key={tgt.value} value={tgt.value}>
                        {tgt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleCopyBrief()}
                    className="flex shrink-0 items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                  >
                    <Copy className="h-3 w-3" />
                    {t('inspector.copy')}
                  </button>
                </div>
              </section>
            </div>
          ) : null}
        </div>
      </aside>
    </>
  )
}
