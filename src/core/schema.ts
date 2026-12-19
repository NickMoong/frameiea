/**
 * storyboardSchema — AUF Storyboard v3 Zod schema, v2 lossless migrator, factory helpers, and parser (SSOT).
 */
import { z } from 'zod'
import type { CellRef } from '@/core/cellRefs'
import { fpsToRationalRate } from '@/core/time'
import type {
  AufAsset,
  AufAudioTrack,
  AufScene,
  AufViews,
  CutVisualCandidate,
  FrameieaFormatId,
  StoryboardAspectRatio,
  StoryboardCut,
  StoryboardCutDirection,
  StoryboardCutNarrative,
  StoryboardCutVisuals,
  StoryboardDocument,
  StoryboardDocumentV2,
  StoryboardPreset,
  StoryStyleBible,
} from '@/types/storyboard'

export const AUF_CURRENT_VERSION = 3 as const
export const AUF_SPEC_ID = 'auf/3.0' as const
export const AUF_V3_SCHEMA_URI = 'https://frameiea.com/schemas/auf-v3.schema.json'

/** Official & multi-vendor extension namespaces natively understood by Frameiea core. */
export const SUPPORTED_AUF_EXTENSIONS = new Set<string>([
  'auf_webtoon',
  'auf_ai_production',
  'auf_nle_conform',
  'auf_canvas_view',
  'ext_otio',
])

export const StoryboardPresetSchema = z.enum(['standard', 'webtoon', 'animation', 'shorts'])
export const FrameieaFormatIdSchema = z.enum(['webtoon', 'film', 'shorts', 'sns', 'animation'])
export const StoryboardAspectRatioSchema = z.enum(['16:9', '9:16', '4:3', '1:1', 'webtoon'])
export const StoryboardActSchema = z.enum(['intro', 'event', 'tension', 'climax'])
export const CutVisualSourceSchema = z.enum(['upload', 'external', 'local_ai', 'cloud_ai', 'library'])
export const CutOverlayTypeSchema = z.enum(['speech_bubble', 'narration_box', 'subtitle', 'arrow', 'note'])
export const WebtoonPanelLayoutSchema = z.enum(['full', 'center', 'left', 'right'])
export const WebtoonBackgroundSchema = z.enum(['white', 'dark'])
export const AufAssetOriginSchema = z.enum([
  'human_drawn',
  'human_upload',
  'ai_generated',
  'ai_assisted',
  'external_ref',
  'unknown',
])
export const AufAudioTrackRoleSchema = z.enum(['dialogue', 'narration', 'sfx', 'music', 'ambience'])

export const AufExtensionMapSchema = z.record(z.string(), z.record(z.string(), z.unknown()))
export const AufExtrasSchema = z.record(z.string(), z.unknown())

export const RationalFrameRateSchema = z.object({
  num: z.number().int().positive(),
  den: z.number().int().positive(),
})

export const AufTimingSchema = z
  .object({
    fps: RationalFrameRateSchema,
    defaultCutDurationMs: z.number().nonnegative().optional(),
  })
  .passthrough()

export const AufAssetProvenanceSchema = z
  .object({
    origin: AufAssetOriginSchema,
    generator: z.string().optional(),
    c2paDigitalSourceType: z.string().optional(),
    promptUsed: z.string().optional(),
    negativeUsed: z.string().optional(),
    seed: z.number().optional(),
    createdAt: z.number().optional(),
  })
  .passthrough()

export const AufAssetSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum(['image', 'video', 'audio']),
    mime: z.string().min(1),
    uri: z.string().min(1),
    sha256: z.string().optional(),
    bytes: z.number().int().nonnegative().optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    durationMs: z.number().nonnegative().optional(),
    label: z.string().optional(),
    provenance: AufAssetProvenanceSchema.optional(),
    extensions: AufExtensionMapSchema.optional(),
    extras: AufExtrasSchema.optional(),
  })
  .passthrough()

