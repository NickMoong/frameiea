import { useMemo, useState } from 'react'
import { FileText, Sparkles, X } from 'lucide-react'
import { parseScriptToCuts } from '@/core/scriptImport'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface ScriptImportModalProps {
  open: boolean
  onClose: () => void
}

const SAMPLE_SCRIPT = `[EWS] [2.0s] 비 내리는 새벽 골목, 네온 간판 아래 우산을 쓴 주인공이 멈춰 선다.
효과음: 쏴아아—
"드디어 여기까지 왔군."

[CU] [1.5s] 빗방울이 맺힌 차가운 눈빛.
나레이션: 돌아갈 곳은 이미 없었다.

[MS] [3.0s] 굳게 닫혀 있던 셔터가 천천히 올라가며 붉은 빛이 새어 나온다.
효과음: 끼이익—
"이번엔 놓치지 않아."`

export function ScriptImportModal({ open, onClose }: ScriptImportModalProps) {
  const { doc, appendImportedCuts, showToast } = useFrameieaStore()
  const [rawText, setRawText] = useState('')
  const [replaceExisting, setReplaceExisting] = useState(false)

  const parsedCuts = useMemo(
    () => parseScriptToCuts(rawText, doc.defaultAspectRatio),
    [doc.defaultAspectRatio, rawText],
  )

  if (!open) return null

  const handleApply = () => {
    if (parsedCuts.length === 0) return
    appendImportedCuts(parsedCuts, replaceExisting)
    showToast(`${parsedCuts.length}개의 컷을 원고에서 생성했습니다.`)
    setRawText('')
    onClose()
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold">
            <FileText className="h-4 w-4 text-indigo-500" />
            <span>원고 / 대본 → 컷 자동 분할</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-3 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          빈 줄(엔터 2번) 또는 <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">---</code>
          로 컷을 구분합니다. <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">[CU]</code>,{' '}
          <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">[2.5s]</code>,{' '}
          <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">&quot;대사&quot;</code>,{' '}
          <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">나레이션:</code>,{' '}
          <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">효과음:</code> 문법을 자동 인식합니다.
        </p>

        <div className="mb-2 flex justify-end">
          <button
            type="button"
            onClick={() => setRawText(SAMPLE_SCRIPT)}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            <Sparkles className="h-3 w-3 text-indigo-500" />
            샘플 대본 채우기
          </button>
        </div>

        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={10}
          placeholder="여기에 소설, 웹툰 콘티 원고, 영상 대본을 붙여넣으세요..."
          className="w-full rounded-xl border border-zinc-200 bg-transparent p-3 text-xs leading-relaxed focus:border-indigo-500 focus:outline-none dark:border-zinc-800"
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            <span className="rounded-full bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              {parsedCuts.length}개 컷 감지됨
            </span>
            <label className="flex cursor-pointer items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="accent-indigo-600"
              />
              기존 컷 교체하기 (체크 해제 시 뒤에 추가)
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-200 px-3.5 py-2 text-xs font-medium dark:border-zinc-700"
            >
              취소
            </button>
            <button
              type="button"
              disabled={parsedCuts.length === 0}
              onClick={handleApply}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
            >
              {parsedCuts.length}개 컷 생성
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
