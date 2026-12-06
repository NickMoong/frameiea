import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  FolderOpen,
  LayoutGrid,
  Moon,
  Network,
  PanelRight,
  Play,
  Redo2,
  ScrollText,
  Search,
  Sparkles,
  Sun,
  Undo2,
} from 'lucide-react'
import { importAufJsonFile } from '@/adapters/browserExport'
import { useFrameieaStore, type FrameieaMode } from '@/store/useFrameieaStore'

const MODES: { id: FrameieaMode; label: string; icon: typeof Network }[] = [
  { id: 'canvas', label: 'Canvas', icon: Network },
  { id: 'board', label: 'Board', icon: LayoutGrid },
  { id: 'scroll', label: 'Scroll', icon: ScrollText },
]

interface TopBarProps {
  onOpenCommandPalette: () => void
  onOpenProjects: () => void
  onOpenScriptImport: () => void
  onOpenAnimatic: () => void
  onOpenExport: () => void
  onOpenAetherModal: () => void
}

export function TopBar({
  onOpenCommandPalette,
  onOpenProjects,
  onOpenScriptImport,
  onOpenAnimatic,
  onOpenExport,
  onOpenAetherModal,
}: TopBarProps) {
  const {
    doc,
    projects,
    mode,
    past,
    future,
    saveStatus,
    inspectorOpen,
    setMode,
    setTitle,
    setInspectorOpen,
    replaceDocument,
    undo,
    redo,
    showToast,
  } = useFrameieaStore()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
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

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const imported = await importAufJsonFile(file)
      replaceDocument(imported)
      showToast(`"${imported.title}" 문서를 불러왔습니다.`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : '파일을 불러오지 못했습니다.', 'error')
    } finally {
      e.target.value = ''
    }
  }

  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-zinc-200 bg-white/90 px-4 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-900">
            F
          </span>
          <span className="hidden sm:inline">Frameiea</span>
        </div>
        <button
          type="button"
          onClick={onOpenProjects}
          className="flex items-center gap-1 rounded-lg border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
          title="로컬 프로젝트 관리 & 포맷 프리셋"
        >
          <FolderOpen className="h-3.5 w-3.5 text-indigo-500" />
          <span className="hidden md:inline">프로젝트</span>
          <span className="rounded bg-zinc-100 px-1 text-[10px] dark:bg-zinc-800">
            {projects.length || 1}
          </span>
        </button>
        <input
          value={doc.title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-32 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-medium hover:border-zinc-200 focus:border-zinc-400 focus:outline-none dark:hover:border-zinc-700 sm:w-40"
          aria-label="보드 제목"
        />
        <span className="hidden items-center gap-1 text-[11px] text-zinc-400 xl:flex">
          {saveStatus === 'saving' ? (
            '저장 중...'
          ) : (
            <>
              <Check className="h-3 w-3 text-emerald-500" />
              저장됨
            </>
          )}
        </span>
        <div className="hidden items-center gap-0.5 md:flex">
          <button
            type="button"
            onClick={undo}
            disabled={past.length === 0}
            title="실행 취소 (Ctrl+Z)"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            title="다시 실행 (Ctrl+Shift+Z)"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <nav className="flex items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-900">
        {MODES.map((m) => {
          const Icon = m.icon
          const active = mode === m.id
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:px-3 ${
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

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          title="퀵 커맨드 팔레트 (Ctrl/Cmd + K)"
          className="hidden items-center gap-1.5 rounded-lg border border-zinc-200 px-2 py-1.5 text-xs text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 md:flex"
        >
          <Search className="h-3.5 w-3.5" />
          <kbd className="rounded bg-zinc-100 px-1 text-[10px] font-medium dark:bg-zinc-800">
            Ctrl+K
          </kbd>
        </button>

        <button
          type="button"
          onClick={onOpenScriptImport}
          title="원고/대본 → 컷 자동 분할"
          className="flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          <FileText className="h-3.5 w-3.5 text-indigo-500" />
          <span className="hidden lg:inline">원고 분할</span>
        </button>

        <button
          type="button"
          onClick={onOpenAnimatic}
          title="애니매틱 재생"
          className="flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          <Play className="h-3.5 w-3.5 text-emerald-500" />
          <span className="hidden lg:inline">애니매틱</span>
        </button>

        <button
          type="button"
          onClick={() => setDarkMode((v) => !v)}
          title={darkMode ? '라이트 모드' : '다크 모드'}
          className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.auf.json"
          onChange={handleImport}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title=".auf.json 열기"
          className="hidden items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 xl:flex"
        >
          <FileUp className="h-3.5 w-3.5" />
          열기
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          className="flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 sm:px-3"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">내보내기</span>
        </button>

        <button
          type="button"
          onClick={() => setInspectorOpen(!inspectorOpen)}
          title="컷 인스펙터 열기/닫기"
          className={`rounded-lg border p-1.5 transition ${
            inspectorOpen
              ? 'border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400'
              : 'border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900'
          }`}
        >
          <PanelRight className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenAetherModal}
          className="hidden items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300 2xl:flex"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Aether AI
          <ExternalLink className="h-3 w-3 opacity-70" />
        </button>
      </div>
    </header>
  )
}
