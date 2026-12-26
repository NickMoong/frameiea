/**
 * Frameiea MCP Core Library (Zero external dependencies, Node.js >= 18).
 *
 * Full-loop local-first storyboard & 6-engine AI video production MCP server for
 * Claude Code, Antigravity, Cursor, Windsurf, and any MCP client:
 * - Create, read, write, and non-destructively patch local AUF v3 (`auf/3.0`) boards
 *   and unpacked Frameiea Local Folder workspaces (`board.auf.json` + `assets/<sha256>.<ext>`)
 * - Compile native prompts & `auf-ai-video-pack/1.0` execution manifests across all 6 flagship
 *   AI video engines (Google Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo MiniMax, Runway Gen-4.5,
 *   OpenAI Sora) plus Midjourney & ComfyUI
 * - Ingest locally generated AI video clips (`.mp4`/`.webm`/`.mov`) & keyframes back onto cuts
 *   using SHA-256 content-addressed `auf-asset://assets/<hash>.<ext>` storage
 * - Export & conform industry middleware formats (OpenTimelineIO `.otio`, `.srt`, Fountain,
 *   Final Draft `.fdx`, Obsidian JSON Canvas, CapCut, Storyboarder, Readium DiViNa)
 * - Mint zero-backend `https://frameiea.com/#share=v1.<base64url>` live preview & remix URLs
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { sceneLocation, splitScript } from './scriptSplit.mjs'

export const MCP_SERVER_NAME = 'frameiea-mcp'
export const MCP_SERVER_VERSION = '0.4.0'
export const DEFAULT_BASE_URL = 'https://frameiea.com/'
export const MAX_SHARE_PAYLOAD_CHARS = 28_000
export const AUF_V3_SCHEMA_URI = 'https://frameiea.com/schemas/auf-v3.schema.json'
export const AUF_ASSET_URI_PREFIX = 'auf-asset://'
export const FOLDER_BOARD_FILENAME = 'board.auf.json'
export const FOLDER_ASSETS_DIR = 'assets'
export const MAX_INLINE_MEDIA_BYTES = 10 * 1024 * 1024
export const MAX_REMOTE_MEDIA_BYTES = 200 * 1024 * 1024
export const REMOTE_FETCH_TIMEOUT_MS = 60_000

const FORMAT_DEFAULTS = {
  webtoon: { preset: 'webtoon', aspectRatio: 'webtoon', fps: 24, durationMs: 2500, gutterPx: 56 },
  film: { preset: 'standard', aspectRatio: '16:9', fps: 24, durationMs: 3000, gutterPx: 32 },
  shorts: { preset: 'shorts', aspectRatio: '9:16', fps: 30, durationMs: 2400, gutterPx: 32 },
  sns: { preset: 'standard', aspectRatio: '1:1', fps: 24, durationMs: 3000, gutterPx: 28 },
  animation: { preset: 'animation', aspectRatio: '4:3', fps: 24, durationMs: 2500, gutterPx: 32 },
}

const VALID_ACTS = new Set(['intro', 'event', 'tension', 'climax'])
const VALID_RATIOS = new Set(['16:9', '9:16', '4:3', '1:1', 'webtoon'])

const MJ_ASPECT_MAP = {
  '16:9': '16:9',
  '9:16': '9:16',
  '4:3': '4:3',
  '1:1': '1:1',
  webtoon: '2:3',
}

const ACT_MOOD_MAP = {
  intro: 'establishing atmospheric mood',
  event: 'clear narrative progression',
  tension: 'dramatic rising tension',
  climax: 'intense climactic energy',
}

const SHOT_SIZE_PROSE = {
  EWS: 'Extreme wide establishing shot',
  WS: 'Wide shot',
  FS: 'Full shot',
  MS: 'Medium shot',
  MCU: 'Medium close-up',
  CU: 'Close-up',
  ECU: 'Extreme close-up',
  OTS: 'Over-the-shoulder shot',
  POV: 'First-person POV shot',
}

const ANGLE_PROSE = {
  eye: 'eye-level perspective',
  high: 'high-angle perspective',
  low: 'low-angle perspective',
  dutch: 'Dutch tilt angle',
  "bird's eye": "bird's-eye overhead perspective",
  overhead: 'overhead top-down perspective',
  'worm eye': "worm's-eye ground perspective",
}

const EXT_TO_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  avif: 'image/avif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  m4v: 'video/mp4',
  ogv: 'video/ogg',
}

const MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/ogg': 'ogv',
}

export const AI_VIDEO_ENGINE_SPECS = {
  veo_video: {
    id: 'veo_video',
    name: 'Google Veo 3.1',
    shortName: 'Veo 3.1',
    vendor: 'Google',
    durationBucketsSec: [4, 6, 8],
    minDurationSec: 4,
    maxDurationSec: 8,
    supportedRatios: ['16:9', '9:16'],
    nativeAudio: true,
    firstLastFrame: true,
    multiShot: false,
    maxMultiShotCuts: 1,
    maxMultiShotSec: 8,
    supportsNegativePrompt: true,
    refTokenStyle: 'ingredients',
    syntaxHighlight: '5-Part Cinema · Native Audio/Dialogue · FLF2V',
  },
  kling_video: {
    id: 'kling_video',
    name: 'Kling 3.0',
    shortName: 'Kling 3.0',
    vendor: 'Kuaishou',
    durationBucketsSec: [3, 5, 8, 10, 15],
    minDurationSec: 3,
    maxDurationSec: 15,
    supportedRatios: ['16:9', '9:16', '1:1'],
    nativeAudio: true,
    firstLastFrame: true,
    multiShot: true,
    maxMultiShotCuts: 6,
    maxMultiShotSec: 15,
    supportsNegativePrompt: true,
    refTokenStyle: 'element',
    syntaxHighlight: 'Multi-Shot AI Director (<=6 shots/15s) · @Element',
  },
  seedance_video: {
    id: 'seedance_video',
    name: 'Seedance 2.5',
    shortName: 'Seedance 2.5',
    vendor: 'ByteDance',
    durationBucketsSec: [4, 5, 8, 10, 15, 30],
    minDurationSec: 4,
    maxDurationSec: 30,
    supportedRatios: ['16:9', '9:16', '1:1', '4:3'],
    nativeAudio: true,
    firstLastFrame: true,
    multiShot: true,
    maxMultiShotCuts: 8,
    maxMultiShotSec: 30,
    supportsNegativePrompt: false,
    refTokenStyle: 'image_ref',
    syntaxHighlight: '@Image Multimodal Ref · Extended Multi-Shot (<=30s)',
  },
  hailuo_video: {
    id: 'hailuo_video',
    name: 'Hailuo (MiniMax)',
    shortName: 'Hailuo',
    vendor: 'MiniMax',
    durationBucketsSec: [6, 10],
    minDurationSec: 6,
    maxDurationSec: 10,
    supportedRatios: ['16:9', '9:16', '1:1'],
    nativeAudio: false,
    firstLastFrame: true,
    multiShot: false,
    maxMultiShotCuts: 1,
    maxMultiShotSec: 10,
    supportsNegativePrompt: false,
    refTokenStyle: 'subject_ref',
    syntaxHighlight: 'Leading [Camera Brackets] · S2V Subject Ref',
  },
  runway_video: {
    id: 'runway_video',
    name: 'Runway Gen-4.5',
    shortName: 'Runway 4.5',
    vendor: 'Runway',
    durationBucketsSec: [5, 10],
    minDurationSec: 5,
    maxDurationSec: 10,
    supportedRatios: ['16:9', '9:16', '1:1', '4:3'],
    nativeAudio: false,
    firstLastFrame: true,
    multiShot: false,
    maxMultiShotCuts: 1,
    maxMultiShotSec: 10,
    supportsNegativePrompt: false,
    refTokenStyle: 'reference',
    syntaxHighlight: 'Positive-Only DP Kinetic Physics Motion',
  },
  sora_video: {
    id: 'sora_video',
    name: 'OpenAI Sora',
    shortName: 'Sora',
    vendor: 'OpenAI',
    durationBucketsSec: [4, 5, 8, 10, 12, 15, 20],
    minDurationSec: 4,
    maxDurationSec: 20,
    supportedRatios: ['16:9', '9:16', '1:1'],
    nativeAudio: true,
    firstLastFrame: true,
    multiShot: true,
    maxMultiShotCuts: 6,
    maxMultiShotSec: 20,
    supportsNegativePrompt: false,
    refTokenStyle: 'cameo',
    syntaxHighlight: 'World-Sim Cinema · Storyboard Cards (<=20s)',
  },
}

function makeId(prefix, index) {
  const rand = Math.random().toString(36).slice(2, 7)
  return `${prefix}_${Date.now().toString(36)}_${index ?? rand}`
}

function stripOuterQuotes(text) {
  const trimmed = String(text ?? '').trim()
  if (trimmed.length >= 2) {
    const first = trimmed[0]
    const last = trimmed[trimmed.length - 1]
    if ((first === '"' && last === '"') || (first === '“' && last === '”')) {
      return trimmed.slice(1, -1).trim()
    }
  }
  return trimmed
}

function formatSentenceClause(text) {
  const trimmed = String(text ?? '').trim()
  if (!trimmed) return ''
  return /[.!?…—]$/.test(trimmed) ? trimmed : `${trimmed}.`
}

function formatTimecode(ms) {
  const totalSec = Math.max(0, Math.round(ms / 1000))
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function formatSrtTimestamp(ms) {
  const clamped = Math.max(0, Math.round(ms))
  const hours = Math.floor(clamped / 3_600_000)
  const mins = Math.floor((clamped % 3_600_000) / 60_000)
  const secs = Math.floor((clamped % 60_000) / 1000)
  const millis = clamped % 1000
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`
}

function mapShotSizeProse(shotSize) {
  const key = String(shotSize ?? '').trim().toUpperCase()
  if (!key) return 'Medium shot'
  return SHOT_SIZE_PROSE[key] ?? String(shotSize).trim()
}

function mapAngleProse(angle) {
  const key = String(angle ?? '').trim().toLowerCase()
  if (!key) return ''
  return ANGLE_PROSE[key] ?? `${String(angle).trim()} angle`
}

function mapCameraMoveProse(cameraMove) {
  const raw = String(cameraMove ?? '').trim()
  if (!raw) return 'subtle natural camera movement'
  switch (raw.toLowerCase()) {
    case 'static':
      return 'locked-off static tripod framing'
    case 'push in':
    case 'slow push in':
      return 'smooth slow dolly push-in toward the subject'
    case 'pull out':
    case 'pull back':
    case 'slow pull back':
      return 'smooth dolly pull-out revealing the surrounding space'
    case 'pan left':
      return 'controlled horizontal pan left'
    case 'pan right':
    case 'pan':
      return 'controlled horizontal pan right'
    case 'tilt up':
      return 'steady vertical tilt upward'
    case 'tilt down':
    case 'tilt':
      return 'steady vertical tilt downward'
    case 'truck left':
    case 'slide left':
      return 'lateral camera truck sliding left'
    case 'truck right':
    case 'slide right':
      return 'lateral camera truck sliding right'
    case 'pedestal up':
      return 'vertical pedestal crane rise'
    case 'pedestal down':
      return 'vertical pedestal crane descent'
    case 'orbit left':
      return 'counter-clockwise orbital arc around the subject'
    case 'orbit right':
      return 'clockwise orbital arc around the subject'
    case 'tracking':
      return 'fluid tracking shot following subject motion'
    case 'zoom in':
      return 'gradual optical zoom in'
    case 'zoom out':
      return 'gradual optical zoom out'
    case 'handheld':
      return 'organic handheld camera motion with subtle micro-shake'
    case 'rack focus':
      return 'shallow depth-of-field rack focus shift from foreground to subject'
    default:
      return raw
  }
}

export function mapHailuoBracket(cameraMove) {
  const raw = String(cameraMove || '').trim().toLowerCase()
  if (!raw || raw === 'static' || raw === 'fixed' || raw === '고정') return '[Static shot]'
  if (/(push\s*in|dolly\s*in|drone\s*push|푸시\s*인|달리\s*인)/.test(raw)) return '[Push in]'
  if (/(pull\s*out|pull\s*back|dolly\s*out|풀\s*아웃|풀\s*백|달리\s*아웃)/.test(raw)) return '[Pull out]'
  if (/(pan\s*left|좌\s*팬|팬\s*레프트)/.test(raw)) return '[Pan left]'
  if (/(pan\s*right|우\s*팬|팬\s*라이트|^pan$|패닝)/.test(raw)) return '[Pan right]'
  if (/(tilt\s*up|틸트\s*업)/.test(raw)) return '[Tilt up]'
  if (/(tilt\s*down|틸트\s*다운|^tilt$|틸트)/.test(raw)) return '[Tilt down]'
  if (/(truck\s*left|slide\s*left|트럭\s*레프트|슬라이드\s*좌)/.test(raw)) return '[Truck left]'
  if (/(truck\s*right|slide\s*right|트럭\s*라이트|슬라이드\s*우)/.test(raw)) return '[Truck right]'
  if (/(pedestal\s*up|crane\s*up|크레인\s*업|페데스탈\s*업)/.test(raw)) return '[Pedestal up]'
  if (/(pedestal\s*down|crane\s*down|크레인\s*다운|페데스탈\s*다운)/.test(raw)) return '[Pedestal down]'
  if (/(orbit\s*left|오빗\s*좌)/.test(raw)) return '[Orbit left]'
  if (/(orbit\s*right|orbit|오빗)/.test(raw)) return '[Orbit right]'
  if (/(zoom\s*in|줌\s*인)/.test(raw)) return '[Zoom in]'
  if (/(zoom\s*out|줌\s*아웃)/.test(raw)) return '[Zoom out]'
  if (/(handheld|shake|핸드헬드|흔들림)/.test(raw)) return '[Shake]'
  if (/(track|follow|트래킹|팔로우)/.test(raw)) return '[Tracking shot]'
  if (/(slow\s*motion|슬로\s*모션)/.test(raw)) return '[Static shot]'
  if (/(rack\s*focus|랙\s*포커스)/.test(raw)) return '[Push in]'
  return '[Tracking shot]'
}

function snapDurationForEngine(durationMs, target) {
  const spec = AI_VIDEO_ENGINE_SPECS[target]
  const requestedSec = Number(Math.max(0.3, (durationMs || 2500) / 1000).toFixed(1))
  if (!spec) {
    return { requestedSec, snappedSec: requestedSec, needsExtension: false }
  }
  const ceiling = spec.durationBucketsSec.find((b) => b >= requestedSec)
  const snappedSec = ceiling ?? spec.durationBucketsSec[spec.durationBucketsSec.length - 1]
  return {
    requestedSec,
    snappedSec,
    needsExtension: requestedSec > spec.maxDurationSec,
  }
}

function resolveEngineAspectRatio(ratio, target) {
  const spec = AI_VIDEO_ENGINE_SPECS[target]
  if (!spec) return { requested: ratio, resolved: ratio, adapted: false }
  if (spec.supportedRatios.includes(ratio)) {
    return { requested: ratio, resolved: ratio, adapted: false }
  }
  if (ratio === 'webtoon') {
    const resolved = spec.supportedRatios.includes('9:16') ? '9:16' : spec.supportedRatios[0]
    return { requested: ratio, resolved, adapted: true }
  }
  const resolved = spec.supportedRatios.includes('16:9') ? '16:9' : spec.supportedRatios[0]
  return { requested: ratio, resolved, adapted: true }
}

export function matchFilenameToCutIndex(filename, totalCuts) {
  if (!filename || totalCuts <= 0) return null
  const stem = path.basename(filename).replace(/\.[^.]+$/, '')
  const explicitMatch = stem.match(/(?:^|[_\-\s])(?:cut|scene|panel|shot|c)[_\-\s]?0*(\d+)/i)
  const leadingMatch = stem.match(/^0*(\d+)(?:[_\-\s]|$)/)
  const trailingMatch = stem.match(/[_\-\s]0*(\d+)$/)
  const rawNum = explicitMatch?.[1] ?? leadingMatch?.[1] ?? trailingMatch?.[1]
  if (!rawNum) return null
  const idx = Number.parseInt(rawNum, 10) - 1
  if (Number.isNaN(idx) || idx < 0 || idx >= totalCuts) return null
  return idx
}

export function inferAiVideoEngineFromFilename(filename) {
  const lower = String(filename || '').toLowerCase()
  if (/\bveo\b|veo[_-]?3/.test(lower)) return 'veo_video'
  if (/\bkling\b|kling[_-]?[23]/.test(lower)) return 'kling_video'
  if (/seedance|jimeng/.test(lower)) return 'seedance_video'
  if (/hailuo|minimax/.test(lower)) return 'hailuo_video'
  if (/runway|gen[_-]?4/.test(lower)) return 'runway_video'
  if (/\bsora\b|sora[_-]?2/.test(lower)) return 'sora_video'
  return null
}

function normalizeCutInput(cut, idx, meta, format) {
  const act = VALID_ACTS.has(cut.act) ? cut.act : undefined
  const aspectRatio = VALID_RATIOS.has(cut.aspectRatio) ? cut.aspectRatio : meta.aspectRatio
  const durationMs =
    typeof cut.durationMs === 'number' && cut.durationMs >= 0
      ? Math.round(cut.durationMs)
      : typeof cut.durationSec === 'number' && cut.durationSec >= 0
        ? Math.round(cut.durationSec * 1000)
        : meta.durationMs

  const overlays = Array.isArray(cut.overlays) ? cut.overlays : []
  if (overlays.length === 0) {
    if (cut.dialogue && String(cut.dialogue).trim() && format === 'webtoon') {
      overlays.push({
        id: makeId('ov', `${idx}_d`),
        type: 'speech_bubble',
        x: 64,
        y: 26,
        text: String(cut.dialogue).trim(),
      })
    } else if (cut.caption && String(cut.caption).trim() && format === 'shorts') {
      overlays.push({
        id: makeId('ov', `${idx}_c`),
        type: 'subtitle',
        x: 50,
        y: 22,
        text: String(cut.caption).trim(),
      })
    }
  }

  return {
    id: cut.id ? String(cut.id) : makeId('cut', idx + 1),
    order: idx,
    narrative: {
      ...(act ? { act } : {}),
      action: String(cut.action ?? '').trim(),
      dialogue: String(cut.dialogue ?? '').trim(),
      narration: String(cut.narration ?? '').trim(),
      sfx: String(cut.sfx ?? '').trim(),
      caption: String(cut.caption ?? '').trim(),
      ...(cut.speaker ? { speaker: String(cut.speaker).trim() } : {}),
      ...(cut.notes ? { notes: String(cut.notes).trim() } : {}),
    },
    direction: {
      shotSize: cut.shotSize ? String(cut.shotSize).trim() : 'MS',
      ...(cut.cameraAngle ? { cameraAngle: String(cut.cameraAngle).trim() } : {}),
      ...(cut.cameraMove ? { cameraMove: String(cut.cameraMove).trim() } : {}),
      ...(cut.transition ? { transition: String(cut.transition).trim() } : {}),
      durationMs,
      aspectRatio,
      ...(format === 'webtoon' ? { gutterAfterPx: meta.gutterPx } : {}),
    },
    refs: Array.isArray(cut.refs)
      ? cut.refs
          .filter((r) => r && r.title)
          .map((r, rIdx) => ({
            id: r.id ? String(r.id) : makeId('ref', `${idx}_${rIdx}`),
            title: String(r.title).trim(),
            ...(r.type ? { type: String(r.type).trim() } : {}),
            ...(r.summary ? { summary: String(r.summary).trim() } : {}),
          }))
      : [],
    visuals: {
      candidates: [],
      overlays,
    },
    ...(cut.externalBrief ? { externalBrief: String(cut.externalBrief).trim() } : {}),
  }
}

/**
 * Builds a strict AUF v3 (`auf/3.0`) StoryboardDocument from structured tool arguments.
 */
