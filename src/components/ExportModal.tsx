import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Archive,
  BookOpen,
  Captions,
  CheckCircle2,
  ChevronDown,
  Clapperboard,
  Copy,
  Download,
  FileCode,
  FileSpreadsheet,
  FileText,
  Film,
  Image,
  KeyRound,
  Layers,
  Lock,
  Network,
  Printer,
  RefreshCw,
  Scissors,
  ScrollText,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
  Video,
  Workflow,
  X,
} from 'lucide-react'
import { trackEvent } from '@/adapters/analytics'
import {
  AUFZ_ENC_EXTENSION,
  createEncryptedAufzBundle,
  decryptEncryptedAufzBundle,
  E2EEShortLinkShareAdapter,
} from '@/adapters/e2eeShareAdapter'
import { zeroServerShareAdapter } from '@/adapters/zeroServerShare'
import { SITE_CONFIG } from '@/config/site'
import {
  conformFromOtioFile,
  exportAiVideoPackZip,
  exportAnimaticVideo,
  getPreferredAnimaticContainer,
  exportAufJson,
  exportAufzArchive,
  exportBatchPrompts,
  exportCapCutDraftZip,
  exportComfyWorkflowFile,
  exportCsvShotlist,
  exportCutsPngZip,
  exportDivinaArchive,
  exportFdxFile,
  exportFountainFile,
  exportJsonCanvasFile,
  exportLayeredPsd,
  exportMarkdownShotlist,
  exportOpenRasterOra,
  exportOtioFile,
  exportOtiozBundle,
  exportSnsPack,
  exportSrtSubtitles,
  exportStoryboarderFile,
  exportStoryboardSheetPng,
  exportWebtoonZip,
  triggerDownload,
} from '@/adapters/browserExport'
import type { AdapterLossReport } from '@/core/adapters/types'
import {
  FRAMEIEA_FORMATS,
  formatTimecode,
  generateSrtFromDoc,
  getFormatDisplay,
  getFormatMeta,
  getRecommendedExportIds,
  projectStoryForFormat,
  type FrameieaFormatId,
  type RecommendedExportId,
} from '@/core/formats'
import {
  compileUniversalAiVideoManifest,
  EXTERNAL_HANDOFF_TARGETS,
  formatAllCutsForExternalTool,
  getAiVideoEngineSpec,
  isAiVideoEngine,
  type ExternalHandoffTarget,
  type PromptOutputMode,
} from '@/core/handoff'
import type { MessageKey } from '@/i18n'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface ExportModalProps {
  open: boolean
  onClose: () => void
  onOpenCloudWorkspace?: () => void
}

const AI_TARGETS: ExternalHandoffTarget[] = EXTERNAL_HANDOFF_TARGETS

type ExportSectionTab = 'recommended' | 'visual' | 'ai' | 'pro'

