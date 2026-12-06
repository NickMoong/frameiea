/**
 * AUF Storyboard v2 — Model-agnostic storyboard OS canonical data types (SSOT).
 *
 * Design spec: `docs/03_Technical_Arch/design-docs/storyboard_os_architecture.md`
 */
import type { CellRef } from '@/core/cellRefs'

export type StoryboardPreset = 'standard' | 'webtoon' | 'animation' | 'shorts'
export type FrameieaFormatId = 'webtoon' | 'film' | 'shorts' | 'sns' | 'animation'
export type StoryboardAspectRatio = '16:9' | '9:16' | '4:3' | '1:1' | 'webtoon'
export type StoryboardAct = 'intro' | 'event' | 'tension' | 'climax'

export interface StoryStyleBible {
  visualStyle?: string
  negativePrompt?: string
  genre?: string
  continuityNotes?: string
}
export type CutVisualSource = 'upload' | 'external' | 'local_ai' | 'cloud_ai' | 'library'
export type CutOverlayType = 'speech_bubble' | 'narration_box' | 'subtitle' | 'arrow' | 'note'
export type CutOverlayVariant = 'normal' | 'shout' | 'thought' | 'narration' | 'sfx'
export type WebtoonPanelLayout = 'full' | 'center' | 'left' | 'right'
export type WebtoonBackground = 'white' | 'dark'
export type StoryboardReadStatus = 'idle' | 'loading' | 'loaded' | 'unreadable'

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
  source: CutVisualSource
  createdAt: number
  promptUsed?: string
  negativeUsed?: string
  seed?: number
  adapterId?: string
  label?: string
}

export interface CutOverlay {
  id: string
  type: CutOverlayType
  x: number
  y: number
  width?: number
  height?: number
  text?: string
  style?: Record<string, string | number>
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
  /** Source tracking ID to prevent duplicate migration during non-destructive v1 canvas import. */
  sourceNodeId?: string
  sourceCellId?: string
  narrative: StoryboardCutNarrative
  direction: StoryboardCutDirection
  refs: CellRef[]
  visuals: StoryboardCutVisuals
  externalBrief?: string
}

export interface StoryboardDocument {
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