export function buildAufDocument(input = {}) {
  const format = FORMAT_DEFAULTS[input.format] ? input.format : 'shorts'
  const meta = FORMAT_DEFAULTS[format]
  const now = Date.now()

  const rawCuts = Array.isArray(input.cuts) ? input.cuts : []
  const cuts = rawCuts.map((cut, idx) => normalizeCutInput(cut, idx, meta, format))

  const styleBible =
    input.styleBible && typeof input.styleBible === 'object'
      ? {
          ...(input.styleBible.visualStyle
            ? { visualStyle: String(input.styleBible.visualStyle).trim() }
            : {}),
          ...(input.styleBible.negativePrompt
            ? { negativePrompt: String(input.styleBible.negativePrompt).trim() }
            : {}),
          ...(input.styleBible.genre ? { genre: String(input.styleBible.genre).trim() } : {}),
          ...(input.styleBible.continuityNotes
            ? { continuityNotes: String(input.styleBible.continuityNotes).trim() }
            : {}),
        }
      : undefined

  const characterAnchors = Array.isArray(input.characterAnchors)
    ? input.characterAnchors
        .filter((c) => c && c.title)
        .map((c, idx) => ({
          id: c.id ? String(c.id) : makeId('char', idx + 1),
          title: String(c.title).trim(),
          type: c.type ? String(c.type).trim() : 'Character',
          ...(c.summary ? { summary: String(c.summary).trim() } : {}),
        }))
    : undefined

  const fps = typeof input.fps === 'number' && input.fps > 0 ? input.fps : meta.fps

  return {
    $schema: AUF_V3_SCHEMA_URI,
    formatVersion: 3,
    spec: 'auf/3.0',
    id: input.id ? String(input.id) : makeId('sb', 'mcp'),
    projectId: input.projectId ? String(input.projectId) : makeId('proj', 'mcp'),
    title: String(input.title || 'Untitled Storyboard').trim(),
    preset: meta.preset,
    fps,
    timing: {
      fps: Number.isInteger(fps) ? { num: fps, den: 1 } : { num: Math.round(fps * 1000), den: 1000 },
    },
    defaultAspectRatio: meta.aspectRatio,
    defaultGutterPx: meta.gutterPx,
    activeFormat: format,
    ...(styleBible && Object.keys(styleBible).length > 0 ? { styleBible } : {}),
    ...(characterAnchors && characterAnchors.length > 0 ? { characterAnchors } : {}),
    cuts,
    updatedAt: now,
  }
}

/**
 * Builds a board from a raw prose/screenplay script, split by the same rules as the app
 * (`scriptSplit.mjs`), with one scene per heading (`S#1. ...`, `INT. ...`).
 * Adds story acts, and varied shot sizes where the script names none.
 */
export function buildAufDocumentFromScript(args) {
  const { scenes: headings, beats } = splitScript(String(args.script || ''), {
    subdivide: args.subdivide !== false,
  })
  const doc = buildAufDocument({
    title: args.title || 'Script Storyboard',
    format: args.format,
    styleBible: args.styleBible,
    characterAnchors: args.characterAnchors,
    cuts: beats.map((beat, idx) => {
      const ratioIdx = beats.length <= 1 ? 0 : idx / (beats.length - 1)
      return {
        ...beat,
        act: idx === 0 ? 'intro' : ratioIdx >= 0.85 ? 'climax' : ratioIdx >= 0.55 ? 'tension' : 'event',
        shotSize: beat.shotSize ?? (idx === 0 ? 'CU' : idx % 3 === 1 ? 'WS' : 'MS'),
      }
    }),
  })
  if (headings.length === 0) return doc

  const scenes = headings.map((heading, i) => ({ id: makeId('scn', i + 1), heading, cutIds: [] }))
  doc.cuts.forEach((cut, i) => {
    const scene = scenes[beats[i].sceneIndex]
    if (!scene) return
    cut.sceneId = scene.id
    scene.cutIds.push(cut.id)
  })
  return { ...doc, scenes }
}

/**
 * Encodes an AUF StoryboardDocument into Frameiea's zero-backend `#share=v1.<base64url>` URL.
 * Compatible with `parseShareHash` in `src/core/shareLink.ts`.
 */
