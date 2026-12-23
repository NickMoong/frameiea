import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Cloud,
  Download,
  FileText,
  FolderSync,
  History,
  ImageDown,
  LayoutGrid,
  Moon,
  MoreHorizontal,
  Network,
  PackagePlus,
  PanelLeft,
  PanelRight,
  Play,
  Ratio,
  Redo2,
  ScrollText,
  Search,
  Share2,
  Sparkles,
  Star,
  Sun,
  Undo2,
  Unlink,
} from 'lucide-react'
import { trackEvent } from '@/adapters/analytics'
import { isFileSystemAccessSupported } from '@/adapters/fileSystemWorkspace'
import { zeroServerShareAdapter } from '@/adapters/zeroServerShare'
import { resolvePublicUrl } from '@/config/publicUrl'
import { SITE_CONFIG } from '@/config/site'
import { FRAMEIEA_FORMATS, getFormatDisplay, getFormatMeta } from '@/core/formats'
import { moveFocusWithArrows } from '@/core/keyboard'
import { getReviewComments } from '@/core/review'
import { SUPPORTED_LANGS, type MessageKey } from '@/i18n'
import { useT } from '@/i18n/useT'
import { useFrameieaStore, type FrameieaMode } from '@/store/useFrameieaStore'
import type { FrameieaFormatId } from '@/types/storyboard'

const MODES: { id: FrameieaMode; key: MessageKey; icon: typeof Network }[] = [
  { id: 'canvas', key: 'mode.canvas', icon: Network },
  { id: 'board', key: 'mode.board', icon: LayoutGrid },
  { id: 'scroll', key: 'mode.scroll', icon: ScrollText },
]

const FORMAT_SHORT_KEYS: Record<FrameieaFormatId, MessageKey> = {
  webtoon: 'format.webtoon.short',
  film: 'format.film.short',
  shorts: 'format.shorts.short',
  sns: 'format.sns.short',
  animation: 'format.animation.short',
}

interface TopBarProps {
  onGoHome?: () => void
  onOpenCommandPalette: () => void
  onOpenScriptImport?: () => void
  onOpenAnimatic: () => void
  onOpenExport: () => void
  onOpenAiSettings?: () => void
  onOpenCommunityHub?: (tab?: 'stamps' | 'templates' | 'import') => void
  onOpenReviewHistory?: (tab?: 'review' | 'snapshots') => void
  onOpenCloudWorkspace?: () => void
}

