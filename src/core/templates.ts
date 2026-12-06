/**
 * Real-world 1-click starter templates for Frameiea.
 * Designed so first-time visitors (from search, Reddit, YouTube, or shared links)
 * experience the full story-to-export workflow in under 10 seconds.
 */
import { createEmptyCut, createEmptyStoryboard, makeStoryboardId } from '@/core/schema'
import type { Lang } from '@/i18n'
import type { FrameieaFormatId, StoryboardDocument } from '@/types/storyboard'

export type StarterTemplateId = 'ai-shorts' | 'webtoon-ep1' | 'youtube-ad' | 'sns-carousel'

export interface StarterTemplateMeta {
  id: StarterTemplateId
  format: FrameieaFormatId
  title: string
  titleKo: string
  badge: string
  badgeKo: string
  description: string
  descriptionKo: string
}

export const STARTER_TEMPLATES: StarterTemplateMeta[] = [
  {
    id: 'ai-shorts',
    format: 'shorts',
    title: '30s AI Viral Shorts (Kling / Veo)',
    titleKo: '30초 AI 쇼츠 (Kling · Veo 프롬프트)',
    badge: '9:16 · AI',
    badgeKo: '9:16 · AI',
    description: 'Pre-filled Style Bible + 3s hook + 4 cuts ready for Kling/Veo/Runway & SRT export.',
    descriptionKo: '스타일 가이드 + 3초 훅 + 4컷 구성. 바로 Kling/Veo 프롬프트와 SRT 자막 내보내기 가능.',
  },
  {
    id: 'webtoon-ep1',
    format: 'webtoon',
    title: 'Webtoon Ep.1 Dramatic Opening',
    titleKo: '웹툰 1화 오프닝 콘티',
    badge: '3:4 · Scroll',
    badgeKo: '3:4 · 세로',
    description: '4 vertical-scroll cuts with speech bubbles, narration box, SFX, and pacing gutters.',
    descriptionKo: '말풍선·나레이션·효과음·컷 간격이 잡힌 세로 스크롤 4컷 오프닝 템플릿.',
  },
  {
    id: 'youtube-ad',
    format: 'film',
    title: '30s Product / SaaS Launch Promo',
    titleKo: '30초 제품·서비스 홍보 영상',
    badge: '16:9 · Film',
    badgeKo: '16:9 · 영상',
    description: 'Problem → Reveal → Demo → CTA widescreen storyboard with camera directions.',
    descriptionKo: '문제 제기 → 해결 → 데모 → CTA 흐름의 16:9 와이드스크린 콘티.',
  },
  {
    id: 'sns-carousel',
    format: 'sns',
    title: '5-Slide Instagram / LinkedIn Carousel',
    titleKo: '5장 인스타·링크드인 카드뉴스',
    badge: '1:1 · SNS',
    badgeKo: '1:1 · 카드',
    description: 'Hook cover, 3 crisp insights, and closing CTA slide optimized for square feeds.',
    descriptionKo: '표지 훅 + 핵심 인사이트 3장 + 마무리 CTA 구성의 정사각형 카드뉴스.',
  },
]

export function isStarterTemplateId(value: string | null | undefined): value is StarterTemplateId {
  return STARTER_TEMPLATES.some((tpl) => tpl.id === value)
}