export function encodeFrameieaShareUrl(doc, baseUrl = DEFAULT_BASE_URL) {
  const sanitized = {
    ...doc,
    cuts: (doc.cuts ?? []).map((cut, idx) => ({
      ...cut,
      order: idx,
      visuals: {
        ...cut.visuals,
        candidates: (cut.visuals?.candidates ?? []).filter(
          (c) =>
            typeof c.url === 'string' &&
            !c.url.startsWith('data:') &&
            !c.url.startsWith(AUF_ASSET_URI_PREFIX),
        ),
        overlays: cut.visuals?.overlays ?? [],
      },
    })),
  }

  const json = JSON.stringify(sanitized)
  const compressed = zlib.deflateRawSync(Buffer.from(json, 'utf8'))
  const encoded = `v1.${compressed.toString('base64url')}`
  const hash = `#share=${encoded}`
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`

  return {
    url: `${normalizedBase}${hash}`,
    hash,
    payloadChars: encoded.length,
    tooLarge: encoded.length > MAX_SHARE_PAYLOAD_CHARS,
  }
}

function getEffectiveCutDurationMs(doc, cut, formatOverride) {
  const activeFmt = formatOverride || doc.activeFormat
  const fmtOverride = activeFmt ? cut.formatOverrides?.[activeFmt] : undefined
  if (typeof fmtOverride?.durationMs === 'number' && fmtOverride.durationMs >= 0) {
    return fmtOverride.durationMs
  }
  if (typeof cut.direction?.durationMs === 'number' && cut.direction.durationMs >= 0) {
    return cut.direction.durationMs
  }
  return FORMAT_DEFAULTS[activeFmt]?.durationMs ?? 2500
}

function getEffectiveCutAspectRatio(doc, cut, formatOverride) {
  const activeFmt = formatOverride || doc.activeFormat
  const fmtOverride = activeFmt ? cut.formatOverrides?.[activeFmt] : undefined
  if (fmtOverride?.aspectRatio && VALID_RATIOS.has(fmtOverride.aspectRatio)) {
    return fmtOverride.aspectRatio
  }
  if (formatOverride && FORMAT_DEFAULTS[formatOverride]) {
    return FORMAT_DEFAULTS[formatOverride].aspectRatio
  }
  return cut.direction?.aspectRatio ?? doc.defaultAspectRatio ?? '16:9'
}

/**
 * Runs quick format diagnostics (Shorts 3s hook & <=60s checks, cut totals).
 */
export function auditDocument(doc) {
  const cuts = doc.cuts ?? []
  const totalDurationMs = cuts.reduce((sum, c) => sum + getEffectiveCutDurationMs(doc, c), 0)
  const warnings = []

  if (doc.activeFormat === 'shorts') {
    const firstMs = cuts.length > 0 ? getEffectiveCutDurationMs(doc, cuts[0]) : 2500
    if (cuts.length > 0 && firstMs > 3000) {
      warnings.push(`Opening hook cut is ${(firstMs / 1000).toFixed(1)}s (recommended <= 3.0s).`)
    }
    if (totalDurationMs > 60_000) {
      warnings.push(`Total Shorts duration is ${(totalDurationMs / 1000).toFixed(1)}s (exceeds 60s).`)
    }
  }

  return {
    cutCount: cuts.length,
    totalDurationSec: Number((totalDurationMs / 1000).toFixed(1)),
    warnings,
  }
}

/**
 * Resolves a local `.auf.json` path OR unpacked Frameiea Local Folder path (`<dir>/board.auf.json`).
 */
export function resolveBoardTarget(filePath, { forWrite = false, folderMode = false } = {}) {
  if (!filePath || typeof filePath !== 'string' || !filePath.trim()) {
    throw new Error('filePath is required')
  }
  const raw = filePath.trim()
  const endsWithSep = raw.endsWith('/') || raw.endsWith('\\')
  const resolved = path.resolve(raw)

  if (fs.existsSync(resolved)) {
    const stat = fs.statSync(resolved)
    if (stat.isDirectory()) {
      return {
        boardPath: path.join(resolved, FOLDER_BOARD_FILENAME),
        workspaceDir: resolved,
        isFolderWorkspace: true,
      }
    }
    return {
      boardPath: resolved,
      workspaceDir: path.dirname(resolved),
      isFolderWorkspace: path.basename(resolved) === FOLDER_BOARD_FILENAME,
    }
  }

  if (forWrite && (folderMode || endsWithSep || !path.extname(resolved))) {
    return {
      boardPath: path.join(resolved, FOLDER_BOARD_FILENAME),
      workspaceDir: resolved,
      isFolderWorkspace: true,
    }
  }

  return {
    boardPath: resolved,
    workspaceDir: path.dirname(resolved),
    isFolderWorkspace: path.basename(resolved) === FOLDER_BOARD_FILENAME,
  }
}

function extractAssetFilename(uri) {
  if (typeof uri !== 'string' || !uri.startsWith(AUF_ASSET_URI_PREFIX)) return null
  const rel = uri.slice(AUF_ASSET_URI_PREFIX.length).replace(/^\/+/, '')
  const normalized = rel.startsWith(`${FOLDER_ASSETS_DIR}/`)
    ? rel.slice(FOLDER_ASSETS_DIR.length + 1)
    : rel
  if (!normalized || normalized.includes('..') || normalized.includes('/') || normalized.includes('\\')) {
    return null
  }
  return normalized
}

/**
 * Loads an AUF v2/v3 storyboard JSON file from disk (supports `.auf.json` or unpacked folder).
 */
export function loadStoryboardFromDisk(filePath) {
  const target = resolveBoardTarget(filePath, { forWrite: false })
  if (!fs.existsSync(target.boardPath)) {
    throw new Error(`Storyboard file not found: ${target.boardPath}`)
  }
  const raw = fs.readFileSync(target.boardPath, 'utf8')
  let doc
  try {
    doc = JSON.parse(raw)
  } catch (err) {
    throw new Error(`Invalid JSON in ${target.boardPath}: ${err.message}`)
  }
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.cuts)) {
    throw new Error(`Not a valid Frameiea AUF storyboard document (missing cuts[]): ${target.boardPath}`)
  }
  return { doc, ...target }
}

/**
 * Writes an AUF v3 storyboard document to disk cleanly.
 */
export function saveStoryboardToDisk(filePath, doc, { folderMode = false } = {}) {
  const target = resolveBoardTarget(filePath, { forWrite: true, folderMode })
  fs.mkdirSync(path.dirname(target.boardPath), { recursive: true })
  const fps = typeof doc.fps === 'number' && doc.fps > 0 ? doc.fps : 24
  const normalized = {
    $schema: doc.$schema || AUF_V3_SCHEMA_URI,
    ...doc,
    formatVersion: 3,
    spec: 'auf/3.0',
    timing:
      doc.timing && doc.timing.fps
        ? doc.timing
        : {
            fps: Number.isInteger(fps) ? { num: fps, den: 1 } : { num: Math.round(fps * 1000), den: 1000 },
          },
    updatedAt: Date.now(),
  }
  fs.writeFileSync(target.boardPath, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8')
  return { doc: normalized, ...target }
}

function summarizeCutVisual(cut, workspaceDir) {
  const candidates = Array.isArray(cut.visuals?.candidates) ? cut.visuals.candidates : []
  if (candidates.length === 0) {
    return { candidateCount: 0, activeVisual: null }
  }
  const active =
    candidates.find((c) => c.id === cut.visuals?.activeCandidateId) ?? candidates[candidates.length - 1]
  let urlDisplay = active.url
  let diskPath = null
  let existsOnDisk = null

  if (typeof active.url === 'string' && active.url.startsWith('data:')) {
    const comma = active.url.indexOf(',')
    const header = comma > 0 ? active.url.slice(0, comma) : 'data:'
    const approxKb = Math.round(((active.url.length - Math.max(0, comma + 1)) * 0.75) / 1024)
    urlDisplay = `[inline ${header} ~${approxKb}KB]`
  } else {
    const assetName = extractAssetFilename(active.url)
    if (assetName && workspaceDir) {
      diskPath = path.join(workspaceDir, FOLDER_ASSETS_DIR, assetName)
      existsOnDisk = fs.existsSync(diskPath)
    }
  }

  return {
    candidateCount: candidates.length,
    activeVisual: {
      id: active.id,
      kind: active.kind || 'image',
      source: active.source || 'upload',
      uri: urlDisplay,
      ...(active.assetId ? { assetId: active.assetId } : {}),
      ...(diskPath ? { diskPath, existsOnDisk } : {}),
      ...(active.label ? { label: active.label } : {}),
      ...(active.provenance?.generator ? { generator: active.provenance.generator } : {}),
    },
  }
}

/**
 * Produces a token-efficient summary of a storyboard file without flooding context with base64 blobs.
 */
export function summarizeStoryboardFile(filePath) {
  const { doc, boardPath, workspaceDir, isFolderWorkspace } = loadStoryboardFromDisk(filePath)
  const audit = auditDocument(doc)
  const share = encodeFrameieaShareUrl(doc)
  const cuts = (doc.cuts ?? []).map((cut, idx) => {
    const media = summarizeCutVisual(cut, workspaceDir)
    return {
      cutNumber: idx + 1,
      cutCode: `CUT_${String(idx + 1).padStart(3, '0')}`,
      id: cut.id,
      ...(sceneOfCut(doc, cut) ? { scene: sceneOfCut(doc, cut).heading } : {}),
      ...(cut.narrative?.act ? { act: cut.narrative.act } : {}),
      shotSize: cut.direction?.shotSize || 'MS',
      ...(cut.direction?.cameraAngle ? { cameraAngle: cut.direction.cameraAngle } : {}),
      ...(cut.direction?.cameraMove ? { cameraMove: cut.direction.cameraMove } : {}),
      durationMs: getEffectiveCutDurationMs(doc, cut),
      aspectRatio: getEffectiveCutAspectRatio(doc, cut),
      action: cut.narrative?.action || '',
      ...(cut.narrative?.dialogue ? { dialogue: cut.narrative.dialogue } : {}),
      ...(cut.narrative?.narration ? { narration: cut.narrative.narration } : {}),
      ...(cut.narrative?.sfx ? { sfx: cut.narrative.sfx } : {}),
      ...(cut.narrative?.caption ? { caption: cut.narrative.caption } : {}),
      ...(cut.narrative?.speaker ? { speaker: cut.narrative.speaker } : {}),
      ...(cut.narrative?.notes ? { notes: cut.narrative.notes } : {}),
      ...(cut.externalBrief ? { externalBrief: cut.externalBrief } : {}),
      ...(Array.isArray(cut.refs) && cut.refs.length > 0 ? { refs: cut.refs } : {}),
      overlayCount: Array.isArray(cut.visuals?.overlays) ? cut.visuals.overlays.length : 0,
      hasSketch: Boolean(cut.visuals?.sketch?.strokes?.length),
      ...media,
    }
  })

  return {
    resolvedBoardPath: boardPath,
    workspaceDir,
    isFolderWorkspace,
    summary: {
      id: doc.id,
      title: doc.title || 'Untitled Storyboard',
      formatVersion: doc.formatVersion ?? 3,
      spec: doc.spec ?? 'auf/3.0',
      activeFormat: doc.activeFormat || 'film',
      fps: doc.fps || 24,
      defaultAspectRatio: doc.defaultAspectRatio || '16:9',
      cutCount: cuts.length,
      totalDurationSec: audit.totalDurationSec,
      assetCount: doc.assets && typeof doc.assets === 'object' ? Object.keys(doc.assets).length : 0,
      ...(doc.styleBible ? { styleBible: doc.styleBible } : {}),
      ...(doc.characterAnchors?.length ? { characterAnchors: doc.characterAnchors } : {}),
    },
    audit,
    livePreviewAndRemixUrl: share.tooLarge ? null : share.url,
    tooLargeForUrl: share.tooLarge,
    cuts,
  }
}

/**
 * Non-destructively patches a cut (update / append / insert / delete) or project metadata
 * inside a local `.auf.json` or unpacked folder workspace.
 */
export function patchStoryboardFile(args) {
  const { doc, boardPath, workspaceDir, isFolderWorkspace } = loadStoryboardFromDisk(args.filePath)
  const format = FORMAT_DEFAULTS[args.format]
    ? args.format
    : FORMAT_DEFAULTS[doc.activeFormat]
      ? doc.activeFormat
      : 'film'
  const meta = FORMAT_DEFAULTS[format]
  const operation = args.operation || 'update'

  const nextDoc = structuredClone(doc)
  if (typeof args.title === 'string' && args.title.trim()) {
    nextDoc.title = args.title.trim()
  }
  if (args.format && FORMAT_DEFAULTS[args.format]) {
    nextDoc.activeFormat = args.format
    nextDoc.preset = FORMAT_DEFAULTS[args.format].preset
    nextDoc.defaultAspectRatio = FORMAT_DEFAULTS[args.format].aspectRatio
    nextDoc.fps = FORMAT_DEFAULTS[args.format].fps
  }
  if (args.styleBible && typeof args.styleBible === 'object') {
    nextDoc.styleBible = {
      ...(nextDoc.styleBible ?? {}),
      ...Object.fromEntries(
        Object.entries(args.styleBible).filter(([, v]) => v !== undefined),
      ),
    }
  }
  if (Array.isArray(args.characterAnchors)) {
    nextDoc.characterAnchors = args.characterAnchors
      .filter((c) => c && c.title)
      .map((c, idx) => ({
        id: c.id ? String(c.id) : makeId('char', idx + 1),
        title: String(c.title).trim(),
        type: c.type ? String(c.type).trim() : 'Character',
        ...(c.summary ? { summary: String(c.summary).trim() } : {}),
      }))
  }

  let affectedCut = null
  let affectedIndex = -1

  const findCutIndex = () => {
    if (args.cutId) {
      return nextDoc.cuts.findIndex((c) => c.id === args.cutId)
    }
    if (typeof args.cutNumber === 'number' && Number.isInteger(args.cutNumber)) {
      const idx = args.cutNumber - 1
      return idx >= 0 && idx < nextDoc.cuts.length ? idx : -1
    }
    return -1
  }

  if (operation === 'append') {
    const created = normalizeCutInput(args.patch || {}, nextDoc.cuts.length, meta, format)
    nextDoc.cuts.push(created)
    affectedIndex = nextDoc.cuts.length - 1
    affectedCut = created
  } else if (operation === 'insert') {
    const rawPos = typeof args.insertAt === 'number' ? args.insertAt - 1 : nextDoc.cuts.length
    const pos = Math.max(0, Math.min(nextDoc.cuts.length, Math.round(rawPos)))
    const created = normalizeCutInput(args.patch || {}, pos, meta, format)
    nextDoc.cuts.splice(pos, 0, created)
    affectedIndex = pos
    affectedCut = created
  } else if (operation === 'delete') {
    const idx = findCutIndex()
    if (idx < 0) {
      throw new Error('Cut not found for delete (provide valid cutId or 1-based cutNumber)')
    }
    const [removed] = nextDoc.cuts.splice(idx, 1)
    if (nextDoc.scenes) {
      nextDoc.scenes = nextDoc.scenes.map((s) => ({
        ...s,
        cutIds: (s.cutIds ?? []).filter((id) => id !== removed.id),
      }))
    }
    affectedIndex = idx
    affectedCut = removed
  } else if (args.patch && typeof args.patch === 'object') {
    const idx = findCutIndex()
    if (idx < 0) {
      throw new Error('Cut not found for update (provide valid cutId or 1-based cutNumber)')
    }
    const cur = nextDoc.cuts[idx]
    const p = args.patch
    const nextNarrative = { ...(cur.narrative ?? { action: '', dialogue: '', narration: '', sfx: '', caption: '' }) }
    if (p.act !== undefined && VALID_ACTS.has(p.act)) nextNarrative.act = p.act
    if (p.action !== undefined) nextNarrative.action = String(p.action).trim()
    if (p.dialogue !== undefined) nextNarrative.dialogue = String(p.dialogue).trim()
    if (p.narration !== undefined) nextNarrative.narration = String(p.narration).trim()
    if (p.sfx !== undefined) nextNarrative.sfx = String(p.sfx).trim()
    if (p.caption !== undefined) nextNarrative.caption = String(p.caption).trim()
    if (p.speaker !== undefined) nextNarrative.speaker = String(p.speaker).trim()
    if (p.notes !== undefined) nextNarrative.notes = String(p.notes).trim()

    const nextDirection = { ...(cur.direction ?? {}) }
    if (p.shotSize !== undefined) nextDirection.shotSize = String(p.shotSize).trim()
    if (p.cameraAngle !== undefined) nextDirection.cameraAngle = String(p.cameraAngle).trim()
    if (p.cameraMove !== undefined) nextDirection.cameraMove = String(p.cameraMove).trim()
    if (p.transition !== undefined) nextDirection.transition = String(p.transition).trim()
    if (typeof p.durationMs === 'number' && p.durationMs >= 0) {
      nextDirection.durationMs = Math.round(p.durationMs)
    } else if (typeof p.durationSec === 'number' && p.durationSec >= 0) {
      nextDirection.durationMs = Math.round(p.durationSec * 1000)
    }
    if (p.aspectRatio !== undefined && VALID_RATIOS.has(p.aspectRatio)) {
      nextDirection.aspectRatio = p.aspectRatio
    }

    const updatedCut = {
      ...cur,
      narrative: nextNarrative,
      direction: nextDirection,
      ...(p.externalBrief !== undefined ? { externalBrief: String(p.externalBrief).trim() } : {}),
      ...(Array.isArray(p.refs)
        ? {
            refs: p.refs
              .filter((r) => r && r.title)
              .map((r, rIdx) => ({
                id: r.id ? String(r.id) : makeId('ref', `${idx}_${rIdx}`),
                title: String(r.title).trim(),
                ...(r.type ? { type: String(r.type).trim() } : {}),
                ...(r.summary ? { summary: String(r.summary).trim() } : {}),
              })),
          }
        : {}),
    }

    nextDoc.cuts[idx] = updatedCut
    affectedIndex = idx
    affectedCut = updatedCut
  }

  nextDoc.cuts = nextDoc.cuts.map((c, idx) => ({ ...c, order: idx }))
  const saved = saveStoryboardToDisk(boardPath, nextDoc)
  const audit = auditDocument(saved.doc)
  const share = encodeFrameieaShareUrl(saved.doc)

  return {
    savedPath: saved.boardPath,
    workspaceDir,
    isFolderWorkspace,
    operation,
    ...(affectedCut
      ? {
          affectedCut: {
            cutNumber: affectedIndex + 1,
            id: affectedCut.id,
            action: affectedCut.narrative?.action || '',
            shotSize: affectedCut.direction?.shotSize,
            cameraMove: affectedCut.direction?.cameraMove,
            durationMs: affectedCut.direction?.durationMs,
          },
        }
      : {}),
    audit,
    livePreviewAndRemixUrl: share.tooLarge ? null : share.url,
  }
}

function attachCutMediaBytesToBoard(args, { bytes, basename, mime, rawExt, sourceUrl = null }) {
  const { doc, boardPath, workspaceDir } = loadStoryboardFromDisk(args.filePath)
  const canonicalMime = mime === 'image/jpg' ? 'image/jpeg' : mime
  const canonicalExt = MIME_TO_EXT[canonicalMime] || rawExt
  if (!canonicalMime || !MIME_TO_EXT[canonicalMime]) {
    throw new Error(
      `Unsupported media type "${canonicalMime || rawExt}". Supported images: png, jpg, jpeg, webp, gif, avif, svg. Supported videos: mp4, webm, mov, m4v, ogv.`,
    )
  }
  const kind = canonicalMime.startsWith('video/') ? 'video' : 'image'

  // Resolve target cut by cutId -> cutNumber -> filename inference
  let cutIdx = -1
  if (args.cutId) {
    cutIdx = doc.cuts.findIndex((c) => c.id === args.cutId)
  } else if (typeof args.cutNumber === 'number' && Number.isInteger(args.cutNumber)) {
    cutIdx = args.cutNumber - 1
  } else {
    const inferredIdx = matchFilenameToCutIndex(basename, doc.cuts.length)
    if (inferredIdx !== null) cutIdx = inferredIdx
  }

  if (cutIdx < 0 || cutIdx >= doc.cuts.length) {
    throw new Error(
      `Could not resolve target cut in ${boardPath} (provide cutId or 1-based cutNumber, or name media like CUT_001.mp4)`,
    )
  }

  const inferredEngineId =
    (args.engine && AI_VIDEO_ENGINE_SPECS[args.engine] ? args.engine : null) ||
    inferAiVideoEngineFromFilename(basename)
  const generatorLabel =
    (args.generator && String(args.generator).trim()) ||
    (inferredEngineId ? AI_VIDEO_ENGINE_SPECS[inferredEngineId].name : undefined)
  const isAi = Boolean(generatorLabel || args.promptUsed || inferredEngineId || sourceUrl)
  const now = Date.now()

  const provenance = {
    origin: isAi ? 'ai_generated' : 'human_upload',
    ...(generatorLabel ? { generator: generatorLabel } : {}),
    ...(isAi ? { c2paDigitalSourceType: 'trainedAlgorithmicMedia' } : {}),
    ...(args.promptUsed ? { promptUsed: String(args.promptUsed).trim() } : {}),
    ...(args.negativeUsed ? { negativeUsed: String(args.negativeUsed).trim() } : {}),
    ...(typeof args.seed === 'number' ? { seed: args.seed } : {}),
    createdAt: now,
  }

  const storageMode = args.storageMode === 'inline_data_url' ? 'inline_data_url' : 'folder_asset'
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex')
  const assetId = `ast_${sha256.slice(0, 16)}`
  let assetUri
  let assetDiskPath = null

  const nextDoc = structuredClone(doc)
  if (!nextDoc.assets || typeof nextDoc.assets !== 'object') {
    nextDoc.assets = {}
  }

  if (storageMode === 'inline_data_url') {
    if (bytes.length > MAX_INLINE_MEDIA_BYTES) {
      throw new Error(
        `File is ${(bytes.length / (1024 * 1024)).toFixed(1)}MB, which exceeds inline_data_url limit (10MB). Use default storageMode: "folder_asset".`,
      )
    }
    assetUri = `data:${canonicalMime};base64,${bytes.toString('base64')}`
  } else {
    const assetFilename = `${sha256.slice(0, 32)}.${canonicalExt}`
    assetUri = `${AUF_ASSET_URI_PREFIX}${FOLDER_ASSETS_DIR}/${assetFilename}`
    const assetsDir = path.join(workspaceDir, FOLDER_ASSETS_DIR)
    fs.mkdirSync(assetsDir, { recursive: true })
    assetDiskPath = path.join(assetsDir, assetFilename)
    if (!fs.existsSync(assetDiskPath)) {
      fs.writeFileSync(assetDiskPath, bytes)
    }
    nextDoc.assets[assetId] = {
      id: assetId,
      kind,
      mime: canonicalMime,
      uri: assetUri,
      sha256,
      bytes: bytes.length,
      label: args.label ? String(args.label).trim() : basename,
      provenance,
    }
  }

  const candidateId = makeId('vis', `${cutIdx + 1}`)
  const candidate = {
    id: candidateId,
    kind,
    url: assetUri,
    ...(storageMode === 'folder_asset' ? { assetId } : {}),
    source: isAi ? 'cloud_ai' : 'upload',
    createdAt: now,
    ...(args.promptUsed ? { promptUsed: String(args.promptUsed).trim() } : {}),
    ...(args.negativeUsed ? { negativeUsed: String(args.negativeUsed).trim() } : {}),
    ...(typeof args.seed === 'number' ? { seed: args.seed } : {}),
    ...(inferredEngineId ? { adapterId: inferredEngineId } : {}),
    label: args.label ? String(args.label).trim() : generatorLabel ? `${generatorLabel} · ${basename}` : basename,
    provenance,
  }

  const cut = nextDoc.cuts[cutIdx]
  if (!cut.visuals || typeof cut.visuals !== 'object') {
    cut.visuals = { candidates: [], overlays: [] }
  }
  if (!Array.isArray(cut.visuals.candidates)) {
    cut.visuals.candidates = []
  }
  cut.visuals.candidates.push(candidate)
  const setAsActive = args.setAsActive !== false
  if (setAsActive) {
    cut.visuals.activeCandidateId = candidateId
  }

  const saved = saveStoryboardToDisk(boardPath, nextDoc)

  return {
    savedPath: saved.boardPath,
    workspaceDir,
    cutId: cut.id,
    cutNumber: cutIdx + 1,
    cutCode: `CUT_${String(cutIdx + 1).padStart(3, '0')}`,
    candidateId,
    assetId: storageMode === 'folder_asset' ? assetId : null,
    assetUri: storageMode === 'folder_asset' ? assetUri : '[inline data url]',
    assetDiskPath,
    storageMode,
    kind,
    mime: canonicalMime,
    bytes: bytes.length,
    sha256,
    generator: generatorLabel ?? null,
    ...(sourceUrl ? { capturedFromUrl: sourceUrl } : {}),
    active: setAsActive,
    totalCandidatesOnCut: cut.visuals.candidates.length,
  }
}

/**
 * Attaches a local AI-generated video clip (`.mp4`/`.webm`/`.mov`) or keyframe image
 * (`.png`/`.jpg`/`.webp`) onto a cut in a local AUF storyboard / Frameiea folder workspace.
 * Writes content-addressed `assets/<sha256_32>.<ext>` matching Frameiea's browser Local Folder Sync.
 */
export function attachCutMediaToBoard(args) {
  if (!args.mediaPath || typeof args.mediaPath !== 'string') {
    throw new Error('Provide either mediaPath (local file) or mediaUrl (remote HTTP/HTTPS URL)')
  }
  const resolvedMediaPath = path.resolve(args.mediaPath)
  if (!fs.existsSync(resolvedMediaPath)) {
    throw new Error(`Media file not found: ${resolvedMediaPath}`)
  }

  const bytes = fs.readFileSync(resolvedMediaPath)
  const basename = path.basename(resolvedMediaPath)
  const rawExt = path.extname(basename).replace(/^\./, '').toLowerCase()
  const mime = EXT_TO_MIME[rawExt]
  if (!mime) {
    throw new Error(
      `Unsupported media extension ".${rawExt}". Supported images: png, jpg, jpeg, webp, gif, avif, svg. Supported videos: mp4, webm, mov, m4v, ogv.`,
    )
  }

  return attachCutMediaBytesToBoard(args, { bytes, basename, mime, rawExt })
}

/**
 * Downloads a remote HTTP/HTTPS video or image URL (e.g. Runway MCP's temporary 24h signed URL)
 * and permanently stores it into `<workspaceDir>/assets/<sha256_32>.<ext>` attached to a cut.
 */
export async function attachCutMediaFromUrlToBoard(args) {
  if (!args.mediaUrl || typeof args.mediaUrl !== 'string') {
    throw new Error('mediaUrl must be a non-empty HTTP/HTTPS URL')
  }

  let parsed
  try {
    parsed = new URL(args.mediaUrl.trim())
  } catch {
    throw new Error(`Invalid mediaUrl: ${args.mediaUrl}`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported mediaUrl protocol "${parsed.protocol}". Only http: and https: URLs are allowed.`)
  }

  // Validate board exists before fetching remote media
  loadStoryboardFromDisk(args.filePath)

  const resp = await fetch(parsed.toString(), {
    redirect: 'follow',
    signal: AbortSignal.timeout(REMOTE_FETCH_TIMEOUT_MS),
  })
  if (!resp.ok) {
    throw new Error(`Failed to download mediaUrl (HTTP ${resp.status} ${resp.statusText})`)
  }

  const contentLength = Number(resp.headers.get('content-length') || 0)
  if (Number.isFinite(contentLength) && contentLength > MAX_REMOTE_MEDIA_BYTES) {
    throw new Error(
      `Remote media exceeds maximum download limit (${Math.round(MAX_REMOTE_MEDIA_BYTES / (1024 * 1024))}MB).`,
    )
  }

  const headerMime = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  let decodedPath = parsed.pathname
  try {
    decodedPath = decodeURIComponent(parsed.pathname)
  } catch {
    // Keep raw pathname if percent-encoding is malformed
  }
  const urlBasename = path.basename(decodedPath || '')
  const urlExt = path.extname(urlBasename).replace(/^\./, '').toLowerCase()

  let mime = null
  if (headerMime && MIME_TO_EXT[headerMime]) {
    mime = headerMime
  } else if (urlExt && EXT_TO_MIME[urlExt]) {
    if (!headerMime || headerMime === 'application/octet-stream' || headerMime === 'binary/octet-stream') {
      mime = EXT_TO_MIME[urlExt]
    }
  }

  if (!mime) {
    throw new Error(
      `Remote URL returned unsupported media type "${headerMime || 'unknown'}" (path ext: ".${urlExt || 'none'}"). Expected video (mp4/webm/mov) or image (png/jpg/webp/gif/avif/svg).`,
    )
  }

  const canonicalExt = MIME_TO_EXT[mime] || urlExt || 'bin'
  const chunks = []
  let totalBytes = 0

  if (resp.body && typeof resp.body.getReader === 'function') {
    const reader = resp.body.getReader()
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      totalBytes += value.byteLength
      if (totalBytes > MAX_REMOTE_MEDIA_BYTES) {
        await reader.cancel().catch(() => {})
        throw new Error(
          `Remote media download exceeded maximum limit (${Math.round(MAX_REMOTE_MEDIA_BYTES / (1024 * 1024))}MB).`,
        )
      }
      chunks.push(Buffer.from(value))
    }
  } else {
    const arrBuf = await resp.arrayBuffer()
    if (arrBuf.byteLength > MAX_REMOTE_MEDIA_BYTES) {
      throw new Error(
        `Remote media download exceeded maximum limit (${Math.round(MAX_REMOTE_MEDIA_BYTES / (1024 * 1024))}MB).`,
      )
    }
    chunks.push(Buffer.from(arrBuf))
  }

  const bytes = Buffer.concat(chunks)
  if (bytes.length === 0) {
    throw new Error('Remote mediaUrl returned an empty body (0 bytes).')
  }

  const safeBasename =
    urlBasename && /\.[a-z0-9]{2,5}$/i.test(urlBasename)
      ? urlBasename
      : `remote_take.${canonicalExt}`
  // Strip signed query parameters (?X-Amz-Signature=...) before recording provenance/output
  const sanitizedSourceUrl = `${parsed.origin}${parsed.pathname}`

  return attachCutMediaBytesToBoard(args, {
    bytes,
    basename: safeBasename,
    mime,
    rawExt: canonicalExt,
    sourceUrl: sanitizedSourceUrl,
  })
}

