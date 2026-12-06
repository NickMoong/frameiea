import { useEffect, useState } from 'react'
import { ExternalLink, RotateCcw, Sparkles, X } from 'lucide-react'
import { importAufJsonFile } from '@/adapters/browserExport'
import { fileToDataUrl } from '@/adapters/browserStorage'
import { BoardMode } from '@/components/BoardMode'
import { CanvasMode } from '@/components/CanvasMode'
import { FloatingToolbar } from '@/components/FloatingToolbar'
import { ScrollMode } from '@/components/ScrollMode'
import { TopBar } from '@/components/TopBar'
import { useFrameieaStore } from '@/store/useFrameieaStore'

export default function App() {
  const {
    doc,
    mode,
    selectedCutId,
    toast,
    hydrate,
    setTool,
    setTempPan,
    addCut,
    undo,
    redo,
    attachImage,
    replaceDocument,
    resetSample,
    showToast,
  } = useFrameieaStore()
  const [aetherModalOpen, setAetherModalOpen] = useState(false)

  useEffect(() => {
    void hydrate()
  }, [hydrate])

  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null
      return Boolean(el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable))
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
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

      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) setTempPan(true)
        return
      }

      const key = e.key.toLowerCase()
      if (key === 'v') setTool('select')
      else if (key === 'h') setTool('pan')
      else if (key === 'b') setTool('sketch')
      else if (key === 't') setTool('bubble')
      else if (key === 'c') addCut()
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
  }, [addCut, redo, setTempPan, setTool, undo])

  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      const imageItem = Array.from(items).find((item) => item.type.startsWith('image/'))
      if (!imageItem) return
      const file = imageItem.getAsFile()
      if (!file) return
      const targetCutId = selectedCutId ?? doc.cuts[0]?.id
      if (!targetCutId) return
      e.preventDefault()
      const url = await fileToDataUrl(file)
      attachImage(targetCutId, url)
      showToast('클립보드 이미지를 선택된 컷에 붙여넣었습니다.')
    }

    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [attachImage, doc.cuts, selectedCutId, showToast])

  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault()
      }
    }

    const onDrop = async (e: DragEvent) => {
      const file = e.dataTransfer?.files?.[0]
      if (!file) return
      e.preventDefault()

      if (file.name.endsWith('.json')) {
        try {
          const imported = await importAufJsonFile(file)
          replaceDocument(imported)
          showToast(`"${imported.title}" 문서를 불러왔습니다.`)
        } catch (err) {
          showToast(err instanceof Error ? err.message : '파일을 불러오지 못했습니다.', 'error')
        }
        return
      }

      if (file.type.startsWith('image/')) {
        const targetCutId = selectedCutId ?? doc.cuts[0]?.id
        if (!targetCutId) return
        const url = await fileToDataUrl(file)
        attachImage(targetCutId, url)
        showToast('이미지를 선택된 컷에 추가했습니다.')
      }
    }

    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [attachImage, doc.cuts, replaceDocument, selectedCutId, showToast])

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <TopBar onOpenAetherModal={() => setAetherModalOpen(true)} />

      <main>
        {mode === 'canvas' && <CanvasMode />}
        {mode === 'board' && <BoardMode />}
        {mode === 'scroll' && <ScrollMode />}
      </main>

      <FloatingToolbar />

      {toast && (
        <div
          className={`no-print fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-full px-4 py-1.5 text-xs font-medium shadow-lg transition ${
            toast.tone === 'error'
              ? 'bg-red-600 text-white'
              : 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
          }`}
        >
          {toast.message}
        </div>
      )}

      <div className="no-print fixed bottom-5 right-5 z-20 hidden items-center gap-2 text-[11px] text-zinc-400 md:flex">
        <button
          type="button"
          onClick={resetSample}
          className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-zinc-200/60 hover:text-zinc-700 dark:hover:bg-zinc-800"
          title="샘플 보드로 초기화"
        >
          <RotateCcw className="h-3 w-3" />
          샘플 초기화
        </button>
        <span>·</span>
        <span>AUF v2 (.auf.json)</span>
      </div>

      {aetherModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold">
                <Sparkles className="h-4 w-4 text-indigo-500" />
                <span>Aether AI로 이어서 작업하기</span>
              </div>
              <button
                type="button"
                onClick={() => setAetherModalOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-4 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              Frameiea는 설치 없이 쓰는 오픈소스 스토리보드 툴입니다.
              소설/대본 원고에서 컷을 자동 분해하거나, 백과사전 캐릭터 외형 일관성을 유지하며
              로컬/클라우드 AI로 컷을 일괄 생성하려면 <strong>Aether AI 데스크톱</strong>에서
              <code className="mx-1 rounded bg-zinc-100 px-1 py-0.5 dark:bg-zinc-800">.auf.json</code>
              파일을 그대로 여세요.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAetherModalOpen(false)}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium dark:border-zinc-700"
              >
                계속 Frameiea 쓰기
              </button>
              <a
                href="https://aetherai.kr"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                Aether AI 알아보기
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