export function createTemplateDocument(
  templateId: StarterTemplateId,
  lang: Lang = 'en',
): StoryboardDocument {
  const isKo = lang === 'ko'

  if (templateId === 'ai-shorts') {
    const base = createEmptyStoryboard(makeStoryboardId('sb'), {
      title: isKo ? '30초 AI 쇼츠 — 네온 배달원' : '30s AI Shorts — Neon Courier',
      preset: 'shorts',
      defaultAspectRatio: '9:16',
      defaultGutterPx: 32,
      fps: 30,
      activeFormat: 'shorts',
      styleBible: {
        visualStyle:
          'Cinematic cyberpunk anime realism, rainy neon Seoul alley, 35mm anamorphic lens, wet asphalt reflections, moody teal and amber lighting',
        negativePrompt: 'blurry face, extra fingers, watermark, low-res text, flat lighting',
        genre: 'Sci-Fi Short Film',
        continuityNotes:
          'Lead wears a weathered cobalt rain jacket with a glowing silver visor; keep rain streaks consistent across all shots.',
      },
    })

    return {
      ...base,
      cuts: [
        createEmptyCut(0, {
          direction: {
            shotSize: 'CU',
            cameraAngle: 'Eye',
            cameraMove: 'Push In',
            durationMs: 2400,
            aspectRatio: '9:16',
          },
          narrative: {
            act: 'intro',
            action: isKo
              ? '3초 훅: 빗방울이 떨어지는 네온 바이저 위로 카운트다운 00:10이 붉게 점멸한다.'
              : '3s Hook: Raindrops hit a glowing visor as a red 00:10 countdown flashes across the glass.',
            dialogue: '',
            narration: isKo
              ? '배달 제한 시간은 딱 10초 남았습니다.'
              : 'Only ten seconds left before the drop locks.',
            sfx: isKo ? '삐— 삐—' : 'Beep— beep—',
            caption: isKo ? '제한시간 10초' : '10 SECONDS LEFT',
          },
          visuals: {
            candidates: [],
            overlays: [
              {
                id: makeStoryboardId('ov'),
                type: 'subtitle',
                x: 50,
                y: 22,
                text: isKo ? '제한시간 10초' : '10 SECONDS LEFT',
              },
            ],
          },
        }),
        createEmptyCut(1, {
          direction: {
            shotSize: 'WS',
            cameraAngle: 'Low',
            cameraMove: 'Tracking',
            durationMs: 3200,
            aspectRatio: '9:16',
          },
          narrative: {
            act: 'event',
            action: isKo
              ? '코발트 블루 우비를 입은 배달원이 젖은 옥상 간판 사이를 전력 질주하며 도약한다.'
              : 'The courier in a cobalt rain jacket sprints across wet rooftop neon signs and leaps the gap.',
            dialogue: '',
            narration: isKo
              ? '지름길은 오직 옥상뿐.'
              : 'The rooftops are the only shortcut.',
            sfx: isKo ? '철퍽— 쉭!' : 'Splash— whoosh!',
            caption: '',
          },
        }),
        createEmptyCut(2, {
          direction: {
            shotSize: 'MS',
            cameraAngle: 'Dutch',
            cameraMove: 'Whip Pan',
            durationMs: 2800,
            aspectRatio: '9:16',
          },
          narrative: {
            act: 'tension',
            action: isKo
              ? '보안 드론 서치라이트가 배달원을 비추지만, 슬라이딩으로 셔터 아래를 통과한다.'
              : 'A security drone spotlight locks on, but the courier slides cleanly beneath a closing steel shutter.',
            dialogue: isKo ? '아직 안 늦었어!' : 'Not too late yet!',
            narration: '',
            sfx: isKo ? '끼이익— 쾅!' : 'Screech— slam!',
            caption: '',
          },
        }),
        createEmptyCut(3, {
          direction: {
            shotSize: 'ECU',
            cameraAngle: 'High',
            cameraMove: 'Static',
            durationMs: 2600,
            aspectRatio: '9:16',
          },
          narrative: {
            act: 'climax',
            action: isKo
              ? '00:01에 금속 케이스가 테이블 위에 놓이며 초록색 승인 불빛이 켜진다.'
              : 'At 00:01 the metal case lands on the counter and flashes green: DELIVERY CONFIRMED.',
            dialogue: isKo ? '배달 완료.' : 'Delivery complete.',
            narration: isKo
              ? '다음 화가 궁금하다면 구독!'
              : 'Follow for Part 2.',
            sfx: isKo ? '딩동—' : 'Chime—',
            caption: isKo ? '배달 완료 00:01' : 'CONFIRMED 00:01',
          },
        }),
      ],
    }
  }

  if (templateId === 'webtoon-ep1') {
    const base = createEmptyStoryboard(makeStoryboardId('sb'), {
      title: isKo ? '웹툰 1화 — 마지막 열차' : 'Webtoon Ep.1 — The Last Train',
      preset: 'webtoon',
      defaultAspectRatio: 'webtoon',
      defaultGutterPx: 64,
      activeFormat: 'webtoon',
      styleBible: {
        visualStyle: 'Korean webtoon lineart, crisp cel shading, cool midnight blue palette with warm tungsten highlights',
        genre: 'Urban Fantasy Webtoon',
      },
    })

    return {
      ...base,
      cuts: [
        createEmptyCut(0, {
          direction: { shotSize: 'EWS', cameraAngle: 'High', gutterAfterPx: 80, aspectRatio: 'webtoon' },
          narrative: {
            act: 'intro',
            action: isKo
              ? '자정 12시 01분, 텅 빈 지하철 승강장. 전광판에 존재하지 않는 "0번 열차"가 뜬다.'
              : '12:01 AM on an empty subway platform. The departure board flickers: "TRAIN 0 — ARRIVING."',
            dialogue: '',
            narration: isKo
              ? '막차를 놓친 줄 알았던 밤이었다.'
              : 'I thought I had missed the last train home.',
            sfx: isKo ? '지직—' : 'Bzzzt—',
            caption: '',
          },
          visuals: {
            candidates: [],
            overlays: [
              {
                id: makeStoryboardId('ov'),
                type: 'narration_box',
                x: 50,
                y: 18,
                text: isKo ? '막차를 놓친 줄 알았던 밤이었다.' : 'I thought I had missed the last train.',
              },
            ],
          },
        }),
        createEmptyCut(1, {
          direction: { shotSize: 'MS', cameraAngle: 'Eye', gutterAfterPx: 56, aspectRatio: 'webtoon' },
          narrative: {
            act: 'event',
            action: isKo
              ? '주인공이 이어폰을 빼며 어두운 터널 쪽을 바라본다. 바람이 코트 자락을 휘날린다.'
              : 'The protagonist pulls out an earbud and stares into the dark tunnel as wind whips their coat.',
            dialogue: isKo ? '0번 열차...? 그런 노선이 있었나?' : 'Train 0...? Since when does that exist?',
            narration: '',
            sfx: isKo ? '쿠구구구—' : 'Rumble—',
            caption: '',
          },
          visuals: {
            candidates: [],
            overlays: [
              {
                id: makeStoryboardId('ov'),
                type: 'speech_bubble',
                x: 68,
                y: 26,
                text: isKo ? '0번 열차...?\n그런 노선이 있었나?' : 'Train 0...?\nSince when?',
              },
            ],
          },
        }),
        createEmptyCut(2, {
          direction: { shotSize: 'CU', cameraAngle: 'Low', gutterAfterPx: 72, aspectRatio: 'webtoon' },
          narrative: {
            act: 'tension',
            action: isKo
              ? '열차 문이 열리고, 승객 대신 수백 개의 반짝이는 종이학이 승강장으로 쏟아져 나온다.'
              : 'The doors slide open—no passengers, just hundreds of glowing origami cranes pouring onto the platform.',
            dialogue: '',
            narration: '',
            sfx: isKo ? '파드득—!' : 'Flutter—!',
            caption: '',
          },
        }),
        createEmptyCut(3, {
          direction: { shotSize: 'ECU', cameraAngle: 'Eye', gutterAfterPx: 64, aspectRatio: 'webtoon' },
          narrative: {
            act: 'climax',
            action: isKo
              ? '열차 안쪽 어둠 속에서 누군가 티켓을 내밀며 미소 짓는다.'
              : 'Inside the dim carriage, a smiling conductor extends a golden ticket.',
            dialogue: isKo ? '기다리고 있었습니다. 타시죠.' : 'We have been waiting for you. Step aboard.',
            narration: '',
            sfx: '',
            caption: '',
          },
          visuals: {
            candidates: [],
            overlays: [
              {
                id: makeStoryboardId('ov'),
                type: 'speech_bubble',
                x: 36,
                y: 72,
                text: isKo ? '기다리고 있었습니다.\n타시죠.' : 'We have been waiting.\nStep aboard.',
              },
            ],
          },
        }),
      ],
    }
  }

  if (templateId === 'youtube-ad') {
    const base = createEmptyStoryboard(makeStoryboardId('sb'), {
      title: isKo ? '30초 제품 런칭 프로모 영상' : '30s Product Launch Promo',
      preset: 'standard',
      defaultAspectRatio: '16:9',
      defaultGutterPx: 32,
      fps: 24,
      activeFormat: 'film',
      styleBible: {
        visualStyle: 'Clean modern tech commercial, soft studio daylight, crisp UI close-ups, minimal desk aesthetic',
        genre: 'Product Launch Video',
      },
    })

    return {
      ...base,
      cuts: [
        createEmptyCut(0, {
          direction: { shotSize: 'MS', cameraAngle: 'Eye', durationMs: 3500, aspectRatio: '16:9' },
          narrative: {
            act: 'intro',
            action: isKo
              ? '문제 제기: 수십 개의 탭과 복잡한 툴 사이에서 지친 크리에이터의 책상.'
              : 'Problem: A creator overwhelmed by twenty open tabs and cluttered design tools.',
            dialogue: '',
            narration: isKo
              ? '아이디어는 1분이면 떠오르는데, 정리하는 데 왜 3시간이 걸릴까요?'
              : 'Great ideas take a minute. Why does planning them still take three hours?',
            sfx: isKo ? '한숨—' : 'Sigh—',
            caption: '',
          },
        }),
        createEmptyCut(1, {
          direction: { shotSize: 'CU', cameraAngle: 'High', cameraMove: 'Push In', durationMs: 4000, aspectRatio: '16:9' },
          narrative: {
            act: 'event',
            action: isKo
              ? '해결책 등장: 화면이 깔끔하게 전환되며 대본이 1초 만에 구조화된 컷 카드로 분할된다.'
              : 'Reveal: Screen snaps clean as a rough script auto-splits into structured visual cuts.',
            dialogue: '',
            narration: isKo
              ? '대본만 붙여넣으세요. 컷 분할부터 타이밍까지 자동으로 정리됩니다.'
              : 'Paste your script once. Cuts, pacing, and dialogue organize themselves.',
            sfx: isKo ? '탁— 스르륵' : 'Click— whoosh',
            caption: '',
          },
        }),
        createEmptyCut(2, {
          direction: { shotSize: 'WS', cameraAngle: 'Eye', cameraMove: 'Pan', durationMs: 4500, aspectRatio: '16:9' },
          narrative: {
            act: 'tension',
            action: isKo
              ? '데모: 웹툰(3:4), 쇼츠(9:16), 영상(16:9) 포맷을 클릭 한 번으로 오가는 화면.'
              : 'Demo: One click switches the exact same story between Webtoon, Shorts, and Film.',
            dialogue: '',
            narration: isKo
              ? '하나의 스토리로 웹툰, 쇼츠, AI 영상 프롬프트까지 한 번에 내보내세요.'
              : 'Export to PNG, PDF, SRT subtitles, and AI video prompts in a single click.',
            sfx: '',
            caption: '',
          },
        }),
        createEmptyCut(3, {
          direction: { shotSize: 'MS', cameraAngle: 'Eye', durationMs: 3000, aspectRatio: '16:9' },
          narrative: {
            act: 'climax',
            action: isKo
              ? 'CTA 엔딩 카드: 로고와 "설치 없이 무료 시작하기 — frameiea.com" 문구.'
              : 'CTA End Card: Brand logo with "Start free in your browser — frameiea.com".',
            dialogue: '',
            narration: isKo
              ? '로그인 없이 지금 바로 시작하세요.'
              : 'No login required. Try it right now.',
            sfx: isKo ? '맑은 차임벨' : 'Crisp chime',
            caption: 'frameiea.com',
          },
        }),
      ],
    }
  }

  // sns-carousel
  const base = createEmptyStoryboard(makeStoryboardId('sb'), {
    title: isKo ? '5장 카드뉴스 — 스토리보드 3단계 공식' : '5-Slide Carousel — 3-Step Storyboard Formula',
    preset: 'standard',
    defaultAspectRatio: '1:1',
    defaultGutterPx: 28,
    activeFormat: 'sns',
  })

  return {
    ...base,
    cuts: [
      createEmptyCut(0, {
        direction: { shotSize: 'CU', aspectRatio: '1:1' },
        narrative: {
          act: 'intro',
          action: isKo ? '표지 1/5: 굵은 타이포그래피와 대비 강한 배경.' : 'Cover 1/5: Bold typography on high-contrast card.',
          dialogue: '',
          narration: '',
          sfx: '',
          caption: isKo
            ? '그림 못 그려도 10분 만에 끝내는 스토리보드 3단계 공식 →'
            : 'The 3-Step Storyboard Formula (No Drawing Needed) →',
        },
      }),
      createEmptyCut(1, {
        direction: { shotSize: 'MS', aspectRatio: '1:1' },
        narrative: {
          act: 'event',
          action: isKo ? '슬라이드 2/5: 1단계 — 그림보다 대사·호흡 먼저 쓰기.' : 'Slide 2/5: Step 1 — Write beats & dialogue before drawing.',
          dialogue: '',
          narration: '',
          sfx: '',
          caption: isKo
            ? '1. 컷부터 그리지 마세요. 한 줄 행동 + 대사로 먼저 쪼개면 수정 시간이 80% 줄어듭니다.'
            : '1. Never start by drawing. Split 1-line actions + dialogue first to cut revision time by 80%.',
        },
      }),
      createEmptyCut(2, {
        direction: { shotSize: 'MS', aspectRatio: '1:1' },
        narrative: {
          act: 'event',
          action: isKo ? '슬라이드 3/5: 2단계 — 샷 크기(EWS/MS/CU)로 리듬 만들기.' : 'Slide 3/5: Step 2 — Alternate shot sizes (WS → MS → CU) for rhythm.',
          dialogue: '',
          narration: '',
          sfx: '',
          caption: isKo
            ? '2. 같은 샷이 3번 연속 나오면 지루해집니다. 풀샷과 클로즈업을 번갈아 배치하세요.'
            : '2. Three identical shots in a row kill pacing. Alternate wide establishing frames with tight close-ups.',
        },
      }),
      createEmptyCut(3, {
        direction: { shotSize: 'MS', aspectRatio: '1:1' },
        narrative: {
          act: 'tension',
          action: isKo ? '슬라이드 4/5: 3단계 — 스타일 가이드 고정 후 AI·작업자에게 넘기기.' : 'Slide 4/5: Step 3 — Lock one Style Bible before handing off to AI or artists.',
          dialogue: '',
          narration: '',
          sfx: '',
          caption: isKo
            ? '3. 스타일과 캐릭터 설명을 한 번만 적어두면 모든 컷의 일관성이 유지됩니다.'
            : '3. Write your visual style once so every AI prompt or artist handoff stays consistent.',
        },
      }),
      createEmptyCut(4, {
        direction: { shotSize: 'CU', aspectRatio: '1:1' },
        narrative: {
          act: 'climax',
          action: isKo ? '슬라이드 5/5: 저장·공유 유도 + 무료 툴 링크.' : 'Slide 5/5: Save/Share CTA + free browser tool link.',
          dialogue: '',
          narration: '',
          sfx: '',
          caption: isKo
            ? '저장해 두고 다음 기획 때 써보세요. 무료 오픈소스 스튜디오: frameiea.com'
            : 'Bookmark this for your next project. Free local-first studio: frameiea.com',
        },
      }),
    ],
  }
}
