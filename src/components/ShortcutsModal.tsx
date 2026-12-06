import { useEffect } from 'react'
import { Keyboard, X } from 'lucide-react'

interface ShortcutsModalProps {
  open: boolean
  onClose: () => void
}

const GROUPS: { title: string; items: { keys: string; label: string }[] }[] = [
  {
    title: '네비게이션 & 모드',
    items: [
      { keys: 'Ctrl/Cmd + K', label: '퀵 커맨드 팔레트' },
      { keys: '1 / 2 / 3', label: 'Canvas / Board / Scroll 전환' },
      { keys: 'J / K', label: '다음 컷 / 이전 컷 이동' },
      { keys: 'Space (Hold)', label: '임시 캔버스 패닝' },
      { keys: '?', label: '단축키 안내 열기' },
    ],
  },
  {
    title: '도구 & 편집',
    items: [
      { keys: 'V / H', label: '선택 / 이동 도구' },
      { keys: 'C', label: '새 컷 추가' },
      { keys: 'B / T', label: '스케치 / 말풍선 도구' },
      { keys: 'Ctrl/Cmd + Z', label: '실행 취소 (Undo)' },
      { keys: 'Ctrl/Cmd + Shift + Z', label: '다시 실행 (Redo)' },
      { keys: 'Ctrl/Cmd + V', label: '클립보드 이미지 붙여넣기' },
      { keys: 'Delete / Backspace', label: '선택된 말풍선 삭제' },
    ],
  },
]

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, open])

  if (!open) return null

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold">
            <Keyboard className="h-4 w-4 text-indigo-500" />
            <span>키보드 단축키</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {GROUPS.map((group) => (
            <div key={group.title}>
              <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {group.title}
              </h3>
              <div className="space-y-2">
                {group.items.map((item) => (
                  <div key={item.keys} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-600 dark:text-zinc-300">{item.label}</span>
                    <kbd className="shrink-0 rounded-md border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <p className="mt-5 border-t border-zinc-100 pt-3 text-center text-[11px] text-zinc-400 dark:border-zinc-800">
          Story First, Drawing Optional — 그림이 아닌, 창작자의 스토리가 중요합니다.
        </p>
      </div>
    </div>
  )
}
