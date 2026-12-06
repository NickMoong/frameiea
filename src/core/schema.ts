/**
 * storyboardSchema — AUF Storyboard v2 Zod schema, factory helpers, and parser (SSOT).
 */
import { z } from 'zod'
import type { CellRef } from '@/core/cellRefs'
import type {
  CutVisualCandidate,
  FrameieaFormatId,
  StoryboardAspectRatio,
  StoryboardCut,
  StoryboardCutDirection,
  StoryboardCutNarrative,
  StoryboardCutVisuals,
  StoryboardDocument,
  StoryboardPreset,
  StoryStyleBible,
} from '@/types/storyboard'

export const StoryboardPresetSchema = z.enum(['standard', 'webtoon', 'animation', 'shorts'])
export const FrameieaFormatIdSchema = z.enum(['webtoon', 'film', 'shorts', 'sns', 'animation'])
export const StoryboardAspectRatioSchema = z.enum(['16:9', '9:16', '4:3', '1:1', 'webtoon'])
export const StoryboardActSchema = z.enum(['intro', 'event', 'tension', 'climax'])
export const CutVisualSourceSchema = z.enum(['upload', 'external', 'local_ai', 'cloud_ai', 'library'])
export const CutOverlayTypeSchema = z.enum(['speech_bubble', 'narration_box', 'subtitle', 'arrow', 'note'])
export const WebtoonPanelLayoutSchema = z.enum(['full', 'center', 'left', 'right'])
export const WebtoonBackgroundSchema = z.enum(['white', 'dark'])

export const StoryStyleBibleSchema = z.object({
  visualStyle: z.string().optional(),
  negativePrompt: z.string().optional(),
  genre: z.string().optional(),
  continuityNotes: z.string().optional(),
}).passthrough()

export const CellRefSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  type: z.string().optional(),
  summary: z.string().optional(),
}).passthrough()

export const SketchPointSchema = z.union([
  z.tuple([z.number(), z.number()]),
  z.tuple([z.number(), z.number(), z.number()]),
])

export const SketchStrokeSchema = z.object({
  id: z.string().min(1),
  points: z.array(SketchPointSchema),
  path: z.string().optional(),
  color: z.string().min(1),
  width: z.number().positive(),
}).passthrough()

export const CutSketchSchema = z.object({
  strokes: z.array(SketchStrokeSchema),
  viewBox: z.string().min(1),
}).passthrough()

export const CutVisualCandidateSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['image', 'video']),
  url: z.string().min(1),
  source: CutVisualSourceSchema,
  createdAt: z.number(),
  promptUsed: z.string().optional(),
  negativeUsed: z.string().optional(),
  seed: z.number().optional(),
  adapterId: z.string().optional(),
  label: z.string().optional(),
}).passthrough()

export const CutOverlaySchema = z.object({
  id: z.string().min(1),
  type: CutOverlayTypeSchema,
  x: z.number(),
  y: z.number(),
  width: z.number().optional(),
  height: z.number().optional(),
  text: z.string().optional(),
  style: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
}).passthrough()

export const StoryboardCutNarrativeSchema = z.object({
  episodeId: z.string().optional(),
  sceneOffset: z.number().optional(),
  act: StoryboardActSchema.optional(),
  action: z.string(),
  dialogue: z.string(),
  narration: z.string(),
  sfx: z.string(),
  caption: z.string(),
  speaker: z.string().optional(),
  notes: z.string().optional(),
}).passthrough()

export const StoryboardCutDirectionSchema = z.object({
  shotSize: z.string().optional(),
  cameraAngle: z.string().optional(),
  cameraMove: z.string().optional(),
  transition: z.string().optional(),
  durationMs: z.number().nonnegative().optional(),
  aspectRatio: StoryboardAspectRatioSchema.optional(),
  gutterAfterPx: z.number().min(0).max(320).optional(),
  panelLayout: WebtoonPanelLayoutSchema.optional(),
}).passthrough()

export const StoryboardCutVisualsSchema = z.object({
  candidates: z.array(CutVisualCandidateSchema),
  activeCandidateId: z.string().optional(),
  sketch: CutSketchSchema.optional(),
  overlays: z.array(CutOverlaySchema),
}).passthrough()

export const StoryboardCutSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().nonnegative(),
  sourceNodeId: z.string().optional(),
  sourceCellId: z.string().optional(),
  narrative: StoryboardCutNarrativeSchema,
  direction: StoryboardCutDirectionSchema,
  refs: z.array(CellRefSchema),
  visuals: StoryboardCutVisualsSchema,
  externalBrief: z.string().optional(),
}).passthrough()

export const StoryboardDocumentSchema = z.object({
  formatVersion: z.literal(2),
  id: z.string().min(1),
  projectId: z.string().min(1),
  episodeId: z.string().optional(),
  title: z.string(),
  preset: StoryboardPresetSchema,
  fps: z.number().positive(),
  defaultAspectRatio: StoryboardAspectRatioSchema,
  defaultGutterPx: z.number().min(0).max(200).optional(),
  webtoonBackground: WebtoonBackgroundSchema.optional(),
  activeFormat: FrameieaFormatIdSchema.optional(),
  styleBible: StoryStyleBibleSchema.optional(),
  characterAnchors: z.array(CellRefSchema).optional(),
  cuts: z.array(StoryboardCutSchema),
  importedFromCanvasAt: z.number().optional(),
  updatedAt: z.number(),
}).passthrough()

