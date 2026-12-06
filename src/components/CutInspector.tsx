import { useState } from 'react'
import { Copy, CopyPlus, ImagePlus, Trash2, X } from 'lucide-react'
import { fileToDataUrl } from '@/adapters/browserStorage'
import { formatCutForExternalTool, type ExternalHandoffTarget } from '@/core/handoff'
import { ACT_META, STORY_ACT_ORDER } from '@/core/storyArc'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import type { StoryboardAspectRatio, StoryboardPreset } from '@/types/storyboard'

const SHOT_OPTIONS = ['EWS', 'WS', 'MS', 'CU', 'ECU']
const ANGLE_OPTIONS = ['Eye', 'High', 'Low', 'Dutch', "Bird's Eye"]
const MOVE_OPTIONS = ['Static', 'Pan', 'Tilt', 'Zoom In', 'Zoom Out', 'Tracking']
const ASPECT_OPTIONS: { value: StoryboardAspectRatio; label: string }[] = [
  { value: 'webtoon', label: '웹툰 (3:4)' },
  { value: '16:9', label: '와이드 (16:9)' },
  { value: '9:16', label: '쇼츠 (9:16)' },
  { value: '4:3', label: '클래식 (4:3)' },
  { value: '1:1', label: '정방형 (1:1)' },
]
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

  const [aiTarget, setAiTarget] = useState<ExternalHandoffTarget>('midjourney')

  if (!inspectorOpen) return null

  const cutIdx = doc.cuts.findIndex((c) => c.id === selectedCutId)
  const cut = cutIdx >= 0 ? doc.cuts[cutIdx] : undefined

  const handleCopyBrief = async () => {
    if (!cut) return
    const promptText = formatCutForExternalTool(cut, cutIdx, aiTarget, {
      defaultAspectRatio: doc.defaultAspectRatio,
    })
    await navigator.clipboard.writeText(promptText)
    showToast(`${aiTarget} 프롬프트를 복사했습니다.`)
  }

  const handleUploadTake = async (file?: File) => {
    if (!cut || !file) return
    const url = await fileToDataUrl(file)
    attachImage(cut.id, url)
    showToast('새 이미지 버전(Take)을 추가했습니다.')
  }

  return (
    <aside className="no-print fixed right-0 top-14 z-20 h-[calc(100vh-3.5rem)] w-80 overflow-y-auto border-l border-zinc-200 bg-white/95 p-4 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95 lg:sticky">
      <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
        {cut ? (
          <>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Cut Inspector
              </span>
              <h2 className="text-sm font-semibold">CUT {String(cutIdx + 1).padStart(2, '0')}</h2>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => duplicateCut(cut.id)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                title="컷 복제"
              >
                <CopyPlus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => removeCut(cut.id)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
                title="컷 삭제"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                title="패널 닫기"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </>
        ) : (
          <>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Document Settings
              </span>
              <h2 className="text-sm font-semibold">문서 기본 포맷</h2>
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

      {!cut ? (
        <div className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium text-zinc-500">포맷 프리셋</label>
            <select
              value={doc.preset}
              onChange={(e) => updateDocMeta({ preset: e.target.value as StoryboardPreset })}
              className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 dark:border-zinc-800"
            >
              <option value="webtoon">webtoon</option>
              <option value="standard">standard</option>
              <option value="shorts">shorts</option>
              <option value="animation">animation</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium text-zinc-500">기본 화면 비율</label>
            <select
              value={doc.defaultAspectRatio}
              onChange={(e) =>
                updateDocMeta({ defaultAspectRatio: e.target.value as StoryboardAspectRatio })
              }
              className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 dark:border-zinc-800"
            >
              {ASPECT_OPTIONS.map((opt) => (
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
              <label className="mb-1 block font-medium text-zinc-500">기본 여백(px)</label>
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
      ) : (
        <div className="space-y-5 pb-20 text-xs">
          {/* Visual Takes */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                비주얼 버전 (Takes · {cut.visuals.candidates.length})
              </span>
              <label className="flex cursor-pointer items-center gap-1 rounded-md border border-zinc-200 px-2 py-0.5 text-[11px] hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
                <ImagePlus className="h-3 w-3" />
                버전 추가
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
                        title="버전 삭제"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-zinc-200 p-2.5 text-center text-[11px] text-zinc-400 dark:border-zinc-800">
                이미지를 드롭하거나 Ctrl+V로 여러 시안을 비교해 보세요.
              </p>
            )}
          </section>

          {/* Direction */}
          <section className="space-y-2.5">
            <span className="block font-semibold text-zinc-700 dark:text-zinc-200">
              화면 비율 & 연출 (Direction)
            </span>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500">화면 비율</label>
                <select
                  value={cut.direction.aspectRatio ?? doc.defaultAspectRatio}
                  onChange={(e) =>
                    updateDirection(cut.id, { aspectRatio: e.target.value as StoryboardAspectRatio })
                  }
                  className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 dark:border-zinc-800"
                >
                  {ASPECT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500">샷 사이즈</label>
                <select
                  value={cut.direction.shotSize || 'MS'}
                  onChange={(e) => updateDirection(cut.id, { shotSize: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 dark:border-zinc-800"
                >
                  {SHOT_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500">카메라 앵글</label>
                <select
                  value={cut.direction.cameraAngle || 'Eye'}
                  onChange={(e) => updateDirection(cut.id, { cameraAngle: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 dark:border-zinc-800"
                >
                  {ANGLE_OPTIONS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500">카메라 무브</label>
                <select
                  value={cut.direction.cameraMove || 'Static'}
                  onChange={(e) => updateDirection(cut.id, { cameraMove: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 dark:border-zinc-800"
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
                <label className="mb-1 block text-[11px] text-zinc-500">재생 시간 (초)</label>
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
                  컷 여백 ({cut.direction.gutterAfterPx ?? doc.defaultGutterPx ?? 64}px)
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

          {/* Narrative */}
          <section className="space-y-2">
            <span className="block font-semibold text-zinc-700 dark:text-zinc-200">
              서사 · 사운드 (Narrative)
            </span>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-500">스토리 막 (Story Act)</label>
              <div className="grid grid-cols-4 gap-1">
                {STORY_ACT_ORDER.map((act) => {
                  const meta = ACT_META[act]
                  const active = cut.narrative.act === act
                  return (
                    <button
                      key={act}
                      type="button"
                      onClick={() =>
                        updateNarrative(cut.id, { act: active ? undefined : act })
                      }
                      className={`rounded-lg border px-1.5 py-1 text-[11px] font-medium transition ${
                        active
                          ? `${meta.badgeClass} ${meta.borderClass}`
                          : 'border-zinc-200 text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900'
                      }`}
                    >
                      {meta.label}
                    </button>
                  )
                })}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-500">지문 / 액션</label>
              <textarea
                rows={2}
                value={cut.narrative.action}
                onChange={(e) => updateNarrative(cut.id, { action: e.target.value })}
                placeholder="장면 연출..."
                className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-500">대사</label>
              <input
                value={cut.narrative.dialogue}
                onChange={(e) => updateNarrative(cut.id, { dialogue: e.target.value })}
                placeholder="대사..."
                className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-500">나레이션</label>
              <input
                value={cut.narrative.narration}
                onChange={(e) => updateNarrative(cut.id, { narration: e.target.value })}
                placeholder="나레이션..."
                className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-500">효과음 (SFX)</label>
              <input
                value={cut.narrative.sfx}
                onChange={(e) => updateNarrative(cut.id, { sfx: e.target.value })}
                placeholder="예: 쏴아아—, 콰앙!"
                className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
              />
            </div>
          </section>

          {/* AI Handoff */}
          <section className="space-y-2">
            <span className="block font-semibold text-zinc-700 dark:text-zinc-200">
              AI 프롬프트 핸드오프
            </span>
            <textarea
              rows={2}
              value={cut.externalBrief ?? ''}
              onChange={(e) => updateExternalBrief(cut.id, e.target.value)}
              placeholder="영문 시네마틱 프롬프트 오버라이드 (비워두면 지문 자동 사용)"
              className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
            />
            <div className="flex items-center gap-1.5">
              <select
                value={aiTarget}
                onChange={(e) => setAiTarget(e.target.value as ExternalHandoffTarget)}
                className="flex-1 rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 dark:border-zinc-800"
              >
                {AI_TARGETS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleCopyBrief()}
                className="flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
              >
                <Copy className="h-3 w-3" />
                복사
              </button>
            </div>
          </section>
        </div>
      )}
    </aside>
  )
}