export const AufSceneSchema = z
  .object({
    id: z.string().min(1),
    heading: z.string(),
    summary: z.string().optional(),
    act: StoryboardActSchema.optional(),
    locationRefId: z.string().optional(),
    cutIds: z.array(z.string().min(1)),
    externalIds: z.record(z.string(), z.string()).optional(),
    extensions: AufExtensionMapSchema.optional(),
    extras: AufExtrasSchema.optional(),
  })
  .passthrough()

export const AufAudioClipSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().optional(),
    assetId: z.string().optional(),
    uri: z.string().optional(),
    cutId: z.string().optional(),
    startMs: z.number().nonnegative(),
    durationMs: z.number().nonnegative(),
    gainDb: z.number().optional(),
    extensions: AufExtensionMapSchema.optional(),
    extras: AufExtrasSchema.optional(),
  })
  .passthrough()

export const AufAudioTrackSchema = z
  .object({
    id: z.string().min(1),
    name: z.string(),
    role: AufAudioTrackRoleSchema,
    muted: z.boolean().optional(),
    clips: z.array(AufAudioClipSchema),
    extensions: AufExtensionMapSchema.optional(),
    extras: AufExtrasSchema.optional(),
  })
  .passthrough()

export const AufCanvasNodeSchema = z
  .object({
    id: z.string().min(1),
    type: z.enum(['cut', 'text', 'file', 'group']),
    cutId: z.string().optional(),
    x: z.number(),
    y: z.number(),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
    text: z.string().optional(),
    color: z.string().optional(),
  })
  .passthrough()

export const AufCanvasEdgeSchema = z
  .object({
    id: z.string().min(1),
    fromNode: z.string().min(1),
    toNode: z.string().min(1),
    label: z.string().optional(),
    color: z.string().optional(),
  })
  .passthrough()

export const AufViewsSchema = z
  .object({
    canvas: z
      .object({
        schema: z.literal('jsoncanvas/1.0'),
        nodes: z.array(AufCanvasNodeSchema),
        edges: z.array(AufCanvasEdgeSchema),
      })
      .passthrough()
      .optional(),
  })
  .passthrough()

export const StoryStyleBibleSchema = z
  .object({
    visualStyle: z.string().optional(),
    negativePrompt: z.string().optional(),
    genre: z.string().optional(),
    continuityNotes: z.string().optional(),
    extensions: AufExtensionMapSchema.optional(),
    extras: AufExtrasSchema.optional(),
  })
  .passthrough()

export const CellRefSchema = z
  .object({
    id: z.string().min(1),
    title: z.string(),
    type: z.string().optional(),
    summary: z.string().optional(),
  })
  .passthrough()

export const SketchPointSchema = z.union([
  z.tuple([z.number(), z.number()]),
  z.tuple([z.number(), z.number(), z.number()]),
])

export const SketchStrokeSchema = z
  .object({
    id: z.string().min(1),
    points: z.array(SketchPointSchema),
    path: z.string().optional(),
    color: z.string().min(1),
    width: z.number().positive(),
  })
  .passthrough()

export const CutSketchSchema = z
  .object({
    strokes: z.array(SketchStrokeSchema),
    viewBox: z.string().min(1),
  })
  .passthrough()

export const CutVisualCandidateSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum(['image', 'video']),
    url: z.string().min(1),
    assetId: z.string().min(1).optional(),
    source: CutVisualSourceSchema,
    createdAt: z.number(),
    promptUsed: z.string().optional(),
    negativeUsed: z.string().optional(),
    seed: z.number().optional(),
    adapterId: z.string().optional(),
    label: z.string().optional(),
    provenance: AufAssetProvenanceSchema.optional(),
    extensions: AufExtensionMapSchema.optional(),
    extras: AufExtrasSchema.optional(),
  })
  .passthrough()

export const CutOverlaySchema = z
  .object({
    id: z.string().min(1),
    type: CutOverlayTypeSchema,
    x: z.number(),
    y: z.number(),
    width: z.number().optional(),
    height: z.number().optional(),
    coordSpace: z.enum(['percent', 'stage']).optional(),
    text: z.string().optional(),
    style: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
    extensions: AufExtensionMapSchema.optional(),
    extras: AufExtrasSchema.optional(),
  })
  .passthrough()

