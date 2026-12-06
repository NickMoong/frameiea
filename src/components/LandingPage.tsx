import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronDown,
  Download,
  Film,
  Globe,
  LayoutGrid,
  Network,
  PenLine,
  ScrollText,
  Smartphone,
  Sparkles,
  Square,
  Star,
  Tv,
} from 'lucide-react'
import { trackEvent } from '@/adapters/analytics'
import { SITE_CONFIG } from '@/config/site'
import { SUPPORTED_LANGS, type Lang } from '@/i18n'
import type { FrameieaFormatId } from '@/types/storyboard'

export interface LaunchOptions {
  format?: FrameieaFormatId
  mode?: 'canvas' | 'board' | 'scroll'
}

interface LandingPageProps {
  lang: Lang
  onSelectLang: (lang: Lang) => void
  onLaunchStudio: (options?: LaunchOptions) => void
}

type PreviewTab = 'board' | 'canvas' | 'scroll'

interface LandingCopy {
  navHow: string
  navFormats: string
  navGithub: string
  startCta: string
  starCta: string
  heroTitle1: string
  heroTitle2: string
  heroSub: string
  heroPrimary: string
  heroMicro: string
  tryViewLive: string
  stepsHeading: string
  stepsSub: string
  steps: { num: string; title: string; desc: string }[]
  formatsHeading: string
  formatsSub: string
  formatCards: { id: FrameieaFormatId; badge: string; title: string; desc: string }[]
  ctaHeading: string
  ctaSub: string
  footerTagline: string
  footerLinks: { github: string; philosophy: string; issues: string; license: string }
  previewTabs: Record<PreviewTab, { label: string; caption: string }>
}

