/**
 * Open Community Stamp Packs & Genre Storyboard Template Hub (100% pure TypeScript).
 *
 * Pack format: `spec: "frameiea-pack/1.0"` — lightweight, GitHub-PR friendly JSON
 * that can bundle either reusable vector composition stamps (`stamp_pack`) or
 * complete AUF v3 genre storyboard templates (`template_pack`).
 */
import { createEmptyCut, createEmptyStoryboard, makeStoryboardId, parseStoryboardDocument } from '@/core/schema'
import { parseSketchViewBox } from '@/core/sketchSvg'
import type {
  FrameieaFormatId,
  SketchPoint,
  SketchStroke,
  StoryboardDocument,
} from '@/types/storyboard'

export const COMMUNITY_PACK_SPEC = 'frameiea-pack/1.0' as const

export type CommunityPackKind = 'stamp_pack' | 'template_pack'
export type CommunityStampCategory = 'action' | 'dialogue' | 'cinema' | 'effect' | 'custom'

export interface CommunityStampDefinition {
  id: string
  name: string
  nameKo?: string
  category: CommunityStampCategory
  description: string
  descriptionKo?: string
  viewBox: string
  strokes: SketchStroke[]
}

export interface CommunityTemplateDefinition {
  id: string
  title: string
  titleKo?: string
  format: FrameieaFormatId
  badge: string
  badgeKo?: string
  description: string
  descriptionKo?: string
  tags: string[]
  document: StoryboardDocument
}

export interface CommunityPack {
  spec: typeof COMMUNITY_PACK_SPEC
  id: string
  kind: CommunityPackKind
  title: string
  titleKo?: string
  author: string
  version: string
  description: string
  descriptionKo?: string
  tags: string[]
  sourceUrl?: string
  builtInCatalog?: boolean
  stamps?: CommunityStampDefinition[]
  templates?: CommunityTemplateDefinition[]
}

function r1(n: number): number {
  return Math.round(n * 10) / 10
}

function linePts(x1: number, y1: number, x2: number, y2: number, steps = 8): SketchPoint[] {
  const pts: SketchPoint[] = []
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    pts.push([r1(x1 + (x2 - x1) * t), r1(y1 + (y2 - y1) * t), 0.5])
  }
  return pts
}

function circlePts(cx: number, cy: number, rx: number, ry: number, steps = 16): SketchPoint[] {
  const pts: SketchPoint[] = []
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI * 2
    pts.push([r1(cx + Math.cos(a) * rx), r1(cy + Math.sin(a) * ry), 0.5])
  }
  return pts
}

function arcPts(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startRad: number,
  endRad: number,
  steps = 12,
): SketchPoint[] {
  const pts: SketchPoint[] = []
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    const a = startRad + (endRad - startRad) * t
    pts.push([r1(cx + Math.cos(a) * rx), r1(cy + Math.sin(a) * ry), 0.5])
  }
  return pts
}

function rectPts(x: number, y: number, w: number, h: number): SketchPoint[] {
  return [
    ...linePts(x, y, x + w, y, 4),
    ...linePts(x + w, y, x + w, y + h, 4).slice(1),
    ...linePts(x + w, y + h, x, y + h, 4).slice(1),
    ...linePts(x, y + h, x, y, 4).slice(1),
  ]
}

function makePackStroke(id: string, points: SketchPoint[], width = 8, color = '#18181b'): SketchStroke {
  return { id, points, width, color }
}

/**
 * Scales a stamp's vector strokes from its canonical `sourceViewBox` into any cut's `targetViewBox`,
 * assigning fresh stroke IDs so repeated stamp placement never collides.
 */
export function scaleStampStrokesToViewBox(
  sourceStrokes: SketchStroke[],
  sourceViewBox: string,
  targetViewBox: string,
  overrideColor?: string,
): SketchStroke[] {
  const [sx, sy, sw, sh] = parseSketchViewBox(sourceViewBox)
  const [tx, ty, tw, th] = parseSketchViewBox(targetViewBox)
  const scaleX = sw > 0 ? tw / sw : 1
  const scaleY = sh > 0 ? th / sh : 1
  const strokeScale = Math.min(scaleX, scaleY)

  return sourceStrokes.map((stroke) => ({
    id: makeStoryboardId('st'),
    color: overrideColor ?? stroke.color,
    width: Math.max(1.5, Math.round(stroke.width * strokeScale * 10) / 10),
    points: stroke.points.map((pt): SketchPoint => {
      const nx = r1(tx + (pt[0] - sx) * scaleX)
      const ny = r1(ty + (pt[1] - sy) * scaleY)
      return pt.length === 3 ? [nx, ny, pt[2]] : [nx, ny]
    }),
  }))
}

/**
 * Normalizes a community pack URL. Automatically rewrites GitHub web blob URLs
 * (`github.com/<org>/<repo>/blob/<ref>/<file>`) to `raw.githubusercontent.com`.
 */
