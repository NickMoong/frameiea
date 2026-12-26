import { Suspense, useEffect, useRef, useState } from 'react'
import { trackEvent } from '@/adapters/analytics'
import {
  extractComfyMetadataFromFile,
  extractStoryboardFromPngFile,
  importUnifiedStoryboardFile,
  isInPlaceImport,
  isProjectImportFilename,
  isZipFile,
} from '@/adapters/browserExport'
import {
  isSupportedMediaFile,
  isSupportedVideoFile,
} from '@/adapters/browserStorage'
import { E2EEShortLinkShareAdapter } from '@/adapters/e2eeShareAdapter'
import { zeroServerShareAdapter } from '@/adapters/zeroServerShare'
import { BoardMode } from '@/components/BoardMode'
import { ChunkBoundary, lazyScreen } from '@/components/ChunkBoundary'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { CutInspector } from '@/components/CutInspector'
import { FloatingToolbar } from '@/components/FloatingToolbar'
import { LandingPage, type LaunchOptions } from '@/components/LandingPage'
import { ScreenLoading, WorkspaceLoading } from '@/components/LoadingStates'
import { SampleQuickStartBar } from '@/components/SampleQuickStartBar'
import { ScrollMode } from '@/components/ScrollMode'
import type { SharedPreviewPayload } from '@/components/SharedBoardViewer'
import { StoryArcBar } from '@/components/StoryArcBar'
import { StoryRail } from '@/components/StoryRail'
import { Toast } from '@/components/Toast'
import { TopBar } from '@/components/TopBar'

const CanvasMode = lazyScreen(() =>
  import('@/components/CanvasMode').then((m) => m.CanvasMode),
)
const AiSettingsModal = lazyScreen(() =>
  import('@/components/AiSettingsModal').then((m) => m.AiSettingsModal),
)
const AnimaticModal = lazyScreen(() =>
  import('@/components/AnimaticModal').then((m) => m.AnimaticModal),
)
const CloudWorkspaceModal = lazyScreen(() =>
  import('@/components/CloudWorkspaceModal').then((m) => m.CloudWorkspaceModal),
)
const CommandPaletteModal = lazyScreen(() =>
  import('@/components/CommandPaletteModal').then((m) => m.CommandPaletteModal),
)
const CommunityHubModal = lazyScreen(() =>
  import('@/components/CommunityHubModal').then((m) => m.CommunityHubModal),
)
const CutStageModal = lazyScreen(() =>
  import('@/components/CutStageModal').then((m) => m.CutStageModal),
)
const ExportModal = lazyScreen(() =>
  import('@/components/ExportModal').then((m) => m.ExportModal),
)
const ProjectSwitcherModal = lazyScreen(() =>
  import('@/components/ProjectSwitcherModal').then((m) => m.ProjectSwitcherModal),
)
const ReviewAndHistoryModal = lazyScreen(() =>
  import('@/components/ReviewAndHistoryModal').then((m) => m.ReviewAndHistoryModal),
)
const ScriptImportModal = lazyScreen(() =>
  import('@/components/ScriptImportModal').then((m) => m.ScriptImportModal),
)
const SharedBoardViewer = lazyScreen(() =>
  import('@/components/SharedBoardViewer').then((m) => m.SharedBoardViewer),
)
const ShortcutsModal = lazyScreen(() =>
  import('@/components/ShortcutsModal').then((m) => m.ShortcutsModal),
)
import { parseE2eeShareLocation } from '@/core/e2ee'
import {
  AI_VIDEO_ENGINE_SPECS,
  inferAiVideoEngineFromFilename,
  matchFilenameToCutIndex,
} from '@/core/handoff'
import { shortcutKey, spaceBelongsToControl } from '@/core/keyboard'
import { SHARE_HASH_PREFIX } from '@/core/shareLink'
import { createTemplateDocument, isStarterTemplateId } from '@/core/templates'
import { hasOpenDialog } from '@/hooks/useDialog'
import { isSupportedLang } from '@/i18n'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import type { FrameieaFormatId } from '@/types/storyboard'