function sceneOfCut(doc, cut) {
  return cut.sceneId ? (doc.scenes ?? []).find((s) => s.id === cut.sceneId) : undefined
}

/** The heading to print before `cut` when its scene starts there, else `''`. */
function sceneHeadingBefore(doc, cuts, idx) {
  const heading = sceneOfCut(doc, cuts[idx])?.heading ?? ''
  const lastSceneId = cuts.slice(0, idx).findLast((c) => c.sceneId)?.sceneId
  if (heading) return lastSceneId === cuts[idx].sceneId ? '' : heading
  return idx === 0 ? 'INT. SCENE 1 - CONTINUOUS' : ''
}

function buildCutContext(doc, cut, idx, formatOverride) {
  const cutCode = `CUT_${String(idx + 1).padStart(3, '0')}`
  const ratio = getEffectiveCutAspectRatio(doc, cut, formatOverride)
  const durMs = getEffectiveCutDurationMs(doc, cut, formatOverride)
  const sec = (durMs / 1000).toFixed(1)
  const anchors = Array.isArray(doc.characterAnchors) ? doc.characterAnchors : []
  const cutRefs = Array.isArray(cut.refs) ? cut.refs : []
  const seenRefIds = new Set()
  const refs = []
  for (const r of [...anchors, ...cutRefs]) {
    if (!r || !r.title) continue
    const key = r.id || r.title.toLowerCase()
    if (seenRefIds.has(key)) continue
    seenRefIds.add(key)
    refs.push(r)
  }
  const style = doc.styleBible ?? {}
  const shotProse = mapShotSizeProse(cut.direction?.shotSize)
  const angleProse = mapAngleProse(cut.direction?.cameraAngle)
  const moveProse = mapCameraMoveProse(cut.direction?.cameraMove)
  const cameraDesc = [cut.direction?.shotSize, cut.direction?.cameraAngle, cut.direction?.cameraMove]
    .filter(Boolean)
    .join(', ')
  const action = cut.narrative?.action || ''
  const location = sceneLocation(sceneOfCut(doc, cut)?.heading ?? '')
  const sceneCore =
    cut.externalBrief ||
    [action.includes(location) ? '' : location, action].filter(Boolean).join(' — ') ||
    '(No scene description)'
  const actMood = cut.narrative?.act ? ACT_MOOD_MAP[cut.narrative.act] || '' : ''
  const cleanDial = stripOuterQuotes(cut.narrative?.dialogue)
  const speaker = String(cut.narrative?.speaker || '').trim()
  const narration = String(cut.narrative?.narration || '').trim()
  const sfx = String(cut.narrative?.sfx || '').trim()
  const hailuoBracket = mapHailuoBracket(cut.direction?.cameraMove)

  return {
    cutCode,
    ratio,
    durMs,
    sec,
    refs,
    style,
    shotProse,
    angleProse,
    moveProse,
    cameraDesc,
    sceneCore,
    actMood,
    cleanDial,
    speaker,
    narration,
    sfx,
    hailuoBracket,
  }
}

function formatRefTokens(refs, refTokenStyle) {
  if (!refs.length) return ''
  return refs
    .map((r, i) => {
      const desc = r.summary ? `${r.title} (${r.summary})` : r.title
      if (refTokenStyle === 'element') return `@Element${i + 1} ${desc}`
      if (refTokenStyle === 'image_ref') return `@Image${i + 1} (${desc})`
      if (refTokenStyle === 'cameo') return `${r.title}${r.summary ? `: ${r.summary}` : ''}`
      return r.summary ? `${r.title}: ${r.summary}` : r.title
    })
    .join('; ')
}

