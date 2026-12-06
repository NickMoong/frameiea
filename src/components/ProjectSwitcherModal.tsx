import { useState } from 'react'
import { FolderOpen, Plus, Trash2, X } from 'lucide-react'
import { FRAMEIEA_PRESETS, type FrameieaPresetKey } from '@/core/presets'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface ProjectSwitcherModalProps {
  open: boolean
  onClose: () => void
}

export function ProjectSwitcherModal({ open, onClose }: ProjectSwitcherModalProps) {
  const { doc, projects, createProject, switchProject, deleteProject, showToast } =
    useFrameieaStore()
  const [newTitle, setNewTitle] = useState('')

  if (!open) return null

  const handleCreate = async (presetKey: FrameieaPresetKey) => {
    await createProject(presetKey, newTitle.trim() || undefined)
    setNewTitle('')
    showToast('새 프로젝트를 생성했습니다.')
    onClose()
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold">
            <FolderOpen className="h-4 w-4 text-indigo-500" />
            <span>로컬 프로젝트 & 포맷 프리셋</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* New Project by Format Preset */}
        <div className="mb-6">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              새 콘티 시작하기 (포맷 선택)
            </h3>
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="새 프로젝트 제목 (선택)..."
              className="w-48 rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
            />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {FRAMEIEA_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => void handleCreate(preset.key)}
                className="flex flex-col items-start rounded-xl border border-zinc-200 p-3 text-left transition hover:border-indigo-500 hover:bg-indigo-50/40 dark:border-zinc-800 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/20"
              >
                <div className="mb-1 flex w-full items-center justify-between">
                  <span className="text-xs font-semibold">{preset.label}</span>
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    {preset.badge}
                  </span>
                </div>
                <p className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                  {preset.description}
                </p>
                <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  <Plus className="h-3 w-3" />
                  이 포맷으로 생성
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Existing Projects */}
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            저장된 로컬 프로젝트 ({projects.length})
          </h3>
          <div className="space-y-1.5">
            {projects.map((p) => {
              const isCurrent = p.id === doc.id
              return (
                <div
                  key={p.id}
                  onClick={() => {
                    void switchProject(p.id)
                    onClose()
                  }}
                  className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 transition ${
                    isCurrent
                      ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/20'
                      : 'border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold">{p.title}</span>
                      {isCurrent && (
                        <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          현재 열림
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {p.preset} · {p.defaultAspectRatio} · {p.cutCount}컷 ·{' '}
                      {new Date(p.updatedAt).toLocaleString('ko-KR')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      void deleteProject(p.id)
                      showToast('프로젝트를 삭제했습니다.')
                    }}
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
                    title="프로젝트 삭제"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
