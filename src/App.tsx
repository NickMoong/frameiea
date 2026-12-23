import { lazy, Suspense, useEffect, useRef, useState } from 'react'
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
import { CutInspector } from '@/components/CutInspector'
import { FloatingToolbar } from '@/components/FloatingToolbar'
import { LandingPage, type LaunchOptions } from '@/components/LandingPage'
import { SampleQuickStartBar } from '@/components/SampleQuickStartBar'
import { ScrollMode } from '@/components/ScrollMode'
import type { SharedPreviewPayload } from '@/components/SharedBoardViewer'
import { StoryArcBar } from '@/components/StoryArcBar'
import { StoryRail } from '@/components/StoryRail'
import { TopBar } from '@/components/TopBar'

const CanvasMode = lazy(() =>
  import('@/components/CanvasMode').then((m) => ({ default: m.CanvasMode })),
)
const AiSettingsModal = lazy(() =>
  import('@/components/AiSettingsModal').then((m) => ({ default: m.AiSettingsModal })),
)
const AnimaticModal = lazy(() =>
  import('@/components/AnimaticModal').then((m) => ({ default: m.AnimaticModal })),
)
const CloudWorkspaceModal = lazy(() =>
  import('@/components/CloudWorkspaceModal').then((m) => ({ default: m.CloudWorkspaceModal })),
)
const CommandPaletteModal = lazy(() =>
  import('@/components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal })),
)
const CommunityHubModal = lazy(() =>
  import('@/components/CommunityHubModal').then((m) => ({ default: m.CommunityHubModal })),
)
const CutStageModal = lazy(() =>
  import('@/components/CutStageModal').then((m) => ({ default: m.CutStageModal })),
)
const ExportModal = lazy(() =>
  import('@/components/ExportModal').then((m) => ({ default: m.ExportModal })),
)
const ProjectSwitcherModal = lazy(() =>
  import('@/components/ProjectSwitcherModal').then((m) => ({ default: m.ProjectSwitcherModal })),
)
const ReviewAndHistoryModal = lazy(() =>
  import('@/components/ReviewAndHistoryModal').then((m) => ({ default: m.ReviewAndHistoryModal })),
)
const ScriptImportModal = lazy(() =>
  import('@/components/ScriptImportModal').then((m) => ({ default: m.ScriptImportModal })),
)
const SharedBoardViewer = lazy(() =>
  import('@/components/SharedBoardViewer').then((m) => ({ default: m.SharedBoardViewer })),
)
const ShortcutsModal = lazy(() =>
  import('@/components/ShortcutsModal').then((m) => ({ default: m.ShortcutsModal })),
)
import { parseE2eeShareLocation } from '@/core/e2ee'
import {
  AI_VIDEO_ENGINE_SPECS,
  inferAiVideoEngineFromFilename,
  matchFilenameToCutIndex,
} from '@/core/handoff'
import { SHARE_HASH_PREFIX } from '@/core/shareLink'
import { createTemplateDocument, isStarterTemplateId } from '@/core/templates'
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
    toast,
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

  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [projectsOpen, setProjectsOpen] = useState(false)
  const [scriptImportOpen, setScriptImportOpen] = useState(false)
  const [animaticOpen, setAnimaticOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false)
  const [communityHubOpen, setCommunityHubOpen] = useState(false)
  const [communityHubTab, setCommunityHubTab] = useState<'stamps' | 'templates' | 'import'>('stamps')
  const [reviewHistoryOpen, setReviewHistoryOpen] = useState(false)
  const [reviewHistoryTab, setReviewHistoryTab] = useState<'review' | 'snapshots'>('review')
  const [cloudWorkspaceOpen, setCloudWorkspaceOpen] = useState(false)
  const [sharedDocPreview, setSharedDocPreview] = useState<SharedPreviewPayload | null>(null)
  const [quickStartDismissed, setQuickStartDismissed] = useState(() => {
    try {
      return localStorage.getItem('frameiea:quickstart-dismissed:v1') === '1'
    } catch {
      return false
    }
  })
  const urlLaunchHandledRef = useRef(false)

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
    setCommunityHubOpen(true)
  }

  const openReviewHistory = (tab: 'review' | 'snapshots' = 'review') => {
    setReviewHistoryTab(tab)
    setReviewHistoryOpen(true)
  }

  const anyModalOpen =
    commandPaletteOpen ||
    shortcutsOpen ||
    projectsOpen ||
    scriptImportOpen ||
    animaticOpen ||
    exportOpen ||
    aiSettingsOpen ||
    communityHubOpen ||
    reviewHistoryOpen ||
    cloudWorkspaceOpen ||
    Boolean(sharedDocPreview) ||
    Boolean(focusCutId)

  useEffect(() => {
    void hydrate()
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
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandPaletteOpen((v) => !v)
        return
      }

      if (e.key === 'Escape') {
        if (commandPaletteOpen) {
          e.preventDefault()
          setCommandPaletteOpen(false)
          return
        }
        if (animaticOpen) {
          e.preventDefault()
          setAnimaticOpen(false)
          return
        }
        if (exportOpen) {
          e.preventDefault()
          setExportOpen(false)
          return
        }
        if (scriptImportOpen) {
          e.preventDefault()
          setScriptImportOpen(false)
          return
        }
        if (projectsOpen) {
          e.preventDefault()
          setProjectsOpen(false)
          return
        }
        if (shortcutsOpen) {
          e.preventDefault()
          setShortcutsOpen(false)
          return
        }
        if (aiSettingsOpen) {
          e.preventDefault()
          setAiSettingsOpen(false)
          return
        }
        if (communityHubOpen) {
          e.preventDefault()
          setCommunityHubOpen(false)
          return
        }
        if (reviewHistoryOpen) {
          e.preventDefault()
          setReviewHistoryOpen(false)
          return
        }
        if (cloudWorkspaceOpen) {
          e.preventDefault()
          setCloudWorkspaceOpen(false)
          return
        }
        if (reviewPinMode) {
          e.preventDefault()
          setReviewPinMode(false)
          return
        }
        if (focusCutId) {
          e.preventDefault()
          setFocusCutId(null)
          return
        }
        if (window.innerWidth < 1024 && (leftRailOpen || inspectorOpen)) {
          e.preventDefault()
          if (leftRailOpen) setLeftRailOpen(false)
          if (inspectorOpen) setInspectorOpen(false)
          return
        }
        if (isTypingTarget(e.target)) {
          ;(e.target as HTMLElement).blur()
          return
        }
        selectCut(null)
        return
      }

      if (anyModalOpen) return

      if (mod && e.key.toLowerCase() === 'z') {
        if (isTypingTarget(e.target)) return
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        if (isTypingTarget(e.target)) return
        e.preventDefault()
        redo()
        return
      }
      if (isTypingTarget(e.target)) return

      if (e.key === '?') {
        e.preventDefault()
        setShortcutsOpen(true)
        return
      }
      if (e.key === '[') {
        e.preventDefault()
        setLeftRailOpen(!leftRailOpen)
        return
      }
      if (e.key === ']') {
        e.preventDefault()
        setInspectorOpen(!inspectorOpen)
        return
      }

      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) setTempPan(true)
        return
      }

      const targetEl = e.target as HTMLElement | null
      const isInteractiveClickTarget = Boolean(targetEl?.closest('button, a, [role="button"]'))

      if (e.key === 'Enter' && !isInteractiveClickTarget && selectedCutId) {
        e.preventDefault()
        setFocusCutId(selectedCutId)
        return
      }

      const key = e.key.toLowerCase()
      if (key === 'v') setTool('select')
      else if (key === 'h') setTool('pan')
      else if (key === 'c') addCut()
      else if (key === 'f') setTool('stamp')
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
    aiSettingsOpen,
    animaticOpen,
    anyModalOpen,
    cloudWorkspaceOpen,
    commandPaletteOpen,
    communityHubOpen,
    exportOpen,
    focusCutId,
    inspectorOpen,
    leftRailOpen,
    projectsOpen,
    redo,
    reviewHistoryOpen,
    reviewPinMode,
    scriptImportOpen,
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
    shortcutsOpen,
    undo,
  ])

  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      if (anyModalOpen) return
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
  }, [anyModalOpen, attachImageFile, doc.cuts, selectedCutId, showToast, t])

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
  }, [attachImageFile, doc, importDocument, replaceDocument, selectedCutId, showToast, t])

  return (
    <div className="studio-shell flex h-screen w-screen flex-col overflow-hidden bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <TopBar
        onGoHome={onGoHome}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onOpenScriptImport={() => setScriptImportOpen(true)}
        onOpenAnimatic={() => setAnimaticOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onOpenAiSettings={() => setAiSettingsOpen(true)}
        onOpenCommunityHub={openCommunityHub}
        onOpenReviewHistory={openReviewHistory}
        onOpenCloudWorkspace={() => setCloudWorkspaceOpen(true)}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <StoryRail
          onOpenProjects={() => setProjectsOpen(true)}
          onOpenScriptImport={() => setScriptImportOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />

        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          <StoryArcBar />
          {doc.projectId === 'local-demo' &&
            doc.cuts.length > 0 &&
            past.length === 0 &&
            !quickStartDismissed &&
            !sharedDocPreview && (
              <SampleQuickStartBar
                onOpenScriptImport={() => setScriptImportOpen(true)}
                onOpenAnimatic={() => setAnimaticOpen(true)}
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
              <Suspense fallback={null}>
                <CanvasMode onOpenScriptImport={() => setScriptImportOpen(true)} />
              </Suspense>
            )}
            {mode === 'board' && (
              <BoardMode onOpenScriptImport={() => setScriptImportOpen(true)} />
            )}
            {mode === 'scroll' && (
              <ScrollMode onOpenScriptImport={() => setScriptImportOpen(true)} />
            )}
          </main>

          <FloatingToolbar onOpenCommunityHub={openCommunityHub} />
        </div>

        <CutInspector
          onOpenAiSettings={() => setAiSettingsOpen(true)}
          onOpenCommunityHub={openCommunityHub}
        />
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print fixed left-1/2 top-16 z-50 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full px-4 py-1.5 text-center text-xs font-medium shadow-lg transition ${
            toast.tone === 'error'
              ? 'bg-red-600 text-white'
              : 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
          }`}
        >
          {toast.message}
        </div>
      )}

      <Suspense fallback={null}>
        {focusCutId && <CutStageModal />}

        {commandPaletteOpen && (
          <CommandPaletteModal
            open={commandPaletteOpen}
            onClose={() => setCommandPaletteOpen(false)}
            onOpenProjects={() => setProjectsOpen(true)}
            onOpenScriptImport={() => setScriptImportOpen(true)}
            onOpenAnimatic={() => setAnimaticOpen(true)}
            onOpenExport={() => setExportOpen(true)}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            onOpenAiSettings={() => setAiSettingsOpen(true)}
            onOpenCommunityHub={() => openCommunityHub('stamps')}
            onOpenReviewHistory={() => openReviewHistory('review')}
            onOpenCloudWorkspace={() => setCloudWorkspaceOpen(true)}
          />
        )}
        {shortcutsOpen && (
          <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
        )}
        {projectsOpen && (
          <ProjectSwitcherModal
            open={projectsOpen}
            onClose={() => setProjectsOpen(false)}
            onOpenCommunityHub={(tab) => {
              setProjectsOpen(false)
              openCommunityHub(tab ?? 'templates')
            }}
          />
        )}
        {scriptImportOpen && (
          <ScriptImportModal open={scriptImportOpen} onClose={() => setScriptImportOpen(false)} />
        )}
        {animaticOpen && (
          <AnimaticModal open={animaticOpen} onClose={() => setAnimaticOpen(false)} />
        )}
        {exportOpen && (
          <ExportModal
            open={exportOpen}
            onClose={() => setExportOpen(false)}
            onOpenCloudWorkspace={() => {
              setExportOpen(false)
              setCloudWorkspaceOpen(true)
            }}
          />
        )}
        {aiSettingsOpen && (
          <AiSettingsModal open={aiSettingsOpen} onClose={() => setAiSettingsOpen(false)} />
        )}
        {communityHubOpen && (
          <CommunityHubModal
            open={communityHubOpen}
            initialTab={communityHubTab}
            onClose={() => setCommunityHubOpen(false)}
          />
        )}
        {reviewHistoryOpen && (
          <ReviewAndHistoryModal
            open={reviewHistoryOpen}
            initialTab={reviewHistoryTab}
            onClose={() => setReviewHistoryOpen(false)}
          />
        )}
        {cloudWorkspaceOpen && (
          <CloudWorkspaceModal
            open={cloudWorkspaceOpen}
            onClose={() => setCloudWorkspaceOpen(false)}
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
    </div>
  )
}
