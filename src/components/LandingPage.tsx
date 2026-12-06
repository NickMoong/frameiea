import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronDown,
  Globe,
  LayoutGrid,
  Network,
  ScrollText,
  Star,
} from 'lucide-react'
import { trackEvent } from '@/adapters/analytics'
import { SITE_CONFIG } from '@/config/site'
import { STARTER_TEMPLATES, type StarterTemplateId } from '@/core/templates'
import { SUPPORTED_LANGS, type Lang } from '@/i18n'
import type { FrameieaFormatId } from '@/types/storyboard'

export interface LaunchOptions {
  format?: FrameieaFormatId
  mode?: 'canvas' | 'board' | 'scroll'
  template?: StarterTemplateId
}

interface LandingPageProps {
  lang: Lang
  onSelectLang: (lang: Lang) => void
  onLaunchStudio: (options?: LaunchOptions) => void
}

type PreviewTab = 'board' | 'canvas' | 'scroll'

interface LandingCopy {
  metaTag: string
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
  stepsLabel: string
  stepsHeading: string
  steps: { num: string; title: string; desc: string }[]
  formatsLabel: string
  formatsHeading: string
  formatsSub: string
  formatCards: { id: FrameieaFormatId; badge: string; title: string; desc: string }[]
  ctaHeading: string
  ctaSub: string
  footerTagline: string
  footerGuidesLabel: string
  footerGuides: { label: string; href: string }[]
  footerLinks: { github: string; philosophy: string; issues: string; license: string; links: string }
  previewTabs: Record<PreviewTab, { label: string; caption: string }>
}

