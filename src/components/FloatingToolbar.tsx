import {
  ArrowUpRight,
  Eraser,
  Hand,
  Lock,
  MessageSquarePlus,
  MousePointer2,
  PenTool,
  PlusSquare,
  Square,
  Unlock,
} from 'lucide-react'
import {
  useFrameieaStore,
  type FrameieaTool,
  type SketchSubTool,
} from '@/store/useFrameieaStore'

const TOOLS: { id: FrameieaTool; label: string; shortcut: string; icon: typeof MousePointer2 }[] = [
  { id: 'select', label: '선택', shortcut: 'V', icon: MousePointer2 },
  { id: 'pan', label: '이동', shortcut: 'H', icon: Hand },
  { id: 'cut', label: '컷 추가', shortcut: 'C', icon: PlusSquare },
  { id: 'sketch', label: '스케치', shortcut: 'B', icon: PenTool },
  { id: 'bubble', label: '말풍선', shortcut: 'T', icon: MessageSquarePlus },
]

const SKETCH_MODES: { id: SketchSubTool; label: string; icon: typeof PenTool }[] = [
  { id: 'pen', label: '펜', icon: PenTool },
  { id: 'arrow', label: '동선 화살표', icon: ArrowUpRight },
  { id: 'rect', label: '구도 박스', icon: Square },
  { id: 'eraser', label: '지우개', icon: Eraser },
]

const SKETCH_COLORS = ['#18181b', '#2563eb', '#dc2626', '#16a34a']
const SKETCH_WIDTHS = [2, 4, 8]

export function FloatingToolbar() {
  const { tool, tempPan, toolLock, sketchTool, setTool, setToolLock, setSketchTool, addCut } =
    useFrameieaStore()

  const handleClick = (id: FrameieaTool) => {
    if (id === 'cut') {
      addCut()
      setTool('select')
      return
    }
    setTool(id)
  }

  return (
    <div className="no-print fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-2">
      {tool === 'sketch' && (
        <div className="flex items-center gap-2 rounded-2xl border border-zinc-200 bg-white/95 px-2.5 py-1.5 shadow-lg backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
          <div className="flex items-center gap-0.5">
            {SKETCH_MODES.map((m) => {
              const Icon = m.icon
              const active = sketchTool.mode === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSketchTool({ mode: m.id })}
                  title={m.label}
                  className={`rounded-lg p-1.5 transition ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              )
            })}
          </div>
          <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700" />
          <div className="flex items-center gap-1.5">
            {SKETCH_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setSketchTool({ color: c, mode: sketchTool.mode === 'eraser' ? 'pen' : sketchTool.mode })}
                style={{ backgroundColor: c }}
                className={`h-4 w-4 rounded-full border transition ${
                  sketchTool.color === c && sketchTool.mode !== 'eraser'
                    ? 'scale-110 border-indigo-500 ring-2 ring-indigo-500/40'
                    : 'border-zinc-300 dark:border-zinc-600'
                }`}
                title={`색상 ${c}`}
              />
            ))}
          </div>
          <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700" />
          <div className="flex items-center gap-1">
            {SKETCH_WIDTHS.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setSketchTool({ width: w })}
                className={`flex h-6 w-6 items-center justify-center rounded-lg transition ${
                  sketchTool.width === w
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
                title={`두께 ${w}px`}
              >
                <span
                  className="rounded-full bg-current"
                  style={{ width: Math.min(12, w + 2), height: Math.min(12, w + 2) }}
                />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-1 rounded-2xl border border-zinc-200 bg-white/95 p-1.5 shadow-xl backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
        {TOOLS.map((t) => {
          const Icon = t.icon
          const active = (tempPan && t.id === 'pan') || (!tempPan && tool === t.id)
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => handleClick(t.id)}
              title={`${t.label} (${t.shortcut})`}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                active
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">{t.label}</span>
              <kbd className="rounded bg-black/10 px-1 text-[10px] dark:bg-white/10">{t.shortcut}</kbd>
            </button>
          )
        })}

        <div className="mx-0.5 h-5 w-px bg-zinc-200 dark:bg-zinc-800" />
        <button
          type="button"
          onClick={() => setToolLock(!toolLock)}
          title={toolLock ? '도구 잠금 해제 (말풍선 1회 배치 후 선택 복귀)' : '도구 잠금 (말풍선 연속 배치)'}
          className={`rounded-xl p-2 transition ${
            toolLock
              ? 'bg-indigo-600 text-white'
              : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
          }`}
        >
          {toolLock ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  )
}