export const CutFocalPointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
})

export const CutFormatOverrideSchema = z
  .object({
    aspectRatio: StoryboardAspectRatioSchema.optional(),
    durationMs: z.number().nonnegative().optional(),
    durationAutoMs: z.number().nonnegative().optional(),
    durationFrames: z.number().int().nonnegative().optional(),
    gutterAfterPx: z.number().min(0).max(320).optional(),
    panelLayout: WebtoonPanelLayoutSchema.optional(),
    focalPoint: CutFocalPointSchema.optional(),
    cropZoom: z.number().min(1).max(10).optional(),
    hiddenOverlayIds: z.array(z.string()).optional(),
  })
  .passthrough()

export const CutFormatOverridesMapSchema = z
  .object({
    webtoon: CutFormatOverrideSchema.optional(),
    film: CutFormatOverrideSchema.optional(),
    shorts: CutFormatOverrideSchema.optional(),
    sns: CutFormatOverrideSchema.optional(),
    animation: CutFormatOverrideSchema.optional(),
  })
  .passthrough()

export const StoryboardCutNarrativeSchema = z
  .object({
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
  })
  .passthrough()

export const StoryboardCutDirectionSchema = z
  .object({
    shotSize: z.string().optional(),
    cameraAngle: z.string().optional(),
    cameraMove: z.string().optional(),
    transition: z.string().optional(),
    durationMs: z.number().nonnegative().optional(),
    durationAutoMs: z.number().nonnegative().optional(),
    durationFrames: z.number().int().nonnegative().optional(),
    aspectRatio: StoryboardAspectRatioSchema.optional(),
    gutterAfterPx: z.number().min(0).max(320).optional(),
    panelLayout: WebtoonPanelLayoutSchema.optional(),
  })
  .passthrough()

export const StoryboardCutVisualsSchema = z
  .object({
    candidates: z.array(CutVisualCandidateSchema),
    activeCandidateId: z.string().optional(),
    sketch: CutSketchSchema.optional(),
    overlays: z.array(CutOverlaySchema),
  })
  .passthrough()

export const StoryboardCutSchema = z
  .object({
    id: z.string().min(1),
    order: z.number().int().nonnegative(),
    sceneId: z.string().optional(),
    sourceNodeId: z.string().optional(),
    sourceCellId: z.string().optional(),
    externalIds: z.record(z.string(), z.string()).optional(),
    narrative: StoryboardCutNarrativeSchema,
    direction: StoryboardCutDirectionSchema,
    formatOverrides: CutFormatOverridesMapSchema.optional(),
    refs: z.array(CellRefSchema),
    visuals: StoryboardCutVisualsSchema,
    externalBrief: z.string().optional(),
    extensions: AufExtensionMapSchema.optional(),
    extras: AufExtrasSchema.optional(),
  })
  .passthrough()

const BaseDocumentFields = {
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
}

/** Legacy AUF v2 strict schema (kept for lossless v2 -> v3 migration). */
export const StoryboardDocumentV2Schema = z
  .object({
    formatVersion: z.literal(2),
    ...BaseDocumentFields,
  })
  .passthrough()

/** Canonical AUF v3 strict schema (glTF extensions + OpenUSD overrides + OTIO rational timing + assets). */
export const StoryboardDocumentV3Schema = z
  .object({
    $schema: z.string().optional(),
    formatVersion: z.literal(3),
    spec: z.literal(AUF_SPEC_ID).optional(),
    ...BaseDocumentFields,
    timing: AufTimingSchema.optional(),
    assets: z.record(z.string(), AufAssetSchema).optional(),
    scenes: z.array(AufSceneSchema).optional(),
    audioTracks: z.array(AufAudioTrackSchema).optional(),
    views: AufViewsSchema.optional(),
    extensionsUsed: z.array(z.string().min(1)).optional(),
    extensionsRequired: z.array(z.string().min(1)).optional(),
    extensions: AufExtensionMapSchema.optional(),
    extras: AufExtrasSchema.optional(),
  })
  .passthrough()

