/**
 * AUF Storyboard v3 (with full AUF v2 backward compatibility) —
 * Model-agnostic, tool-neutral storyboard middleware canonical data types (SSOT).
 *
 * Architectural foundations:
 * - Lean Story Core + glTF-style `extensions` / `extras` + `extensionsUsed` / `extensionsRequired`
 * - OpenUSD LIVRPS-style non-destructive per-format `formatOverrides`
 * - OpenTimelineIO-compatible rational timing (`timing.fps`, `durationFrames`)
 * - dotLottie / OTIOZ / Penpot dual packaging (`assets` pool + `.auf.json` / `.aufz`)
 * - C2PA-aligned `provenance` metadata and MovieLabs OMC-aligned `scenes` & `externalIds`
 */
import type { CellRef } from '@/core/cellRefs'
import type { RationalFrameRate } from '@/core/time'

export type AufFormatVersion = 2 | 3
export type StoryboardPreset = 'standard' | 'webtoon' | 'animation' | 'shorts'
export type FrameieaFormatId = 'webtoon' | 'film' | 'shorts' | 'sns' | 'animation'
export type StoryboardAspectRatio = '16:9' | '9:16' | '4:3' | '1:1' | 'webtoon'
export type StoryboardAct = 'intro' | 'event' | 'tension' | 'climax'

export type AufExtensionMap = Record<string, Record<string, unknown>>
export type AufExtras = Record<string, unknown>

export interface StoryStyleBible {
  visualStyle?: string
  negativePrompt?: string
  genre?: string
  continuityNotes?: string
  extensions?: AufExtensionMap
  extras?: AufExtras
}

export type CutVisualSource = 'upload' | 'external' | 'local_ai' | 'cloud_ai' | 'library'
export type CutOverlayType = 'speech_bubble' | 'narration_box' | 'subtitle' | 'arrow' | 'note'
export type CutOverlayVariant = 'normal' | 'shout' | 'thought' | 'narration' | 'sfx'
export type WebtoonPanelLayout = 'full' | 'center' | 'left' | 'right'
export type WebtoonBackground = 'white' | 'dark'
export type StoryboardReadStatus = 'idle' | 'loading' | 'loaded' | 'unreadable'

export type AufAssetOrigin =
  | 'human_drawn'
  | 'human_upload'
  | 'ai_generated'
  | 'ai_assisted'
  | 'external_ref'
  | 'unknown'

export interface AufAssetProvenance {
  origin: AufAssetOrigin
  generator?: string
  /** C2PA IPTC Digital Source Type (e.g. `trainedAlgorithmicMedia`, `digitalCreation`). */
  c2paDigitalSourceType?: string
  promptUsed?: string
  negativeUsed?: string
  seed?: number
  createdAt?: number
}

export interface AufAsset {
  id: string
  kind: 'image' | 'video' | 'audio'
  mime: string
  /** Abstract URI (`auf-asset://assets/...`), external URL, or inline data URI. */
  uri: string
  sha256?: string
  bytes?: number
  width?: number
  height?: number
  durationMs?: number
  label?: string
  provenance?: AufAssetProvenance
  extensions?: AufExtensionMap
  extras?: AufExtras
}

export interface AufTiming {
  fps: RationalFrameRate
  defaultCutDurationMs?: number
}

export interface AufScene {
  id: string
  heading: string
  summary?: string
  act?: StoryboardAct
  locationRefId?: string
  cutIds: string[]
  externalIds?: Record<string, string>
  extensions?: AufExtensionMap
  extras?: AufExtras
}

export type AufAudioTrackRole = 'dialogue' | 'narration' | 'sfx' | 'music' | 'ambience'

export interface AufAudioClip {
  id: string
  name?: string
  assetId?: string
  uri?: string
  /** Optional cut ID this clip anchors to on the timeline. */
  cutId?: string
  startMs: number
  durationMs: number
  gainDb?: number
  extensions?: AufExtensionMap
  extras?: AufExtras
}

export interface AufAudioTrack {
  id: string
  name: string
  role: AufAudioTrackRole
  muted?: boolean
  clips: AufAudioClip[]
  extensions?: AufExtensionMap
  extras?: AufExtras
}

/** Obsidian JSON Canvas 1.0 compatible spatial node/edge state for Canvas Mode. */
export interface AufCanvasNode {
  id: string
  type: 'cut' | 'text' | 'file' | 'group'
  cutId?: string
  x: number
  y: number
  width?: number
  height?: number
  text?: string
  color?: string
}

export interface AufCanvasEdge {
  id: string
  fromNode: string
  toNode: string
  label?: string
  color?: string
}

export interface AufViews {
  canvas?: {
    schema: 'jsoncanvas/1.0'
    nodes: AufCanvasNode[]
    edges: AufCanvasEdge[]
  }
}

export type SketchPoint = [number, number] | [number, number, number]

export interface SketchStroke {
  id: string
  points: SketchPoint[]
  /** Legacy SVG path string compatibility (e.g. AnimationPictureCell migration). */
  path?: string
  color: string
  width: number
}

