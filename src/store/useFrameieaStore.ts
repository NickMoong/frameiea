import { create } from 'zustand'
import {
  deleteProjectById,
  isQuotaExceededError,
  loadInitialWorkspace,
  loadProjectById,
  saveProject,
  type ProjectSummary,
} from '@/adapters/browserStorage'
import type { CellRef } from '@/core/cellRefs'
import { getFormatMeta, inferFormatFromDoc } from '@/core/formats'
import {
  opAddCharacterAnchor,
  opAddCut,
  opAddCutOverlay,
  opAddCutRef,
  opAddVisualCandidate,
  opApplyFormatToAllCuts,
  opDuplicateCut,
  opInsertCutAt,
  opMergeWithNextCut,
  opRemoveCharacterAnchor,
  opRemoveCut,
  opRemoveCutOverlay,
  opRemoveCutRef,
  opRemoveVisualCandidate,
  opReorderCuts,
  opSetActiveVisualCandidate,
  opSplitCut,
  opUpdateCutDirection,
  opUpdateCutExternalBrief,
  opUpdateCutNarrative,
  opUpdateCutOverlay,
  opUpdateCutSketch,
  opUpdateStoryboardMeta,
  opUpdateStyleBible,
} from '@/core/ops'
import {
  createFormatStarterCuts,
  createPresetDocument,
  type FrameieaPresetKey,
} from '@/core/presets'
import { createEmptyCut, createEmptyStoryboard, makeStoryboardId, reindexCuts } from '@/core/schema'
import { getDefaultSketchViewBox } from '@/core/sketchSvg'
import { buildStampStrokes, type StoryStampId } from '@/core/stamps'
import { SUPPORTED_LANGS, getInitialLang, saveLang, t, type Lang } from '@/i18n'
import type {
  CutOverlay,
  CutOverlayType,
  CutSketch,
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
}

