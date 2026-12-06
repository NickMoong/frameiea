import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Download,
  ExternalLink,
  FileUp,
  LayoutGrid,
  Moon,
  Network,
  Redo2,
  ScrollText,
  Sparkles,
  Sun,
  Undo2,
} from 'lucide-react'
import { exportAufJson, exportWebtoonZip, importAufJsonFile } from '@/adapters/browserExport'
import { useFrameieaStore, type FrameieaMode } from '@/store/useFrameieaStore'

const MODES: { id: FrameieaMode; label: string; icon: typeof Network }[] = [
  { id: 'canvas', label: 'Canvas', icon: Network },
  { id: 'board', label: 'Board', icon: LayoutGrid },
  { id: 'scroll', label: 'Scroll', icon: ScrollText },
]

export function TopBar({ onOpenAetherModal }: { onOpenAetherModal: () => void }) {
  const {
    doc,
    mode,
    past,
    future,
    saveStatus,
    setMode,
    setTitle,
    replaceDocument,
    undo,
    redo,
    showToast,
  } = useFrameieaStore()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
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
    <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-zinc-200 bg-white/90 px-4 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-900">
            F
          </span>
          <span>Frameiea</span>
        </div>
        <span className="text-zinc-300 dark:text-zinc-700">/</span>
        <input
          value={doc.title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-40 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-medium hover:border-zinc-200 focus:border-zinc-400 focus:outline-none dark:hover:border-zinc-700"
          aria-label="보드 제목"
        />
        <span className="hidden items-center gap-1 text-[11px] text-zinc-400 lg:flex">
          {saveStatus === 'saving' ? '저장 중...' : (
            <>
              <Check className="h-3 w-3 text-emerald-500" />
              저장됨
            </>
          )}
        </span>
        <div className="hidden items-center gap-0.5 sm:flex">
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
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {m.label}
            </button>
          )
        })}
      </nav>

      <div className="relative flex items-center gap-2">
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
          className="flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          <FileUp className="h-3.5 w-3.5" />
          .auf 열기
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setExportOpen((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <Download className="h-3.5 w-3.5" />
            내보내기
          </button>
          {exportOpen && (
            <div
              onMouseLeave={() => setExportOpen(false)}
              className="absolute right-0 mt-2 w-52 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg dark:border-zinc-800 dark:bg-zinc-900"
            >
              <button
                type="button"
                onClick={() => {
                  exportAufJson(doc)
                  setExportOpen(false)
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <span>.auf.json 저장</span>
                <span className="text-[10px] text-zinc-400">Aether 호환</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void exportWebtoonZip(doc, 800)
                  setExportOpen(false)
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <span>웹툰 PNG ZIP (800px)</span>
                <span className="text-[10px] text-zinc-400">자동 분할</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false)
                  window.print()
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <span>콘티 PDF 인쇄</span>
                <span className="text-[10px] text-zinc-400">브라우저</span>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenAetherModal}
          className="flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Aether AI
          <ExternalLink className="h-3 w-3 opacity-70" />
        </button>
      </div>
    </header>
  )
}
