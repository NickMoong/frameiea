import type { Lang } from '@/i18n'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'
import type {
  StoryboardAspectRatio,
  StoryboardDocument,
  StoryboardPreset,
} from '@/types/storyboard'

export type FrameieaPresetKey = 'webtoon' | 'film' | 'shorts' | 'sns' | 'animation'

export interface FrameieaPresetMeta {
  key: FrameieaPresetKey
  label: string
  labelKo: string
  badge: string
  badgeKo: string
  preset: StoryboardPreset
  defaultAspectRatio: StoryboardAspectRatio
  defaultGutterPx: number
  fps: number
  description: string
  descriptionKo: string
}

export const FRAMEIEA_PRESETS: FrameieaPresetMeta[] = [
  {
    key: 'webtoon',
    label: 'Webtoon / Comic',
    labelKo: '웹툰 콘티',
    badge: '3:4 Vertical',
    badgeKo: '3:4 세로',
    preset: 'webtoon',
    defaultAspectRatio: 'webtoon',
    defaultGutterPx: 56,
    fps: 24,
    description: '3:4 vertical scroll · cut gutters & 800/1600px slice',
    descriptionKo: '3:4 세로 스크롤 · 컷 여백 & 800/1600px 분할',
  },
  {
    key: 'film',
    label: 'Video / Film (16:9)',
    labelKo: '영상 / 영화 (16:9)',
    badge: '16:9 Wide',
    badgeKo: '16:9 와이드',
    preset: 'standard',
    defaultAspectRatio: '16:9',
    defaultGutterPx: 32,
    fps: 24,
    description: 'Widescreen shotlist · cut timing & animatic',
    descriptionKo: '와이드 샷리스트 · 컷별 시간 & 애니매틱',
  },
  {
    key: 'shorts',
    label: 'Shorts / Reels (9:16)',
    labelKo: '쇼츠 / 릴스 (9:16)',
    badge: '9:16 Vertical',
    badgeKo: '9:16 숏폼',
    preset: 'shorts',
    defaultAspectRatio: '9:16',
    defaultGutterPx: 32,
    fps: 30,
    description: 'Vertical short-form · fast-paced storyboard',
    descriptionKo: '세로 숏폼 영상 · 빠른 템포 콘티',
  },
  {
    key: 'sns',
    label: 'Carousel / Social (1:1)',
    labelKo: '카드뉴스 / SNS (1:1)',
    badge: '1:1 Square',
    badgeKo: '1:1 정방형',
    preset: 'standard',
    defaultAspectRatio: '1:1',
    defaultGutterPx: 24,
    fps: 24,
    description: 'Square slides · Instagram & carousel planning',
    descriptionKo: '정방형 슬라이드 · 인스타/캐러셀 기획',
  },
  {
    key: 'animation',
    label: 'Animation (4:3)',
    labelKo: '애니메이션 (4:3)',
    badge: '4:3 Classic',
    badgeKo: '4:3 클래식',
    preset: 'animation',
    defaultAspectRatio: '4:3',
    defaultGutterPx: 32,
    fps: 24,
    description: 'Classic 4:3 board · rough sketch focused',
    descriptionKo: '클래식 4:3 보드 · 러프 스케치 중심',
  },
]

export function getPresetDisplay(meta: FrameieaPresetMeta, lang: Lang) {
  return {
    label: lang === 'ko' ? meta.labelKo : meta.label,
    badge: lang === 'ko' ? meta.badgeKo : meta.badge,
    description: lang === 'ko' ? meta.descriptionKo : meta.description,
  }
}

export function getAspectRatioClass(ratio?: StoryboardAspectRatio): string {
  switch (ratio) {
    case '16:9':
      return 'aspect-video'
    case '9:16':
      return 'aspect-[9/16]'
    case '1:1':
      return 'aspect-square'
    case 'webtoon':
      return 'aspect-[3/4]'
    case '4:3':
    default:
      return 'aspect-[4/3]'
  }
}

export function createPresetDocument(
  presetKey: FrameieaPresetKey,
  customTitle?: string,
  lang: Lang = 'en',
): StoryboardDocument {
  const isKo = lang === 'ko'
  const meta = FRAMEIEA_PRESETS.find((p) => p.key === presetKey) ?? FRAMEIEA_PRESETS[0]
  const display = getPresetDisplay(meta, lang)
  const base = createEmptyStoryboard('local-project', {
    title: customTitle?.trim() || (isKo ? `새 ${display.label}` : `New ${display.label}`),
    preset: meta.preset,
    fps: meta.fps,
  })

  const doc: StoryboardDocument = {
    ...base,
    defaultAspectRatio: meta.defaultAspectRatio,
    defaultGutterPx: meta.defaultGutterPx,
  }

  const starterCuts =
    presetKey === 'shorts'
      ? [
          createEmptyCut(0, {
            direction: {
              shotSize: 'CU',
              cameraAngle: 'Eye',
              aspectRatio: meta.defaultAspectRatio,
              durationMs: 1800,
              gutterAfterPx: meta.defaultGutterPx,
            },
            narrative: {
              action: isKo
                ? '훅(Hook): 시선을 끄는 첫 장면이나 질문 자막'
                : 'Hook: Eye-catching opening frame or question caption',
              dialogue: '',
              narration: isKo ? '딱 3초만 집중해보세요.' : 'Give me just 3 seconds.',
              sfx: isKo ? '쉭—' : 'Whoosh—',
              caption: '',
            },
          }),
          createEmptyCut(1, {
            direction: {
              shotSize: 'MS',
              cameraAngle: 'Eye',
              cameraMove: 'Zoom In',
              aspectRatio: meta.defaultAspectRatio,
              durationMs: 2500,
              gutterAfterPx: meta.defaultGutterPx,
            },
            narrative: {
              action: isKo
                ? '핵심 포인트 전개 — 빠른 컷 전환'
                : 'Core point reveal — snappy cut transition',
              dialogue: isKo ? '이게 핵심입니다.' : 'Here is the key.',
              narration: '',
              sfx: '',
              caption: '',
            },
          }),
        ]
      : [
          createEmptyCut(0, {
            direction: {
              shotSize: 'EWS',
              cameraAngle: 'High',
              aspectRatio: meta.defaultAspectRatio,
              durationMs: 2500,
              gutterAfterPx: meta.defaultGutterPx,
            },
            narrative: {
              action: isKo
                ? '오프닝 — 공간과 분위기를 보여주는 설정 샷'
                : 'Opening — establishing shot showing space and mood',
              dialogue: '',
              narration: '',
              sfx: '',
              caption: '',
            },
          }),
          createEmptyCut(1, {
            direction: {
              shotSize: 'MS',
              cameraAngle: 'Eye',
              aspectRatio: meta.defaultAspectRatio,
              durationMs: 2500,
              gutterAfterPx: meta.defaultGutterPx,
            },
            narrative: {
              action: isKo
                ? '인물의 첫 액션 및 주요 대사'
                : "Character's first action and key line",
              dialogue: isKo ? '이제 시작해볼까.' : "Let's begin.",
              narration: '',
              sfx: '',
              caption: '',
            },
          }),
        ]

  return { ...doc, cuts: starterCuts }
}