function formatPasteReadyEnginePrompt(doc, cut, idx, target, formatOverride) {
  const ctx = buildCutContext(doc, cut, idx, formatOverride)
  const framing = [ctx.shotProse, ctx.angleProse].filter(Boolean).join(', ')
  const visualStyle = ctx.style.visualStyle || ''
  const genre = ctx.style.genre || ''
  const continuityNotes = ctx.style.continuityNotes || ''

  if (target === 'veo_video') {
    const parts = [`${framing}, ${ctx.moveProse}.`, formatSentenceClause(ctx.sceneCore)]
    if (ctx.refs.length) parts.push(`Subjects & ingredients: ${formatRefTokens(ctx.refs, 'ingredients')}.`)
    const look = [visualStyle, ctx.actMood, genre ? `${genre} cinematography` : ''].filter(Boolean).join(', ')
    if (look) parts.push(formatSentenceClause(look))
    if (continuityNotes) parts.push(formatSentenceClause(continuityNotes))
    const audioCues = []
    if (ctx.cleanDial) {
      audioCues.push(ctx.speaker ? `${ctx.speaker} says "${ctx.cleanDial}"` : `dialogue: "${ctx.cleanDial}"`)
    }
    if (ctx.narration) audioCues.push(`voiceover: "${ctx.narration}"`)
    if (ctx.sfx) audioCues.push(`ambient & SFX: ${ctx.sfx}`)
    if (audioCues.length) parts.push(`Audio: ${audioCues.join('; ')}.`)
    return parts.join(' ')
  }

  if (target === 'kling_video') {
    const parts = [`${framing}, ${ctx.moveProse}.`, formatSentenceClause(ctx.sceneCore)]
    if (ctx.refs.length) parts.push(`Featuring ${formatRefTokens(ctx.refs, 'element')}.`)
    const look = [visualStyle, ctx.actMood, genre].filter(Boolean).join(', ')
    if (look) parts.push(formatSentenceClause(look))
    if (continuityNotes) parts.push(formatSentenceClause(continuityNotes))
    const soundBits = []
    if (ctx.cleanDial) {
      soundBits.push(ctx.speaker ? `${ctx.speaker} speaks "${ctx.cleanDial}"` : `spoken line "${ctx.cleanDial}"`)
    }
    if (ctx.sfx) soundBits.push(`sound effects: ${ctx.sfx}`)
    if (soundBits.length) parts.push(`Sound: ${soundBits.join(', ')}.`)
    return parts.join(' ')
  }

  if (target === 'seedance_video') {
    const parts = []
    if (ctx.refs.length) parts.push(`Reference anchors: ${formatRefTokens(ctx.refs, 'image_ref')}.`)
    parts.push(`${framing} with ${ctx.moveProse}.`)
    parts.push(formatSentenceClause(ctx.sceneCore))
    const look = [visualStyle, ctx.actMood, continuityNotes].filter(Boolean).join(', ')
    if (look) parts.push(formatSentenceClause(look))
    const audioBits = []
    if (ctx.cleanDial) audioBits.push(ctx.speaker ? `${ctx.speaker} says "${ctx.cleanDial}"` : `"${ctx.cleanDial}"`)
    if (ctx.narration) audioBits.push(`narration: ${ctx.narration}`)
    if (ctx.sfx) audioBits.push(`SFX: ${ctx.sfx}`)
    if (audioBits.length) parts.push(`Synchronized audio: ${audioBits.join('; ')}.`)
    return parts.join(' ')
  }

  if (target === 'hailuo_video') {
    const body = [`${framing}: ${formatSentenceClause(ctx.sceneCore)}`]
    if (ctx.refs.length) body.push(`Subject: ${formatRefTokens(ctx.refs, 'subject_ref')}.`)
    const look = [visualStyle, ctx.actMood, continuityNotes].filter(Boolean).join(', ')
    if (look) body.push(formatSentenceClause(look))
    return `${ctx.hailuoBracket} ${body.join(' ')}`
  }

  if (target === 'runway_video') {
    const parts = [`${framing}, ${ctx.moveProse}.`, formatSentenceClause(ctx.sceneCore)]
    if (ctx.refs.length) parts.push(`Subjects: ${formatRefTokens(ctx.refs, 'reference')}.`)
    const look = [visualStyle, ctx.actMood, continuityNotes].filter(Boolean).join(', ')
    if (look) parts.push(formatSentenceClause(look))
    return parts.join(' ')
  }

  // sora_video
  const parts = [`Continuous cinematic shot, ${[framing, ctx.moveProse].filter(Boolean).join(', ')}.`]
  if (visualStyle || genre) parts.push(`World & atmosphere: ${[visualStyle, genre].filter(Boolean).join(', ')}.`)
  if (ctx.refs.length) parts.push(`Characters & elements: ${formatRefTokens(ctx.refs, 'cameo')}.`)
  parts.push(`Action progression: ${formatSentenceClause(ctx.sceneCore)}`)
  if (ctx.actMood || continuityNotes) {
    parts.push(formatSentenceClause([ctx.actMood, continuityNotes].filter(Boolean).join(', ')))
  }
  const soraAudio = []
  if (ctx.cleanDial) soraAudio.push(ctx.speaker ? `${ctx.speaker}: "${ctx.cleanDial}"` : `"${ctx.cleanDial}"`)
  if (ctx.narration) soraAudio.push(`voiceover: "${ctx.narration}"`)
  if (ctx.sfx) soraAudio.push(ctx.sfx)
  if (soraAudio.length) parts.push(`Audio: ${soraAudio.join(' · ')}.`)
  return parts.join(' ')
}

function formatSingleCutPrompt(doc, cut, idx, target, mode = 'structured', formatOverride) {
  const style = doc.styleBible ?? {}
  const ctx = buildCutContext(doc, cut, idx, formatOverride)
  const spec = AI_VIDEO_ENGINE_SPECS[target]

  if (target === 'midjourney') {
    const refText = ctx.refs.map((r) => (r.summary ? `${r.title}: ${r.summary}` : r.title)).join(' | ')
    const body = [ctx.cameraDesc, ctx.sceneCore, refText, style.visualStyle, ctx.actMood, style.continuityNotes]
      .filter(Boolean)
      .join(', ')
    const noFlag = style.negativePrompt ? ` --no ${style.negativePrompt}` : ''
    return `[${ctx.cutCode}] ${body} --ar ${MJ_ASPECT_MAP[ctx.ratio] ?? '16:9'}${noFlag} --v 6.1`
  }

  if (spec) {
    const snap = snapDurationForEngine(ctx.durMs, target)
    const ratioInfo = resolveEngineAspectRatio(ctx.ratio, target)
    const pasteBody = formatPasteReadyEnginePrompt(doc, cut, idx, target, formatOverride)

    if (mode === 'paste_ready') {
      return `--- ${ctx.cutCode} (${ctx.sec}s -> ${spec.shortName} ${snap.snappedSec}s · ${ratioInfo.resolved}) ---\n${pasteBody}`
    }

    if (target === 'hailuo_video' || target === 'runway_video' || target === 'sora_video') {
      return [
        `[${ctx.cutCode}] (${ctx.sec}s · ${ctx.ratio}) [${spec.name} · ${snap.snappedSec}s · ${ratioInfo.resolved}]`,
        pasteBody,
        !spec.nativeAudio && ctx.cleanDial ? `Dialogue Note (Post): "${ctx.cleanDial}"` : '',
        !spec.nativeAudio && ctx.sfx ? `SFX Note (Post): ${ctx.sfx}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    }

    const refText = formatRefTokens(ctx.refs, spec.refTokenStyle)
    return [
      `[${ctx.cutCode}] (${ctx.sec}s · ${ctx.ratio}) [${spec.name} · ${snap.snappedSec}s · ${ratioInfo.resolved}]`,
      `Scene/Action: ${ctx.sceneCore}`,
      ctx.cameraDesc ? `Camera & Shot: ${ctx.cameraDesc} (${ctx.moveProse})` : '',
      style.visualStyle ? `Style Bible: ${style.visualStyle}` : '',
      ctx.actMood ? `Beat Mood: ${ctx.actMood}` : '',
      refText ? `Subject Refs: ${refText}` : '',
      ctx.cleanDial ? `Dialogue: "${ctx.cleanDial}"` : '',
      ctx.narration ? `Narration: ${ctx.narration}` : '',
      ctx.sfx ? `Audio/SFX: ${ctx.sfx}` : '',
      style.negativePrompt && spec.supportsNegativePrompt ? `Avoid: ${style.negativePrompt}` : '',
      style.continuityNotes ? `Continuity: ${style.continuityNotes}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  }

  const refText = ctx.refs.map((r) => (r.summary ? `${r.title}: ${r.summary}` : r.title)).join(' | ')
  return [
    `[${ctx.cutCode}] (${ctx.sec}s · ${ctx.ratio})`,
    `Scene/Action: ${ctx.sceneCore}`,
    ctx.cameraDesc ? `Camera & Shot: ${ctx.cameraDesc}` : '',
    style.visualStyle ? `Style Bible: ${style.visualStyle}` : '',
    ctx.actMood ? `Beat Mood: ${ctx.actMood}` : '',
    refText ? `Subject Refs: ${refText}` : '',
    ctx.cleanDial ? `Dialogue: "${ctx.cleanDial}"` : '',
    ctx.narration ? `Narration: ${ctx.narration}` : '',
    ctx.sfx ? `Audio/SFX: ${ctx.sfx}` : '',
    style.negativePrompt ? `Avoid: ${style.negativePrompt}` : '',
    style.continuityNotes ? `Continuity: ${style.continuityNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

function groupCutsIntoMultiShotPasses(doc, target, formatOverride) {
  const spec = AI_VIDEO_ENGINE_SPECS[target]
  const cuts = doc.cuts ?? []
  if (!spec || cuts.length === 0) return []

  const groups = []
  if (!spec.multiShot) {
    cuts.forEach((_, idx) => groups.push([idx]))
  } else {
    const maxMs = spec.maxMultiShotSec * 1000
    let cur = []
    let curMs = 0
    for (let i = 0; i < cuts.length; i += 1) {
      const ms = getEffectiveCutDurationMs(doc, cuts[i], formatOverride)
      if (cur.length >= spec.maxMultiShotCuts || (cur.length > 0 && curMs + ms > maxMs)) {
        groups.push(cur)
        cur = [i]
        curMs = ms
      } else {
        cur.push(i)
        curMs += ms
      }
    }
    if (cur.length > 0) groups.push(cur)
  }

  return groups.map((indices, pIdx) => {
    const totalDurationMs = indices.reduce((s, i) => s + getEffectiveCutDurationMs(doc, cuts[i], formatOverride), 0)
    const firstRatio = getEffectiveCutAspectRatio(doc, cuts[indices[0]], formatOverride)
    const ratioInfo = resolveEngineAspectRatio(firstRatio, target)
    const snap = snapDurationForEngine(totalDurationMs, target)
    const cutCodes = indices.map((i) => `CUT_${String(i + 1).padStart(3, '0')}`)
    const cutIds = indices.map((i) => cuts[i].id)

    let prompt
    if (!spec.multiShot) {
      const idx = indices[0]
      const nextCode = idx + 1 < cuts.length ? `CUT_${String(idx + 2).padStart(3, '0')}` : null
      prompt = [
        `=== ${spec.name.toUpperCase()} PASS ${pIdx + 1} (${cutCodes[0]} · ${snap.snappedSec}s · ${ratioInfo.resolved}) ===`,
        `Start Keyframe: keyframes/${cutCodes[0]}.png${nextCode ? ` -> End Keyframe (FLF2V): keyframes/${nextCode}.png` : ''}`,
        formatPasteReadyEnginePrompt(doc, cuts[idx], idx, target, formatOverride),
      ].join('\n')
    } else {
      let cursorMs = 0
      const lines = indices.map((idx, localIdx) => {
        const ctx = buildCutContext(doc, cuts[idx], idx, formatOverride)
        const startS = (cursorMs / 1000).toFixed(1)
        const endS = ((cursorMs + ctx.durMs) / 1000).toFixed(1)
        cursorMs += ctx.durMs
        const audio = [
          ctx.cleanDial ? (ctx.speaker ? `${ctx.speaker}: "${ctx.cleanDial}"` : `"${ctx.cleanDial}"`) : '',
          ctx.sfx ? `SFX: ${ctx.sfx}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
        if (target === 'sora_video') {
          return `[${startS}s] Card ${localIdx + 1} (${ctx.cameraDesc || 'MS'}): ${ctx.sceneCore}${audio ? ` Audio: ${audio}` : ''}`
        }
        if (target === 'seedance_video') {
          return `Beat ${localIdx + 1} (${startS}s-${endS}s · @Keyframe${localIdx + 1}): ${ctx.cameraDesc || 'MS'}, ${ctx.sceneCore}${audio ? ` Audio: ${audio}` : ''}`
        }
        return `Shot ${localIdx + 1} [${startS}s-${endS}s] (${ctx.cameraDesc || 'MS'}): ${ctx.sceneCore}${audio ? ` | ${audio}` : ''}`
      })
      prompt = [
        `=== ${spec.name.toUpperCase()} MULTI-SHOT PASS ${pIdx + 1} (${indices.length} shots · ${(totalDurationMs / 1000).toFixed(1)}s -> ${snap.snappedSec}s · ${ratioInfo.resolved}) ===`,
        doc.styleBible?.visualStyle ? `Style: ${doc.styleBible.visualStyle}` : '',
        doc.styleBible?.continuityNotes ? `Continuity: ${doc.styleBible.continuityNotes}` : '',
        ...lines,
      ]
        .filter(Boolean)
        .join('\n')
    }

    return {
      passIndex: pIdx + 1,
      engineId: target,
      cutIndices: indices,
      cutCodes,
      cutIds,
      totalDurationMs,
      snappedDurationSec: snap.snappedSec,
      aspectRatio: ratioInfo.resolved,
      prompt,
    }
  })
}

/**
 * Compiles shot-by-shot or multi-shot consistent AI prompts across all 6 flagship AI video
 * engines (Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo, Runway Gen-4.5, OpenAI Sora) plus
 * Midjourney and ComfyUI.
 */
export function compileAiPrompts(doc, target = 'veo_video', mode = 'structured', formatOverride) {
  const anchors = doc.characterAnchors ?? []
  const style = doc.styleBible ?? {}

  if (target === 'comfy_external') {
    return JSON.stringify(
      {
        title: doc.title,
        formatId: formatOverride ?? doc.activeFormat ?? 'film',
        fps: doc.fps ?? 24,
        ...(Object.keys(style).length ? { styleBible: style } : {}),
        ...(anchors.length ? { characterAnchors: anchors } : {}),
        cuts: (doc.cuts ?? []).map((cut, idx) => {
          const ctx = buildCutContext(doc, cut, idx, formatOverride)
          const refText = ctx.refs.map((r) => (r.summary ? `${r.title}: ${r.summary}` : r.title)).join(' | ')
          const positivePrompt = [
            ctx.cameraDesc,
            ctx.sceneCore,
            refText,
            style.visualStyle,
            ctx.actMood,
            style.genre ? `${style.genre} genre` : '',
            style.continuityNotes,
          ]
            .filter(Boolean)
            .join(', ')

          return {
            cut: ctx.cutCode,
            aspectRatio: ctx.ratio,
            durationMs: ctx.durMs,
            fps: doc.fps ?? 24,
            positivePrompt,
            ...(style.negativePrompt ? { negativePrompt: style.negativePrompt } : {}),
            ...(ctx.cleanDial ? { dialogue: ctx.cleanDial } : {}),
            ...(ctx.sfx ? { sfx: ctx.sfx } : {}),
          }
        }),
      },
      null,
      2,
    )
  }

  const spec = AI_VIDEO_ENGINE_SPECS[target]

  if (mode === 'multishot' && spec) {
    return groupCutsIntoMultiShotPasses(doc, target, formatOverride)
      .map((p) => p.prompt)
      .join('\n\n')
  }

  return (doc.cuts ?? [])
    .map((cut, idx) => formatSingleCutPrompt(doc, cut, idx, target, mode, formatOverride))
    .join('\n\n')
}

/**
 * Compiles a full universal `auf-ai-video-pack/1.0` execution manifest for any of the 6 flagship
 * AI video engines — matching `compileUniversalAiVideoManifest()` in `src/core/handoff.ts`.
 */
