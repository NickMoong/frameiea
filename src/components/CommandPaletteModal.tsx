import { useEffect, useMemo, useState } from 'react'
import {
  Cloud,
  CopyPlus,
  Download,
  FileText,
  FolderOpen,
  Frame,
  Grid3X3,
  History,
  Keyboard,
  Layers,
  LayoutGrid,
  Maximize2,
  Merge,
  Network,
  PackagePlus,
  Play,
  PlusSquare,
  Scissors,
  ScrollText,
  Search,
  Sparkles,
} from 'lucide-react'
import { FRAMEIEA_FORMATS, getFormatDisplay } from '@/core/formats'
import { getStampLabel, STORY_STAMPS } from '@/core/stamps'
import { ACT_META, getActLabel, STORY_ACT_ORDER } from '@/core/storyArc'
import type { MessageKey } from '@/i18n'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface CommandPaletteModalProps {
  open: boolean
  onClose: () => void
  onOpenProjects: () => void
  onOpenScriptImport: () => void
  onOpenAnimatic: () => void
  onOpenExport: () => void
  onOpenShortcuts: () => void
  onOpenAiSettings?: () => void
  onOpenCommunityHub?: () => void
  onOpenReviewHistory?: () => void
  onOpenCloudWorkspace?: () => void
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
  onOpenAiSettings,
  onOpenCommunityHub,
  onOpenReviewHistory,
  onOpenCloudWorkspace,
}: CommandPaletteModalProps) {
  const {
    doc,
    selectedCutId,
    onionSkin,
    setMode,
    setTool,
    setActiveFormat,
    setFocusCutId,
    selectCut,
    addCut,
    duplicateCut,
    splitCut,
    mergeWithNextCut,
    autoLayoutCanvas,
    updateNarrative,
    setGuideMode,
    setOnionSkin,
    insertStampToCut,
    showToast,
  } = useFrameieaStore()

  const { t, lang } = useT()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const targetCutId = selectedCutId ?? doc.cuts[0]?.id ?? null
  const targetCutIndex = targetCutId ? doc.cuts.findIndex((c) => c.id === targetCutId) : -1
  const canMergeNext = targetCutIndex >= 0 && targetCutIndex < doc.cuts.length - 1

  const commands = useMemo<CommandItem[]>(() => {
    const kw = (en: string, ko?: string) => (lang === 'ko' && ko ? `${en} ${ko}` : en)
    const list: CommandItem[] = [
      {
        id: 'mode-canvas',
        group: t('cmd.group.mode'),
        title: t('cmd.mode.canvas'),
        keywords: kw('canvas infinite 1', '무한 캔버스'),
        shortcut: '1',
        icon: Network,
        run: () => setMode('canvas'),
      },
      {
        id: 'mode-board',
        group: t('cmd.group.mode'),
        title: t('cmd.mode.board'),
        keywords: kw('board cards 2', '보드 카드'),
        shortcut: '2',
        icon: LayoutGrid,
        run: () => setMode('board'),
      },
      {
        id: 'mode-scroll',
        group: t('cmd.group.mode'),
        title: t('cmd.mode.scroll'),
        keywords: kw('scroll vertical webtoon 3', '웹툰 세로 스크롤'),
        shortcut: '3',
        icon: ScrollText,
        run: () => setMode('scroll'),
      },
      ...FRAMEIEA_FORMATS.map((fmt) => {
        const display = getFormatDisplay(fmt, lang)
        const shortLabel = t(`format.${fmt.id}.short` as MessageKey)
        return {
          id: `format-${fmt.id}`,
          group: t('cmd.group.format'),
          title: t('cmd.format.switch', { label: display.label }),
          keywords: kw(`format projection ${fmt.id} ${fmt.label} ${shortLabel}`, fmt.labelKo),
          icon: Layers,
          run: () => {
            setActiveFormat(fmt.id)
            showToast(t('cmd.format.toast', { label: shortLabel }))
          },
        }
      }),
      {
        id: 'cut-add',
        group: t('cmd.group.cut'),
        title: t('cmd.cut.add'),
        keywords: kw('add cut beat', '컷 비트 추가'),
        shortcut: 'C',
        icon: PlusSquare,
        run: () => addCut(),
      },
      ...(targetCutId
        ? [
            {
              id: 'cut-stage',
              group: t('cmd.group.cut'),
              title: t('cmd.cut.stage'),
              keywords: kw('focus stage cut edit', '컷 스테이지 확대 편집'),
              shortcut: 'E / Enter',
              icon: Maximize2,
              run: () => setFocusCutId(targetCutId),
            },
            {
              id: 'cut-dup',
              group: t('cmd.group.cut'),
              title: t('cmd.cut.dup'),
              keywords: kw('duplicate cut', '복제'),
              icon: CopyPlus,
              run: () => duplicateCut(targetCutId),
            },
            {
              id: 'cut-split',
              group: t('cmd.group.cut'),
              title: t('cmd.cut.split'),
              keywords: kw('split cut beat', '비트 분할 나누기'),
              icon: Scissors,
              run: () => {
                splitCut(targetCutId)
                showToast(t('inspector.splitDone'))
              },
            },
            ...(canMergeNext
              ? [
                  {
                    id: 'cut-merge',
                    group: t('cmd.group.cut'),
                    title: t('cmd.cut.merge'),
                    keywords: kw('merge next cut beat', '다음 컷 병합 합치기'),
                    icon: Merge,
                    run: () => {
                      mergeWithNextCut(targetCutId)
                      showToast(t('inspector.mergeDone'))
                    },
                  },
                ]
              : []),
            ...STORY_ACT_ORDER.map((act) => {
              const label = getActLabel(act, lang)
              return {
                id: `act-${act}`,
                group: t('cmd.group.act'),
                title: t('cmd.act.set', { label }),
                keywords: kw(`act ${ACT_META[act].label} ${act}`, `막 ${ACT_META[act].labelKo}`),
                icon: Sparkles,
                run: () => {
                  updateNarrative(targetCutId, { act })
                  showToast(t('cmd.act.toast', { label }))
                },
              }
            }),
          ]
        : []),
      {
        id: 'canvas-auto-layout',
        group: t('cmd.group.canvas'),
        title: t('cmd.canvas.autoLayout'),
        keywords: kw('canvas auto arrange layout grid', '캔버스 자동 정렬 그리드'),
        icon: LayoutGrid,
        run: () => autoLayoutCanvas(),
      },
      {
        id: 'tool-stamp',
        group: t('cmd.group.stamp'),
        title: t('tool.stamp'),
        keywords: kw('frame stamp tool F', '구도 스탬프 도구'),
        shortcut: 'F',
        icon: Frame,
        run: () => setTool('stamp'),
      },
      ...(targetCutId
        ? STORY_STAMPS.map((st) => {
            const label = getStampLabel(st, lang)
            return {
              id: `stamp-${st.id}`,
              group: t('cmd.group.stamp'),
              title: t('cmd.stamp.insert', { label }),
              keywords: kw(
                `stamp ${st.label} ${st.description}`,
                `스탬프 ${st.labelKo} ${st.descriptionKo}`,
              ),
              icon: Sparkles,
              run: () => {
                insertStampToCut(targetCutId, st.id)
                showToast(t('cmd.stamp.toast', { label }))
              },
            }
          })
        : []),
      {
        id: 'guide-none',
        group: t('cmd.group.assist'),
        title: t('cmd.guide.none'),
        keywords: kw('guide none off', '가이드 끄기'),
        icon: Grid3X3,
        run: () => setGuideMode('none'),
      },
      {
        id: 'guide-thirds',
        group: t('cmd.group.assist'),
        title: t('cmd.guide.thirds'),
        keywords: kw('guide thirds rule of thirds', '3분할 구도선'),
        icon: Grid3X3,
        run: () => setGuideMode('thirds'),
      },
      {
        id: 'guide-shorts',
        group: t('cmd.group.assist'),
        title: t('cmd.guide.shorts'),
        keywords: kw('guide shorts safe area', '쇼츠 안전영역'),
        icon: Grid3X3,
        run: () => setGuideMode('shorts_safe'),
      },
      {
        id: 'guide-center-cross',
        group: t('cmd.group.assist'),
        title: t('cmd.guide.center_cross'),
        keywords: kw('guide center cross', '중앙 십자선'),
        icon: Grid3X3,
        run: () => setGuideMode('center_cross'),
      },
      {
        id: 'onion-toggle',
        group: t('cmd.group.assist'),
        title: t('cmd.onion.toggle', { state: onionSkin ? t('cmd.off') : t('cmd.on') }),
        keywords: kw('onion skin previous ghost', '어니언 스킨 잔상'),
        icon: Layers,
        run: () => setOnionSkin(!onionSkin),
      },
      {
        id: 'modal-projects',
        group: t('cmd.group.workflow'),
        title: t('cmd.workflow.projects'),
        keywords: kw('project preset format', '프로젝트 포맷'),
        icon: FolderOpen,
        run: onOpenProjects,
      },
      {
        id: 'modal-script',
        group: t('cmd.group.workflow'),
        title: t('cmd.workflow.script'),
        keywords: kw('script import split novel', '원고 대본 분할'),
        icon: FileText,
        run: onOpenScriptImport,
      },
      {
        id: 'modal-animatic',
        group: t('cmd.group.workflow'),
        title: t('cmd.workflow.animatic'),
        keywords: kw('animatic play preview', '애니매틱 재생'),
        icon: Play,
        run: onOpenAnimatic,
      },
      {
        id: 'modal-export',
        group: t('cmd.group.workflow'),
        title: t('cmd.workflow.export'),
        keywords: kw('export png zip srt md csv auf', '내보내기'),
        icon: Download,
        run: onOpenExport,
      },
      ...(onOpenAiSettings
        ? [
            {
              id: 'modal-ai-settings',
              group: t('cmd.group.workflow'),
              title: t('ai.menuItem'),
              keywords: kw('ai byok comfyui gemini openai fal key generate', 'AI 설정 키 컴피'),
              icon: Sparkles,
              run: onOpenAiSettings,
            },
          ]
        : []),
      ...(onOpenCommunityHub
        ? [
            {
              id: 'modal-community-hub',
              group: t('cmd.group.workflow'),
              title: t('hub.menuItem'),
              keywords: kw('community hub stamps templates packs github', '커뮤니티 스탬프 템플릿 팩'),
              icon: PackagePlus,
              run: onOpenCommunityHub,
            },
          ]
        : []),
      ...(onOpenReviewHistory
        ? [
            {
              id: 'modal-review-history',
              group: t('cmd.group.workflow'),
              title: t('review.menuItem'),
              keywords: kw('review pin comment snapshot version diff history', '리뷰 핀 댓글 스냅샷 버전 비교'),
              icon: History,
              run: onOpenReviewHistory,
            },
          ]
        : []),
      ...(onOpenCloudWorkspace
        ? [
            {
              id: 'modal-cloud-workspace',
              group: t('cmd.group.workflow'),
              title: t('cloud.menuItem'),
              keywords: kw('cloud sync e2ee auth login privacy vault', '클라우드 동기화 암호화 로그인'),
              icon: Cloud,
              run: onOpenCloudWorkspace,
            },
          ]
        : []),
      {
        id: 'modal-shortcuts',
        group: t('cmd.group.help'),
        title: t('cmd.help.shortcuts'),
        keywords: kw('shortcuts help keyboard', '단축키 도움말'),
        shortcut: '?',
        icon: Keyboard,
        run: onOpenShortcuts,
      },
      ...doc.cuts.map((c, idx) => ({
        id: `jump-${c.id}`,
        group: t('cmd.group.jump'),
        title: t('cmd.jump.title', {
          num: idx + 1,
          preview: c.narrative.action || c.narrative.dialogue || t('rail.noContent'),
        }),
        keywords: `cut ${idx + 1} ${c.narrative.action} ${c.narrative.dialogue}`,
        icon: Search,
        run: () => selectCut(c.id),
      })),
    ]
    return list
  }, [
    addCut,
    autoLayoutCanvas,
    canMergeNext,
    doc.cuts,
    duplicateCut,
    insertStampToCut,
    lang,
    mergeWithNextCut,
    onOpenAiSettings,
    onOpenAnimatic,
    onOpenCloudWorkspace,
    onOpenCommunityHub,
    onOpenExport,
    onOpenProjects,
    onOpenReviewHistory,
    onOpenScriptImport,
    onOpenShortcuts,
    onionSkin,
    selectCut,
    setActiveFormat,
    setFocusCutId,
    setGuideMode,
    setMode,
    setOnionSkin,
    setTool,
    showToast,
    splitCut,
    t,
    targetCutId,
    updateNarrative,
  ])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands.slice(0, 16)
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

  useEffect(() => {
    if (activeIndex >= filtered.length && filtered.length > 0) {
      setActiveIndex(filtered.length - 1)
    }
  }, [activeIndex, filtered.length])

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
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose, open])

  if (!open) return null

  const execute = (item?: CommandItem) => {
    if (!item) return
    onClose()
    item.run()
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-3 pt-[10vh] backdrop-blur-sm sm:p-4 sm:pt-[12vh]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex items-center gap-2.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <Search className="h-4 w-4 shrink-0 text-zinc-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                onClose()
              } else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActiveIndex((i) => Math.min(Math.max(0, filtered.length - 1), i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActiveIndex((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                execute(filtered[activeIndex])
              }
            }}
            placeholder={t('cmd.placeholder')}
            className="min-w-0 w-full bg-transparent text-sm focus:outline-none"
          />
          <kbd className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-500 dark:bg-zinc-800">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-400">{t('cmd.empty')}</p>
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
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-white' : 'text-zinc-400'}`}
                    />
                    <div className="min-w-0">
                      <span className="block truncate font-medium">{item.title}</span>
                    </div>
                  </div>
                  <div className="ml-2 flex shrink-0 items-center gap-2">
                    <span
                      className={`hidden text-[10px] sm:inline ${
                        active ? 'text-indigo-100' : 'text-zinc-400'
                      }`}
                    >
                      {item.group}
                    </span>
                    {item.shortcut && (
                      <kbd
                        className={`rounded px-1.5 py-0.5 text-[10px] ${
                          active
                            ? 'bg-indigo-500 text-white'
                            : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800'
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
