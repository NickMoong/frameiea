import { useState } from 'react'
import {
  ArrowRight,
  Check,
  Code2,
  Download,
  Film,
  HardDrive,
  Layers,
  LayoutGrid,
  Network,
  ScrollText,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Star,
  Tv,
  Wand2,
} from 'lucide-react'
import { trackEvent } from '@/adapters/analytics'
import { SITE_CONFIG } from '@/config/site'
import type { Lang } from '@/i18n'
import type { FrameieaFormatId } from '@/types/storyboard'

export interface LaunchOptions {
  format?: FrameieaFormatId
  mode?: 'canvas' | 'board' | 'scroll'
}

interface LandingPageProps {
  lang: Lang
  onToggleLang: () => void
  onLaunchStudio: (options?: LaunchOptions) => void
}

type PreviewTab = 'board' | 'canvas' | 'scroll'

const COPY = {
  en: {
    navFeatures: 'Features',
    navFormats: 'Formats',
    navAi: 'AI Pipeline',
    navOpenSource: 'Open Source',
    launchCta: 'Launch Studio',
    starCta: 'Star on GitHub',
    heroBadge: 'Open-Source · MIT · 100% Local-First',
    heroTitle1: 'Sharpen your story.',
    heroTitle2: 'Drawing optional.',
    heroSub:
      'The private, local-first storyboard & webtoon studio in your browser. Turn scripts into cuts, preview pacing across 5 formats, and export for webtoons, Shorts, or AI video — no sign-up required.',
    heroPrimary: 'Launch Frameiea Studio',
    heroMicro: 'No install · No login · Saved on your device · Open .auf.json format',
    tryViewLive: 'Open this view live',
    pillarsHeading: 'Your story, your device.',
    pillarsSub:
      'Built on the same local-first ethos as the tools creators trust for life. Zero cloud lock-in, instant offline speed.',
    pillars: [
      {
        title: '100% local & private',
        desc: 'Your drafts and reference images never leave your browser. Stored in IndexedDB and portable anytime via the open .auf.json schema.',
      },
      {
        title: '3 live-synced views',
        desc: 'Switch effortlessly between Canvas (spatial flow), Board (card reordering), and Scroll (vertical mobile webtoon preview with slice-seam checks).',
      },
      {
        title: 'One-click production exports',
        desc: 'Ship 800/1600px sliced webtoon PNGs, PDFs, .srt subtitles, CSV/MD shotlists, and consistent AI video prompt batches in seconds.',
      },
    ],
    formatsHeading: 'One story. Five formats.',
    formatsSub:
      'Switch projections non-destructively with built-in format audits. Click any format to launch directly into it.',
    formatCards: [
      {
        id: 'webtoon' as FrameieaFormatId,
        badge: '3:4',
        title: 'Webtoon / Comic',
        desc: 'Vertical mobile preview with 1280px slice-seam warnings and 800/1600px PNG export.',
      },
      {
        id: 'film' as FrameieaFormatId,
        badge: '16:9',
        title: 'Film / Video',
        desc: 'Widescreen shotlists, cumulative timecodes, and shot-variety rhythm diagnostics.',
      },
      {
        id: 'shorts' as FrameieaFormatId,
        badge: '9:16',
        title: 'Shorts / Reels',
        desc: '3-second hook audit, ≤60s runtime check, and mobile HUD safe-area guides.',
      },
      {
        id: 'sns' as FrameieaFormatId,
        badge: '1:1',
        title: 'SNS Carousel',
        desc: 'Square slide pacing, copy density checks, and ready-to-post caption packs.',
      },
      {
        id: 'animation' as FrameieaFormatId,
        badge: '4:3',
        title: 'Animation Board',
        desc: 'Classic animatic ratio with live timing playback and framing stamps.',
      },
    ],
    aiBadge: 'AI Video & Image Handoff',
    aiHeading: 'Consistent prompts across every shot.',
    aiSub:
      'Define your Style Bible and Character Anchors once. Frameiea compiles shot-by-shot prompts tailored for Midjourney, Kling, Runway, Veo, and ComfyUI.',
    aiBullets: [
      'Shared visual style, genre, negative prompt & continuity notes',
      'Character anchors auto-injected into matching scenes',
      'Copy all shots to clipboard or export as a batch file',
    ],
    ctaHeading: 'Free without limits. Open source.',
    ctaSub:
      'No paywalls, no watermarks, no accounts. Jump straight into the studio and start framing your next story in one second.',
    footerTagline: 'Story First, Drawing Optional. MIT Open Source.',
    footerLinks: {
      github: 'GitHub',
      philosophy: 'Philosophy',
      issues: 'Report Issue',
      license: 'MIT License',
    },
    previewTabs: {
      board: { label: 'Board', caption: 'Drag cards, edit dialogue inline, and pace your story fast.' },
      canvas: { label: 'Canvas', caption: 'Map non-linear beats and connect visual scene flows.' },
      scroll: { label: 'Scroll', caption: 'Preview mobile webtoon widths with cut-line warnings.' },
    },
  },
  ko: {
    navFeatures: '핵심 기능',
    navFormats: '5가지 포맷',
    navAi: 'AI 파이프라인',
    navOpenSource: '오픈소스',
    launchCta: '스튜디오 실행',
    starCta: 'GitHub 스타',
    heroBadge: '오픈소스 · MIT · 100% 내 기기 저장',
    heroTitle1: '스토리를 먼저.',
    heroTitle2: '그림은 그다음.',
    heroSub:
      '설치도 로그인도 필요 없는 브라우저 스토리보드 & 웹툰 스튜디오. 대본을 컷으로 자동 분할하고, 5가지 포맷으로 연출을 점검한 뒤 웹툰·쇼츠·AI 영상 파일로 한 번에 내보내세요.',
    heroPrimary: 'Frameiea 스튜디오 바로 실행',
    heroMicro: '설치 없음 · 로그인 없음 · 내 기기 저장 · 오픈 .auf.json 포맷',
    tryViewLive: '이 화면으로 바로 열기',
    pillarsHeading: '내 스토리, 내 기기에 온전히.',
    pillarsSub:
      '오래 믿고 쓸 수 있는 로컬 퍼스트 철학으로 만들었습니다. 계정 강요도, 클라우드 종속도 없이 오프라인에서도 즉시 동작합니다.',
    pillars: [
      {
        title: '100% 로컬 & 프라이버시',
        desc: '원고와 레퍼런스 이미지는 브라우저 밖으로 나가지 않습니다. IndexedDB에 자동 저장되고 오픈 .auf.json 파일로 언제든 백업됩니다.',
      },
      {
        title: '3가지 실시간 동기화 뷰',
        desc: 'Canvas(씬 흐름 설계), Board(카드 드래그 정렬), Scroll(웹툰 세로 미리보기 & 컷 잘림 경고)을 한 번의 클릭으로 오가며 편집하세요.',
      },
      {
        title: '실무용 원클릭 내보내기',
        desc: '800/1600px 웹툰 분할 PNG, PDF, .srt 자막, 샷리스트(CSV/MD), AI 영상 프롬프트 일괄 생성까지 한 번에 끝냅니다.',
      },
    ],
    formatsHeading: '하나의 스토리, 다섯 가지 포맷.',
    formatsSub:
      '비파괴 포맷 전환과 실무 자동 진단을 지원합니다. 원하는 포맷을 클릭하면 바로 해당 환경으로 스튜디오가 열립니다.',
    formatCards: [
      {
        id: 'webtoon' as FrameieaFormatId,
        badge: '3:4',
        title: '웹툰 / 만화',
        desc: '모바일 세로 미리보기, 1280px 분할 경계선 경고, 800/1600px 분할 PNG 내보내기.',
      },
      {
        id: 'film' as FrameieaFormatId,
        badge: '16:9',
        title: '영상 / 영화',
        desc: '와이드 샷리스트, 누적 타임코드, 반복 샷 리듬 자동 점검.',
      },
      {
        id: 'shorts' as FrameieaFormatId,
        badge: '9:16',
        title: '쇼츠 / 릴스',
        desc: '3초 훅 점검, 60초 이하 길이 체크, 모바일 버튼(HUD) 가림 영역 가이드.',
      },
      {
        id: 'sns' as FrameieaFormatId,
        badge: '1:1',
        title: 'SNS 카드뉴스',
        desc: '정방형 슬라이드 흐름, 글자 밀도 진단, 게시용 캡션 팩 내보내기.',
      },
      {
        id: 'animation' as FrameieaFormatId,
        badge: '4:3',
        title: '애니메이션 콘티',
        desc: '클래식 4:3 비율, 실시간 애니매틱 재생, 구도 스탬프 지원.',
      },
    ],
    aiBadge: 'AI 영상 · 이미지 핸드오프',
    aiHeading: '모든 컷에 일관된 AI 프롬프트.',
    aiSub:
      '스타일 가이드와 캐릭터 설정을 한 번만 적어두세요. Midjourney, Kling, Runway, Veo, ComfyUI에 바로 붙여넣을 수 있는 컷별 프롬프트를 자동 조합합니다.',
    aiBullets: [
      '공통 화풍·장르·네거티브 프롬프트·연속성 노트 일괄 반영',
      '등장인물 외형 앵커를 해당 컷 프롬프트에 자동 주입',
      '전체 컷 클립보드 복사 및 배치 파일 원클릭 저장',
    ],
    ctaHeading: '제한 없이 무료. 완전한 오픈소스.',
    ctaSub:
      '결제 벽도, 워터마크도, 회원가입도 없습니다. 지금 바로 스튜디오를 열고 1초 만에 다음 스토리를 시작해보세요.',
    footerTagline: 'Story First, Drawing Optional. MIT 오픈소스.',
    footerLinks: {
      github: 'GitHub',
      philosophy: '디자인 철학',
      issues: '이슈 제보',
      license: 'MIT 라이선스',
    },
    previewTabs: {
      board: { label: 'Board', caption: '카드 드래그로 컷 순서를 정리하고 대사를 빠르게 편집합니다.' },
      canvas: { label: 'Canvas', caption: '씬을 자유롭게 배치하고 화살표로 스토리 흐름을 연결합니다.' },
      scroll: { label: 'Scroll', caption: '모바일 웹툰 폭과 분할 경계선 경고를 바로 확인합니다.' },
    },
  },
} as const