export function compileAiVideoManifest(doc, engineId = 'veo_video', formatOverride) {
  const spec = AI_VIDEO_ENGINE_SPECS[engineId]
  if (!spec) {
    throw new Error(
      `Unsupported AI video engine "${engineId}". Choose one of: ${Object.keys(AI_VIDEO_ENGINE_SPECS).join(', ')}`,
    )
  }

  const rawCuts = doc.cuts ?? []
  const warnings = []
  let adaptedRatioCount = 0
  let extensionCutCount = 0
  let droppedAudioCount = 0
  let cursorMs = 0

  const cuts = rawCuts.map((cut, idx) => {
    const ctx = buildCutContext(doc, cut, idx, formatOverride)
    const timecodeStartMs = cursorMs
    cursorMs += ctx.durMs
    const timecodeEndMs = cursorMs
    const snap = snapDurationForEngine(ctx.durMs, engineId)
    const ratioInfo = resolveEngineAspectRatio(ctx.ratio, engineId)
    const nextCode = idx + 1 < rawCuts.length ? `CUT_${String(idx + 2).padStart(3, '0')}` : null

    if (ratioInfo.adapted) adaptedRatioCount += 1
    if (snap.needsExtension) extensionCutCount += 1
    if (!spec.nativeAudio && (ctx.cleanDial || ctx.sfx)) droppedAudioCount += 1

    const candidates = Array.isArray(cut.visuals?.candidates) ? cut.visuals.candidates : []
    const activeCand =
      candidates.find((c) => c.id === cut.visuals?.activeCandidateId) ?? candidates[candidates.length - 1]

    return {
      cutId: cut.id,
      cutCode: ctx.cutCode,
      order: idx,
      ...(cut.narrative?.act ? { act: cut.narrative.act } : {}),
      timecodeStartMs,
      timecodeEndMs,
      durationMs: ctx.durMs,
      snappedDurationSec: snap.snappedSec,
      needsExtension: snap.needsExtension,
      aspectRatio: ratioInfo.requested,
      engineAspectRatio: ratioInfo.resolved,
      aspectRatioAdapted: ratioInfo.adapted,
      camera: {
        shotSize: cut.direction?.shotSize || 'MS',
        ...(cut.direction?.cameraAngle ? { cameraAngle: cut.direction.cameraAngle } : {}),
        ...(cut.direction?.cameraMove ? { cameraMove: cut.direction.cameraMove } : {}),
        hailuoBracket: ctx.hailuoBracket,
      },
      keyframes: {
        startFrame: `keyframes/${ctx.cutCode}.png`,
        endFrame: nextCode ? `keyframes/${nextCode}.png` : null,
      },
      audio: {
        ...(ctx.cleanDial ? { dialogue: ctx.cleanDial } : {}),
        ...(ctx.narration ? { narration: ctx.narration } : {}),
        ...(ctx.sfx ? { sfx: ctx.sfx } : {}),
      },
      promptPasteReady: formatPasteReadyEnginePrompt(doc, cut, idx, engineId, formatOverride),
      promptStructured: formatSingleCutPrompt(doc, cut, idx, engineId, 'structured', formatOverride),
      ...(spec.supportsNegativePrompt && ctx.style.negativePrompt
        ? { negativePrompt: ctx.style.negativePrompt }
        : {}),
      refs: ctx.refs.map((r, rIdx) => ({
        id: r.id,
        title: r.title,
        ...(r.type ? { type: r.type } : {}),
        ...(r.summary ? { visual: r.summary } : {}),
        ...(spec.refTokenStyle === 'element'
          ? { engineToken: `@Element${rIdx + 1}` }
          : spec.refTokenStyle === 'image_ref'
            ? { engineToken: `@Image${rIdx + 1}` }
            : {}),
      })),
      existingMedia: activeCand
        ? {
            hasMedia: true,
            kind: activeCand.kind || 'image',
            uri: activeCand.url?.startsWith('data:') ? '[inline data url]' : activeCand.url,
            ...(activeCand.provenance?.generator ? { generator: activeCand.provenance.generator } : {}),
          }
        : { hasMedia: false },
    }
  })

  if (adaptedRatioCount > 0) {
    warnings.push(
      `${adaptedRatioCount} cut(s) adapted to ${spec.name} native aspect ratio (${spec.supportedRatios.join(' / ')}).`,
    )
  }
  if (extensionCutCount > 0) {
    warnings.push(
      `${extensionCutCount} cut(s) exceed ${spec.name} single-clip max (${spec.maxDurationSec}s) — use Scene Extend or split beat.`,
    )
  }
  if (droppedAudioCount > 0) {
    warnings.push(
      `${spec.name} does not synthesize native dialogue/SFX — pair ${droppedAudioCount} cut(s) with exported .srt / post audio.`,
    )
  }
  if (!spec.supportsNegativePrompt && doc.styleBible?.negativePrompt?.trim()) {
    warnings.push(
      `${spec.name} uses positive-only prompting — Style Bible negativePrompt is automatically omitted from paste prompts.`,
    )
  }

  const multiShotPasses = groupCutsIntoMultiShotPasses(doc, engineId, formatOverride)
  const totalSnappedSec = multiShotPasses.reduce((sum, p) => sum + p.snappedDurationSec, 0)

  return {
    spec: 'auf-ai-video-pack/1.0',
    aufFormatVersion: 3,
    engine: spec,
    document: {
      id: doc.id,
      title: doc.title || 'Untitled Storyboard',
      formatId: formatOverride || doc.activeFormat || 'film',
      fps: doc.fps || 24,
      cutCount: rawCuts.length,
      totalDurationMs: cursorMs,
      totalTimecode: formatTimecode(cursorMs),
      ...(doc.styleBible ? { styleBible: doc.styleBible } : {}),
      ...(doc.characterAnchors?.length ? { characterAnchors: doc.characterAnchors } : {}),
    },
    compatibility: {
      recommendedPasses: multiShotPasses.length,
      totalSnappedSec,
      warnings,
    },
    cuts,
    multiShotPasses,
  }
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * Exports an AUF document from MCP directly into OpenTimelineIO, SRT, Fountain, Final Draft FDX,
 * Obsidian JSON Canvas, CapCut draft_content.json, Wonder Unit Storyboarder, or Readium DiViNa.
 */
export function exportAufToFormat(doc, target = 'otio') {
  const cuts = doc.cuts ?? []
  const fps = doc.fps || 24
  const formatId = doc.activeFormat || 'film'

  if (target === 'srt') {
    let cursorMs = 0
    const blocks = []
    let seq = 1
    for (const cut of cuts) {
      const durMs = Math.max(200, getEffectiveCutDurationMs(doc, cut))
      const startMs = cursorMs
      cursorMs += durMs
      const lines = [
        cut.narrative?.dialogue
          ? cut.narrative?.speaker
            ? `${cut.narrative.speaker}: ${cut.narrative.dialogue}`
            : cut.narrative.dialogue
          : '',
        cut.narrative?.narration || '',
        cut.narrative?.caption || '',
      ].filter(Boolean)
      if (lines.length === 0) continue
      blocks.push(`${seq}\n${formatSrtTimestamp(startMs)} --> ${formatSrtTimestamp(cursorMs)}\n${lines.join('\n')}`)
      seq += 1
    }
    return blocks.length ? `${blocks.join('\n\n')}\n` : ''
  }

  if (target === 'otio') {
    const actColor = { intro: 'GREEN', event: 'BLUE', tension: 'ORANGE', climax: 'RED' }
    const clips = cuts.map((cut, idx) => {
      const durMs = getEffectiveCutDurationMs(doc, cut)
      const frames = Math.max(1, Math.round((durMs * fps) / 1000))
      const code = `CUT_${String(idx + 1).padStart(3, '0')}`
      const range = {
        OTIO_SCHEMA: 'TimeRange.1',
        start_time: { OTIO_SCHEMA: 'RationalTime.1', value: 0, rate: fps },
        duration: { OTIO_SCHEMA: 'RationalTime.1', value: frames, rate: fps },
      }
      return {
        OTIO_SCHEMA: 'Clip.2',
        name: [code, cut.direction?.shotSize, (cut.narrative?.action || '').slice(0, 32)]
          .filter(Boolean)
          .join(' · '),
        enabled: true,
        source_range: range,
        effects: [],
        markers: [
          {
            OTIO_SCHEMA: 'Marker.2',
            name: cut.narrative?.act ? `${code} [${cut.narrative.act.toUpperCase()}]` : code,
            marked_range: {
              OTIO_SCHEMA: 'TimeRange.1',
              start_time: { OTIO_SCHEMA: 'RationalTime.1', value: 0, rate: fps },
              duration: { OTIO_SCHEMA: 'RationalTime.1', value: Math.min(frames, 12), rate: fps },
            },
            color: actColor[cut.narrative?.act] || 'CYAN',
            comment: [cut.narrative?.action, cut.narrative?.dialogue ? `"${cut.narrative.dialogue}"` : '']
              .filter(Boolean)
              .join('\n'),
            metadata: { frameiea: { cutId: cut.id } },
          },
        ],
        media_references: {
          DEFAULT_MEDIA: {
            OTIO_SCHEMA: 'MissingReference.1',
            name: code,
            available_range: range,
            metadata: {},
          },
        },
        active_media_reference_key: 'DEFAULT_MEDIA',
        metadata: {
          frameiea: {
            spec: 'auf/3.0',
            cutId: cut.id,
            cutCode: code,
            order: idx,
            formatId,
          },
        },
      }
    })
    return JSON.stringify(
      {
        OTIO_SCHEMA: 'Timeline.1',
        name: doc.title || 'Frameiea Storyboard',
        global_start_time: { OTIO_SCHEMA: 'RationalTime.1', value: 0, rate: fps },
        tracks: {
          OTIO_SCHEMA: 'Stack.1',
          name: 'tracks',
          enabled: true,
          source_range: null,
          effects: [],
          markers: [],
          children: [
            {
              OTIO_SCHEMA: 'Track.1',
              name: `Storyboard V1 (${formatId.toUpperCase()})`,
              kind: 'Video',
              enabled: true,
              source_range: null,
              effects: [],
              markers: [],
              children: clips,
              metadata: { frameiea: { formatId } },
            },
          ],
          metadata: {},
        },
        metadata: { frameiea: { spec: 'auf/3.0', documentId: doc.id, formatId } },
      },
      null,
      2,
    )
  }

  if (target === 'fountain') {
    const lines = [`Title: ${doc.title || 'Untitled Storyboard'}`, '']
    for (const [idx, cut] of cuts.entries()) {
      const heading = sceneHeadingBefore(doc, cuts, idx)
      // Fountain needs a leading dot on headings that do not start with INT./EXT.
      if (heading) lines.push(/^(?:INT|EXT|EST|I\/E)[./\s]/i.test(heading) ? heading : `.${heading}`, '')
      const durMs = getEffectiveCutDurationMs(doc, cut)
      lines.push(`/* auf:cut=${cut.id} shot=${cut.direction?.shotSize || 'MS'} dur=${durMs}ms */`)
      if (cut.narrative?.action) lines.push(cut.narrative.action, '')
      if (cut.narrative?.narration) lines.push('NARRATOR (V.O.)', cut.narrative.narration, '')
      if (cut.narrative?.dialogue) {
        lines.push((cut.narrative.speaker || 'CHARACTER').toUpperCase(), cut.narrative.dialogue, '')
      }
      if (cut.narrative?.sfx) lines.push(`[[SFX: ${cut.narrative.sfx}]]`, '')
    }
    return `${lines.join('\n').trim()}\n`
  }

  if (target === 'fdx') {
    const paras = []
    let sceneNumber = 0
    for (const [idx, cut] of cuts.entries()) {
      const heading = sceneHeadingBefore(doc, cuts, idx)
      if (heading) {
        sceneNumber += 1
        paras.push(
          `    <Paragraph Type="Scene Heading" Number="${sceneNumber}"><Text>${escapeXml(heading)}</Text></Paragraph>`,
        )
      }
      if (cut.narrative?.action) {
        paras.push(`    <Paragraph Type="Action"><Text>${escapeXml(cut.narrative.action)}</Text></Paragraph>`)
      }
      if (cut.narrative?.dialogue) {
        paras.push(
          `    <Paragraph Type="Character"><Text>${escapeXml((cut.narrative.speaker || 'CHARACTER').toUpperCase())}</Text></Paragraph>`,
        )
        paras.push(
          `    <Paragraph Type="Dialogue"><Text>${escapeXml(cut.narrative.dialogue)}</Text></Paragraph>`,
        )
      }
    }
    return [
      '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>',
      '<FinalDraft DocumentType="Script" Template="No" Version="5">',
      '  <Content>',
      ...paras,
      '  </Content>',
      '</FinalDraft>',
      '',
    ].join('\n')
  }

  if (target === 'canvas') {
    const actColor = { intro: '4', event: '5', tension: '3', climax: '1' }
    const nodes = cuts.map((cut, idx) => ({
      id: cut.id,
      type: 'text',
      x: 40 + (idx % 3) * 400,
      y: 40 + Math.floor(idx / 3) * 320,
      width: 320,
      height: 240,
      ...(cut.narrative?.act ? { color: actColor[cut.narrative.act] } : {}),
      text: `### CUT ${String(idx + 1).padStart(2, '0')}\n\n${cut.narrative?.action || ''}${
        cut.narrative?.dialogue ? `\n\n> "${cut.narrative.dialogue}"` : ''
      }\n\n<!-- auf:cut=${cut.id} -->`,
    }))
    const edges = cuts.slice(1).map((cut, idx) => ({
      id: `edge_${cuts[idx].id}_${cut.id}`,
      fromNode: cuts[idx].id,
      fromSide: 'right',
      toNode: cut.id,
      toSide: 'left',
    }))
    return JSON.stringify({ nodes, edges }, null, 2)
  }

  if (target === 'capcut') {
    let cursorUs = 0
    const videos = []
    const segments = []
    cuts.forEach((cut, idx) => {
      const durUs = Math.max(100_000, Math.round(getEffectiveCutDurationMs(doc, cut)) * 1000)
      const code = `CUT_${String(idx + 1).padStart(3, '0')}`
      const matId = `mat_vid_${cut.id}`
      videos.push({
        id: matId,
        type: 'photo',
        material_name: `${code}.png`,
        path: `Resources/local/${code}.png`,
        duration: durUs,
      })
      segments.push({
        id: `seg_vid_${cut.id}`,
        material_id: matId,
        target_timerange: { start: cursorUs, duration: durUs },
        source_timerange: { start: 0, duration: durUs },
      })
      cursorUs += durUs
    })
    return JSON.stringify(
      {
        id: doc.id,
        version: 360000,
        name: doc.title,
        fps,
        duration: cursorUs,
        materials: { videos, texts: [], audios: [], transitions: [], effects: [] },
        tracks: [{ id: 'track_video_main', type: 'video', segments }],
      },
      null,
      2,
    )
  }

  if (target === 'storyboarder') {
    let time = 0
    const boards = cuts.map((cut, idx) => {
      const duration = getEffectiveCutDurationMs(doc, cut)
      const board = {
        uid: cut.id,
        url: `board-${String(idx + 1).padStart(4, '0')}.png`,
        shot: `${idx + 1}A`,
        number: idx + 1,
        time,
        duration,
        dialogue: cut.narrative?.dialogue || '',
        action: cut.narrative?.action || '',
        notes: cut.narrative?.notes || '',
      }
      time += duration
      return board
    })
    return JSON.stringify({ version: '1.0.0', aspectRatio: 1.7778, fps, boards }, null, 2)
  }

  if (target === 'divina') {
    const isVert = formatId === 'webtoon' || formatId === 'shorts'
    return JSON.stringify(
      {
        '@context': 'https://readium.org/webpub-manifest/context.jsonld',
        metadata: {
          title: doc.title || 'Untitled',
          identifier: `urn:frameiea:${doc.id}`,
          conformsTo: 'https://readium.org/webpub-manifest/profiles/divina',
          readingProgression: isVert ? 'ttb' : 'ltr',
          layout: isVert ? 'scrolled' : 'fixed',
          numberOfPages: cuts.length,
        },
        readingOrder: cuts.map((_c, idx) => ({
          href: `images/CUT_${String(idx + 1).padStart(3, '0')}.png`,
          type: 'image/png',
        })),
      },
      null,
      2,
    )
  }

  return JSON.stringify(doc, null, 2)
}

/**
 * Non-destructive OTIO timing & cut-order conformation for MCP agent loops.
 */
export function conformAufFromOtioJson(existingDoc, otioJson) {
  const otio = typeof otioJson === 'string' ? JSON.parse(otioJson) : otioJson
  if (!otio || typeof otio !== 'object' || !String(otio.OTIO_SCHEMA || '').startsWith('Timeline.')) {
    throw new Error('Invalid OTIO Timeline.1 JSON')
  }
  const track = (otio.tracks?.children ?? []).find((t) => !t.kind || t.kind === 'Video')
  const clips = (track?.children ?? []).filter((c) => String(c.OTIO_SCHEMA || '').startsWith('Clip.'))
  const cutById = new Map((existingDoc.cuts ?? []).map((c) => [c.id, c]))
  const matched = new Set()
  const nextCuts = []

  for (const clip of clips) {
    const cutId = clip.metadata?.frameiea?.cutId
    const cut = cutId ? cutById.get(cutId) : undefined
    if (!cut || matched.has(cut.id)) continue
    matched.add(cut.id)
    const dur = clip.source_range?.duration
    const durMs =
      dur && typeof dur.value === 'number' && typeof dur.rate === 'number' && dur.rate > 0
        ? Math.round((dur.value / dur.rate) * 1000)
        : cut.direction?.durationMs
    nextCuts.push({
      ...cut,
      order: nextCuts.length,
      direction: {
        ...cut.direction,
        ...(durMs !== undefined ? { durationMs: durMs } : {}),
        ...(dur && typeof dur.value === 'number' ? { durationFrames: Math.round(dur.value) } : {}),
      },
    })
  }

  for (const cut of existingDoc.cuts ?? []) {
    if (!matched.has(cut.id)) {
      nextCuts.push({ ...cut, order: nextCuts.length })
    }
  }

  return {
    matchedCuts: matched.size,
    doc: {
      ...existingDoc,
      formatVersion: 3,
      spec: 'auf/3.0',
      cuts: nextCuts,
      updatedAt: Date.now(),
    },
  }
}

function resolveDocFromArgs(args) {
  if (args.filePath) {
    return loadStoryboardFromDisk(args.filePath).doc
  }
  if (args.aufDocument && typeof args.aufDocument === 'object') {
    return args.aufDocument
  }
  if (args.script && typeof args.script === 'string') {
    return buildAufDocumentFromScript(args)
  }
  return buildAufDocument(args)
}

const STYLE_BIBLE_SCHEMA = {
  type: 'object',
  properties: {
    visualStyle: { type: 'string' },
    negativePrompt: { type: 'string' },
    genre: { type: 'string' },
    continuityNotes: { type: 'string' },
  },
}

const SCRIPT_DESCRIPTION =
  'Raw script or story text to auto-split. A blank line always ends a cut. Text with shot tags such as [CU] or numbered cuts keeps the cuts as written; other text is divided further by speaker, line and sentence.'

const SUBDIVIDE_SCHEMA = {
  type: 'boolean',
  description: 'Divide blocks of the script further by speaker, line and sentence (default: true). false: one block = one cut.',
}

const CHARACTER_ANCHORS_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    required: ['title'],
    properties: {
      title: { type: 'string' },
      type: { type: 'string' },
      summary: { type: 'string' },
    },
  },
}