export const DEFAULT_ASPECT_BY_PRESET: Record<StoryboardPreset, StoryboardAspectRatio> = {
  standard: '4:3',
  webtoon: 'webtoon',
  animation: '16:9',
  shorts: '9:16',
}

export const DEFAULT_FPS_BY_PRESET: Record<StoryboardPreset, number> = {
  standard: 24,
  webtoon: 24,
  animation: 24,
  shorts: 30,
}

export function makeStoryboardId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

export interface CreateEmptyCutOverrides {
  id?: string
  sourceNodeId?: string
  sourceCellId?: string
  narrative?: Partial<StoryboardCutNarrative>
  direction?: Partial<StoryboardCutDirection>
  refs?: StoryboardCut['refs']
  visuals?: Partial<StoryboardCutVisuals>
  externalBrief?: string
}

export function createEmptyCut(order: number, overrides: CreateEmptyCutOverrides = {}): StoryboardCut {
  return {
    id: overrides.id || makeStoryboardId('cut'),
    order,
    ...(overrides.sourceNodeId ? { sourceNodeId: overrides.sourceNodeId } : {}),
    ...(overrides.sourceCellId ? { sourceCellId: overrides.sourceCellId } : {}),
    narrative: {
      action: '',
      dialogue: '',
      narration: '',
      sfx: '',
      caption: '',
      ...overrides.narrative,
    },
    direction: {
      ...overrides.direction,
    },
    refs: overrides.refs ? [...overrides.refs] : [],
    visuals: {
      candidates: [],
      overlays: [],
      ...overrides.visuals,
    },
    ...(overrides.externalBrief !== undefined ? { externalBrief: overrides.externalBrief } : {}),
  }
}

export function createEmptyStoryboard(
  projectId: string | number,
  opts: {
    title?: string
    preset?: StoryboardPreset
    episodeId?: string
    fps?: number
    defaultAspectRatio?: StoryboardAspectRatio
    defaultGutterPx?: number
    activeFormat?: FrameieaFormatId
    styleBible?: StoryStyleBible
    characterAnchors?: CellRef[]
  } = {},
): StoryboardDocument {
  const preset = opts.preset ?? 'standard'
  return {
    formatVersion: 2,
    id: makeStoryboardId('sb'),
    projectId: String(projectId),
    ...(opts.episodeId ? { episodeId: opts.episodeId } : {}),
    title: opts.title ?? 'Storyboard',
    preset,
    fps: opts.fps && opts.fps > 0 ? opts.fps : DEFAULT_FPS_BY_PRESET[preset],
    defaultAspectRatio: opts.defaultAspectRatio ?? DEFAULT_ASPECT_BY_PRESET[preset],
    ...(opts.defaultGutterPx !== undefined ? { defaultGutterPx: opts.defaultGutterPx } : {}),
    ...(opts.activeFormat ? { activeFormat: opts.activeFormat } : {}),
    ...(opts.styleBible ? { styleBible: opts.styleBible } : {}),
    ...(opts.characterAnchors ? { characterAnchors: opts.characterAnchors } : {}),
    cuts: [],
    updatedAt: Date.now(),
  }
}

/** Re-index cut order starting from 0 and safely recover any missing activeCandidateId. */
export function reindexCuts(cuts: StoryboardCut[]): StoryboardCut[] {
  return cuts.map((cut, index) => {
    const candidates = cut.visuals.candidates
    const hasActive = cut.visuals.activeCandidateId
      && candidates.some((c) => c.id === cut.visuals.activeCandidateId)
    const activeCandidateId = hasActive ? cut.visuals.activeCandidateId : candidates[0]?.id

    const nextVisuals: StoryboardCutVisuals = {
      ...cut.visuals,
      ...(activeCandidateId !== undefined ? { activeCandidateId } : {}),
    }
    if (activeCandidateId === undefined && 'activeCandidateId' in nextVisuals) {
      delete nextVisuals.activeCandidateId
    }

    return {
      ...cut,
      order: index,
      visuals: nextVisuals,
    }
  })
}

export function getActiveCutVisual(cut: StoryboardCut): CutVisualCandidate | undefined {
  const { candidates, activeCandidateId } = cut.visuals
  if (candidates.length === 0) return undefined
  if (activeCandidateId) {
    const matched = candidates.find((c) => c.id === activeCandidateId)
    if (matched) return matched
  }
  return candidates[0]
}

export type StoryboardParseResult =
  | { ok: true; doc: StoryboardDocument }
  | { ok: false; reason: string }

/**
 * Strictly validate serialized storyboard JSON.
 * Returns `{ ok: false, reason }` instead of silently falling back to an empty document on corruption or schema mismatch (SB-INV-1).
 */
export function parseStoryboardDocument(raw: string): StoryboardParseResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? `Invalid JSON: ${e.message}` : 'Invalid JSON' }
  }

  const res = StoryboardDocumentSchema.safeParse(parsed)
  if (!res.success) {
    const issue = res.error.issues[0]
    const path = issue ? issue.path.join('.') : ''
    return {
      ok: false,
      reason: issue ? `Schema mismatch (${path || 'root'}): ${issue.message}` : 'Schema mismatch',
    }
  }

  return {
    ok: true,
    doc: {
      ...res.data,
      cuts: reindexCuts(res.data.cuts),
    },
  }
}

export function serializeStoryboardDocument(doc: StoryboardDocument): string {
  return JSON.stringify(doc)
}