export function normalizeCommunityPackUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim()
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error('Invalid URL format. Provide an https:// link to a frameiea-pack JSON file.')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// URLs are supported for community packs.')
  }
  if (parsed.hostname === 'github.com') {
    const match = parsed.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/)
    if (match) {
      return `https://raw.githubusercontent.com/${match[1]}/${match[2]}/${match[3]}`
    }
  }
  return parsed.toString()
}

function sanitizeStroke(raw: unknown, idx: number): SketchStroke | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!Array.isArray(r.points) || r.points.length < 2) return null
  const points: SketchPoint[] = []
  for (const pt of r.points) {
    if (!Array.isArray(pt) || pt.length < 2) continue
    const x = Number(pt[0])
    const y = Number(pt[1])
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    if (pt.length >= 3 && Number.isFinite(Number(pt[2]))) {
      points.push([x, y, Number(pt[2])])
    } else {
      points.push([x, y])
    }
  }
  if (points.length < 2) return null
  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `pk_st_${idx}`,
    points,
    color: typeof r.color === 'string' && r.color.trim() ? r.color.trim() : '#18181b',
    width: typeof r.width === 'number' && Number.isFinite(r.width) ? Math.max(1, r.width) : 6,
  }
}

/**
 * Validates and normalizes a `frameiea-pack/1.0` JSON string or object.
 */