const CUT_INPUT_SCHEMA = {
  type: 'object',
  properties: {
    act: { type: 'string', enum: ['intro', 'event', 'tension', 'climax'] },
    action: { type: 'string' },
    dialogue: { type: 'string' },
    narration: { type: 'string' },
    sfx: { type: 'string' },
    caption: { type: 'string' },
    speaker: { type: 'string' },
    notes: { type: 'string' },
    externalBrief: { type: 'string' },
    shotSize: { type: 'string', description: 'e.g. EWS, WS, FS, MS, MCU, CU, ECU, OTS, POV' },
    cameraAngle: { type: 'string' },
    cameraMove: { type: 'string', description: 'e.g. Static, Push In, Pull Out, Pan Left, Tracking, Orbit Left, Handheld' },
    transition: { type: 'string' },
    aspectRatio: { type: 'string', enum: ['16:9', '9:16', '4:3', '1:1', 'webtoon'] },
    durationSec: { type: 'number' },
    durationMs: { type: 'number' },
    refs: {
      type: 'array',
      items: {
        type: 'object',
        required: ['title'],
        properties: {
          title: { type: 'string' },
          type: { type: 'string' },
          summary: { type: 'string' },
        },
      },
    },
  },
}

export const MCP_TOOLS = [
  {
    name: 'create_storyboard_link',
    description:
      'Create a Frameiea AUF v3 storyboard from structured cuts and Style Bible, returning a zero-backend clickable https://frameiea.com/#share=... preview & remix URL plus portable .auf.json.',
    inputSchema: {
      type: 'object',
      required: ['title', 'cuts'],
      properties: {
        title: { type: 'string', description: 'Storyboard project title' },
        format: {
          type: 'string',
          enum: ['shorts', 'webtoon', 'film', 'sns', 'animation'],
          description: 'Target format projection (default: shorts)',
        },
        styleBible: STYLE_BIBLE_SCHEMA,
        characterAnchors: CHARACTER_ANCHORS_SCHEMA,
        cuts: { type: 'array', minItems: 1, items: CUT_INPUT_SCHEMA },
      },
    },
  },
  {
    name: 'script_to_storyboard_link',
    description:
      'Auto-split a raw script or story into structured Frameiea storyboard cuts and scenes, by the same rules as the app: prose, screenplays (S#1. / INT. headings, Name: line, capitalized cues), Narration:, SFX:, [CU], [2.5s], numbered cuts. Mint an instant clickable https://frameiea.com/#share=... live preview & remix URL.',
    inputSchema: {
      type: 'object',
      required: ['script'],
      properties: {
        title: { type: 'string', description: 'Optional storyboard title' },
        script: { type: 'string', description: SCRIPT_DESCRIPTION },
        subdivide: SUBDIVIDE_SCHEMA,
        format: { type: 'string', enum: ['shorts', 'webtoon', 'film', 'sns', 'animation'] },
        styleBible: STYLE_BIBLE_SCHEMA,
      },
    },
  },
  {
    name: 'compile_ai_prompts',
    description:
      'Compile consistent shot-by-shot or multi-shot AI video/image prompts across Google Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo (MiniMax), Runway Gen-4.5, OpenAI Sora, Midjourney, and ComfyUI. Accepts a local filePath (.auf.json or folder), aufDocument, or inline cuts.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Optional path to a local .auf.json file or Frameiea folder containing board.auf.json' },
        aufDocument: { type: 'object', description: 'Optional existing AUF document object' },
        title: { type: 'string' },
        format: { type: 'string', enum: ['shorts', 'webtoon', 'film', 'sns', 'animation'] },
        target: {
          type: 'string',
          enum: [
            'veo_video',
            'kling_video',
            'seedance_video',
            'hailuo_video',
            'runway_video',
            'sora_video',
            'midjourney',
            'comfy_external',
            'generic',
          ],
        },
        mode: {
          type: 'string',
          enum: ['paste_ready', 'multishot', 'structured'],
          description: 'Output mode: paste_ready (clean 1-click prompt), multishot (Kling 3.0 / Seedance 2.5 / Sora sequences), or structured sheet',
        },
        styleBible: STYLE_BIBLE_SCHEMA,
        characterAnchors: CHARACTER_ANCHORS_SCHEMA,
        cuts: { type: 'array', minItems: 1, items: CUT_INPUT_SCHEMA },
      },
    },
  },
  {
    name: 'compile_ai_video_manifest',
    description:
      'Compile a full machine-readable `auf-ai-video-pack/1.0` execution manifest for Google Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo (MiniMax), Runway Gen-4.5, or OpenAI Sora — including duration snapping, aspect ratio adaptation, compatibility warnings, FLF2V keyframe paths, paste-ready prompts, and multi-shot passes.',
    inputSchema: {
      type: 'object',
      required: ['engine'],
      properties: {
        engine: {
          type: 'string',
          enum: ['veo_video', 'kling_video', 'seedance_video', 'hailuo_video', 'runway_video', 'sora_video'],
          description: 'Target flagship AI video engine',
        },
        filePath: { type: 'string', description: 'Path to local .auf.json or unpacked Frameiea folder (containing board.auf.json)' },
        aufDocument: { type: 'object', description: 'Optional existing AUF document object' },
        title: { type: 'string' },
        format: { type: 'string', enum: ['shorts', 'webtoon', 'film', 'sns', 'animation'] },
        styleBible: STYLE_BIBLE_SCHEMA,
        characterAnchors: CHARACTER_ANCHORS_SCHEMA,
        cuts: { type: 'array', items: CUT_INPUT_SCHEMA },
        outputPath: { type: 'string', description: 'Optional disk path to save the compiled manifest.json' },
      },
    },
  },
  {
    name: 'read_storyboard_file',
    description:
      'Read and audit a local Frameiea `.auf.json` file or unpacked Local Folder workspace (`<dir>/board.auf.json`), returning a clean token-efficient cut summary, Style Bible, attached media paths, format diagnostics, and a clickable preview URL (strips raw base64 payloads).',
    inputSchema: {
      type: 'object',
      required: ['filePath'],
      properties: {
        filePath: { type: 'string', description: 'Path to a local .auf.json file or a Frameiea folder containing board.auf.json' },
      },
    },
  },
  {
    name: 'write_storyboard_file',
    description:
      'Create or overwrite a validated AUF v3 (`auf/3.0`) storyboard on disk (`.auf.json` file or unpacked `<dir>/board.auf.json` compatible with Frameiea browser Local Folder Sync). Accepts `aufDocument`, structured `cuts`, or raw `script`.',
    inputSchema: {
      type: 'object',
      required: ['filePath'],
      properties: {
        filePath: { type: 'string', description: 'Destination .auf.json path or folder directory path (writes <dir>/board.auf.json)' },
        folderMode: { type: 'boolean', description: 'If true, treats filePath as a Frameiea workspace folder and writes <filePath>/board.auf.json' },
        aufDocument: { type: 'object', description: 'Optional full AUF document to save' },
        title: { type: 'string' },
        format: { type: 'string', enum: ['shorts', 'webtoon', 'film', 'sns', 'animation'] },
        script: { type: 'string', description: SCRIPT_DESCRIPTION },
        subdivide: SUBDIVIDE_SCHEMA,
        styleBible: STYLE_BIBLE_SCHEMA,
        characterAnchors: CHARACTER_ANCHORS_SCHEMA,
        cuts: { type: 'array', items: CUT_INPUT_SCHEMA },
      },
    },
  },
  {
    name: 'patch_storyboard_cut',
    description:
      'Non-destructively update, append, insert, or delete a cut (or update title/styleBible/characterAnchors) in a local `.auf.json` or Frameiea folder workspace without losing unrelated cuts, sketches, overlays, or attached video/image takes.',
    inputSchema: {
      type: 'object',
      required: ['filePath'],
      properties: {
        filePath: { type: 'string', description: 'Path to local .auf.json or Frameiea folder' },
        operation: {
          type: 'string',
          enum: ['update', 'append', 'insert', 'delete'],
          description: 'Mutation mode (default: update)',
        },
        cutId: { type: 'string', description: 'Target cut ID for update/delete' },
        cutNumber: { type: 'integer', minimum: 1, description: '1-based cut number for update/delete (alternative to cutId)' },
        insertAt: { type: 'integer', minimum: 1, description: '1-based position for insert operation' },
        patch: CUT_INPUT_SCHEMA,
        title: { type: 'string', description: 'Optional updated storyboard title' },
        format: { type: 'string', enum: ['shorts', 'webtoon', 'film', 'sns', 'animation'] },
        styleBible: STYLE_BIBLE_SCHEMA,
        characterAnchors: CHARACTER_ANCHORS_SCHEMA,
      },
    },
  },
  {
    name: 'attach_cut_media',
    description:
      'Attach an AI-generated video clip (.mp4/.webm/.mov) or keyframe image (.png/.jpg/.webp) from a local disk path (`mediaPath`) OR a remote HTTP/HTTPS URL (`mediaUrl`, such as Runway Creative MCP 24h expiring output links) to a cut in a local `.auf.json` or Frameiea folder workspace. Permanently stores content-addressed SHA-256 `assets/<hash>.<ext>` (`auf-asset://`) with C2PA/AI provenance so Frameiea plays the take immediately and never loses expiring cloud links.',
    inputSchema: {
      type: 'object',
      required: ['filePath'],
      properties: {
        filePath: { type: 'string', description: 'Path to local .auf.json or Frameiea folder' },
        mediaPath: { type: 'string', description: 'Path on local disk to generated image or video file (provide either mediaPath or mediaUrl)' },
        mediaUrl: { type: 'string', description: 'Remote HTTP/HTTPS URL (e.g. Runway MCP temporary 24h clip URL) to download and permanently store into local assets/' },
        cutId: { type: 'string', description: 'Target cut ID (optional if cutNumber provided or filename encodes cut number like veo3_cut01.mp4)' },
        cutNumber: { type: 'integer', minimum: 1, description: '1-based cut number (optional if cutId provided or filename encodes cut number)' },
        engine: {
          type: 'string',
          enum: ['veo_video', 'kling_video', 'seedance_video', 'hailuo_video', 'runway_video', 'sora_video'],
          description: 'Optional AI video engine ID (auto-inferred from filename if omitted)',
        },
        generator: { type: 'string', description: 'Optional human-readable generator label (e.g. "Runway Gen-4.5", "Google Veo 3.1")' },
        promptUsed: { type: 'string', description: 'Exact prompt used to generate this take' },
        negativeUsed: { type: 'string' },
        seed: { type: 'number' },
        label: { type: 'string', description: 'Optional take label shown in Frameiea inspector' },
        setAsActive: { type: 'boolean', description: 'Make this take the active visual on the cut (default: true)' },
        storageMode: {
          type: 'string',
          enum: ['folder_asset', 'inline_data_url'],
          description: 'folder_asset (default, SHA-256 deduplicated assets/ folder) or inline_data_url (small standalone images <=10MB)',
        },
      },
    },
  },
  {
    name: 'export_storyboard_format',
    description:
      'Convert an AUF storyboard (from filePath, aufDocument, or cuts) into industry-standard middleware formats: OpenTimelineIO (.otio), SubRip (.srt), Fountain (.fountain), Final Draft (.fdx), Obsidian JSON Canvas (.canvas), CapCut (draft_content.json), Wonder Unit Storyboarder (.storyboarder), or Readium DiViNa (manifest.json).',
    inputSchema: {
      type: 'object',
      required: ['target'],
      properties: {
        target: {
          type: 'string',
          enum: ['otio', 'srt', 'fountain', 'fdx', 'canvas', 'capcut', 'storyboarder', 'divina', 'auf'],
        },
        filePath: { type: 'string', description: 'Optional path to local .auf.json or Frameiea folder' },
        aufDocument: { type: 'object', description: 'Optional existing AUF v2/v3 document object' },
        title: { type: 'string' },
        format: { type: 'string', enum: ['shorts', 'webtoon', 'film', 'sns', 'animation'] },
        cuts: { type: 'array', items: CUT_INPUT_SCHEMA },
        outputPath: { type: 'string', description: 'Optional disk path to write the exported file directly' },
      },
    },
  },
  {
    name: 'conform_storyboard_otio',
    description:
      'Non-destructively conform cut order and durations from an edited OpenTimelineIO (.otio) timeline back onto an existing AUF storyboard (inline or local filePath) without losing sketches, overlays, visual takes, or Style Bible.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Optional local .auf.json or Frameiea folder to conform' },
        aufDocument: { type: 'object', description: 'Existing AUF v2/v3 document (if filePath not provided)' },
        otioFilePath: { type: 'string', description: 'Optional path to edited .otio file on disk' },
        otioTimeline: { type: 'object', description: 'Edited OpenTimelineIO Timeline.1 object (if otioFilePath not provided)' },
        saveToFile: { type: 'boolean', description: 'When filePath is provided, save the conformed storyboard back to disk (default: true)' },
      },
    },
  },
]