/** Canonical alias for the active AUF schema (v3). */
export const StoryboardDocumentSchema = StoryboardDocumentV3Schema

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
  sceneId?: string
  sourceNodeId?: string
  sourceCellId?: string
  externalIds?: Record<string, string>
  narrative?: Partial<StoryboardCutNarrative>
  direction?: Partial<StoryboardCutDirection>
  formatOverrides?: StoryboardCut['formatOverrides']
  refs?: StoryboardCut['refs']
  visuals?: Partial<StoryboardCutVisuals>
  externalBrief?: string
  extensions?: StoryboardCut['extensions']
  extras?: StoryboardCut['extras']
}

export function createEmptyCut(order: number, overrides: CreateEmptyCutOverrides = {}): StoryboardCut {
  return {
    id: overrides.id || makeStoryboardId('cut'),
    order,
    ...(overrides.sceneId ? { sceneId: overrides.sceneId } : {}),
    ...(overrides.sourceNodeId ? { sourceNodeId: overrides.sourceNodeId } : {}),
    ...(overrides.sourceCellId ? { sourceCellId: overrides.sourceCellId } : {}),
    ...(overrides.externalIds ? { externalIds: { ...overrides.externalIds } } : {}),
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
    ...(overrides.formatOverrides ? { formatOverrides: { ...overrides.formatOverrides } } : {}),
    refs: overrides.refs ? [...overrides.refs] : [],
    visuals: {
      candidates: [],
      overlays: [],
      ...overrides.visuals,
    },
    ...(overrides.externalBrief !== undefined ? { externalBrief: overrides.externalBrief } : {}),
    ...(overrides.extensions ? { extensions: { ...overrides.extensions } } : {}),
    ...(overrides.extras ? { extras: { ...overrides.extras } } : {}),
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
    assets?: Record<string, AufAsset>
    scenes?: AufScene[]
    audioTracks?: AufAudioTrack[]
    views?: AufViews
  } = {},
): StoryboardDocument {
  const preset = opts.preset ?? 'standard'
  const fps = opts.fps && opts.fps > 0 ? opts.fps : DEFAULT_FPS_BY_PRESET[preset]
  return {
    $schema: AUF_V3_SCHEMA_URI,
    formatVersion: AUF_CURRENT_VERSION,
    spec: AUF_SPEC_ID,
    id: makeStoryboardId('sb'),
    projectId: String(projectId),
    ...(opts.episodeId ? { episodeId: opts.episodeId } : {}),
    title: opts.title ?? 'Storyboard',
    preset,
    fps,
    timing: {
      fps: fpsToRationalRate(fps),
    },
    defaultAspectRatio: opts.defaultAspectRatio ?? DEFAULT_ASPECT_BY_PRESET[preset],
    ...(opts.defaultGutterPx !== undefined ? { defaultGutterPx: opts.defaultGutterPx } : {}),
    ...(opts.activeFormat ? { activeFormat: opts.activeFormat } : {}),
    ...(opts.styleBible ? { styleBible: opts.styleBible } : {}),
    ...(opts.characterAnchors ? { characterAnchors: opts.characterAnchors } : {}),
    ...(opts.assets ? { assets: opts.assets } : {}),
    ...(opts.scenes ? { scenes: opts.scenes } : {}),
    ...(opts.audioTracks ? { audioTracks: opts.audioTracks } : {}),
    ...(opts.views ? { views: opts.views } : {}),
    cuts: [],
    updatedAt: Date.now(),
  }
}