export function parseCommunityPackJson(input: string | unknown, sourceUrl?: string): CommunityPack {
  let raw: unknown = input
  if (typeof input === 'string') {
    try {
      raw = JSON.parse(input)
    } catch {
      throw new Error('Invalid JSON in community pack.')
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Community pack must be a JSON object.')
  }
  const obj = raw as Record<string, unknown>
  if (obj.spec !== COMMUNITY_PACK_SPEC) {
    throw new Error(`Unsupported pack spec. Expected "${COMMUNITY_PACK_SPEC}".`)
  }
  const kind = obj.kind
  if (kind !== 'stamp_pack' && kind !== 'template_pack') {
    throw new Error('Community pack "kind" must be "stamp_pack" or "template_pack".')
  }
  const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : ''
  if (!title) {
    throw new Error('Community pack requires a non-empty "title".')
  }
  const id =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim()
      : makeStoryboardId('pack')
  const author =
    typeof obj.author === 'string' && obj.author.trim() ? obj.author.trim() : 'Community'
  const version =
    typeof obj.version === 'string' && obj.version.trim() ? obj.version.trim() : '1.0.0'
  const description = typeof obj.description === 'string' ? obj.description.trim() : ''
  const tags = Array.isArray(obj.tags)
    ? obj.tags.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((s) => s.trim())
    : []

  if (kind === 'stamp_pack') {
    if (!Array.isArray(obj.stamps) || obj.stamps.length === 0) {
      throw new Error('Stamp pack must include at least one stamp in "stamps".')
    }
    const stamps: CommunityStampDefinition[] = []
    for (let i = 0; i < obj.stamps.length; i += 1) {
      const s = obj.stamps[i]
      if (!s || typeof s !== 'object') continue
      const sr = s as Record<string, unknown>
      const name = typeof sr.name === 'string' && sr.name.trim() ? sr.name.trim() : ''
      if (!name) continue
      const strokes = Array.isArray(sr.strokes)
        ? sr.strokes.map((st, idx) => sanitizeStroke(st, idx)).filter((st): st is SketchStroke => st !== null)
        : []
      if (strokes.length === 0) continue
      const cat = sr.category
      const category: CommunityStampCategory =
        cat === 'action' || cat === 'dialogue' || cat === 'cinema' || cat === 'effect' || cat === 'custom'
          ? cat
          : 'custom'
      stamps.push({
        id: typeof sr.id === 'string' && sr.id.trim() ? sr.id.trim() : `${id}_st_${i + 1}`,
        name,
        ...(typeof sr.nameKo === 'string' && sr.nameKo.trim() ? { nameKo: sr.nameKo.trim() } : {}),
        category,
        description: typeof sr.description === 'string' ? sr.description.trim() : '',
        ...(typeof sr.descriptionKo === 'string' && sr.descriptionKo.trim()
          ? { descriptionKo: sr.descriptionKo.trim() }
          : {}),
        viewBox: typeof sr.viewBox === 'string' && sr.viewBox.trim() ? sr.viewBox.trim() : '0 0 1000 1000',
        strokes,
      })
    }
    if (stamps.length === 0) {
      throw new Error('No valid vector stamps found in "stamps".')
    }
    return {
      spec: COMMUNITY_PACK_SPEC,
      id,
      kind,
      title,
      ...(typeof obj.titleKo === 'string' && obj.titleKo.trim() ? { titleKo: obj.titleKo.trim() } : {}),
      author,
      version,
      description,
      ...(typeof obj.descriptionKo === 'string' && obj.descriptionKo.trim()
        ? { descriptionKo: obj.descriptionKo.trim() }
        : {}),
      tags,
      ...(sourceUrl ? { sourceUrl } : {}),
      stamps,
    }
  }

  // template_pack
  if (!Array.isArray(obj.templates) || obj.templates.length === 0) {
    throw new Error('Template pack must include at least one template in "templates".')
  }
  const templates: CommunityTemplateDefinition[] = []
  for (let i = 0; i < obj.templates.length; i += 1) {
    const tpl = obj.templates[i]
    if (!tpl || typeof tpl !== 'object') continue
    const tr = tpl as Record<string, unknown>
    if (!tr.document) continue
    const serializedDoc =
      typeof tr.document === 'string' ? tr.document : JSON.stringify(tr.document)
    const parsedResult = parseStoryboardDocument(serializedDoc)
    if (!parsedResult.ok) continue
    const parsedDoc = parsedResult.doc
    const tplTitle =
      typeof tr.title === 'string' && tr.title.trim() ? tr.title.trim() : parsedDoc.title
    const fmt = tr.format
    const format: FrameieaFormatId =
      fmt === 'webtoon' || fmt === 'film' || fmt === 'shorts' || fmt === 'sns' || fmt === 'animation'
        ? fmt
        : (parsedDoc.activeFormat ?? 'webtoon')
    templates.push({
      id: typeof tr.id === 'string' && tr.id.trim() ? tr.id.trim() : `${id}_tpl_${i + 1}`,
      title: tplTitle,
      ...(typeof tr.titleKo === 'string' && tr.titleKo.trim() ? { titleKo: tr.titleKo.trim() } : {}),
      format,
      badge: typeof tr.badge === 'string' && tr.badge.trim() ? tr.badge.trim() : format.toUpperCase(),
      ...(typeof tr.badgeKo === 'string' && tr.badgeKo.trim() ? { badgeKo: tr.badgeKo.trim() } : {}),
      description: typeof tr.description === 'string' ? tr.description.trim() : '',
      ...(typeof tr.descriptionKo === 'string' && tr.descriptionKo.trim()
        ? { descriptionKo: tr.descriptionKo.trim() }
        : {}),
      tags: Array.isArray(tr.tags)
        ? tr.tags.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        : [],
      document: parsedDoc,
    })
  }
  if (templates.length === 0) {
    throw new Error('No valid AUF v3 storyboard templates found in "templates".')
  }
  return {
    spec: COMMUNITY_PACK_SPEC,
    id,
    kind,
    title,
    ...(typeof obj.titleKo === 'string' && obj.titleKo.trim() ? { titleKo: obj.titleKo.trim() } : {}),
    author,
    version,
    description,
    ...(typeof obj.descriptionKo === 'string' && obj.descriptionKo.trim()
      ? { descriptionKo: obj.descriptionKo.trim() }
      : {}),
    tags,
    ...(sourceUrl ? { sourceUrl } : {}),
    templates,
  }
}

/**
 * Clones a community template into a brand-new editable storyboard document with fresh IDs.
 */
export function instantiateCommunityTemplate(template: CommunityTemplateDefinition): StoryboardDocument {
  const now = Date.now()
  const parsedResult = parseStoryboardDocument(JSON.stringify(template.document))
  const base = parsedResult.ok ? parsedResult.doc : template.document
  return {
    ...base,
    id: makeStoryboardId('sb'),
    projectId: makeStoryboardId('proj'),
    activeFormat: template.format,
    updatedAt: now,
    cuts: base.cuts.map((cut, idx) => ({
      ...cut,
      id: makeStoryboardId('cut'),
      order: idx,
      visuals: {
        ...cut.visuals,
        overlays: cut.visuals.overlays.map((ov) => ({
          ...ov,
          id: makeStoryboardId('ov'),
        })),
      },
    })),
  }
}

/**
 * Exports the user's current storyboard as a shareable `frameiea-pack/1.0` template pack JSON
 * ready for GitHub PR submission or raw URL sharing.
 */
export function createTemplatePackFromDocument(
  doc: StoryboardDocument,
  meta: { author?: string; description?: string; tags?: string[] } = {},
): CommunityPack {
  const format: FrameieaFormatId = doc.activeFormat ?? 'webtoon'
  return {
    spec: COMMUNITY_PACK_SPEC,
    id: makeStoryboardId('pack'),
    kind: 'template_pack',
    title: `${doc.title} Pack`,
    author: meta.author?.trim() || 'Frameiea Creator',
    version: '1.0.0',
    description: meta.description?.trim() || `${doc.cuts.length}-cut ${format} storyboard template.`,
    tags: meta.tags ?? [format, 'community'],
    templates: [
      {
        id: makeStoryboardId('tpl'),
        title: doc.title,
        format,
        badge: `${format.toUpperCase()} · ${doc.cuts.length} cuts`,
        description: doc.styleBible?.genre || `${doc.cuts.length}-cut template`,
        tags: meta.tags ?? [format],
        document: {
          ...doc,
          // Strip local media blobs so exported community pack JSON stays pure & lightweight
          assets: {},
          cuts: doc.cuts.map((cut) => ({
            ...cut,
            visuals: {
              ...cut.visuals,
              activeCandidateId: undefined,
              candidates: [],
            },
          })),
        },
      },
    ],
  }
}

// ---------------------------------------------------------------------------
// Built-in Curated Community Catalog (100% Offline, MIT Open Source)
// ---------------------------------------------------------------------------

function buildActionDynamicsPack(): CommunityPack {
  const vb = '0 0 1000 1000'
  return {
    spec: COMMUNITY_PACK_SPEC,
    id: 'pack_action_dynamics',
    kind: 'stamp_pack',
    builtInCatalog: true,
    title: 'Action & Shonen Dynamics',
    titleKo: '액션 · 소년만화 연출 스탬프',
    author: 'Frameiea Open Community',
    version: '1.0.0',
    description: 'High-impact diagonal slashes, OTS showdowns, dramatic low-angle heroes, and perspective corridors.',
    descriptionKo: '대각선 참격, 어깨너머 대치(OTS), 로우앵글 히어로, 소실점 회랑 등 액션 연출 구도 4종.',
    tags: ['action', 'webtoon', 'shonen', 'perspective'],
    stamps: [
      {
        id: 'act_ots',
        name: 'Over-the-Shoulder',
        nameKo: '어깨너머 투샷 (OTS)',
        category: 'action',
        description: 'Foreground shoulder silhouette framing opponent in mid-ground',
        descriptionKo: '전경 어깨 실루엣 너머로 상대를 잡는 대치·대화 구도',
        viewBox: vb,
        strokes: [
          makePackStroke('ots_1', arcPts(180, 1020, 320, 440, Math.PI * 1.15, Math.PI * 1.92), 14),
          makePackStroke('ots_2', circlePts(170, 560, 135, 165), 12),
          makePackStroke('ots_3', circlePts(690, 360, 82, 92), 9),
          makePackStroke('ots_4', arcPts(690, 830, 190, 330, Math.PI * 1.15, Math.PI * 1.85), 9),
          makePackStroke('ots_5', linePts(0, 620, 1000, 580), 5),
        ],
      },
      {
        id: 'act_slash',
        name: 'Diagonal Impact Slash',
        nameKo: '대각선 참격 · 임팩트',
        category: 'effect',
        description: 'Sweeping katana/impact diagonal arc with kinetic bursts',
        descriptionKo: '화면을 가르는 대각선 참격 아크와 충격 스파크 라인',
        viewBox: vb,
        strokes: [
          makePackStroke('sl_1', linePts(80, 880, 920, 110, 12), 18),
          makePackStroke('sl_2', linePts(140, 920, 950, 190, 10), 8),
          makePackStroke('sl_3', linePts(60, 780, 830, 70, 10), 6),
          makePackStroke('sl_4', linePts(460, 520, 350, 340, 6), 8),
          makePackStroke('sl_5', linePts(520, 480, 690, 590, 6), 8),
          makePackStroke('sl_6', linePts(550, 430, 480, 260, 6), 7),
        ],
      },
      {
        id: 'act_low_hero',
        name: 'Heroic Low-Angle',
        nameKo: '로우앵글 히어로 등장',
        category: 'action',
        description: 'Towering heroic silhouette with low horizon and converging verticals',
        descriptionKo: '낮은 지평선과 치솟는 구도로 압도감을 주는 등장 샷',
        viewBox: vb,
        strokes: [
          makePackStroke('lh_1', linePts(40, 820, 960, 820), 6),
          makePackStroke('lh_2', linePts(100, 960, 320, 120), 5),
          makePackStroke('lh_3', linePts(900, 960, 680, 120), 5),
          makePackStroke('lh_4', circlePts(500, 220, 68, 76), 11),
          makePackStroke('lh_5', linePts(360, 340, 640, 340), 11),
          makePackStroke('lh_6', linePts(360, 340, 410, 640), 10),
          makePackStroke('lh_7', linePts(640, 340, 590, 640), 10),
          makePackStroke('lh_8', linePts(430, 640, 360, 930), 10),
          makePackStroke('lh_9', linePts(570, 640, 640, 930), 10),
        ],
      },
      {
        id: 'act_corridor',
        name: '1-Point Perspective Hall',
        nameKo: '1점 소실점 복도 · 골목',
        category: 'cinema',
        description: 'One-point vanishing grid for chases, alleys, and corridor reveals',
        descriptionKo: '추격전·골목·복도 배경을 1초 만에 잡는 1점 투시 가이드',
        viewBox: vb,
        strokes: [
          makePackStroke('cor_1', rectPts(360, 340, 280, 260), 8),
          makePackStroke('cor_2', linePts(0, 0, 360, 340), 7),
          makePackStroke('cor_3', linePts(1000, 0, 640, 340), 7),
          makePackStroke('cor_4', linePts(0, 1000, 360, 600), 7),
          makePackStroke('cor_5', linePts(1000, 1000, 640, 600), 7),
          makePackStroke('cor_6', linePts(0, 480, 1000, 480), 4),
        ],
      },
    ],
  }
}

function buildWebtoonDialoguePack(): CommunityPack {
  const vb = '0 0 1000 1000'
  return {
    spec: COMMUNITY_PACK_SPEC,
    id: 'pack_webtoon_dialogue',
    kind: 'stamp_pack',
    builtInCatalog: true,
    title: 'Webtoon & Romance Dialogue',
    titleKo: '웹툰 · 로맨스 대화 연출 스탬프',
    author: 'Frameiea Open Community',
    version: '1.0.0',
    description: 'Split reaction panels, eye-level emotional ECU, backlit window silhouettes, and quick SD beat frames.',
    descriptionKo: '분할 리액션 컷, 감정 눈빛 클로즈업, 창가 역광 실루엣 등 웹툰 대화 연출 4종.',
    tags: ['webtoon', 'romance', 'dialogue', 'emotion'],
    stamps: [
      {
        id: 'wt_split_react',
        name: 'Split Reaction Panels',
        nameKo: '2분할 대치 리액션',
        category: 'dialogue',
        description: 'Diagonal split panel showing two characters reacting simultaneously',
        descriptionKo: '두 인물의 표정 변화를 동시에 잡는 사선 2분할 컷',
        viewBox: vb,
        strokes: [
          makePackStroke('sr_1', linePts(40, 560, 960, 440, 10), 12),
          makePackStroke('sr_2', circlePts(320, 260, 110, 125), 9),
          makePackStroke('sr_3', circlePts(680, 740, 110, 125), 9),
          makePackStroke('sr_4', linePts(260, 250, 380, 250), 7),
          makePackStroke('sr_5', linePts(620, 730, 740, 730), 7),
        ],
      },
      {
        id: 'wt_eye_ecu',
        name: 'Emotional Eyes ECU',
        nameKo: '감정선 눈빛 클로즈업',
        category: 'dialogue',
        description: 'Horizontal cinema-band close-up focusing on expressive eyes',
        descriptionKo: '눈빛의 떨림과 결심을 강조하는 가로 밴드 익스트림 클로즈업',
        viewBox: vb,
        strokes: [
          makePackStroke('ee_1', linePts(30, 280, 970, 280), 8),
          makePackStroke('ee_2', linePts(30, 720, 970, 720), 8),
          makePackStroke('ee_3', arcPts(310, 520, 145, 70, Math.PI * 1.05, Math.PI * 1.95), 11),
          makePackStroke('ee_4', circlePts(310, 505, 48, 52), 10),
          makePackStroke('ee_5', arcPts(690, 520, 145, 70, Math.PI * 1.05, Math.PI * 1.95), 11),
          makePackStroke('ee_6', circlePts(690, 505, 48, 52), 10),
        ],
      },
      {
        id: 'wt_window_silhouette',
        name: 'Backlit Window Silhouette',
        nameKo: '창가 역광 실루엣',
        category: 'cinema',
        description: 'Tall sunlit window frame behind a quiet character silhouette',
        descriptionKo: '긴 창틀 역광 앞에 선 서정적인 독백·회상 구도',
        viewBox: vb,
        strokes: [
          makePackStroke('ws_1', rectPts(150, 90, 700, 620), 9),
          makePackStroke('ws_2', linePts(500, 90, 500, 710), 6),
          makePackStroke('ws_3', linePts(150, 400, 850, 400), 6),
          makePackStroke('ws_4', circlePts(500, 520, 78, 86), 11),
          makePackStroke('ws_5', arcPts(500, 960, 210, 340, Math.PI * 1.1, Math.PI * 1.9), 11),
        ],
      },
      {
        id: 'wt_speed_rain',
        name: 'Atmospheric Rain / Wind',
        nameKo: '빗줄기 · 감성 사선',
        category: 'effect',
        description: 'Slanted rainfall / wind streaks for moody emotional beats',
        descriptionKo: '비·바람·쓸쓸한 공기를 표현하는 사선 이펙트 스트로크',
        viewBox: vb,
        strokes: [
          makePackStroke('rn_1', linePts(140, 80, 60, 360), 6),
          makePackStroke('rn_2', linePts(310, 120, 210, 480), 6),
          makePackStroke('rn_3', linePts(520, 60, 420, 420), 6),
          makePackStroke('rn_4', linePts(740, 110, 640, 490), 6),
          makePackStroke('rn_5', linePts(900, 90, 810, 440), 6),
          makePackStroke('rn_6', linePts(240, 560, 150, 910), 6),
          makePackStroke('rn_7', linePts(620, 540, 530, 920), 6),
          makePackStroke('rn_8', linePts(840, 580, 750, 930), 6),
        ],
      },
    ],
  }
}

function buildCinemaBlockingPack(): CommunityPack {
  const vb = '0 0 1000 1000'
  return {
    spec: COMMUNITY_PACK_SPEC,
    id: 'pack_cinema_blocking',
    kind: 'stamp_pack',
    builtInCatalog: true,
    title: 'Cinematography & Blocking',
    titleKo: '영화 · 영상 블로킹 스탬프',
    author: 'Frameiea Open Community',
    version: '1.0.0',
    description: 'Dutch tilt tension, frame-within-frame doorway, bird-eye blocking map, and tracking motion arcs.',
    descriptionKo: '더치 틸트, 프레임 인 프레임 문틀, 탑뷰 블로킹 맵, 카메라 무빙 화살표 4종.',
    tags: ['film', 'cinema', 'blocking', 'shorts'],
    stamps: [
      {
        id: 'cin_dutch',
        name: 'Dutch Angle Horizon',
        nameKo: '더치 틸트 긴장 구도',
        category: 'cinema',
        description: 'Tilted 18-degree horizon line with leaning verticals for unease',
        descriptionKo: '기울어진 지평선으로 불안감·반전을 암시하는 더치 앵글',
        viewBox: vb,
        strokes: [
          makePackStroke('dt_1', linePts(20, 350, 980, 690), 9),
          makePackStroke('dt_2', linePts(340, 100, 180, 900), 6),
          makePackStroke('dt_3', linePts(760, 140, 600, 940), 6),
          makePackStroke('dt_4', circlePts(500, 420, 88, 98), 11),
        ],
      },
      {
        id: 'cin_doorframe',
        name: 'Frame-Within-Frame',
        nameKo: '프레임 인 프레임 문틀',
        category: 'cinema',
        description: 'Architectural doorway framing a distant focal subject',
        descriptionKo: '문틀·아치 너머로 피사체를 가두어 깊이감을 만드는 구도',
        viewBox: vb,
        strokes: [
          makePackStroke('df_1', rectPts(210, 110, 580, 840), 12),
          makePackStroke('df_2', linePts(0, 950, 1000, 950), 8),
          makePackStroke('df_3', circlePts(500, 470, 56, 64), 9),
          makePackStroke('df_4', linePts(500, 534, 500, 770), 9),
          makePackStroke('df_5', linePts(440, 610, 560, 610), 8),
          makePackStroke('df_6', linePts(500, 770, 455, 930), 8),
          makePackStroke('df_7', linePts(500, 770, 545, 930), 8),
        ],
      },
      {
        id: 'cin_birds_eye',
        name: 'Top-Down Blocking Map',
        nameKo: '버즈아이 · 동선 맵',
        category: 'cinema',
        description: 'Overhead spatial floorplan with subject positions and camera cone',
        descriptionKo: '인물 A/B 위치와 카메라 시야각을 정리하는 탑뷰 블로킹',
        viewBox: vb,
        strokes: [
          makePackStroke('be_1', rectPts(120, 120, 760, 760), 6),
          makePackStroke('be_2', circlePts(360, 340, 55, 55), 10),
          makePackStroke('be_3', circlePts(660, 420, 55, 55), 10),
          makePackStroke('be_4', linePts(500, 810, 320, 520), 8),
          makePackStroke('be_5', linePts(500, 810, 700, 520), 8),
          makePackStroke('be_6', rectPts(455, 790, 90, 60), 10),
        ],
      },
      {
        id: 'cin_pan_arrow',
        name: 'Camera Pan / Push Arrow',
        nameKo: '카메라 무빙 화살표',
        category: 'effect',
        description: 'Bold directorial tracking arrow showing lens or subject trajectory',
        descriptionKo: '카메라 패닝 또는 피사체 이동 방향을 표시하는 연출 화살표',
        viewBox: vb,
        strokes: [
          makePackStroke('pa_1', arcPts(500, 620, 340, 220, Math.PI * 1.1, Math.PI * 1.88, 16), 14),
          makePackStroke('pa_2', linePts(820, 540, 740, 470), 14),
          makePackStroke('pa_3', linePts(820, 540, 725, 585), 14),
        ],
      },
    ],
  }
}

function buildGenreTemplatesPack(): CommunityPack {
  // 1) Action Webtoon Boss Intro (3:4, 5 cuts)
  const bossDoc: StoryboardDocument = {
    ...createEmptyStoryboard('tpl_boss_intro', {
      title: 'Boss Entrance — 5-Cut Webtoon Climax',
      preset: 'webtoon',
      defaultAspectRatio: 'webtoon',
      defaultGutterPx: 72,
      activeFormat: 'webtoon',
      styleBible: {
        visualStyle: 'High-contrast Korean action manhwa lineart, dramatic rim light, crisp ink shadows',
        negativePrompt: 'soft pastel, cluttered background, blurry lines',
        genre: 'Action Fantasy Webtoon',
        continuityNotes: 'Maintain deep indigo shadows and glowing crimson weapon highlights across all 5 panels.',
      },
    }),
    cuts: [
      createEmptyCut(0, {
        direction: { shotSize: 'EWS', cameraAngle: 'Low', durationMs: 2200, aspectRatio: 'webtoon', gutterAfterPx: 140 },
        narrative: { act: 'intro', action: 'Shattered stone arena floor trembles as dust rises against a crimson sky.', dialogue: '', narration: 'The air pressure dropped in an instant.', sfx: 'RUMBLE—', caption: '' },
      }),
      createEmptyCut(1, {
        direction: { shotSize: 'ECU', cameraAngle: 'Eye', durationMs: 1800, aspectRatio: 'webtoon', gutterAfterPx: 160 },
        narrative: { act: 'event', action: 'Heavy armored boot crushes a fallen sword blade into sparks.', dialogue: '', narration: '', sfx: 'CRACK—!', caption: '' },
      }),
      createEmptyCut(2, {
        direction: { shotSize: 'CU', cameraAngle: 'High', durationMs: 2000, aspectRatio: 'webtoon', gutterAfterPx: 120 },
        narrative: { act: 'tension', action: 'Protagonist freezes mid-breath, eyes widening as shadow swallows them.', dialogue: 'No way… that aura—', narration: '', sfx: 'GASP', caption: '' },
      }),
      createEmptyCut(3, {
        direction: { shotSize: 'WS', cameraAngle: 'Low', durationMs: 2800, aspectRatio: 'webtoon', gutterAfterPx: 180 },
        narrative: { act: 'climax', action: 'Towering boss silhouette steps out of the smoke, cloak whipping sideways.', dialogue: 'You are late.', narration: '', sfx: 'WHOOOSH—', caption: '' },
      }),
      createEmptyCut(4, {
        direction: { shotSize: 'MS', cameraAngle: 'Dutch', durationMs: 2400, aspectRatio: 'webtoon', gutterAfterPx: 96 },
        narrative: { act: 'climax', action: 'Protagonist grips blade with both hands, sparks igniting into battle stance.', dialogue: 'Then let’s finish this right here!', narration: '', sfx: 'SHING—!', caption: '' },
      }),
    ],
  }

  // 2) YouTube Tech Product Review (16:9, 5 cuts)
  const techDoc: StoryboardDocument = {
    ...createEmptyStoryboard('tpl_yt_product', {
      title: 'YouTube Product Launch — Hook · Problem · Demo · CTA',
      preset: 'standard',
      defaultAspectRatio: '16:9',
      defaultGutterPx: 32,
      fps: 30,
      activeFormat: 'film',
      styleBible: {
        visualStyle: 'Crisp studio tech commercial, matte slate desk, soft key light with warm tungsten accent',
        negativePrompt: 'messy desk, harsh glare, low-res webcam',
        genre: 'YouTube Tech / SaaS Demo',
      },
    }),
    cuts: [
      createEmptyCut(0, {
        direction: { shotSize: 'CU', cameraAngle: 'Eye', cameraMove: 'Push In', durationMs: 3000, aspectRatio: '16:9' },
        narrative: { act: 'intro', action: 'Macro hero reveal of the product spinning smoothly into focus on a clean desk.', dialogue: 'Most workflows waste 40% of your week on file handoffs.', narration: '', sfx: 'Subtle whoosh', caption: 'HOOK (0:00–0:03)' },
      }),
      createEmptyCut(1, {
        direction: { shotSize: 'MS', cameraAngle: 'Eye', cameraMove: 'Static', durationMs: 3500, aspectRatio: '16:9' },
        narrative: { act: 'event', action: 'Split comparison: chaotic tabs & broken exports vs single clean canvas.', dialogue: 'Here is why traditional tools break when formats multiply.', narration: '', sfx: 'Soft click', caption: 'THE PROBLEM' },
      }),
      createEmptyCut(2, {
        direction: { shotSize: 'WS', cameraAngle: 'High', cameraMove: 'Tracking', durationMs: 4000, aspectRatio: '16:9' },
        narrative: { act: 'tension', action: 'Live screen-in-context walkthrough showing 1-click multi-format projection.', dialogue: 'Watch what happens when one source drives Webtoon, Shorts, and 16:9.', narration: '', sfx: 'UI chime', caption: 'LIVE DEMO' },
      }),
      createEmptyCut(3, {
        direction: { shotSize: 'CU', cameraAngle: 'Eye', cameraMove: 'Orbit Right', durationMs: 3000, aspectRatio: '16:9' },
        narrative: { act: 'climax', action: 'Real finished output playing smoothly inside NLE timeline.', dialogue: 'Zero re-drawing, zero lock-in, ready to ship in minutes.', narration: '', sfx: 'Upbeat swell', caption: 'THE PAYOFF' },
      }),
      createEmptyCut(4, {
        direction: { shotSize: 'MS', cameraAngle: 'Eye', cameraMove: 'Pull Out', durationMs: 3000, aspectRatio: '16:9' },
        narrative: { act: 'climax', action: 'Host smiling at desk with clean URL card floating in lower third.', dialogue: 'Try it free right in your browser — link in the description.', narration: '', sfx: 'Outro sting', caption: 'CTA' },
      }),
    ],
  }

  // 3) TikTok / Reels 30s Mini-Doc Explainer (9:16, 4 cuts)
  const docuShort: StoryboardDocument = {
    ...createEmptyStoryboard('tpl_shorts_explainer', {
      title: '9:16 Mini-Doc Explainer — 30s Retention Loop',
      preset: 'shorts',
      defaultAspectRatio: '9:16',
      defaultGutterPx: 28,
      fps: 30,
      activeFormat: 'shorts',
      styleBible: {
        visualStyle: 'Editorial documentary photography, bold kinetic typography safe-zone top third, Kodak Portra tone',
        genre: 'Short-Form Explainer / Edutainment',
      },
    }),
    cuts: [
      createEmptyCut(0, {
        direction: { shotSize: 'ECU', cameraAngle: 'Eye', cameraMove: 'Zoom In', durationMs: 2400, aspectRatio: '9:16' },
        narrative: { act: 'intro', action: 'Immediate visual curiosity gap in upper-center frame.', dialogue: 'Did you know 90% of storyboards get cut before shot 3?', narration: '', sfx: 'Record scratch', caption: '2.4s HOOK' },
      }),
      createEmptyCut(1, {
        direction: { shotSize: 'MS', cameraAngle: 'Eye', cameraMove: 'Handheld', durationMs: 3500, aspectRatio: '9:16' },
        narrative: { act: 'event', action: 'Fast visual proof comparing static slides vs timed animatic pacing.', dialogue: 'Audiences decide in two seconds if your rhythm feels alive.', narration: '', sfx: 'Pop', caption: 'VISUAL PROOF' },
      }),
      createEmptyCut(2, {
        direction: { shotSize: 'CU', cameraAngle: 'Low', cameraMove: 'Push In', durationMs: 3500, aspectRatio: '9:16' },
        narrative: { act: 'tension', action: 'Key insight diagram animating cleanly inside HUD-safe area.', dialogue: 'Fix the beat duration first, and the visuals click into place.', narration: '', sfx: 'Ding', caption: 'KEY INSIGHT' },
      }),
      createEmptyCut(3, {
        direction: { shotSize: 'WS', cameraAngle: 'Eye', cameraMove: 'Static', durationMs: 2600, aspectRatio: '9:16' },
        narrative: { act: 'climax', action: 'Looping visual handoff back to opening frame.', dialogue: 'Save this structure for your next upload — and that is why…', narration: '', sfx: 'Seamless loop swell', caption: 'LOOP CTA' },
      }),
    ],
  }

  return {
    spec: COMMUNITY_PACK_SPEC,
    id: 'pack_genre_templates',
    kind: 'template_pack',
    builtInCatalog: true,
    title: 'Genre Storyboard Templates Pack',
    titleKo: '장르별 프로 스토리보드 템플릿 팩',
    author: 'Frameiea Open Community',
    version: '1.0.0',
    description: 'Action webtoon boss entrance (3:4), YouTube product launch (16:9), and 9:16 mini-doc explainer retention loop.',
    descriptionKo: '액션 웹툰 보스 등장(3:4), 유튜브 제품 런칭(16:9), 9:16 숏폼 미니 다큐 리텐션 구조 템플릿 3종.',
    tags: ['templates', 'webtoon', 'youtube', 'shorts'],
    templates: [
      {
        id: 'tpl_boss_intro',
        title: 'Action Webtoon Boss Entrance (5 Cuts)',
        titleKo: '액션 웹툰 — 보스 등장 5컷 연출',
        format: 'webtoon',
        badge: '3:4 · Action',
        badgeKo: '3:4 · 액션',
        description: 'Classic 5-beat tension escalation from ground tremor to boss reveal and battle stance.',
        descriptionKo: '지진 예고 → 발걸음 ECU → 주인공 경악 → 로우앵글 보스 등장 → 전투 태세 5컷 구성.',
        tags: ['webtoon', 'action'],
        document: bossDoc,
      },
      {
        id: 'tpl_yt_product',
        title: 'YouTube Product Launch Video (16:9)',
        titleKo: '유튜브 제품·SaaS 런칭 영상 (16:9)',
        format: 'film',
        badge: '16:9 · Promo',
        badgeKo: '16:9 · 프로모',
        description: 'Proven 5-cut SaaS / product structure: 3s Hook → Problem → Demo → Payoff → CTA.',
        descriptionKo: '3초 훅 → 문제 제기 → 라이브 데모 → 결과 증명 → CTA 5컷 상업 영상 구조.',
        tags: ['film', 'youtube', 'promo'],
        document: techDoc,
      },
      {
        id: 'tpl_shorts_explainer',
        title: '9:16 Mini-Doc Retention Loop (Shorts)',
        titleKo: '9:16 쇼츠 지식·해설 리텐션 루프',
        format: 'shorts',
        badge: '9:16 · Explainer',
        badgeKo: '9:16 · 해설',
        description: '2.4s curiosity hook + visual proof + HUD-safe insight + seamless ending loop.',
        descriptionKo: '2.4초 호기심 훅 + 시각적 증거 + 안전영역 핵심 요약 + 무한 루프 엔딩.',
        tags: ['shorts', 'reels', 'explainer'],
        document: docuShort,
      },
    ],
  }
}

export const BUILT_IN_COMMUNITY_CATALOG: CommunityPack[] = [
  buildActionDynamicsPack(),
  buildWebtoonDialoguePack(),
  buildCinemaBlockingPack(),
  buildGenreTemplatesPack(),
]
