import {
  ArrowUpRight,
  Eraser,
  Grid3X3,
  Hand,
  Layers,
  Lock,
  Maximize2,
  MessageSquarePlus,
  MousePointer2,
  PenTool,
  PlusSquare,
  Sparkles,
  Square,
  Unlock,
  User,
  Users,
} from 'lucide-react'
import type { StoryStampId } from '@/core/stamps'
import { useT } from '@/i18n/useT'
import type { MessageKey } from '@/i18n'
import {
  useFrameieaStore,
  type FrameieaTool,
  type GuideMode,
  type SketchSubTool,
} from '@/store/useFrameieaStore'

const TOOLS: { id: FrameieaTool; key: MessageKey; shortcut: string; icon: typeof MousePointer2 }[] = [
  { id: 'select', key: 'tool.select', shortcut: 'V', icon: MousePointer2 },
  { id: 'pan', key: 'tool.pan', shortcut: 'H', icon: Hand },
  { id: 'cut', key: 'tool.cut', shortcut: 'C', icon: PlusSquare },
  { id: 'sketch', key: 'tool.sketch', shortcut: 'B', icon: PenTool },
  { id: 'bubble', key: 'tool.bubble', shortcut: 'T', icon: MessageSquarePlus },
]

const SKETCH_MODES: { id: SketchSubTool; key: MessageKey; icon: typeof PenTool }[] = [
  { id: 'pen', key: 'sketch.pen', icon: PenTool },
  { id: 'arrow', key: 'sketch.arrow', icon: ArrowUpRight },
  { id: 'rect', key: 'sketch.rect', icon: Square },
  { id: 'eraser', key: 'sketch.eraser', icon: Eraser },
]

const STAMP_BUTTONS: { id: StoryStampId; key: MessageKey; icon: typeof User }[] = [
  { id: 'bust', key: 'stamp.bust', icon: User },
  { id: 'two_shot', key: 'stamp.two_shot', icon: Users },
  { id: 'full_body', key: 'stamp.full_body', icon: Maximize2 },
  { id: 'focus_lines', key: 'stamp.focus_lines', icon: Sparkles },
]

const SKETCH_COLORS = ['#18181b', '#2563eb', '#dc2626', '#16a34a']
const SKETCH_WIDTHS = [2, 4, 8]

const GUIDE_KEYS: Record<GuideMode, MessageKey> = {
  none: 'guide.none',
  thirds: 'guide.thirds',
  shorts_safe: 'guide.shorts_safe',
}

export function FloatingToolbar() {
  const {
    doc,
    selectedCutId,
    tool,
    tempPan,
    toolLock,
    guideMode,
    onionSkin,
    sketchTool,
    setTool,
    setToolLock,
    setGuideMode,
    setOnionSkin,
    setSketchTool,
    addCut,
    insertStampToCut,
    showToast,
  } = useFrameieaStore()
  const { t } = useT()

  const handleClick = (id: FrameieaTool) => {
    if (id === 'cut') {
      addCut()
      setTool('select')
      return
    }
    setTool(id)
  }

  const cycleGuide = () => {
    const order: GuideMode[] = ['none', 'thirds', 'shorts_safe']
    const next = order[(order.indexOf(guideMode) + 1) % order.length]
    setGuideMode(next)
    showToast(t(GUIDE_KEYS[next]))
  }

  const handleStamp = (stampId: StoryStampId, label: string) => {
    const targetId = selectedCutId ?? doc.cuts[0]?.id
    if (!targetId) {
      showToast(t('toolbar.needCutFirst'), 'error')
      return
    }
    insertStampToCut(targetId, stampId)
    showToast(t('toolbar.stampAdded', { label }))
  }

  return (
    <div className="no-print absolute bottom-4 left-1/2 z-30 flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-col items-center gap-2">
      {tool === 'sketch' && (
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white/95 px-2.5 py-1.5 shadow-lg backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
          <div className="flex items-center gap-0.5">
            {SKETCH_MODES.map((m) => {
              const Icon = m.icon
              const active = sketchTool.mode === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSketchTool({ mode: m.id })}
                  title={t(m.key)}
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
                onClick={() =>
                  setSketchTool({
                    color: c,
                    mode: sketchTool.mode === 'eraser' ? 'pen' : sketchTool.mode,
                  })
                }
                style={{ backgroundColor: c }}
                className={`h-4 w-4 rounded-full border transition ${
                  sketchTool.color === c && sketchTool.mode !== 'eraser'
                    ? 'scale-110 border-indigo-500 ring-2 ring-indigo-500/40'
                    : 'border-zinc-300 dark:border-zinc-600'
                }`}
                title={t('toolbar.colorTitle', { color: c })}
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
                title={t('toolbar.widthTitle', { width: w })}
              >
                <span
                  className="rounded-full bg-current"
                  style={{ width: Math.min(12, w + 2), height: Math.min(12, w + 2) }}
                />
              </button>
            ))}
          </div>
          <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700" />
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={cycleGuide}
              title={t('toolbar.guideTitle', { label: t(GUIDE_KEYS[guideMode]) })}
              className={`rounded-lg p-1.5 transition ${
                guideMode !== 'none'
                  ? 'bg-indigo-600 text-white'
                  : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setOnionSkin(!onionSkin)}
              title={t('toolbar.onionTitle')}
              className={`rounded-lg p-1.5 transition ${
                onionSkin
                  ? 'bg-indigo-600 text-white'
                  : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700" />
          <div className="flex items-center gap-0.5">
            {STAMP_BUTTONS.map((st) => {
              const Icon = st.icon
              const label = t(st.key)
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleStamp(st.id, label)}
                  title={label}
                  className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="flex items-center gap-1 rounded-2xl border border-zinc-200 bg-white/95 p-1.5 shadow-xl backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
        {TOOLS.map((item) => {
          const Icon = item.icon
          const label = t(item.key)
          const active = (tempPan && item.id === 'pan') || (!tempPan && tool === item.id)
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleClick(item.id)}
              title={`${label} (${item.shortcut})`}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                active
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">{label}</span>
              <kbd className="rounded bg-black/10 px-1 text-[10px] dark:bg-white/10">{item.shortcut}</kbd>
            </button>
          )
        })}

        <div className="mx-0.5 h-5 w-px bg-zinc-200 dark:bg-zinc-800" />
        <button
          type="button"
          onClick={() => setToolLock(!toolLock)}
          title={toolLock ? t('toolbar.toolLockOff') : t('toolbar.toolLockOn')}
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
