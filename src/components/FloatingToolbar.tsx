import {
  ArrowUpRight,
  Captions,
  Crosshair,
  Eraser,
  Grid3X3,
  Hand,
  Layers,
  Lock,
  Maximize2,
  MessageSquare,
  MousePointer2,
  PackagePlus,
  PenTool,
  Redo2,
  Shield,
  Square,
  StickyNote,
  Trash2,
  Undo2,
  Unlock,
  User,
  Users,
} from 'lucide-react'
import {
  CutFrameIcon,
  FocusLinesIcon,
  FramingStampIcon,
  SketchNibIcon,
  SpeechBubbleIcon,
} from '@/components/icons/StudioIcons'
import { collectInstalledStamps } from '@/adapters/communityHubStore'
import { getFormatMeta } from '@/core/formats'
import { getDefaultSketchViewBox } from '@/core/sketchSvg'
import type { StoryStampId } from '@/core/stamps'
import type { MessageKey } from '@/i18n'
import { useT } from '@/i18n/useT'
import {
  useFrameieaStore,
  type FrameieaTool,
  type GuideMode,
  type SketchSubTool,
} from '@/store/useFrameieaStore'
import type { CutOverlayType } from '@/types/storyboard'

const CANVAS_TOOLS: {
  id: FrameieaTool
  key: MessageKey
  shortKey: MessageKey
  shortcut: string
  icon: typeof MousePointer2 | typeof CutFrameIcon
}[] = [
  { id: 'select', key: 'tool.select', shortKey: 'tool.select', shortcut: 'V', icon: MousePointer2 },
  { id: 'pan', key: 'tool.pan', shortKey: 'tool.pan', shortcut: 'H', icon: Hand },
  { id: 'stamp', key: 'tool.stamp', shortKey: 'tool.stampShort', shortcut: 'F', icon: FramingStampIcon },
  { id: 'sketch', key: 'tool.sketch', shortKey: 'tool.sketch', shortcut: 'B', icon: SketchNibIcon },
  { id: 'bubble', key: 'tool.bubble', shortKey: 'tool.bubbleShort', shortcut: 'T', icon: SpeechBubbleIcon },
]

const ADD_CUT_TOOL = {
  id: 'cut' as FrameieaTool,
  key: 'tool.cut' as MessageKey,
  shortKey: 'tool.cut' as MessageKey,
  shortcut: 'C',
  icon: CutFrameIcon,
}

const SKETCH_MODES: { id: SketchSubTool; key: MessageKey; icon: typeof PenTool }[] = [
  { id: 'pen', key: 'sketch.pen', icon: PenTool },
  { id: 'arrow', key: 'sketch.arrow', icon: ArrowUpRight },
  { id: 'rect', key: 'sketch.rect', icon: Square },
  { id: 'eraser', key: 'sketch.eraser', icon: Eraser },
]

const STAMP_BUTTONS: { id: StoryStampId; key: MessageKey; icon: typeof User | typeof FocusLinesIcon }[] = [
  { id: 'bust', key: 'stamp.bust', icon: User },
  { id: 'two_shot', key: 'stamp.two_shot', icon: Users },
  { id: 'full_body', key: 'stamp.full_body', icon: Maximize2 },
  { id: 'focus_lines', key: 'stamp.focus_lines', icon: FocusLinesIcon },
]

const GUIDE_OPTIONS: { id: GuideMode; key: MessageKey; icon: typeof Grid3X3 }[] = [
  { id: 'none', key: 'guide.none', icon: Square },
  { id: 'thirds', key: 'guide.thirds', icon: Grid3X3 },
  { id: 'shorts_safe', key: 'guide.shorts_safe', icon: Shield },
  { id: 'center_cross', key: 'guide.center_cross', icon: Crosshair },
]

const OVERLAY_TYPES: { id: CutOverlayType; key: MessageKey; icon: typeof MessageSquare }[] = [
  { id: 'speech_bubble', key: 'overlayType.speech_bubble', icon: MessageSquare },
  { id: 'narration_box', key: 'overlayType.narration_box', icon: Square },
  { id: 'subtitle', key: 'overlayType.subtitle', icon: Captions },
  { id: 'note', key: 'overlayType.note', icon: StickyNote },
]

