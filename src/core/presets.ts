import type { Lang } from '@/i18n'
import {
  FRAMEIEA_FORMATS,
  getAspectRatioClass,
  getFormatDisplay,
  getFormatMeta,
  type FrameieaFormatId,
  type FrameieaFormatMeta,
} from '@/core/formats'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'
import type {
  StoryboardAspectRatio,
  StoryboardCut,
  StoryboardDocument,
  StoryboardPreset,
} from '@/types/storyboard'

export type FrameieaPresetKey = FrameieaFormatId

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

export const FRAMEIEA_PRESETS: FrameieaPresetMeta[] = FRAMEIEA_FORMATS.map((fmt: FrameieaFormatMeta) => ({
  key: fmt.id,
  label: fmt.label,
  labelKo: fmt.labelKo,
  badge: fmt.badge,
  badgeKo: fmt.badgeKo,
  preset: fmt.preset,
  defaultAspectRatio: fmt.targetAspectRatio,
  defaultGutterPx: fmt.defaultGutterPx,
  fps: fmt.defaultFps,
  description: fmt.description,
  descriptionKo: fmt.descriptionKo,
}))

export function getPresetDisplay(meta: FrameieaPresetMeta, lang: Lang) {
  return getFormatDisplay(getFormatMeta(meta.key), lang)
}

export { getAspectRatioClass }

export function createFormatStarterCuts(
  formatId: FrameieaPresetKey,
  lang: Lang = 'en',
): StoryboardCut[] {
  const isKo = lang === 'ko'

  if (formatId === 'shorts') {
    return [
      createEmptyCut(0, {
        direction: {
          shotSize: 'CU',
          cameraAngle: 'Eye',
          durationMs: 1800,
        },
        narrative: {
          act: 'intro',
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
          durationMs: 2500,
        },
        narrative: {
          act: 'event',
          action: isKo
            ? '핵심 포인트 전개 — 빠른 컷 전환'
            : 'Core point reveal — snappy cut transition',
          dialogue: isKo ? '이게 핵심입니다.' : 'Here is the key.',
          narration: '',
          sfx: '',
          caption: '',
        },
      }),
      createEmptyCut(2, {
        direction: {
          shotSize: 'CU',
          cameraAngle: 'Eye',
          durationMs: 2200,
        },
        narrative: {
          act: 'climax',
          action: isKo
            ? '결론 및 다음 편/저장 유도 CTA'
            : 'Payoff & save/follow call-to-action',
          dialogue: '',
          narration: isKo ? '지금 바로 시도해 보세요.' : 'Try this in your next project.',
          sfx: '',
          caption: isKo ? '저장 & 팔로우' : 'Save & Follow',
        },
      }),
    ]
  }

  return [
    createEmptyCut(0, {
      direction: {
        shotSize: 'EWS',
        cameraAngle: 'High',
        durationMs: 2500,
      },
      narrative: {
        act: 'intro',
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
        durationMs: 2500,
      },
      narrative: {
        act: 'event',
        action: isKo
          ? '인물의 첫 액션 및 주요 대사'
          : "Character's first action and key line",
        dialogue: isKo ? '이제 시작해볼까.' : "Let's begin.",
        narration: '',
        sfx: '',
        caption: '',
      },
    }),
    createEmptyCut(2, {
      direction: {
        shotSize: 'CU',
        cameraAngle: 'Low',
        durationMs: 2500,
      },
      narrative: {
        act: 'tension',
        action: isKo
          ? '전환점 — 긴장감을 높이는 표정 클로즈업'
          : 'Turning point — close-up raising dramatic tension',
        dialogue: '',
        narration: isKo ? '그 순간 모든 것이 바뀌었다.' : 'In that moment, everything shifted.',
        sfx: '',
        caption: '',
      },
    }),
  ]
}

export function createPresetDocument(
  presetKey: FrameieaPresetKey,
  customTitle?: string,
  lang: Lang = 'en',
): StoryboardDocument {
  const isKo = lang === 'ko'
  const meta = getFormatMeta(presetKey)
  const display = getFormatDisplay(meta, lang)
  const doc = createEmptyStoryboard('local-project', {
    title: customTitle?.trim() || (isKo ? `새 ${display.label}` : `New ${display.label}`),
    preset: meta.preset,
    fps: meta.defaultFps,
    defaultAspectRatio: meta.targetAspectRatio,
    defaultGutterPx: meta.defaultGutterPx,
    activeFormat: meta.id,
  })

  const starterCuts = createFormatStarterCuts(meta.id, lang).slice(0, 2)
  return { ...doc, cuts: starterCuts }
}