export const MCP_PROMPTS = [
  {
    name: 'plan_ai_video_storyboard',
    description:
      'Plan a consistent multi-shot AI video storyboard (with locked Style Bible & Character Anchors), save a local Frameiea folder workspace, mint a live preview link, and compile a 6-engine execution manifest.',
    arguments: [
      { name: 'concept', description: 'Story idea, product pitch, or scene synopsis', required: true },
      { name: 'format', description: 'shorts | film | webtoon | sns | animation (default: shorts)', required: false },
      {
        name: 'engine',
        description: 'veo_video | kling_video | seedance_video | hailuo_video | runway_video | sora_video (default: veo_video)',
        required: false,
      },
      { name: 'workspaceDir', description: 'Optional local folder path to save board.auf.json (e.g. ./storyboard)', required: false },
    ],
  },
  {
    name: 'batch_render_ai_video',
    description:
      'Read an existing local Frameiea storyboard, compile an auf-ai-video-pack/1.0 manifest for the target AI video engine, orchestrate generation, and attach resulting .mp4 takes back onto each cut.',
    arguments: [
      { name: 'boardPath', description: 'Path to local board.auf.json or Frameiea workspace folder', required: true },
      {
        name: 'engine',
        description: 'veo_video | kling_video | seedance_video | hailuo_video | runway_video | sora_video (default: veo_video)',
        required: false,
      },
    ],
  },
  {
    name: 'script_to_webtoon_or_shorts',
    description:
      'Convert a raw script or screenplay into a visual Frameiea storyboard with format diagnostics (Shorts 3s hook / Webtoon vertical rhythm), saved locally plus a clickable live preview URL.',
    arguments: [
      { name: 'script', description: 'Raw script or dialogue text', required: true },
      { name: 'format', description: 'webtoon | shorts | film | sns | animation (default: shorts)', required: false },
    ],
  },
]

function buildPromptMessages(name, args = {}) {
  if (name === 'plan_ai_video_storyboard') {
    const concept = args.concept || '(describe story concept)'
    const format = args.format || 'shorts'
    const engine = args.engine || 'veo_video'
    const workspace = args.workspaceDir || './storyboard'
    return {
      description: 'Plan a storyboard and compile an AI video execution manifest in Frameiea',
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Plan a Frameiea storyboard for: ${concept}`,
              `Target format: ${format}. Target AI video engine: ${engine}. Local workspace folder: ${workspace}.`,
              '',
              'Follow this workflow using the Frameiea MCP tools:',
              '1. Lock a cohesive `styleBible` (visualStyle, negativePrompt, genre, continuityNotes) and `characterAnchors` so characters and wardrobe stay identical across every shot.',
              '2. Structure concrete beats with varied `shotSize` (EWS/WS/MS/MCU/CU/ECU), `cameraMove`, duration, action, dialogue, and SFX. For `shorts`, keep cut 1 <= 3.0s and total <= 60s.',
              `3. Call \`write_storyboard_file\` to save \`${workspace}/board.auf.json\` (with \`folderMode: true\`).`,
              `4. Call \`compile_ai_video_manifest\` with \`filePath: "${workspace}"\` and \`engine: "${engine}"\` to produce engine-native prompts, duration snaps, compatibility warnings, and multi-shot passes.`,
              '5. Present the clickable `livePreviewAndRemixUrl`, any compatibility warnings, and the paste-ready or multi-shot prompts clearly.',
            ].join('\n'),
          },
        },
      ],
    }
  }

  if (name === 'batch_render_ai_video') {
    const boardPath = args.boardPath || './storyboard'
    const engine = args.engine || 'veo_video'
    return {
      description: 'Compile manifest and run closed-loop AI video take ingestion on a local Frameiea board',
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Inspect the Frameiea storyboard at \`${boardPath}\` and prepare an end-to-end AI video batch for \`${engine}\`:`,
              `1. Call \`read_storyboard_file\` on \`${boardPath}\` to check existing cuts and which cuts already have attached video/image takes.`,
              `2. Call \`compile_ai_video_manifest\` with \`filePath: "${boardPath}"\` and \`engine: "${engine}"\`.`,
              '3. Review `compatibility.warnings` (aspect ratio adaptation, duration extension, native audio vs `.srt` dubbing) and `multiShotPasses`.',
              '4. For each generated `.mp4` (or keyframe `.png`) — whether saved locally (`mediaPath`) or returned as a temporary 24h HTTPS URL from Runway Creative MCP (`mediaUrl`) — call `attach_cut_media` to permanently store it into `assets/<sha256>.<ext>` and attach it as an active take on the corresponding cut.',
              '5. Optionally call `export_storyboard_format` (`target: "otio"` and/or `"srt"`) for NLE assembly in DaVinci Resolve, Premiere Pro, or CapCut.',
            ].join('\n'),
          },
        },
      ],
    }
  }

  if (name === 'script_to_webtoon_or_shorts') {
    const script = args.script || '(paste script)'
    const format = args.format || 'shorts'
    return {
      description: 'Turn a raw script into a structured Frameiea storyboard with live preview link',
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Convert the following script into a Frameiea \`${format}\` storyboard:`,
              '',
              script,
              '',
              'Call `script_to_storyboard_link` (or `create_storyboard_link` with refined shot sizes, camera moves, and a shared Style Bible) and return the clickable `https://frameiea.com/#share=...` preview URL plus format audit feedback.',
            ].join('\n'),
          },
        },
      ],
    }
  }

  return null
}

function toolJsonResult(id, payload) {
  return {
    jsonrpc: '2.0',
    id,
    result: {
      content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    },
  }
}

function toolTextResult(id, text) {
  return {
    jsonrpc: '2.0',
    id,
    result: {
      content: [{ type: 'text', text }],
    },
  }
}

function toolErrorResult(id, message) {
  return {
    jsonrpc: '2.0',
    id,
    result: {
      isError: true,
      content: [{ type: 'text', text: String(message || 'Tool execution error') }],
    },
  }
}

/**
 * Pure JSON-RPC 2.0 handler for the Frameiea MCP server.
 */
export function handleJsonRpcRequest(req) {
  if (!req || typeof req !== 'object') {
    return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } }
  }

  const { id = null, method, params = {} } = req

  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return null
  }

  if (method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} }
  }

  if (method === 'initialize') {
    const requestedVersion = params?.protocolVersion
    const protocolVersion =
      requestedVersion === '2025-03-26' || requestedVersion === '2025-06-18'
        ? requestedVersion
        : '2024-11-05'
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion,
        capabilities: {
          tools: {},
          prompts: {},
        },
        serverInfo: { name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION },
      },
    }
  }

  if (method === 'tools/list') {
    return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } }
  }

  if (method === 'prompts/list') {
    return { jsonrpc: '2.0', id, result: { prompts: MCP_PROMPTS } }
  }

  if (method === 'prompts/get') {
    const promptResult = buildPromptMessages(params?.name, params?.arguments)
    if (!promptResult) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: `Unknown prompt: ${String(params?.name)}` },
      }
    }
    return { jsonrpc: '2.0', id, result: promptResult }
  }

  if (method === 'tools/call') {
    const toolName = params?.name
    const args = params?.arguments ?? {}

    try {
      if (toolName === 'create_storyboard_link') {
        const doc = buildAufDocument(args)
        const share = encodeFrameieaShareUrl(doc)
        const audit = auditDocument(doc)
        return toolJsonResult(id, {
          livePreviewAndRemixUrl: share.url,
          tooLargeForUrl: share.tooLarge,
          payloadChars: share.payloadChars,
          audit,
          aufDocument: doc,
        })
      }

      if (toolName === 'script_to_storyboard_link') {
        const doc = buildAufDocumentFromScript(args)
        const share = encodeFrameieaShareUrl(doc)
        const audit = auditDocument(doc)
        return toolJsonResult(id, {
          livePreviewAndRemixUrl: share.url,
          tooLargeForUrl: share.tooLarge,
          payloadChars: share.payloadChars,
          audit,
          aufDocument: doc,
        })
      }

      if (toolName === 'compile_ai_prompts') {
        const doc = resolveDocFromArgs(args)
        if (!Array.isArray(doc.cuts) || doc.cuts.length === 0) {
          return toolErrorResult(
            id,
            'No cuts found to compile. Provide filePath, aufDocument, script, or a non-empty cuts array.',
          )
        }
        const target = args.target || 'veo_video'
        const mode = args.mode || 'structured'
        const formatOverride = args.filePath && args.format ? args.format : undefined
        const compiled = compileAiPrompts(doc, target, mode, formatOverride)
        return toolTextResult(id, compiled)
      }

      if (toolName === 'compile_ai_video_manifest') {
        const doc = resolveDocFromArgs(args)
        if (!Array.isArray(doc.cuts) || doc.cuts.length === 0) {
          return toolErrorResult(
            id,
            'No cuts found to compile manifest. Provide filePath, aufDocument, script, or a non-empty cuts array.',
          )
        }
        const engine = args.engine || 'veo_video'
        const formatOverride = args.filePath && args.format ? args.format : undefined
        const manifest = compileAiVideoManifest(doc, engine, formatOverride)
        if (args.outputPath && typeof args.outputPath === 'string') {
          const outResolved = path.resolve(args.outputPath)
          fs.mkdirSync(path.dirname(outResolved), { recursive: true })
          fs.writeFileSync(outResolved, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
          return toolJsonResult(id, { savedManifestPath: outResolved, ...manifest })
        }
        return toolJsonResult(id, manifest)
      }

      if (toolName === 'read_storyboard_file') {
        return toolJsonResult(id, summarizeStoryboardFile(args.filePath))
      }

      if (toolName === 'write_storyboard_file') {
        const doc =
          args.aufDocument && typeof args.aufDocument === 'object'
            ? args.aufDocument
            : resolveDocFromArgs({ ...args, filePath: undefined })
        const saved = saveStoryboardToDisk(args.filePath, doc, { folderMode: Boolean(args.folderMode) })
        const audit = auditDocument(saved.doc)
        const share = encodeFrameieaShareUrl(saved.doc)
        return toolJsonResult(id, {
          savedPath: saved.boardPath,
          workspaceDir: saved.workspaceDir,
          isFolderWorkspace: saved.isFolderWorkspace,
          cutCount: audit.cutCount,
          totalDurationSec: audit.totalDurationSec,
          audit,
          livePreviewAndRemixUrl: share.tooLarge ? null : share.url,
          tooLargeForUrl: share.tooLarge,
        })
      }

      if (toolName === 'patch_storyboard_cut') {
        return toolJsonResult(id, patchStoryboardFile(args))
      }

      if (toolName === 'attach_cut_media') {
        if (!args.mediaPath && args.mediaUrl) {
          return attachCutMediaFromUrlToBoard(args)
            .then((res) => toolJsonResult(id, res))
            .catch((err) => toolErrorResult(id, err instanceof Error ? err.message : String(err)))
        }
        return toolJsonResult(id, attachCutMediaToBoard(args))
      }

      if (toolName === 'export_storyboard_format') {
        const doc = resolveDocFromArgs(args)
        const target = args.target || 'otio'
        const output = exportAufToFormat(doc, target)
        if (args.outputPath && typeof args.outputPath === 'string') {
          const outResolved = path.resolve(args.outputPath)
          fs.mkdirSync(path.dirname(outResolved), { recursive: true })
          fs.writeFileSync(outResolved, output, 'utf8')
          return toolJsonResult(id, {
            savedPath: outResolved,
            target,
            bytes: Buffer.byteLength(output, 'utf8'),
            cutCount: (doc.cuts ?? []).length,
          })
        }
        return toolTextResult(id, output)
      }

      if (toolName === 'conform_storyboard_otio') {
        let existingDoc = args.aufDocument
        let loadedBoardPath = null
        if (args.filePath) {
          const loaded = loadStoryboardFromDisk(args.filePath)
          existingDoc = loaded.doc
          loadedBoardPath = loaded.boardPath
        }
        if (!existingDoc || typeof existingDoc !== 'object') {
          throw new Error('Provide either filePath or aufDocument')
        }

        let otioTimeline = args.otioTimeline
        if (args.otioFilePath) {
          const resolvedOtio = path.resolve(args.otioFilePath)
          if (!fs.existsSync(resolvedOtio)) {
            throw new Error(`OTIO file not found: ${resolvedOtio}`)
          }
          otioTimeline = JSON.parse(fs.readFileSync(resolvedOtio, 'utf8'))
        }
        if (!otioTimeline) {
          throw new Error('Provide either otioFilePath or otioTimeline')
        }

        const { doc, matchedCuts } = conformAufFromOtioJson(existingDoc, otioTimeline)
        let savedPath = null
        if (loadedBoardPath && args.saveToFile !== false) {
          savedPath = saveStoryboardToDisk(loadedBoardPath, doc).boardPath
        }
        const share = encodeFrameieaShareUrl(doc)
        return toolJsonResult(id, {
          matchedCuts,
          ...(savedPath ? { savedPath } : {}),
          livePreviewAndRemixUrl: share.url,
          aufDocument: doc,
        })
      }

      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Unknown tool: ${String(toolName)}` },
      }
    } catch (err) {
      return toolErrorResult(id, err instanceof Error ? err.message : String(err))
    }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${String(method)}` },
  }
}
