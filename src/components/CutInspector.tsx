import { useState } from 'react'
import {
  BookmarkPlus,
  ChevronDown,
  Columns2,
  Copy,
  CopyPlus,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  ImagePlus,
  Library,
  Loader2,
  Maximize2,
  Merge,
  PackagePlus,
  Palette,
  PenTool,
  Plus,
  RotateCcw,
  Scissors,
  Settings2,
  Sparkles,
  Tag,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
import { isProviderConfigured } from '@/adapters/aiSettingsStore'
import { exportCleanKeyframePng } from '@/adapters/browserExport'
import { isSupportedVideoFile } from '@/adapters/browserStorage'
import { collectInstalledStamps } from '@/adapters/communityHubStore'
import { AssetImg } from '@/components/AssetImg'
import { CutVisualMedia } from '@/components/CutVisualMedia'
import type { AiProviderId } from '@/core/aiGeneration'
import { FRAMEIEA_FORMATS, getFormatDisplay, getFormatMeta, projectStoryForFormat } from '@/core/formats'
import {
  AI_VIDEO_ENGINE_SPECS,
  CAMERA_MOVE_OPTIONS,
  formatCutForExternalTool,
  getAiVideoEngineSpec,
  inferAiVideoEngineFromFilename,
  isAiVideoEngine,
  snapDurationForEngine,
  type ExternalHandoffTarget,
  type PromptOutputMode,
} from '@/core/handoff'
import { isImeKey } from '@/core/keyboard'
import { makeStoryboardId } from '@/core/schema'
import { shotSizeOptions } from '@/core/shotSize'
import { ACT_META, getActLabel, STORY_ACT_ORDER } from '@/core/storyArc'
import { useT } from '@/i18n/useT'
import { SecondsInput } from '@/components/SecondsInput'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import type { FrameieaFormatId, StoryboardAspectRatio } from '@/types/storyboard'

const ANGLE_OPTIONS = ['Eye', 'High', 'Low', 'Dutch', "Bird's Eye"]
const MOVE_OPTIONS: readonly string[] = CAMERA_MOVE_OPTIONS
const AI_TARGETS: { value: ExternalHandoffTarget; label: string }[] = [
  { value: 'veo_video', label: 'Google Veo 3.1' },
  { value: 'kling_video', label: 'Kling 3.0' },
  { value: 'seedance_video', label: 'Seedance 2.5' },
  { value: 'hailuo_video', label: 'Hailuo (MiniMax)' },
  { value: 'runway_video', label: 'Runway Gen-4.5' },
  { value: 'sora_video', label: 'OpenAI Sora' },
  { value: 'midjourney', label: 'Midjourney' },
  { value: 'comfy_external', label: 'ComfyUI JSON' },
]

interface CutInspectorProps {
  onOpenAiSettings?: () => void
  onOpenCommunityHub?: (tab?: 'stamps' | 'templates' | 'import') => void
}

export function CutInspector({ onOpenAiSettings, onOpenCommunityHub }: CutInspectorProps = {}) {
  const {
    doc,
    activeFormat,
    preferredAiTarget,
    setPreferredAiTarget,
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
    attachImageFile,
    setActiveCandidate,
    removeCandidate,
    setCutFormatOverride,
    clearCutFormatOverride,
    toggleCutFormatHiddenOverlay,
    libraryItems,
    installedCommunityPacks,
    aiSettings,
    aiGeneratingCutId,
    aiGenerationStatus,
    updateAiSettings,
    generateCutTakeWithAi,
    insertCommunityStampToCut,
    saveTakeToLibrary,
    uploadVisualToLibrary,
    saveAnchorToLibrary,
    saveStyleToLibrary,
    saveSketchStampToLibrary,
    applyLibraryItem,
    removeLibraryItem,
    showToast,
    showUndoToast,
    askConfirm,
  } = useFrameieaStore()

  const { lang, t } = useT()
  const [tab, setTab] = useState<'story' | 'visual' | 'library' | 'doc'>('story')
  const [notesSectionOpen, setNotesSectionOpen] = useState(false)
  const [cameraAdvancedOpen, setCameraAdvancedOpen] = useState(false)
  const [aiGenOpen, setAiGenOpen] = useState(false)
  const [formatOverrideOpen, setFormatOverrideOpen] = useState(false)
  const [handoffOpen, setHandoffOpen] = useState(false)
  const [libraryScope, setLibraryScope] = useState<'series' | 'all'>('series')
  const [promptMode, setPromptMode] = useState<PromptOutputMode>('paste_ready')
  const [anchorName, setAnchorName] = useState('')
  const [anchorSummary, setAnchorSummary] = useState('')
  const [cutRefTitle, setCutRefTitle] = useState('')
  const [genSeedInput, setGenSeedInput] = useState('')
  const installedCommunityStamps = collectInstalledStamps(installedCommunityPacks)

  const aiTarget = preferredAiTarget
  const setAiTarget = setPreferredAiTarget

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
  const effectiveDurationMs =
    projectedCut?.effectiveDurationMs ?? cut?.direction.durationMs ?? formatMeta.defaultDurationMs
  const engineSpec = getAiVideoEngineSpec(aiTarget)
  const durationSnap = isAiVideoEngine(aiTarget)
    ? snapDurationForEngine(effectiveDurationMs, aiTarget)
    : null
  const compiledCutPrompt = cut
    ? formatCutForExternalTool(cut, cutIdx, aiTarget, {
        defaultAspectRatio: doc.defaultAspectRatio,
        styleBible: doc.styleBible,
        characterAnchors: doc.characterAnchors,
        scenes: doc.scenes,
        formatId: activeFormat,
        fps: doc.fps,
        mode: isAiVideoEngine(aiTarget) ? promptMode : 'structured',
      })
    : ''

  const handleCopyBrief = async () => {
    if (!cut) return
    try {
      await navigator.clipboard.writeText(compiledCutPrompt)
      const label = AI_TARGETS.find((tgt) => tgt.value === aiTarget)?.label ?? aiTarget
      showToast(t('inspector.promptCopied', { target: label }))
    } catch {
      showToast(t('clipboard.copyFailed'), 'error')
    }
  }

  const handleDownloadKeyframe = async () => {
    if (!cut || cutIdx < 0) return
    try {
      await exportCleanKeyframePng(doc, cutIdx, activeFormat, lang)
      showToast(t('inspector.keyframeSaved'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    }
  }

  const handleUploadTake = async (file?: File) => {
    if (!cut || !file) return
    try {
      const isVideo = isSupportedVideoFile(file)
      const inferredEngine = isVideo ? inferAiVideoEngineFromFilename(file.name) : null
      const inferredSpec = inferredEngine ? AI_VIDEO_ENGINE_SPECS[inferredEngine] : null
      const kind = await attachImageFile(cut.id, file, {
        source: inferredSpec ? 'cloud_ai' : 'upload',
        ...(inferredEngine ? { adapterId: inferredEngine } : {}),
        ...(isVideo
          ? { label: inferredSpec ? inferredSpec.shortName : file.name.replace(/\.[^.]+$/, '') }
          : {}),
      })
      showToast(t(kind === 'video' ? 'inspector.videoTakeAdded' : 'inspector.takeAdded'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('inspector.uploadError'), 'error')
    }
  }

  const handleRemoveLibraryItem = async (itemId: string, title: string) => {
    const accepted = await askConfirm({
      title: t('confirm.deleteLibraryTitle', { title }),
      body: t('confirm.deleteLibraryBody'),
      confirmLabel: t('confirm.delete'),
    })
    if (accepted) await removeLibraryItem(itemId)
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

  const showDocumentPanel = (!cut && tab !== 'library') || tab === 'doc'
  const scopedLibraryItems =
    libraryScope === 'series'
      ? libraryItems.filter((item) => item.projectId === doc.projectId)
      : libraryItems
  const activeFmtOverride = cut?.formatOverrides?.[activeFormat]
  const activeFocalX = activeFmtOverride?.focalPoint?.x ?? 0.5
  const activeFocalY = activeFmtOverride?.focalPoint?.y ?? 0.5
  const activeCropZoom = activeFmtOverride?.cropZoom ?? 1
  const activeHiddenSet = new Set(activeFmtOverride?.hiddenOverlayIds ?? [])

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
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {t('inspector.header')}
                </span>
                <h2 className="text-sm font-semibold">CUT {String(cutIdx + 1).padStart(2, '0')}</h2>
              </div>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => setFocusCutId(cut.id)}
                  className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-400"
                  title={t('board.focusStage')}
                  aria-label={t('board.focusStage')}
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => duplicateCut(cut.id)}
                  className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  title={t('board.duplicateCut')}
                  aria-label={t('board.duplicateCut')}
                >
                  <CopyPlus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeCut(cut.id)}
                  className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
                  title={t('board.deleteCut')}
                  aria-label={t('board.deleteCut')}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorOpen(false)}
                  className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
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
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  {t('inspector.docHeader')}
                </span>
                <h2 className="text-sm font-semibold">{t('inspector.docFormatTitle')}</h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                title={`${t('inspector.closePanel')} (])`}
                aria-label={t('inspector.closePanel')}
                className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>

        {/* 4-Tab Switcher when a cut is selected */}
        {cut && (
          <div className="border-b border-zinc-100 px-3 py-2 dark:border-zinc-800">
            <div className="flex flex-wrap gap-0.5 rounded-xl bg-zinc-100 p-1 text-[11px] font-medium dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setTab('story')}
                aria-pressed={tab === 'story'}
                className={`flex-auto whitespace-nowrap rounded-lg px-1 py-1.5 transition ${
                  tab === 'story'
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {t('inspector.tabStory')}
              </button>
              <button
                type="button"
                onClick={() => setTab('visual')}
                aria-pressed={tab === 'visual'}
                className={`flex-auto whitespace-nowrap rounded-lg px-1 py-1.5 transition ${
                  tab === 'visual'
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {t('inspector.tabVisual', { count: cut.visuals.candidates.length })}
              </button>
              <button
                type="button"
                data-testid="inspector-library-tab"
                onClick={() => setTab('library')}
                aria-pressed={tab === 'library'}
                className={`flex-auto whitespace-nowrap rounded-lg px-1 py-1.5 transition ${
                  tab === 'library'
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {t('library.tabLabel')}
              </button>
              <button
                type="button"
                onClick={() => setTab('doc')}
                aria-pressed={tab === 'doc'}
                className={`flex-auto whitespace-nowrap rounded-lg px-1 py-1.5 transition ${
                  tab === 'doc'
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
                aria-label={t('inspector.docHeader')}
                title={t('inspector.docHeader')}
              >
                {t('inspector.tabDoc')}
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
                  <label className="mb-1 block font-medium text-zinc-500 dark:text-zinc-400">
                    {t('inspector.presetLabel')}
                  </label>
                  <select
                    aria-label={t('inspector.presetLabel')}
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
                  <label className="mb-1 block font-medium text-zinc-500 dark:text-zinc-400">
                    {t('inspector.defaultRatioLabel')}
                  </label>
                  <select
                    aria-label={t('inspector.defaultRatioLabel')}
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
                    <label className="mb-1 block font-medium text-zinc-500 dark:text-zinc-400">FPS</label>
                    <input
                      aria-label="FPS"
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
                    <label className="mb-1 block font-medium text-zinc-500 dark:text-zinc-400">
                      {t('inspector.defaultGutterLabel')}
                    </label>
                    <input
                      aria-label={t('inspector.defaultGutterLabel')}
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
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                    {t('inspector.visualStyle')}
                  </label>
                  <textarea
                    aria-label={t('inspector.visualStyle')}
                    rows={2}
                    value={doc.styleBible?.visualStyle ?? ''}
                    onChange={(e) => updateStyleBible({ visualStyle: e.target.value })}
                    placeholder={t('inspector.visualStylePlaceholder')}
                    className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                    {t('inspector.genre')}
                  </label>
                  <input
                    aria-label={t('inspector.genre')}
                    value={doc.styleBible?.genre ?? ''}
                    onChange={(e) => updateStyleBible({ genre: e.target.value })}
                    placeholder={t('inspector.genrePlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                    {t('inspector.negativePrompt')}
                  </label>
                  <input
                    aria-label={t('inspector.negativePrompt')}
                    value={doc.styleBible?.negativePrompt ?? ''}
                    onChange={(e) => updateStyleBible({ negativePrompt: e.target.value })}
                    placeholder={t('inspector.negativePromptPlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                    {t('inspector.continuityNotes')}
                  </label>
                  <textarea
                    aria-label={t('inspector.continuityNotes')}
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
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              void saveAnchorToLibrary(anchor).then(() => {
                                showToast(t('library.savedToast', { title: anchor.title }))
                              })
                            }}
                            className="rounded p-1 text-zinc-500 dark:text-zinc-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300"
                            title={t('library.saveAnchorTitle')}
                            aria-label={t('library.saveAnchorTitle')}
                          >
                            <BookmarkPlus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              removeCharacterAnchor(anchor.id)
                              showUndoToast(t('store.itemDeleted', { title: anchor.title }))
                            }}
                            className="rounded p-1 text-zinc-500 dark:text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
                            title={t('library.deleteItem')}
                            aria-label={`${t('library.deleteItem')} · ${anchor.title}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5 rounded-xl border border-dashed border-zinc-200 p-2.5 dark:border-zinc-800">
                  <input
                    value={anchorName}
                    onChange={(e) => setAnchorName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !isImeKey(e.nativeEvent)) {
                        e.preventDefault()
                        handleAddAnchor()
                      }
                    }}
                    placeholder={t('inspector.anchorNamePlaceholder')}
                    aria-label={t('inspector.anchorNamePlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                  <input
                    value={anchorSummary}
                    onChange={(e) => setAnchorSummary(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !isImeKey(e.nativeEvent)) {
                        e.preventDefault()
                        handleAddAnchor()
                      }
                    }}
                    placeholder={t('inspector.anchorSummaryPlaceholder')}
                    aria-label={t('inspector.anchorSummaryPlaceholder')}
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
            <div className="space-y-4 pb-6">
              {/* Quick Beat Actions: Split & Merge */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    splitCut(cut.id)
                    showUndoToast(t('inspector.splitDone'))
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
                  title={t('inspector.splitBeat')}
                >
                  <Scissors className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                  <span>{t('inspector.splitBeat')}</span>
                </button>
                <button
                  type="button"
                  disabled={cutIdx >= doc.cuts.length - 1}
                  onClick={() => {
                    mergeWithNextCut(cut.id)
                    showUndoToast(t('inspector.mergeDone'))
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-35 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
                  title={t('inspector.mergeNext')}
                >
                  <Merge className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                  <span>{t('inspector.mergeNext')}</span>
                </button>
              </div>

              {/* Story Act & Narrative */}
              <section className="space-y-2">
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
                              : 'border-zinc-200 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900'
                          }`}
                        >
                          {getActLabel(act, lang)}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                    {t('inspector.actionLabel')}
                  </label>
                  <textarea
                    aria-label={t('inspector.actionLabel')}
                    rows={2}
                    value={cut.narrative.action}
                    onChange={(e) => updateNarrative(cut.id, { action: e.target.value })}
                    placeholder={t('inspector.actionPlaceholder')}
                    className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                    {t('inspector.dialogueLabel')}
                  </label>
                  <input
                    aria-label={t('inspector.dialogueLabel')}
                    value={cut.narrative.dialogue}
                    onChange={(e) => updateNarrative(cut.id, { dialogue: e.target.value })}
                    placeholder={t('inspector.dialoguePlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                      {t('inspector.narrationLabel')}
                    </label>
                    <input
                      aria-label={t('inspector.narrationLabel')}
                      value={cut.narrative.narration}
                      onChange={(e) => updateNarrative(cut.id, { narration: e.target.value })}
                      placeholder={t('inspector.narrationPlaceholder')}
                      className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                      {t('inspector.sfxLabel')}
                    </label>
                    <input
                      aria-label={t('inspector.sfxLabel')}
                      value={cut.narrative.sfx}
                      onChange={(e) => updateNarrative(cut.id, { sfx: e.target.value })}
                      placeholder={t('inspector.sfxPlaceholder')}
                      className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                    />
                  </div>
                </div>
              </section>

              {/* Core Direction (Shot Size & Duration) */}
              <section className="space-y-2.5 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                      {t('inspector.shotSize')}
                    </label>
                    <select
                      aria-label={t('inspector.shotSize')}
                      data-testid="inspector-shot-size"
                      value={cut.direction.shotSize || 'MS'}
                      onChange={(e) => updateDirection(cut.id, { shotSize: e.target.value })}
                      className={selectCls}
                    >
                      {shotSizeOptions(cut.direction.shotSize).map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                      {t('inspector.durationSec')}
                    </label>
                    <SecondsInput
                      key={cut.id}
                      label={t('inspector.durationSec')}
                      step={0.5}
                      valueMs={
                        projectedCut?.effectiveDurationMs ??
                        cut.direction.durationMs ??
                        formatMeta.defaultDurationMs
                      }
                      onChange={(ms) => updateDirection(cut.id, { durationMs: ms })}
                      className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 dark:border-zinc-800"
                    />
                  </div>
                </div>
              </section>

              {/* Collapsible Caption & Director Notes */}
              <section className="border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                <button
                  type="button"
                  data-testid="inspector-notes-toggle"
                  aria-expanded={notesSectionOpen}
                  onClick={() => setNotesSectionOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg py-1.5 text-left text-xs font-semibold text-zinc-700 transition hover:text-zinc-900 dark:text-zinc-200 dark:hover:text-white"
                >
                  <span className="flex items-center gap-1.5">
                    <span>{t('inspector.notesSection')}</span>
                    {(cut.narrative.caption.trim() || cut.narrative.notes?.trim()) && (
                      <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                    )}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400 transition-transform ${
                      notesSectionOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {notesSectionOpen && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                        {t('inspector.captionLabel')}
                      </label>
                      <input
                        aria-label={t('inspector.captionLabel')}
                        value={cut.narrative.caption}
                        onChange={(e) => updateNarrative(cut.id, { caption: e.target.value })}
                        placeholder={t('inspector.captionPlaceholder')}
                        className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                        {t('inspector.notesLabel')}
                      </label>
                      <input
                        aria-label={t('inspector.notesLabel')}
                        value={cut.narrative.notes ?? ''}
                        onChange={(e) => updateNarrative(cut.id, { notes: e.target.value })}
                        placeholder={t('inspector.notesPlaceholder')}
                        className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                      />
                    </div>
                  </div>
                )}
              </section>

              {/* Collapsible Camera, Ratio & Gutter */}
              <section className="border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                <button
                  type="button"
                  data-testid="inspector-camera-toggle"
                  aria-expanded={cameraAdvancedOpen}
                  onClick={() => setCameraAdvancedOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg py-1.5 text-left text-xs font-semibold text-zinc-700 transition hover:text-zinc-900 dark:text-zinc-200 dark:hover:text-white"
                >
                  <span>{t('inspector.cameraAdvanced')}</span>
                  <span className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                      {cut.direction.cameraAngle || 'Eye'} · {cut.direction.cameraMove || 'Static'}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400 transition-transform ${
                        cameraAdvancedOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>
                {cameraAdvancedOpen && (
                  <div className="mt-2 space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                          {t('inspector.aspectRatio')}
                        </label>
                        <select
                          aria-label={t('inspector.aspectRatio')}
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
                        <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                          {t('inspector.cameraAngle')}
                        </label>
                        <select
                          aria-label={t('inspector.cameraAngle')}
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
                        <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                          {t('inspector.cameraMove')}
                        </label>
                        <select
                          aria-label={t('inspector.cameraMove')}
                          value={cut.direction.cameraMove || 'Static'}
                          onChange={(e) => updateDirection(cut.id, { cameraMove: e.target.value })}
                          className={selectCls}
                        >
                          {cut.direction.cameraMove &&
                            !MOVE_OPTIONS.includes(cut.direction.cameraMove) && (
                              <option value={cut.direction.cameraMove}>
                                {cut.direction.cameraMove}
                              </option>
                            )}
                          {MOVE_OPTIONS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                          {t('inspector.cutGutter', {
                            px:
                              projectedCut?.effectiveGutterPx ??
                              cut.direction.gutterAfterPx ??
                              formatMeta.defaultGutterPx,
                          })}
                        </label>
                        <input
                          aria-label={t('inspector.cutGutter', {
                            px:
                              projectedCut?.effectiveGutterPx ??
                              cut.direction.gutterAfterPx ??
                              formatMeta.defaultGutterPx,
                          })}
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
                  </div>
                )}
              </section>
            </div>
          ) : tab === 'library' ? (
            <div className="space-y-4 pb-6" data-testid="inspector-library-panel">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-zinc-700 dark:text-zinc-200">
                  <Library className="h-3.5 w-3.5 text-indigo-500" />
                  <span>{t('library.header')}</span>
                </div>
                <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900">
                  <button
                    type="button"
                    onClick={() => setLibraryScope('series')}
                    className={`rounded px-2 py-0.5 font-medium transition ${
                      libraryScope === 'series'
                        ? 'bg-white text-indigo-600 shadow-sm dark:bg-zinc-800 dark:text-indigo-300'
                        : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                    }`}
                  >
                    {t('library.scopeSeries')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibraryScope('all')}
                    className={`rounded px-2 py-0.5 font-medium transition ${
                      libraryScope === 'all'
                        ? 'bg-white text-indigo-600 shadow-sm dark:bg-zinc-800 dark:text-indigo-300'
                        : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                    }`}
                  >
                    {t('library.scopeAll')}
                  </button>
                </div>
              </div>

              {/* Quick Save to Series Library */}
              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/50 px-2 py-1.5 text-[11px] font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-300">
                  <ImagePlus className="h-3 w-3" />
                  <span>{t('library.uploadRef')}</span>
                  <input
                    type="file"
                    accept="image/*,video/mp4,video/webm,video/quicktime"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (!file) return
                      void uploadVisualToLibrary(file)
                        .then(() => showToast(t('library.savedToast', { title: file.name })))
                        .catch((err) =>
                          showToast(
                            err instanceof Error ? err.message : t('inspector.uploadError'),
                            'error',
                          ),
                        )
                    }}
                  />
                </label>

                <button
                  type="button"
                  disabled={!cut || cut.visuals.candidates.length === 0}
                  onClick={() => {
                    if (!cut) return
                    void saveTakeToLibrary(cut.id).then((ok) => {
                      if (ok) showToast(t('library.takeSaved'))
                    })
                  }}
                  className="flex items-center justify-center gap-1 rounded-lg border border-zinc-200 px-2 py-1.5 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  <BookmarkPlus className="h-3 w-3 text-indigo-500" />
                  <span>{t('library.saveActiveTake')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void saveStyleToLibrary().then((ok) => {
                      if (ok) {
                        showToast(t('library.styleSaved'))
                      } else {
                        showToast(t('library.styleEmptyError'), 'error')
                      }
                    })
                  }}
                  className="flex items-center justify-center gap-1 rounded-lg border border-zinc-200 px-2 py-1.5 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  <Palette className="h-3 w-3 text-emerald-500" />
                  <span>{t('library.saveStyle')}</span>
                </button>

                <button
                  type="button"
                  disabled={!cut || !cut.visuals.sketch?.strokes.length}
                  onClick={() => {
                    if (!cut) return
                    void saveSketchStampToLibrary(cut.id).then((ok) => {
                      if (ok) showToast(t('library.stampSaved'))
                    })
                  }}
                  className="flex items-center justify-center gap-1 rounded-lg border border-zinc-200 px-2 py-1.5 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  <PenTool className="h-3 w-3 text-amber-500" />
                  <span>{t('library.saveStamp')}</span>
                </button>
              </div>

              {scopedLibraryItems.length === 0 ? (
                <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400 dark:border-zinc-800">
                  {t('library.empty')}
                </p>
              ) : (
                <div className="space-y-2">
                  {scopedLibraryItems.map((item) => (
                    <div
                      key={item.id}
                      data-library-item-kind={item.kind}
                      className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50/60 p-2 dark:border-zinc-800 dark:bg-zinc-900/50"
                    >
                      {item.kind === 'visual' ? (
                        <AssetImg
                          src={item.uri}
                          alt=""
                          className="h-10 w-12 shrink-0 rounded-md border border-zinc-200 object-cover dark:border-zinc-700"
                        />
                      ) : (
                        <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-950">
                          {item.kind === 'style' ? (
                            <Palette className="h-4 w-4 text-emerald-500" />
                          ) : item.kind === 'stamp' ? (
                            <PenTool className="h-4 w-4 text-amber-500" />
                          ) : (
                            <UserPlus className="h-4 w-4 text-indigo-500" />
                          )}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                            {item.title}
                          </span>
                          <span className="shrink-0 rounded bg-zinc-200/70 px-1 py-0.5 text-[10px] font-semibold uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                            {item.kind}
                          </span>
                        </div>
                        {item.kind === 'style' && item.styleBible.visualStyle && (
                          <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {item.styleBible.visualStyle}
                          </p>
                        )}
                        {item.kind === 'character' && item.ref.summary && (
                          <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {item.ref.summary}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const ok = applyLibraryItem(item.id, cut?.id)
                            if (ok) {
                              showToast(t('library.appliedToast', { title: item.title }))
                            }
                          }}
                          className="rounded-lg bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-indigo-500"
                        >
                          {t('library.applyBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemoveLibraryItem(item.id, item.title)}
                          aria-label={t('library.deleteItem')}
                          title={t('library.deleteItem')}
                          className="rounded p-1 text-zinc-500 dark:text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Community Stamp Packs Quick-Insert & Hub Entry */}
              <div className="space-y-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                    {t('hub.installedStampsLabel', { count: installedCommunityStamps.length })}
                  </span>
                  {onOpenCommunityHub && (
                    <button
                      type="button"
                      data-testid="library-open-hub-btn"
                      onClick={() => onOpenCommunityHub('stamps')}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/60 px-2 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300"
                    >
                      <PackagePlus className="h-3 w-3" />
                      <span>{t('hub.browseCommunityBtn')}</span>
                    </button>
                  )}
                </div>
                {installedCommunityStamps.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {installedCommunityStamps.map((cs) => {
                      const label = lang === 'ko' && cs.nameKo ? cs.nameKo : cs.name
                      return (
                        <button
                          key={`${cs.packId}:${cs.id}`}
                          type="button"
                          disabled={!cut}
                          onClick={() => {
                            if (!cut) return
                            insertCommunityStampToCut(cut.id, cs)
                            showToast(t('toolbar.stampAdded', { label }))
                          }}
                          className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                        >
                          {label}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : cut ? (
            <div className="space-y-5 pb-6">
              {/* Visual Takes */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                    {t('inspector.visualTakes', { count: cut.visuals.candidates.length })}
                  </span>
                  <div className="flex items-center gap-1">
                    {cut.visuals.candidates.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => setFocusCutId(cut.id)}
                        title={t('take.compareAb')}
                        className="flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50/60 px-1.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300"
                      >
                        <Columns2 className="h-3 w-3" />
                        <span>{t('take.compareAb')}</span>
                      </button>
                    )}
                    {cut.visuals.candidates.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          void saveTakeToLibrary(cut.id).then((ok) => {
                            if (ok) showToast(t('library.takeSaved'))
                          })
                        }}
                        title={t('library.saveActiveTake')}
                        aria-label={t('library.saveActiveTake')}
                        className="rounded-md border border-zinc-200 p-1 text-zinc-500 dark:text-zinc-400 hover:bg-indigo-50 hover:text-indigo-600 dark:border-zinc-700 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                      </button>
                    )}
                    <label className="flex cursor-pointer items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
                      <ImagePlus className="h-3 w-3" />
                      {t('inspector.addTake')}
                      <input
                        type="file"
                        accept="image/*,video/mp4,video/webm,video/quicktime"
                        className="hidden"
                        onChange={(e) => {
                          void handleUploadTake(e.target.files?.[0])
                          e.target.value = ''
                        }}
                      />
                    </label>
                  </div>
                </div>
                {cut.visuals.candidates.length > 0 ? (
                  <>
                    <div className="grid grid-cols-3 gap-1.5">
                      {cut.visuals.candidates.map((cand, idx) => {
                        const active =
                          (cut.visuals.activeCandidateId ?? cut.visuals.candidates[0]?.id) === cand.id
                        const engineTag = cand.provenance?.generator || cand.label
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
                            <CutVisualMedia
                              visual={cand}
                              className="h-14 w-full object-cover"
                              previewMode="hover"
                              showBadge={false}
                            />
                            <span className="absolute bottom-0.5 left-0.5 max-w-[calc(100%-0.25rem)] truncate rounded bg-black/75 px-1 font-mono text-[10px] font-medium text-white">
                              {cand.kind === 'video' ? `V${idx + 1}` : `T${idx + 1}`}
                              {engineTag ? ` · ${engineTag}` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                removeCandidate(cut.id, cand.id)
                                showUndoToast(t('store.takeDeleted'))
                              }}
                              className="tap reveal-on-hover absolute right-0.5 top-0.5 rounded bg-black/70 p-0.5 text-white hover:bg-red-600"
                              title={t('inspector.deleteTake')}
                              aria-label={t('inspector.deleteTake')}
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        )
                      })}
                    </div>
                    {(() => {
                      const activeCand =
                        cut.visuals.candidates.find((c) => c.id === cut.visuals.activeCandidateId) ??
                        cut.visuals.candidates[0]
                      const gen = activeCand?.provenance?.generator || activeCand?.label
                      const usedPrompt = activeCand?.provenance?.promptUsed || activeCand?.promptUsed
                      const usedSeed = activeCand?.provenance?.seed ?? activeCand?.seed
                      if (!gen && !usedPrompt && typeof usedSeed !== 'number') return null
                      return (
                        <div className="space-y-1 rounded-xl border border-zinc-200 bg-zinc-50/70 p-2 text-[11px] dark:border-zinc-800 dark:bg-zinc-900/60">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {gen && (
                                <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                                  {gen}
                                </span>
                              )}
                              {typeof usedSeed === 'number' && (
                                <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                                  #{usedSeed}
                                </span>
                              )}
                            </div>
                            {usedPrompt && (
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard
                                    .writeText(usedPrompt)
                                    .then(() =>
                                      showToast(t('inspector.promptCopied', { target: gen || 'Take' })),
                                    )
                                    .catch(() => {})
                                }}
                                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                              >
                                <Copy className="h-2.5 w-2.5" />
                                {t('take.provenancePrompt')}
                              </button>
                            )}
                          </div>
                          {usedPrompt && (
                            <p className="line-clamp-2 font-mono text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                              {usedPrompt}
                            </p>
                          )}
                        </div>
                      )
                    })()}
                  </>
                ) : (
                  <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400 dark:border-zinc-800">
                    {t('inspector.dropHint')}
                  </p>
                )}
              </section>

              {/* Collapsible Accordion 1: In-App BYOK AI & Local ComfyUI Take Generator */}
              <div className="border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                <button
                  type="button"
                  data-testid="inspector-ai-gen-toggle"
                  aria-expanded={aiGenOpen || aiGeneratingCutId === cut.id}
                  onClick={() => setAiGenOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg py-1.5 text-left text-xs font-semibold text-zinc-700 transition hover:text-zinc-900 dark:text-zinc-200 dark:hover:text-white"
                >
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                    <span>{t('ai.panelTitle')}</span>
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400 transition-transform ${
                      aiGenOpen || aiGeneratingCutId === cut.id ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {(aiGenOpen || aiGeneratingCutId === cut.id) && (
                  <section data-testid="ai-generate-panel" className="mt-2 space-y-2">
                    <div className="flex items-center justify-end gap-2">
                      {onOpenAiSettings && (
                        <button
                          type="button"
                          data-testid="ai-settings-btn"
                          onClick={onOpenAiSettings}
                          aria-label={t('ai.settingsTitle')}
                          title={t('ai.settingsTitle')}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 hover:border-indigo-400 hover:text-indigo-600 dark:border-zinc-700 dark:text-zinc-300"
                        >
                          <Settings2 className="h-3 w-3" />
                          <span>{t('ai.keysBtn')}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <select
                        data-testid="ai-provider-select"
                        aria-label={t('ai.providerLabel')}
                        value={aiSettings.activeProvider}
                        onChange={(e) =>
                          updateAiSettings({ activeProvider: e.target.value as AiProviderId })
                        }
                        className={selectCls}
                      >
                        <option value="gemini_image">Gemini / Imagen (BYOK)</option>
                        <option value="openai_image">OpenAI Images (BYOK)</option>
                        <option value="fal_media">Fal.ai Img/Video (BYOK)</option>
                        <option value="comfyui_local">Local ComfyUI (8188)</option>
                        <option value="custom_openai">Custom OpenAI API</option>
                      </select>
                      <input
                        type="number"
                        data-testid="ai-seed-input"
                        value={genSeedInput}
                        onChange={(e) => setGenSeedInput(e.target.value)}
                        placeholder={t('ai.seedPlaceholder')}
                        aria-label={t('ai.seedPlaceholder')}
                        className="w-20 shrink-0 rounded-lg border border-zinc-200 bg-transparent px-2 py-1 text-xs font-mono focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                      />
                    </div>

                    <button
                      type="button"
                      data-testid="ai-generate-btn"
                      disabled={aiGeneratingCutId !== null}
                      onClick={() => {
                        if (!isProviderConfigured(aiSettings, aiSettings.activeProvider)) {
                          showToast(t('ai.configureFirst'), 'error')
                          onOpenAiSettings?.()
                          return
                        }
                        const parsedSeed =
                          genSeedInput.trim() !== '' && Number.isFinite(Number(genSeedInput))
                            ? Number(genSeedInput)
                            : undefined
                        void generateCutTakeWithAi(cut.id, {
                          provider: aiSettings.activeProvider,
                          seed: parsedSeed,
                        })
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
                    >
                      {aiGeneratingCutId === cut.id ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span className="truncate">
                            {aiGenerationStatus || t('ai.statusGenerating')}
                          </span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>{t('ai.generateTakeBtn')}</span>
                        </>
                      )}
                    </button>
                    <p className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                      {t('ai.autoInjectHint')}
                    </p>
                  </section>
                )}
              </div>

              {/* Collapsible Accordion 2: Non-Destructive Per-Format Overrides */}
              <div className="border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                <button
                  type="button"
                  data-testid="inspector-format-override-toggle"
                  aria-expanded={formatOverrideOpen}
                  onClick={() => setFormatOverrideOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg py-1.5 text-left text-xs font-semibold text-zinc-700 transition hover:text-zinc-900 dark:text-zinc-200 dark:hover:text-white"
                >
                  <span className="flex items-center gap-1.5">
                    <Crosshair className="h-3.5 w-3.5 text-indigo-500" />
                    <span>{t('override.title', { format: formatDisplay.badge })}</span>
                    {projectedCut?.hasFormatOverride && (
                      <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                    )}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400 transition-transform ${
                      formatOverrideOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {formatOverrideOpen && (
                  <section data-testid="format-override-panel" className="mt-2 space-y-2.5">
                    {projectedCut?.hasFormatOverride && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          data-testid="reset-format-override-btn"
                          onClick={() => {
                            clearCutFormatOverride(cut.id, activeFormat)
                            showToast(t('override.resetToast', { format: formatDisplay.badge }))
                          }}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
                        >
                          <RotateCcw className="h-2.5 w-2.5" />
                          {t('override.resetBtn')}
                        </button>
                      </div>
                    )}

                    {/* Interactive Focal Point Pad */}
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span>{t('override.focalPoint')}</span>
                        <span className="font-mono text-[11px]">
                          {Math.round(activeFocalX * 100)}%, {Math.round(activeFocalY * 100)}%
                        </span>
                      </div>
                      <div
                        role="button"
                        tabIndex={0}
                        data-testid="focal-point-pad"
                        aria-label={t('override.focalPoint')}
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect()
                          const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
                          const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
                          setCutFormatOverride(cut.id, activeFormat, {
                            focalPoint: {
                              x: Math.round(x * 100) / 100,
                              y: Math.round(y * 100) / 100,
                            },
                          })
                        }}
                        className="relative h-20 w-full cursor-crosshair overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900"
                      >
                        <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-zinc-300/70 dark:border-zinc-700/70" />
                        <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-zinc-300/70 dark:border-zinc-700/70" />
                        <span
                          style={{
                            left: `${activeFocalX * 100}%`,
                            top: `${activeFocalY * 100}%`,
                          }}
                          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-indigo-600 shadow"
                        />
                      </div>
                    </div>

                    {/* Crop Zoom & Per-Format Timing */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span>{t('override.cropZoom')}</span>
                          <span className="font-mono text-[11px]">{activeCropZoom.toFixed(2)}x</span>
                        </label>
                        <input
                          type="range"
                          aria-label={t('override.cropZoom')}
                          data-testid="format-crop-zoom-slider"
                          min={1}
                          max={2.5}
                          step={0.05}
                          value={activeCropZoom}
                          onChange={(e) =>
                            setCutFormatOverride(cut.id, activeFormat, {
                              cropZoom: Number(e.target.value),
                            })
                          }
                          className="mt-1.5 w-full accent-indigo-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                          {t('override.durationSec')}
                        </label>
                        <SecondsInput
                          key={`${cut.id}:${activeFormat}`}
                          label={t('override.durationSec')}
                          step={0.1}
                          valueMs={activeFmtOverride?.durationMs ?? effectiveDurationMs}
                          onChange={(ms) =>
                            setCutFormatOverride(cut.id, activeFormat, { durationMs: ms })
                          }
                          className="w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
                        />
                      </div>
                    </div>

                    {/* Per-Format Overlay Visibility Toggles */}
                    {cut.visuals.overlays.length > 0 && (
                      <div className="space-y-1">
                        <span className="block text-[11px] text-zinc-500 dark:text-zinc-400">
                          {t('override.overlayVisibility')}
                        </span>
                        <div className="space-y-1">
                          {cut.visuals.overlays.map((ov, ovIdx) => {
                            const isHidden = activeHiddenSet.has(ov.id)
                            return (
                              <button
                                key={ov.id}
                                type="button"
                                data-testid={`toggle-format-overlay-${ovIdx}`}
                                onClick={() =>
                                  toggleCutFormatHiddenOverlay(cut.id, activeFormat, ov.id)
                                }
                                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2 py-1 text-left text-[11px] transition ${
                                  isHidden
                                    ? 'border-zinc-200 bg-zinc-100/70 text-zinc-500 dark:text-zinc-400 line-through dark:border-zinc-800 dark:bg-zinc-900/70'
                                    : 'border-zinc-200 bg-white text-zinc-700 hover:border-indigo-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200'
                                }`}
                              >
                                <span className="truncate">
                                  {ov.text?.trim() || `${ov.type} #${ovIdx + 1}`}
                                </span>
                                {isHidden ? (
                                  <EyeOff className="h-3 w-3 shrink-0 text-zinc-500 dark:text-zinc-400" />
                                ) : (
                                  <Eye className="h-3 w-3 shrink-0 text-indigo-500" />
                                )}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </section>
                )}
              </div>

              {/* Collapsible Accordion 3: AI Prompt & Cut References */}
              <div className="border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                <button
                  type="button"
                  data-testid="inspector-handoff-toggle"
                  aria-expanded={handoffOpen}
                  onClick={() => setHandoffOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg py-1.5 text-left text-xs font-semibold text-zinc-700 transition hover:text-zinc-900 dark:text-zinc-200 dark:hover:text-white"
                >
                  <span>{t('inspector.handoffSection')}</span>
                  <span className="flex items-center gap-1.5">
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-normal text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                      {engineSpec ? engineSpec.shortName : AI_TARGETS.find((tgt) => tgt.value === aiTarget)?.label}
                      {cut.refs.length > 0 ? ` · ${cut.refs.length}` : ''}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400 transition-transform ${
                        handoffOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {handoffOpen && (
                  <div className="mt-2 space-y-4">
                    {/* Per-Cut Refs */}
                    <section className="space-y-2">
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
                                className="rounded-full p-0.5 text-zinc-500 dark:text-zinc-400 hover:text-red-500"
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
                            if (e.key === 'Enter' && !isImeKey(e.nativeEvent)) {
                              e.preventDefault()
                              handleAddCutRef()
                            }
                          }}
                          placeholder={t('inspector.anchorNamePlaceholder')}
                          aria-label={t('inspector.anchorNamePlaceholder')}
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
                    <section className="space-y-2.5 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                      <div className="flex items-center justify-between gap-2">
                        <span className="block font-semibold text-zinc-700 dark:text-zinc-200">
                          {t('inspector.aiHandoffTitle')}
                        </span>
                        {engineSpec && durationSnap && (
                          <span className="rounded bg-brand-subtle px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-brand">
                            {durationSnap.requestedSec.toFixed(1)}s → {engineSpec.shortName}{' '}
                            {durationSnap.snappedSec}s
                          </span>
                        )}
                      </div>
                      <textarea
                        rows={3}
                        value={cut.externalBrief ?? ''}
                        onChange={(e) => updateExternalBrief(cut.id, e.target.value)}
                        placeholder={t('inspector.aiBriefPlaceholder')}
                        aria-label={t('inspector.aiBriefPlaceholder')}
                        className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 focus:border-brand focus:outline-none dark:border-zinc-800"
                      />
                      <div className="flex items-center gap-1.5">
                        <select
                          value={aiTarget}
                          onChange={(e) => setAiTarget(e.target.value as ExternalHandoffTarget)}
                          aria-label={t('inspector.aiHandoffTitle')}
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

                      {isAiVideoEngine(aiTarget) && (
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                            <button
                              type="button"
                              onClick={() => setPromptMode('paste_ready')}
                              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                                promptMode === 'paste_ready'
                                  ? 'bg-brand-solid text-white'
                                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                              }`}
                            >
                              {t('export.modePasteReady')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPromptMode('structured')}
                              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                                promptMode === 'structured'
                                  ? 'bg-brand-solid text-white'
                                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                              }`}
                            >
                              {t('export.modeStructured')}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDownloadKeyframe()}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
                            title={t('inspector.saveKeyframeDesc')}
                          >
                            <Download className="h-3 w-3 text-brand" />
                            {t('inspector.saveKeyframe')}
                          </button>
                        </div>
                      )}

                      <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap rounded-lg border border-zinc-200 bg-zinc-50 p-2 font-mono text-[11px] leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                        {compiledCutPrompt}
                      </pre>
                    </section>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </aside>
    </>
  )
}
