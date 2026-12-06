import { create } from 'zustand'
import {
  deleteProjectById,
  loadInitialWorkspace,
  loadProjectById,
  saveProject,
  type ProjectSummary,
} from '@/adapters/browserStorage'
import {
  opAddCut,
  opAddCutOverlay,
  opAddVisualCandidate,
  opDuplicateCut,
  opInsertCutAt,
  opRemoveCut,
  opRemoveCutOverlay,
  opRemoveVisualCandidate,
  opReorderCuts,
  opSetActiveVisualCandidate,
  opUpdateCutDirection,
  opUpdateCutExternalBrief,
  opUpdateCutNarrative,
  opUpdateCutOverlay,
  opUpdateCutSketch,
  opUpdateStoryboardMeta,
} from '@/core/ops'
import { createPresetDocument, type FrameieaPresetKey } from '@/core/presets'
import { getInitialLang, saveLang, t, type Lang } from '@/i18n'
import { createEmptyCut, createEmptyStoryboard, makeStoryboardId, reindexCuts } from '@/core/schema'
import { getDefaultSketchViewBox } from '@/core/sketchSvg'
import { buildStampStrokes, type StoryStampId } from '@/core/stamps'
import type {
  CutOverlay,
  CutSketch,
  StoryboardCut,
  StoryboardCutDirection,
  StoryboardCutNarrative,
  StoryboardDocument,
} from '@/types/storyboard'

