import { useState } from 'react'
import { Copy, CopyPlus, ImagePlus, Trash2, X } from 'lucide-react'
import { fileToDataUrl } from '@/adapters/browserStorage'
import { formatCutForExternalTool, type ExternalHandoffTarget } from '@/core/handoff'
import { ACT_META, getActLabel, STORY_ACT_ORDER } from '@/core/storyArc'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import type { StoryboardAspectRatio, StoryboardPreset } from '@/types/storyboard'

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
    selectedCutId,
    inspectorOpen,
    setInspectorOpen,
    updateDocMeta,
    updateDirection,
    updateNarrative,
    updateExternalBrief,
    duplicateCut,
    removeCut,
    attachImage,
    setActiveCandidate,
    removeCandidate,
    showToast,
  } = useFrameieaStore()

  const { lang, t } = useT()
  const isKo = lang === 'ko'
  const [tab, setTab] = useState<'story' | 'visual'>('story')
  const [aiTarget, setAiTarget] = useState<ExternalHandoffTarget>('midjourney')

  if (!inspectorOpen) return null

  const aspectOptions: { value: StoryboardAspectRatio; label: string }[] = [
    { value: 'webtoon', label: isKo ? '웹툰 (3:4)' : 'Webtoon (3:4)' },
    { value: '16:9', label: isKo ? '와이드 (16:9)' : 'Wide (16:9)' },
    { value: '9:16', label: isKo ? '쇼츠 (9:16)' : 'Shorts (9:16)' },
    { value: '4:3', label: isKo ? '클래식 (4:3)' : 'Classic (4:3)' },
    { value: '1:1', label: isKo ? '정방형 (1:1)' : 'Square (1:1)' },
  ]

  const cutIdx = doc.cuts.findIndex((c) => c.id === selectedCutId)
  const cut = cutIdx >= 0 ? doc.cuts[cutIdx] : undefined

  const handleCopyBrief = async () => {
    if (!cut) return
    const promptText = formatCutForExternalTool(cut, cutIdx, aiTarget, {
      defaultAspectRatio: doc.defaultAspectRatio,
    })
    await navigator.clipboard.writeText(promptText)
    showToast(t('inspector.promptCopied', { target: aiTarget }))
  }

  const handleUploadTake = async (file?: File) => {
    if (!cut || !file) return
    const url = await fileToDataUrl(file)
    attachImage(cut.id, url)
    showToast(t('inspector.takeAdded'))
  }

  const selectCls =
    'w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-900'

  return (
    <aside className="no-print flex h-full w-72 shrink-0 flex-col border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950 xl:w-80 max-lg:fixed max-lg:bottom-0 max-lg:right-0 max-lg:top-12 max-lg:z-30 max-lg:shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
        {cut ? (
          <>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Cut Inspector
              </span>
              <h2 className="text-sm font-semibold">CUT {String(cutIdx + 1).padStart(2, '0')}</h2>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => duplicateCut(cut.id)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                title={t('board.duplicateCut')}
              >
                <CopyPlus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => removeCut(cut.id)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
                title={t('board.deleteCut')}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                title={`${t('inspector.closePanel')} (])`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </>
        ) : (
          <>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Document Settings
              </span>
              <h2 className="text-sm font-semibold">{t('inspector.docFormatTitle')}</h2>
            </div>
            <button
              type="button"
              onClick={() => setInspectorOpen(false)}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>

      {/* 2-Tab Switcher when a cut is selected */}
      {cut && (
        <div className="border-b border-zinc-100 px-4 py-2 dark:border-zinc-800">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1 text-xs font-medium dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setTab('story')}
              className={`rounded-lg py-1.5 transition ${
                tab === 'story'
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {isKo ? '스토리 · 연출' : 'Story · Direction'}
            </button>
            <button
              type="button"
              onClick={() => setTab('visual')}
              className={`rounded-lg py-1.5 transition ${
                tab === 'visual'
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {isKo
                ? `비주얼 · AI (${cut.visuals.candidates.length})`
                : `Visuals · AI (${cut.visuals.candidates.length})`}
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 text-xs">
        {!cut ? (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block font-medium text-zinc-500">
                {t('inspector.presetLabel')}
              </label>
              <select
                value={doc.preset}
                onChange={(e) => updateDocMeta({ preset: e.target.value as StoryboardPreset })}
                className={selectCls}
              >
                <option value="webtoon">webtoon</option>
                <option value="standard">standard</option>
                <option value="shorts">shorts</option>
                <option value="animation">animation</option>
              </select>
            </div>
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
                  onChange={(e) => updateDocMeta({ fps: Math.max(1, Number(e.target.value) || 24) })}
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
                  max={240}
                  step={8}
                  value={doc.defaultGutterPx ?? 64}
                  onChange={(e) =>
                    updateDocMeta({ defaultGutterPx: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 dark:border-zinc-800"
                />
              </div>
            </div>
          </div>
        ) : tab === 'story' ? (
          <div className="space-y-5 pb-6">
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
                    value={cut.direction.aspectRatio ?? doc.defaultAspectRatio}
                    onChange={(e) =>
                      updateDirection(cut.id, {
                        aspectRatio: e.target.value as StoryboardAspectRatio,
                      })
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
                    value={((cut.direction.durationMs ?? 2500) / 1000).toFixed(1)}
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
                      px: cut.direction.gutterAfterPx ?? doc.defaultGutterPx ?? 64,
                    })}
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={240}
                    step={8}
                    value={cut.direction.gutterAfterPx ?? doc.defaultGutterPx ?? 64}
                    onChange={(e) =>
                      updateDirection(cut.id, { gutterAfterPx: Number(e.target.value) })
                    }
                    className="mt-2 w-full accent-indigo-600"
                  />
                </div>
              </div>
            </section>
          </div>
        ) : (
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
                    onChange={(e) => void handleUploadTake(e.target.files?.[0])}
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
        )}
      </div>
    </aside>
  )
}