/** Re-index cut order starting from 0 and safely recover any missing activeCandidateId. */
export function reindexCuts(cuts: StoryboardCut[]): StoryboardCut[] {
  return cuts.map((cut, index) => {
    const candidates = cut.visuals.candidates
    const hasActive =
      cut.visuals.activeCandidateId &&
      candidates.some((c) => c.id === cut.visuals.activeCandidateId)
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

/**
 * Lossless migration from AUF v2 to canonical AUF v3.
 * Preserves all known fields AND every unknown passthrough property across the entire document tree.
 */
export function migrateAufV2ToV3(v2Doc: StoryboardDocumentV2): StoryboardDocument {
  const { formatVersion: _v2, ...rest } = v2Doc
  const rawRecord = rest as Record<string, unknown>
  const hasTiming =
    rawRecord.timing !== undefined &&
    typeof rawRecord.timing === 'object' &&
    rawRecord.timing !== null
  return {
    ...rest,
    $schema:
      typeof rawRecord.$schema === 'string' && rawRecord.$schema.length > 0
        ? rawRecord.$schema
        : AUF_V3_SCHEMA_URI,
    formatVersion: AUF_CURRENT_VERSION,
    spec: AUF_SPEC_ID,
    ...(hasTiming ? {} : { timing: { fps: fpsToRationalRate(v2Doc.fps) } }),
    cuts: reindexCuts(v2Doc.cuts),
  }
}

/**
 * Lossless core downgrade from AUF v3 to AUF v2 for legacy v2 consumers.
 * Preserves passthrough fields while emitting `formatVersion: 2`.
 */
export function downgradeAufV3ToV2(v3Doc: StoryboardDocument): StoryboardDocumentV2 {
  const {
    $schema: _schema,
    spec: _spec,
    formatVersion: _v3,
    ...rest
  } = v3Doc
  return {
    ...rest,
    formatVersion: 2,
    cuts: reindexCuts(v3Doc.cuts),
  }
}

export type StoryboardParseResult =
  | { ok: true; doc: StoryboardDocument; migratedFromVersion?: 2 }
  | { ok: false; reason: string }

/**
 * Strictly validate serialized AUF v2 or v3 storyboard JSON.
 * - Accepts `formatVersion: 2` (losslessly migrated to AUF v3 with `migratedFromVersion: 2`)
 * - Accepts `formatVersion: 3` (enforces glTF-style `extensionsRequired` capability negotiation)
 * - Returns `{ ok: false, reason }` instead of silently falling back to an empty document (SB-INV-1).
 */
export function parseStoryboardDocument(raw: string): StoryboardParseResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? `Invalid JSON: ${e.message}` : 'Invalid JSON' }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'Schema mismatch (root): expected a JSON object' }
  }

  const version = (parsed as { formatVersion?: unknown }).formatVersion

  if (version === 2) {
    const res = StoryboardDocumentV2Schema.safeParse(parsed)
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
      doc: migrateAufV2ToV3(res.data),
      migratedFromVersion: 2,
    }
  }

  if (version === 3) {
    const res = StoryboardDocumentV3Schema.safeParse(parsed)
    if (!res.success) {
      const issue = res.error.issues[0]
      const path = issue ? issue.path.join('.') : ''
      return {
        ok: false,
        reason: issue ? `Schema mismatch (${path || 'root'}): ${issue.message}` : 'Schema mismatch',
      }
    }

    const requiredExts = res.data.extensionsRequired ?? []
    const unsupported = requiredExts.filter((ext) => !SUPPORTED_AUF_EXTENSIONS.has(ext))
    if (unsupported.length > 0) {
      return {
        ok: false,
        reason: `Unsupported required AUF extension(s): ${unsupported.join(', ')}`,
      }
    }

    const doc: StoryboardDocument = {
      ...res.data,
      spec: res.data.spec ?? AUF_SPEC_ID,
      timing: res.data.timing ?? { fps: fpsToRationalRate(res.data.fps) },
      cuts: reindexCuts(res.data.cuts),
    }

    return {
      ok: true,
      doc,
    }
  }

  return {
    ok: false,
    reason: `Schema mismatch (formatVersion): expected 2 or 3, received ${String(version)}`,
  }
}

export interface SerializeStoryboardOptions {
  targetVersion?: 2 | 3
  pretty?: boolean
}

export function serializeStoryboardDocument(
  doc: StoryboardDocument,
  opts: SerializeStoryboardOptions = {},
): string {
  const payload = opts.targetVersion === 2 ? downgradeAufV3ToV2(doc) : doc
  return opts.pretty ? JSON.stringify(payload, null, 2) : JSON.stringify(payload)
}