const COPY: Record<Lang, LandingCopy> = {
  en: {
    metaTag: "DIRECTOR'S DESK · STORYBOARD, WEBTOON & AI VIDEO HUB · MIT",
    navHow: 'Workflow',
    navFormats: 'Formats',
    navGithub: 'GitHub',
    startCta: 'Open Studio',
    starCta: 'Star',
    heroTitle1: 'Story first.',
    heroTitle2: 'Drawing optional.',
    heroSub:
      'Block scenes, verify pacing with TTS/BGM animatics before burning AI video credits, capture Runway/Veo/Kling takes into a local board via MCP, and export to Webtoon or DaVinci/Premiere — no login.',
    heroPrimary: 'Open Frameiea Studio',
    heroMicro: 'No account · Local folder & AUF v3 · Pairs with Claude & Runway MCP',
    tryViewLive: 'Open this view',
    stepsLabel: 'WORKFLOW',
    stepsHeading: 'Block the rhythm first. Render and finish anywhere.',
    steps: [
      {
        num: '01',
        title: 'Write or paste your story',
        desc: 'Paste a script or rough outline. Dialogue, narration, and SFX split into structured cuts, timing beats, and speech bubbles automatically.',
      },
      {
        num: '02',
        title: 'Test pacing before rendering',
        desc: 'Use stamps, references, or rough sketches across Board, Canvas, and Webtoon Scroll—and play a TTS/BGM animatic before spending a single AI credit.',
      },
      {
        num: '03',
        title: 'Ingest takes & ship to any tool',
        desc: 'Pair Frameiea MCP with Claude + Runway/Veo/Kling to save takes locally, compare A/B video takes, and export .otio timelines, sliced Webtoon PNGs, PDFs, or .srt.',
      },
    ],
    formatsLabel: 'FORMATS',
    formatsHeading: 'One story, five delivery formats.',
    formatsSub: 'Switch aspect ratios anytime without redoing your cuts. Select a format to start directly.',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: 'Webtoon / Comic', desc: 'Mobile vertical scroll preview with cut-line warnings and 800/1600px PNG slices.' },
      { id: 'film', badge: '16:9', title: 'Video & Film', desc: 'Widescreen shotlists, cumulative timecodes, and pacing rhythm checks.' },
      { id: 'shorts', badge: '9:16', title: 'Shorts & Reels', desc: '3-second hook check, 60-second runtime guide, and mobile button safe areas.' },
      { id: 'sns', badge: '1:1', title: 'SNS Carousel', desc: 'Square slide structure, copy density checks, and caption pack export.' },
      { id: 'animation', badge: '4:3', title: 'Animation Board', desc: 'Classic 4:3 storyboard ratio with live timing playback and framing stamps.' },
    ],
    ctaHeading: 'Private, free, and open source.',
    ctaSub: 'No paywalls, no watermarks, no accounts. Your work stays on your device.',
    footerTagline: 'Frameiea — Story First, Drawing Optional.',
    footerGuidesLabel: 'GUIDES',
    footerGuides: [
      { label: 'Free Storyboard Maker', href: '/free-storyboard-maker' },
      { label: 'AI Video Pre-Production', href: '/ai-video-storyboard' },
      { label: 'Webtoon Conti', href: '/webtoon-storyboard' },
      { label: 'Shorts & Reels', href: '/shorts-storyboard' },
    ],
    footerLinks: {
      github: 'GitHub',
      philosophy: 'Philosophy',
      issues: 'Feedback',
      license: 'MIT License',
      links: 'Links',
    },
    previewTabs: {
      board: { label: 'Board', caption: 'Organize cuts like cards and edit dialogue inline.' },
      canvas: { label: 'Canvas', caption: 'Lay out scenes freely and connect your story flow.' },
      scroll: { label: 'Scroll', caption: 'Preview vertical webtoon pacing just like on a phone.' },
    },
  },
  ko: {
    metaTag: '스토리보드 · 웹툰 · AI 영상 프리프로덕션 허브 · 내 기기 저장 · MIT',
    navHow: '작업 흐름',
    navFormats: '포맷',
    navGithub: 'GitHub',
    startCta: '스튜디오 열기',
    starCta: 'Star',
    heroTitle1: '스토리를 먼저.',
    heroTitle2: '그림은 그다음.',
    heroSub:
      'AI 크레딧을 태우기 전에 애니매틱으로 리듬부터 확정하세요. 대본 분할부터 Claude · Runway/Veo/Kling MCP 테이크 회수, A/B 비교, 웹툰·편집기(.otio) 내보내기까지 로그인 없이 내 기기에서 끝냅니다.',
    heroPrimary: 'Frameiea 스튜디오 열기',
    heroMicro: '회원가입 없음 · 로컬 폴더 & AUF v3 · Claude + Runway MCP 연동',
    tryViewLive: '이 화면으로 열기',
    stepsLabel: 'WORKFLOW',
    stepsHeading: '리듬을 먼저 검증하고, 어떤 툴로든 완성하세요.',
    steps: [
      {
        num: '01',
        title: '이야기나 대본 쓰기',
        desc: '대본이나 소설을 붙여넣기만 하세요. 대사·나레이션·효과음이 컷과 예상 시간, 말풍선으로 자동 정리됩니다.',
      },
      {
        num: '02',
        title: '렌더링 전에 호흡 먼저 검증',
        desc: '구도 스탬프·레퍼런스·간단 스케치로 Board · Canvas · 세로 스크롤을 구성하고, TTS+BGM 애니매틱으로 크레딧 0원 단계에서 리듬을 확정합니다.',
      },
      {
        num: '03',
        title: '테이크 회수부터 최종 내보내기까지',
        desc: 'Claude + Runway/Veo/Kling MCP 결과물을 로컬 보드로 모아 A/B 비교하고, DaVinci/Premiere(.otio), 웹툰 분할 PNG, PDF, 자막(.srt)으로 넘깁니다.',
      },
    ],
    formatsLabel: 'FORMATS',
    formatsHeading: '하나의 스토리, 다섯 가지 포맷.',
    formatsSub: '한 번 쓴 스토리를 언제든 다른 포맷으로 바꿀 수 있습니다. 원하는 포맷을 눌러 바로 시작하세요.',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: '웹툰 / 만화', desc: '모바일 세로 미리보기, 컷 잘림 경고, 800/1600px 분할 PNG 저장.' },
      { id: 'film', badge: '16:9', title: '영상 / 유튜브', desc: '와이드 화면 비율, 누적 타임코드, 장면별 샷리스트 정리.' },
      { id: 'shorts', badge: '9:16', title: '쇼츠 / 릴스', desc: '3초 훅 점검, 60초 길이 확인, 모바일 버튼 가림 영역 안내.' },
      { id: 'sns', badge: '1:1', title: 'SNS 카드뉴스', desc: '정방형 슬라이드 정리, 글자 밀도 점검, 게시용 문구 저장.' },
      { id: 'animation', badge: '4:3', title: '애니메이션 콘티', desc: '클래식 4:3 콘티 비율과 영상처럼 실시간 호흡 미리보기.' },
    ],
    ctaHeading: '로그인 없이 무료, 내 기기에 안전하게.',
    ctaSub: '결제 유도도 워터마크도 없습니다. 원고와 이미지는 내 브라우저에만 보관됩니다.',
    footerTagline: 'Frameiea — 그림이 아닌, 이야기가 먼저입니다.',
    footerGuidesLabel: '포맷 가이드',
    footerGuides: [
      { label: '무료 웹툰 콘티', href: '/ko/webtoon-conti' },
      { label: 'AI 영상 스토리보드', href: '/ko/ai-video-storyboard' },
      { label: '유튜브 쇼츠 · 릴스', href: '/ko/shorts-storyboard' },
      { label: 'Storyboard Maker (EN)', href: '/free-storyboard-maker' },
    ],
    footerLinks: {
      github: 'GitHub',
      philosophy: '만든 이유',
      issues: '의견 보내기',
      license: 'MIT 라이선스',
      links: '공식 링크',
    },
    previewTabs: {
      board: { label: 'Board', caption: '카드처럼 컷 순서를 옮기고 대사를 빠르게 정리합니다.' },
      canvas: { label: 'Canvas', caption: '장면을 자유롭게 배치하고 이야기 흐름을 한눈에 봅니다.' },
      scroll: { label: 'Scroll', caption: '스마트폰에서 보는 것처럼 웹툰 세로 흐름을 미리 봅니다.' },
    },
  },
  ja: {
    metaTag: '絵コンテ・WEBTOON・AI動画プリプロハブ · ローカル保存 · MIT',
    navHow: 'ワークフロー',
    navFormats: 'フォーマット',
    navGithub: 'GitHub',
    startCta: 'スタジオを開く',
    starCta: 'Star',
    heroTitle1: 'まず物語を。',
    heroTitle2: '絵はあとから。',
    heroSub:
      'AIクレジットを消費する前にアニマティックでテンポを検証。脚本分割からClaude・Runway/Veo/Kling MCPのテイク取り込み、A/B比較、Webtoonや編集ソフト(.otio)書き出しまでブラウザで完結します。',
    heroPrimary: 'Frameiea スタジオを開く',
    heroMicro: '登録不要 · ローカル保存 & AUF v3 · Claude + Runway MCP対応',
    tryViewLive: 'この画面で開く',
    stepsLabel: 'WORKFLOW',
    stepsHeading: 'まずリズムを固め、あらゆる制作ツールへ。',
    steps: [
      {
        num: '01',
        title: '脚本や物語を書く',
        desc: '文章や台本を貼り付けるだけ。セリフ・ナレーション・効果音が自動でカットと尺、吹き出しに整理されます。',
      },
      {
        num: '02',
        title: '生成前にテンポを検証する',
        desc: '構図スタンプや参考画像でボード・キャンバス・縦スクロールを組み、TTS/BGM付きアニマティックで0円のまま演出を固めます。',
      },
      {
        num: '03',
        title: 'テイク比較から編集・書き出しへ',
        desc: 'Claude + Runway/Veo/Kling MCPで生成した動画をローカル保存してA/B比較し、.otio・Webtoon分割PNG・PDF・.srtへ一括出力します。',
      },
    ],
    formatsLabel: 'FORMATS',
    formatsHeading: '1つの物語を、5つのフォーマットへ。',
    formatsSub: '作った物語はいつでも別フォーマットへ切り替えられます。',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: 'Webtoon / マンガ', desc: 'スマホ縦読みプレビュー＆分割ライン確認、800/1600px PNG書き出し。' },
      { id: 'film', badge: '16:9', title: '映像 / 映画', desc: 'ワイド比率・タイムコード・ショットリスト整理。' },
      { id: 'shorts', badge: '9:16', title: 'ショート動画', desc: '冒頭3秒フック・60秒尺・UI安全領域ガイド。' },
      { id: 'sns', badge: '1:1', title: 'SNSスライド', desc: '正方形スライド構成・文字量チェック＆投稿テキスト出力。' },
      { id: 'animation', badge: '4:3', title: 'アニメコンテ', desc: '定番4:3比率とリアルタイム再生プレビュー。' },
    ],
    ctaHeading: '登録なし・制限なしのオープンソース。',
    ctaSub: '透かしも課金壁もありません。あなたの作品はあなたの端末だけに保存されます。',
    footerTagline: 'Frameiea — 物語ファースト、作画はオプション。',
    footerGuidesLabel: 'ガイド',
    footerGuides: [
      { label: '無料 漫画ネーム・Webtoon', href: '/ja/manga-name' },
      { label: 'AI動画プロンプト', href: '/ai-video-storyboard' },
      { label: 'ショート動画 (9:16)', href: '/shorts-storyboard' },
      { label: 'Free Storyboard Maker', href: '/free-storyboard-maker' },
    ],
    footerLinks: {
      github: 'GitHub',
      philosophy: '設計思想',
      issues: 'フィードバック',
      license: 'MITライセンス',
      links: '公式リンク',
    },
    previewTabs: {
      board: { label: 'ボード', caption: 'カード感覚でカットを並べ替え、セリフを素早く編集。' },
      canvas: { label: 'キャンバス', caption: 'シーンを自由に配置して、物語の流れを俯瞰できます。' },
      scroll: { label: '縦スクロール', caption: 'スマホでのWebtoon表示と分割位置をその場で確認。' },
    },
  },
  zh: {
    metaTag: '分镜 · 条漫 · AI 视频前期制作中枢 · 本地保存 · MIT',
    navHow: '工作流程',
    navFormats: '格式',
    navGithub: 'GitHub',
    startCta: '打开工作室',
    starCta: 'Star',
    heroTitle1: '故事先行。',
    heroTitle2: '不会画画也能做。',
    heroSub:
      '在消耗 AI 视频积分前，先用动态分镜验证节奏。免登录本地保存，衔接 Claude + Runway/Veo/Kling MCP 回收本地素材、A/B 对比视频镜头，并一键导出条漫或 DaVinci/Premiere (.otio)。',
    heroPrimary: '打开 Frameiea 工作室',
    heroMicro: '免登录 · 本地文件夹 & AUF v3 · 支持 Claude + Runway MCP',
    tryViewLive: '打开此视图',
    stepsLabel: 'WORKFLOW',
    stepsHeading: '先锁定节奏，再衔接任意生成与剪辑工具。',
    steps: [
      {
        num: '01',
        title: '输入或粘贴剧本',
        desc: '粘贴小说或脚本，对白、旁白和音效会自动拆分成带时长的分镜格与对话气泡。',
      },
      {
        num: '02',
        title: '渲染前先验证节奏',
        desc: '用参考图、构图印章或草图在看板、画布与条漫视图间编排，并通过 TTS/BGM 动态分镜零成本打磨节奏。',
      },
      {
        num: '03',
        title: '回收素材并多格式交付',
        desc: '搭配 Claude + Runway/Veo/Kling MCP 将生成的视频收回本地进行 A/B 挑选，一键导出 .otio、条漫切片 PNG、PDF 与 .srt 字幕。',
      },
    ],
    formatsLabel: 'FORMATS',
    formatsHeading: '一个故事，五种成品格式。',
    formatsSub: '同一个故事可随时切换格式，点击任意一行直接进入工作室。',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: '条漫 / 漫画', desc: '手机竖屏预览、防裁切提醒与 800/1600px PNG 切片导出。' },
      { id: 'film', badge: '16:9', title: '视频 / 电影', desc: '宽屏分镜表、累计时长与镜头节奏检查。' },
      { id: 'shorts', badge: '9:16', title: '短视频 / Reels', desc: '3 秒黄金开头、60 秒时长与按钮遮挡区提示。' },
      { id: 'sns', badge: '1:1', title: '社媒图文', desc: '方形多图排布、字数密度检查与配文打包。' },
      { id: 'animation', badge: '4:3', title: '动画分镜', desc: '经典 4:3 画幅与动态节奏预览。' },
    ],
    ctaHeading: '完全免费，隐私本地保存。',
    ctaSub: '无账号限制，无水印，无付费墙。所有作品都安全留在你的设备里。',
    footerTagline: 'Frameiea — 故事优先，绘画可选。',
    footerGuidesLabel: '使用指南',
    footerGuides: [
      { label: 'Free Storyboard Maker', href: '/free-storyboard-maker' },
      { label: 'AI Video Prompts', href: '/ai-video-storyboard' },
      { label: 'Webtoon Storyboard', href: '/webtoon-storyboard' },
      { label: 'Shorts & Reels', href: '/shorts-storyboard' },
    ],
    footerLinks: {
      github: 'GitHub',
      philosophy: '设计理念',
      issues: '问题反馈',
      license: 'MIT 协议',
      links: '官方链接',
    },
    previewTabs: {
      board: { label: '看板', caption: '像整理卡片一样拖拽排序，快速修改台词。' },
      canvas: { label: '画布', caption: '自由摆放场景节点，理清整体故事脉络。' },
      scroll: { label: '长图预览', caption: '实时查看手机端条漫阅读体验与裁切线。' },
    },
  },
  es: {
    metaTag: 'STORYBOARD, WEBTOON Y PREPRODUCCIÓN VIDEO IA · LOCAL-FIRST · MIT',
    navHow: 'Flujo',
    navFormats: 'Formatos',
    navGithub: 'GitHub',
    startCta: 'Abrir Estudio',
    starCta: 'Star',
    heroTitle1: 'Primero la historia.',
    heroTitle2: 'Dibujar es opcional.',
    heroSub:
      'Valida el ritmo con animáticas antes de gastar créditos de video IA. Captura tomas de Claude + Runway/Veo/Kling MCP en tu carpeta local, compara tomas A/B y exporta a Webtoon o DaVinci/Premiere (.otio) sin cuenta.',
    heroPrimary: 'Abrir Frameiea Studio',
    heroMicro: 'Sin cuenta · Carpeta local y AUF v3 · Compatible con Claude y Runway MCP',
    tryViewLive: 'Abrir esta vista',
    stepsLabel: 'WORKFLOW',
    stepsHeading: 'Valida el ritmo primero. Renderiza y edita donde quieras.',
    steps: [
      {
        num: '01',
        title: 'Escribe o pega tu guion',
        desc: 'Pega tu historia o diálogo. Frameiea separa escenas, tiempos, narración y efectos en viñetas limpias automáticamente.',
      },
      {
        num: '02',
        title: 'Prueba el ritmo antes de generar',
        desc: 'Usa referencias, sellos de encuadre o bocetos en Tablero, Lienzo y Scroll, y reproduce la animática con TTS/BGM sin gastar créditos.',
      },
      {
        num: '03',
        title: 'Reúne tomas y exporta a cualquier flujo',
        desc: 'Combina Frameiea MCP con Claude + Runway/Veo/Kling para guardar tomas locales, comparar A/B y exportar .otio, PNGs de webtoon, PDF o .srt.',
      },
    ],
    formatsLabel: 'FORMATS',
    formatsHeading: 'Una historia, cinco formatos.',
    formatsSub: 'Cambia de formato cuando quieras sin rehacer tu trabajo.',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: 'Webtoon / Cómic', desc: 'Vista vertical móvil, avisos de corte y PNGs de 800/1600px.' },
      { id: 'film', badge: '16:9', title: 'Video y Cine', desc: 'Escenas panorámicas, tiempos acumulados y lista de planos.' },
      { id: 'shorts', badge: '9:16', title: 'Shorts y Reels', desc: 'Gancho de 3s, límite de 60s y zonas seguras móviles.' },
      { id: 'sns', badge: '1:1', title: 'Carrusel SNS', desc: 'Diapositivas cuadradas, densidad de texto y textos listos.' },
      { id: 'animation', badge: '4:3', title: 'Animación', desc: 'Proporción clásica 4:3 con reproducción en vivo.' },
    ],
    ctaHeading: 'Privado, gratis y de código abierto.',
    ctaSub: 'Sin cuentas, sin marcas de agua y sin límites. Tus historias se quedan en tu dispositivo.',
    footerTagline: 'Frameiea — Primero la historia, dibujar es opcional.',
    footerGuidesLabel: 'GUÍAS',
    footerGuides: [
      { label: 'Free Storyboard Maker', href: '/free-storyboard-maker' },
      { label: 'AI Video Prompts', href: '/ai-video-storyboard' },
      { label: 'Webtoon Storyboard', href: '/webtoon-storyboard' },
      { label: 'Shorts & Reels', href: '/shorts-storyboard' },
    ],
    footerLinks: {
      github: 'GitHub',
      philosophy: 'Filosofía',
      issues: 'Comentarios',
      license: 'Licencia MIT',
      links: 'Enlaces',
    },
    previewTabs: {
      board: { label: 'Tablero', caption: 'Ordena escenas como tarjetas y edita diálogos al instante.' },
      canvas: { label: 'Lienzo', caption: 'Distribuye escenas libremente y conecta el flujo narrativo.' },
      scroll: { label: 'Scroll', caption: 'Previsualiza tu webtoon en vertical como en el teléfono.' },
    },
  },
}