function createSampleDocument(lang: Lang = 'en'): StoryboardDocument {
  const isKo = lang === 'ko'
  const base = createEmptyStoryboard('local-demo', {
    title: isKo ? 'Frameiea 샘플 콘티' : 'Frameiea Sample Storyboard',
    preset: 'webtoon',
    defaultAspectRatio: 'webtoon',
    defaultGutterPx: 56,
    activeFormat: 'webtoon',
  })
  const cuts = [
    createEmptyCut(0, {
      direction: { shotSize: 'EWS', cameraAngle: 'High' },
      narrative: {
        act: 'intro',
        action: isKo
          ? '비 내리는 네온 골목길, 검은 우산을 쓴 주인공이 멈춰 선다.'
          : 'Rain-soaked neon alley at night; a figure under a black umbrella stops.',
        dialogue: isKo ? '결국 여기까지 왔네.' : 'So it really came to this.',
        narration: '',
        sfx: isKo ? '쏴아아—' : 'Shhh—',
        caption: '',
      },
      visuals: {
        candidates: [],
        overlays: [
          {
            id: makeStoryboardId('ov'),
            type: 'speech_bubble',
            x: 68,
            y: 24,
            text: isKo ? '결국 여기까지\n왔네.' : 'So it really\ncame to this.',
          },
        ],
      },
    }),
    createEmptyCut(1, {
      direction: { shotSize: 'CU', cameraAngle: 'Eye' },
      narrative: {
        act: 'tension',
        action: isKo
          ? '우산 아래로 드러나는 날카로운 눈빛.'
          : 'Sharp eyes emerge from beneath the umbrella rim.',
        dialogue: isKo ? '이번엔 놓치지 않아.' : 'Not letting go this time.',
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
            x: 32,
            y: 74,
            text: isKo ? '이번엔 놓치지 않아.' : 'Not letting go\nthis time.',
          },
        ],
      },
    }),
    createEmptyCut(2, {
      direction: { shotSize: 'MS', cameraAngle: 'Low' },
      narrative: {
        act: 'climax',
        action: isKo
          ? '골목 끝 셔터가 열리며 붉은 빛이 새어 나온다.'
          : 'A steel shutter at the end of the alley rises, spilling crimson light.',
        dialogue: '',
        narration: isKo
          ? '그 문 너머에 모든 답이 있었다.'
          : 'Beyond that door lay every answer.',
        sfx: isKo ? '끼이익—' : 'Creeeak—',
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
            text: isKo
              ? '그 문 너머에 모든 답이 있었다.'
              : 'Beyond that door lay every answer.',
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
  focusCutId: string | null
  showCanvasEdges: boolean
  selectedCutId: string | null
  canvasPositions: Record<string, { x: number; y: number }>
  hydrated: boolean
  saveStatus: 'saved' | 'saving'
  toast: ToastMessage | null
  hydrate: () => Promise<void>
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
  applyFormatToAllCuts: (formatId: FrameieaFormatId) => void
  setFocusCutId: (cutId: string | null) => void
  setShowCanvasEdges: (show: boolean) => void
  selectCut: (cutId: string | null) => void
  selectAdjacentCut: (delta: -1 | 1) => void
  insertStampToCut: (cutId: string, stampId: StoryStampId) => void
  setCanvasPosition: (cutId: string, pos: { x: number; y: number }) => void
  autoLayoutCanvas: () => void
  showToast: (message: string, tone?: 'info' | 'error') => void
  clearToast: () => void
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
  createProject: (presetKey: FrameieaPresetKey, title?: string) => Promise<void>
  switchProject: (projectId: string) => Promise<void>
  deleteProject: (projectId: string) => Promise<void>
  replaceDocument: (doc: StoryboardDocument) => void
  resetSample: () => void
  loadFormatStarter: (formatId: FrameieaFormatId) => void
  addCut: () => void
  insertCutAt: (index: number) => void
  duplicateCut: (cutId: string) => void
  splitCut: (cutId: string) => void
  mergeWithNextCut: (cutId: string) => void
  removeCut: (cutId: string) => void
  reorderCuts: (fromIndex: number, toIndex: number) => void
  appendImportedCuts: (cuts: StoryboardCut[], replaceExisting: boolean) => void
  updateNarrative: (cutId: string, patch: Partial<StoryboardCutNarrative>) => void
  updateDirection: (cutId: string, patch: Partial<StoryboardCutDirection>) => void
  updateExternalBrief: (cutId: string, brief: string) => void
  addCutRef: (cutId: string, ref: CellRef) => void
  removeCutRef: (cutId: string, refId: string) => void
  updateSketch: (cutId: string, sketch: CutSketch) => void
  addOverlay: (cutId: string, overlay: Omit<CutOverlay, 'id'>) => void
  updateOverlay: (cutId: string, overlayId: string, patch: Partial<CutOverlay>) => void
  removeOverlay: (cutId: string, overlayId: string) => void
  attachImage: (cutId: string, url: string) => void
  setActiveCandidate: (cutId: string, candidateId: string) => void
  removeCandidate: (cutId: string, candidateId: string) => void
  toggleWebtoonBg: () => void
}

const MAX_HISTORY = 40
let saveTimer: ReturnType<typeof setTimeout> | null = null
let toastTimer: ReturnType<typeof setTimeout> | null = null

function clearPendingSaveTimer(): void {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
}

function loadCanvasPositions(docId: string): Record<string, { x: number; y: number }> {
  try {
    const raw = localStorage.getItem(`frameiea_canvas_pos_${docId}`)
    return raw ? (JSON.parse(raw) as Record<string, { x: number; y: number }>) : {}
  } catch {
    return {}
  }
}

function saveCanvasPositions(docId: string, positions: Record<string, { x: number; y: number }>) {
  try {
    localStorage.setItem(`frameiea_canvas_pos_${docId}`, JSON.stringify(positions))
  } catch {
    // ignore storage quota errors
  }
}

export const useFrameieaStore = create<FrameieaState>((set, get) => {
  const persistSoon = (doc: StoryboardDocument) => {
    set({ saveStatus: 'saving' })
    clearPendingSaveTimer()
    saveTimer = setTimeout(() => {
      saveTimer = null
      void saveProject(doc)
        .then((projects) => {
          set((state) => ({
            projects,
            ...(state.doc.id === doc.id ? { saveStatus: 'saved' as const } : {}),
          }))
        })
        .catch((err) => {
          if (isQuotaExceededError(err)) {
            get().showToast(t(get().lang, 'storage.quotaExceeded'), 'error')
          }
          set({ saveStatus: 'saved' })
        })
    }, 250)
  }

  const commitDoc = (next: StoryboardDocument, extra?: Partial<FrameieaState>) => {
    const prev = get().doc
    if (next === prev) return
    const nextPast = [...get().past, prev].slice(-MAX_HISTORY)
    set({ doc: next, past: nextPast, future: [], ...extra })
    persistSoon(next)
  }

  const initialLang = getInitialLang()
  saveLang(initialLang)
  const initialDoc = createSampleDocument(initialLang)

  return {
    lang: initialLang,
    doc: initialDoc,
    projects: [],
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
    focusCutId: null,
    showCanvasEdges: true,
    selectedCutId: null,
    canvasPositions: {},
    hydrated: false,
    saveStatus: 'saved',
    toast: null,

    hydrate: async () => {
      clearPendingSaveTimer()
      const { activeDoc, projects } = await loadInitialWorkspace()
      if (activeDoc) {
        set({
          doc: activeDoc,
          projects,
          past: [],
          future: [],
          activeFormat: inferFormatFromDoc(activeDoc),
          focusCutId: null,
          hydrated: true,
          saveStatus: 'saved',
          selectedCutId: activeDoc.cuts[0]?.id ?? null,
          canvasPositions: loadCanvasPositions(activeDoc.id),
        })
      } else {
        const sample = get().doc
        let savedProjects = projects
        try {
          savedProjects = await saveProject(sample)
        } catch (err) {
          if (isQuotaExceededError(err)) {
            get().showToast(t(get().lang, 'storage.quotaExceeded'), 'error')
          }
        }
        set({
          projects: savedProjects,
          activeFormat: inferFormatFromDoc(sample),
          focusCutId: null,
          hydrated: true,
          saveStatus: 'saved',
          selectedCutId: sample.cuts[0]?.id ?? null,
          canvasPositions: loadCanvasPositions(sample.id),
        })
      }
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
      const nextPositions = { ...get().canvasPositions, [cutId]: pos }
      set({ canvasPositions: nextPositions })
      saveCanvasPositions(get().doc.id, nextPositions)
    },

    autoLayoutCanvas: () => {
      const { doc } = get()
      const nextPositions: Record<string, { x: number; y: number }> = {}
      doc.cuts.forEach((cut, idx) => {
        nextPositions[cut.id] = {
          x: (idx % 3) * 300 + 60,
          y: Math.floor(idx / 3) * 280 + 60,
        }
      })
      set({ canvasPositions: nextPositions })
      saveCanvasPositions(doc.id, nextPositions)
    },

    showToast: (message, tone = 'info') => {
      const id = Date.now()
      set({ toast: { id, message, tone } })
      if (toastTimer) clearTimeout(toastTimer)
      toastTimer = setTimeout(() => {
        if (get().toast?.id === id) set({ toast: null })
      }, 2400)
    },

    clearToast: () => set({ toast: null }),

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
      })
      persistSoon(next)
    },

    setTitle: (title) => {
      const next = { ...get().doc, title, updatedAt: Date.now() }
      commitDoc(next)
    },

    updateDocMeta: (patch) => {
      const next = opUpdateStoryboardMeta(get().doc, patch)
      commitDoc(next, { activeFormat: inferFormatFromDoc(next) })
    },

    updateStyleBible: (patch) => {
      const next = opUpdateStyleBible(get().doc, patch)
      commitDoc(next)
    },

    addCharacterAnchor: (anchor) => {
      const next = opAddCharacterAnchor(get().doc, anchor)
      commitDoc(next)
    },

    removeCharacterAnchor: (id) => {
      const next = opRemoveCharacterAnchor(get().doc, id)
      commitDoc(next)
    },

    createProject: async (presetKey, title) => {
      clearPendingSaveTimer()
      const nextDoc = createPresetDocument(presetKey, title, get().lang)
      let projects = get().projects
      try {
        projects = await saveProject(nextDoc)
      } catch (err) {
        if (isQuotaExceededError(err)) {
          get().showToast(t(get().lang, 'storage.quotaExceeded'), 'error')
        }
      }
      set({
        doc: nextDoc,
        projects,
        past: [],
        future: [],
        activeFormat: inferFormatFromDoc(nextDoc),
        focusCutId: null,
        saveStatus: 'saved',
        selectedCutId: nextDoc.cuts[0]?.id ?? null,
        canvasPositions: loadCanvasPositions(nextDoc.id),
      })
    },

    switchProject: async (projectId) => {
      if (projectId === get().doc.id) return
      clearPendingSaveTimer()
      const loaded = await loadProjectById(projectId)
      if (!loaded) {
        get().showToast(t(get().lang, 'store.projectLoadError'), 'error')
        return
      }
      let projects = get().projects
      try {
        projects = await saveProject(loaded)
      } catch (err) {
        if (isQuotaExceededError(err)) {
          get().showToast(t(get().lang, 'storage.quotaExceeded'), 'error')
        }
      }
      set({
        doc: loaded,
        projects,
        past: [],
        future: [],
        activeFormat: inferFormatFromDoc(loaded),
        focusCutId: null,
        saveStatus: 'saved',
        selectedCutId: loaded.cuts[0]?.id ?? null,
        canvasPositions: loadCanvasPositions(loaded.id),
      })
    },

    deleteProject: async (projectId) => {
      clearPendingSaveTimer()
      const remaining = await deleteProjectById(projectId)
      if (projectId === get().doc.id) {
        if (remaining[0]) {
          const nextDoc = await loadProjectById(remaining[0].id)
          if (nextDoc) {
            set({
              doc: nextDoc,
              projects: remaining,
              past: [],
              future: [],
              activeFormat: inferFormatFromDoc(nextDoc),
              focusCutId: null,
              saveStatus: 'saved',
              selectedCutId: nextDoc.cuts[0]?.id ?? null,
              canvasPositions: loadCanvasPositions(nextDoc.id),
            })
            return
          }
        }
        const fresh = createSampleDocument(get().lang)
        let projects = remaining
        try {
          projects = await saveProject(fresh)
        } catch (err) {
          if (isQuotaExceededError(err)) {
            get().showToast(t(get().lang, 'storage.quotaExceeded'), 'error')
          }
        }
        set({
          doc: fresh,
          projects,
          past: [],
          future: [],
          activeFormat: inferFormatFromDoc(fresh),
          focusCutId: null,
          saveStatus: 'saved',
          selectedCutId: fresh.cuts[0]?.id ?? null,
          canvasPositions: loadCanvasPositions(fresh.id),
        })
        return
      }
      set({ projects: remaining })
    },

    replaceDocument: (doc) => {
      clearPendingSaveTimer()
      commitDoc(doc, {
        activeFormat: inferFormatFromDoc(doc),
        focusCutId: null,
        selectedCutId: doc.cuts[0]?.id ?? null,
        canvasPositions: loadCanvasPositions(doc.id),
      })
    },

    resetSample: () => {
      clearPendingSaveTimer()
      const sample = createSampleDocument(get().lang)
      commitDoc(sample, {
        activeFormat: inferFormatFromDoc(sample),
        focusCutId: null,
        selectedCutId: sample.cuts[0]?.id ?? null,
        canvasPositions: loadCanvasPositions(sample.id),
      })
    },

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
      const nextSelectedCutId =
        selectedCutId === cutId ? (next.cuts[0]?.id ?? null) : selectedCutId
      const nextFocusCutId = focusCutId === cutId ? null : focusCutId
      commitDoc(next, {
        selectedCutId: nextSelectedCutId,
        focusCutId: nextFocusCutId,
      })
    },

    reorderCuts: (fromIndex, toIndex) => {
      const next = opReorderCuts(get().doc, fromIndex, toIndex)
      commitDoc(next)
    },

    appendImportedCuts: (cuts, replaceExisting) => {
      if (cuts.length === 0) return
      const prev = get().doc
      const nextCuts = replaceExisting ? reindexCuts(cuts) : reindexCuts([...prev.cuts, ...cuts])
      const next: StoryboardDocument = {
        ...prev,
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
      commitDoc(next)
    },

    updateDirection: (cutId, patch) => {
      const next = opUpdateCutDirection(get().doc, cutId, patch)
      commitDoc(next)
    },

    updateExternalBrief: (cutId, brief) => {
      const next = opUpdateCutExternalBrief(get().doc, cutId, brief)
      commitDoc(next)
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

    attachImage: (cutId, url) => {
      const { doc: next } = opAddVisualCandidate(get().doc, cutId, {
        kind: 'image',
        url,
        source: 'upload',
        createdAt: Date.now(),
      })
      commitDoc(next)
    },

    setActiveCandidate: (cutId, candidateId) => {
      const next = opSetActiveVisualCandidate(get().doc, cutId, candidateId)
      commitDoc(next)
    },

    removeCandidate: (cutId, candidateId) => {
      const { doc: next } = opRemoveVisualCandidate(get().doc, cutId, candidateId)
      commitDoc(next)
    },

    toggleWebtoonBg: () => {
      const doc = get().doc
      const nextBg = doc.webtoonBackground === 'dark' ? 'white' : 'dark'
      const next = { ...doc, webtoonBackground: nextBg as 'white' | 'dark', updatedAt: Date.now() }
      commitDoc(next)
    },
  }
})
