import { useEffect, useRef, useState } from 'react'
import { Download, ExternalLink, Share2, Sparkles, X } from 'lucide-react'
import { trackEvent } from '@/adapters/analytics'
import { importAufJsonFile } from '@/adapters/browserExport'
import { fileToDataUrl } from '@/adapters/browserStorage'
import { AnimaticModal } from '@/components/AnimaticModal'
import { BoardMode } from '@/components/BoardMode'
import { CanvasMode } from '@/components/CanvasMode'
import { CommandPaletteModal } from '@/components/CommandPaletteModal'
import { CutInspector } from '@/components/CutInspector'
import { CutStageModal } from '@/components/CutStageModal'
import { ExportModal } from '@/components/ExportModal'
import { FloatingToolbar } from '@/components/FloatingToolbar'
import { ProjectSwitcherModal } from '@/components/ProjectSwitcherModal'
import { ScriptImportModal } from '@/components/ScriptImportModal'
import { ScrollMode } from '@/components/ScrollMode'
import { ShortcutsModal } from '@/components/ShortcutsModal'
import { StoryArcBar } from '@/components/StoryArcBar'
import { StoryRail } from '@/components/StoryRail'
import { TopBar } from '@/components/TopBar'
import { matchFilenameToCutIndex } from '@/core/handoff'
import { parseShareHash, SHARE_HASH_PREFIX } from '@/core/shareLink'
import { createTemplateDocument, isStarterTemplateId } from '@/core/templates'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import type { FrameieaFormatId, StoryboardDocument } from '@/types/storyboard'