export type FrameieaMode = 'canvas' | 'board' | 'scroll'
export type FrameieaTool = 'select' | 'pan' | 'cut' | 'sketch' | 'bubble'
export type SketchSubTool = 'pen' | 'eraser' | 'arrow' | 'rect'
export type GuideMode = 'none' | 'thirds' | 'shorts_safe'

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
  })
  const cuts = [
    createEmptyCut(0, {
      direction: { shotSize: 'EWS', cameraAngle: 'High', aspectRatio: 'webtoon', gutterAfterPx: 48 },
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
      direction: { shotSize: 'CU', cameraAngle: 'Eye', aspectRatio: 'webtoon', gutterAfterPx: 64 },
      narrative: {
        act: 'tension',
        action: isKo
          ? '우산 아래로 드러나는 날카로운 눈빛.'
          : 'Sharp eyes emerge from beneath the umbrella rim.',
        dialogue: isKo ? '이번엔 놓치지 않아.' : "Not letting go this time.",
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
      direction: { shotSize: 'MS', cameraAngle: 'Low', aspectRatio: 'webtoon', gutterAfterPx: 48 },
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
  tempPan: boolean
  toolLock: boolean
  leftRailOpen: boolean
  inspectorOpen: boolean
  guideMode: GuideMode
  onionSkin: boolean
  sketchTool: SketchToolConfig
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
  setTempPan: (active: boolean) => void
  setToolLock: (locked: boolean) => void
  setLeftRailOpen: (open: boolean) => void
  setInspectorOpen: (open: boolean) => void
  setGuideMode: (mode: GuideMode) => void
  setOnionSkin: (enabled: boolean) => void
  setSketchTool: (patch: Partial<SketchToolConfig>) => void
  selectCut: (cutId: string | null) => void
  selectAdjacentCut: (delta: -1 | 1) => void
  insertStampToCut: (cutId: string, stampId: StoryStampId) => void
  setCanvasPosition: (cutId: string, pos: { x: number; y: number }) => void
  showToast: (message: string, tone?: 'info' | 'error') => void
  clearToast: () => void
  undo: () => void
  redo: () => void
  setTitle: (title: string) => void
  updateDocMeta: (
    patch: Partial<
      Pick<
        StoryboardDocument,
        'title' | 'preset' | 'fps' | 'defaultAspectRatio' | 'episodeId' | 'defaultGutterPx' | 'webtoonBackground'
      >
    >,
  ) => void
  createProject: (presetKey: FrameieaPresetKey, title?: string) => Promise<void>
  switchProject: (projectId: string) => Promise<void>
  deleteProject: (projectId: string) => Promise<void>
  replaceDocument: (doc: StoryboardDocument) => void
  resetSample: () => void
  addCut: () => void
  insertCutAt: (index: number) => void
  duplicateCut: (cutId: string) => void
  removeCut: (cutId: string) => void
  reorderCuts: (fromIndex: number, toIndex: number) => void
  appendImportedCuts: (cuts: StoryboardCut[], replaceExisting: boolean) => void
  updateNarrative: (cutId: string, patch: Partial<StoryboardCutNarrative>) => void
  updateDirection: (cutId: string, patch: Partial<StoryboardCutDirection>) => void
  updateExternalBrief: (cutId: string, brief: string) => void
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
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      void saveProject(doc)
        .then((projects) => {
          set({ projects, saveStatus: 'saved' })
        })
        .catch(() => {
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

  return {
    lang: initialLang,
    doc: createSampleDocument(initialLang),
    projects: [],
    past: [],
    future: [],
    mode: 'board',
    tool: 'select',
    tempPan: false,
    toolLock: false,
    leftRailOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : false,
    inspectorOpen: typeof window !== 'undefined' ? window.innerWidth >= 1280 : false,
    guideMode: 'none',
    onionSkin: false,
    sketchTool: { mode: 'pen', color: '#18181b', width: 4 },
    selectedCutId: null,
    canvasPositions: {},
    hydrated: false,
    saveStatus: 'saved',
    toast: null,

    hydrate: async () => {
      const { activeDoc, projects } = await loadInitialWorkspace()
      if (activeDoc) {
        set({
          doc: activeDoc,
          projects,
          hydrated: true,
          selectedCutId: activeDoc.cuts[0]?.id ?? null,
          canvasPositions: loadCanvasPositions(activeDoc.id),
        })
      } else {
        const sample = get().doc
        const savedProjects = await saveProject(sample)
        set({
          projects: savedProjects,
          hydrated: true,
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
      const next: Lang = get().lang === 'en' ? 'ko' : 'en'
      saveLang(next)
      set({ lang: next })
    },
    setMode: (mode) => set({ mode }),
    setTool: (tool) => set({ tool }),
    setTempPan: (tempPan) => set({ tempPan }),
    setToolLock: (toolLock) => set({ toolLock }),
    setLeftRailOpen: (leftRailOpen) => set({ leftRailOpen }),
    setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
    setGuideMode: (guideMode) => set({ guideMode }),
    setOnionSkin: (onionSkin) => set({ onionSkin }),
    setSketchTool: (patch) => set({ sketchTool: { ...get().sketchTool, ...patch } }),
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
      const { doc, sketchTool } = get()
      const cut = doc.cuts.find((c) => c.id === cutId)
      if (!cut) return
      const viewBox =
        cut.visuals.sketch?.viewBox ||
        getDefaultSketchViewBox(cut.direction.aspectRatio ?? doc.defaultAspectRatio)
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
      const { past, future, doc } = get()
      if (past.length === 0) return
      const previous = past[past.length - 1]
      const nextPast = past.slice(0, -1)
      set({
        doc: previous,
        past: nextPast,
        future: [doc, ...future].slice(0, MAX_HISTORY),
      })
      persistSoon(previous)
    },

    redo: () => {
      const { past, future, doc } = get()
      if (future.length === 0) return
      const next = future[0]
      const nextFuture = future.slice(1)
      set({
        doc: next,
        past: [...past, doc].slice(-MAX_HISTORY),
        future: nextFuture,
      })
      persistSoon(next)
    },

    setTitle: (title) => {
      const next = { ...get().doc, title, updatedAt: Date.now() }
      commitDoc(next)
    },

    updateDocMeta: (patch) => {
      const next = opUpdateStoryboardMeta(get().doc, patch)
      commitDoc(next)
    },

    createProject: async (presetKey, title) => {
      const nextDoc = createPresetDocument(presetKey, title, get().lang)
      const projects = await saveProject(nextDoc)
      set({
        doc: nextDoc,
        projects,
        past: [],
        future: [],
        selectedCutId: nextDoc.cuts[0]?.id ?? null,
        canvasPositions: loadCanvasPositions(nextDoc.id),
      })
    },

    switchProject: async (projectId) => {
      if (projectId === get().doc.id) return
      const loaded = await loadProjectById(projectId)
      if (!loaded) {
        get().showToast(t(get().lang, 'store.projectLoadError'), 'error')
        return
      }
      await saveProject(loaded)
      set({
        doc: loaded,
        past: [],
        future: [],
        selectedCutId: loaded.cuts[0]?.id ?? null,
        canvasPositions: loadCanvasPositions(loaded.id),
      })
    },

    deleteProject: async (projectId) => {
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
              selectedCutId: nextDoc.cuts[0]?.id ?? null,
              canvasPositions: loadCanvasPositions(nextDoc.id),
            })
            return
          }
        }
        const fresh = createSampleDocument(get().lang)
        const projects = await saveProject(fresh)
        set({
          doc: fresh,
          projects,
          past: [],
          future: [],
          selectedCutId: fresh.cuts[0]?.id ?? null,
          canvasPositions: loadCanvasPositions(fresh.id),
        })
        return
      }
      set({ projects: remaining })
    },

    replaceDocument: (doc) => {
      commitDoc(doc, {
        selectedCutId: doc.cuts[0]?.id ?? null,
        canvasPositions: loadCanvasPositions(doc.id),
      })
    },

    resetSample: () => {
      const sample = createSampleDocument(get().lang)
      commitDoc(sample, {
        selectedCutId: sample.cuts[0]?.id ?? null,
        canvasPositions: loadCanvasPositions(sample.id),
      })
    },

    addCut: () => {
      const doc = get().doc
      const next = opAddCut(doc, {
        direction: {
          aspectRatio: doc.defaultAspectRatio,
          gutterAfterPx: doc.defaultGutterPx,
        },
      })
      const added = next.cuts[next.cuts.length - 1]
      commitDoc(next, { selectedCutId: added?.id ?? null })
    },

    insertCutAt: (index) => {
      const doc = get().doc
      const next = opInsertCutAt(doc, index, {
        direction: {
          aspectRatio: doc.defaultAspectRatio,
          gutterAfterPx: doc.defaultGutterPx,
        },
      })
      const inserted = next.cuts[index]
      commitDoc(next, { selectedCutId: inserted?.id ?? null })
    },

    duplicateCut: (cutId) => {
      const next = opDuplicateCut(get().doc, cutId)
      const origIdx = get().doc.cuts.findIndex((c) => c.id === cutId)
      const dup = next.cuts[origIdx + 1]
      commitDoc(next, { selectedCutId: dup?.id ?? null })
    },

    removeCut: (cutId) => {
      const { doc: next } = opRemoveCut(get().doc, cutId)
      commitDoc(next, { selectedCutId: next.cuts[0]?.id ?? null })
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
      commitDoc(next, { selectedCutId: cuts[0]?.id ?? nextCuts[0]?.id ?? null })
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