export function ExportModal({ open, onClose, onOpenCloudWorkspace }: ExportModalProps) {
  const {
    doc,
    activeFormat,
    preferredAiTarget,
    setPreferredAiTarget,
    canvasPositions,
    cloudConfig,
    updateStyleBible,
    replaceDocument,
    importDocument,
    showToast,
  } = useFrameieaStore()
  const { t, lang } = useT()
  const [previewFormat, setPreviewFormat] = useState<FrameieaFormatId>(activeFormat)
  const [promptMode, setPromptMode] = useState<PromptOutputMode>('paste_ready')
  const [showPromptPreview, setShowPromptPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [videoPercent, setVideoPercent] = useState<number | null>(null)
  const videoContainer = useMemo(() => getPreferredAnimaticContainer(), [])
  const [sectionFilter, setSectionFilter] = useState<ExportSectionTab>('recommended')
  const [e2eeOpen, setE2eeOpen] = useState(false)
  const [justExported, setJustExported] = useState(false)
  const [adapterReport, setAdapterReport] = useState<AdapterLossReport | null>(null)
  const [e2eeShareUrl, setE2eeShareUrl] = useState<string | null>(null)
  const [e2eeBundleKey, setE2eeBundleKey] = useState<string | null>(null)
  const [decryptKeyInput, setDecryptKeyInput] = useState('')
  const otioConformInputRef = useRef<HTMLInputElement | null>(null)

  const aiTarget = preferredAiTarget
  const setAiTarget = setPreferredAiTarget

  useEffect(() => {
    if (open) {
      setPreviewFormat(activeFormat)
      setSectionFilter('recommended')
      setE2eeOpen(Boolean(cloudConfig.shareApiUrl))
      setJustExported(false)
      setAdapterReport(null)
      setE2eeShareUrl(null)
      setE2eeBundleKey(null)
    }
  }, [activeFormat, cloudConfig.shareApiUrl, open])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        e.stopImmediatePropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, open])

  const projection = useMemo(
    () => projectStoryForFormat(doc, previewFormat),
    [doc, previewFormat],
  )

  const engineSpec = getAiVideoEngineSpec(aiTarget)
  const aiManifest = useMemo(
    () =>
      isAiVideoEngine(aiTarget) && doc.cuts.length > 0
        ? compileUniversalAiVideoManifest(doc, aiTarget, { formatId: previewFormat })
        : null,
    [aiTarget, doc, previewFormat],
  )
  const compiledPromptPreview = useMemo(
    () =>
      showPromptPreview && doc.cuts.length > 0
        ? formatAllCutsForExternalTool(doc, aiTarget, {
            formatId: previewFormat,
            mode: isAiVideoEngine(aiTarget) ? promptMode : 'structured',
          })
        : '',
    [aiTarget, doc, previewFormat, promptMode, showPromptPreview],
  )

  if (!open) return null

  const hasCuts = doc.cuts.length > 0
  const formatMeta = getFormatMeta(previewFormat)
  const formatDisplay = getFormatDisplay(formatMeta, lang)
  const activeFormatShort = t(`format.${activeFormat}.short` as MessageKey)
  const previewFormatShort = t(`format.${previewFormat}.short` as MessageKey)

  const warnDiagnostics = projection.diagnostics.filter((d) => d.severity === 'warn')
  const seamWarningsCount = warnDiagnostics.filter((d) => d.code === 'webtoon_slice_seam').length
  const anchorCount = doc.characterAnchors?.length ?? 0
  const localMediaCount = doc.cuts.reduce(
    (sum, cut) =>
      sum +
      cut.visuals.candidates.filter(
        (c) => c.url.startsWith('data:') || c.url.startsWith('auf-asset://'),
      ).length,
    0,
  )

  const getAiTargetLabel = (target: ExternalHandoffTarget): string => {
    switch (target) {
      case 'veo_video':
        return t('export.veoLabel')
      case 'kling_video':
        return t('export.klingLabel')
      case 'seedance_video':
        return t('export.seedanceLabel')
      case 'hailuo_video':
        return t('export.hailuoLabel')
      case 'runway_video':
        return t('export.runwayLabel')
      case 'sora_video':
        return t('export.soraLabel')
      case 'midjourney':
        return t('export.mjLabel')
      case 'comfy_external':
        return t('export.comfyLabel')
      case 'generic':
      default:
        return t('export.genericLabel')
    }
  }

  const markExported = (exportType: string) => {
    setJustExported(true)
    trackEvent('export_done', { type: exportType, format: previewFormat })
  }

  const runZip = async (fn: () => Promise<void>, label: string, exportType: string) => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    setBusy(true)
    try {
      await fn()
      markExported(exportType)
      showToast(t('export.zipDone', { label }))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleExportSrt = () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    const srt = generateSrtFromDoc(doc, previewFormat)
    if (!srt.trim()) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    exportSrtSubtitles(doc, previewFormat)
    markExported('srt')
    showToast(t('export.srtSaved'))
  }

  const handleCopyAllPrompts = async () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    const effectiveMode = isAiVideoEngine(aiTarget) ? promptMode : 'structured'
    const text = formatAllCutsForExternalTool(doc, aiTarget, {
      formatId: previewFormat,
      mode: effectiveMode,
    })
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable')
      }
      await navigator.clipboard.writeText(text)
      markExported(`ai_copy_${aiTarget}`)
      showToast(
        t('export.promptsCopied', {
          count: doc.cuts.length,
          target: getAiTargetLabel(aiTarget),
        }),
      )
    } catch {
      showToast(t('clipboard.copyFailed'), 'error')
    }
  }

  const handleSavePrompts = () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    const effectiveMode = isAiVideoEngine(aiTarget) ? promptMode : 'structured'
    exportBatchPrompts(doc, aiTarget, previewFormat, effectiveMode)
    markExported(`ai_file_${aiTarget}`)
    showToast(t('export.promptsSaved', { target: getAiTargetLabel(aiTarget) }))
  }

  const handleExportAiVideoPack = async () => {
    if (!hasCuts || !isAiVideoEngine(aiTarget)) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    setBusy(true)
    try {
      await exportAiVideoPackZip(doc, aiTarget, previewFormat, lang)
      markExported(`ai_video_pack_${aiTarget}`)
      showToast(t('export.aiVideoPackSaved', { target: getAiTargetLabel(aiTarget) }))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleExportAufJson = async () => {
    setBusy(true)
    try {
      await exportAufJson(doc)
      markExported('auf_json')
      showToast(t('export.aufSaved'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleCopyShareLink = async () => {
    try {
      const result = await zeroServerShareAdapter.publish(doc)
      if (result.tooLarge) {
        showToast(t('share.tooLarge'), 'error')
        return
      }
      await navigator.clipboard.writeText(result.url)
      trackEvent('share_link_created', {
        cuts: doc.cuts.length,
        format: previewFormat,
        strippedImages: result.strippedAssetsCount,
      })
      if (result.strippedAssetsCount > 0) {
        showToast(t('share.copiedWithoutImages', { count: result.strippedAssetsCount }))
      } else {
        showToast(t('share.copied'))
      }
    } catch {
      showToast(t('clipboard.copyFailed'), 'error')
    }
  }

  const handleExportAufz = async () => {
    setBusy(true)
    try {
      await exportAufzArchive(doc)
      markExported('aufz_archive')
      showToast(t('export.aufzSaved'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleExportEncryptedAufz = async () => {
    setBusy(true)
    try {
      const bundle = await createEncryptedAufzBundle(doc)
      const safeTitle = (doc.title || 'frameiea-board')
        .trim()
        .replace(/[^\w가-힣-]+/g, '_')
      const copy = new Uint8Array(bundle.envelopeBytes.byteLength)
      copy.set(bundle.envelopeBytes)
      triggerDownload(
        new Blob([copy], { type: 'application/octet-stream' }),
        `${safeTitle || 'frameiea-board'}${AUFZ_ENC_EXTENSION}`,
      )
      setE2eeBundleKey(bundle.keyBase64Url)
      markExported('aufz_e2ee')
      showToast(t('e2ee.bundleSavedToast'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handlePublishE2eeShortLink = async () => {
    const endpoint = cloudConfig.shareApiUrl.trim()
    if (!endpoint) {
      showToast(t('e2ee.configureEndpointFirst'), 'error')
      onOpenCloudWorkspace?.()
      return
    }
    setBusy(true)
    try {
      const adapter = new E2EEShortLinkShareAdapter({
        endpointUrl: endpoint,
        authToken: cloudConfig.authToken,
      })
      const result = await adapter.publish(doc)
      if (result.tooLarge) {
        showToast(t('e2ee.tooLargeError'), 'error')
        return
      }
      setE2eeShareUrl(result.url)
      await navigator.clipboard.writeText(result.url).catch(() => {})
      markExported('e2ee_short_link')
      showToast(t('e2ee.shortLinkCopiedToast'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleDecryptEncryptedBundle = async (file?: File) => {
    if (!file) return
    const key = decryptKeyInput.trim()
    if (!key) {
      showToast(t('e2ee.enterKeyFirst'), 'error')
      return
    }
    setBusy(true)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const { doc: restored, restoredAssetsCount } = await decryptEncryptedAufzBundle(bytes, key)
      const outcome = await importDocument(restored)
      if (outcome.status === 'blocked') return
      showToast(
        outcome.status === 'copied'
          ? t('store.importedAsCopy', { title: outcome.title })
          : t('app.aufzLoaded', { title: restored.title, assets: restoredAssetsCount }),
      )
      onClose()
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('e2ee.decryptFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleExportOtio = () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    const report = exportOtioFile(doc, previewFormat)
    setAdapterReport(report)
    markExported('otio_json')
    showToast(t('export.otioSaved'))
  }

  const handleExportOtioz = async () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    setBusy(true)
    try {
      const report = await exportOtiozBundle(doc, previewFormat, lang)
      setAdapterReport(report)
      markExported('otioz_bundle')
      showToast(t('export.otiozSaved'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleConformOtio = async (file?: File) => {
    if (!file) return
    setBusy(true)
    try {
      const res = await conformFromOtioFile(doc, file)
      if (!res.ok) {
        showToast(res.reason, 'error')
        return
      }
      replaceDocument(res.doc)
      setAdapterReport(res.report)
      trackEvent('otio_conform_done', { matched: res.matchedCuts })
      showToast(t('export.otioConformDone', { count: res.matchedCuts }))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleExportPsd = async () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    setBusy(true)
    try {
      const report = await exportLayeredPsd(doc, previewFormat, lang)
      setAdapterReport(report)
      markExported('layered_psd')
      showToast(t('export.psdSaved'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleExportOra = async () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    setBusy(true)
    try {
      const report = await exportOpenRasterOra(doc, previewFormat, lang)
      setAdapterReport(report)
      markExported('openraster_ora')
      showToast(t('export.oraSaved'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleExportFountain = () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    const report = exportFountainFile(doc, previewFormat)
    setAdapterReport(report)
    markExported('fountain')
    showToast(t('export.fountainSaved'))
  }

  const handleExportFdx = () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    const report = exportFdxFile(doc)
    setAdapterReport(report)
    markExported('fdx')
    showToast(t('export.fdxSaved'))
  }

  const handleExportJsonCanvas = () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    const report = exportJsonCanvasFile(doc, previewFormat, canvasPositions)
    setAdapterReport(report)
    markExported('json_canvas')
    showToast(t('export.jsonCanvasSaved'))
  }

  const handleExportStoryboarder = () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    const report = exportStoryboarderFile(doc, previewFormat)
    setAdapterReport(report)
    markExported('storyboarder')
    showToast(t('export.storyboarderSaved'))
  }

  const handleExportCapCut = async () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    setBusy(true)
    try {
      const report = await exportCapCutDraftZip(doc, previewFormat, lang)
      setAdapterReport(report)
      markExported('capcut_draft_zip')
      showToast(t('export.capcutSaved'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleExportDivina = async () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    setBusy(true)
    try {
      const report = await exportDivinaArchive(doc, previewFormat, lang)
      setAdapterReport(report)
      markExported('divina_archive')
      showToast(t('export.divinaSaved'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleExportAnimaticVideo = async () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    setBusy(true)
    setVideoPercent(1)
    try {
      const res = await exportAnimaticVideo(doc, previewFormat, lang, (p) => setVideoPercent(p.percent))
      markExported(`animatic_${res.container}`)
      showToast(t('animatic.exportVideoDone', { ext: res.container }))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('animatic.exportUnsupported'), 'error')
    } finally {
      setBusy(false)
      setVideoPercent(null)
    }
  }

  const handleExportComfyWorkflow = () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    const report = exportComfyWorkflowFile(doc, previewFormat, 'flf2v_video')
    setAdapterReport(report)
    markExported('comfy_flf2v_workflow')
    showToast(t('export.comfyWorkflowSaved'))
  }

  const handleExportRemixSheet = async () => {
    if (!hasCuts) {
      showToast(t('export.noCutsError'), 'error')
      return
    }
    setBusy(true)
    try {
      await exportStoryboardSheetPng(doc, previewFormat, lang)
      markExported('remix_sheet_png')
      showToast(t('export.remixSheetDone'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('app.loadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const cardBtnCls =
    'flex items-start gap-2.5 rounded-xl border border-zinc-200 p-3 text-left transition hover:border-brand hover:bg-brand-subtle disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-zinc-200 disabled:hover:bg-transparent dark:border-zinc-800 dark:hover:border-brand dark:hover:bg-brand-subtle dark:disabled:hover:border-zinc-800'

  const renderDeliverableCard = (cardId: RecommendedExportId, highlight = false) => {
    const highlightCls = highlight
      ? 'border-brand/50 bg-brand-subtle/40 ring-1 ring-brand/15'
      : ''
    const badge = highlight ? (
      <span className="ml-1.5 inline-block rounded-full bg-brand px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white">
        {t('export.recommendedBadge')}
      </span>
    ) : null

    switch (cardId) {
      case 'remix_sheet':
        return (
          <button
            key={cardId}
            type="button"
            disabled={busy || !hasCuts}
            onClick={() => void handleExportRemixSheet()}
            className={`${cardBtnCls} ${
              highlight
                ? highlightCls
                : 'border-indigo-200 bg-indigo-50/40 dark:border-indigo-900/70 dark:bg-indigo-950/20'
            }`}
          >
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            <div className="min-w-0">
              <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                {t('export.remixSheet')} ({previewFormatShort})
                {badge}
              </div>
              <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                {t('export.remixSheetDesc')}
              </div>
            </div>
          </button>
        )
      case 'animatic_video':
        return (
          <button
            key={cardId}
            type="button"
            disabled={busy || !hasCuts}
            onClick={() => void handleExportAnimaticVideo()}
            className={`${cardBtnCls} ${
              highlight
                ? highlightCls
                : 'border-sky-200 bg-sky-50/40 dark:border-sky-900/70 dark:bg-sky-950/20'
            }`}
          >
            <Video className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
            <div className="min-w-0">
              <div className="font-semibold text-sky-700 dark:text-sky-300">
                {videoPercent !== null
                  ? t(videoContainer === 'mp4' ? 'animatic.renderingVideo' : 'animatic.exportingVideo', {
                      percent: videoPercent,
                    })
                  : `${t('export.animaticVideo', { ext: videoContainer ?? 'webm' })} (${previewFormatShort})`}
                {badge}
              </div>
              <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                {t('export.animaticVideoDesc')}
              </div>
            </div>
          </button>
        )
      case 'cuts_png':
        return (
          <button
            key={cardId}
            type="button"
            disabled={busy || !hasCuts}
            onClick={() =>
              void runZip(
                () => exportCutsPngZip(doc, 1280, previewFormat, lang),
                `${t('export.cutsPng')} (${previewFormatShort})`,
                'cuts_png_zip',
              )
            }
            className={`${cardBtnCls} ${highlightCls}`}
          >
            <Image className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            <div className="min-w-0">
              <div className="font-semibold">
                {t('export.cutsPng')} ({previewFormatShort})
                {badge}
              </div>
              <div className="text-[11px] text-zinc-500">{t('export.cutsPngDesc')}</div>
            </div>
          </button>
        )
      case 'webtoon_800':
        return (
          <button
            key={cardId}
            type="button"
            disabled={busy || !hasCuts}
            onClick={() =>
              void runZip(
                () => exportWebtoonZip(doc, 800, lang),
                t('export.webtoon800'),
                'webtoon_800_zip',
              )
            }
            className={`${cardBtnCls} ${highlightCls}`}
          >
            <Image className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            <div className="min-w-0">
              <div className="font-semibold">
                {t('export.webtoon800')}
                {badge}
              </div>
              <div className="text-[11px] text-zinc-500">{t('export.webtoon800Desc')}</div>
            </div>
          </button>
        )
      case 'webtoon_1600':
        return (
          <button
            key={cardId}
            type="button"
            disabled={busy || !hasCuts}
            onClick={() =>
              void runZip(
                () => exportWebtoonZip(doc, 1600, lang),
                t('export.webtoon1600'),
                'webtoon_1600_zip',
              )
            }
            className={`${cardBtnCls} ${highlightCls}`}
          >
            <Image className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            <div className="min-w-0">
              <div className="font-semibold">
                {t('export.webtoon1600')}
                {badge}
              </div>
              <div className="text-[11px] text-zinc-500">{t('export.webtoon1600Desc')}</div>
            </div>
          </button>
        )
      case 'pdf':
        return (
          <button
            key={cardId}
            type="button"
            disabled={!hasCuts}
            onClick={() => {
              markExported('pdf_print')
              onClose()
              window.print()
            }}
            className={`${cardBtnCls} ${highlightCls}`}
          >
            <Printer className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            <div className="min-w-0">
              <div className="font-semibold">
                {t('export.pdf')}
                {badge}
              </div>
              <div className="text-[11px] text-zinc-500">{t('export.pdfDesc')}</div>
            </div>
          </button>
        )
      case 'srt':
        return (
          <button
            key={cardId}
            type="button"
            disabled={!hasCuts}
            onClick={handleExportSrt}
            className={`${cardBtnCls} ${highlightCls}`}
          >
            <Captions className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
            <div className="min-w-0">
              <div className="font-semibold">
                {t('export.srt')}
                {badge}
              </div>
              <div className="text-[11px] text-zinc-500">{t('export.srtDesc')}</div>
            </div>
          </button>
        )
      case 'sns_pack':
        return (
          <button
            key={cardId}
            type="button"
            disabled={!hasCuts}
            onClick={() => {
              exportSnsPack(doc, lang)
              markExported('sns_pack')
              showToast(t('export.snsPackSaved'))
            }}
            className={`${cardBtnCls} ${highlightCls}`}
          >
            <Share2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
            <div className="min-w-0">
              <div className="font-semibold">
                {t('export.snsPack')}
                {badge}
              </div>
              <div className="text-[11px] text-zinc-500">{t('export.snsPackDesc')}</div>
            </div>
          </button>
        )
      case 'otio':
        return (
          <button
            key={cardId}
            type="button"
            disabled={busy || !hasCuts}
            onClick={handleExportOtio}
            className={`${cardBtnCls} ${highlightCls}`}
          >
            <Film className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
            <div className="min-w-0">
              <div className="font-semibold">
                {t('export.otio')}
                {badge}
              </div>
              <div className="text-[11px] text-zinc-500">{t('export.otioDesc')}</div>
            </div>
          </button>
        )
      case 'capcut':
        return (
          <button
            key={cardId}
            type="button"
            disabled={busy || !hasCuts}
            onClick={() => void handleExportCapCut()}
            className={`${cardBtnCls} ${highlightCls}`}
          >
            <Scissors className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
            <div className="min-w-0">
              <div className="font-semibold">
                {t('export.capcut')}
                {badge}
              </div>
              <div className="text-[11px] text-zinc-500">{t('export.capcutDesc')}</div>
            </div>
          </button>
        )
      case 'ai_tab_shortcut':
        return (
          <button
            key={cardId}
            type="button"
            onClick={() => setSectionFilter('ai')}
            className={`${cardBtnCls} border-indigo-200 bg-indigo-50/40 dark:border-indigo-900/70 dark:bg-indigo-950/20`}
          >
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            <div className="min-w-0">
              <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                {t('export.openAiTabBtn')}
              </div>
              <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                {t('export.sectionAi')}
              </div>
            </div>
          </button>
        )
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
      >
        {/* Header */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 font-semibold">
            <Download className="h-4 w-4 shrink-0 text-brand" />
            <span className="truncate">{t('export.title', { count: doc.cuts.length })}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('animatic.close')}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Format Projection Summary & Preview Switcher */}
        <div className="mb-5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950/60">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {t('format.projectionLabel')}
              </span>
              <span className="rounded-full bg-brand-subtle px-2 py-0.5 text-[10px] font-semibold text-brand">
                {activeFormatShort}
              </span>
            </div>
            <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              {t('rail.cutsSummary', {
                count: doc.cuts.length,
                sec: (projection.totalDurationMs / 1000).toFixed(1),
              })}{' '}
              · {formatTimecode(projection.totalDurationMs)} · {formatMeta.targetAspectRatio}
            </span>
          </div>

          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {FRAMEIEA_FORMATS.map((fmt) => {
              const selected = previewFormat === fmt.id
              const shortLabel = t(`format.${fmt.id}.short` as MessageKey)
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setPreviewFormat(fmt.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    selected
                      ? 'border-brand bg-brand text-white'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-brand dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
                  }`}
                >
                  {shortLabel}
                </button>
              )
            })}
          </div>

          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            <strong className="text-zinc-700 dark:text-zinc-200">{formatDisplay.label}</strong> —{' '}
            {formatDisplay.description}
          </p>

          {/* Format Diagnostics Summary */}
          {hasCuts && (
            <div className="mt-2 border-t border-zinc-200/80 pt-2 dark:border-zinc-800">
              {warnDiagnostics.length === 0 ? (
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{t('diag.healthy')}</span>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {previewFormat === 'webtoon' && seamWarningsCount > 0
                        ? t('export.seamWarningSummary', { count: seamWarningsCount })
                        : t('diag.warningsCount', { count: warnDiagnostics.length })}
                    </span>
                  </div>
                  <ul className="space-y-0.5 pl-5 text-[11px] text-zinc-600 dark:text-zinc-300">
                    {warnDiagnostics.slice(0, 3).map((d, idx) => (
                      <li key={`${d.code}-${d.cutId ?? idx}`} className="list-disc">
                        {typeof d.cutIndex === 'number' && (
                          <span className="mr-1 font-mono font-semibold text-amber-600 dark:text-amber-400">
                            [{t('diag.cutRef', { num: d.cutIndex + 1 })}]
                          </span>
                        )}
                        {t(`diag.${d.code}` as MessageKey, { detail: d.detail ?? '' })}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Empty-Doc Guard */}
        {!hasCuts && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
            <span>{t('export.emptyDisabled')}</span>
          </div>
        )}

        {/* Quick Category Filter Pills */}
        <div className="mb-4 flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              { id: 'recommended', key: 'export.filterRecommended' },
              { id: 'visual', key: 'export.filterVisual' },
              { id: 'ai', key: 'export.filterAi' },
              { id: 'pro', key: 'export.filterPro' },
            ] as const
          ).map((tab) => {
            const active = sectionFilter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`export-tab-${tab.id}`}
                onClick={() => setSectionFilter(tab.id)}
                className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                    : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                }`}
              >
                {t(tab.key)}
              </button>
            )
          })}
        </div>

        <div className="space-y-5 text-xs">
          {/* Zero-Server Share & Collapsible E2EE Drawer */}
          {(sectionFilter === 'recommended' || sectionFilter === 'visual' || sectionFilter === 'pro') &&
            hasCuts && (
            <section className="rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-semibold text-zinc-800 dark:text-zinc-100">
                    <Share2 className="h-3.5 w-3.5 text-indigo-500" />
                    <span>{t('share.exportPanelTitle')}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-zinc-600 dark:text-zinc-400">
                    {localMediaCount > 0
                      ? t('share.exportPanelLocalMediaHint', { count: localMediaCount })
                      : t('share.exportPanelReadyHint')}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink()}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                  >
                    <Share2 className="h-3 w-3 text-indigo-500" />
                    <span>{t('topbar.shareLink')}</span>
                  </button>
                  {localMediaCount > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleExportAufz()}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
                    >
                      <Archive className="h-3 w-3" />
                      <span>{t('share.downloadAufzWithMedia')}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2.5 border-t border-zinc-200/80 pt-2 dark:border-zinc-800">
                <button
                  type="button"
                  data-testid="export-e2ee-toggle"
                  aria-expanded={e2eeOpen}
                  onClick={() => setE2eeOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-0.5 text-[11px] font-medium text-zinc-500 transition hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                >
                  <span className="flex items-center gap-1.5">
                    <Lock className="h-3 w-3 text-emerald-600" />
                    <span>{t('export.e2eeToggle')}</span>
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${e2eeOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {/* Phase 4: Zero-Knowledge E2EE Share & Encrypted Bundles */}
                {e2eeOpen && (
                  <div
                    data-testid="e2ee-share-panel"
                    className="mt-2 space-y-2 pt-1"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                          <span>{t('e2ee.panelTitle')}</span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                          {t('e2ee.panelDesc')}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          data-testid="export-e2ee-bundle-btn"
                          disabled={busy}
                          onClick={() => void handleExportEncryptedAufz()}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-800 dark:bg-zinc-900 dark:text-emerald-300"
                        >
                          <Lock className="h-3 w-3" />
                          <span>{t('e2ee.exportBundleBtn')}</span>
                        </button>
                        <button
                          type="button"
                          data-testid="export-e2ee-shortlink-btn"
                          disabled={busy}
                          onClick={() => void handlePublishE2eeShortLink()}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          <KeyRound className="h-3 w-3" />
                          <span>{t('e2ee.shortLinkBtn')}</span>
                        </button>
                      </div>
                    </div>

                    {e2eeBundleKey && (
                      <div
                        data-testid="e2ee-generated-key"
                        className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-[10px] dark:border-emerald-900/60 dark:bg-emerald-950/30"
                      >
                        <span className="shrink-0 font-semibold text-emerald-800 dark:text-emerald-200">
                          {t('e2ee.keyLabel')}:
                        </span>
                        <code className="min-w-0 flex-1 truncate font-mono text-emerald-900 dark:text-emerald-100">
                          {e2eeBundleKey}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            void navigator.clipboard
                              .writeText(e2eeBundleKey)
                              .then(() => showToast(t('e2ee.keyCopiedToast')))
                              .catch(() => {})
                          }
                          className="rounded border border-emerald-300 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-white dark:border-emerald-800 dark:text-emerald-300"
                        >
                          {t('inspector.copy')}
                        </button>
                      </div>
                    )}

                    {e2eeShareUrl && (
                      <div
                        data-testid="e2ee-generated-url"
                        className="flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-[10px] dark:border-indigo-900/60 dark:bg-indigo-950/30"
                      >
                        <code className="min-w-0 flex-1 truncate font-mono text-indigo-900 dark:text-indigo-200">
                          {e2eeShareUrl}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            void navigator.clipboard
                              .writeText(e2eeShareUrl)
                              .then(() => showToast(t('e2ee.shortLinkCopiedToast')))
                              .catch(() => {})
                          }
                          className="rounded border border-indigo-300 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-white dark:border-indigo-800 dark:text-indigo-300"
                        >
                          {t('inspector.copy')}
                        </button>
                      </div>
                    )}

                    {/* Decrypt Offline .aufz.enc */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <input
                        data-testid="decrypt-e2ee-key-input"
                        value={decryptKeyInput}
                        onChange={(e) => setDecryptKeyInput(e.target.value)}
                        placeholder={t('e2ee.decryptKeyPlaceholder')}
                        className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 font-mono text-[10px] focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
                      />
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[10px] font-medium text-zinc-700 hover:border-emerald-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                        <Upload className="h-3 w-3 text-emerald-600" />
                        <span>{t('e2ee.decryptFileBtn')}</span>
                        <input
                          type="file"
                          accept=".enc,.aufz.enc,application/octet-stream"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            e.target.value = ''
                            void handleDecryptEncryptedBundle(f)
                          }}
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Recommended Format-Aware Deliverables */}
          {sectionFilter === 'recommended' && (
            <>
              <section data-testid="export-recommended-section">
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  {t('export.recommendedTitle', { format: previewFormatShort })}
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {getRecommendedExportIds(previewFormat).map((cardId, idx) =>
                    renderDeliverableCard(cardId, idx === 0),
                  )}
                </div>
              </section>

              <section>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  {t('export.quickBackupTitle')}
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleExportAufJson()}
                    className={cardBtnCls}
                  >
                    <FileCode className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <div className="min-w-0">
                      <div className="font-semibold">.auf.json</div>
                      <div className="text-[11px] text-zinc-500">{t('export.aufDesc')}</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleExportAufz()}
                    className={cardBtnCls}
                  >
                    <Archive className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <div className="min-w-0">
                      <div className="font-semibold">{t('export.aufz')}</div>
                      <div className="text-[11px] text-zinc-500">{t('export.aufzDesc')}</div>
                    </div>
                  </button>
                </div>
              </section>

              <div
                data-testid="export-more-formats-bar"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 px-3 py-2 text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-400"
              >
                <span className="min-w-0 flex-1">{t('export.browseMoreHint')}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSectionFilter('ai')}
                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-brand hover:text-brand dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    {t('export.filterAi')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSectionFilter('pro')}
                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-brand hover:text-brand dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    {t('export.filterPro')}
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Visual & Video Deliverables */}
          {sectionFilter === 'visual' && (
          <section>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {t('export.sectionVisual')}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {renderDeliverableCard('remix_sheet')}
              {renderDeliverableCard('animatic_video')}
              {renderDeliverableCard('cuts_png')}
              {renderDeliverableCard('webtoon_800')}
              {renderDeliverableCard('webtoon_1600')}
              {renderDeliverableCard('pdf')}

              <button
                type="button"
                disabled={busy || !hasCuts}
                onClick={() => void handleExportPsd()}
                className={cardBtnCls}
              >
                <Layers className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.psd')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.psdDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy || !hasCuts}
                onClick={() => void handleExportOra()}
                className={cardBtnCls}
              >
                <Layers className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.ora')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.oraDesc')}</div>
                </div>
              </button>
            </div>
          </section>
          )}

          {/* Subtitles & SNS Pack */}
          {sectionFilter === 'visual' && (
          <section>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {t('export.sectionCaptions')}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {renderDeliverableCard('srt')}
              {renderDeliverableCard('sns_pack')}
            </div>
          </section>
          )}

          {/* Production Docs & Project Backup */}
          {sectionFilter === 'pro' && (
          <section>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {t('export.sectionDocs')}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={!hasCuts}
                onClick={() => {
                  exportMarkdownShotlist(doc, previewFormat)
                  markExported('markdown')
                  showToast(t('export.mdSaved'))
                }}
                className={cardBtnCls}
              >
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <div className="min-w-0">
                  <div className="font-semibold">Markdown (.md)</div>
                  <div className="text-[11px] text-zinc-500">{t('export.mdDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={!hasCuts}
                onClick={() => {
                  exportCsvShotlist(doc, previewFormat)
                  markExported('csv')
                  showToast(t('export.csvSaved'))
                }}
                className={cardBtnCls}
              >
                <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <div className="min-w-0">
                  <div className="font-semibold">CSV (Excel)</div>
                  <div className="text-[11px] text-zinc-500">{t('export.csvDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleExportAufJson()}
                className={cardBtnCls}
              >
                <FileCode className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <div className="min-w-0">
                  <div className="font-semibold">.auf.json</div>
                  <div className="text-[11px] text-zinc-500">{t('export.aufDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleExportAufz()}
                className={cardBtnCls}
              >
                <Archive className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.aufz')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.aufzDesc')}</div>
                </div>
              </button>
            </div>
          </section>
          )}

          {/* Editorial & Middleware Interchange (OpenTimelineIO) */}
          {sectionFilter === 'pro' && (
          <section>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {t('export.sectionEditorial')}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {renderDeliverableCard('otio')}

              <button
                type="button"
                disabled={busy || !hasCuts}
                onClick={() => void handleExportOtioz()}
                className={cardBtnCls}
              >
                <Clapperboard className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.otioz')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.otiozDesc')}</div>
                </div>
              </button>

              <input
                ref={otioConformInputRef}
                type="file"
                accept=".otio,.otioz,application/json,application/zip"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  void handleConformOtio(file)
                }}
              />
              <button
                type="button"
                disabled={busy || !hasCuts}
                onClick={() => otioConformInputRef.current?.click()}
                className={`${cardBtnCls} sm:col-span-2`}
              >
                <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.otioConform')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.otioConformDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy || !hasCuts}
                onClick={handleExportFountain}
                className={cardBtnCls}
              >
                <ScrollText className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.fountain')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.fountainDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy || !hasCuts}
                onClick={handleExportFdx}
                className={cardBtnCls}
              >
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.fdx')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.fdxDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy || !hasCuts}
                onClick={handleExportJsonCanvas}
                className={cardBtnCls}
              >
                <Network className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.jsonCanvas')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.jsonCanvasDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy || !hasCuts}
                onClick={handleExportStoryboarder}
                className={cardBtnCls}
              >
                <Clapperboard className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.storyboarder')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.storyboarderDesc')}</div>
                </div>
              </button>

              {renderDeliverableCard('capcut')}

              <button
                type="button"
                disabled={busy || !hasCuts}
                onClick={() => void handleExportDivina()}
                className={cardBtnCls}
              >
                <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
                <div className="min-w-0">
                  <div className="font-semibold">{t('export.divina')}</div>
                  <div className="text-[11px] text-zinc-500">{t('export.divinaDesc')}</div>
                </div>
              </button>
            </div>
          </section>
          )}

          {/* AI Production Pipeline */}
          {sectionFilter === 'ai' && (
          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <Film className="h-3.5 w-3.5 text-brand" />
                <span>{t('export.sectionAi')}</span>
              </h3>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {t('export.styleBibleApplied', { count: anchorCount })}
              </span>
            </div>

            <div className="space-y-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
              <div className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
                {t('inspector.styleBibleTitle')}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.visualStyle')}
                  </label>
                  <input
                    value={doc.styleBible?.visualStyle ?? ''}
                    onChange={(e) => updateStyleBible({ visualStyle: e.target.value })}
                    placeholder={t('inspector.visualStylePlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.genre')}
                  </label>
                  <input
                    value={doc.styleBible?.genre ?? ''}
                    onChange={(e) => updateStyleBible({ genre: e.target.value })}
                    placeholder={t('inspector.genrePlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.negativePrompt')}
                  </label>
                  <input
                    value={doc.styleBible?.negativePrompt ?? ''}
                    onChange={(e) => updateStyleBible({ negativePrompt: e.target.value })}
                    placeholder={t('inspector.negativePromptPlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">
                    {t('inspector.continuityNotes')}
                  </label>
                  <input
                    value={doc.styleBible?.continuityNotes ?? ''}
                    onChange={(e) => updateStyleBible({ continuityNotes: e.target.value })}
                    placeholder={t('inspector.continuityPlaceholder')}
                    className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
                  />
                </div>
              </div>

              <div className="space-y-2.5 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={aiTarget}
                    onChange={(e) => setAiTarget(e.target.value as ExternalHandoffTarget)}
                    aria-label={t('export.sectionAi')}
                    className="min-w-[180px] flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-zinc-700 dark:bg-zinc-900"
                  >
                    {AI_TARGETS.map((target) => (
                      <option key={target} value={target}>
                        {getAiTargetLabel(target)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!hasCuts}
                    onClick={() => void handleCopyAllPrompts()}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 font-medium hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {t('export.copyAll')}
                  </button>
                  <button
                    type="button"
                    disabled={!hasCuts}
                    onClick={handleSavePrompts}
                    className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-zinc-100 dark:text-zinc-900"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t('export.saveFile')}
                  </button>
                  {isAiVideoEngine(aiTarget) && (
                    <button
                      type="button"
                      disabled={busy || !hasCuts}
                      onClick={() => void handleExportAiVideoPack()}
                      className="inline-flex items-center gap-1 rounded-lg border border-brand/40 bg-brand-subtle px-3 py-1.5 font-semibold text-brand transition hover:bg-brand hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      {t('export.aiVideoPackBtn')}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!hasCuts}
                    onClick={handleExportComfyWorkflow}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <Workflow className="h-3.5 w-3.5 text-brand" />
                    {t('export.comfyWorkflowBtn')}
                  </button>
                </div>

                {/* Universal 6-Engine Compatibility Bar & Output Mode Switcher */}
                {engineSpec && (
                  <div className="space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-950/60">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-zinc-800 dark:text-zinc-100">
                          {engineSpec.name}
                        </span>
                        <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                          {engineSpec.durationBucketsSec.map((s) => `${s}s`).join(' / ')}
                        </span>
                        <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                          {engineSpec.supportedRatios.join(' · ')}
                        </span>
                        {engineSpec.nativeAudio && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                            {t('export.badgeNativeAudio')}
                          </span>
                        )}
                        {engineSpec.multiShot && (
                          <span className="rounded bg-brand-subtle px-1.5 py-0.5 text-[10px] font-medium text-brand">
                            {t('export.badgeMultiShot', {
                              cuts: engineSpec.maxMultiShotCuts,
                              sec: engineSpec.maxMultiShotSec,
                            })}
                          </span>
                        )}
                        {!engineSpec.supportsNegativePrompt && (
                          <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                            {t('export.badgePositiveOnly')}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={!hasCuts}
                        onClick={() => setShowPromptPreview((v) => !v)}
                        className="text-[11px] font-medium text-brand hover:underline disabled:opacity-45"
                      >
                        {showPromptPreview ? t('export.hidePreview') : t('export.showPreview')}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                        {(
                          [
                            { id: 'paste_ready' as const, label: t('export.modePasteReady') },
                            {
                              id: 'multishot' as const,
                              label: engineSpec.multiShot
                                ? t('export.modeMultiShotCount', {
                                    passes: aiManifest?.multiShotPasses.length ?? 0,
                                  })
                                : t('export.modeFlfChain'),
                            },
                            { id: 'structured' as const, label: t('export.modeStructured') },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPromptMode(opt.id)}
                            className={`rounded-md px-2 py-1 text-[10px] font-semibold transition ${
                              promptMode === opt.id
                                ? 'bg-brand text-white'
                                : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                        {engineSpec.syntaxHighlight}
                      </span>
                    </div>

                    {aiManifest && aiManifest.compatibility.warnings.length > 0 && (
                      <ul className="space-y-0.5 border-t border-zinc-200/70 pt-1.5 text-[10px] text-amber-700 dark:border-zinc-800 dark:text-amber-300">
                        {aiManifest.compatibility.warnings.map((w, i) => (
                          <li key={i}>• {w}</li>
                        ))}
                      </ul>
                    )}

                    {showPromptPreview && compiledPromptPreview && (
                      <pre className="max-h-44 overflow-auto whitespace-pre-wrap rounded-lg border border-zinc-200 bg-white p-2.5 font-mono text-[10px] leading-relaxed text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                        {compiledPromptPreview}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
          )}

          {adapterReport && (
            <div
              data-testid="adapter-loss-report"
              className="rounded-xl border border-violet-200/80 bg-violet-50/40 p-2.5 text-[11px] dark:border-violet-900/60 dark:bg-violet-950/20"
            >
              <div className="mb-1.5 font-semibold text-violet-700 dark:text-violet-300">
                {t('export.adapterReportTitle', { target: adapterReport.targetLabel })}
              </div>
              <div className="space-y-1 text-zinc-600 dark:text-zinc-300">
                {adapterReport.losslessFields.length > 0 && (
                  <div>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {t('export.adapterLossless')}:
                    </span>{' '}
                    {adapterReport.losslessFields.join(' · ')}
                  </div>
                )}
                {adapterReport.approximatedFields.length > 0 && (
                  <div>
                    <span className="font-semibold text-amber-600 dark:text-amber-400">
                      {t('export.adapterApprox')}:
                    </span>{' '}
                    {adapterReport.approximatedFields.join(' · ')}
                  </div>
                )}
                {adapterReport.droppedFields.length > 0 && (
                  <div>
                    <span className="font-semibold text-zinc-500">
                      {t('export.adapterDropped')}:
                    </span>{' '}
                    {adapterReport.droppedFields.join(' · ')}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Subtle Open-Source Star Footer */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-[11px] transition ${
              justExported
                ? 'border-amber-300/80 bg-amber-50/70 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200'
                : 'border-zinc-200/80 bg-zinc-50/60 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-400'
            }`}
          >
            <span className="min-w-0 flex-1">
              {justExported ? t('export.starPromptDone') : t('export.starPrompt')}
            </span>
            <a
              href={SITE_CONFIG.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent('github_star_click', { placement: 'export_modal' })}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-400/70 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-900 shadow-sm transition hover:bg-amber-50 dark:border-amber-500/50 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-amber-950/50"
            >
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
              {t('export.starButton')}
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