export function TopBar({
  onGoHome,
  onOpenCommandPalette,
  onOpenScriptImport,
  onOpenAnimatic,
  onOpenExport,
  onOpenAiSettings,
  onOpenCommunityHub,
  onOpenReviewHistory,
  onOpenCloudWorkspace,
}: TopBarProps) {
  const {
    doc,
    mode,
    activeFormat,
    past,
    future,
    saveStatus,
    retrySave,
    boundFolderName,
    optimizeRasterAssets,
    leftRailOpen,
    inspectorOpen,
    reviewPinMode,
    cloudConfig,
    lang,
    setLang,
    setMode,
    setTitle,
    setActiveFormat,
    applyFormatToAllCuts,
    setLeftRailOpen,
    setInspectorOpen,
    setReviewPinMode,
    setOptimizeRasterAssets,
    bindLocalFolder,
    disconnectLocalFolder,
    undo,
    redo,
    showToast,
    showUndoToast,
  } = useFrameieaStore()
  const { t } = useT()
  const fsSupported = isFileSystemAccessSupported()
  const openReviewCount = getReviewComments(doc).filter((c) => !c.resolved).length

  const [formatMenuOpen, setFormatMenuOpen] = useState(false)
  const formatMenuRef = useRef<HTMLDivElement | null>(null)
  const [langMenuOpen, setLangMenuOpen] = useState(false)
  const langMenuRef = useRef<HTMLDivElement | null>(null)
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const [advancedMenuOpen, setAdvancedMenuOpen] = useState(false)
  const moreMenuRef = useRef<HTMLDivElement | null>(null)
  const activeLangMeta =
    SUPPORTED_LANGS.find((item) => item.code === lang) ?? SUPPORTED_LANGS[0]

  const [darkMode, setDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem('frameiea_theme')
      if (saved === 'dark') return true
      if (saved === 'light') return false
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
    } catch {
      return false
    }
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode)
    try {
      localStorage.setItem('frameiea_theme', darkMode ? 'dark' : 'light')
    } catch {
      // ignore
    }
  }, [darkMode])

  /** Closes the open menu and puts focus back on its button, where the next window returns it. */
  const closeMenus = () => {
    const openMenu = formatMenuOpen ? formatMenuRef : langMenuOpen ? langMenuRef : moreMenuRef
    openMenu.current?.querySelector('button')?.focus()
    setFormatMenuOpen(false)
    setLangMenuOpen(false)
    setMoreMenuOpen(false)
    setAdvancedMenuOpen(false)
  }

  useEffect(() => {
    if (!formatMenuOpen && !langMenuOpen && !moreMenuOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (formatMenuRef.current && !formatMenuRef.current.contains(e.target as Node)) {
        setFormatMenuOpen(false)
      }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false)
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false)
        setAdvancedMenuOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        e.stopImmediatePropagation()
        closeMenus()
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [formatMenuOpen, langMenuOpen, moreMenuOpen])

  const activeMeta = getFormatMeta(activeFormat)
  const activeDisplay = getFormatDisplay(activeMeta, lang)

  const handleSelectFormat = (formatId: FrameieaFormatId) => {
    const meta = getFormatMeta(formatId)
    const display = getFormatDisplay(meta, lang)
    setActiveFormat(formatId)
    closeMenus()
    trackEvent('format_switch', { format: formatId })
    showToast(t('format.switchToast', { label: display.label }))
  }

  const handleApplyAll = () => {
    applyFormatToAllCuts(activeFormat)
    closeMenus()
    showUndoToast(t('format.applyAllDone', { label: activeDisplay.label }))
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
        format: activeFormat,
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

  return (
    <header className="no-print relative z-30 flex h-12 w-full shrink-0 items-center justify-between gap-1 border-b border-zinc-200/90 bg-white/95 px-2 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95 sm:gap-2 sm:px-3">
      {/* Left: Rail toggle, brand, title, save dot, undo/redo */}
      <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={() => setLeftRailOpen(!leftRailOpen)}
          title={`${t('rail.outline')} ([)`}
          aria-label={t('rail.outline')}
          className={`tap shrink-0 rounded-lg p-1.5 transition ${
            leftRailOpen
              ? 'bg-brand-subtle text-brand'
              : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-white'
          }`}
        >
          <PanelLeft className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onGoHome}
          title={t('topbar.home')}
          aria-label={t('topbar.home')}
          className="hidden items-center gap-2 rounded-lg px-1 py-0.5 font-semibold tracking-tight transition hover:bg-zinc-100 dark:hover:bg-zinc-800/80 sm:flex"
        >
          <img
            src={resolvePublicUrl('./favicon.svg?v=2')}
            alt="Frameiea"
            className="h-6 w-6 shrink-0"
          />
          <span className="hidden text-sm xl:inline">Frameiea</span>
        </button>

        <input
          value={doc.title}
          onChange={(e) => setTitle(e.target.value)}
          className="hidden min-w-0 max-w-[9rem] flex-1 rounded-md border border-transparent bg-transparent px-1 py-1 text-xs font-medium hover:border-zinc-200 focus:border-zinc-400 focus:outline-none dark:hover:border-zinc-700 sm:block sm:px-1.5"
          aria-label={t('topbar.boardTitleAria')}
        />

        {saveStatus === 'error' ? (
          <button
            type="button"
            data-save-status="error"
            onClick={retrySave}
            title={t('topbar.retrySaveTitle')}
            aria-label={`${t('topbar.saveFailed')}. ${t('topbar.retrySaveTitle')}`}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white shadow hover:bg-red-500"
          >
            <span aria-hidden="true">!</span>
            <span className="hidden sm:inline">{t('topbar.saveFailed')}</span>
          </button>
        ) : (
          <span
            role="img"
            data-save-status={saveStatus}
            title={
              boundFolderName
                ? `${saveStatus === 'saving' ? t('topbar.saving') : t('topbar.saved')} · ${boundFolderName}`
                : saveStatus === 'saving'
                  ? t('topbar.saving')
                  : t('topbar.saved')
            }
            aria-label={saveStatus === 'saving' ? t('topbar.saving') : t('topbar.saved')}
            className={`inline-block h-2 w-2 shrink-0 rounded-full ${
              saveStatus === 'saving' ? 'animate-pulse bg-amber-400' : 'bg-emerald-500'
            }`}
          />
        )}

        {boundFolderName && (
          <span
            data-testid="bound-folder-badge"
            title={t('storage.folderBadgeTitle', { folder: boundFolderName })}
            className="hidden max-w-[8rem] items-center gap-1 truncate rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 xl:inline-flex"
          >
            <FolderSync className="h-3 w-3 shrink-0" />
            <span className="truncate">{boundFolderName}</span>
          </span>
        )}

        {reviewPinMode && (
          <button
            type="button"
            onClick={() => setReviewPinMode(false)}
            className="hidden items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow hover:bg-indigo-500 sm:inline-flex"
          >
            <span>{t('review.exitPinModeBtn')}</span>
          </button>
        )}

        <div className="ml-0.5 hidden items-center gap-0.5 md:flex">
          <button
            type="button"
            onClick={undo}
            disabled={past.length === 0}
            title={t('topbar.undo')}
            aria-label={t('topbar.undo')}
            className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            title={t('topbar.redo')}
            aria-label={t('topbar.redo')}
            className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Center: Mode switcher + Format Projection Pill */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <nav
          aria-label={t('topbar.viewModes')}
          className="flex items-center gap-0.5 rounded-xl border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
        >
          {MODES.map((m, idx) => {
            const Icon = m.icon
            const active = mode === m.id
            const label = t(m.key)
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id)
                  trackEvent('mode_switch', { mode: m.id })
                }}
                title={`${label} (${idx + 1})`}
                aria-label={`${label} (${idx + 1})`}
                aria-pressed={active}
                className={`tap flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-medium transition sm:px-2 lg:px-2.5 ${
                  active
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden whitespace-nowrap lg:inline">{label}</span>
              </button>
            )
          })}
        </nav>

        {/* Format Projection Switcher */}
        <div ref={formatMenuRef} onKeyDown={moveFocusWithArrows} className="relative">
          <button
            type="button"
            data-testid="format-projection-switcher"
            onClick={() => setFormatMenuOpen((v) => !v)}
            title={t('topbar.formatProjectionTitle')}
            aria-label={t('format.projectionLabel')}
            aria-expanded={formatMenuOpen}
            aria-haspopup="menu"
            className="tap flex items-center gap-1 rounded-lg border border-brand/35 bg-brand-subtle px-1.5 py-1 text-[11px] font-semibold text-brand transition hover:border-brand/60 sm:px-2 lg:px-2.5"
          >
            <Ratio className="h-3.5 w-3.5 shrink-0" />
            <span className="lg:hidden">{activeMeta.shortBadge}</span>
            <span className="hidden whitespace-nowrap lg:inline">
              {t(FORMAT_SHORT_KEYS[activeFormat])}
            </span>
            <ChevronDown className="hidden h-3 w-3 shrink-0 opacity-70 sm:block" />
          </button>

          {formatMenuOpen && (
            <div
              role="menu"
              className="fixed left-2 right-2 top-[52px] z-50 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:absolute sm:left-1/2 sm:right-auto sm:top-full sm:mt-1.5 sm:w-72 sm:-translate-x-1/2"
            >
              <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <span>{t('format.projectionLabel')}</span>
                <span className="font-mono text-brand">{activeMeta.shortBadge}</span>
              </div>
              <div className="space-y-0.5">
                {FRAMEIEA_FORMATS.map((fmt) => {
                  const display = getFormatDisplay(fmt, lang)
                  const selected = fmt.id === activeFormat
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => handleSelectFormat(fmt.id)}
                      className={`flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                        selected
                          ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200'
                          : 'text-zinc-700 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800/70'
                      }`}
                    >
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                        {selected && <Check className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                          <span className="truncate">{display.label}</span>
                          <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                            {fmt.shortBadge}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                          {display.description}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </div>
              <div className="mt-1.5 border-t border-zinc-100 pt-1.5 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={handleApplyAll}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-1.5 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  <Sparkles className="h-3 w-3 text-indigo-500" />
                  {t('topbar.applyFormatAll')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Streamlined Studio Controls (Script Import, Animatic, Export, Lang, More menu, Inspector) */}
      <div className="flex shrink-0 items-center justify-end gap-1">
        {onOpenScriptImport && (
          <button
            type="button"
            data-testid="topbar-script-btn"
            onClick={onOpenScriptImport}
            title={t('topbar.scriptImport')}
            aria-label={t('topbar.scriptImport')}
            className="hidden items-center gap-1 rounded-lg border border-zinc-200/90 bg-white px-2 py-1 text-xs font-medium text-zinc-700 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-indigo-500 dark:hover:text-indigo-300 md:inline-flex"
          >
            <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
            <span className="hidden whitespace-nowrap lg:inline">{t('topbar.scriptImportShort')}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            trackEvent('animatic_play')
            onOpenAnimatic()
          }}
          title={t('topbar.animatic')}
          aria-label={t('topbar.animatic')}
          className="tap flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800/80 dark:hover:text-white xl:px-2"
        >
          <Play className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden whitespace-nowrap xl:inline">{t('topbar.animaticShort')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          title={t('topbar.export')}
          aria-label={t('topbar.export')}
          className="tap flex items-center gap-1.5 rounded-lg bg-brand-solid px-2 py-1 text-xs font-medium text-white transition hover:bg-brand-solid-hover lg:px-2.5"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden whitespace-nowrap sm:inline">{t('topbar.export')}</span>
        </button>

        <div className="mx-0.5 hidden h-4 w-px bg-zinc-200 dark:bg-zinc-800 sm:block" />

        <div className="relative max-[379px]:hidden" ref={langMenuRef} onKeyDown={moveFocusWithArrows}>
          <button
            type="button"
            onClick={() => setLangMenuOpen((v) => !v)}
            title={t('topbar.langToggle')}
            aria-label={t('topbar.langToggle')}
            aria-expanded={langMenuOpen}
            data-testid="lang-selector"
            className="tap flex items-center gap-0.5 rounded-lg px-1.5 py-1 text-[11px] font-semibold text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-white"
          >
            <span>{activeLangMeta.shortLabel}</span>
            <ChevronDown className="hidden h-3 w-3 opacity-60 sm:block" />
          </button>

          {langMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-50 mt-1.5 w-36 rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
            >
              {SUPPORTED_LANGS.map((item) => {
                const active = item.code === lang
                return (
                  <button
                    key={item.code}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    onClick={() => {
                      setLang(item.code)
                      closeMenus()
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      active
                        ? 'bg-brand-subtle font-semibold text-brand'
                        : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900'
                    }`}
                  >
                    <span>{item.nativeLabel}</span>
                    <span className="flex items-center gap-1 text-[11px] opacity-60">
                      {item.shortLabel}
                      {active && <Check className="h-3 w-3 text-brand opacity-100" />}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Overflow menu for secondary utilities (Primary + Collapsible Advanced Drawer) */}
        <div className="relative" ref={moreMenuRef} onKeyDown={moveFocusWithArrows}>
          <button
            type="button"
            onClick={() => {
              const nextOpen = !moreMenuOpen
              setMoreMenuOpen(nextOpen)
              if (nextOpen) {
                setAdvancedMenuOpen(Boolean(boundFolderName || cloudConfig.session))
              } else {
                setAdvancedMenuOpen(false)
              }
            }}
            title={t('topbar.moreOptions')}
            aria-label={t('topbar.moreOptions')}
            aria-expanded={moreMenuOpen}
            className="tap rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-white"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {moreMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-50 mt-1.5 w-56 rounded-xl border border-zinc-200 bg-white p-1 text-xs shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
            >
              {onOpenScriptImport && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeMenus()
                    onOpenScriptImport()
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900 md:hidden"
                >
                  <FileText className="h-3.5 w-3.5 text-indigo-500" />
                  <span>{t('topbar.scriptImportShort')}</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeMenus()
                  onOpenCommandPalette()
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                <span className="flex items-center gap-2 text-left">
                  <Search className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                  <span>{t('topbar.cmdPalette').replace(/\s*\(.*\)$/, '')}</span>
                </span>
                <kbd className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[11px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                  Ctrl+K
                </kbd>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="share-link-button"
                onClick={() => {
                  closeMenus()
                  void handleCopyShareLink()
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                <Share2 className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                <span className="text-left">{t('topbar.shareLink')}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setDarkMode((v) => !v)
                  closeMenus()
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                {darkMode ? (
                  <Sun className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                )}
                <span>{darkMode ? t('topbar.lightMode') : t('topbar.darkMode')}</span>
              </button>

              <div className="flex flex-wrap gap-1 px-2 py-1.5 min-[380px]:hidden">
                {SUPPORTED_LANGS.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    role="menuitemradio"
                    aria-checked={item.code === lang}
                    aria-label={item.nativeLabel}
                    onClick={() => {
                      setLang(item.code)
                      closeMenus()
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
                      item.code === lang
                        ? 'bg-brand-subtle text-brand'
                        : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300'
                    }`}
                  >
                    {item.shortLabel}
                  </button>
                ))}
              </div>

              {(onOpenCommunityHub || onOpenReviewHistory) && (
                <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
              )}

              {onOpenCommunityHub && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-community-hub-btn"
                  onClick={() => {
                    closeMenus()
                    onOpenCommunityHub('stamps')
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  <PackagePlus className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                  <span>{t('hub.menuItem')}</span>
                </button>
              )}

              {onOpenReviewHistory && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-review-history-btn"
                  onClick={() => {
                    closeMenus()
                    onOpenReviewHistory('review')
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  <span className="flex items-center gap-2">
                    <History className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                    <span>{t('review.menuItem')}</span>
                  </span>
                  {openReviewCount > 0 && (
                    <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">
                      {openReviewCount}
                    </span>
                  )}
                </button>
              )}

              <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />

              <button
                type="button"
                data-testid="menu-advanced-toggle"
                aria-expanded={advancedMenuOpen}
                onClick={() => setAdvancedMenuOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
              >
                <span>{t('topbar.advancedMenu')}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    advancedMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {advancedMenuOpen && (
                <div className="mt-1 space-y-0.5 rounded-lg bg-zinc-50/80 p-1 dark:bg-zinc-900/70">
                  {fsSupported && (
                    boundFolderName ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          disconnectLocalFolder()
                          closeMenus()
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-emerald-700 transition hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                      >
                        <Unlink className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {t('storage.disconnectFolder', { folder: boundFolderName })}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          closeMenus()
                          void bindLocalFolder()
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <FolderSync className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                        <span>{t('storage.linkFolder')}</span>
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={optimizeRasterAssets}
                    onClick={() => {
                      const next = !optimizeRasterAssets
                      setOptimizeRasterAssets(next)
                      showToast(
                        next
                          ? t('storage.optimizeWebpOnToast')
                          : t('storage.optimizeLosslessToast'),
                      )
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <span className="flex items-center gap-2">
                      <ImageDown className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                      <span>{t('storage.optimizeImagesLabel')}</span>
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                        optimizeRasterAssets
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                      }`}
                    >
                      {optimizeRasterAssets ? 'WebP' : t('storage.losslessBadge')}
                    </span>
                  </button>

                  {onOpenAiSettings && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="menu-ai-settings-btn"
                      onClick={() => {
                        closeMenus()
                        onOpenAiSettings()
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                      <span>{t('ai.menuItem')}</span>
                    </button>
                  )}

                  {onOpenCloudWorkspace && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="menu-cloud-workspace-btn"
                      onClick={() => {
                        closeMenus()
                        onOpenCloudWorkspace()
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        <span className="truncate">{t('cloud.menuItem')}</span>
                      </span>
                      {cloudConfig.session ? (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                      ) : !cloudConfig.apiBaseUrl ? (
                        <span className="shrink-0 rounded bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                          {t('topbar.cloudLocalBadge')}
                        </span>
                      ) : null}
                    </button>
                  )}
                </div>
              )}

              <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />

              <a
                href={SITE_CONFIG.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                role="menuitem"
                onClick={() => {
                  trackEvent('github_star_click', { placement: 'topbar' })
                  closeMenus()
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                <Star className="h-3.5 w-3.5 text-amber-500" />
                <span>{t('topbar.githubStar')}</span>
              </a>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setInspectorOpen(!inspectorOpen)}
          title={`${t('topbar.toggleInspector')} (])`}
          aria-label={t('topbar.toggleInspector')}
          className={`tap rounded-lg p-1.5 transition ${
            inspectorOpen
              ? 'bg-brand-subtle text-brand'
              : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-white'
          }`}
        >
          <PanelRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  )
}
