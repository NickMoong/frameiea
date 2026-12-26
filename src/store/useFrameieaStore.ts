import { create } from 'zustand'
import {
  clearLocalAiKeys,
  loadLocalAiSettings,
  saveLocalAiSettings,
  type LocalAiSettings,
} from '@/adapters/aiSettingsStore'
import {
  assetStore,
  extractInlineAssetsFromDocument,
  getOptimizeRasterPreference,
  hydrateDocumentAssetUrls,
  setOptimizeRasterPreference,
  storeAudioFileToAsset,
  storeMediaFileToAsset,
} from '@/adapters/assetStore'
import {
  generateWithFalByok,
  generateWithGeminiByok,
  generateWithOpenAiCompatibleByok,
} from '@/adapters/byokAiAdapter'
import {
  CloudSyncError,
  defaultCloudSyncAdapter,
  ensureVaultKey,
  loadCloudConfig,
  progressiveAuthAdapter,
  saveCloudConfig,
  type CloudEndpointConfig,
} from '@/adapters/cloudSyncAdapter'
import { generateCutViaComfyUI } from '@/adapters/comfyuiBridge'
import { communityHubStore } from '@/adapters/communityHubStore'
import {
  FileSystemWorkspaceAdapter,
  FOLDER_BOARD_FILENAME,
  pickLocalWorkspaceDirectory,
  UnreadableBoardFileError,
} from '@/adapters/fileSystemWorkspace'
import {
  formatConflictTimestamp,
  indexedDbWorkspace,
  isQuotaExceededError,
} from '@/adapters/indexedDbWorkspace'
import { projectLibraryStore, type ProjectLibraryItem } from '@/adapters/libraryStore'
import type { AuthProvider, LocalMigrationSummary } from '@/adapters/ports/authAdapter'
import type {
  ProjectSummary,
  StorageBackendKind,
  WorkspaceStorageAdapter,
} from '@/adapters/ports/storageAdapter'
import { snapshotStore } from '@/adapters/snapshotStore'
import { restoreWorkspaceBackup, type RestoreBackupResult } from '@/adapters/workspaceBackup'
import {
  buildGenerationRequestForCut,
  type AiProviderId,
} from '@/core/aiGeneration'
import {
  buildAutoLayoutPositions,
  extractCanvasPositions,
  syncCanvasPositionsToDocument,
  type CanvasPositionMap,
} from '@/core/canvasView'
import {
  instantiateCommunityTemplate,
  scaleStampStrokesToViewBox,
  type CommunityPack,
  type CommunityStampDefinition,
  type CommunityTemplateDefinition,
} from '@/core/communityHub'
import { generateE2eeKey } from '@/core/e2ee'
import {
  opAddReviewComment,
  opRemoveReviewComment,
  opReplyReviewComment,
  opSetBoardPrivacyMode,
  opToggleResolveReviewComment,
  type BoardPrivacyMode,
} from '@/core/review'
import type { StoryboardSnapshot } from '@/core/snapshots'
import type { CellRef } from '@/core/cellRefs'
import { getFormatMeta, inferFormatFromDoc } from '@/core/formats'
import { EXTERNAL_HANDOFF_TARGETS, type ExternalHandoffTarget } from '@/core/handoff'
import {
  opAddAudioClip,
  opAddCharacterAnchor,
  opAddCut,
  opAddCutOverlay,
  opAddCutRef,
  opAddScene,
  opAddVisualCandidate,
  opApplyFormatToAllCuts,
  opAssignCutToScene,
  opClearCutFormatOverride,
  opDuplicateCut,
  opInsertCutAt,
  opMergeWithNextCut,
  opPruneUnusedDocumentAssets,
  opRemoveAudioClip,
  opRemoveCharacterAnchor,
  opRemoveCut,
  opRemoveCutOverlay,
  opRemoveCutRef,
  opRemoveScene,
  opRemoveVisualCandidate,
  opReorderCuts,
  opSetActiveVisualCandidate,
  opSetCutFormatOverride,
  opSplitCut,
  opToggleAudioTrackMute,
  opToggleCutFormatHiddenOverlay,
  opUpdateAudioClipGain,
  opUpdateCutDirection,
  opUpdateCutExternalBrief,
  opUpdateCutNarrative,
  opUpdateCutOverlay,
  opUpdateCutSketch,
  opUpdateScene,
  opUpdateStoryboardMeta,
  opUpdateStyleBible,
  opUpsertDocumentAsset,
} from '@/core/ops'
import {
  createFormatStarterCuts,
  createPresetDocument,
  type FrameieaPresetKey,
} from '@/core/presets'
import {
  createEmptyCut,
  createEmptyStoryboard,
  getActiveCutVisual,
  makeStoryboardId,
  parseStoryboardDocument,
  serializeStoryboardDocument,
  reindexCuts,
} from '@/core/schema'
import { opAutoTimeCuts, type AutoTimeResult } from '@/core/pacing'
import { getDefaultSketchViewBox } from '@/core/sketchSvg'
import { buildStampStrokes, type StoryStampId } from '@/core/stamps'
import { SUPPORTED_LANGS, getInitialLang, saveLang, t, type Lang } from '@/i18n'
import type {
  AufAsset,
  AufAssetProvenance,
  AufAudioTrackRole,
  AufScene,
  CutFormatOverride,
  CutOverlay,
  CutOverlayType,
  CutSketch,
  CutVisualSource,
  FrameieaFormatId,
  StoryboardCut,
  StoryboardCutDirection,
  StoryboardCutNarrative,
  StoryboardDocument,
  StoryStyleBible,
} from '@/types/storyboard'

export type FrameieaMode = 'canvas' | 'board' | 'scroll'
export type FrameieaTool = 'select' | 'pan' | 'cut' | 'stamp' | 'sketch' | 'bubble'
export type SketchSubTool = 'pen' | 'eraser' | 'arrow' | 'rect'
export type GuideMode = 'none' | 'thirds' | 'shorts_safe' | 'center_cross'

export interface SketchToolConfig {
  mode: SketchSubTool
  color: string
  width: number
}

export interface ToastMessage {
  id: number
  message: string
  tone: 'info' | 'error'
  /** Offers an undo button for as long as this exact document is still the open one. */
  undoFor?: StoryboardDocument
}

export interface ConfirmRequest {
  title: string
  body: string
  confirmLabel: string
}