const SHOT_PILLS = ['EWS', 'WS', 'MS', 'CU', 'ECU'] as const
const SKETCH_COLORS = ['#18181b', '#38bdf8', '#2563eb', '#dc2626', '#16a34a']
const SKETCH_WIDTHS = [2, 4, 8]

const GUIDE_KEYS: Record<GuideMode, MessageKey> = {
  none: 'guide.none',
  thirds: 'guide.thirds',
  shorts_safe: 'guide.shorts_safe',
  center_cross: 'guide.center_cross',
}

interface FloatingToolbarProps {
  onOpenCommunityHub?: (tab?: 'stamps' | 'templates' | 'import') => void
}

export function FloatingToolbar({ onOpenCommunityHub }: FloatingToolbarProps = {}) {
  const {
    doc,
    past,
    future,
    undo,
    redo,
    activeFormat,
    selectedCutId,
    tool,
    overlayToolType,
    tempPan,
    toolLock,
    guideMode,
    onionSkin,
    sketchTool,
    installedCommunityPacks,
    setTool,
    setOverlayToolType,
    setToolLock,
    setGuideMode,
    setOnionSkin,
    setSketchTool,
    addCut,
    insertStampToCut,
    insertCommunityStampToCut,
    updateDirection,
    updateSketch,
    showToast,
    showUndoToast,
  } = useFrameieaStore()
  const { t, lang } = useT()
  const communityStamps = collectInstalledStamps(installedCommunityPacks)

  const toolHint =
    tool === 'stamp'
      ? t('toolbar.hint.stamp')
      : tool === 'sketch'
        ? t('toolbar.hint.sketch')
        : tool === 'bubble'
          ? t('toolbar.hint.bubble')
          : null

  const targetCut =
    doc.cuts.find((c) => c.id === selectedCutId) ?? doc.cuts[0]

  const handleClick = (id: FrameieaTool) => {
    if (id === 'cut') {
      addCut()
      setTool('select')
      return
    }
    setTool(id)
  }

  const cycleGuide = () => {
    const order: GuideMode[] = ['none', 'thirds', 'shorts_safe', 'center_cross']
    const next = order[(order.indexOf(guideMode) + 1) % order.length]
    setGuideMode(next)
    showToast(t(GUIDE_KEYS[next]))
  }

  const handleStamp = (stampId: StoryStampId, label: string) => {
    if (!targetCut) {
      showToast(t('toolbar.needCutFirst'), 'error')
      return
    }
    insertStampToCut(targetCut.id, stampId)
    showToast(t('toolbar.stampAdded', { label }))
  }

  const handleClearSketch = () => {
    if (!targetCut) {
      showToast(t('toolbar.needCutFirst'), 'error')
      return
    }
    const formatMeta = getFormatMeta(activeFormat)
    const hasCustomRatio =
      targetCut.direction.aspectRatio !== undefined &&
      targetCut.direction.aspectRatio !== doc.defaultAspectRatio
    const effectiveRatio = hasCustomRatio
      ? targetCut.direction.aspectRatio
      : formatMeta.targetAspectRatio
    const viewBox =
      targetCut.visuals.sketch?.viewBox || getDefaultSketchViewBox(effectiveRatio)
    updateSketch(targetCut.id, { viewBox, strokes: [] })
    showUndoToast(t('toolbar.sketchCleared'))
  }

  return (
    <div className="no-print pointer-events-none absolute bottom-3 left-1/2 z-30 flex w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-col items-center gap-1.5 sm:bottom-4 sm:gap-2">
      {toolHint && (
        <div className="rounded-full bg-zinc-900/85 px-3 py-1 text-[11px] font-medium text-white shadow backdrop-blur dark:bg-zinc-100/90 dark:text-zinc-900">
          {toolHint}
        </div>
      )}

      {/* Contextual Bar: Frame / Stamp (F) */}
      {tool === 'stamp' && (
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-zinc-200 bg-white/95 px-2.5 py-1.5 shadow-lg backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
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
                  aria-label={label}
                  className="tap flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-brand-subtle hover:text-brand dark:text-zinc-300"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden lg:inline">{label}</span>
                </button>
              )
            })}
            {communityStamps.map((cs) => {
              const label = lang === 'ko' && cs.nameKo ? cs.nameKo : cs.name
              return (
                <button
                  key={`${cs.packId}:${cs.id}`}
                  type="button"
                  data-community-stamp-id={cs.id}
                  onClick={() => {
                    if (!targetCut) {
                      showToast(t('toolbar.needCutFirst'), 'error')
                      return
                    }
                    insertCommunityStampToCut(targetCut.id, cs)
                    showToast(t('toolbar.stampAdded', { label }))
                  }}
                  title={`${label} (${cs.packTitle})`}
                  aria-label={label}
                  className="flex items-center gap-1 rounded-lg border border-indigo-200/80 bg-indigo-50/60 px-2 py-1 text-[11px] font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300"
                >
                  <span className="max-w-[7rem] truncate">{label}</span>
                </button>
              )
            })}
            {onOpenCommunityHub && (
              <button
                type="button"
                data-testid="toolbar-open-hub-btn"
                onClick={() => onOpenCommunityHub('stamps')}
                title={t('hub.title')}
                className="flex items-center gap-1 rounded-lg border border-dashed border-zinc-300 px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-zinc-700 dark:text-zinc-300"
              >
                <PackagePlus className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">{t('hub.packsShort')}</span>
              </button>
            )}
          </div>

          <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700" />

          <div className="flex items-center gap-0.5">
            {GUIDE_OPTIONS.map((g) => {
              const Icon = g.icon
              const active = guideMode === g.id
              const label = t(g.key)
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setGuideMode(g.id)
                    showToast(label)
                  }}
                  title={label}
                  aria-label={label}
                  aria-pressed={active}
                  className={`tap rounded-lg p-1.5 transition ${
                    active
                      ? 'bg-brand-solid text-white'
                      : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              )
            })}
          </div>

          <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700" />

          <div className="flex items-center gap-0.5">
            <span className="hidden px-1 text-[11px] font-semibold uppercase text-zinc-500 dark:text-zinc-400 sm:inline">
              {t('toolbar.shotQuickLabel')}
            </span>
            {SHOT_PILLS.map((shot) => {
              const active = (targetCut?.direction.shotSize || 'MS') === shot
              return (
                <button
                  key={shot}
                  type="button"
                  disabled={!targetCut}
                  onClick={() => {
                    if (!targetCut) return
                    updateDirection(targetCut.id, { shotSize: shot })
                  }}
                  className={`tap rounded-md px-1.5 py-0.5 text-[11px] font-semibold transition disabled:opacity-40 ${
                    active
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
                  }`}
                >
                  {shot}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Contextual Bar: Sketch (B) */}
      {tool === 'sketch' && (
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-zinc-200 bg-white/95 px-2.5 py-1.5 shadow-lg backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95 sm:gap-2">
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
                  aria-label={t(m.key)}
                  aria-pressed={active}
                  className={`tap rounded-lg p-1.5 transition ${
                    active
                      ? 'bg-brand-solid text-white'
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
                className={`h-4 w-4 rounded-full border transition [@media(pointer:coarse)]:h-7 [@media(pointer:coarse)]:w-7 ${
                  sketchTool.color === c && sketchTool.mode !== 'eraser'
                    ? 'scale-110 border-brand ring-2 ring-brand/40'
                    : 'border-zinc-300 dark:border-zinc-600'
                }`}
                title={t('toolbar.colorTitle', { color: c })}
                aria-label={t('toolbar.colorTitle', { color: c })}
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
                className={`tap flex h-6 w-6 items-center justify-center rounded-lg transition ${
                  sketchTool.width === w
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
                title={t('toolbar.widthTitle', { width: w })}
                aria-label={t('toolbar.widthTitle', { width: w })}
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
              aria-label={t('toolbar.guideTitle', { label: t(GUIDE_KEYS[guideMode]) })}
              className={`tap rounded-lg p-1.5 transition ${
                guideMode !== 'none'
                  ? 'bg-brand-solid text-white'
                  : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setOnionSkin(!onionSkin)}
              title={t('toolbar.onionTitle')}
              aria-label={t('toolbar.onionTitle')}
              aria-pressed={onionSkin}
              className={`tap rounded-lg p-1.5 transition ${
                onionSkin
                  ? 'bg-brand-solid text-white'
                  : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleClearSketch}
              disabled={!targetCut || !(targetCut.visuals.sketch?.strokes.length)}
              title={t('toolbar.clearSketch')}
              aria-label={t('toolbar.clearSketch')}
              className="tap rounded-lg p-1.5 text-zinc-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-35 dark:text-zinc-300 dark:hover:bg-red-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Contextual Bar: Bubble / Caption (T) */}
      {tool === 'bubble' && (
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl border border-zinc-200 bg-white/95 px-2 py-1.5 shadow-lg backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
          {OVERLAY_TYPES.map((ov) => {
            const Icon = ov.icon
            const active = overlayToolType === ov.id
            const label = t(ov.key)
            return (
              <button
                key={ov.id}
                type="button"
                onClick={() => setOverlayToolType(ov.id)}
                title={label}
                aria-pressed={active}
                className={`tap flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'bg-brand-solid text-white shadow-sm'
                    : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      )}

      {/* Primary Excalidraw-Style Floating Pill */}
      <div className="pointer-events-auto flex items-center gap-0.5 rounded-2xl border border-zinc-200 bg-white/95 p-1 shadow-xl backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95 sm:gap-1 sm:p-1.5">
        {/* The header shows these from the md breakpoint on; phones have no Ctrl+Z to fall back on. */}
        <div className="flex items-center md:hidden">
          <button
            type="button"
            data-testid="toolbar-undo-btn"
            onClick={undo}
            disabled={past.length === 0}
            aria-label={t('topbar.undo')}
            className="tap rounded-xl p-1.5 text-zinc-600 disabled:opacity-30 dark:text-zinc-300"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            aria-label={t('topbar.redo')}
            className="tap rounded-xl p-1.5 text-zinc-600 disabled:opacity-30 dark:text-zinc-300"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <div className="mx-0.5 h-5 w-px bg-zinc-200 dark:bg-zinc-800" />
        </div>
        {CANVAS_TOOLS.map((item) => {
          const Icon = item.icon
          const fullLabel = t(item.key)
          const shortLabel = t(item.shortKey)
          const active = (tempPan && item.id === 'pan') || (!tempPan && tool === item.id)
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleClick(item.id)}
              title={`${fullLabel} (${item.shortcut})`}
              aria-label={`${fullLabel} (${item.shortcut})`}
              aria-pressed={active}
              className={`tap flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium transition sm:gap-1.5 sm:px-3 sm:py-2 ${
                active
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="hidden whitespace-nowrap sm:inline">{shortLabel}</span>
              <kbd className="hidden rounded bg-black/10 px-1 text-[11px] dark:bg-white/10 sm:inline">
                {item.shortcut}
              </kbd>
            </button>
          )
        })}

        <div className="mx-0.5 h-5 w-px bg-zinc-200 dark:bg-zinc-800" />
        <button
          type="button"
          onClick={() => handleClick(ADD_CUT_TOOL.id)}
          title={`${t(ADD_CUT_TOOL.key)} (${ADD_CUT_TOOL.shortcut})`}
          aria-label={`${t(ADD_CUT_TOOL.key)} (${ADD_CUT_TOOL.shortcut})`}
          className="tap flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium text-brand transition hover:bg-brand-subtle sm:gap-1.5 sm:px-3 sm:py-2"
        >
          <ADD_CUT_TOOL.icon className="h-4 w-4 shrink-0" />
          <span className="hidden whitespace-nowrap sm:inline">{t(ADD_CUT_TOOL.shortKey)}</span>
          <kbd className="hidden rounded bg-brand-subtle px-1 text-[11px] dark:text-blue-300 sm:inline">
            {ADD_CUT_TOOL.shortcut}
          </kbd>
        </button>

        <div className="mx-0.5 h-5 w-px bg-zinc-200 dark:bg-zinc-800" />
        <button
          type="button"
          onClick={() => setToolLock(!toolLock)}
          title={toolLock ? t('toolbar.toolLockOff') : t('toolbar.toolLockOn')}
          aria-label={toolLock ? t('toolbar.toolLockOff') : t('toolbar.toolLockOn')}
          aria-pressed={toolLock}
          className={`tap flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium transition sm:px-2.5 sm:py-2 ${
            toolLock
              ? 'bg-brand-solid text-white'
              : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
          }`}
        >
          {toolLock ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          <span className="hidden lg:inline">{t('toolbar.lockShort')}</span>
        </button>
      </div>
    </div>
  )
}
