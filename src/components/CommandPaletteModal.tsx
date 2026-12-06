import { useEffect, useMemo, useState } from 'react'
import {
  CopyPlus,
  Download,
  FileText,
  FolderOpen,
  Grid3X3,
  Keyboard,
  Layers,
  LayoutGrid,
  Network,
  Play,
  PlusSquare,
  ScrollText,
  Search,
  Sparkles,
} from 'lucide-react'
import { STORY_STAMPS } from '@/core/stamps'
import { ACT_META, STORY_ACT_ORDER } from '@/core/storyArc'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface CommandPaletteModalProps {
  open: boolean
  onClose: () => void
  onOpenProjects: () => void
  onOpenScriptImport: () => void
  onOpenAnimatic: () => void
  onOpenExport: () => void
  onOpenShortcuts: () => void
}

interface CommandItem {
  id: string
  group: string
  title: string
  keywords: string
  shortcut?: string
  icon: typeof Search
  run: () => void
}

export function CommandPaletteModal({
  open,
  onClose,
  onOpenProjects,
  onOpenScriptImport,
  onOpenAnimatic,
  onOpenExport,
  onOpenShortcuts,
}: CommandPaletteModalProps) {
  const {
    doc,
    selectedCutId,
    onionSkin,
    setMode,
    selectCut,
    addCut,
    duplicateCut,
    updateNarrative,
    setGuideMode,
    setOnionSkin,
    insertStampToCut,
    showToast,
  } = useFrameieaStore()

  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const targetCutId = selectedCutId ?? doc.cuts[0]?.id ?? null

  const commands = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [
      {
        id: 'mode-canvas',
        group: '모드 전환',
        title: 'Canvas 모드로 전환',
        keywords: 'canvas 무한 캔버스 1',
        shortcut: '1',
        icon: Network,
        run: () => setMode('canvas'),
      },
      {
        id: 'mode-board',
        group: '모드 전환',
        title: 'Board 모드로 전환',
        keywords: 'board 보드 카드 2',
        shortcut: '2',
        icon: LayoutGrid,
        run: () => setMode('board'),
      },
      {
        id: 'mode-scroll',
        group: '모드 전환',
        title: 'Scroll 모드로 전환',
        keywords: 'scroll 웹툰 세로 스크롤 3',
        shortcut: '3',
        icon: ScrollText,
        run: () => setMode('scroll'),
      },
      {
        id: 'cut-add',
        group: '스토리 · 컷',
        title: '새 컷 추가',
        keywords: 'add cut 컷 추가',
        shortcut: 'C',
        icon: PlusSquare,
        run: () => addCut(),
      },
      ...(targetCutId
        ? [
            {
              id: 'cut-dup',
              group: '스토리 · 컷',
              title: '선택된 컷 복제',
              keywords: 'duplicate cut 복제',
              icon: CopyPlus,
              run: () => duplicateCut(targetCutId),
            },
            ...STORY_ACT_ORDER.map((act) => ({
              id: `act-${act}`,
              group: '스토리 막 (Act)',
              title: `선택 컷 막 설정: ${ACT_META[act].label} (${ACT_META[act].enLabel})`,
              keywords: `act 막 ${ACT_META[act].label} ${act}`,
              icon: Sparkles,
              run: () => {
                updateNarrative(targetCutId, { act })
                showToast(`컷의 막을 "${ACT_META[act].label}"으로 설정했습니다.`)
              },
            })),
          ]
        : []),
      {
        id: 'guide-none',
        group: '연출 어시스트',
        title: '구도 가이드: 끄기',
        keywords: 'guide none 가이드 끄기',
        icon: Grid3X3,
        run: () => setGuideMode('none'),
      },
      {
        id: 'guide-thirds',
        group: '연출 어시스트',
        title: '구도 가이드: 3분할선 (Rule of Thirds)',
        keywords: 'guide thirds 3분할 구도선',
        icon: Grid3X3,
        run: () => setGuideMode('thirds'),
      },
      {
        id: 'guide-shorts',
        group: '연출 어시스트',
        title: '구도 가이드: 쇼츠/릴스 안전영역 (Safe Area)',
        keywords: 'guide shorts safe area 쇼츠 안전영역',
        icon: Grid3X3,
        run: () => setGuideMode('shorts_safe'),
      },
      {
        id: 'onion-toggle',
        group: '연출 어시스트',
        title: `어니언 스킨 (이전 컷 잔상) ${onionSkin ? '끄기' : '켜기'}`,
        keywords: 'onion skin 어니언 스킨 잔상',
        icon: Layers,
        run: () => setOnionSkin(!onionSkin),
      },
      ...(targetCutId
        ? STORY_STAMPS.map((st) => ({
            id: `stamp-${st.id}`,
            group: '1클릭 구도 스탬프',
            title: `스탬프 삽입: ${st.label}`,
            keywords: `stamp 스탬프 ${st.label} ${st.description}`,
            icon: Sparkles,
            run: () => {
              insertStampToCut(targetCutId, st.id)
              showToast(`"${st.label}" 구도 스탬프를 삽입했습니다.`)
            },
          }))
        : []),
      {
        id: 'modal-projects',
        group: '워크플로우',
        title: '로컬 프로젝트 & 포맷 프리셋 열기',
        keywords: 'project preset 프로젝트 포맷',
        icon: FolderOpen,
        run: onOpenProjects,
      },
      {
        id: 'modal-script',
        group: '워크플로우',
        title: '원고 / 대본 → 컷 자동 분할',
        keywords: 'script import 원고 대본 분할',
        icon: FileText,
        run: onOpenScriptImport,
      },
      {
        id: 'modal-animatic',
        group: '워크플로우',
        title: '애니매틱 (Animatic) 재생',
        keywords: 'animatic play 애니매틱 재생',
        icon: Play,
        run: onOpenAnimatic,
      },
      {
        id: 'modal-export',
        group: '워크플로우',
        title: '멀티 포맷 내보내기 허브',
        keywords: 'export png zip md csv auf 내보내기',
        icon: Download,
        run: onOpenExport,
      },
      {
        id: 'modal-shortcuts',
        group: '도움말',
        title: '단축키 치트시트 보기',
        keywords: 'shortcuts help 단축키 도움말',
        shortcut: '?',
        icon: Keyboard,
        run: onOpenShortcuts,
      },
      ...doc.cuts.map((c, idx) => ({
        id: `jump-${c.id}`,
        group: '컷 빠른 이동',
        title: `CUT #${idx + 1} 이동 — ${c.narrative.action || c.narrative.dialogue || '(내용 없음)'}`,
        keywords: `cut ${idx + 1} ${c.narrative.action} ${c.narrative.dialogue}`,
        icon: Search,
        run: () => selectCut(c.id),
      })),
    ]
    return list
  }, [
    addCut,
    doc.cuts,
    duplicateCut,
    insertStampToCut,
    onOpenAnimatic,
    onOpenExport,
    onOpenProjects,
    onOpenScriptImport,
    onOpenShortcuts,
    onionSkin,
    selectCut,
    setGuideMode,
    setMode,
    setOnionSkin,
    showToast,
    targetCutId,
    updateNarrative,
  ])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands.slice(0, 14)
    return commands.filter(
      (cmd) =>
        cmd.title.toLowerCase().includes(q) ||
        cmd.keywords.toLowerCase().includes(q) ||
        cmd.group.toLowerCase().includes(q),
    )
  }, [commands, query])

  useEffect(() => {
    if (!open) {
      setQuery('')
      setActiveIndex(0)
    }
  }, [open])

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  if (!open) return null

  const execute = (item?: CommandItem) => {
    if (!item) return
    onClose()
    item.run()
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-[12vh] backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex items-center gap-2.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <Search className="h-4 w-4 text-zinc-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                onClose()
              } else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActiveIndex((i) => Math.min(filtered.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActiveIndex((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                execute(filtered[activeIndex])
              }
            }}
            placeholder="명령어, 컷 번호, 구도 가이드, 내보내기 검색..."
            className="w-full bg-transparent text-sm focus:outline-none"
          />
          <kbd className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-500 dark:bg-zinc-800">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-400">일치하는 명령이 없습니다.</p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon
              const active = idx === activeIndex
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => execute(item)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-white' : 'text-zinc-400'}`} />
                    <div className="min-w-0">
                      <span className="block truncate font-medium">{item.title}</span>
                    </div>
                  </div>
                  <div className="ml-2 flex shrink-0 items-center gap-2">
                    <span
                      className={`text-[10px] ${
                        active ? 'text-indigo-100' : 'text-zinc-400'
                      }`}
                    >
                      {item.group}
                    </span>
                    {item.shortcut && (
                      <kbd
                        className={`rounded px-1.5 py-0.5 text-[10px] ${
                          active ? 'bg-indigo-500 text-white' : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800'
                        }`}
                      >
                        {item.shortcut}
                      </kbd>
                    )}
                  </div>
                </button>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