function FrameieaLogoMark({ className = 'h-6 w-6' }: { className?: string }) {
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
    <div className="dark min-h-screen bg-[#0c0d10] text-[#f3f4f6] antialiased selection:bg-[#2563eb]/30 selection:text-white">
      {/* Top Structural Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#23262f] bg-[#0c0d10]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5 text-[#f3f4f6]">
            <FrameieaLogoMark className="h-6 w-6" />
            <span className="text-[15px] font-semibold tracking-tight">Frameiea</span>
          </a>

          <nav className="hidden items-center gap-7 text-[13px] text-[#9ca3af] md:flex">
            <a href="#workflow" className="transition-colors hover:text-[#f3f4f6]">
              {c.navHow}
            </a>
            <a href="#formats" className="transition-colors hover:text-[#f3f4f6]">
              {c.navFormats}
            </a>
            <a
              href={SITE_CONFIG.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent('github_star_click', { placement: 'landing_nav' })}
              className="transition-colors hover:text-[#f3f4f6]"
            >
              {c.navGithub}
            </a>
          </nav>

          <div className="flex items-center gap-2">
            {/* Multi-language selector */}
            <div ref={langMenuRef} className="relative">
              <button
                type="button"
                data-testid="landing-lang-switcher"
                onClick={() => setLangMenuOpen((v) => !v)}
                aria-expanded={langMenuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#23262f] bg-[#121419] px-2.5 py-1.5 text-xs font-medium text-[#d1d5db] transition-colors hover:border-[#343946] hover:text-white"
              >
                <Globe className="h-3.5 w-3.5 text-[#6b7280]" />
                <span>{activeLangMeta.nativeLabel}</span>
                <ChevronDown className="h-3 w-3 text-[#6b7280]" />
              </button>

              {langMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-50 mt-1.5 w-40 rounded-lg border border-[#23262f] bg-[#121419] p-1 shadow-xl"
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
                        className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                          selected
                            ? 'bg-[#2563eb]/15 font-medium text-[#60a5fa]'
                            : 'text-[#d1d5db] hover:bg-[#191c23] hover:text-white'
                        }`}
                      >
                        <span>{item.nativeLabel}</span>
                        <span className="font-mono text-[10px] text-[#6b7280]">{item.shortLabel}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => launch('nav')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563eb] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1d4ed8]"
            >
              {c.startCta}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Editorial Left-Aligned Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-14 sm:px-6 sm:pt-20">
          <div className="mb-6 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.12em] text-[#6b7280]">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#3b82f6]" />
            <span>{c.metaTag}</span>
          </div>

          <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h1 className="text-4xl font-semibold tracking-[-0.03em] text-[#f3f4f6] sm:text-5xl lg:text-[60px] lg:leading-[1.06]">
                {c.heroTitle1}
                <br />
                <span className="text-[#7c8494]">{c.heroTitle2}</span>
              </h1>
            </div>

            <div className="lg:col-span-5">
              <p className="text-[15px] leading-relaxed text-[#9ca3af]">{c.heroSub}</p>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-testid="landing-launch-studio"
                  onClick={() => launch('hero')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2563eb] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1d4ed8]"
                >
                  {c.heroPrimary}
                  <ArrowRight className="h-4 w-4" />
                </button>

                <a
                  href={SITE_CONFIG.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackEvent('github_star_click', { placement: 'landing_hero' })}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#23262f] bg-[#121419] px-4 py-2.5 text-sm font-medium text-[#d1d5db] transition-colors hover:border-[#343946] hover:text-white"
                >
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  GitHub {c.starCta}
                </a>
              </div>

              <p className="mt-3 font-mono text-[11px] text-[#6b7280]">{c.heroMicro}</p>
            </div>
          </div>
        </section>

        {/* Director's Desk Product Stage with Precision Crop Marks */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="relative rounded-xl border border-[#23262f] bg-[#121419] p-2 sm:p-3">
            {/* Subtle storyboard viewfinder corner ticks */}
            <span className="pointer-events-none absolute -left-px -top-px h-3 w-3 border-l-2 border-t-2 border-[#3b82f6]/70" />
            <span className="pointer-events-none absolute -right-px -top-px h-3 w-3 border-r-2 border-t-2 border-[#3b82f6]/70" />
            <span className="pointer-events-none absolute -bottom-px -left-px h-3 w-3 border-b-2 border-l-2 border-[#3b82f6]/70" />
            <span className="pointer-events-none absolute -bottom-px -right-px h-3 w-3 border-b-2 border-r-2 border-[#3b82f6]/70" />

            {/* Stage Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#23262f] px-2 pb-2.5 pt-0.5">
              <div className="flex items-center gap-1 rounded-lg border border-[#23262f] bg-[#0c0d10] p-0.5">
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
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[#191c23] text-white'
                          : 'text-[#8b92a2] hover:text-[#d1d5db]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {c.previewTabs[tab.id].label}
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center gap-4">
                <span className="hidden font-mono text-[11px] tabular-nums text-[#6b7280] sm:inline">
                  {activeLangMeta.shortLabel} · {previewTab.toUpperCase()}
                </span>
                <button
                  type="button"
                  onClick={() => launch('preview_window', { mode: previewTab })}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#60a5fa] transition-colors hover:text-[#93c5fd]"
                >
                  {c.tryViewLive}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Localized Studio Preview Image */}
            <div className="mt-2 overflow-hidden rounded-lg border border-[#23262f] bg-[#0c0d10]">
              <img
                key={`${lang}-${previewTab}`}
                data-testid="landing-preview-image"
                src={`./previews/${lang}/${previewTab}.png`}
                width={1440}
                height={900}
                decoding="async"
                alt={`Frameiea ${previewTab} studio view (${activeLangMeta.nativeLabel})`}
                className="block w-full object-cover"
              />
            </div>

            <div className="mt-2.5 flex items-center justify-between px-1 text-xs text-[#8b92a2]">
              <span>{c.previewTabs[previewTab].caption}</span>
              <span className="hidden font-mono text-[11px] tabular-nums text-[#525866] sm:inline">
                1440 × 900
              </span>
            </div>
          </div>

          {/* 1-Click Live Starter Templates Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#23262f] bg-[#121419]/70 px-3.5 py-2.5">
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#6b7280]">
              {lang === 'ko' ? '1클릭 라이브 템플릿' : '1-CLICK STARTERS'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {STARTER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() =>
                    launch(`template_${tpl.id}`, { format: tpl.format, template: tpl.id })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#23262f] bg-[#0c0d10] px-2.5 py-1 text-xs text-[#d1d5db] transition-colors hover:border-[#3b82f6]/60 hover:text-white"
                >
                  <span className="font-mono text-[10px] text-[#60a5fa]">
                    {lang === 'ko' ? tpl.badgeKo : tpl.badge}
                  </span>
                  <span>{lang === 'ko' ? tpl.titleKo : tpl.title}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Open Interop & Pro Pipeline Strip */}
          <div className="mt-4 grid grid-cols-1 divide-y divide-[#23262f] rounded-xl border border-[#23262f] bg-[#0c0d10]/80 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
            {[
              {
                label: 'AGENT & AI VIDEO LOOP',
                value: 'Claude + Runway MCP · Veo 3.1 · Kling 3.0 · Seedance · Sora · ComfyUI',
              },
              {
                label: 'PRE-VIZ & NLE CONFORM',
                value: 'TTS/BGM Animatic · A/B Video Takes · DaVinci & Premiere (.otio) · SRT',
              },
              {
                label: 'WEBTOON & SCREENPLAY',
                value: '3:4 Scroll Slices · Clip Studio & PSD · Krita (.ora) · Fountain & FDX',
              },
              {
                label: 'LOCAL-FIRST OPEN HUB',
                value: 'board.auf.json + assets/ · AUF v3 · Remix PNG · Zero-Server #share=',
              },
            ].map((item) => (
              <div key={item.label} className="px-4 py-3">
                <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#60a5fa]">
                  {item.label}
                </div>
                <div className="mt-1 text-xs leading-relaxed text-[#9ca3af]">{item.value}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Hairline-Divided 3-Step Workflow Ledger */}
        <section id="workflow" className="border-t border-[#23262f]">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
            <div className="mb-10 flex flex-col justify-between gap-3 md:flex-row md:items-end">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#6b7280]">
                  {c.stepsLabel}
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#f3f4f6] sm:text-3xl">
                  {c.stepsHeading}
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 divide-y divide-[#23262f] border-y border-[#23262f] md:grid-cols-3 md:divide-x md:divide-y-0">
              {c.steps.map((step) => (
                <div key={step.num} className="py-7 md:px-7 md:first:pl-0 md:last:pr-0">
                  <div className="font-mono text-xs font-medium tabular-nums text-[#3b82f6]">
                    {step.num}
                  </div>
                  <h3 className="mt-3 text-base font-semibold text-[#f3f4f6]">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#9ca3af]">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Format Specification Index */}
        <section id="formats" className="border-t border-[#23262f]">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
            <div className="mb-10 max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#6b7280]">
                {c.formatsLabel}
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#f3f4f6] sm:text-3xl">
                {c.formatsHeading}
              </h2>
              <p className="mt-2 text-sm text-[#9ca3af]">{c.formatsSub}</p>
            </div>

            <div className="divide-y divide-[#23262f] border-y border-[#23262f]">
              {c.formatCards.map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => launch('format_card', { format: fmt.id })}
                  className="group grid w-full grid-cols-12 items-center gap-3 px-2 py-4 text-left transition-colors hover:bg-[#121419] sm:px-4"
                >
                  <span className="col-span-3 font-mono text-xs font-medium tabular-nums text-[#60a5fa] sm:col-span-2">
                    {fmt.badge}
                  </span>
                  <span className="col-span-9 text-sm font-medium text-[#f3f4f6] sm:col-span-3">
                    {fmt.title}
                  </span>
                  <span className="col-span-10 text-xs leading-relaxed text-[#9ca3af] sm:col-span-5 sm:text-sm">
                    {fmt.desc}
                  </span>
                  <span className="col-span-2 flex items-center justify-end gap-1 text-xs font-medium text-[#8b92a2] transition-colors group-hover:text-white">
                    <span className="hidden sm:inline">{c.startCta}</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Calm Editorial Closing Band */}
        <section className="border-t border-[#23262f] bg-[#121419]/60">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-14 sm:px-6 md:flex-row md:items-center">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-[#f3f4f6] sm:text-2xl">
                {c.ctaHeading}
              </h2>
              <p className="mt-1.5 text-sm text-[#9ca3af]">{c.ctaSub}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => launch('bottom_cta')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2563eb] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1d4ed8]"
              >
                {c.heroPrimary}
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href={SITE_CONFIG.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent('github_star_click', { placement: 'landing_bottom' })}
                className="inline-flex items-center gap-2 rounded-lg border border-[#23262f] bg-[#0c0d10] px-4 py-2.5 text-sm font-medium text-[#d1d5db] transition-colors hover:border-[#343946] hover:text-white"
              >
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                GitHub {c.starCta}
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-[#23262f] py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 text-xs text-[#6b7280] sm:px-6">
          <nav
            aria-label={c.footerGuidesLabel}
            className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[#23262f]/80 pb-4"
          >
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#525866]">
              {c.footerGuidesLabel}
            </span>
            {c.footerGuides.map((guide) => (
              <a
                key={guide.href}
                href={guide.href}
                className="transition-colors hover:text-[#d1d5db]"
              >
                {guide.label}
              </a>
            ))}
          </nav>

          <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
            <div className="flex items-center gap-2">
              <FrameieaLogoMark className="h-4 w-4" />
              <span>{c.footerTagline}</span>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <a href="/links" className="transition-colors hover:text-[#d1d5db]">
                {c.footerLinks.links}
              </a>
              <a href={SITE_CONFIG.repoUrl} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-[#d1d5db]">
                {c.footerLinks.github}
              </a>
              <a href={SITE_CONFIG.philosophyUrl} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-[#d1d5db]">
                {c.footerLinks.philosophy}
              </a>
              <a href={SITE_CONFIG.issuesUrl} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-[#d1d5db]">
                {c.footerLinks.issues}
              </a>
              <a href={SITE_CONFIG.licenseUrl} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-[#d1d5db]">
                {c.footerLinks.license}
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