export default function App() {
  const {
    doc,
    mode,
    selectedCutId,
    focusCutId,
    leftRailOpen,
    inspectorOpen,
    toast,
    hydrated,
    lang,
    hydrate,
    setLang,
    setMode,
    setActiveFormat,
    setTool,
    setTempPan,
    setLeftRailOpen,
    setInspectorOpen,
    setFocusCutId,
    selectCut,
    selectAdjacentCut,
    addCut,
    undo,
    redo,
    attachImage,
    replaceDocument,
    showToast,
  } = useFrameieaStore()
  const { t } = useT()

  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [projectsOpen, setProjectsOpen] = useState(false)
  const [scriptImportOpen, setScriptImportOpen] = useState(false)
  const [animaticOpen, setAnimaticOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [aetherModalOpen, setAetherModalOpen] = useState(false)
  const [sharedDocPreview, setSharedDocPreview] = useState<StoryboardDocument | null>(null)
  const urlLaunchHandledRef = useRef(false)

  const anyModalOpen =
    commandPaletteOpen ||
    shortcutsOpen ||
    projectsOpen ||
    scriptImportOpen ||
    animaticOpen ||
    exportOpen ||
    aetherModalOpen ||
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
    const resolvedLang = langParam === 'ko' || langParam === 'en' ? langParam : lang
    if (langParam === 'ko' || langParam === 'en') {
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

  // Handle zero-backend #share=... links
  useEffect(() => {
    if (typeof window === 'undefined') return
    const checkShareHash = async () => {
      if (!window.location.hash.startsWith(SHARE_HASH_PREFIX)) return
      const decoded = await parseShareHash(window.location.hash)
      if (decoded) {
        setSharedDocPreview(decoded)
      } else {
        showToast(t('share.invalidLink'), 'error')
      }
    }
    void checkShareHash()
    const onHashChange = () => {
      void checkShareHash()
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [showToast, t])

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
        if (aetherModalOpen) {
          e.preventDefault()
          setAetherModalOpen(false)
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
    aetherModalOpen,
    animaticOpen,
    anyModalOpen,
    commandPaletteOpen,
    exportOpen,
    focusCutId,
    inspectorOpen,
    leftRailOpen,
    projectsOpen,
    redo,
    scriptImportOpen,
    selectAdjacentCut,
    selectCut,
    selectedCutId,
    setFocusCutId,
    setInspectorOpen,
    setLeftRailOpen,
    setMode,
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
        const url = await fileToDataUrl(file)
        attachImage(targetCutId, url)
        showToast(t('app.clipboardPasted'))
      } catch (err) {
        showToast(err instanceof Error ? err.message : t('inspector.uploadError'), 'error')
      }
    }

    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [anyModalOpen, attachImage, doc.cuts, selectedCutId, showToast, t])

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

      const jsonFile = files.find((f) => f.name.endsWith('.json'))
      if (jsonFile) {
        try {
          const imported = await importAufJsonFile(jsonFile)
          replaceDocument(imported)
          showToast(t('app.docLoaded', { title: imported.title }))
        } catch (err) {
          showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
        }
        return
      }

      const imageFiles = files.filter((f) => f.type.startsWith('image/'))
      if (imageFiles.length === 0 || doc.cuts.length === 0) return

      const baseIdx = Math.max(
        0,
        doc.cuts.findIndex((c) => c.id === selectedCutId),
      )

      let attachedCount = 0
      for (let i = 0; i < imageFiles.length; i += 1) {
        const file = imageFiles[i]
        const matchedIdx = matchFilenameToCutIndex(file.name, doc.cuts.length)
        const targetIdx =
          matchedIdx !== null ? matchedIdx : Math.min(doc.cuts.length - 1, baseIdx + i)
        const targetCut = doc.cuts[targetIdx]
        if (!targetCut) continue
        try {
          const url = await fileToDataUrl(file)
          attachImage(targetCut.id, url)
          attachedCount += 1
        } catch (err) {
          showToast(err instanceof Error ? err.message : t('inspector.uploadError'), 'error')
        }
      }

      if (attachedCount > 0) {
        showToast(t('app.imagesAttached', { count: attachedCount }))
      }
    }

    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [attachImage, doc.cuts, replaceDocument, selectedCutId, showToast, t])

  return (
    <div className="studio-shell flex h-screen w-screen flex-col overflow-hidden bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <TopBar
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onOpenAnimatic={() => setAnimaticOpen(true)}
        onOpenExport={() => setExportOpen(true)}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <StoryRail
          onOpenProjects={() => setProjectsOpen(true)}
          onOpenScriptImport={() => setScriptImportOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onOpenAetherModal={() => setAetherModalOpen(true)}
        />

        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          <StoryArcBar />

          <main
            className={`min-h-0 flex-1 ${
              mode === 'canvas' ? 'overflow-hidden' : 'overflow-y-auto'
            }`}
          >
            {mode === 'canvas' && (
              <CanvasMode onOpenScriptImport={() => setScriptImportOpen(true)} />
            )}
            {mode === 'board' && (
              <BoardMode onOpenScriptImport={() => setScriptImportOpen(true)} />
            )}
            {mode === 'scroll' && (
              <ScrollMode onOpenScriptImport={() => setScriptImportOpen(true)} />
            )}
          </main>

          <FloatingToolbar />
        </div>

        <CutInspector />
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

      <CutStageModal />

      <CommandPaletteModal
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onOpenProjects={() => setProjectsOpen(true)}
        onOpenScriptImport={() => setScriptImportOpen(true)}
        onOpenAnimatic={() => setAnimaticOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <ProjectSwitcherModal open={projectsOpen} onClose={() => setProjectsOpen(false)} />
      <ScriptImportModal open={scriptImportOpen} onClose={() => setScriptImportOpen(false)} />
      <AnimaticModal open={animaticOpen} onClose={() => setAnimaticOpen(false)} />
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />

      {sharedDocPreview && (
        <div
          onClick={() => {
            setSharedDocPreview(null)
            window.history.replaceState(null, '', window.location.pathname + window.location.search)
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold">
                <Share2 className="h-4 w-4 text-indigo-500" />
                <span>{t('share.bannerTitle')}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSharedDocPreview(null)
                  window.history.replaceState(
                    null,
                    '',
                    window.location.pathname + window.location.search,
                  )
                }}
                aria-label={t('share.dismissBtn')}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              {t('share.bannerDesc', {
                title: sharedDocPreview.title,
                count: sharedDocPreview.cuts.length,
              })}
            </p>
            <div className="mb-4 max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
              {sharedDocPreview.cuts.slice(0, 5).map((cut, idx) => (
                <div
                  key={cut.id}
                  className="rounded-lg border border-zinc-200/80 bg-white px-2.5 py-1.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="font-semibold text-indigo-600 dark:text-indigo-400">
                    CUT #{idx + 1}{' '}
                    {cut.direction.shotSize ? `· ${cut.direction.shotSize}` : ''}
                  </div>
                  <div className="line-clamp-2 text-zinc-700 dark:text-zinc-300">
                    {cut.narrative.action || cut.narrative.dialogue || cut.narrative.narration || '—'}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSharedDocPreview(null)
                  window.history.replaceState(
                    null,
                    '',
                    window.location.pathname + window.location.search,
                  )
                }}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                {t('share.dismissBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  replaceDocument(sharedDocPreview)
                  trackEvent('share_link_imported', { cuts: sharedDocPreview.cuts.length })
                  showToast(t('share.importedToast', { title: sharedDocPreview.title }))
                  setSharedDocPreview(null)
                  window.history.replaceState(
                    null,
                    '',
                    window.location.pathname + window.location.search,
                  )
                }}
                className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <Download className="h-3.5 w-3.5" />
                {t('share.importBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {aetherModalOpen && (
        <div
          onClick={() => setAetherModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold">
                <Sparkles className="h-4 w-4 text-indigo-500" />
                <span>{t('app.aetherTitle')}</span>
              </div>
              <button
                type="button"
                onClick={() => setAetherModalOpen(false)}
                aria-label={t('inspector.closePanel')}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-4 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              {t('app.aetherDesc1')} {t('app.aetherDesc2')}{' '}
              <strong>{t('app.aetherDesktop')}</strong> {t('app.aetherDesc3')}{' '}
              <code className="mx-1 rounded bg-zinc-100 px-1 py-0.5 dark:bg-zinc-800">
                .auf.json
              </code>
              .
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAetherModalOpen(false)}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium dark:border-zinc-700"
              >
                {t('app.keepUsing')}
              </button>
              <a
                href="https://nickmoong.com"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                {t('app.learnAether')}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