const COPY: Record<Lang, LandingCopy> = {
  en: {
    navHow: 'How it works',
    navFormats: 'Formats',
    navGithub: 'GitHub',
    startCta: 'Start Free',
    starCta: 'Star',
    heroTitle1: 'Story first.',
    heroTitle2: 'Drawing optional.',
    heroSub:
      'Turn any idea or script into a clean storyboard, webtoon, or short video plan — right in your browser.',
    heroPrimary: 'Start for Free',
    heroMicro: 'No sign-up · Free forever · Saved privately on your device',
    tryViewLive: 'Try this view',
    stepsHeading: 'From idea to ready-to-share in 3 simple steps.',
    stepsSub: 'No complicated setup. Just open the studio and start creating.',
    steps: [
      {
        num: '01',
        title: 'Write or paste your story',
        desc: 'Type scenes or paste a script. Dialogue, narration, and sound effects are organized into neat cuts automatically.',
      },
      {
        num: '02',
        title: 'Arrange scenes your way',
        desc: 'Drop in images, quick framing stamps, or simple sketches. Switch anytime between Board, Canvas, and Webtoon Scroll.',
      },
      {
        num: '03',
        title: 'Export in one click',
        desc: 'Download sliced Webtoon PNGs, PDFs, subtitles (.srt), shotlists, or consistent prompts for AI video tools.',
      },
    ],
    formatsHeading: 'Pick a format and start right away.',
    formatsSub: 'Switch formats anytime without redoing your work. Click a card to open the studio.',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: 'Webtoon', desc: 'Mobile scroll preview & clean vertical PNG slices.' },
      { id: 'film', badge: '16:9', title: 'Video & Film', desc: 'Widescreen scenes, timing, and shotlists.' },
      { id: 'shorts', badge: '9:16', title: 'Shorts & Reels', desc: '3-second hook, 60s length & button-area guides.' },
      { id: 'sns', badge: '1:1', title: 'SNS Cards', desc: 'Square slide flow & ready-to-post captions.' },
      { id: 'animation', badge: '4:3', title: 'Animation', desc: 'Classic storyboard ratio with live playback.' },
    ],
    ctaHeading: 'Private, free, and open source.',
    ctaSub: 'No accounts, no paywalls, no watermarks. Your stories stay safely on your device.',
    footerTagline: 'Frameiea — Story First, Drawing Optional.',
    footerLinks: { github: 'GitHub', philosophy: 'Philosophy', issues: 'Feedback', license: 'MIT License' },
    previewTabs: {
      board: { label: 'Board', caption: 'Organize cuts like cards and edit dialogue in seconds.' },
      canvas: { label: 'Canvas', caption: 'Lay out scenes freely and connect your story flow.' },
      scroll: { label: 'Scroll', caption: 'Preview your webtoon vertically just like on a phone.' },
    },
  },
  ko: {
    navHow: '사용 방법',
    navFormats: '포맷',
    navGithub: 'GitHub',
    startCta: '무료로 시작',
    starCta: 'Star',
    heroTitle1: '스토리를 먼저.',
    heroTitle2: '그림은 그다음.',
    heroSub:
      '그림을 못 그려도 괜찮습니다. 브라우저에서 바로 웹툰·쇼츠·영상 스토리보드를 쉽고 빠르게 만들어보세요.',
    heroPrimary: '무료로 바로 시작하기',
    heroMicro: '회원가입 없음 · 100% 무료 · 내 기기에 안전하게 저장',
    tryViewLive: '이 화면으로 열기',
    stepsHeading: '아이디어에서 완성까지, 딱 3단계.',
    stepsSub: '복잡한 설치나 학습 없이 열자마자 바로 시작할 수 있습니다.',
    steps: [
      {
        num: '01',
        title: '이야기나 대본 쓰기',
        desc: '대본이나 소설을 붙여넣기만 하세요. 대사·나레이션·효과음이 깔끔한 컷과 말풍선으로 자동 정리됩니다.',
      },
      {
        num: '02',
        title: '편한 화면으로 연출하기',
        desc: '이미지 붙여넣기, 구도 스탬프, 가벼운 스케치로 장면을 채우고 Board · Canvas · 세로 스크롤로 미리 보세요.',
      },
      {
        num: '03',
        title: '원클릭으로 내보내기',
        desc: '웹툰 분할 PNG, PDF, 자막(.srt), 샷리스트, AI 영상용 프롬프트까지 클릭 한 번으로 저장합니다.',
      },
    ],
    formatsHeading: '원하는 포맷을 눌러 바로 시작하세요.',
    formatsSub: '한 번 쓴 스토리를 언제든 다른 포맷으로 바꿀 수 있습니다.',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: '웹툰', desc: '모바일 세로 미리보기 & 컷 잘림 자동 확인.' },
      { id: 'film', badge: '16:9', title: '영상 / 유튜브', desc: '와이드 화면 비율과 장면별 시간·샷리스트.' },
      { id: 'shorts', badge: '9:16', title: '쇼츠 / 릴스', desc: '3초 훅, 60초 길이, 버튼 가림 영역 자동 안내.' },
      { id: 'sns', badge: '1:1', title: 'SNS 카드뉴스', desc: '정방형 슬라이드 정리 & 게시용 문구 저장.' },
      { id: 'animation', badge: '4:3', title: '애니메이션', desc: '클래식 콘티 비율과 영상처럼 흐름 미리보기.' },
    ],
    ctaHeading: '로그인 없이 무료, 내 기기에 안전하게.',
    ctaSub: '결제 유도도 워터마크도 없습니다. 지금 바로 스튜디오를 열어 첫 컷을 만들어보세요.',
    footerTagline: 'Frameiea — 그림이 아닌, 이야기가 먼저입니다.',
    footerLinks: { github: 'GitHub', philosophy: '만든 이유', issues: '의견 보내기', license: 'MIT 라이선스' },
    previewTabs: {
      board: { label: 'Board', caption: '카드처럼 컷 순서를 옮기고 대사를 빠르게 정리합니다.' },
      canvas: { label: 'Canvas', caption: '장면을 자유롭게 배치하고 이야기 흐름을 한눈에 봅니다.' },
      scroll: { label: 'Scroll', caption: '스마트폰에서 보는 것처럼 웹툰 세로 흐름을 미리 봅니다.' },
    },
  },
  ja: {
    navHow: '使い方',
    navFormats: 'フォーマット',
    navGithub: 'GitHub',
    startCta: '無料で始める',
    starCta: 'Star',
    heroTitle1: 'まず物語を。',
    heroTitle2: '絵はあとから。',
    heroSub:
      '絵が描けなくても大丈夫。ブラウザだけでWebtoon・ショート動画・映像の絵コンテを直感的に作れます。',
    heroPrimary: '無料で今すぐ始める',
    heroMicro: '登録不要 · 完全無料 · 端末内に安全保存',
    tryViewLive: 'この画面で開く',
    stepsHeading: 'アイデアから書き出しまで、たった3ステップ。',
    stepsSub: 'インストール不要。開いた瞬間からすぐに制作を始められます。',
    steps: [
      {
        num: '01',
        title: '脚本や物語を書く',
        desc: '文章や台本を貼り付けるだけ。セリフ・ナレーション・効果音が自動でカットと吹き出しに整理されます。',
      },
      {
        num: '02',
        title: '好きなビューで演出する',
        desc: '画像貼り付けや構図スタンプで直感的に配置。ボード・キャンバス・縦スクロールをいつでも切替できます。',
      },
      {
        num: '03',
        title: 'ワンクリックで書き出し',
        desc: 'Webtoon分割PNG、PDF、字幕(.srt)、ショットリスト、AI動画プロンプトまで一括で出力できます。',
      },
    ],
    formatsHeading: 'フォーマットを選んで今すぐ開始。',
    formatsSub: '作った物語はいつでも別フォーマットへ切り替えられます。',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: 'Webtoon', desc: 'スマホ縦読みプレビュー＆分割ライン確認。' },
      { id: 'film', badge: '16:9', title: '映像 / 映画', desc: 'ワイド比率・タイムコード・ショットリスト。' },
      { id: 'shorts', badge: '9:16', title: 'ショート動画', desc: '冒頭3秒フック・60秒尺・UI安全領域ガイド。' },
      { id: 'sns', badge: '1:1', title: 'SNSスライド', desc: '正方形スライド構成＆投稿テキスト出力。' },
      { id: 'animation', badge: '4:3', title: 'アニメコンテ', desc: '定番4:3比率とリアルタイム再生プレビュー。' },
    ],
    ctaHeading: '登録なし・制限なしのオープンソース。',
    ctaSub: '透かしも課金壁もありません。あなたの作品はあなたの端末だけに保存されます。',
    footerTagline: 'Frameiea — 物語ファースト、作画はオプション。',
    footerLinks: { github: 'GitHub', philosophy: '設計思想', issues: 'フィードバック', license: 'MITライセンス' },
    previewTabs: {
      board: { label: 'ボード', caption: 'カード感覚でカットを並べ替え、セリフを素早く編集。' },
      canvas: { label: 'キャンバス', caption: 'シーンを自由に配置して、物語の流れを俯瞰できます。' },
      scroll: { label: '縦スクロール', caption: 'スマホでのWebtoon表示と分割位置をその場で確認。' },
    },
  },
  zh: {
    navHow: '使用步骤',
    navFormats: '格式',
    navGithub: 'GitHub',
    startCta: '免费开始',
    starCta: 'Star',
    heroTitle1: '故事先行。',
    heroTitle2: '不会画画也能做。',
    heroSub:
      '无需安装，无需注册。直接在浏览器里把灵感和剧本变成清晰的分镜、条漫或短视频脚本。',
    heroPrimary: '立即免费开始',
    heroMicro: '免登录 · 永久免费 · 本地安全保存',
    tryViewLive: '打开此视图',
    stepsHeading: '从灵感到成品，只需简单 3 步。',
    stepsSub: '没有复杂设置，打开网页就能开始创作。',
    steps: [
      {
        num: '01',
        title: '输入或粘贴剧本',
        desc: '粘贴小说或脚本，对白、旁白和音效会自动拆分成清晰的分镜格与对话气泡。',
      },
      {
        num: '02',
        title: '自由编排画面',
        desc: '粘贴参考图、使用构图印章或简单草图，在看板、画布与条漫长图之间随时切换预览。',
      },
      {
        num: '03',
        title: '一键导出成品',
        desc: '支持导出条漫切片 PNG、PDF、字幕 (.srt)、分镜表以及风格一致的 AI 视频提示词。',
      },
    ],
    formatsHeading: '选一个格式，马上开做。',
    formatsSub: '同一个故事可随时切换格式，点击卡片直接进入工作室。',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: '条漫 / 漫画', desc: '手机竖屏预览与切片防裁切提醒。' },
      { id: 'film', badge: '16:9', title: '视频 / 电影', desc: '宽屏分镜表、累计时长与镜头节奏检查。' },
      { id: 'shorts', badge: '9:16', title: '短视频 / Reels', desc: '3 秒黄金开头、60 秒时长与遮挡区提示。' },
      { id: 'sns', badge: '1:1', title: '社媒图文', desc: '方形多图排布与配文一键打包。' },
      { id: 'animation', badge: '4:3', title: '动画分镜', desc: '经典 4:3 画幅与动态节奏预览。' },
    ],
    ctaHeading: '完全免费，隐私本地保存。',
    ctaSub: '无账号限制，无水印，无付费墙。所有作品都安全留在你的设备里。',
    footerTagline: 'Frameiea — 故事优先，绘画可选。',
    footerLinks: { github: 'GitHub', philosophy: '设计理念', issues: '问题反馈', license: 'MIT 协议' },
    previewTabs: {
      board: { label: '看板', caption: '像整理卡片一样拖拽排序，快速修改台词。' },
      canvas: { label: '画布', caption: '自由摆放场景节点，理清整体故事脉络。' },
      scroll: { label: '长图预览', caption: '实时查看手机端条漫阅读体验与裁切线。' },
    },
  },
  es: {
    navHow: 'Cómo funciona',
    navFormats: 'Formatos',
    navGithub: 'GitHub',
    startCta: 'Empezar gratis',
    starCta: 'Star',
    heroTitle1: 'Primero la historia.',
    heroTitle2: 'Dibujar es opcional.',
    heroSub:
      'Convierte cualquier idea o guion en un storyboard, webtoon o plan de video corto — directo en tu navegador.',
    heroPrimary: 'Empezar gratis ahora',
    heroMicro: 'Sin registro · Gratis para siempre · Guardado en tu dispositivo',
    tryViewLive: 'Abrir esta vista',
    stepsHeading: 'De idea a listo para exportar en 3 pasos.',
    stepsSub: 'Sin instalaciones ni configuraciones complicadas. Abre y crea.',
    steps: [
      {
        num: '01',
        title: 'Escribe o pega tu guion',
        desc: 'Pega tu historia o diálogo. Frameiea separa escenas, narración y efectos en viñetas limpias automáticamente.',
      },
      {
        num: '02',
        title: 'Organiza a tu ritmo',
        desc: 'Agrega imágenes de referencia, sellos de encuadre o bocetos simples. Cambia entre Tablero, Lienzo y Scroll.',
      },
      {
        num: '03',
        title: 'Exporta en un clic',
        desc: 'Descarga PNGs cortados para webtoon, PDF, subtítulos (.srt), listas de planos o prompts para video IA.',
      },
    ],
    formatsHeading: 'Elige un formato y empieza ya.',
    formatsSub: 'Cambia de formato cuando quieras sin rehacer tu trabajo.',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: 'Webtoon', desc: 'Vista vertical móvil y cortes PNG limpios.' },
      { id: 'film', badge: '16:9', title: 'Video y Cine', desc: 'Escenas panorámicas, tiempos y lista de planos.' },
      { id: 'shorts', badge: '9:16', title: 'Shorts y Reels', desc: 'Gancho de 3s, límite de 60s y zonas seguras.' },
      { id: 'sns', badge: '1:1', title: 'Carrusel SNS', desc: 'Diapositivas cuadradas y textos listos.' },
      { id: 'animation', badge: '4:3', title: 'Animación', desc: 'Proporción clásica con reproducción en vivo.' },
    ],
    ctaHeading: 'Privado, gratis y de código abierto.',
    ctaSub: 'Sin cuentas, sin marcas de agua y sin límites. Tus historias se quedan en tu dispositivo.',
    footerTagline: 'Frameiea — Primero la historia, dibujar es opcional.',
    footerLinks: { github: 'GitHub', philosophy: 'Filosofía', issues: 'Comentarios', license: 'Licencia MIT' },
    previewTabs: {
      board: { label: 'Tablero', caption: 'Ordena escenas como tarjetas y edita diálogos al instante.' },
      canvas: { label: 'Lienzo', caption: 'Distribuye escenas libremente y conecta el flujo narrativo.' },
      scroll: { label: 'Scroll', caption: 'Previsualiza tu webtoon en vertical como en el teléfono.' },
    },
  },
}

