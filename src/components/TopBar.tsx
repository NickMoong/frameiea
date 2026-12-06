import { useEffect, useState } from 'react'
import {
  Download,
  LayoutGrid,
  Moon,
  Network,
  PanelLeft,
  PanelRight,
  Play,
  Redo2,
  ScrollText,
  Search,
  Sun,
  Undo2,
} from 'lucide-react'
import { useFrameieaStore, type FrameieaMode } from '@/store/useFrameieaStore'
import { useT } from '@/i18n/useT'

const MODES: { id: FrameieaMode; label: string; icon: typeof Network }[] = [
  { id: 'canvas', label: 'Canvas', icon: Network },
  { id: 'board', label: 'Board', icon: LayoutGrid },
  { id: 'scroll', label: 'Scroll', icon: ScrollText },
]

interface TopBarProps {
  onOpenCommandPalette: () => void
  onOpenAnimatic: () => void
  onOpenExport: () => void
}

export function TopBar({
  onOpenCommandPalette,
  onOpenAnimatic,
  onOpenExport,
}: TopBarProps) {
  const {
    doc,
    mode,
    past,
    future,
    saveStatus,
    leftRailOpen,
    inspectorOpen,
    lang,
    toggleLang,
    setMode,
    setTitle,
    setLeftRailOpen,
    setInspectorOpen,
    undo,
    redo,
  } = useFrameieaStore()
  const { t } = useT()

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

  return (
    <header className="no-print grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-zinc-200 bg-white px-3 dark:border-zinc-800 dark:bg-zinc-950">
      {/* Left: Rail toggle, brand, title, save dot, undo/redo */}
      <div className="flex min-w-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => setLeftRailOpen(!leftRailOpen)}
          title={t('rail.outline')}
          className={`rounded-lg border p-1.5 transition ${
            leftRailOpen
              ? 'border-indigo-500/60 bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400'
              : 'border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900'
          }`}
        >
          <PanelLeft className="h-3.5 w-3.5" />
        </button>

        <div className="ml-1 flex items-center gap-2 font-semibold tracking-tight">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-zinc-900 text-[11px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-900">
            F
          </span>
          <span className="hidden text-sm lg:inline">Frameiea</span>
        </div>

        <input
          value={doc.title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-28 min-w-0 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-xs font-medium hover:border-zinc-200 focus:border-zinc-400 focus:outline-none dark:hover:border-zinc-700 sm:w-40"
          aria-label={t('topbar.boardTitleAria')}
        />

        <span
          title={saveStatus === 'saving' ? t('topbar.saving') : t('topbar.saved')}
          className={`hidden h-2 w-2 shrink-0 rounded-full sm:inline-block ${
            saveStatus === 'saving' ? 'animate-pulse bg-amber-400' : 'bg-emerald-500'
          }`}
        />

        <div className="ml-1 hidden items-center gap-0.5 md:flex">
          <button
            type="button"
            onClick={undo}
            disabled={past.length === 0}
            title={t('topbar.undo')}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            title={t('topbar.redo')}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Center: Mode switcher */}
      <nav className="flex items-center gap-0.5 rounded-xl border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
        {MODES.map((m, idx) => {
          const Icon = m.icon
          const active = mode === m.id
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              title={`${m.label} (${idx + 1})`}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition sm:px-3 ${
                active
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{m.label}</span>
            </button>
          )
        })}
      </nav>

      {/* Right: Command palette, Animatic, Export, Theme, Inspector */}
      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          title={t('topbar.cmdPalette')}
          className="hidden items-center gap-1.5 rounded-lg border border-zinc-200 px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 md:flex"
        >
          <Search className="h-3.5 w-3.5" />
          <kbd className="rounded bg-zinc-100 px-1 text-[10px] font-medium dark:bg-zinc-800">
            Ctrl+K
          </kbd>
        </button>

        <button
          type="button"
          onClick={onOpenAnimatic}
          title={t('topbar.animatic')}
          className="flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          <Play className="h-3.5 w-3.5 text-emerald-500" />
          <span className="hidden md:inline">{t('topbar.animaticShort')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          className="flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 sm:px-3"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{t('topbar.export')}</span>
        </button>

        <button
          type="button"
          onClick={toggleLang}
          title={t('topbar.langToggle')}
          className="rounded-lg border border-zinc-200 px-2 py-1 text-[11px] font-semibold text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          {lang === 'en' ? 'EN' : 'KO'}
        </button>

        <button
          type="button"
          onClick={() => setDarkMode((v) => !v)}
          title={darkMode ? t('topbar.lightMode') : t('topbar.darkMode')}
          className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={() => setInspectorOpen(!inspectorOpen)}
          title={t('topbar.toggleInspector')}
          className={`rounded-lg border p-1.5 transition ${
            inspectorOpen
              ? 'border-indigo-500/60 bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400'
              : 'border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900'
          }`}
        >
          <PanelRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  )
}