function shouldOpenStudioFromUrl(): boolean {
  if (typeof window === 'undefined') return true
  const path = window.location.pathname.replace(/\/+$/, '')
  if (path.endsWith('/app') || path.endsWith('/studio') || /\/s\/[^/?#]+$/.test(path)) return true
  const hash = window.location.hash
  if (
    hash === '#app' ||
    hash === '#studio' ||
    hash.startsWith(SHARE_HASH_PREFIX) ||
    Boolean(parseE2eeShareLocation(path, hash))
  ) {
    return true
  }
  const params = new URLSearchParams(window.location.search)
  if (params.has('template') || params.has('format') || params.has('app')) return true
  return false
}

type StudioWindow =
  | 'palette'
  | 'shortcuts'
  | 'projects'
  | 'script'
  | 'animatic'
  | 'export'
  | 'ai'
  | 'hub'
  | 'review'
  | 'cloud'

export default function App() {
  const { lang, setLang, setActiveFormat, setMode } = useFrameieaStore()
  const [inStudio, setInStudio] = useState<boolean>(() => shouldOpenStudioFromUrl())

  useEffect(() => {
    const syncRoute = () => setInStudio(shouldOpenStudioFromUrl())
    window.addEventListener('popstate', syncRoute)
    window.addEventListener('hashchange', syncRoute)
    return () => {
      window.removeEventListener('popstate', syncRoute)
      window.removeEventListener('hashchange', syncRoute)
    }
  }, [])

  const handleLaunchStudio = (options?: LaunchOptions) => {
    if (options?.format) setActiveFormat(options.format)
    if (options?.mode) setMode(options.mode)
    try {
      const basePath = window.location.pathname.replace(/\/+$/, '')
      const query = options?.template ? `?template=${encodeURIComponent(options.template)}` : ''
      const targetUrl =
        basePath === '' || basePath === '/' ? `/app${query}` : `${basePath}${query}#app`
      window.history.pushState({ view: 'studio' }, '', targetUrl)
    } catch {
      // ignore history errors
    }
    setInStudio(true)
  }

  const handleGoHome = () => {
    try {
      const cleaned = window.location.pathname.replace(/\/(app|studio)\/?$/, '/') || '/'
      window.history.pushState({ view: 'landing' }, '', cleaned)
    } catch {
      // ignore history errors
    }
    setInStudio(false)
  }

  if (!inStudio) {
    return (
      <LandingPage
        lang={lang}
        onSelectLang={setLang}
        onLaunchStudio={handleLaunchStudio}
      />
    )
  }

  return <StudioWorkspace onGoHome={handleGoHome} />
}

function StudioWorkspace({ onGoHome }: { onGoHome: () => void }) {
  const {
    doc,
    past,
    mode,
    selectedCutId,
    focusCutId,
    leftRailOpen,
    inspectorOpen,
    confirmRequest,
    hydrated,
    lang,
    reviewPinMode,
    cloudConfig,
    hydrate,
    setLang,
    setMode,
    setActiveFormat,
    setTool,
    setTempPan,
    setLeftRailOpen,
    setInspectorOpen,
    setFocusCutId,
    setReviewPinMode,
    flushCloudQueue,
    selectCut,
    selectAdjacentCut,
    addCut,
    undo,
    redo,
    attachImageFile,
    replaceDocument,
    importDocument,
    showToast,
  } = useFrameieaStore()
  const { t } = useT()

  const [openWindow, setOpenWindow] = useState<StudioWindow | null>(null)
  const [communityHubTab, setCommunityHubTab] = useState<'stamps' | 'templates' | 'import'>('stamps')
  const [reviewHistoryTab, setReviewHistoryTab] = useState<'review' | 'snapshots'>('review')
  const [loadFailed, setLoadFailed] = useState(false)
  const [openedUnloaded, setOpenedUnloaded] = useState(false)
  const [sharedDocPreview, setSharedDocPreview] = useState<SharedPreviewPayload | null>(null)
  const [quickStartDismissed, setQuickStartDismissed] = useState(() => {
    try {
      return localStorage.getItem('frameiea:quickstart-dismissed:v1') === '1'
    } catch {
      return false
    }
  })
  const urlLaunchHandledRef = useRef(false)
  const ready = hydrated || openedUnloaded
  const closeWindow = () => setOpenWindow(null)

  useEffect(() => {
    if (doc.projectId === 'local-demo' && past.length > 0 && !quickStartDismissed) {
      setQuickStartDismissed(true)
      try {
        localStorage.setItem('frameiea:quickstart-dismissed:v1', '1')
      } catch {
        // ignore storage errors
      }
    }
  }, [doc.projectId, past.length, quickStartDismissed])

  const openCommunityHub = (tab: 'stamps' | 'templates' | 'import' = 'stamps') => {
    setCommunityHubTab(tab)
    setOpenWindow('hub')
  }

  const openReviewHistory = (tab: 'review' | 'snapshots' = 'review') => {
    setReviewHistoryTab(tab)
    setOpenWindow('review')
  }

  useEffect(() => {
    hydrate().catch((err) => {
      console.error('Could not load the workspace', err)
      setLoadFailed(true)
    })
  }, [hydrate])

  // Handle URL launch parameters (?lang=ko|en, ?template=..., ?format=...)
  useEffect(() => {
    if (!hydrated || urlLaunchHandledRef.current || typeof window === 'undefined') return
    urlLaunchHandledRef.current = true

    const params = new URLSearchParams(window.location.search)
    const langParam = params.get('lang')
    const resolvedLang = isSupportedLang(langParam) ? langParam : lang
    if (isSupportedLang(langParam)) {
      setLang(langParam)
    }

    const templateParam = params.get('template')
    const formatParam = params.get('format') as FrameieaFormatId | null
    const validFormats: FrameieaFormatId[] = ['webtoon', 'film', 'shorts', 'sns', 'animation']

    let handledQuery = Boolean(langParam)
    if (isStarterTemplateId(templateParam)) {
      const tplDoc = createTemplateDocument(templateParam, resolvedLang)
      replaceDocument(tplDoc)
      trackEvent('template_loaded', { template: templateParam, source: 'url' })
      showToast(t('project.templateLoaded', { title: tplDoc.title }))
      handledQuery = true
    } else if (formatParam && validFormats.includes(formatParam)) {
      setActiveFormat(formatParam)
      trackEvent('format_switch', { format: formatParam })
      handledQuery = true
    }

    if (handledQuery) {
      const cleanUrl = `${window.location.pathname}${window.location.hash}`
      window.history.replaceState(null, '', cleanUrl)
    }
  }, [hydrated, lang, replaceDocument, setActiveFormat, setLang, showToast, t])

  // Handle zero-backend #share=... links and E2EE /s/<id>#key=... short links
  useEffect(() => {
    if (typeof window === 'undefined') return
    const checkShareHash = async () => {
      if (window.location.hash.startsWith(SHARE_HASH_PREFIX)) {
        const resolved = await zeroServerShareAdapter.resolve(window.location.hash)
        if (resolved) {
          setSharedDocPreview({ doc: resolved.doc, source: 'link' })
          trackEvent('share_viewer_opened', { source: 'link', cuts: resolved.doc.cuts.length })
        } else {
          showToast(t('share.invalidLink'), 'error')
        }
        return
      }
      const e2eeLink = parseE2eeShareLocation(window.location.pathname, window.location.hash)
      if (e2eeLink) {
        if (!cloudConfig.shareApiUrl) {
          showToast(t('share.endpointMissing'), 'error')
          return
        }
        try {
          const adapter = new E2EEShortLinkShareAdapter({
            endpointUrl: cloudConfig.shareApiUrl,
          })
          const resolved = await adapter.resolve(window.location.href)
          if (resolved) {
            setSharedDocPreview({ doc: resolved.doc, source: 'link' })
          }
        } catch (err) {
          showToast(err instanceof Error ? err.message : t('share.invalidLink'), 'error')
        }
      }
    }
    void checkShareHash()
    const onHashChange = () => {
      void checkShareHash()
    }
    const onOnline = () => {
      void flushCloudQueue()
    }
    window.addEventListener('hashchange', onHashChange)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      window.removeEventListener('online', onOnline)
    }
  }, [cloudConfig.shareApiUrl, flushCloudQueue, showToast, t])

  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null
      return Boolean(
        el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable),
      )
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (!ready || e.isComposing) return
      const mod = e.ctrlKey || e.metaKey
      const typesSymbol = e.getModifierState('AltGraph')
      const key = typesSymbol ? e.key : shortcutKey(e)

      if (mod && key === 'k') {
        e.preventDefault()
        // The palette may open on top of the cut stage, but not on top of another window.
        setOpenWindow((w) => (w === null ? 'palette' : w === 'palette' ? null : w))
        return
      }

      if (hasOpenDialog()) return

      if (e.key === 'Escape') {
        if (reviewPinMode) {
          e.preventDefault()
          setReviewPinMode(false)
        } else if (window.innerWidth < 1024 && (leftRailOpen || inspectorOpen)) {
          e.preventDefault()
          if (leftRailOpen) setLeftRailOpen(false)
          if (inspectorOpen) setInspectorOpen(false)
        } else if (isTypingTarget(e.target)) {
          ;(e.target as HTMLElement).blur()
        } else {
          selectCut(null)
        }
        return
      }

      if (isTypingTarget(e.target)) return

      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      if (mod && key === 'y') {
        e.preventDefault()
        redo()
        return
      }
      // Everything below is a plain key: leave Ctrl+C, Alt+1 and the like to the browser.
      if ((mod || e.altKey) && !typesSymbol) return

      if (key === '?') {
        e.preventDefault()
        setOpenWindow('shortcuts')
        return
      }
      if (key === '[') {
        e.preventDefault()
        setLeftRailOpen(!leftRailOpen)
        return
      }
      if (key === ']') {
        e.preventDefault()
        setInspectorOpen(!inspectorOpen)
        return
      }

      if (e.code === 'Space') {
        if (spaceBelongsToControl(e.target)) return
        e.preventDefault()
        if (!e.repeat) setTempPan(true)
        return
      }

      const targetEl = e.target as HTMLElement | null
      const isInteractiveClickTarget = Boolean(targetEl?.closest('button, a, [role="button"]'))

      if (key === 'enter' && !isInteractiveClickTarget && selectedCutId) {
        e.preventDefault()
        setFocusCutId(selectedCutId)
        return
      }

      if (key === 'v') setTool('select')
      else if (key === 'h') setTool('pan')
      else if (key === 'c') {
        if (!e.repeat) addCut()
      } else if (key === 'f') setTool('stamp')
      else if (key === 'b') setTool('sketch')
      else if (key === 't') setTool('bubble')
      else if (key === 'e' && selectedCutId) {
        e.preventDefault()
        setFocusCutId(selectedCutId)
      } else if (key === 'j') selectAdjacentCut(1)
      else if (key === 'k') selectAdjacentCut(-1)
      else if (key === '1') setMode('canvas')
      else if (key === '2') setMode('board')
      else if (key === '3') setMode('scroll')
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setTempPan(false)
    }

    const onBlur = () => setTempPan(false)

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [
    addCut,
    inspectorOpen,
    leftRailOpen,
    ready,
    redo,
    reviewPinMode,
    selectAdjacentCut,
    selectCut,
    selectedCutId,
    setFocusCutId,
    setInspectorOpen,
    setLeftRailOpen,
    setMode,
    setReviewPinMode,
    setTempPan,
    setTool,
    undo,
  ])

  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      if (!ready || hasOpenDialog()) return
      const items = e.clipboardData?.items
      if (!items) return
      const imageItem = Array.from(items).find((item) => item.type.startsWith('image/'))
      if (!imageItem) return
      const file = imageItem.getAsFile()
      if (!file) return
      const targetCutId = selectedCutId ?? doc.cuts[0]?.id
      if (!targetCutId) return
      e.preventDefault()
      try {
        await attachImageFile(targetCutId, file, { kind: 'image' })
        showToast(t('app.clipboardPasted'))
      } catch (err) {
        showToast(err instanceof Error ? err.message : t('inspector.uploadError'), 'error')
      }
    }

    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [attachImageFile, doc.cuts, ready, selectedCutId, showToast, t])

  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault()
      }
    }

    const onDrop = async (e: DragEvent) => {
      const files = Array.from(e.dataTransfer?.files ?? [])
      if (files.length === 0) return
      e.preventDefault()
      if (!ready) return

      const nonImageProjectFile = files.find((f) => isProjectImportFilename(f.name))
      const fallbackZipFile =
        !nonImageProjectFile && files.length === 1 && !isSupportedMediaFile(files[0])
          ? (await isZipFile(files[0]))
            ? files[0]
            : undefined
          : undefined
      const projectFile = nonImageProjectFile ?? fallbackZipFile

      if (projectFile) {
        try {
          const result = await importUnifiedStoryboardFile(projectFile, doc)
          if (result.kind !== 'png_plain') {
            const outcome = isInPlaceImport(result.kind)
              ? null
              : await importDocument(result.doc)
            if (outcome?.status === 'blocked') return
            if (!outcome) replaceDocument(result.doc)
            if (result.kind === 'aufz') {
              showToast(
                t('app.aufzLoaded', {
                  title: result.doc.title,
                  assets: result.restoredAssetsCount,
                }),
              )
            } else if (result.kind === 'otio_conform') {
              showToast(t('export.otioConformDone', { count: result.matchedCuts }))
            } else if (result.kind === 'otio_import') {
              showToast(
                t('app.otioImported', { title: result.doc.title, count: result.doc.cuts.length }),
              )
            } else if (result.kind === 'fountain_conform') {
              showToast(t('app.fountainConformed', { count: result.matchedCuts }))
            } else if (result.kind === 'csv_conform') {
              showToast(t('app.csvConformed', { count: result.matchedCuts }))
            } else if (result.kind === 'storyboarder_import') {
              showToast(
                t('app.storyboarderImported', {
                  title: result.doc.title,
                  count: result.doc.cuts.length,
                }),
              )
            } else if (result.kind === 'script_import') {
              showToast(
                t('app.scriptFileImported', {
                  title: result.doc.title,
                  count: result.doc.cuts.length,
                }),
              )
            } else if (result.kind === 'canvas_import') {
              showToast(
                t('app.canvasImported', {
                  title: result.doc.title,
                  count: result.doc.cuts.length,
                }),
              )
            } else {
              showToast(t('app.docLoaded', { title: result.doc.title }))
            }
            if (outcome?.status === 'copied') {
              showToast(t('store.importedAsCopy', { title: outcome.title }))
            }
          }
        } catch (err) {
          showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
        }
        return
      }

      const mediaFiles = files.filter((f) => isSupportedMediaFile(f))
      if (mediaFiles.length === 0) return

      // ComfyUI-style Remix PNG detection: if a single Frameiea PNG with embedded AUF v2 is dropped,
      // open the Read-Only Remix Viewer (still offering 1-click "Attach as Cut Image Instead").
      if (mediaFiles.length === 1 && mediaFiles[0].type.startsWith('image/')) {
        const embedded = await extractStoryboardFromPngFile(mediaFiles[0])
        if (embedded) {
          setSharedDocPreview({
            doc: embedded,
            source: 'png',
            fallbackImageFile: mediaFiles[0],
          })
          trackEvent('share_viewer_opened', { source: 'png', cuts: embedded.cuts.length })
          return
        }
      }

      if (doc.cuts.length === 0) return

      const baseIdx = Math.max(
        0,
        doc.cuts.findIndex((c) => c.id === selectedCutId),
      )

      let attachedCount = 0
      let videoAttachedCount = 0
      let comfyAttachedCount = 0
      for (let i = 0; i < mediaFiles.length; i += 1) {
        const file = mediaFiles[i]
        const matchedIdx = matchFilenameToCutIndex(file.name, doc.cuts.length)
        const targetIdx =
          matchedIdx !== null ? matchedIdx : Math.min(doc.cuts.length - 1, baseIdx + i)
        const targetCut = doc.cuts[targetIdx]
        if (!targetCut) continue
        try {
          if (isSupportedVideoFile(file)) {
            const inferredEngine = inferAiVideoEngineFromFilename(file.name)
            const engineSpec = inferredEngine ? AI_VIDEO_ENGINE_SPECS[inferredEngine] : null
            await attachImageFile(targetCut.id, file, {
              kind: 'video',
              source: engineSpec ? 'cloud_ai' : 'upload',
              ...(inferredEngine ? { adapterId: inferredEngine } : {}),
              label: engineSpec ? engineSpec.shortName : file.name.replace(/\.[^.]+$/, ''),
              ...(engineSpec
                ? {
                    provenance: {
                      origin: 'ai_generated',
                      generator: engineSpec.name,
                      c2paDigitalSourceType: 'trainedAlgorithmicMedia',
                      createdAt: Date.now(),
                    },
                  }
                : {}),
            })
            videoAttachedCount += 1
            attachedCount += 1
            continue
          }

          const comfyMeta =
            file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')
              ? await extractComfyMetadataFromFile(file)
              : null
          if (comfyMeta) {
            await attachImageFile(targetCut.id, file, {
              kind: 'image',
              source: 'local_ai',
              adapterId: 'comfyui',
              promptUsed: comfyMeta.positivePrompt,
              negativeUsed: comfyMeta.negativePrompt,
              seed: comfyMeta.seed,
              provenance: comfyMeta.provenance,
            })
            comfyAttachedCount += 1
          } else {
            await attachImageFile(targetCut.id, file, { kind: 'image' })
          }
          attachedCount += 1
        } catch (err) {
          showToast(err instanceof Error ? err.message : t('inspector.uploadError'), 'error')
        }
      }

      if (videoAttachedCount > 0) {
        trackEvent('video_take_attached', { count: videoAttachedCount })
        showToast(t('app.videosAttached', { count: videoAttachedCount }))
      } else if (comfyAttachedCount > 0) {
        trackEvent('comfy_png_attached', { count: comfyAttachedCount })
        showToast(t('app.comfyPngAttached', { count: comfyAttachedCount }))
      } else if (attachedCount > 0) {
        showToast(t('app.imagesAttached', { count: attachedCount }))
      }
    }

    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [attachImageFile, doc, importDocument, ready, replaceDocument, selectedCutId, showToast, t])

  return (
    <div className="studio-shell flex h-screen w-screen flex-col overflow-hidden bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {!ready ? (
        <WorkspaceLoading failed={loadFailed} onContinue={() => setOpenedUnloaded(true)} />
      ) : (
        <>
          <TopBar
            onGoHome={onGoHome}
            onOpenCommandPalette={() => setOpenWindow('palette')}
            onOpenScriptImport={() => setOpenWindow('script')}
            onOpenAnimatic={() => setOpenWindow('animatic')}
            onOpenExport={() => setOpenWindow('export')}
            onOpenAiSettings={() => setOpenWindow('ai')}
            onOpenCommunityHub={openCommunityHub}
            onOpenReviewHistory={openReviewHistory}
            onOpenCloudWorkspace={() => setOpenWindow('cloud')}
          />

          <div className="relative flex min-h-0 flex-1 overflow-hidden">
            <StoryRail
              onOpenProjects={() => setOpenWindow('projects')}
              onOpenScriptImport={() => setOpenWindow('script')}
              onOpenShortcuts={() => setOpenWindow('shortcuts')}
            />

            <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
              <StoryArcBar />
              {doc.projectId === 'local-demo' &&
                doc.cuts.length > 0 &&
                past.length === 0 &&
                !quickStartDismissed &&
                !sharedDocPreview && (
                  <SampleQuickStartBar
                    onOpenScriptImport={() => setOpenWindow('script')}
                    onOpenAnimatic={() => setOpenWindow('animatic')}
                    onDismiss={() => {
                      setQuickStartDismissed(true)
                      try {
                        localStorage.setItem('frameiea:quickstart-dismissed:v1', '1')
                      } catch {
                        // ignore storage errors
                      }
                    }}
                  />
                )}

              <main
                className={`min-h-0 flex-1 ${
                  mode === 'canvas' ? 'overflow-hidden' : 'overflow-y-auto'
                }`}
              >
                {mode === 'canvas' && (
                  <ChunkBoundary screen={mode} onClose={() => setMode('board')}>
                    <Suspense fallback={<ScreenLoading />}>
                      <CanvasMode onOpenScriptImport={() => setOpenWindow('script')} />
                    </Suspense>
                  </ChunkBoundary>
                )}
                {mode === 'board' && (
                  <BoardMode onOpenScriptImport={() => setOpenWindow('script')} />
                )}
                {mode === 'scroll' && (
                  <ScrollMode onOpenScriptImport={() => setOpenWindow('script')} />
                )}
              </main>

              <FloatingToolbar onOpenCommunityHub={openCommunityHub} />
            </div>

            <CutInspector
              onOpenAiSettings={() => setOpenWindow('ai')}
              onOpenCommunityHub={openCommunityHub}
            />
          </div>
        </>
      )}

      <ChunkBoundary
        screen={openWindow ?? focusCutId}
        onClose={() => {
          closeWindow()
          setFocusCutId(null)
          setSharedDocPreview(null)
        }}
      >
        <Suspense fallback={<ScreenLoading />}>
          {focusCutId && <CutStageModal />}

          {openWindow === 'palette' && (
            <CommandPaletteModal
              open
              onClose={closeWindow}
              onOpenProjects={() => setOpenWindow('projects')}
              onOpenScriptImport={() => setOpenWindow('script')}
              onOpenAnimatic={() => setOpenWindow('animatic')}
              onOpenExport={() => setOpenWindow('export')}
              onOpenShortcuts={() => setOpenWindow('shortcuts')}
              onOpenAiSettings={() => setOpenWindow('ai')}
              onOpenCommunityHub={() => openCommunityHub('stamps')}
              onOpenReviewHistory={() => openReviewHistory('review')}
              onOpenCloudWorkspace={() => setOpenWindow('cloud')}
            />
          )}
          {openWindow === 'shortcuts' && (
            <ShortcutsModal open onClose={closeWindow} />
          )}
          {openWindow === 'projects' && (
            <ProjectSwitcherModal
              open
              onClose={closeWindow}
              onOpenCommunityHub={(tab) => openCommunityHub(tab ?? 'templates')}
            />
          )}
          {openWindow === 'script' && (
            <ScriptImportModal open onClose={closeWindow} />
          )}
          {openWindow === 'animatic' && (
            <AnimaticModal open onClose={closeWindow} />
          )}
          {openWindow === 'export' && (
            <ExportModal
              open
              onClose={closeWindow}
              onOpenCloudWorkspace={() => setOpenWindow('cloud')}
            />
          )}
          {openWindow === 'ai' && (
            <AiSettingsModal open onClose={closeWindow} />
          )}
          {openWindow === 'hub' && (
            <CommunityHubModal
              open
              initialTab={communityHubTab}
              onClose={closeWindow}
            />
          )}
          {openWindow === 'review' && (
            <ReviewAndHistoryModal
              open
              initialTab={reviewHistoryTab}
              onClose={closeWindow}
            />
          )}
          {openWindow === 'cloud' && (
            <CloudWorkspaceModal
              open
              onClose={closeWindow}
            />
          )}

          {sharedDocPreview && (
            <SharedBoardViewer
              payload={sharedDocPreview}
              onDismiss={() => {
                setSharedDocPreview(null)
                if (window.location.hash.startsWith(SHARE_HASH_PREFIX)) {
                  window.history.replaceState(
                    null,
                    '',
                    window.location.pathname + window.location.search,
                  )
                }
              }}
              onRemix={async (importedDoc, source) => {
                const outcome = await importDocument(importedDoc)
                if (outcome.status === 'blocked') return
                if (source === 'png') {
                  trackEvent('png_remix_loaded', { cuts: importedDoc.cuts.length, source: 'drop' })
                } else {
                  trackEvent('share_link_imported', { cuts: importedDoc.cuts.length })
                }
                showToast(
                  outcome.status === 'copied'
                    ? t('store.importedAsCopy', { title: outcome.title })
                    : t('share.importedToast', { title: importedDoc.title }),
                )
                setSharedDocPreview(null)
                if (window.location.hash.startsWith(SHARE_HASH_PREFIX)) {
                  window.history.replaceState(
                    null,
                    '',
                    window.location.pathname + window.location.search,
                  )
                }
              }}
              onAttachImageInstead={async (file) => {
                setSharedDocPreview(null)
                const targetCutId = selectedCutId ?? doc.cuts[0]?.id
                if (!targetCutId) return
                try {
                  await attachImageFile(targetCutId, file, { kind: 'image' })
                  showToast(t('app.imagesAttached', { count: 1 }))
                } catch (err) {
                  showToast(err instanceof Error ? err.message : t('inspector.uploadError'), 'error')
                }
              }}
              onToast={showToast}
            />
          )}
        </Suspense>
      </ChunkBoundary>

      {confirmRequest && <ConfirmDialog request={confirmRequest} />}
      <Toast />
    </div>
  )
}
