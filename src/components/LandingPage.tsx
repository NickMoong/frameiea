import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  Globe,
  LayoutGrid,
  Minus,
  Network,
  ScrollText,
  Star,
} from 'lucide-react'
import { trackEvent } from '@/adapters/analytics'
import { resolvePublicUrl } from '@/config/publicUrl'
import { SITE_CONFIG } from '@/config/site'
import {
  getStarterTemplateDisplay,
  STARTER_TEMPLATES,
  type StarterTemplateId,
} from '@/core/templates'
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
  navPhilosophy: string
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
  startersLabel: string
  pillars: { num: string; title: string; desc: string }[]
  philosophyLabel: string
  philosophyHeading: string
  philosophyLead: string
  builtForLabel: string
  builtForItems: { title: string; desc: string }[]
  sayNoLabel: string
  sayNoItems: { title: string; desc: string }[]
  philosophyReadLink: string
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
    metaTag: "LOCAL-FIRST DIRECTOR'S DESK · NO LOGIN · MIT",
    navPhilosophy: 'Philosophy',
    navHow: 'Workflow',
    navFormats: 'Formats',
    navGithub: 'GitHub',
    startCta: 'Open Studio',
    starCta: 'Star',
    heroTitle1: 'Story first.',
    heroTitle2: 'Drawing optional.',
    heroSub:
      'Lock your story rhythm at $0 before you draw final art or burn AI video credits. A calm, local-first Director’s Desk built for solo AI filmmakers, webtoon writers, and short-form storytellers.',
    heroPrimary: 'Open Frameiea Studio',
    heroMicro: 'No login · Saved on your device · Open AUF v3 & .otio files',
    tryViewLive: 'Open this view',
    startersLabel: '1-CLICK NICHE STARTERS',
    pillars: [
      {
        num: '01',
        title: 'Story Before Drawing',
        desc: 'A cut with dialogue, shot size, and timing is already a playable scene—never an empty box waiting for an illustrator.',
      },
      {
        num: '02',
        title: 'Rhythm Before Render ($0)',
        desc: 'Play and tune cut timing live with TTS guide voice and BGM before drawing final panels or spending AI video credits.',
      },
      {
        num: '03',
        title: 'Own Your Files Forever',
        desc: 'No account walls or expiring links. Work offline in a local folder (board.auf.json + assets/) and ship to .otio, Webtoon PNG, or WebM.',
      },
    ],
    philosophyLabel: 'PHILOSOPHY',
    philosophyHeading: 'Built for storytellers, not software bloat.',
    philosophyLead:
      'Drawing-first suites stall writers on panel two. Chat-only AI video tools burn credits before you feel the cut rhythm. Frameiea owns the calm space in between.',
    builtForLabel: 'BUILT FOR',
    builtForItems: [
      {
        title: 'Solo AI Video Directors',
        desc: 'Lock beat durations and 3s hooks at $0, pull takes locally via MCP/ComfyUI/BYOK, compare A/B video takes, and conform to DaVinci/Premiere (.otio).',
      },
      {
        title: 'Webtoon & Shorts Storytellers',
        desc: 'Split scripts into cuts and bubbles in seconds, check 1280px slice seams or mobile HUD safe zones, and sketch only when you want to.',
      },
      {
        title: 'Creators Who Own Their IP',
        desc: 'Keep unpublished scripts private on disk with zero login walls, open AUF v3 files, Remixable PNGs, and zero-server share links.',
      },
    ],
    sayNoLabel: 'WE DELIBERATELY SAY NO TO',
    sayNoItems: [
      {
        title: 'Mandatory login walls',
        desc: 'Open the browser and direct immediately. Local mode stays 100% free forever.',
      },
      {
        title: 'Photoshop-scale brush bloat',
        desc: 'Light blocking stamps and quick sketches only—finish final art in your favorite drawing app.',
      },
      {
        title: 'AI credit traps & vendor lock-in',
        desc: 'Never tied to one model or subscription. Mix any AI engine—or none at all.',
      },
      {
        title: 'Cluttered first-run screens',
        desc: 'Advanced pipelines, API keys, and opt-in sync wait quietly in drawers until you ask for them.',
      },
    ],
    philosophyReadLink: 'Read the full Frameiea Philosophy',
    stepsLabel: '3-BEAT CORE LOOP',
    stepsHeading: 'From rough script to locked rhythm in under 60 seconds.',
    steps: [
      {
        num: '01',
        title: 'Write or split your script',
        desc: 'Paste a script or add text beats. Dialogue, narration, SFX, and shot timing organize into structured cuts automatically.',
      },
      {
        num: '02',
        title: 'Lock the rhythm at $0',
        desc: 'Play the live animatic with TTS guide voice and BGM, and nudge cut durations in real time before drawing or rendering.',
      },
      {
        num: '03',
        title: 'Capture takes & ship open files',
        desc: 'Drop sketches or AI image/video takes, compare A/B versions side by side, and export .otio timelines, Webtoon PNGs, WebM, PDF, or .srt.',
      },
    ],
    formatsLabel: 'ONE STORY · FIVE PROJECTIONS',
    formatsHeading: 'Write the story once. Project to any screen.',
    formatsSub: 'Switch aspect ratios non-destructively without redoing your cuts. Pick a format to launch directly.',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: 'Webtoon / Comic', desc: 'Mobile vertical scroll preview with 1280px cut-line checks and 800/1600px PNG slices.' },
      { id: 'film', badge: '16:9', title: 'AI Film & Video', desc: 'Widescreen animatic rhythm checks, A/B video takes, and DaVinci/Premiere (.otio) conform.' },
      { id: 'shorts', badge: '9:16', title: 'Shorts & Reels', desc: '3-second hook check, 60-second cap, mobile HUD safe zones, and timed .srt subtitles.' },
      { id: 'sns', badge: '1:1', title: 'SNS Carousel', desc: 'Square slide rhythm, text density checks, and ready-to-post caption packs.' },
      { id: 'animation', badge: '4:3', title: 'Animation Board', desc: 'Classic 4:3 framing with onion-skin roughs and live animatic playback.' },
    ],
    ctaHeading: 'Your story. Your rhythm. Your device.',
    ctaSub: 'No paywalls, no watermarks, no accounts. MIT open source.',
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
      board: { label: 'Board', caption: 'Organize cuts like cards and edit dialogue & timing inline.' },
      canvas: { label: 'Canvas', caption: 'Lay out scenes freely and see the whole narrative arc at once.' },
      scroll: { label: 'Scroll', caption: 'Preview vertical webtoon pacing and slice seams just like on a phone.' },
    },
  },
  ko: {
    metaTag: '로컬 퍼스트 디렉터스 데스크 · 로그인 없음 · MIT',
    navPhilosophy: '철학',
    navHow: '핵심 루프',
    navFormats: '포맷',
    navGithub: 'GitHub',
    startCta: '스튜디오 열기',
    starCta: 'Star',
    heroTitle1: '스토리를 먼저.',
    heroTitle2: '그림은 그다음.',
    heroSub:
      '최종 작화를 그리거나 AI 영상 크레딧을 태우기 전에, 0원 애니매틱으로 이야기 리듬부터 확정하세요. 1인 AI 영상 감독과 웹툰·쇼츠 스토리텔러를 위한 로컬 스튜디오입니다.',
    heroPrimary: 'Frameiea 스튜디오 열기',
    heroMicro: '회원가입 없음 · 내 기기에 자동 저장 · 오픈 AUF v3 & .otio',
    tryViewLive: '이 화면으로 열기',
    startersLabel: '1클릭 니치 템플릿',
    pillars: [
      {
        num: '01',
        title: '그림 없이 시작하는 스토리',
        desc: '대사·샷 크기·시간만 적어도 이미 재생 가능한 장면입니다. 그림 실력이 이야기의 진입 장벽이 되지 않습니다.',
      },
      {
        num: '02',
        title: '렌더링 전 0원 리듬 확정',
        desc: 'TTS 가이드 보이스와 BGM을 얹어 애니매틱을 재생하면서 컷 길이를 실시간으로 다듬고, 확신한 뒤에 작화·렌더링하세요.',
      },
      {
        num: '03',
        title: '영원히 내 기기에 남는 오픈 파일',
        desc: '로그인 벽도 24시간 만료 링크도 없습니다. 로컬 폴더(board.auf.json + assets/)에 저장하고 .otio·웹툰 PNG·WebM으로 넘깁니다.',
      },
    ],
    philosophyLabel: 'PHILOSOPHY',
    philosophyHeading: '기능 나열이 아니라, 스토리텔러의 리듬에 집중합니다.',
    philosophyLead:
      '그림 중심 툴은 두 번째 컷에서 작가의 발목을 잡고, 채팅형 AI 툴은 리듬을 확인하기도 전에 크레딧을 태웁니다. Frameiea는 그 사이의 가장 중요한 0원 프리프로덕션 데스크입니다.',
    builtForLabel: '이런 분을 위해 만들었습니다',
    builtForItems: [
      {
        title: '1인 AI 영상 디렉터',
        desc: '0원 애니매틱으로 컷 호흡과 3초 훅을 먼저 잠그고, MCP·ComfyUI·BYOK 테이크를 로컬에 모아 A/B 비교 후 편집기(.otio)로 넘깁니다.',
      },
      {
        title: '웹툰 · 쇼츠 스토리텔러',
        desc: '대본을 몇 초 만에 컷과 말풍선으로 분할하고, 1280px 분할선·모바일 HUD 안전영역을 검증하며 필요할 때만 가볍게 스케치합니다.',
      },
      {
        title: '원고 IP를 직접 소유하려는 창작자',
        desc: '미공개 원고를 클라우드에 묶지 않고 내 기기에 보관합니다. 오픈 AUF v3, 리믹스 PNG, 무서버 공유 링크로 언제든 자유롭게 이동합니다.',
      },
    ],
    sayNoLabel: '우리가 의도적으로 거부하는 것',
    sayNoItems: [
      {
        title: '강제 로그인 벽',
        desc: '브라우저를 열면 바로 작업합니다. 로컬 모드는 영구적으로 100% 무료입니다.',
      },
      {
        title: '포토샵급 브러시 비대화',
        desc: '구도 스탬프와 가벼운 러프에만 집중합니다. 최종 채색은 쓰던 드로잉 툴에서 마무리하세요.',
      },
      {
        title: '특정 AI 벤더·크레딧 종속',
        desc: '하나의 모델에 가두지 않습니다. 어떤 AI 엔진과도 섞어 쓰거나, AI 없이 순수 콘티만 써도 완벽합니다.',
      },
      {
        title: '복잡한 첫 화면',
        desc: 'API 키, 로컬 폴더 동기화, 고급 어댑터는 기본 화면을 방해하지 않고 드로어 뒤에서 조용히 대기합니다.',
      },
    ],
    philosophyReadLink: 'Frameiea 철학 전문 읽기',
    stepsLabel: '3-BEAT CORE LOOP',
    stepsHeading: '거친 대본에서 확정된 리듬까지, 60초 안에.',
    steps: [
      {
        num: '01',
        title: '대본을 쓰거나 붙여넣기',
        desc: '대본·소설을 붙여넣으면 대사, 나레이션, 효과음, 컷 길이가 구조화된 컷과 말풍선으로 즉시 나뉩니다.',
      },
      {
        num: '02',
        title: '0원 애니매틱으로 리듬 확정',
        desc: 'TTS 가이드 보이스·BGM과 함께 애니매틱을 재생하며, 컷 길이를 실시간으로 조절해 호흡을 잠급니다.',
      },
      {
        num: '03',
        title: '테이크 수집 후 오픈 파일로 전달',
        desc: '스케치나 AI 이미지·영상 테이크를 얹어 A/B 비교하고, .otio·웹툰 분할 PNG·WebM·PDF·.srt로 내보냅니다.',
      },
    ],
    formatsLabel: 'ONE STORY · FIVE PROJECTIONS',
    formatsHeading: '이야기는 한 번만. 어떤 화면으로도 투영.',
    formatsSub: '한 번 쓴 스토리를 원본 손상 없이 포맷만 바꿔 검증하세요. 원하는 포맷을 누르면 바로 시작합니다.',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: '웹툰 / 만화', desc: '모바일 세로 미리보기, 1280px 컷 잘림 경고, 800/1600px 분할 PNG 저장.' },
      { id: 'film', badge: '16:9', title: 'AI 영상 / 단편 영화', desc: '와이드 애니매틱 리듬 검증, A/B 영상 테이크 비교, DaVinci/Premiere(.otio) 연동.' },
      { id: 'shorts', badge: '9:16', title: '쇼츠 / 릴스', desc: '3초 훅 점검, 60초 상한, 모바일 HUD 가림 영역 안내, .srt 자막.' },
      { id: 'sns', badge: '1:1', title: 'SNS 카드뉴스', desc: '정방형 슬라이드 호흡, 글자 밀도 점검, 게시용 캡션 팩 저장.' },
      { id: 'animation', badge: '4:3', title: '애니메이션 콘티', desc: '클래식 4:3 비율, 어니언 스킨 러프와 실시간 애니매틱 재생.' },
    ],
    ctaHeading: '내 이야기. 내 리듬. 내 기기에.',
    ctaSub: '결제 벽도 워터마크도 회원가입도 없습니다. MIT 오픈소스.',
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
      philosophy: '철학',
      issues: '의견 보내기',
      license: 'MIT 라이선스',
      links: '공식 링크',
    },
    previewTabs: {
      board: { label: 'Board', caption: '카드처럼 컷 순서를 옮기고 대사와 길이를 바로 다듬습니다.' },
      canvas: { label: 'Canvas', caption: '장면을 자유롭게 배치하고 전체 서사 흐름을 한눈에 봅니다.' },
      scroll: { label: 'Scroll', caption: '스마트폰처럼 웹툰 세로 호흡과 컷 잘림선을 미리 확인합니다.' },
    },
  },
  ja: {
    metaTag: 'ローカルファースト・ディレクターズデスク · 登録不要 · MIT',
    navPhilosophy: '設計思想',
    navHow: 'コアフロー',
    navFormats: 'フォーマット',
    navGithub: 'GitHub',
    startCta: 'スタジオを開く',
    starCta: 'Star',
    heroTitle1: 'まず物語を。',
    heroTitle2: '絵はあとから。',
    heroSub:
      '本描きやAI動画クレジットを消費する前に、0円のアニマティックでテンポを確定。個人のAI映像ディレクターとWebtoon・ショート物語作家のためのローカルスタジオです。',
    heroPrimary: 'Frameiea スタジオを開く',
    heroMicro: '登録不要 · 端末にローカル保存 · オープン AUF v3 & .otio',
    tryViewLive: 'この画面で開く',
    startersLabel: '1クリック・テンプレート',
    pillars: [
      {
        num: '01',
        title: '絵がなくても始まる物語',
        desc: 'セリフ・ショット・尺だけで再生可能なシーンに。画力が物語づくりの障壁になりません。',
      },
      {
        num: '02',
        title: '生成前の0円リズム検証',
        desc: 'TTSガイド音声とBGMでアニマティックを再生しながら、カットの尺をその場で微調整できます。',
      },
      {
        num: '03',
        title: 'ずっと自分の手元に残るファイル',
        desc: 'ログイン壁も期限切れリンクも不要。ローカル保存のまま .otio・Webtoon PNG・WebMへ書き出せます。',
      },
    ],
    philosophyLabel: 'PHILOSOPHY',
    philosophyHeading: '多機能より、物語のテンポに集中する道具。',
    philosophyLead:
      '作画前提のツールは2コマ目で手が止まり、チャット型AIツールはリズムを確かめる前にクレジットを消費します。Frameieaはその間にある静かな0円プリプロ環境です。',
    builtForLabel: 'こんなクリエイターのために',
    builtForItems: [
      {
        title: '個人のAI映像ディレクター',
        desc: '0円アニマティックで尺と冒頭フックを固め、MCP・ComfyUI・BYOKのテイクをA/B比較して .otio へ渡せます。',
      },
      {
        title: 'Webtoon・ショート物語作家',
        desc: '脚本を数秒でカットと吹き出しに分割し、分割ラインやUI安全領域を自動検証。描くのは必要なときだけ。',
      },
      {
        title: '作品を自分で所有したい人',
        desc: '未公開の脚本をクラウドに預けずローカル完結。オープンな AUF v3 やリミックスPNGで自由に持ち運べます。',
      },
    ],
    sayNoLabel: '意図的につくらないもの',
    sayNoItems: [
      {
        title: '強制ログインの壁',
        desc: 'ブラウザを開いた瞬間から制作開始。ローカルモードは永久に無料です。',
      },
      {
        title: '重いペイント機能',
        desc: '構図スタンプとラフだけに絞り、清書はお好みの作画ツールへ任せます。',
      },
      {
        title: 'AIベンダーへの囲い込み',
        desc: '特定モデルに依存しません。好きなAIを組み合わせても、AIなしでも使えます。',
      },
      {
        title: '煩雑な初期画面',
        desc: 'APIキーや同期設定、プロ向け書き出しはドロワーに収め、初回の集中を守ります。',
      },
    ],
    philosophyReadLink: 'Frameieaの設計思想を読む',
    stepsLabel: '3-BEAT CORE LOOP',
    stepsHeading: '脚本からリズム確定まで、60秒で。',
    steps: [
      {
        num: '01',
        title: '脚本を書く・貼り付ける',
        desc: '文章を貼るだけで、セリフ・ナレーション・効果音がカットと尺・吹き出しへ自動整理されます。',
      },
      {
        num: '02',
        title: '0円アニマティックで尺を詰める',
        desc: 'TTSとBGM付きで再生しながらカットの秒数をリアルタイム調整し、演出の呼吸を確定します。',
      },
      {
        num: '03',
        title: 'テイクを集めてオープン書き出し',
        desc: 'ラフやAI動画テイクをA/B比較し、.otio・Webtoon分割PNG・WebM・PDF・.srtへ一括出力します。',
      },
    ],
    formatsLabel: 'ONE STORY · FIVE PROJECTIONS',
    formatsHeading: '物語は一度だけ。5つの画面へ投影。',
    formatsSub: '作り直さずに比率やルールを切り替えられます。',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: 'Webtoon / マンガ', desc: 'スマホ縦読みプレビュー、1280px分割線チェック、800/1600px PNG出力。' },
      { id: 'film', badge: '16:9', title: 'AI映像 / 映画', desc: 'ワイド比率のテンポ検証、A/B動画比較、DaVinci/Premiere (.otio) 連携。' },
      { id: 'shorts', badge: '9:16', title: 'ショート動画', desc: '冒頭3秒フック・60秒上限・UI安全領域ガイド・.srt字幕。' },
      { id: 'sns', badge: '1:1', title: 'SNSスライド', desc: '正方形スライド構成・文字量チェック・投稿テキスト出力。' },
      { id: 'animation', badge: '4:3', title: 'アニメコンテ', desc: '定番4:3比率とオニオンスキン・リアルタイム再生。' },
    ],
    ctaHeading: 'あなたの物語を、あなたのリズムで、あなたの端末に。',
    ctaSub: '登録不要・透かしなし・課金壁なし。MITオープンソース。',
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
      board: { label: 'ボード', caption: 'カード感覚でカットを並べ替え、セリフと尺を素早く調整。' },
      canvas: { label: 'キャンバス', caption: 'シーンを自由に配置して物語全体の流れを俯瞰。' },
      scroll: { label: '縦スクロール', caption: 'スマホでのWebtoonテンポと分割位置をその場で確認。' },
    },
  },
  zh: {
    metaTag: '本地优先导演工作台 · 免登录 · MIT',
    navPhilosophy: '理念',
    navHow: '核心流程',
    navFormats: '格式',
    navGithub: 'GitHub',
    startCta: '打开工作室',
    starCta: 'Star',
    heroTitle1: '故事先行。',
    heroTitle2: '绘画可选。',
    heroSub:
      '在动笔精绘或消耗 AI 视频积分之前，先用 0 成本动态分镜锁定故事节奏。专为独立 AI 视频导演与条漫、短视频创作者打造的本地工作室。',
    heroPrimary: '打开 Frameiea 工作室',
    heroMicro: '免登录 · 本地设备保存 · 开放 AUF v3 与 .otio 格式',
    tryViewLive: '打开此视图',
    startersLabel: '一键垂类模板',
    pillars: [
      {
        num: '01',
        title: '不会画画也能开始',
        desc: '写下动作、对白、景别与时长，每个分镜格立即可播放——画技不再是讲故事的门槛。',
      },
      {
        num: '02',
        title: '渲染前先零成本定节奏',
        desc: '搭配 TTS 导读语音与 BGM 播放动态分镜，边看边微调单镜时长，满意后再精绘或生成视频。',
      },
      {
        num: '03',
        title: '文件永远掌握在自己手里',
        desc: '没有账号门槛和 24 小时失效链接。离线保存在本地目录，自由导出 .otio、条漫 PNG 与 WebM。',
      },
    ],
    philosophyLabel: 'PHILOSOPHY',
    philosophyHeading: '为讲故事的人而生，而不是堆砌复杂功能。',
    philosophyLead:
      '绘画优先的软件让编剧卡在第二格；纯聊天式 AI 工具让你在确认节奏前就花光积分。Frameiea 专注守住两者之间最关键的零成本前期节奏台。',
    builtForLabel: '专为他们打造',
    builtForItems: [
      {
        title: '独立 AI 视频导演',
        desc: '零成本动态分镜锁定节奏与 3 秒钩子，收回 MCP / ComfyUI / BYOK 镜头做 A/B 对比并导出 .otio。',
      },
      {
        title: '条漫与短视频故事创作者',
        desc: '几秒内把剧本拆成分镜与气泡，自动检查 1280px 裁切线与手机安全区，需要时再轻量草图。',
      },
      {
        title: '重视版权隐私的创作者',
        desc: '未发布脚本始终留在本地硬盘，无强制登录，使用开放 AUF v3 与可二次编辑 PNG。',
      },
    ],
    sayNoLabel: '我们刻意拒绝的事',
    sayNoItems: [
      {
        title: '强制注册登录墙',
        desc: '打开浏览器即可开始创作，本地模式永久 100% 免费。',
      },
      {
        title: '臃肿的绘画笔刷引擎',
        desc: '只保留轻量构图印章与草图，最终完稿交给专业的绘画工具。',
      },
      {
        title: '单一 AI 平台绑定',
        desc: '不绑定任何订阅积分池。自由混用任意 AI 引擎，或纯文字分镜使用。',
      },
      {
        title: '杂乱的首屏界面',
        desc: 'API 密钥、目录同步与进阶导出全部收纳在抽屉里，保持初次打开的安静纯粹。',
      },
    ],
    philosophyReadLink: '阅读完整 Frameiea 设计理念',
    stepsLabel: '3-BEAT CORE LOOP',
    stepsHeading: '从草稿剧本到锁定节奏，只需 60 秒。',
    steps: [
      {
        num: '01',
        title: '输入或粘贴剧本',
        desc: '粘贴小说或脚本文本，对白、旁白、音效与时长自动拆分成结构化分镜格。',
      },
      {
        num: '02',
        title: '零成本动态分镜调节奏',
        desc: '开启 TTS 语音与 BGM 实时预览，边播放边微调每格时长，渲染前先把节奏打磨到位。',
      },
      {
        num: '03',
        title: '回收镜头并开放交付',
        desc: '拖入草图或 AI 图片/视频镜头进行 A/B 对比，一键导出 .otio、条漫切片 PNG、WebM、PDF 或 .srt。',
      },
    ],
    formatsLabel: 'ONE STORY · FIVE PROJECTIONS',
    formatsHeading: '写一次故事，投影到五种画幅。',
    formatsSub: '随时无损切换画幅与检测规则，点击任意一行直接开始。',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: '条漫 / 漫画', desc: '手机竖屏预览、1280px 裁切提醒与 800/1600px PNG 切片导出。' },
      { id: 'film', badge: '16:9', title: 'AI 短片 / 电影', desc: '宽屏动态分镜节奏检查、A/B 视频对比与 DaVinci/Premiere (.otio) 衔接。' },
      { id: 'shorts', badge: '9:16', title: '短视频 / Reels', desc: '3 秒黄金开头、60 秒时长上限、按钮安全区与 .srt 字幕。' },
      { id: 'sns', badge: '1:1', title: '社媒图文', desc: '方形多图节奏、字数密度检查与配文打包。' },
      { id: 'animation', badge: '4:3', title: '动画分镜', desc: '经典 4:3 画幅、洋葱皮草图与实时动态预览。' },
    ],
    ctaHeading: '你的故事，你的节奏，留在你的设备里。',
    ctaSub: '无账号限制，无水印，无付费墙。MIT 开源协议。',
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
      board: { label: '看板', caption: '像卡片一样拖拽排序，直接修改台词与时长。' },
      canvas: { label: '画布', caption: '自由排布场景节点，一眼看清叙事脉络。' },
      scroll: { label: '长图预览', caption: '实时预览手机端条漫阅读节奏与裁切线。' },
    },
  },
  es: {
    metaTag: 'MESA DE DIRECCIÓN LOCAL-FIRST · SIN CUENTA · MIT',
    navPhilosophy: 'Filosofía',
    navHow: 'Flujo',
    navFormats: 'Formatos',
    navGithub: 'GitHub',
    startCta: 'Abrir Estudio',
    starCta: 'Star',
    heroTitle1: 'Primero la historia.',
    heroTitle2: 'Dibujar es opcional.',
    heroSub:
      'Fija el ritmo de tu historia a $0 antes de dibujar el arte final o quemar créditos de video IA. Una mesa de dirección local-first pensada para cineastas IA, autores de webtoon y creadores de shorts.',
    heroPrimary: 'Abrir Frameiea Studio',
    heroMicro: 'Sin cuenta · Guardado en tu dispositivo · Archivos abiertos AUF v3 y .otio',
    tryViewLive: 'Abrir esta vista',
    startersLabel: 'PLANTILLAS DE NICHO EN 1 CLIC',
    pillars: [
      {
        num: '01',
        title: 'Historia antes que dibujo',
        desc: 'Una escena con diálogo, plano y duración ya es reproducible—nunca un recuadro vacío esperando a un ilustrador.',
      },
      {
        num: '02',
        title: 'Ritmo antes que render ($0)',
        desc: 'Reproduce y ajusta duraciones en vivo con voz guía TTS y música antes de ilustrar o gastar créditos IA.',
      },
      {
        num: '03',
        title: 'Tus archivos, siempre tuyos',
        desc: 'Sin muros de registro ni enlaces que caducan. Trabaja offline en tu carpeta local y exporta a .otio, Webtoon PNG o WebM.',
      },
    ],
    philosophyLabel: 'FILOSOFÍA',
    philosophyHeading: 'Hecho para narradores, no para acumular menús.',
    philosophyLead:
      'Las apps de dibujo frenan al guionista en la segunda viñeta. Los chats de video IA queman créditos antes de probar el ritmo. Frameiea domina el espacio tranquilo entre ambos.',
    builtForLabel: 'PENSADO PARA',
    builtForItems: [
      {
        title: 'Directores independientes de video IA',
        desc: 'Ajusta el ritmo a $0, reúne tomas locales vía MCP/ComfyUI/BYOK, compara tomas A/B y conforma en DaVinci/Premiere (.otio).',
      },
      {
        title: 'Autores de Webtoon y Shorts',
        desc: 'Divide guiones en viñetas y globos al instante, revisa cortes de 1280px o zonas seguras móviles y boceta solo cuando quieras.',
      },
      {
        title: 'Creadores que protegen su obra',
        desc: 'Tus guiones inéditos se quedan en tu equipo, con archivos abiertos AUF v3 y PNGs remixables.',
      },
    ],
    sayNoLabel: 'A QUÉ DECIMOS QUE NO',
    sayNoItems: [
      {
        title: 'Muros de registro obligatorios',
        desc: 'Abre el navegador y empieza al segundo. El modo local es 100% gratis para siempre.',
      },
      {
        title: 'Motores pesados de pinceles',
        desc: 'Sellos de encuadre y bocetos rápidos: termina el arte final en tu programa de dibujo favorito.',
      },
      {
        title: 'Atadura a un solo proveedor IA',
        desc: 'Combina cualquier motor de video o trabaja sin IA en absoluto.',
      },
      {
        title: 'Pantallas saturadas al entrar',
        desc: 'Claves API, sincronización y exportaciones avanzadas esperan ordenadas en paneles opcionales.',
      },
    ],
    philosophyReadLink: 'Leer la filosofía completa de Frameiea',
    stepsLabel: 'CICLO DE 3 PASOS',
    stepsHeading: 'Del guion en bruto al ritmo cerrado en menos de 60 segundos.',
    steps: [
      {
        num: '01',
        title: 'Escribe o pega tu guion',
        desc: 'Pega tu historia o diálogo. Escenas, tiempos, narración y efectos se estructuran automáticamente.',
      },
      {
        num: '02',
        title: 'Fija el ritmo a $0',
        desc: 'Reproduce la animática con TTS y música, y ajusta la duración de cada plano en vivo antes de renderizar.',
      },
      {
        num: '03',
        title: 'Reúne tomas y exporta abierto',
        desc: 'Añade bocetos o tomas IA, compara versiones A/B y exporta .otio, PNGs de webtoon, WebM, PDF o .srt.',
      },
    ],
    formatsLabel: 'UNA HISTORIA · CINCO PROYECCIONES',
    formatsHeading: 'Escribe una vez. Proyecta a cualquier pantalla.',
    formatsSub: 'Cambia de formato sin rehacer tus escenas. Elige uno para empezar al instante.',
    formatCards: [
      { id: 'webtoon', badge: '3:4', title: 'Webtoon / Cómic', desc: 'Vista vertical móvil, avisos de corte 1280px y PNGs de 800/1600px.' },
      { id: 'film', badge: '16:9', title: 'Cine y Video IA', desc: 'Ritmo panorámico, comparación A/B de tomas y conformado .otio.' },
      { id: 'shorts', badge: '9:16', title: 'Shorts y Reels', desc: 'Gancho de 3s, límite de 60s, zonas seguras móviles y subtítulos .srt.' },
      { id: 'sns', badge: '1:1', title: 'Carrusel SNS', desc: 'Diapositivas cuadradas, densidad de texto y textos listos.' },
      { id: 'animation', badge: '4:3', title: 'Animación', desc: 'Proporción clásica 4:3 con papel cebolla y reproducción en vivo.' },
    ],
    ctaHeading: 'Tu historia. Tu ritmo. Tu dispositivo.',
    ctaSub: 'Sin cuentas, sin marcas de agua y sin límites. Código abierto MIT.',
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
      board: { label: 'Tablero', caption: 'Ordena escenas como tarjetas y edita diálogos y tiempos al instante.' },
      canvas: { label: 'Lienzo', caption: 'Distribuye escenas libremente y visualiza el arco narrativo completo.' },
      scroll: { label: 'Scroll', caption: 'Previsualiza el ritmo vertical y los cortes del webtoon como en el móvil.' },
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
            <a href="#philosophy" className="transition-colors hover:text-[#f3f4f6]">
              {c.navPhilosophy}
            </a>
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
                src={resolvePublicUrl(`./previews/${lang}/${previewTab}.png`)}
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

          {/* 1-Click Niche Starter Templates Bar (Localized Across All 5 Languages) */}
          <div
            data-testid="landing-starters-bar"
            className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#23262f] bg-[#121419]/70 px-3.5 py-2.5"
          >
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#6b7280]">
              {c.startersLabel}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {STARTER_TEMPLATES.map((tpl) => {
                const display = getStarterTemplateDisplay(tpl, lang)
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() =>
                      launch(`template_${tpl.id}`, { format: tpl.format, template: tpl.id })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#23262f] bg-[#0c0d10] px-2.5 py-1 text-xs text-[#d1d5db] transition-colors hover:border-[#3b82f6]/60 hover:text-white"
                  >
                    <span className="font-mono text-[10px] text-[#60a5fa]">{display.badge}</span>
                    <span>{display.shortTitle}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 3-Pillar Philosophy Strip (Fully Localized, Zero Buzzword Clutter) */}
          <div
            data-testid="landing-pillars-strip"
            className="mt-4 grid grid-cols-1 divide-y divide-[#23262f] rounded-xl border border-[#23262f] bg-[#0c0d10]/80 md:grid-cols-3 md:divide-x md:divide-y-0"
          >
            {c.pillars.map((pillar) => (
              <div key={pillar.num} className="px-4 py-3.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-semibold tabular-nums text-[#60a5fa]">
                    {pillar.num}
                  </span>
                  <span className="text-xs font-semibold text-[#f3f4f6]">{pillar.title}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#9ca3af]">{pillar.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Philosophy & Niche Focus Manifesto Section */}
        <section
          id="philosophy"
          data-testid="landing-philosophy-section"
          className="border-t border-[#23262f]"
        >
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
            <div className="mb-10 max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#60a5fa]">
                {c.philosophyLabel}
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#f3f4f6] sm:text-3xl">
                {c.philosophyHeading}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#9ca3af]">{c.philosophyLead}</p>
            </div>

            <div className="grid grid-cols-1 divide-y divide-[#23262f] border-y border-[#23262f] md:grid-cols-2 md:divide-x md:divide-y-0">
              {/* Built For */}
              <div className="py-7 md:pr-8">
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#60a5fa]">
                  {c.builtForLabel}
                </p>
                <ul className="mt-4 space-y-4">
                  {c.builtForItems.map((item) => (
                    <li key={item.title} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#3b82f6]" />
                      <div>
                        <h3 className="text-sm font-semibold text-[#f3f4f6]">{item.title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#9ca3af] sm:text-sm">
                          {item.desc}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Deliberate Anti-Goals */}
              <div className="py-7 md:pl-8">
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#8b92a2]">
                  {c.sayNoLabel}
                </p>
                <ul className="mt-4 space-y-4">
                  {c.sayNoItems.map((item) => (
                    <li key={item.title} className="flex items-start gap-2.5">
                      <Minus className="mt-0.5 h-4 w-4 shrink-0 text-[#6b7280]" />
                      <div>
                        <h3 className="text-sm font-semibold text-[#d1d5db]">{item.title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#8b92a2] sm:text-sm">
                          {item.desc}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <a
                href={SITE_CONFIG.philosophyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#60a5fa] transition-colors hover:text-[#93c5fd]"
              >
                <span>{c.philosophyReadLink}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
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