function makeSampleVisual(url: string, label: string) {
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

const SAMPLE_COPY: Record<
  Lang,
  {
    title: string
    c1Action: string
    c1Dialogue: string
    c1Bubble: string
    c1Sfx: string
    c2Action: string
    c2Dialogue: string
    c2Bubble: string
    c3Action: string
    c3Narration: string
    c3Sfx: string
  }
> = {
  en: {
    title: 'Frameiea Sample Storyboard',
    c1Action: 'Rain-soaked neon alley at night; a figure under a black umbrella stops.',
    c1Dialogue: 'So it really came to this.',
    c1Bubble: 'So it really\ncame to this.',
    c1Sfx: 'Shhh—',
    c2Action: 'Sharp eyes emerge from beneath the umbrella rim.',
    c2Dialogue: 'Not letting go this time.',
    c2Bubble: 'Not letting go\nthis time.',
    c3Action: 'A steel shutter at the end of the alley rises, spilling crimson light.',
    c3Narration: 'Beyond that door lay every answer.',
    c3Sfx: 'Creeeak—',
  },
  ko: {
    title: 'Frameiea 샘플 콘티',
    c1Action: '비 내리는 네온 골목길, 검은 우산을 쓴 주인공이 멈춰 선다.',
    c1Dialogue: '결국 여기까지 왔네.',
    c1Bubble: '결국 여기까지\n왔네.',
    c1Sfx: '쏴아아—',
    c2Action: '우산 아래로 드러나는 날카로운 눈빛.',
    c2Dialogue: '이번엔 놓치지 않아.',
    c2Bubble: '이번엔\n놓치지 않아.',
    c3Action: '골목 끝 셔터가 열리며 붉은 빛이 새어 나온다.',
    c3Narration: '그 문 너머에 모든 답이 있었다.',
    c3Sfx: '끼이익—',
  },
  ja: {
    title: 'Frameiea サンプルネーム',
    c1Action: '雨降るネオンの路地裏。黒い傘を差した主人公が立ち止まる。',
    c1Dialogue: 'ついにここまで来たか。',
    c1Bubble: 'ついにここまで\n来たか。',
    c1Sfx: 'ザーッ—',
    c2Action: '傘の縁の下から鋭い視線が覗く。',
    c2Dialogue: '今度こそ逃さない。',
    c2Bubble: '今度こそ\n逃さない。',
    c3Action: '路地奥のシャッターが開き、赤い光が溢れ出す。',
    c3Narration: 'その扉の先に、すべての答えがあった。',
    c3Sfx: 'ギギギ—',
  },
  zh: {
    title: 'Frameiea 示例分镜',
    c1Action: '雨夜霓虹小巷，撑着黑伞的主角停下脚步。',
    c1Dialogue: '终究还是走到这一步了。',
    c1Bubble: '终究还是\n走到这一步了。',
    c1Sfx: '哗啦—',
    c2Action: '黑伞边缘下露出一双锐利的眼睛。',
    c2Dialogue: '这一次绝不放手。',
    c2Bubble: '这一次\n绝不放手。',
    c3Action: '巷尾铁卷门缓缓升起，炽热的红光倾泻而出。',
    c3Narration: '那扇门后，藏着所有的答案。',
    c3Sfx: '嘎吱—',
  },
  es: {
    title: 'Storyboard de muestra Frameiea',
    c1Action: 'Callejón de neón bajo la lluvia; una figura con paraguas negro se detiene.',
    c1Dialogue: 'Al final llegamos a esto.',
    c1Bubble: 'Al final\nllegamos a esto.',
    c1Sfx: 'Shhh—',
    c2Action: 'Una mirada afilada emerge bajo el borde del paraguas.',
    c2Dialogue: 'Esta vez no lo dejaré escapar.',
    c2Bubble: 'Esta vez no\nlo dejaré ir.',
    c3Action: 'Una persiana metálica al fondo se levanta derramando luz carmesí.',
    c3Narration: 'Tras esa puerta estaban todas las respuestas.',
    c3Sfx: 'Criiik—',
  },
}

function createSampleDocument(lang: Lang = 'en'): StoryboardDocument {
  const copy = SAMPLE_COPY[lang] ?? SAMPLE_COPY.en
  const base = createEmptyStoryboard('local-demo', {
    title: copy.title,
    preset: 'webtoon',
    defaultAspectRatio: 'webtoon',
    defaultGutterPx: 56,
    activeFormat: 'webtoon',
    styleBible: {
      visualStyle:
        'Authentic Korean webtoon & anime studio rough conti on white paper, pale blue perspective construction lines, expressive graphite pencil linework, restrained vermilion lighting wash',
      genre: 'Urban Mystery Webtoon Conti',
      negativePrompt: 'blurry, heavy crosshatching, 3D plastic render, watermark',
      continuityNotes:
        'Protagonist wears a loose trench coat and carries a black umbrella in steady rain; vermilion light spills beneath the opening shutter.',
    },
  })
  const cuts = [
    createEmptyCut(0, {
      direction: { shotSize: 'EWS', cameraAngle: 'High' },
      narrative: {
        act: 'intro',
        action: copy.c1Action,
        dialogue: copy.c1Dialogue,
        narration: '',
        sfx: copy.c1Sfx,
        caption: '',
      },
      visuals: {
        ...makeSampleVisual('./samples/webtoon-01.webp', 'Cut 01 Conti'),
        overlays: [
          {
            id: makeStoryboardId('ov'),
            type: 'speech_bubble',
            x: 68,
            y: 19,
            text: copy.c1Bubble,
          },
        ],
      },
    }),
    createEmptyCut(1, {
      direction: { shotSize: 'CU', cameraAngle: 'Eye' },
      narrative: {
        act: 'tension',
        action: copy.c2Action,
        dialogue: copy.c2Dialogue,
        narration: '',
        sfx: '',
        caption: '',
      },
      visuals: {
        ...makeSampleVisual('./samples/webtoon-03.webp', 'Cut 02 Conti'),
        overlays: [
          {
            id: makeStoryboardId('ov'),
            type: 'speech_bubble',
            x: 32,
            y: 78,
            text: copy.c2Bubble,
          },
        ],
      },
    }),
    createEmptyCut(2, {
      direction: { shotSize: 'MS', cameraAngle: 'Low' },
      narrative: {
        act: 'climax',
        action: copy.c3Action,
        dialogue: '',
        narration: copy.c3Narration,
        sfx: copy.c3Sfx,
        caption: '',
      },
      visuals: {
        ...makeSampleVisual('./samples/webtoon-05.webp', 'Cut 03 Conti'),
        overlays: [
          {
            id: makeStoryboardId('ov'),
            type: 'narration_box',
            x: 50,
            y: 14,
            text: copy.c3Narration,
          },
        ],
      },
    }),
  ]
  return { ...base, cuts }
}

interface FrameieaState {
  lang: Lang
  doc: StoryboardDocument
  projects: ProjectSummary[]
  libraryItems: ProjectLibraryItem[]
  installedCommunityPacks: CommunityPack[]
  aiSettings: LocalAiSettings
  aiGeneratingCutId: string | null
  aiGenerationStatus: string | null
  reviewPinsVisible: boolean
  reviewPinMode: boolean
  reviewerNickname: string
  snapshots: StoryboardSnapshot[]
  cloudConfig: CloudEndpointConfig
  cloudSyncStatus: 'local' | 'syncing' | 'synced' | 'offline_queued' | 'error'
  cloudProjects: ProjectSummary[]
  pendingCloudOps: number
  past: StoryboardDocument[]
  future: StoryboardDocument[]
  mode: FrameieaMode
  tool: FrameieaTool
  overlayToolType: CutOverlayType
  tempPan: boolean
  toolLock: boolean
  leftRailOpen: boolean
  inspectorOpen: boolean
  guideMode: GuideMode
  onionSkin: boolean
  sketchTool: SketchToolConfig
  activeFormat: FrameieaFormatId
  preferredAiTarget: ExternalHandoffTarget
  focusCutId: string | null
  showCanvasEdges: boolean
  selectedCutId: string | null
  canvasPositions: CanvasPositionMap
  hydrated: boolean
  /** `error`: the latest edits exist only in memory because storage rejected them. */
  saveStatus: 'saved' | 'saving' | 'error'
  storageKind: StorageBackendKind
  boundFolderName: string | null
  activeDocRev: string | null
  optimizeRasterAssets: boolean
  toast: ToastMessage | null
  confirmRequest: ConfirmRequest | null
  hydrate: () => Promise<void>
  setOptimizeRasterAssets: (enabled: boolean) => void
  bindLocalFolder: () => Promise<boolean>
  disconnectLocalFolder: () => void
  setLang: (lang: Lang) => void
  toggleLang: () => void
  setMode: (mode: FrameieaMode) => void
  setTool: (tool: FrameieaTool) => void
  setOverlayToolType: (type: CutOverlayType) => void
  setTempPan: (active: boolean) => void
  setToolLock: (locked: boolean) => void
  setLeftRailOpen: (open: boolean) => void
  setInspectorOpen: (open: boolean) => void
  setGuideMode: (mode: GuideMode) => void
  setOnionSkin: (enabled: boolean) => void
  setSketchTool: (patch: Partial<SketchToolConfig>) => void
  setActiveFormat: (formatId: FrameieaFormatId, applyToCuts?: boolean) => void
  setPreferredAiTarget: (target: ExternalHandoffTarget) => void
  applyFormatToAllCuts: (formatId: FrameieaFormatId) => void
  setFocusCutId: (cutId: string | null) => void
  setShowCanvasEdges: (show: boolean) => void
  selectCut: (cutId: string | null) => void
  selectAdjacentCut: (delta: -1 | 1) => void
  insertStampToCut: (cutId: string, stampId: StoryStampId) => void
  setCanvasPosition: (cutId: string, pos: { x: number; y: number }) => void
  autoLayoutCanvas: () => void
  showToast: (message: string, tone?: 'info' | 'error') => void
  /** Like `showToast`, with a button that takes back the change just made. */
  showUndoToast: (message: string) => void
  clearToast: () => void
  /** Asks before something that cannot be undone. Resolves `true` when the user agrees. */
  askConfirm: (request: ConfirmRequest) => Promise<boolean>
  answerConfirm: (accepted: boolean) => void
  undo: () => void
  redo: () => void
  setTitle: (title: string) => void
  updateDocMeta: (
    patch: Partial<
      Pick<
        StoryboardDocument,
        | 'title'
        | 'preset'
        | 'fps'
        | 'defaultAspectRatio'
        | 'episodeId'
        | 'defaultGutterPx'
        | 'webtoonBackground'
        | 'activeFormat'
        | 'styleBible'
        | 'characterAnchors'
      >
    >,
  ) => void
  updateStyleBible: (patch: Partial<StoryStyleBible>) => void
  addCharacterAnchor: (anchor: CellRef) => void
  removeCharacterAnchor: (id: string) => void
  createProject: (
    presetKey: FrameieaPresetKey,
    title?: string,
    seriesOpts?: { projectId?: string; seriesTitle?: string; episodeId?: string },
  ) => Promise<boolean>
  createEpisodeInSeries: (options: {
    projectId: string
    seriesTitle?: string
    episodeId?: string
    title?: string
    presetKey?: FrameieaPresetKey
  }) => Promise<boolean>
  setSeriesMeta: (seriesTitle: string, episodeId?: string) => void
  addScene: (heading: string, cutIds?: string[]) => string
  updateScene: (
    sceneId: string,
    patch: Partial<Pick<AufScene, 'heading' | 'summary' | 'act'>>,
  ) => void
  removeScene: (sceneId: string) => void
  assignCutToScene: (cutId: string, sceneId: string | null) => void
  setCutFormatOverride: (
    cutId: string,
    formatId: FrameieaFormatId,
    patch: Partial<CutFormatOverride>,
  ) => void
  clearCutFormatOverride: (cutId: string, formatId: FrameieaFormatId) => void
  toggleCutFormatHiddenOverlay: (
    cutId: string,
    formatId: FrameieaFormatId,
    overlayId: string,
  ) => void
  saveTakeToLibrary: (cutId: string, candidateId?: string, title?: string) => Promise<boolean>
  uploadVisualToLibrary: (file: File, title?: string) => Promise<boolean>
  saveAnchorToLibrary: (anchor: CellRef) => Promise<boolean>
  saveStyleToLibrary: (title?: string) => Promise<boolean>
  saveSketchStampToLibrary: (cutId: string, title?: string) => Promise<boolean>
  applyLibraryItem: (itemId: string, targetCutId?: string) => boolean
  removeLibraryItem: (itemId: string) => Promise<void>
  switchProject: (projectId: string) => Promise<void>
  deleteProject: (projectId: string) => Promise<boolean>
  /** Puts an updated or freshly created board on screen, keeping the previous one in undo history. */
  replaceDocument: (doc: StoryboardDocument) => void
  /** Opens a board from a file or link, as a copy when a different version of it is stored here. */
  importDocument: (doc: StoryboardDocument) => Promise<ImportOutcome>
  /** Adds the contents of an emergency backup to this workspace without overwriting anything. */
  restoreBackup: (file: Blob) => Promise<RestoreBackupResult>
  retrySave: () => void
  resetSample: () => void
  loadFormatStarter: (formatId: FrameieaFormatId) => void
  addCut: () => void
  insertCutAt: (index: number) => void
  duplicateCut: (cutId: string) => void
  splitCut: (cutId: string) => void
  mergeWithNextCut: (cutId: string) => void
  removeCut: (cutId: string) => void
  reorderCuts: (fromIndex: number, toIndex: number) => void
  appendImportedCuts: (cuts: StoryboardCut[], replaceExisting: boolean, scenes?: AufScene[]) => void
  updateNarrative: (cutId: string, patch: Partial<StoryboardCutNarrative>) => void
  updateDirection: (cutId: string, patch: Partial<StoryboardCutDirection>) => void
  /** Re-time cuts from dialogue/narration/shot size for the active format (undoable). Manual durations are kept unless `force`. */
  autoTimeCuts: (opts?: { cutIds?: string[]; onlyUntimed?: boolean; force?: boolean }) => AutoTimeResult
  updateExternalBrief: (cutId: string, brief: string) => void
  addCutRef: (cutId: string, ref: CellRef) => void
  removeCutRef: (cutId: string, refId: string) => void
  updateSketch: (cutId: string, sketch: CutSketch) => void
  addOverlay: (cutId: string, overlay: Omit<CutOverlay, 'id'>) => void
  updateOverlay: (cutId: string, overlayId: string, patch: Partial<CutOverlay>) => void
  removeOverlay: (cutId: string, overlayId: string) => void
  attachImage: (
    cutId: string,
    url: string,
    meta?: {
      kind?: 'image' | 'video'
      assetId?: string
      asset?: AufAsset
      source?: CutVisualSource
      promptUsed?: string
      negativeUsed?: string
      seed?: number
      adapterId?: string
      label?: string
      provenance?: AufAssetProvenance
    },
  ) => void
  attachImageFile: (
    cutId: string,
    file: File,
    meta?: {
      kind?: 'image' | 'video'
      source?: CutVisualSource
      promptUsed?: string
      negativeUsed?: string
      seed?: number
      adapterId?: string
      label?: string
      provenance?: AufAssetProvenance
    },
  ) => Promise<'image' | 'video'>
  attachAudioFile: (
    role: AufAudioTrackRole,
    file: File,
    options?: {
      cutId?: string
      startMs?: number
      replaceTrackClips?: boolean
      trackName?: string
    },
  ) => Promise<void>
  removeAudioClip: (clipId: string) => void
  toggleAudioTrackMute: (trackId: string) => void
  updateAudioClipGain: (clipId: string, gainDb: number) => void
  setActiveCandidate: (cutId: string, candidateId: string) => void
  removeCandidate: (cutId: string, candidateId: string) => void
  toggleWebtoonBg: () => void
  updateAiSettings: (patch: Partial<LocalAiSettings>) => void
  clearAllAiKeys: () => void
  generateCutTakeWithAi: (
    cutId: string,
    options?: {
      provider?: AiProviderId
      seed?: number
      customPromptOverride?: string
    },
  ) => Promise<boolean>
  installCommunityPack: (pack: CommunityPack) => Promise<void>
  uninstallCommunityPack: (packId: string) => Promise<void>
  installCommunityPackFromUrl: (url: string) => Promise<CommunityPack>
  installCommunityPackFromJson: (rawJson: string) => Promise<CommunityPack>
  insertCommunityStampToCut: (cutId: string, stamp: CommunityStampDefinition) => void
  loadCommunityTemplate: (template: CommunityTemplateDefinition) => void
  setReviewPinsVisible: (visible: boolean) => void
  setReviewPinMode: (active: boolean) => void
  setReviewerNickname: (name: string) => void
  setBoardPrivacyMode: (mode: BoardPrivacyMode) => void
  addReviewComment: (cutId: string, x: number, y: number, text: string, author?: string) => string
  replyReviewComment: (commentId: string, text: string, author?: string) => void
  toggleResolveReviewComment: (commentId: string) => void
  removeReviewComment: (commentId: string) => void
  refreshSnapshots: (docId?: string) => Promise<void>
  createSnapshot: (label: string, note?: string) => Promise<StoryboardSnapshot>
  restoreSnapshot: (snapshotId: string) => boolean
  deleteSnapshot: (snapshotId: string) => Promise<void>
  updateCloudConfig: (patch: Partial<CloudEndpointConfig>) => void
  regenerateVaultKey: () => Promise<string>
  signInCloud: (
    provider: AuthProvider,
    opts?: { email?: string; displayName?: string },
  ) => Promise<void>
  signOutCloud: () => Promise<void>
  /** `partial`: synced, but without images that could not be read here (already reported). */
  syncActiveBoardToCloud: () => Promise<
    'saved' | 'partial' | 'conflict_copied' | 'queued' | 'error'
  >
  migrateLocalProjectsToCloud: (projectIds?: string[]) => Promise<LocalMigrationSummary>
  flushCloudQueue: () => Promise<void>
  refreshCloudProjects: () => Promise<void>
}

export type ImportOutcome =
  | { status: 'opened' | 'copied'; title: string }
  /** The open board has edits that could not be stored, and the user chose to stay on it. */
  | { status: 'blocked' }

const MAX_HISTORY = 40
const SAVE_RETRY_DELAYS_MS = [3_000, 10_000, 30_000]
const TOAST_MS = 2_400
const ERROR_TOAST_MS = 6_000
const UNDO_TOAST_MS = 7_000
/** Typing in one field counts as one undo step until the user pauses or has typed for a while. */
const TYPING_PAUSE_MS = 1_000
const TYPING_STEP_MS = 6_000
const AI_TARGET_STORAGE_KEY = 'frameiea:ai-target:v1'
const REVIEWER_NICKNAME_KEY = 'frameiea:reviewer-name:v1'
let saveTimer: ReturnType<typeof setTimeout> | null = null

function loadReviewerNickname(): string {
  try {
    return localStorage.getItem(REVIEWER_NICKNAME_KEY) || ''
  } catch {
    return ''
  }
}

function saveReviewerNickname(name: string): void {
  try {
    localStorage.setItem(REVIEWER_NICKNAME_KEY, name)
  } catch {
    // ignore storage write error
  }
}
let toastTimer: ReturnType<typeof setTimeout> | null = null
let resolveConfirm: ((accepted: boolean) => void) | null = null
let activeFolderAdapter: FileSystemWorkspaceAdapter | null = null
let saveQueue: Promise<void> = Promise.resolve()
let saveRetryTimer: ReturnType<typeof setTimeout> | null = null
let failedSaveAttempts = 0
/** Last revision seen per storage backend and board, i.e. the base each new save builds on. */
const knownRevs = new Map<string, string>()

function rememberRev(kind: StorageBackendKind, docId: string, rev: string | null | undefined): void {
  if (rev) knownRevs.set(`${kind}:${docId}`, rev)
}

function describeCloudError(err: unknown, lang: Lang): string {
  if (err instanceof CloudSyncError) {
    if (err.code === 'no_address') return t(lang, 'cloud.noAddress')
    if (err.code === 'asset_rejected') {
      return t(lang, 'cloud.assetRejected', { status: err.httpStatus ?? 0 })
    }
  }
  return err instanceof Error ? err.message : t(lang, 'cloud.syncError')
}

/** True when two boards differ in nothing but their timestamp. */
function hasSameContent(a: StoryboardDocument, b: StoryboardDocument): boolean {
  const comparable = (doc: StoryboardDocument) => {
    const parsed = parseStoryboardDocument(serializeStoryboardDocument(doc))
    return serializeStoryboardDocument({ ...(parsed.ok ? parsed.doc : doc), updatedAt: 0 })
  }
  return comparable(a) === comparable(b)
}

function loadPreferredAiTarget(): ExternalHandoffTarget {
  try {
    const raw = localStorage.getItem(AI_TARGET_STORAGE_KEY)
    if (raw && (EXTERNAL_HANDOFF_TARGETS as string[]).includes(raw)) {
      return raw as ExternalHandoffTarget
    }
  } catch {
    // ignore storage read error
  }
  return 'veo_video'
}

function savePreferredAiTarget(target: ExternalHandoffTarget): void {
  try {
    localStorage.setItem(AI_TARGET_STORAGE_KEY, target)
  } catch {
    // ignore storage write error
  }
}

function clearPendingSaveTimer(): void {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
}

function readLegacyCanvasPositions(docId: string): CanvasPositionMap {
  try {
    const raw = localStorage.getItem(`frameiea_canvas_pos_${docId}`)
    return raw ? (JSON.parse(raw) as CanvasPositionMap) : {}
  } catch {
    return {}
  }
}

function clearLegacyCanvasPositions(docId: string): void {
  try {
    localStorage.removeItem(`frameiea_canvas_pos_${docId}`)
  } catch {
    // ignore storage errors
  }
}

/**
 * Resolve canonical Canvas positions from AUF v3 `doc.views.canvas`, migrating any one-time
 * legacy `localStorage` positions directly into `doc.views.canvas` so coordinates survive
 * `.auf.json` / `.aufz` export, folder sync, and sharing.
 */
function hydrateCanvasViewState(doc: StoryboardDocument): {
  doc: StoryboardDocument
  positions: CanvasPositionMap
  migratedLegacy: boolean
} {
  const legacy = readLegacyCanvasPositions(doc.id)
  const hasLegacy = Object.keys(legacy).length > 0
  const positions = extractCanvasPositions(doc, hasLegacy ? legacy : undefined)
  if (hasLegacy) {
    const synced = syncCanvasPositionsToDocument(doc, positions)
    clearLegacyCanvasPositions(doc.id)
    return { doc: synced, positions, migratedLegacy: true }
  }
  return { doc, positions, migratedLegacy: false }
}

export const useFrameieaStore = create<FrameieaState>((set, get) => {
  /** Runs storage writes strictly one after another, whether or not the previous one succeeded. */
  const inSaveQueue = <T>(task: () => Promise<T>): Promise<T> => {
    const run = saveQueue.then(task)
    saveQueue = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  const markSaveSucceeded = () => {
    failedSaveAttempts = 0
    if (saveRetryTimer) {
      clearTimeout(saveRetryTimer)
      saveRetryTimer = null
    }
  }

  /** Tells the user once per outage and keeps retrying while the unsaved board stays open. */
  const reportSaveFailure = (err: unknown, kind: StorageBackendKind) => {
    if (failedSaveAttempts === 0) {
      const key = isQuotaExceededError(err)
        ? 'storage.quotaExceeded'
        : kind === 'filesystem'
          ? 'storage.folderSaveError'
          : 'storage.saveFailed'
      get().showToast(t(get().lang, key), 'error')
    }
    const delay =
      SAVE_RETRY_DELAYS_MS[Math.min(failedSaveAttempts, SAVE_RETRY_DELAYS_MS.length - 1)]
    failedSaveAttempts += 1
    if (saveRetryTimer) clearTimeout(saveRetryTimer)
    saveRetryTimer = setTimeout(() => {
      saveRetryTimer = null
      if (get().saveStatus === 'error') enqueueSave(get().doc)
    }, delay)
  }

  const enqueueSave = (
    docToSave: StoryboardDocument,
    adapter: WorkspaceStorageAdapter = activeFolderAdapter ?? indexedDbWorkspace,
  ) => {
    void inSaveQueue(async () => {
      try {
        const result = await adapter.saveProject(
          docToSave,
          knownRevs.get(`${adapter.kind}:${docToSave.id}`),
        )
        markSaveSucceeded()
        if (result.status === 'saved') {
          rememberRev(adapter.kind, docToSave.id, result.revision.rev)
          if (result.unreadableCopyPath) {
            get().showToast(
              t(get().lang, 'storage.unreadableCopied', { file: result.unreadableCopyPath }),
              'error',
            )
          }
          set((state) => ({
            ...(adapter.kind === 'indexeddb' ? { projects: result.projects } : {}),
            ...(state.doc.id === docToSave.id
              ? {
                  activeDocRev: result.revision.rev,
                  ...(saveTimer === null ? { saveStatus: 'saved' as const } : {}),
                }
              : {}),
          }))
        } else {
          // Safe LWW conflict detected: preserve conflict copy and notify user without data loss
          rememberRev(adapter.kind, docToSave.id, result.latestRemoteRevision.rev)
          rememberRev(adapter.kind, result.latestRemoteDoc.id, result.latestRemoteRevision.rev)
          const lang = get().lang
          get().showToast(
            t(lang, 'storage.conflictCopied', {
              title: result.conflictPath || result.conflictTitle,
            }),
            'error',
          )
          if (get().doc.id !== docToSave.id) {
            // The user has moved on to another board; leave that one on screen.
            if (adapter.kind === 'indexeddb') set({ projects: result.projects })
            return
          }
          const remoteHydrated = hydrateCanvasViewState(result.latestRemoteDoc)
          set((state) => ({
            ...(adapter.kind === 'indexeddb' ? { projects: result.projects } : {}),
            doc: remoteHydrated.doc,
            canvasPositions: remoteHydrated.positions,
            activeFormat: inferFormatFromDoc(remoteHydrated.doc),
            activeDocRev: result.latestRemoteRevision.rev,
            saveStatus: 'saved',
            selectedCutId:
              state.selectedCutId &&
              remoteHydrated.doc.cuts.some((c) => c.id === state.selectedCutId)
                ? state.selectedCutId
                : (remoteHydrated.doc.cuts[0]?.id ?? null),
          }))
        }
      } catch (err) {
        reportSaveFailure(err, adapter.kind)
        // A newer edit still waiting on the debounce timer will try again by itself.
        if (get().doc.id === docToSave.id && saveTimer === null) set({ saveStatus: 'error' })
      }
    })
  }

  const persistSoon = (doc: StoryboardDocument) => {
    set({ saveStatus: 'saving' })
    clearPendingSaveTimer()
    saveTimer = setTimeout(() => {
      saveTimer = null
      enqueueSave(doc)
    }, 250)
  }

  /** Queues edits that are not stored yet right away instead of waiting for the debounce timer. */
  const flushPendingSave = () => {
    if (saveTimer === null && get().saveStatus !== 'error') return
    clearPendingSaveTimer()
    enqueueSave(get().doc)
  }

  /** False for a board that was only opened, never edited: there is nothing of the user's to lose. */
  const hasUnsavedWork = () =>
    get().saveStatus === 'error' && (get().past.length > 0 || get().future.length > 0)

  /**
   * Call before another board takes the place of the open one. Stores all pending edits first and
   * resolves `false` when that failed and the user would rather stay than lose them.
   */
  const settleOpenBoard = async (): Promise<boolean> => {
    do {
      flushPendingSave()
      await saveQueue
    } while (saveTimer !== null)
    if (!hasUnsavedWork()) return true
    return (
      typeof window !== 'undefined' &&
      typeof window.confirm === 'function' &&
      window.confirm(t(get().lang, 'storage.confirmLeaveUnsaved'))
    )
  }

  /**
   * Stores a board that is about to be opened. On failure it still opens, flagged as not saved.
   * Edits made to the outgoing board in the meantime are stored as well.
   */
  const storeOpeningBoard = async (
    doc: StoryboardDocument,
  ): Promise<{ projects: ProjectSummary[]; rev: string | null; saveStatus: 'saved' | 'error' }> => {
    const known = knownRevs.get(`indexeddb:${doc.id}`)
    try {
      const res = await inSaveQueue(() => indexedDbWorkspace.saveProject(doc, known))
      markSaveSucceeded()
      const rev = res.status === 'saved' ? res.revision.rev : (known ?? null)
      rememberRev('indexeddb', doc.id, rev)
      if (saveTimer !== null) {
        flushPendingSave()
        enqueueSave(doc, indexedDbWorkspace) // keep this board as the one to reopen on reload
      }
      return { projects: res.projects, rev, saveStatus: 'saved' }
    } catch (err) {
      if (saveTimer !== null) flushPendingSave()
      reportSaveFailure(err, 'indexeddb')
      return { projects: get().projects, rev: known ?? null, saveStatus: 'error' }
    }
  }

  /** Shows a board from browser storage with a clean undo history and no linked folder. */
  const showStoredBoard = (
    doc: StoryboardDocument,
    stored: { projects: ProjectSummary[]; rev: string | null; saveStatus: 'saved' | 'error' },
  ) => {
    const { doc: hydratedDoc, positions } = hydrateCanvasViewState(doc)
    clearPendingSaveTimer()
    activeFolderAdapter = null
    set({
      doc: hydratedDoc,
      projects: stored.projects,
      past: [],
      future: [],
      activeFormat: inferFormatFromDoc(hydratedDoc),
      focusCutId: null,
      saveStatus: stored.saveStatus,
      storageKind: 'indexeddb',
      boundFolderName: null,
      activeDocRev: stored.rev,
      selectedCutId: hydratedDoc.cuts[0]?.id ?? null,
      canvasPositions: positions,
    })
  }

  const warnAboutUnreadableAssets = (count: number | undefined) => {
    if (count) get().showToast(t(get().lang, 'storage.assetsUnreadable', { count }), 'error')
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    window.addEventListener('pagehide', flushPendingSave)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushPendingSave()
    })
    window.addEventListener('beforeunload', (e) => {
      if (hasUnsavedWork()) e.preventDefault()
    })
  }

  const commitDoc = (next: StoryboardDocument, extra?: Partial<FrameieaState>) => {
    const prev = get().doc
    if (next === prev) return
    const nextPast = [...get().past, prev].slice(-MAX_HISTORY)
    set({ doc: next, past: nextPast, future: [], ...extra })
    persistSoon(next)
  }

  let typing: { field: string; startedAt: number; lastAt: number; doc: StoryboardDocument } | null =
    null

  /** Commits a keystroke or slider step, folding quick successive ones into one undo step. */
  const commitTyping = (
    field: string,
    next: StoryboardDocument,
    extra?: Partial<FrameieaState>,
  ) => {
    const prev = get().doc
    if (next === prev) return
    const now = Date.now()
    const continues =
      typing !== null &&
      typing.field === field &&
      typing.doc === prev &&
      now - typing.lastAt < TYPING_PAUSE_MS &&
      now - typing.startedAt < TYPING_STEP_MS
    if (continues) {
      set({ doc: next, future: [], ...extra })
      persistSoon(next)
    } else {
      commitDoc(next, extra)
    }
    typing = {
      field,
      startedAt: continues && typing ? typing.startedAt : now,
      lastAt: now,
      doc: next,
    }
  }

  const presentToast = (toast: Omit<ToastMessage, 'id'>, durationMs: number) => {
    const id = Date.now()
    set({ toast: { ...toast, id } })
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null })
    }, durationMs)
  }

  /** Replaces the open board as an undoable step. A linked folder keeps the board it belongs to. */
  const openReplacement = (doc: StoryboardDocument) => {
    const { doc: hydratedDoc, positions } = hydrateCanvasViewState(doc)
    const opensAnotherBoard = hydratedDoc.id !== get().doc.id
    if (opensAnotherBoard) {
      flushPendingSave()
      activeFolderAdapter = null
    }
    commitDoc(hydratedDoc, {
      activeFormat: inferFormatFromDoc(hydratedDoc),
      focusCutId: null,
      selectedCutId: hydratedDoc.cuts[0]?.id ?? null,
      canvasPositions: positions,
      ...(opensAnotherBoard
        ? { activeDocRev: null, storageKind: 'indexeddb', boundFolderName: null }
        : {}),
    })
  }

  const initialLang = getInitialLang()
  saveLang(initialLang)
  const initialDoc = createSampleDocument(initialLang)

  return {
    lang: initialLang,
    doc: initialDoc,
    projects: [],
    libraryItems: [],
    installedCommunityPacks: [],
    aiSettings: loadLocalAiSettings(),
    aiGeneratingCutId: null,
    aiGenerationStatus: null,
    reviewPinsVisible: true,
    reviewPinMode: false,
    reviewerNickname: loadReviewerNickname(),
    snapshots: [],
    cloudConfig: loadCloudConfig(),
    cloudSyncStatus: 'local',
    cloudProjects: [],
    pendingCloudOps: 0,
    past: [],
    future: [],
    mode: 'board',
    tool: 'select',
    overlayToolType: 'speech_bubble',
    tempPan: false,
    toolLock: false,
    leftRailOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : false,
    inspectorOpen: false,
    guideMode: 'none',
    onionSkin: false,
    sketchTool: { mode: 'pen', color: '#18181b', width: 4 },
    activeFormat: inferFormatFromDoc(initialDoc),
    preferredAiTarget: loadPreferredAiTarget(),
    focusCutId: null,
    showCanvasEdges: true,
    selectedCutId: null,
    canvasPositions: {},
    hydrated: false,
    saveStatus: 'saved',
    storageKind: 'indexeddb',
    boundFolderName: null,
    activeDocRev: null,
    optimizeRasterAssets: getOptimizeRasterPreference(),
    toast: null,
    confirmRequest: null,

    hydrate: async () => {
      clearPendingSaveTimer()
      const [initial, libraryItems, installedCommunityPacks] = await Promise.all([
        indexedDbWorkspace.loadInitialWorkspace(),
        projectLibraryStore.listAll(),
        communityHubStore.listInstalledPacks(),
      ])
      const { activeDoc, activeRevision, projects } = initial
      const targetDocIdForSnaps = activeDoc?.id ?? get().doc.id
      const [snapshots, offlineQueue] = await Promise.all([
        snapshotStore.listForDoc(targetDocIdForSnaps),
        defaultCloudSyncAdapter.getOfflineQueue().catch(() => []),
      ])
      void projectLibraryStore.hydrateItemAssetUrls(libraryItems)
      if (activeDoc) {
        const { doc: hydratedDoc, positions, migratedLegacy } = hydrateCanvasViewState(activeDoc)
        let finalRev = activeRevision?.rev ?? null
        rememberRev('indexeddb', hydratedDoc.id, finalRev)
        let finalProjects = projects
        if (migratedLegacy) {
          try {
            const res = await indexedDbWorkspace.saveProject(hydratedDoc, finalRev ?? undefined)
            if (res.status === 'saved') {
              finalRev = res.revision.rev
              finalProjects = res.projects
              rememberRev('indexeddb', hydratedDoc.id, finalRev)
            }
          } catch {
            // ignore best-effort legacy canvas position migration failure
          }
        }
        set({
          doc: hydratedDoc,
          projects: finalProjects,
          libraryItems,
          installedCommunityPacks,
          snapshots,
          pendingCloudOps: offlineQueue.length,
          past: [],
          future: [],
          activeFormat: inferFormatFromDoc(hydratedDoc),
          focusCutId: null,
          hydrated: true,
          saveStatus: 'saved',
          activeDocRev: finalRev,
          selectedCutId: hydratedDoc.cuts[0]?.id ?? null,
          canvasPositions: positions,
        })
      } else {
        const sample = get().doc
        const { doc: hydratedSample, positions } = hydrateCanvasViewState(sample)
        let savedProjects = projects
        let finalRev: string | null = null
        let sampleStored = false
        try {
          const res = await inSaveQueue(() => indexedDbWorkspace.saveProject(hydratedSample))
          if (res.status === 'saved') {
            savedProjects = res.projects
            finalRev = res.revision.rev
            sampleStored = true
            rememberRev('indexeddb', hydratedSample.id, finalRev)
          }
        } catch (err) {
          reportSaveFailure(err, 'indexeddb')
        }
        const userAlreadyEdited = get().doc !== sample
        if (userAlreadyEdited) {
          set({
            projects: savedProjects,
            libraryItems,
            installedCommunityPacks,
            snapshots,
            pendingCloudOps: offlineQueue.length,
            hydrated: true,
            activeDocRev: finalRev,
          })
        } else {
          set({
            doc: hydratedSample,
            projects: savedProjects,
            libraryItems,
            installedCommunityPacks,
            snapshots,
            pendingCloudOps: offlineQueue.length,
            activeFormat: inferFormatFromDoc(hydratedSample),
            focusCutId: null,
            hydrated: true,
            ...(saveTimer === null
              ? { saveStatus: sampleStored ? ('saved' as const) : ('error' as const) }
              : {}),
            activeDocRev: finalRev,
            selectedCutId: hydratedSample.cuts[0]?.id ?? null,
            canvasPositions: positions,
          })
        }
      }

      if (initial.unreadableProjects.length > 0) {
        get().showToast(
          t(get().lang, 'store.projectUnreadable', { title: initial.unreadableProjects[0] }),
          'error',
        )
      } else {
        warnAboutUnreadableAssets(initial.unreadableAssetCount)
      }
    },

    retrySave: () => {
      if (get().saveStatus !== 'error') return
      failedSaveAttempts = 0
      set({ saveStatus: 'saving' })
      enqueueSave(get().doc)
    },

    setOptimizeRasterAssets: (enabled) => {
      setOptimizeRasterPreference(enabled)
      set({ optimizeRasterAssets: enabled })
    },

    bindLocalFolder: async () => {
      try {
        const dirHandle = await pickLocalWorkspaceDirectory()
        if (!dirHandle) return false
        if (!(await settleOpenBoard())) return false

        const folderAdapter = new FileSystemWorkspaceAdapter(dirHandle, assetStore)
        const currentDoc = get().doc
        const init = await folderAdapter.openOrInitialize(currentDoc)
        const { doc: hydratedDoc, positions } = hydrateCanvasViewState(init.doc)
        if (saveTimer !== null) flushPendingSave()
        activeFolderAdapter = folderAdapter
        rememberRev('filesystem', hydratedDoc.id, init.revision.rev)

        set({
          doc: hydratedDoc,
          past: [],
          future: [],
          activeFormat: inferFormatFromDoc(hydratedDoc),
          focusCutId: null,
          saveStatus: 'saved',
          storageKind: 'filesystem',
          boundFolderName: folderAdapter.label,
          activeDocRev: init.revision.rev,
          selectedCutId: hydratedDoc.cuts[0]?.id ?? null,
          canvasPositions: positions,
        })

        get().showToast(
          init.mode === 'opened_existing'
            ? t(get().lang, 'storage.folderOpened', { folder: folderAdapter.label })
            : t(get().lang, 'storage.folderLinked', { folder: folderAdapter.label }),
        )
        return true
      } catch (err) {
        get().showToast(
          err instanceof UnreadableBoardFileError
            ? t(get().lang, 'storage.folderUnreadable', {
                folder: err.folder,
                file: FOLDER_BOARD_FILENAME,
              })
            : err instanceof Error
              ? err.message
              : t(get().lang, 'storage.folderBindError'),
          'error',
        )
        return false
      }
    },

    disconnectLocalFolder: () => {
      if (!activeFolderAdapter) return
      const prevName = activeFolderAdapter.label
      flushPendingSave()
      activeFolderAdapter = null
      set({
        storageKind: 'indexeddb',
        boundFolderName: null,
        activeDocRev: null,
      })
      persistSoon(get().doc)
      get().showToast(t(get().lang, 'storage.folderDisconnected', { folder: prevName }))
    },

    setLang: (lang) => {
      saveLang(lang)
      set({ lang })
    },
    toggleLang: () => {
      const idx = SUPPORTED_LANGS.findIndex((item) => item.code === get().lang)
      const next = SUPPORTED_LANGS[(idx + 1) % SUPPORTED_LANGS.length].code
      saveLang(next)
      set({ lang: next })
    },
    setMode: (mode) => set({ mode }),
    setTool: (tool) => set({ tool }),
    setOverlayToolType: (overlayToolType) => set({ overlayToolType }),
    setTempPan: (tempPan) => set({ tempPan }),
    setToolLock: (toolLock) => set({ toolLock }),
    setLeftRailOpen: (leftRailOpen) => set({ leftRailOpen }),
    setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
    setGuideMode: (guideMode) => set({ guideMode }),
    setOnionSkin: (onionSkin) => set({ onionSkin }),
    setSketchTool: (patch) => set({ sketchTool: { ...get().sketchTool, ...patch } }),

    setActiveFormat: (formatId, applyToCuts = false) => {
      const { doc } = get()
      if (applyToCuts) {
        const next = opApplyFormatToAllCuts(doc, formatId)
        commitDoc(next, { activeFormat: formatId })
        return
      }
      if (doc.activeFormat === formatId) {
        set({ activeFormat: formatId })
        return
      }
      const next = opUpdateStoryboardMeta(doc, { activeFormat: formatId })
      commitDoc(next, { activeFormat: formatId })
    },

    setPreferredAiTarget: (target) => {
      savePreferredAiTarget(target)
      set({ preferredAiTarget: target })
    },

    applyFormatToAllCuts: (formatId) => {
      const next = opApplyFormatToAllCuts(get().doc, formatId)
      commitDoc(next, { activeFormat: formatId })
    },

    setFocusCutId: (focusCutId) => set({ focusCutId }),
    setShowCanvasEdges: (showCanvasEdges) => set({ showCanvasEdges }),
    selectCut: (selectedCutId) => set({ selectedCutId }),

    selectAdjacentCut: (delta) => {
      const cuts = get().doc.cuts
      if (cuts.length === 0) return
      const currentIdx = cuts.findIndex((c) => c.id === get().selectedCutId)
      const nextIdx =
        currentIdx === -1
          ? 0
          : Math.max(0, Math.min(cuts.length - 1, currentIdx + delta))
      set({ selectedCutId: cuts[nextIdx]?.id ?? null })
    },

    insertStampToCut: (cutId, stampId) => {
      const { doc, sketchTool, activeFormat } = get()
      const cut = doc.cuts.find((c) => c.id === cutId)
      if (!cut) return
      const hasCustomRatio =
        cut.direction.aspectRatio !== undefined &&
        cut.direction.aspectRatio !== doc.defaultAspectRatio
      const effectiveRatio = hasCustomRatio
        ? cut.direction.aspectRatio
        : getFormatMeta(activeFormat).targetAspectRatio
      const viewBox =
        cut.visuals.sketch?.viewBox || getDefaultSketchViewBox(effectiveRatio)
      const addedStrokes = buildStampStrokes(stampId, viewBox, sketchTool.color)
      const nextSketch: CutSketch = {
        viewBox,
        strokes: [...(cut.visuals.sketch?.strokes ?? []), ...addedStrokes],
      }
      const next = opUpdateCutSketch(doc, cutId, nextSketch)
      commitDoc(next)
    },

    setCanvasPosition: (cutId, pos) => {
      const nextPositions: CanvasPositionMap = {
        ...get().canvasPositions,
        [cutId]: { x: Math.round(pos.x), y: Math.round(pos.y) },
      }
      const nextDoc = syncCanvasPositionsToDocument(get().doc, nextPositions, {
        touchTimestamp: true,
      })
      set({ doc: nextDoc, canvasPositions: nextPositions })
      persistSoon(nextDoc)
    },

    autoLayoutCanvas: () => {
      const { doc } = get()
      const nextPositions = buildAutoLayoutPositions(doc)
      const nextDoc = syncCanvasPositionsToDocument(doc, nextPositions, {
        touchTimestamp: true,
      })
      set({ doc: nextDoc, canvasPositions: nextPositions })
      persistSoon(nextDoc)
    },

    showToast: (message, tone = 'info') =>
      presentToast({ message, tone }, tone === 'error' ? ERROR_TOAST_MS : TOAST_MS),

    showUndoToast: (message) =>
      presentToast({ message, tone: 'info', undoFor: get().doc }, UNDO_TOAST_MS),

    clearToast: () => set({ toast: null }),

    askConfirm: (request) => {
      resolveConfirm?.(false)
      set({ confirmRequest: request })
      return new Promise((resolve) => {
        resolveConfirm = resolve
      })
    },

    answerConfirm: (accepted) => {
      set({ confirmRequest: null })
      resolveConfirm?.(accepted)
      resolveConfirm = null
    },

    undo: () => {
      const { past, future, doc, focusCutId, selectedCutId } = get()
      if (past.length === 0) return
      clearPendingSaveTimer()
      const previous = past[past.length - 1]
      const nextPast = past.slice(0, -1)
      const nextFocusCutId =
        focusCutId && previous.cuts.some((c) => c.id === focusCutId) ? focusCutId : null
      const nextSelectedCutId =
        selectedCutId && previous.cuts.some((c) => c.id === selectedCutId)
          ? selectedCutId
          : (previous.cuts[0]?.id ?? null)
      set({
        doc: previous,
        past: nextPast,
        future: [doc, ...future].slice(0, MAX_HISTORY),
        activeFormat: inferFormatFromDoc(previous),
        focusCutId: nextFocusCutId,
        selectedCutId: nextSelectedCutId,
        canvasPositions: extractCanvasPositions(previous),
      })
      persistSoon(previous)
    },

    redo: () => {
      const { past, future, doc, focusCutId, selectedCutId } = get()
      if (future.length === 0) return
      clearPendingSaveTimer()
      const next = future[0]
      const nextFuture = future.slice(1)
      const nextFocusCutId =
        focusCutId && next.cuts.some((c) => c.id === focusCutId) ? focusCutId : null
      const nextSelectedCutId =
        selectedCutId && next.cuts.some((c) => c.id === selectedCutId)
          ? selectedCutId
          : (next.cuts[0]?.id ?? null)
      set({
        doc: next,
        past: [...past, doc].slice(-MAX_HISTORY),
        future: nextFuture,
        activeFormat: inferFormatFromDoc(next),
        focusCutId: nextFocusCutId,
        selectedCutId: nextSelectedCutId,
        canvasPositions: extractCanvasPositions(next),
      })
      persistSoon(next)
    },

    setTitle: (title) => {
      const next = { ...get().doc, title, updatedAt: Date.now() }
      commitTyping('title', next)
    },

    updateDocMeta: (patch) => {
      const next = opUpdateStoryboardMeta(get().doc, patch)
      commitDoc(next, { activeFormat: inferFormatFromDoc(next) })
    },

    updateStyleBible: (patch) => {
      const next = opUpdateStyleBible(get().doc, patch)
      commitTyping(`styleBible:${Object.keys(patch).join()}`, next)
    },

    addCharacterAnchor: (anchor) => {
      const next = opAddCharacterAnchor(get().doc, anchor)
      commitDoc(next)
    },

    removeCharacterAnchor: (id) => {
      const next = opRemoveCharacterAnchor(get().doc, id)
      commitDoc(next)
    },

    createProject: async (presetKey, title, seriesOpts) => {
      if (!(await settleOpenBoard())) return false
      const baseDoc = createPresetDocument(presetKey, title, get().lang)
      const trimmedSeries = seriesOpts?.seriesTitle?.trim()
      const trimmedEp = seriesOpts?.episodeId?.trim()
      const nextDoc: StoryboardDocument = {
        ...baseDoc,
        ...(seriesOpts?.projectId ? { projectId: seriesOpts.projectId } : {}),
        ...(trimmedEp ? { episodeId: trimmedEp } : {}),
        ...(trimmedSeries
          ? { extras: { ...(baseDoc.extras ?? {}), seriesTitle: trimmedSeries } }
          : {}),
      }
      showStoredBoard(nextDoc, await storeOpeningBoard(nextDoc))
      return true
    },

    createEpisodeInSeries: async ({ projectId, seriesTitle, episodeId, title, presetKey }) => {
      if (!(await settleOpenBoard())) return false

      const currentDoc = get().doc
      let templateSource: StoryboardDocument | null =
        currentDoc.projectId === projectId ? currentDoc : null

      if (!templateSource) {
        const sameSeries = get().projects.find((p) => p.projectId === projectId)
        if (sameSeries) {
          const loaded = await indexedDbWorkspace.loadProject(sameSeries.id)
          templateSource = loaded?.doc ?? null
        }
      }

      const existingCount = get().projects.filter((p) => p.projectId === projectId).length
      const nextEpisodeLabel =
        episodeId?.trim() || `EP.${String(existingCount + 1).padStart(2, '0')}`
      const resolvedSeriesTitle =
        seriesTitle?.trim() ||
        (typeof templateSource?.extras?.seriesTitle === 'string'
          ? templateSource.extras.seriesTitle.trim()
          : '')
      const resolvedPreset: FrameieaPresetKey =
        presetKey ??
        (templateSource?.activeFormat === 'shorts'
          ? 'shorts'
          : templateSource?.activeFormat === 'film'
            ? 'film'
            : templateSource?.activeFormat === 'sns'
              ? 'sns'
              : templateSource?.activeFormat === 'animation'
                ? 'animation'
                : 'webtoon')
      const resolvedTitle =
        title?.trim() ||
        (resolvedSeriesTitle ? `${resolvedSeriesTitle} · ${nextEpisodeLabel}` : nextEpisodeLabel)

      const fresh = createPresetDocument(resolvedPreset, resolvedTitle, get().lang)
      const nextDoc: StoryboardDocument = {
        ...fresh,
        projectId,
        episodeId: nextEpisodeLabel,
        ...(templateSource?.activeFormat ? { activeFormat: templateSource.activeFormat } : {}),
        ...(templateSource?.styleBible
          ? { styleBible: { ...templateSource.styleBible } }
          : {}),
        ...(templateSource?.characterAnchors?.length
          ? { characterAnchors: templateSource.characterAnchors.map((a) => ({ ...a })) }
          : {}),
        ...(resolvedSeriesTitle
          ? { extras: { ...(fresh.extras ?? {}), seriesTitle: resolvedSeriesTitle } }
          : {}),
      }

      showStoredBoard(nextDoc, await storeOpeningBoard(nextDoc))
      return true
    },

    setSeriesMeta: (seriesTitle, episodeId) => {
      const prev = get().doc
      const trimmedSeries = seriesTitle.trim()
      const nextExtras = { ...(prev.extras ?? {}) }
      if (trimmedSeries) {
        nextExtras.seriesTitle = trimmedSeries
      } else {
        delete nextExtras.seriesTitle
      }
      const nextDoc: StoryboardDocument = {
        ...prev,
        ...(episodeId !== undefined
          ? episodeId.trim()
            ? { episodeId: episodeId.trim() }
            : { episodeId: undefined }
          : {}),
        ...(Object.keys(nextExtras).length > 0 ? { extras: nextExtras } : { extras: undefined }),
        updatedAt: Date.now(),
      }
      commitDoc(nextDoc)
    },

    addScene: (heading, cutIds) => {
      const { doc: next, sceneId } = opAddScene(get().doc, {
        heading,
        cutIds: cutIds ?? (get().selectedCutId ? [get().selectedCutId!] : []),
      })
      commitDoc(next)
      return sceneId
    },

    updateScene: (sceneId, patch) => {
      const next = opUpdateScene(get().doc, sceneId, patch)
      if ('heading' in patch) commitTyping(`scene:${sceneId}`, next)
      else commitDoc(next)
    },

    removeScene: (sceneId) => {
      const next = opRemoveScene(get().doc, sceneId)
      commitDoc(next)
    },

    assignCutToScene: (cutId, sceneId) => {
      const next = opAssignCutToScene(get().doc, cutId, sceneId)
      commitDoc(next)
    },

    setCutFormatOverride: (cutId, formatId, patch) => {
      const next = opSetCutFormatOverride(get().doc, cutId, formatId, patch)
      if ('cropZoom' in patch || 'durationMs' in patch) {
        commitTyping(`override:${cutId}:${formatId}:${Object.keys(patch).join()}`, next)
      } else {
        commitDoc(next)
      }
    },

    clearCutFormatOverride: (cutId, formatId) => {
      const next = opClearCutFormatOverride(get().doc, cutId, formatId)
      commitDoc(next)
    },

    toggleCutFormatHiddenOverlay: (cutId, formatId, overlayId) => {
      const next = opToggleCutFormatHiddenOverlay(get().doc, cutId, formatId, overlayId)
      commitDoc(next)
    },

    saveTakeToLibrary: async (cutId, candidateId, title) => {
      const { doc } = get()
      const cut = doc.cuts.find((c) => c.id === cutId)
      if (!cut) return false
      const cand = candidateId
        ? cut.visuals.candidates.find((c) => c.id === candidateId)
        : getActiveCutVisual(cut)
      if (!cand || !cand.url) return false

      let finalUri = cand.url
      let finalAssetId = cand.assetId
      if (cand.url.startsWith('data:')) {
        const res = await fetch(cand.url)
        const blob = await res.blob()
        const handle = await assetStore.putBlob(blob, {
          optimizeRaster: get().optimizeRasterAssets,
          label: title || cand.label,
        })
        finalUri = handle.asset.uri
        finalAssetId = handle.asset.id
      }

      const { items } = await projectLibraryStore.addItem({
        kind: 'visual',
        projectId: doc.projectId,
        title: title?.trim() || cand.label || `CUT ${String(cut.order + 1).padStart(2, '0')} Ref`,
        mediaKind: cand.kind,
        uri: finalUri,
        ...(finalAssetId ? { assetId: finalAssetId } : {}),
        ...(cand.promptUsed ? { promptUsed: cand.promptUsed } : {}),
        ...(cand.negativeUsed ? { negativeUsed: cand.negativeUsed } : {}),
        ...(cand.seed !== undefined ? { seed: cand.seed } : {}),
        ...(cand.adapterId ? { adapterId: cand.adapterId } : {}),
      })
      set({ libraryItems: items })
      return true
    },

    uploadVisualToLibrary: async (file, title) => {
      const { lang, doc, optimizeRasterAssets } = get()
      const { handle, kind } = await storeMediaFileToAsset(file, lang, {
        optimizeRaster: optimizeRasterAssets,
        label: title?.trim() || file.name,
        origin: 'human_upload',
      })
      const { items } = await projectLibraryStore.addItem({
        kind: 'visual',
        projectId: doc.projectId,
        title: title?.trim() || file.name.replace(/\.[^.]+$/, ''),
        mediaKind: kind,
        uri: handle.asset.uri,
        assetId: handle.asset.id,
      })
      set({ libraryItems: items })
      return true
    },

    saveAnchorToLibrary: async (anchor) => {
      const { doc } = get()
      const { items } = await projectLibraryStore.addItem({
        kind: 'character',
        projectId: doc.projectId,
        title: anchor.title,
        ref: { ...anchor },
      })
      set({ libraryItems: items })
      return true
    },

    saveStyleToLibrary: async (title) => {
      const { doc } = get()
      const sb = doc.styleBible
      if (!sb || !Object.values(sb).some((v) => typeof v === 'string' && v.trim())) {
        return false
      }
      const { items } = await projectLibraryStore.addItem({
        kind: 'style',
        projectId: doc.projectId,
        title: title?.trim() || sb.genre?.trim() || `${doc.title} Style`,
        styleBible: { ...sb },
      })
      set({ libraryItems: items })
      return true
    },

    saveSketchStampToLibrary: async (cutId, title) => {
      const { doc } = get()
      const cut = doc.cuts.find((c) => c.id === cutId)
      if (!cut || !cut.visuals.sketch || cut.visuals.sketch.strokes.length === 0) {
        return false
      }
      const { items } = await projectLibraryStore.addItem({
        kind: 'stamp',
        projectId: doc.projectId,
        title: title?.trim() || `CUT ${String(cut.order + 1).padStart(2, '0')} Stamp`,
        sketch: {
          viewBox: cut.visuals.sketch.viewBox,
          strokes: cut.visuals.sketch.strokes.map((s) => ({
            ...s,
            points: s.points.map((pt) => [...pt] as typeof pt),
          })),
        },
      })
      set({ libraryItems: items })
      return true
    },

    applyLibraryItem: (itemId, targetCutId) => {
      const { doc, libraryItems, selectedCutId } = get()
      const item = libraryItems.find((entry) => entry.id === itemId)
      if (!item) return false
      const cutId = targetCutId ?? selectedCutId ?? doc.cuts[0]?.id

      if (item.kind === 'style') {
        const next = opUpdateStyleBible(doc, item.styleBible)
        commitDoc(next)
        return true
      }

      if (item.kind === 'character') {
        let next = opAddCharacterAnchor(doc, { ...item.ref })
        if (cutId) {
          next = opAddCutRef(next, cutId, { ...item.ref })
        }
        commitDoc(next)
        return true
      }

      if (!cutId) return false

      if (item.kind === 'visual') {
        const existingAsset = item.assetId
          ? {
              id: item.assetId,
              kind: item.mediaKind,
              mime: item.mediaKind === 'video' ? 'video/mp4' : 'image/webp',
              uri: item.uri,
              label: item.title,
            }
          : undefined
        get().attachImage(cutId, item.uri, {
          kind: item.mediaKind,
          source: 'library',
          label: item.title,
          ...(item.assetId ? { assetId: item.assetId } : {}),
          ...(existingAsset ? { asset: existingAsset } : {}),
          ...(item.promptUsed ? { promptUsed: item.promptUsed } : {}),
          ...(item.negativeUsed ? { negativeUsed: item.negativeUsed } : {}),
          ...(item.seed !== undefined ? { seed: item.seed } : {}),
          ...(item.adapterId ? { adapterId: item.adapterId } : {}),
        })
        return true
      }

      if (item.kind === 'stamp') {
        const cut = doc.cuts.find((c) => c.id === cutId)
        if (!cut) return false
        const stampedStrokes = item.sketch.strokes.map((s) => ({
          ...s,
          id: makeStoryboardId('st'),
          points: s.points.map((pt) => [...pt] as typeof pt),
        }))
        const nextSketch: CutSketch = {
          viewBox: cut.visuals.sketch?.viewBox || item.sketch.viewBox,
          strokes: [...(cut.visuals.sketch?.strokes ?? []), ...stampedStrokes],
        }
        commitDoc(opUpdateCutSketch(doc, cutId, nextSketch))
        return true
      }

      return false
    },

    removeLibraryItem: async (itemId) => {
      const items = await projectLibraryStore.removeItem(itemId)
      set({ libraryItems: items })
    },

    switchProject: async (projectId) => {
      if (projectId === get().doc.id && !activeFolderAdapter) return
      if (!(await settleOpenBoard())) return
      const loaded = await indexedDbWorkspace.loadProject(projectId)
      if (!loaded) {
        get().showToast(t(get().lang, 'store.projectLoadError'), 'error')
        return
      }
      rememberRev('indexeddb', projectId, loaded.revision.rev)
      const { doc: hydratedDoc } = hydrateCanvasViewState(loaded.doc)
      showStoredBoard(hydratedDoc, await storeOpeningBoard(hydratedDoc))
      warnAboutUnreadableAssets(loaded.unreadableAssetCount)
    },

    deleteProject: async (projectId) => {
      const deletesOpenBoard = projectId === get().doc.id
      // Edits to any board that stays (including one in a linked folder) are stored first.
      if (deletesOpenBoard && !activeFolderAdapter) clearPendingSaveTimer()
      else flushPendingSave()

      let remaining: ProjectSummary[]
      try {
        remaining = await inSaveQueue(() =>
          indexedDbWorkspace.deleteProject(projectId, () =>
            deletesOpenBoard ? [] : [get().doc, ...get().past, ...get().future],
          ),
        )
      } catch {
        get().showToast(t(get().lang, 'store.projectDeleteError'), 'error')
        if (deletesOpenBoard) persistSoon(get().doc)
        return false
      }

      if (!deletesOpenBoard) {
        set({ projects: remaining })
        // Deleting may have freed the space an earlier save was missing.
        if (get().saveStatus === 'error') flushPendingSave()
        return true
      }

      for (const candidate of remaining) {
        const next = await indexedDbWorkspace.loadProject(candidate.id)
        if (!next) continue
        rememberRev('indexeddb', candidate.id, next.revision.rev)
        showStoredBoard(next.doc, {
          projects: remaining,
          rev: next.revision.rev,
          saveStatus: 'saved',
        })
        warnAboutUnreadableAssets(next.unreadableAssetCount)
        return true
      }
      clearPendingSaveTimer()
      const fresh = createSampleDocument(get().lang)
      showStoredBoard(fresh, await storeOpeningBoard(fresh))
      return true
    },

    replaceDocument: (doc) => {
      void hydrateDocumentAssetUrls(doc, assetStore)
      openReplacement(doc)
    },

    importDocument: async (incoming) => {
      if (!(await settleOpenBoard())) return { status: 'blocked' }

      // Keep the ID of a board we already have only if that overwrites nothing.
      let existing: { title: string; same: boolean } | null = null
      try {
        const comparable = (
          await extractInlineAssetsFromDocument(incoming, assetStore, { optimizeRaster: false })
        ).doc
        const storedJson = await indexedDbWorkspace.readStoredJson(incoming.id)
        if (storedJson !== null) {
          const stored = parseStoryboardDocument(storedJson)
          existing = stored.ok
            ? { title: stored.doc.title, same: hasSameContent(stored.doc, comparable) }
            : { title: incoming.title, same: false }
        }
        // A linked folder's board may be newer than the browser copy, or exist only there.
        if (activeFolderAdapter && get().doc.id === incoming.id && existing?.same !== false) {
          existing = { title: get().doc.title, same: hasSameContent(get().doc, comparable) }
        }
      } catch {
        existing = { title: incoming.title, same: false }
      }

      if (!existing || existing.same) {
        get().replaceDocument(incoming)
        return { status: 'opened', title: incoming.title }
      }

      const title =
        existing.title === incoming.title
          ? t(get().lang, 'store.importedCopyTitle', {
              title: incoming.title,
              time: formatConflictTimestamp(),
            })
          : incoming.title
      get().replaceDocument({
        ...incoming,
        id: makeStoryboardId('sb'),
        title,
        updatedAt: Date.now(),
      })
      return { status: 'copied', title }
    },

    restoreBackup: async (file) => {
      const copyTitle = (title: string) =>
        t(get().lang, 'store.importedCopyTitle', { title, time: formatConflictTimestamp() })
      const result = await inSaveQueue(() => restoreWorkspaceBackup(file, copyTitle))
      const [projects, libraryItems] = await Promise.all([
        indexedDbWorkspace.listProjects(),
        projectLibraryStore.listAll(),
      ])
      void projectLibraryStore.hydrateItemAssetUrls(libraryItems)
      set({ projects, libraryItems })
      void get().refreshSnapshots()
      return result
    },

    resetSample: () => openReplacement(createSampleDocument(get().lang)),

    loadFormatStarter: (formatId) => {
      const { doc, lang } = get()
      const meta = getFormatMeta(formatId)
      const starterCuts = createFormatStarterCuts(formatId, lang)
      const nextDoc: StoryboardDocument = {
        ...doc,
        activeFormat: meta.id,
        preset: meta.preset,
        fps: meta.defaultFps,
        defaultAspectRatio: meta.targetAspectRatio,
        defaultGutterPx: meta.defaultGutterPx,
        cuts: reindexCuts(starterCuts),
        updatedAt: Date.now(),
      }
      commitDoc(nextDoc, {
        activeFormat: meta.id,
        focusCutId: null,
        selectedCutId: starterCuts[0]?.id ?? null,
      })
    },

    addCut: () => {
      const next = opAddCut(get().doc)
      const added = next.cuts[next.cuts.length - 1]
      commitDoc(next, { selectedCutId: added?.id ?? null })
    },

    insertCutAt: (index) => {
      const next = opInsertCutAt(get().doc, index)
      const inserted = next.cuts[Math.max(0, Math.min(index, next.cuts.length - 1))]
      commitDoc(next, { selectedCutId: inserted?.id ?? null })
    },

    duplicateCut: (cutId) => {
      const next = opDuplicateCut(get().doc, cutId)
      const origIdx = get().doc.cuts.findIndex((c) => c.id === cutId)
      const dup = next.cuts[origIdx + 1]
      commitDoc(next, { selectedCutId: dup?.id ?? null })
    },

    splitCut: (cutId) => {
      const { doc, newCutId } = opSplitCut(get().doc, cutId)
      if (!newCutId) return
      commitDoc(doc, { selectedCutId: newCutId })
    },

    mergeWithNextCut: (cutId) => {
      const { doc, merged } = opMergeWithNextCut(get().doc, cutId)
      if (!merged) return
      const nextFocusCutId =
        get().focusCutId && doc.cuts.some((c) => c.id === get().focusCutId)
          ? get().focusCutId
          : null
      commitDoc(doc, { selectedCutId: cutId, focusCutId: nextFocusCutId })
    },

    removeCut: (cutId) => {
      const { focusCutId, selectedCutId } = get()
      const { doc: next } = opRemoveCut(get().doc, cutId)
      const removedIdx = get().doc.cuts.findIndex((c) => c.id === cutId)
      const nextSelectedCutId =
        selectedCutId === cutId
          ? (next.cuts[Math.min(removedIdx, next.cuts.length - 1)]?.id ?? null)
          : selectedCutId
      const nextFocusCutId = focusCutId === cutId ? null : focusCutId
      commitDoc(next, {
        selectedCutId: nextSelectedCutId,
        focusCutId: nextFocusCutId,
      })
      if (removedIdx !== -1) {
        const num = String(removedIdx + 1).padStart(2, '0')
        get().showUndoToast(t(get().lang, 'store.cutDeleted', { num }))
      }
    },

    reorderCuts: (fromIndex, toIndex) => {
      const next = opReorderCuts(get().doc, fromIndex, toIndex)
      commitDoc(next)
    },

    appendImportedCuts: (cuts, replaceExisting, scenes = []) => {
      if (cuts.length === 0) return
      const prev = get().doc
      const nextCuts = replaceExisting ? reindexCuts(cuts) : reindexCuts([...prev.cuts, ...cuts])
      const next: StoryboardDocument = {
        ...prev,
        ...(scenes.length > 0
          ? { scenes: replaceExisting ? scenes : [...(prev.scenes ?? []), ...scenes] }
          : {}),
        cuts: nextCuts,
        updatedAt: Date.now(),
      }
      commitDoc(next, {
        selectedCutId: cuts[0]?.id ?? nextCuts[0]?.id ?? null,
        ...(replaceExisting ? { focusCutId: null } : {}),
      })
    },

    updateNarrative: (cutId, patch) => {
      const next = opUpdateCutNarrative(get().doc, cutId, patch)
      if ('act' in patch) commitDoc(next)
      else commitTyping(`narrative:${cutId}:${Object.keys(patch).join()}`, next)
    },

    updateDirection: (cutId, patch) => {
      const next = opUpdateCutDirection(get().doc, cutId, patch)
      if ('gutterAfterPx' in patch || 'durationMs' in patch) {
        commitTyping(`direction:${cutId}:${Object.keys(patch).join()}`, next)
      } else {
        commitDoc(next)
      }
    },

    autoTimeCuts: (opts) => {
      const { doc, activeFormat } = get()
      const res = opAutoTimeCuts(doc, getFormatMeta(activeFormat).defaultDurationMs, {
        formatId: activeFormat,
        ...opts,
      })
      if (res.changedCount > 0) commitDoc(res.doc)
      return res
    },

    updateExternalBrief: (cutId, brief) => {
      const next = opUpdateCutExternalBrief(get().doc, cutId, brief)
      commitTyping(`brief:${cutId}`, next)
    },

    addCutRef: (cutId, ref) => {
      const next = opAddCutRef(get().doc, cutId, ref)
      commitDoc(next)
    },

    removeCutRef: (cutId, refId) => {
      const next = opRemoveCutRef(get().doc, cutId, refId)
      commitDoc(next)
    },

    updateSketch: (cutId, sketch) => {
      const next = opUpdateCutSketch(get().doc, cutId, sketch)
      commitDoc(next)
    },

    addOverlay: (cutId, overlay) => {
      const { doc: next } = opAddCutOverlay(get().doc, cutId, overlay)
      commitDoc(next)
    },

    updateOverlay: (cutId, overlayId, patch) => {
      const next = opUpdateCutOverlay(get().doc, cutId, overlayId, patch)
      commitDoc(next)
    },

    removeOverlay: (cutId, overlayId) => {
      const next = opRemoveCutOverlay(get().doc, cutId, overlayId)
      commitDoc(next)
    },

    attachImage: (cutId, url, meta) => {
      let baseDoc = get().doc
      if (meta?.asset) {
        baseDoc = opUpsertDocumentAsset(baseDoc, meta.asset)
      }
      const { doc: next } = opAddVisualCandidate(baseDoc, cutId, {
        kind: meta?.kind ?? 'image',
        url,
        ...(meta?.assetId ?? meta?.asset?.id ? { assetId: meta?.assetId ?? meta?.asset?.id } : {}),
        source: meta?.source ?? 'upload',
        createdAt: Date.now(),
        ...(meta?.promptUsed ? { promptUsed: meta.promptUsed } : {}),
        ...(meta?.negativeUsed ? { negativeUsed: meta.negativeUsed } : {}),
        ...(meta?.seed !== undefined ? { seed: meta.seed } : {}),
        ...(meta?.adapterId ? { adapterId: meta.adapterId } : {}),
        ...(meta?.label ? { label: meta.label } : {}),
        ...(meta?.provenance ? { provenance: meta.provenance } : {}),
      })
      commitDoc(next)
    },

    attachImageFile: async (cutId, file, meta) => {
      const { lang, optimizeRasterAssets } = get()
      const { handle, kind } = await storeMediaFileToAsset(file, lang, {
        optimizeRaster: optimizeRasterAssets,
        label: meta?.label ?? file.name,
        origin: meta?.provenance?.origin ?? 'human_upload',
      })
      const resolvedKind = meta?.kind ?? kind
      const assetWithProvenance: AufAsset = {
        ...handle.asset,
        ...(meta?.provenance ? { provenance: meta.provenance } : {}),
      }
      get().attachImage(cutId, assetWithProvenance.uri, {
        ...meta,
        kind: resolvedKind,
        assetId: assetWithProvenance.id,
        asset: assetWithProvenance,
      })
      return resolvedKind
    },

    attachAudioFile: async (role, file, options) => {
      const { lang, doc } = get()
      const handle = await storeAudioFileToAsset(file, lang)
      const durationMs = handle.asset.durationMs ?? 5000
      const { doc: next } = opAddAudioClip(
        doc,
        role,
        {
          name: file.name,
          assetId: handle.asset.id,
          uri: handle.asset.uri,
          ...(options?.cutId ? { cutId: options.cutId } : {}),
          startMs: options?.startMs ?? 0,
          durationMs,
        },
        {
          asset: handle.asset,
          replaceTrackClips: options?.replaceTrackClips ?? role === 'music',
          trackName: options?.trackName,
        },
      )
      commitDoc(next)
    },

    removeAudioClip: (clipId) => {
      const next = opRemoveAudioClip(get().doc, clipId)
      commitDoc(next)
    },

    toggleAudioTrackMute: (trackId) => {
      const next = opToggleAudioTrackMute(get().doc, trackId)
      commitDoc(next)
    },

    updateAudioClipGain: (clipId, gainDb) => {
      const next = opUpdateAudioClipGain(get().doc, clipId, gainDb)
      commitDoc(next)
    },

    setActiveCandidate: (cutId, candidateId) => {
      const next = opSetActiveVisualCandidate(get().doc, cutId, candidateId)
      commitDoc(next)
    },

    removeCandidate: (cutId, candidateId) => {
      const { doc: removed } = opRemoveVisualCandidate(get().doc, cutId, candidateId)
      commitDoc(opPruneUnusedDocumentAssets(removed))
    },

    toggleWebtoonBg: () => {
      const doc = get().doc
      const nextBg = doc.webtoonBackground === 'dark' ? 'white' : 'dark'
      const next = { ...doc, webtoonBackground: nextBg as 'white' | 'dark', updatedAt: Date.now() }
      commitDoc(next)
    },

    updateAiSettings: (patch) => {
      const prev = get().aiSettings
      const merged: LocalAiSettings = {
        activeProvider: patch.activeProvider ?? prev.activeProvider,
        gemini: patch.gemini ? { ...prev.gemini, ...patch.gemini } : prev.gemini,
        openai: patch.openai ? { ...prev.openai, ...patch.openai } : prev.openai,
        fal: patch.fal ? { ...prev.fal, ...patch.fal } : prev.fal,
        customOpenAi: patch.customOpenAi
          ? { ...prev.customOpenAi, ...patch.customOpenAi }
          : prev.customOpenAi,
        comfyui: patch.comfyui ? { ...prev.comfyui, ...patch.comfyui } : prev.comfyui,
      }
      const saved = saveLocalAiSettings(merged)
      set({ aiSettings: saved })
    },

    clearAllAiKeys: () => {
      const cleared = clearLocalAiKeys(get().aiSettings)
      set({ aiSettings: cleared })
    },

    generateCutTakeWithAi: async (cutId, options) => {
      const { doc, activeFormat, aiSettings, optimizeRasterAssets, lang } = get()
      const provider = options?.provider ?? aiSettings.activeProvider
      const request = buildGenerationRequestForCut(doc, cutId, {
        formatId: activeFormat,
        seed: options?.seed,
        customPromptOverride: options?.customPromptOverride,
      })
      if (!request) return false

      set({
        aiGeneratingCutId: cutId,
        aiGenerationStatus: t(lang, 'ai.statusGenerating'),
      })

      try {
        const onProgress = (p: { message: string }) => {
          set({ aiGenerationStatus: p.message })
        }

        const result =
          provider === 'gemini_image'
            ? await generateWithGeminiByok(request, aiSettings.gemini, { onProgress })
            : provider === 'openai_image'
              ? await generateWithOpenAiCompatibleByok(
                  request,
                  aiSettings.openai,
                  'openai_image',
                  { onProgress },
                )
              : provider === 'custom_openai'
                ? await generateWithOpenAiCompatibleByok(
                    request,
                    aiSettings.customOpenAi,
                    'custom_openai',
                    { onProgress },
                  )
                : provider === 'fal_media'
                  ? await generateWithFalByok(request, aiSettings.fal, { onProgress })
                  : await generateCutViaComfyUI(doc, request, aiSettings.comfyui, { onProgress })

        const handle = await assetStore.putBlob(result.blob, {
          optimizeRaster: result.kind === 'image' ? optimizeRasterAssets : false,
          label: result.label,
          origin: 'ai_generated',
        })
        const assetWithProvenance: AufAsset = {
          ...handle.asset,
          provenance: result.provenance,
        }

        get().attachImage(cutId, assetWithProvenance.uri, {
          kind: result.kind,
          assetId: assetWithProvenance.id,
          asset: assetWithProvenance,
          source: result.source,
          promptUsed: result.promptUsed,
          negativeUsed: result.negativeUsed,
          seed: result.seed,
          adapterId: result.adapterId,
          label: result.label,
          provenance: result.provenance,
        })
        get().showToast(t(lang, 'ai.generatedToast', { label: result.label }))
        return true
      } catch (err) {
        const msg = err instanceof Error ? err.message : t(lang, 'ai.generateFailed')
        get().showToast(msg, 'error')
        return false
      } finally {
        set({ aiGeneratingCutId: null, aiGenerationStatus: null })
      }
    },

    installCommunityPack: async (pack) => {
      const packs = await communityHubStore.installPack(pack)
      set({ installedCommunityPacks: packs })
    },

    uninstallCommunityPack: async (packId) => {
      const packs = await communityHubStore.uninstallPack(packId)
      set({ installedCommunityPacks: packs })
    },

    installCommunityPackFromUrl: async (url) => {
      const { pack, packs } = await communityHubStore.installFromUrl(url)
      set({ installedCommunityPacks: packs })
      return pack
    },

    installCommunityPackFromJson: async (rawJson) => {
      const { pack, packs } = await communityHubStore.installFromJson(rawJson)
      set({ installedCommunityPacks: packs })
      return pack
    },

    insertCommunityStampToCut: (cutId, stamp) => {
      const { doc, activeFormat, sketchTool } = get()
      const cut = doc.cuts.find((c) => c.id === cutId)
      if (!cut) return
      const effectiveRatio =
        cut.direction.aspectRatio ?? getFormatMeta(activeFormat).targetAspectRatio
      const viewBox =
        cut.visuals.sketch?.viewBox || getDefaultSketchViewBox(effectiveRatio)
      const addedStrokes = scaleStampStrokesToViewBox(
        stamp.strokes,
        stamp.viewBox,
        viewBox,
        sketchTool.color,
      )
      const nextSketch: CutSketch = {
        viewBox,
        strokes: [...(cut.visuals.sketch?.strokes ?? []), ...addedStrokes],
      }
      const next = opUpdateCutSketch(doc, cutId, nextSketch)
      commitDoc(next)
    },

    loadCommunityTemplate: (template) => {
      const nextDoc = instantiateCommunityTemplate(template)
      get().replaceDocument(nextDoc)
    },

    setReviewPinsVisible: (visible) => set({ reviewPinsVisible: visible }),

    setReviewPinMode: (active) =>
      set((state) => ({
        reviewPinMode: active,
        ...(active ? { reviewPinsVisible: true, tool: 'select' as const } : { tool: state.tool }),
      })),

    setReviewerNickname: (name) => {
      saveReviewerNickname(name)
      set({ reviewerNickname: name })
    },

    setBoardPrivacyMode: (mode) => {
      const next = opSetBoardPrivacyMode(get().doc, mode)
      commitDoc(next)
    },

    addReviewComment: (cutId, x, y, text, author) => {
      const resolvedAuthor =
        author?.trim() ||
        get().reviewerNickname.trim() ||
        get().cloudConfig.session?.displayName ||
        'Guest Reviewer'
      const { doc: next, commentId } = opAddReviewComment(get().doc, {
        cutId,
        x,
        y,
        author: resolvedAuthor,
        text,
      })
      if (commentId) {
        commitDoc(next)
      }
      return commentId
    },

    replyReviewComment: (commentId, text, author) => {
      const resolvedAuthor =
        author?.trim() ||
        get().reviewerNickname.trim() ||
        get().cloudConfig.session?.displayName ||
        'Guest Reviewer'
      const next = opReplyReviewComment(get().doc, commentId, resolvedAuthor, text)
      commitDoc(next)
    },

    toggleResolveReviewComment: (commentId) => {
      const next = opToggleResolveReviewComment(get().doc, commentId)
      commitDoc(next)
    },

    removeReviewComment: (commentId) => {
      const next = opRemoveReviewComment(get().doc, commentId)
      commitDoc(next)
    },

    refreshSnapshots: async (docId) => {
      const id = docId ?? get().doc.id
      const snapshots = await snapshotStore.listForDoc(id)
      set({ snapshots })
    },

    createSnapshot: async (label, note) => {
      const { doc, reviewerNickname, cloudConfig } = get()
      const author =
        reviewerNickname.trim() || cloudConfig.session?.displayName || undefined
      const { snapshot, docSnapshots } = await snapshotStore.saveSnapshot(doc, label, {
        note,
        author,
      })
      set({ snapshots: docSnapshots })
      return snapshot
    },

    restoreSnapshot: (snapshotId) => {
      const snap = get().snapshots.find((s) => s.id === snapshotId)
      if (!snap) return false
      const restored: StoryboardDocument = {
        ...(JSON.parse(JSON.stringify(snap.doc)) as StoryboardDocument),
        updatedAt: Date.now(),
      }
      commitDoc(restored, {
        activeFormat: inferFormatFromDoc(restored),
        selectedCutId: restored.cuts[0]?.id ?? null,
        canvasPositions: extractCanvasPositions(restored),
      })
      return true
    },

    deleteSnapshot: async (snapshotId) => {
      const docSnapshots = await snapshotStore.deleteSnapshot(get().doc.id, snapshotId)
      set({ snapshots: docSnapshots })
    },

    updateCloudConfig: (patch) => {
      const next = saveCloudConfig({
        ...get().cloudConfig,
        ...patch,
      })
      defaultCloudSyncAdapter.setConfig(next)
      set({ cloudConfig: next })
    },

    regenerateVaultKey: async () => {
      const { keyBase64Url } = await generateE2eeKey()
      const next = saveCloudConfig({
        ...get().cloudConfig,
        vaultKeyBase64Url: keyBase64Url,
      })
      defaultCloudSyncAdapter.setConfig(next)
      set({ cloudConfig: next })
      return keyBase64Url
    },

    signInCloud: async (provider, opts) => {
      const session = await progressiveAuthAdapter.signIn(provider, opts)
      const latestConfig = defaultCloudSyncAdapter.getConfig()
      const cloudProjects = await defaultCloudSyncAdapter.listProjects().catch(() => [])
      set({
        cloudConfig: { ...latestConfig, session },
        cloudProjects,
        cloudSyncStatus: 'synced',
      })
    },

    signOutCloud: async () => {
      await progressiveAuthAdapter.signOut()
      set({
        cloudConfig: defaultCloudSyncAdapter.getConfig(),
        cloudSyncStatus: 'local',
      })
    },

    refreshCloudProjects: async () => {
      const cloudProjects = await defaultCloudSyncAdapter.listProjects().catch(() => [])
      const queue = await defaultCloudSyncAdapter.getOfflineQueue().catch(() => [])
      set({ cloudProjects, pendingCloudOps: queue.length })
    },

    syncActiveBoardToCloud: async () => {
      const { doc } = get()
      let cfg = get().cloudConfig
      if (!cfg.vaultKeyBase64Url) {
        cfg = await ensureVaultKey(cfg)
        defaultCloudSyncAdapter.setConfig(cfg)
        set({ cloudConfig: cfg })
      }
      set({ cloudSyncStatus: 'syncing' })
      try {
        const res = await defaultCloudSyncAdapter.saveProject(doc)
        const queue = await defaultCloudSyncAdapter.getOfflineQueue().catch(() => [])
        const missing = res.status === 'saved' ? (res.missingAssetCount ?? 0) : 0
        set({
          cloudProjects: res.projects,
          pendingCloudOps: queue.length,
          cloudSyncStatus: missing > 0 ? 'error' : 'synced',
        })
        if (missing > 0) {
          get().showToast(t(get().lang, 'cloud.assetsMissing', { count: missing }), 'error')
          return 'partial'
        }
        return res.status
      } catch (err) {
        const queue = await defaultCloudSyncAdapter.getOfflineQueue().catch(() => [])
        if (err instanceof CloudSyncError && err.code === 'offline') {
          set({ pendingCloudOps: queue.length, cloudSyncStatus: 'offline_queued' })
          return 'queued'
        }
        set({ pendingCloudOps: queue.length, cloudSyncStatus: 'error' })
        get().showToast(describeCloudError(err, get().lang), 'error')
        return 'error'
      }
    },

    migrateLocalProjectsToCloud: async (projectIds) => {
      set({ cloudSyncStatus: 'syncing' })
      try {
        const summary = await progressiveAuthAdapter.migrateLocalProjects(projectIds ?? [])
        const cloudProjects = await defaultCloudSyncAdapter.listProjects().catch(() => [])
        const queue = await defaultCloudSyncAdapter.getOfflineQueue().catch(() => [])
        const incomplete = summary.failed + summary.skipped + summary.missingAssets > 0
        set({
          cloudProjects,
          pendingCloudOps: queue.length,
          cloudSyncStatus: incomplete ? 'error' : summary.queued > 0 ? 'offline_queued' : 'synced',
        })
        return summary
      } catch (err) {
        set({ cloudSyncStatus: 'error' })
        throw new Error(describeCloudError(err, get().lang))
      }
    },

    flushCloudQueue: async () => {
      const result = await defaultCloudSyncAdapter.flushOfflineQueue()
      const cloudProjects = await defaultCloudSyncAdapter.listProjects().catch(() => [])
      set({ cloudProjects, pendingCloudOps: result.remaining })
      if (result.failed > 0 || result.missingAssets > 0) {
        set({ cloudSyncStatus: 'error' })
        get().showToast(
          result.failed > 0
            ? t(get().lang, 'cloud.queueFailedToast', { count: result.failed })
            : t(get().lang, 'cloud.assetsMissing', { count: result.missingAssets }),
          'error',
        )
      } else if (result.remaining > 0) {
        set({ cloudSyncStatus: 'offline_queued' })
      } else if (result.flushed > 0) {
        set({ cloudSyncStatus: 'synced' })
      }
    },
  }
})
