/**
 * Real-world 1-click starter templates for Frameiea.
 * Each flagship template ships with lightweight local rough-conti / storyboard visuals
 * in `public/samples/` so first-time visitors experience a production-grade workflow immediately.
 */
import { createEmptyCut, createEmptyStoryboard, makeStoryboardId } from '@/core/schema'
import { getDefaultSketchViewBox } from '@/core/sketchSvg'
import { buildStampStrokes, type StoryStampId } from '@/core/stamps'
import type { Lang } from '@/i18n'
import type {
  CutSketch,
  FrameieaFormatId,
  StoryboardAspectRatio,
  StoryboardDocument,
} from '@/types/storyboard'

function makeTemplateSketch(
  ratio: StoryboardAspectRatio,
  stamps: Array<{ id: StoryStampId; color?: string }>,
): CutSketch {
  const viewBox = getDefaultSketchViewBox(ratio)
  return {
    viewBox,
    strokes: stamps.flatMap((s) => buildStampStrokes(s.id, viewBox, s.color ?? '#18181b')),
  }
}

function makeTemplateVisual(url: string, label: string) {
  const id = makeStoryboardId('vis')
  return {
    activeCandidateId: id,
    candidates: [
      {
        id,
        kind: 'image' as const,
        url,
        source: 'library' as const,
        createdAt: 1733486400000,
        label,
      },
    ],
  }
}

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
    id: 'webtoon-ep1',
    format: 'webtoon',
    title: 'Webtoon Ep.1 — Rainy Alley Conti (6 Cuts)',
    titleKo: '웹툰 1화 — 빗속 골목 콘티 (6컷)',
    badge: '3:4 · Conti',
    badgeKo: '3:4 · 콘티',
    description: '6 studio rough-pencil & blue-line conti cuts with bubbles, narration, SFX, and seam-safe gutters.',
    descriptionKo: '블루펜실·연필 러프 콘티 6컷, 말풍선·나레이션·효과음·컷 잘림 방지 여백까지 완성된 오프닝 템플릿.',
  },
  {
    id: 'youtube-ad',
    format: 'film',
    title: '16:9 Sci-Fi AI Film — Dawn Signal (Veo 3.1 / Kling 3.0 / Sora)',
    titleKo: '16:9 AI 단편 영화 — 새벽 신호 (Veo 3.1 · Kling 3.0 · Sora)',
    badge: '16:9 · AI Film',
    badgeKo: '16:9 · AI 영상',
    description:
      'Consistent Style Bible, character anchors, and 4 widescreen keyframes ready for Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo, Runway Gen-4.5 & Sora.',
    descriptionKo:
      'Style Bible·캐릭터 앵커·시네마틱 4컷 키프레임으로 Veo 3.1·Kling 3.0·Seedance 2.5·Hailuo·Runway Gen-4.5·Sora 프롬프트 즉시 출력.',
  },
  {
    id: 'ai-shorts',
    format: 'shorts',
    title: '9:16 Shorts 3s Hook — Morning Espresso',
    titleKo: '9:16 쇼츠 3초 훅 — 아이스 라떼 브이로그',
    badge: '9:16 · Shorts',
    badgeKo: '9:16 · 쇼츠',
    description: 'HUD safe-zone framing, 2.2s opening hook, 35mm commercial reference stills, and SRT subtitles.',
    descriptionKo: '2.2초 오프닝 훅, HUD 안전영역 가이드, 35mm 실사 레퍼런스 스틸과 SRT 자막 구성.',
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

interface WebtoonCopyPack {
  title: string
  cuts: Array<{
    action: string
    dialogue: string
    narration: string
    sfx: string
    overlay?: string
  }>
}

const WEBTOON_EP1_COPY: Record<Lang, WebtoonCopyPack> = {
  en: {
    title: 'Neon Alley — Ep.01 Conti',
    cuts: [
      {
        action: 'Rain-soaked neon alley at night; a detective under a black umbrella stops.',
        dialogue: 'So it really came to this.',
        narration: '',
        sfx: 'Shhh—',
        overlay: 'So it really\ncame to this.',
      },
      {
        action: 'A dark leather boot steps beside a puddle reflecting cyan and crimson neon.',
        dialogue: '',
        narration: 'Three years of silence ended in this backstreet.',
        sfx: 'Splash—',
        overlay: 'Three years of silence\nended right here.',
      },
      {
        action: 'Sharp eyes emerge beneath the tilted umbrella rim through falling rain.',
        dialogue: 'Not letting go this time.',
        narration: '',
        sfx: '',
        overlay: 'Not letting go\nthis time.',
      },
      {
        action: 'Gloved hand reaches for the rusted steel shutter handle glowing faintly red.',
        dialogue: 'Still unlocked.',
        narration: '',
        sfx: 'Clack—',
        overlay: 'Still unlocked.',
      },
      {
        action: 'The steel shutter rises halfway, flooding the wet alley with crimson light.',
        dialogue: '',
        narration: 'Beyond that door lay every answer.',
        sfx: 'Creeeak—',
        overlay: 'Beyond that door lay every answer.',
      },
      {
        action: 'Backlit silhouette faces a cavernous crimson archive of floating storyboard frames.',
        dialogue: 'Every missing reel… is still running.',
        narration: '',
        sfx: 'Hummm—',
        overlay: 'Every missing reel…\nis still running.',
      },
    ],
  },
  ko: {
    title: '비 내리는 네온 골목 — 1화 콘티',
    cuts: [
      {
        action: '비 내리는 네온 골목길, 검은 우산을 쓴 주인공이 멈춰 선다.',
        dialogue: '결국 여기까지 왔네.',
        narration: '',
        sfx: '쏴아아—',
        overlay: '결국 여기까지\n왔네.',
      },
      {
        action: '시안과 붉은 네온이 번진 빗물 웅덩이 옆으로 검은 구두가 멈춘다.',
        dialogue: '',
        narration: '3년 동안 끊겼던 단서가 이 골목 끝에서 다시 이어졌다.',
        sfx: '철퍽—',
        overlay: '3년의 침묵이\n이 골목에서 끝난다.',
      },
      {
        action: '우산 테두리 아래로 드러나는 날카로운 눈빛.',
        dialogue: '이번엔 절대 놓치지 않아.',
        narration: '',
        sfx: '',
        overlay: '이번엔 절대\n놓치지 않아.',
      },
      {
        action: '붉은 빛이 미세하게 새어 나오는 녹슨 철제 셔터 손잡이에 장갑 낀 손이 닿는다.',
        dialogue: '아직 잠기지 않았군.',
        narration: '',
        sfx: '철컥—',
        overlay: '아직 잠기지 않았군.',
      },
      {
        action: '골목 끝 셔터가 절반쯤 열리며 젖은 아스팔트 위로 강렬한 붉은 빛이 쏟아진다.',
        dialogue: '',
        narration: '그 문 너머에 모든 답이 있었다.',
        sfx: '끼이익—',
        overlay: '그 문 너머에 모든 답이 있었다.',
      },
      {
        action: '붉은 모니터와 공중에 떠 있는 콘티 프레임들이 가득한 비밀 아카이브가 드러난다.',
        dialogue: '사라졌던 원고가… 전부 여기 있었어.',
        narration: '',
        sfx: '우웅—',
        overlay: '사라졌던 원고가…\n전부 여기 있었어.',
      },
    ],
  },
  ja: {
    title: '雨のネオン路地 — 第1話ネーム',
    cuts: [
      {
        action: '雨降るネオンの路地裏。黒い傘の主人公が足を止める。',
        dialogue: 'ついにここまで来たか。',
        narration: '',
        sfx: 'ザーッ—',
        overlay: 'ついにここまで\n来たか。',
      },
      {
        action: '青と赤のネオンが映る水たまりの横に、黒いブーツが踏み込む。',
        dialogue: '',
        narration: '三年の沈黙は、この路地裏で終わる。',
        sfx: 'バシャッ—',
        overlay: '三年の沈黙は\nここで終わる。',
      },
      {
        action: '傘の縁の下から鋭い視線が前を見据える。',
        dialogue: '今度こそ逃さない。',
        narration: '',
        sfx: '',
        overlay: '今度こそ\n逃さない。',
      },
      {
        action: '赤い光が漏れる錆びたシャッターの取っ手に、手袋の手が伸びる。',
        dialogue: 'まだ鍵は開いている。',
        narration: '',
        sfx: 'カチャッ—',
        overlay: 'まだ開いている。',
      },
      {
        action: '鉄のシャッターが開き、濡れた路面に強烈な赤い光が溢れ出す。',
        dialogue: '',
        narration: 'その扉の先に、すべての答えがあった。',
        sfx: 'ギギギ—',
        overlay: 'その扉の先に、すべての答えがあった。',
      },
      {
        action: '無数の赤いモニターと浮かぶネームが並ぶ秘密のアーカイブが姿を現す。',
        dialogue: '消えた原稿が…すべてここに。',
        narration: '',
        sfx: 'ブォン—',
        overlay: '消えた原稿が…\nすべてここに。',
      },
    ],
  },
  zh: {
    title: '霓虹雨巷 — 第1话分镜',
    cuts: [
      {
        action: '雨夜霓虹小巷，撑黑伞的主角在巷口停下。',
        dialogue: '终究还是走到这一步了。',
        narration: '',
        sfx: '哗啦—',
        overlay: '终究还是\n走到这一步了。',
      },
      {
        action: '黑色皮靴踏在倒映着青色与暗红霓虹的雨洼旁。',
        dialogue: '',
        narration: '三年的沉默，就终结在这条暗巷里。',
        sfx: '啪嗒—',
        overlay: '三年的沉默\n在此终结。',
      },
      {
        action: '倾垂的伞檐下露出一双锐利坚定的眼睛。',
        dialogue: '这一次绝不放手。',
        narration: '',
        sfx: '',
        overlay: '这一次\n绝不放手。',
      },
      {
        action: '戴着手套的手伸向透出微弱红光的锈蚀铁卷门把手。',
        dialogue: '果然没上锁。',
        narration: '',
        sfx: '咔嗒—',
        overlay: '果然没上锁。',
      },
      {
        action: '巷尾铁卷门缓缓升起，炽热的红光倾泻在湿漉漉的路面上。',
        dialogue: '',
        narration: '那扇门后，藏着所有的答案。',
        sfx: '嘎吱—',
        overlay: '那扇门后，藏着所有的答案。',
      },
      {
        action: '门后展现出布满红色监视器与悬浮分镜画框的巨型秘密档案室。',
        dialogue: '失踪的原稿…全都在这里。',
        narration: '',
        sfx: '嗡—',
        overlay: '失踪的原稿…\n全都在这里。',
      },
    ],
  },
  es: {
    title: 'Callejón de Neón — Ep.01',
    cuts: [
      {
        action: 'Callejón de neón bajo la lluvia; el detective con paraguas negro se detiene.',
        dialogue: 'Al final llegamos a esto.',
        narration: '',
        sfx: 'Shhh—',
        overlay: 'Al final\nllegamos a esto.',
      },
      {
        action: 'Una bota oscura pisa junto a un charco que refleja neón cian y carmesí.',
        dialogue: '',
        narration: 'Tres años de silencio terminan en este callejón.',
        sfx: 'Splash—',
        overlay: 'Tres años de silencio\nterminan aquí.',
      },
      {
        action: 'Una mirada afilada emerge bajo el borde del paraguas entre la lluvia.',
        dialogue: 'Esta vez no lo dejaré escapar.',
        narration: '',
        sfx: '',
        overlay: 'Esta vez no\nlo dejaré ir.',
      },
      {
        action: 'Una mano enguantada alcanza la manija oxidada de la persiana metálica.',
        dialogue: 'Sigue sin seguro.',
        narration: '',
        sfx: 'Clac—',
        overlay: 'Sigue sin seguro.',
      },
      {
        action: 'La persiana se levanta a medias e inunda el asfalto mojado de luz carmesí.',
        dialogue: '',
        narration: 'Tras esa puerta estaban todas las respuestas.',
        sfx: 'Criiik—',
        overlay: 'Tras esa puerta estaban las respuestas.',
      },
      {
        action: 'La silueta descubre un enorme archivo carmesí lleno de monitores y bocetos flotantes.',
        dialogue: 'Todos los rollos perdidos… siguen aquí.',
        narration: '',
        sfx: 'Zumbido—',
        overlay: 'Los rollos perdidos…\nsiguen aquí.',
      },
    ],
  },
}

export function createTemplateDocument(
  templateId: StarterTemplateId,
  lang: Lang = 'en',
): StoryboardDocument {
  const isKo = lang === 'ko'

  if (templateId === 'webtoon-ep1') {
    const pack = WEBTOON_EP1_COPY[lang] ?? WEBTOON_EP1_COPY.en
    const base = createEmptyStoryboard(makeStoryboardId('sb'), {
      title: pack.title,
      preset: 'webtoon',
      defaultAspectRatio: 'webtoon',
      defaultGutterPx: 64,
      activeFormat: 'webtoon',
      styleBible: {
        visualStyle:
          'Authentic Korean webtoon & anime studio rough conti on white paper, pale non-photo blue perspective construction lines, expressive graphite pencil linework, subtle vermilion director lighting wash',
        negativePrompt: 'heavy crosshatching, glossy 3D render, cluttered text, watermark',
        genre: 'Noir Mystery Webtoon Conti',
        continuityNotes:
          'Detective protagonist wears a loose trench coat with short messy dark hair and black umbrella across all 6 studio conti cuts.',
      },
      characterAnchors: [
        {
          id: makeStoryboardId('ref'),
          type: 'Character',
          title: isKo ? '서진 (탐정)' : 'SEO-JIN (Detective)',
          summary: isKo
            ? '젖은 다크 트렌치코트, 짧은 검은 머리, 검은 장갑과 검은 우산'
            : 'Wet dark trench coat, short messy black hair, leather gloves, black umbrella',
        },
      ],
    })

    const specs: Array<{
      img: string
      act: 'intro' | 'event' | 'tension' | 'climax'
      shotSize: string
      cameraAngle: string
      durationMs: number
      ovType: 'speech_bubble' | 'narration_box'
      ovX: number
      ovY: number
    }> = [
      { img: './samples/webtoon-01.webp', act: 'intro', shotSize: 'EWS', cameraAngle: 'High', durationMs: 2500, ovType: 'speech_bubble', ovX: 68, ovY: 18 },
      { img: './samples/webtoon-02.webp', act: 'intro', shotSize: 'CU', cameraAngle: 'High', durationMs: 2200, ovType: 'narration_box', ovX: 34, ovY: 15 },
      { img: './samples/webtoon-03.webp', act: 'event', shotSize: 'ECU', cameraAngle: 'Eye', durationMs: 2400, ovType: 'speech_bubble', ovX: 30, ovY: 80 },
      { img: './samples/webtoon-04.webp', act: 'tension', shotSize: 'MS', cameraAngle: 'Low', durationMs: 2400, ovType: 'speech_bubble', ovX: 68, ovY: 22 },
      { img: './samples/webtoon-05.webp', act: 'climax', shotSize: 'WS', cameraAngle: 'Low', durationMs: 2600, ovType: 'narration_box', ovX: 50, ovY: 14 },
      { img: './samples/webtoon-06.webp', act: 'climax', shotSize: 'EWS', cameraAngle: 'Low', durationMs: 2900, ovType: 'speech_bubble', ovX: 66, ovY: 82 },
    ]

    return {
      ...base,
      cuts: specs.map((s, idx) => {
        const c = pack.cuts[idx]
        return createEmptyCut(idx, {
          direction: {
            shotSize: s.shotSize,
            cameraAngle: s.cameraAngle,
            durationMs: s.durationMs,
            gutterAfterPx: 214,
            aspectRatio: 'webtoon',
          },
          narrative: {
            act: s.act,
            action: c.action,
            dialogue: c.dialogue,
            narration: c.narration,
            sfx: c.sfx,
            caption: '',
          },
          visuals: {
            ...makeTemplateVisual(s.img, `Panel 0${idx + 1}`),
            overlays: c.overlay
              ? [
                  {
                    id: makeStoryboardId('ov'),
                    type: s.ovType,
                    x: s.ovX,
                    y: s.ovY,
                    text: c.overlay,
                  },
                ]
              : [],
          },
        })
      }),
    }
  }

  if (templateId === 'ai-shorts') {
    const base = createEmptyStoryboard(makeStoryboardId('sb'), {
      title: isKo ? '9:16 쇼츠 3초 훅 — 모닝 아이스 라떼' : '9:16 Shorts 3s Hook — Morning Iced Latte',
      preset: 'shorts',
      defaultAspectRatio: '9:16',
      defaultGutterPx: 32,
      fps: 30,
      activeFormat: 'shorts',
      styleBible: {
        visualStyle:
          '35mm commercial cinema film still, Arri Alexa shallow DOF, natural golden morning sunlight, minimalist Seoul specialty cafe, warm walnut wood and brushed steel, subtle Kodak film grain',
        negativePrompt: 'cartoon illustration, clip art, harsh flash, cluttered text, watermark',
        genre: 'Editorial Brand Reel / Shorts (9:16)',
        continuityNotes:
          'Keep espresso glass and barista framing inside upper-center safe zone so YouTube Shorts / Reels bottom captions and right-rail buttons never overlap the focal subject.',
      },
      characterAnchors: [
        {
          id: makeStoryboardId('ref'),
          type: 'Character',
          title: isKo ? '바리스타 하윤' : 'HA-YUN (Barista)',
          summary: isKo
            ? '베이지 캔버스 앞치마, 화이트 셔츠, 따뜻한 아침 햇살 아래 미소'
            : 'Warm beige canvas apron over white rolled-sleeve shirt, friendly morning smile',
        },
      ],
    })

    return {
      ...base,
      cuts: [
        createEmptyCut(0, {
          direction: {
            shotSize: 'ECU',
            cameraAngle: 'High',
            cameraMove: 'Slow Motion',
            durationMs: 2200,
            aspectRatio: '9:16',
          },
          narrative: {
            act: 'intro',
            action: isKo
              ? '3초 훅: 투명한 얼음 위로 진한 에스프레소가 튀어 오르며 슬로모션으로 쏟아진다.'
              : '3s Hook: Rich espresso pours in slow motion onto crystal ice cubes with crisp splash droplets.',
            dialogue: '',
            narration: isKo
              ? '출근 전 딱 15초, 첫 모금의 소리부터 다릅니다.'
              : 'Wait for the pour — the 2-second sound hook that holds viewers.',
            sfx: isKo ? '찰랑— 치익!' : 'Splash— clink!',
            caption: isKo ? '2.2초 시선 고정 훅 ☕' : '2.2s VISUAL HOOK ☕',
          },
          visuals: {
            ...makeTemplateVisual('./samples/shorts-01.webp', 'Shorts Cut 01'),
            overlays: [
              {
                id: makeStoryboardId('ov'),
                type: 'subtitle',
                x: 46,
                y: 15,
                text: isKo ? '첫 2초가 조회수를 바꾼다 ☕' : 'HOLD VIEWERS IN 2.2s ☕',
              },
            ],
          },
        }),
        createEmptyCut(1, {
          direction: {
            shotSize: 'CU',
            cameraAngle: 'Eye',
            cameraMove: 'Push In',
            durationMs: 2600,
            aspectRatio: '9:16',
          },
          narrative: {
            act: 'event',
            action: isKo
              ? '차가운 우유가 에스프레소 사이로 파고들며 황금빛 마블링 패턴을 만든다.'
              : 'Cold velvety milk cascades into dark espresso, swirling golden marble ribbons.',
            dialogue: '',
            narration: isKo
              ? '햇빛이 들어오는 각도에 잔을 맞추면 색감 보정이 필요 없습니다.'
              : 'Backlight the glass against morning sun so the swirl pops instantly.',
            sfx: isKo ? '쪼르르—' : 'Pour—',
            caption: isKo ? '아침 역광 마블링' : 'MORNING RIM LIGHT',
          },
          visuals: {
            ...makeTemplateVisual('./samples/shorts-02.webp', 'Shorts Cut 02'),
            overlays: [
              {
                id: makeStoryboardId('ov'),
                type: 'subtitle',
                x: 46,
                y: 16,
                text: isKo ? 'STEP 1 · 역광 스월 샷' : 'STEP 1 · SWIRL CLOSE-UP',
              },
            ],
          },
        }),
        createEmptyCut(2, {
          direction: {
            shotSize: 'MS',
            cameraAngle: 'Eye',
            cameraMove: 'Slide Left',
            durationMs: 2800,
            aspectRatio: '9:16',
          },
          narrative: {
            act: 'tension',
            action: isKo
              ? '햇살이 비치는 우드 바 너머로 바리스타가 완성된 라떼를 카메라 앞으로 밀어준다.'
              : 'Smiling barista slides the freshly layered iced latte across a sunlit wooden bar.',
            dialogue: isKo ? '주문하신 라떼 나왔습니다!' : 'Fresh iced latte, right on cue!',
            narration: '',
            sfx: isKo ? '스르륵— 탁' : 'Slide— tap',
            caption: isKo ? '자연스러운 시선 전환' : 'HUMAN HANDOFF BEAT',
          },
          visuals: {
            ...makeTemplateVisual('./samples/shorts-03.webp', 'Shorts Cut 03'),
            overlays: [
              {
                id: makeStoryboardId('ov'),
                type: 'speech_bubble',
                x: 46,
                y: 15,
                text: isKo ? '주문하신 라떼\n나왔습니다!' : 'Fresh iced latte,\nright on cue!',
              },
            ],
          },
        }),
        createEmptyCut(3, {
          direction: {
            shotSize: 'WS',
            cameraAngle: 'Eye',
            cameraMove: 'Static',
            durationMs: 2400,
            aspectRatio: '9:16',
          },
          narrative: {
            act: 'climax',
            action: isKo
              ? '창가 테이블 위 아이스 라떼와 펼쳐진 스케치북, 따뜻한 거리 보케로 마무리.'
              : 'Sunlit window seat with the finished iced latte beside an open sketchbook and pen.',
            dialogue: '',
            narration: isKo
              ? '이 4컷 템플릿, Frameiea에서 지금 바로 리믹스해 보세요.'
              : 'Remix this exact 9:16 template free at frameiea.com.',
            sfx: isKo ? '맑은 차임벨' : 'Soft bell chime',
            caption: isKo ? '저장해 두고 써보세요 → frameiea.com' : 'SAVE THIS TEMPLATE → frameiea.com',
          },
          visuals: {
            ...makeTemplateVisual('./samples/shorts-04.webp', 'Shorts Cut 04'),
            overlays: [
              {
                id: makeStoryboardId('ov'),
                type: 'narration_box',
                x: 46,
                y: 15,
                text: isKo ? '4컷 구성 완료 · 10.0s' : '4-CUT HOOK · 10.0s',
              },
            ],
          },
        }),
      ],
    }
  }

  if (templateId === 'youtube-ad') {
    const base = createEmptyStoryboard(makeStoryboardId('sb'), {
      title: isKo ? '16:9 AI 단편 영화 — 새벽 신호 (Dawn Signal)' : '16:9 AI Short Film — Dawn Signal',
      preset: 'standard',
      defaultAspectRatio: '16:9',
      defaultGutterPx: 32,
      fps: 24,
      activeFormat: 'film',
      styleBible: {
        visualStyle:
          '35mm anamorphic cinema film still, misty pre-dawn blue-hour Seoul megacity rooftop, deep teal fog with warm amber-gold flare lighting, subtle film grain, shallow DOF',
        negativePrompt: 'cartoon shading, bright noon sun, text artifacts, warped hands, oversaturated neon',
        genre: 'Atmospheric Sci-Fi Short Film',
        continuityNotes:
          'Lead character Mina wears a matte olive-green technical parka with dark collar and short windswept dark bob across every shot; consistent wet rooftop concrete.',
      },
      characterAnchors: [
        {
          id: makeStoryboardId('ref'),
          type: 'Character',
          title: isKo ? '미나 (주인공)' : 'MINA (Lead)',
          summary: isKo
            ? '20대 중반 여성, 바람에 흩날리는 짧은 단발, 올리브 테크니컬 파카, 낡은 황동 신호탄'
            : 'Mid-20s East Asian woman, short windswept dark bob, matte olive-green technical parka, weathered brass signal flare',
        },
        {
          id: makeStoryboardId('ref'),
          type: 'Location',
          title: isKo ? '새벽 안개 서울 옥상' : 'Pre-Dawn Seoul Rooftop',
          summary: isKo
            ? '젖은 콘크리트 옥상 난간, 짙은 청록색 새벽 안개 너머 고층 빌딩 스카이라인'
            : 'Wet concrete rooftop with rusted railing overlooking foggy teal-blue megacity skyscrapers',
        },
      ],
    })

    return {
      ...base,
      cuts: [
        createEmptyCut(0, {
          direction: {
            shotSize: 'EWS',
            cameraAngle: 'High',
            cameraMove: 'Slow Drone Push',
            durationMs: 3200,
            aspectRatio: '16:9',
          },
          narrative: {
            act: 'intro',
            action: isKo
              ? '새벽 안개에 잠긴 서울 고층 옥상 난간에 올리브 파카를 입은 미나가 홀로 서서 스카이라인을 바라본다.'
              : 'Mina stands alone at a misty pre-dawn concrete rooftop railing overlooking foggy teal skyscrapers.',
            dialogue: '',
            narration: isKo
              ? '도시는 아직 잠들어 있었지만, 약속된 시간은 05시 12분이었다.'
              : 'The city was still asleep, but the window opened at 05:12.',
            sfx: isKo ? '낮은 새벽 바람 소리' : 'Low pre-dawn wind',
            caption: '',
          },
          visuals: {
            ...makeTemplateVisual('./samples/aivideo-01.webp', 'Keyframe 01 · EWS'),
            overlays: [
              {
                id: makeStoryboardId('ov'),
                type: 'subtitle',
                x: 50,
                y: 88,
                text: isKo ? '약속된 시간은 새벽 05시 12분이었다.' : 'The window opened at 05:12 AM.',
              },
            ],
          },
        }),
        createEmptyCut(1, {
          direction: {
            shotSize: 'CU',
            cameraAngle: 'Eye',
            cameraMove: 'Slow Push In',
            durationMs: 2800,
            aspectRatio: '16:9',
          },
          narrative: {
            act: 'event',
            action: isKo
              ? '바람에 단발머리가 흩날리는 미나가 황동 신호탄을 움켜쥐고 하늘을 올려다본다. 눈동자에 미세한 앰버 빛이 스친다.'
              : 'Wind catches Mina’s hair as she grips the weathered brass flare canister and scans the overcast sky.',
            dialogue: isKo ? '이번엔 반드시 응답해 줘.' : 'Answer this time.',
            narration: '',
            sfx: isKo ? '황동 안전핀 찰칵' : 'Brass pin click',
            caption: '',
          },
          visuals: {
            ...makeTemplateVisual('./samples/aivideo-02.webp', 'Keyframe 02 · CU'),
            overlays: [
              {
                id: makeStoryboardId('ov'),
                type: 'subtitle',
                x: 50,
                y: 88,
                text: isKo ? '“이번엔 반드시 응답해 줘.”' : '“Answer this time.”',
              },
            ],
          },
        }),
        createEmptyCut(2, {
          direction: {
            shotSize: 'MS',
            cameraAngle: 'Low',
            cameraMove: 'Tilt Up',
            durationMs: 3000,
            aspectRatio: '16:9',
          },
          narrative: {
            act: 'tension',
            action: isKo
              ? '미나가 점화된 신호탄을 머리 위로 높이 치켜든다. 황금빛 불꽃과 연기가 푸른 새벽 안개를 강렬하게 가른다.'
              : 'Mina raises the ignited brass flare overhead; golden sparks and glowing smoke pierce the teal mist.',
            dialogue: '',
            narration: '',
            sfx: isKo ? '치이이익— 불꽃 점화' : 'Flare ignition hiss—',
            caption: '',
          },
          visuals: {
            ...makeTemplateVisual('./samples/aivideo-03.webp', 'Keyframe 03 · MS'),
            overlays: [],
          },
        }),
        createEmptyCut(3, {
          direction: {
            shotSize: 'WS',
            cameraAngle: 'Eye',
            cameraMove: 'Slow Pull Back',
            durationMs: 4000,
            aspectRatio: '16:9',
          },
          narrative: {
            act: 'climax',
            action: isKo
              ? '신호탄을 든 미나의 뒷모습 너머로, 황금빛 구름을 뚫고 거대한 검은 궤도 모선이 천천히 모습을 드러낸다.'
              : 'Behind Mina’s silhouetted figure holding the flare, a colossal dark orbital vessel emerges through golden dawn clouds.',
            dialogue: '',
            narration: isKo
              ? '신호는 닿았다.'
              : 'The signal was received.',
            sfx: isKo ? '웅장한 저주파 굉음' : 'Deep resonant sub-bass hum',
            caption: '',
          },
          visuals: {
            ...makeTemplateVisual('./samples/aivideo-04.webp', 'Keyframe 04 · WS'),
            overlays: [
              {
                id: makeStoryboardId('ov'),
                type: 'subtitle',
                x: 50,
                y: 88,
                text: isKo ? '신호는 닿았다.' : 'The signal was received.',
              },
            ],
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
        visuals: {
          candidates: [],
          sketch: makeTemplateSketch('1:1', [{ id: 'focus_lines', color: '#38bdf8' }]),
          overlays: [],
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
        visuals: {
          candidates: [],
          sketch: makeTemplateSketch('1:1', [{ id: 'bust', color: '#18181b' }]),
          overlays: [],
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
        visuals: {
          candidates: [],
          sketch: makeTemplateSketch('1:1', [{ id: 'two_shot', color: '#18181b' }]),
          overlays: [],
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
        visuals: {
          candidates: [],
          sketch: makeTemplateSketch('1:1', [{ id: 'full_body', color: '#38bdf8' }]),
          overlays: [],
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
        visuals: {
          candidates: [],
          sketch: makeTemplateSketch('1:1', [{ id: 'focus_lines', color: '#38bdf8' }]),
          overlays: [],
        },
      }),
    ],
  }
}