export interface CutSketch {
  strokes: SketchStroke[]
  viewBox: string
}

export interface CutVisualCandidate {
  id: string
  kind: 'image' | 'video'
  url: string
  /** Optional reference into root `doc.assets` (used by `.aufz` dual packaging). */
  assetId?: string
  source: CutVisualSource
  createdAt: number
  promptUsed?: string
  negativeUsed?: string
  seed?: number
  adapterId?: string
  label?: string
  provenance?: AufAssetProvenance
  extensions?: AufExtensionMap
  extras?: AufExtras
}

export interface CutOverlay {
  id: string
  type: CutOverlayType
  x: number
  y: number
  width?: number
  height?: number
  coordSpace?: 'percent' | 'stage'
  text?: string
  style?: Record<string, string | number>
  extensions?: AufExtensionMap
  extras?: AufExtras
}

export interface CutFocalPoint {
  /** Normalized horizontal focus point in `[0, 1]`. */
  x: number
  /** Normalized vertical focus point in `[0, 1]`. */
  y: number
}

/** Non-destructive per-format override (OpenUSD VariantSet / LIVRPS pattern). */
export interface CutFormatOverride {
  aspectRatio?: StoryboardAspectRatio
  durationMs?: number
  /** Last value written by the pacing engine; `durationMs` equal to it means "auto", anything else is manual. */
  durationAutoMs?: number
  durationFrames?: number
  gutterAfterPx?: number
  panelLayout?: WebtoonPanelLayout
  focalPoint?: CutFocalPoint
  cropZoom?: number
  hiddenOverlayIds?: string[]
}

export interface StoryboardCutNarrative {
  episodeId?: string
  sceneOffset?: number
  act?: StoryboardAct
  action: string
  dialogue: string
  narration: string
  sfx: string
  caption: string
  speaker?: string
  notes?: string
}

export interface StoryboardCutDirection {
  shotSize?: string
  cameraAngle?: string
  cameraMove?: string
  transition?: string
  durationMs?: number
  /** Last value written by the pacing engine; `durationMs` equal to it means "auto", anything else is manual. */
  durationAutoMs?: number
  /** Optional exact integer frame count at `doc.timing.fps` (zero-drift NLE sync). */
  durationFrames?: number
  aspectRatio?: StoryboardAspectRatio
  gutterAfterPx?: number
  panelLayout?: WebtoonPanelLayout
}

export interface StoryboardCutVisuals {
  candidates: CutVisualCandidate[]
  activeCandidateId?: string
  sketch?: CutSketch
  overlays: CutOverlay[]
}

export interface StoryboardCut {
  id: string
  order: number
  sceneId?: string
  /** Source tracking ID to prevent duplicate migration during non-destructive v1 canvas import. */
  sourceNodeId?: string
  sourceCellId?: string
  /** Stable round-trip identifiers across external tools (`otio`, `fdx`, `sbpro`, `csp`, etc.). */
  externalIds?: Record<string, string>
  narrative: StoryboardCutNarrative
  direction: StoryboardCutDirection
  /** Non-destructive per-format framing/timing/gutter overrides. */
  formatOverrides?: Partial<Record<FrameieaFormatId, CutFormatOverride>>
  refs: CellRef[]
  visuals: StoryboardCutVisuals
  externalBrief?: string
  extensions?: AufExtensionMap
  extras?: AufExtras
}

export interface StoryboardDocumentV2 {
  formatVersion: 2
  id: string
  projectId: string
  episodeId?: string
  title: string
  preset: StoryboardPreset
  fps: number
  defaultAspectRatio: StoryboardAspectRatio
  defaultGutterPx?: number
  webtoonBackground?: WebtoonBackground
  activeFormat?: FrameieaFormatId
  styleBible?: StoryStyleBible
  characterAnchors?: CellRef[]
  cuts: StoryboardCut[]
  importedFromCanvasAt?: number
  updatedAt: number
}

export interface StoryboardDocument {
  $schema?: string
  formatVersion: 3
  spec?: 'auf/3.0'
  id: string
  projectId: string
  episodeId?: string
  title: string
  preset: StoryboardPreset
  fps: number
  timing?: AufTiming
  defaultAspectRatio: StoryboardAspectRatio
  defaultGutterPx?: number
  webtoonBackground?: WebtoonBackground
  activeFormat?: FrameieaFormatId
  styleBible?: StoryStyleBible
  characterAnchors?: CellRef[]
  assets?: Record<string, AufAsset>
  scenes?: AufScene[]
  cuts: StoryboardCut[]
  audioTracks?: AufAudioTrack[]
  views?: AufViews
  extensionsUsed?: string[]
  extensionsRequired?: string[]
  extensions?: AufExtensionMap
  extras?: AufExtras
  importedFromCanvasAt?: number
  updatedAt: number
}

export type StoryboardDocumentV3 = StoryboardDocument