const FORMAT_ICONS: Record<FrameieaFormatId, typeof Film> = {
  webtoon: ScrollText,
  film: Film,
  shorts: Smartphone,
  sns: Square,
  animation: Tv,
}

function FrameieaLogoMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="landing-g6" x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <path
        d="M12 46V18C12 14.6863 14.6863 12 18 12H48"
        stroke="url(#landing-g6)"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 30H46C49.3137 30 52 32.6863 52 36V46C52 49.3137 49.3137 52 46 52H26"
        stroke="#3B82F6"
        strokeOpacity="0.4"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="24" y="26" width="22" height="10" rx="5" fill="#7DD3FC" />
      <circle cx="29" cy="48" r="5" fill="#2563EB" />
    </svg>
  )
}

export function LandingPage({ lang, onToggleLang, onLaunchStudio }: LandingPageProps) {
  const c = lang === 'ko' ? COPY.ko : COPY.en
  const [previewTab, setPreviewTab] = useState<PreviewTab>('board')

  const launch = (placement: string, options?: LaunchOptions) => {
    trackEvent('landing_launch_studio', {
      placement,
      ...(options?.format ? { format: options.format } : {}),
      ...(options?.mode ? { mode: options.mode } : {}),
    })
    onLaunchStudio(options)
  }

  return (
    <div className="min-h-screen bg-[#09090d] text-zinc-100 selection:bg-sky-500/30 selection:text-sky-200">
      {/* Ambient Obsidian-style radial spotlight */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[640px] overflow-hidden">
        <div className="absolute left-1/2 top-[-180px] h-[520px] w-[880px] -translate-x-1/2 rounded-full bg-gradient-to-b from-blue-600/20 via-indigo-600/12 to-transparent blur-[120px]" />
      </div>

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#09090d]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <a
            href="#top"
            className="flex items-center gap-2.5 font-semibold tracking-tight text-white"
          >
            <FrameieaLogoMark className="h-7 w-7" />
            <span className="text-base font-bold tracking-tight">Frameiea</span>
          </a>

          <nav className="hidden items-center gap-7 text-sm text-zinc-400 md:flex">
            <a href="#features" className="transition hover:text-white">
              {c.navFeatures}
            </a>
            <a href="#formats" className="transition hover:text-white">
              {c.navFormats}
            </a>
            <a href="#ai-pipeline" className="transition hover:text-white">
              {c.navAi}
            </a>
            <a
              href={SITE_CONFIG.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-white"
            >
              {c.navOpenSource}
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLang}
              className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
            >
              {lang === 'ko' ? 'EN' : '한국어'}
            </button>

            <a
              href={SITE_CONFIG.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent('github_star_click', { placement: 'landing_nav' })}
              className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-amber-400/50 hover:bg-amber-400/10 hover:text-amber-200 sm:inline-flex"
            >
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {c.starCta}
            </a>

            <button
              type="button"
              onClick={() => launch('nav')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:from-sky-400 hover:to-blue-500"
            >
              {c.launchCta}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10">
        {/* Hero */}
        <section className="mx-auto max-w-5xl px-4 pb-16 pt-20 text-center sm:px-6 sm:pt-28">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-500/10 px-3.5 py-1 text-xs font-medium text-sky-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{c.heroBadge}</span>
          </div>

          <h1 className="mx-auto max-w-4xl text-4xl font-bold tracking-tight text-white sm:text-6xl lg:text-7xl lg:leading-[1.06]">
            {c.heroTitle1}
            <br />
            <span className="bg-gradient-to-r from-sky-300 via-blue-400 to-indigo-400 bg-clip-text text-transparent">
              {c.heroTitle2}
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            {c.heroSub}
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              data-testid="landing-launch-studio"
              onClick={() => launch('hero')}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-xl shadow-blue-600/30 transition hover:scale-[1.01] hover:from-sky-400 hover:to-blue-500 active:scale-[0.99]"
            >
              {c.heroPrimary}
              <ArrowRight className="h-4 w-4" />
            </button>

            <a
              href={SITE_CONFIG.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent('github_star_click', { placement: 'landing_hero' })}
              className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-6 py-3.5 text-sm font-semibold text-zinc-200 transition hover:border-amber-400/50 hover:bg-white/[0.08] hover:text-white"
            >
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              {c.starCta}
            </a>
          </div>

          <p className="mt-5 text-xs text-zinc-500">{c.heroMicro}</p>
        </section>

        {/* Obsidian-style Floating Product Window */}
        <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
          <div className="relative rounded-2xl border border-white/10 bg-[#111118] p-2 shadow-[0_30px_120px_-20px_rgba(37,99,235,0.32)] sm:p-3">
            {/* Window Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-3 pb-3 pt-1">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
              </div>

              <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-black/40 p-1">
                {(
                  [
                    { id: 'board', icon: LayoutGrid },
                    { id: 'canvas', icon: Network },
                    { id: 'scroll', icon: ScrollText },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon
                  const active = previewTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPreviewTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition ${
                        active
                          ? 'bg-white/12 text-white shadow-sm'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {c.previewTabs[tab.id].label}
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                onClick={() => launch('preview_window', { mode: previewTab })}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 transition hover:text-sky-300"
              >
                {c.tryViewLive}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Screenshot Frame */}
            <div className="relative mt-2 overflow-hidden rounded-xl border border-white/[0.06] bg-zinc-950">
              <img
                src={`./previews/${previewTab}.png`}
                alt={`Frameiea ${previewTab} mode preview`}
                className="block w-full object-cover"
              />
            </div>

            <p className="mt-3 text-center text-xs text-zinc-400">
              {c.previewTabs[previewTab].caption}
            </p>
          </div>
        </section>

        {/* Obsidian-style Local-First Pillars */}
        <section id="features" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {c.pillarsHeading}
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-zinc-400 sm:text-base">
              {c.pillarsSub}
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
            {[HardDrive, Layers, Download].map((Icon, idx) => {
              const item = c.pillars[idx]
              return (
                <div
                  key={item.title}
                  className="group rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6 transition hover:border-sky-400/35 hover:bg-white/[0.04]"
                >
                  <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/20 bg-sky-500/10 text-sky-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-lg font-semibold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">{item.desc}</p>
                </div>
              )
            })}
          </div>
        </section>

        {/* 5 Formats Bento Grid */}
        <section id="formats" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {c.formatsHeading}
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-zinc-400 sm:text-base">
              {c.formatsSub}
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {c.formatCards.map((fmt) => {
              const Icon = FORMAT_ICONS[fmt.id]
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => launch('format_card', { format: fmt.id })}
                  className="group flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 text-left transition hover:-translate-y-0.5 hover:border-sky-400/45 hover:bg-sky-500/[0.06]"
                >
                  <div>
                    <div className="mb-4 flex items-center justify-between">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-sky-400 transition group-hover:border-sky-400/30 group-hover:bg-sky-500/15">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-300">
                        {fmt.badge}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-white">{fmt.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{fmt.desc}</p>
                  </div>
                  <div className="mt-4 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 opacity-80 transition group-hover:opacity-100">
                    {c.launchCta}
                    <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
                  </div>
                </button>
              )
            })}
          </div>
        </section>

        {/* AI Video & Creator Pipeline Split Card */}
        <section id="ai-pipeline" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="grid grid-cols-1 items-center gap-8 rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.04] via-white/[0.02] to-sky-500/[0.04] p-7 sm:p-10 lg:grid-cols-2">
            <div>
              <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
                <Wand2 className="h-3.5 w-3.5" />
                <span>{c.aiBadge}</span>
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {c.aiHeading}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-zinc-400 sm:text-base">{c.aiSub}</p>

              <ul className="mt-6 space-y-2.5 text-sm text-zinc-300">
                {c.aiBullets.map((b) => (
                  <li key={b} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0b0b11] p-5 font-mono text-xs leading-relaxed text-zinc-300 shadow-2xl">
              <div className="mb-3 flex items-center justify-between border-b border-white/[0.07] pb-2.5 text-[11px] text-zinc-500">
                <span className="flex items-center gap-1.5 text-sky-400">
                  <Code2 className="h-3.5 w-3.5" />
                  kling_veo_handoff.txt
                </span>
                <span>Style Bible + 3 Cuts</span>
              </div>
              <pre className="overflow-x-auto whitespace-pre-wrap text-[11px] text-zinc-300">
{`[STYLE BIBLE]
Neo-noir rain, cyan/amber rim light, 35mm anamorphic

[CUT 01 · EWS · 2.0s]
Rain-soaked alley at dawn, detective under black umbrella.
Camera: slow push-in · Ratio: 9:16

[CUT 02 · CU · 1.5s]
Raindrops glistening on cold eyes, neon reflections.
Continuity: dark trench coat, silver lapel pin`}
              </pre>
            </div>
          </div>
        </section>

        {/* Bottom Obsidian-style Open Source CTA */}
        <section className="mx-auto max-w-4xl px-4 pb-24 pt-10 text-center sm:px-6">
          <div className="relative overflow-hidden rounded-3xl border border-sky-400/25 bg-gradient-to-b from-sky-500/12 via-blue-600/8 to-white/[0.02] px-6 py-14 sm:px-12">
            <div className="mb-4 inline-flex items-center justify-center rounded-2xl border border-sky-400/25 bg-sky-500/10 p-3 text-sky-300">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {c.ctaHeading}
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">
              {c.ctaSub}
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => launch('bottom_cta')}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-xl shadow-blue-600/30 transition hover:from-sky-400 hover:to-blue-500"
              >
                {c.heroPrimary}
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href={SITE_CONFIG.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent('github_star_click', { placement: 'landing_bottom' })}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-6 py-3 text-sm font-semibold text-zinc-200 transition hover:border-amber-400/50 hover:bg-white/[0.1] hover:text-white"
              >
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                {c.starCta}
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/[0.06] py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-zinc-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2.5">
            <FrameieaLogoMark className="h-5 w-5" />
            <span>{c.footerTagline}</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a
              href={SITE_CONFIG.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-zinc-200"
            >
              {c.footerLinks.github}
            </a>
            <a
              href={SITE_CONFIG.philosophyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-zinc-200"
            >
              {c.footerLinks.philosophy}
            </a>
            <a
              href={SITE_CONFIG.issuesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-zinc-200"
            >
              {c.footerLinks.issues}
            </a>
            <a
              href={SITE_CONFIG.licenseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-zinc-200"
            >
              {c.footerLinks.license}
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