const FORMAT_ICONS: Record<FrameieaFormatId, typeof Film> = {
  webtoon: ScrollText,
  film: Film,
  shorts: Smartphone,
  sns: Square,
  animation: Tv,
}

const STEP_ICONS = [PenLine, LayoutGrid, Download] as const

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

export function LandingPage({ lang, onSelectLang, onLaunchStudio }: LandingPageProps) {
  const c = COPY[lang] ?? COPY.en
  const activeLangMeta = SUPPORTED_LANGS.find((item) => item.code === lang) ?? SUPPORTED_LANGS[0]
  const [previewTab, setPreviewTab] = useState<PreviewTab>('board')
  const [langMenuOpen, setLangMenuOpen] = useState(false)
  const langMenuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!langMenuOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLangMenuOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [langMenuOpen])

  const launch = (placement: string, options?: LaunchOptions) => {
    trackEvent('landing_launch_studio', {
      placement,
      lang,
      ...(options?.format ? { format: options.format } : {}),
      ...(options?.mode ? { mode: options.mode } : {}),
    })
    onLaunchStudio(options)
  }

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-zinc-100 selection:bg-sky-500/30 selection:text-sky-200">
      {/* Subtle Obsidian-inspired ambient glow */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[560px] overflow-hidden">
        <div className="absolute left-1/2 top-[-200px] h-[480px] w-[820px] -translate-x-1/2 rounded-full bg-gradient-to-b from-blue-600/18 via-sky-500/10 to-transparent blur-[120px]" />
      </div>

      {/* Minimal Sticky Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#0a0a0f]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5 text-white">
            <FrameieaLogoMark className="h-7 w-7" />
            <span className="text-base font-bold tracking-tight">Frameiea</span>
          </a>

          <nav className="hidden items-center gap-7 text-sm text-zinc-400 md:flex">
            <a href="#how-it-works" className="transition hover:text-white">
              {c.navHow}
            </a>
            <a href="#formats" className="transition hover:text-white">
              {c.navFormats}
            </a>
            <a
              href={SITE_CONFIG.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent('github_star_click', { placement: 'landing_nav' })}
              className="transition hover:text-white"
            >
              {c.navGithub}
            </a>
          </nav>

          <div className="flex items-center gap-2">
            {/* Multi-language Dropdown */}
            <div ref={langMenuRef} className="relative">
              <button
                type="button"
                data-testid="landing-lang-switcher"
                onClick={() => setLangMenuOpen((v) => !v)}
                aria-expanded={langMenuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.07]"
              >
                <Globe className="h-3.5 w-3.5 text-sky-400" />
                <span>{activeLangMeta.nativeLabel}</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>

              {langMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-50 mt-2 w-40 rounded-xl border border-white/10 bg-[#13131b] p-1 shadow-2xl"
                >
                  {SUPPORTED_LANGS.map((item) => {
                    const selected = item.code === lang
                    return (
                      <button
                        key={item.code}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        onClick={() => {
                          onSelectLang(item.code)
                          setLangMenuOpen(false)
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                          selected
                            ? 'bg-sky-500/15 font-semibold text-sky-300'
                            : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                        }`}
                      >
                        <span>{item.nativeLabel}</span>
                        <span className="font-mono text-[10px] opacity-60">{item.shortLabel}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => launch('nav')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400"
            >
              {c.startCta}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10">
        {/* Clean Centered Hero */}
        <section className="mx-auto max-w-4xl px-4 pb-14 pt-20 text-center sm:px-6 sm:pt-28">
          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-6xl lg:text-[68px] lg:leading-[1.06]">
            {c.heroTitle1}
            <br />
            <span className="bg-gradient-to-r from-sky-300 via-blue-400 to-indigo-400 bg-clip-text text-transparent">
              {c.heroTitle2}
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            {c.heroSub}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              data-testid="landing-launch-studio"
              onClick={() => launch('hero')}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-6 py-3.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
            >
              {c.heroPrimary}
              <ArrowRight className="h-4 w-4" />
            </button>

            <a
              href={SITE_CONFIG.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent('github_star_click', { placement: 'landing_hero' })}
              className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/[0.03] px-5 py-3.5 text-sm font-medium text-zinc-200 transition hover:border-white/25 hover:bg-white/[0.07] hover:text-white"
            >
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              GitHub {c.starCta}
            </a>
          </div>

          <p className="mt-5 text-xs text-zinc-500">{c.heroMicro}</p>
        </section>

        {/* Localized Floating Studio Preview Window */}
        <section className="mx-auto max-w-5xl px-4 pb-24 sm:px-6">
          <div className="rounded-2xl border border-white/10 bg-[#12121a] p-2 shadow-[0_28px_100px_-24px_rgba(56,189,248,0.22)] sm:p-3">
            <div className="flex flex-wrap items-center justify-between gap-3 px-2 pb-2.5 pt-1">
              <div className="flex items-center gap-1 rounded-xl bg-black/40 p-1">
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
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        active
                          ? 'bg-white/12 text-white'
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

            <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-zinc-950">
              <img
                key={`${lang}-${previewTab}`}
                data-testid="landing-preview-image"
                src={`./previews/${lang}/${previewTab}.png`}
                alt={`Frameiea ${previewTab} preview (${activeLangMeta.nativeLabel})`}
                className="block w-full object-cover"
              />
            </div>

            <p className="mt-3 text-center text-xs text-zinc-400">
              {c.previewTabs[previewTab].caption}
            </p>
          </div>
        </section>

        {/* Simple 3-Step Workflow */}
        <section id="how-it-works" className="mx-auto max-w-5xl px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-xl text-center">
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {c.stepsHeading}
            </h2>
            <p className="mt-3 text-sm text-zinc-400 sm:text-base">{c.stepsSub}</p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
            {c.steps.map((step, idx) => {
              const Icon = STEP_ICONS[idx]
              return (
                <div
                  key={step.num}
                  className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-6 transition hover:border-white/15 hover:bg-white/[0.035]"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/10 text-sky-400">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-xs font-semibold text-zinc-500">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-white">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">{step.desc}</p>
                </div>
              )
            })}
          </div>
        </section>

        {/* 5 Formats Quick-Start */}
        <section id="formats" className="mx-auto max-w-5xl px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-xl text-center">
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {c.formatsHeading}
            </h2>
            <p className="mt-3 text-sm text-zinc-400 sm:text-base">{c.formatsSub}</p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {c.formatCards.map((fmt) => {
              const Icon = FORMAT_ICONS[fmt.id]
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => launch('format_card', { format: fmt.id })}
                  className="group flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 text-left transition hover:-translate-y-0.5 hover:border-sky-400/40 hover:bg-sky-500/[0.05]"
                >
                  <div>
                    <div className="mb-3.5 flex items-center justify-between">
                      <Icon className="h-4 w-4 text-sky-400" />
                      <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                        {fmt.badge}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-white">{fmt.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{fmt.desc}</p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 opacity-75 transition group-hover:opacity-100">
                    {c.startCta}
                    <ArrowRight className="h-3 w-3" />
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Clean Bottom CTA */}
        <section className="mx-auto max-w-3xl px-4 pb-24 pt-12 text-center sm:px-6">
          <div className="rounded-3xl border border-white/10 bg-gradient-to-b from-sky-500/10 to-white/[0.02] px-6 py-14 sm:px-10">
            <Sparkles className="mx-auto mb-4 h-6 w-6 text-sky-400" />
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {c.ctaHeading}
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-zinc-400 sm:text-base">
              {c.ctaSub}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => launch('bottom_cta')}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-6 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-sky-400"
              >
                {c.heroPrimary}
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href={SITE_CONFIG.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent('github_star_click', { placement: 'landing_bottom' })}
                className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-5 py-3 text-sm font-medium text-zinc-200 transition hover:border-white/25 hover:text-white"
              >
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                GitHub {c.starCta}
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 border-t border-white/[0.06] py-8">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 px-4 text-xs text-zinc-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <FrameieaLogoMark className="h-5 w-5" />
            <span>{c.footerTagline}</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href={SITE_CONFIG.repoUrl} target="_blank" rel="noopener noreferrer" className="transition hover:text-zinc-200">
              {c.footerLinks.github}
            </a>
            <a href={SITE_CONFIG.philosophyUrl} target="_blank" rel="noopener noreferrer" className="transition hover:text-zinc-200">
              {c.footerLinks.philosophy}
            </a>
            <a href={SITE_CONFIG.issuesUrl} target="_blank" rel="noopener noreferrer" className="transition hover:text-zinc-200">
              {c.footerLinks.issues}
            </a>
            <a href={SITE_CONFIG.licenseUrl} target="_blank" rel="noopener noreferrer" className="transition hover:text-zinc-200">
              {c.footerLinks.license}
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
