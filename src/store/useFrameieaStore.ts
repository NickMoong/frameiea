import { create } from 'zustand'
import { loadBrowserDocument, saveBrowserDocument } from '@/adapters/browserStorage'
import {
  opAddCut,
  opAddCutOverlay,
  opAddVisualCandidate,
  opDuplicateCut,
  opInsertCutAt,
  opRemoveCut,
  opRemoveCutOverlay,
  opReorderCuts,
  opUpdateCutDirection,
  opUpdateCutNarrative,
  opUpdateCutOverlay,
  opUpdateCutSketch,
} from '@/core/ops'
import { createEmptyCut, createEmptyStoryboard, makeStoryboardId } from '@/core/schema'
import type {
  CutOverlay,
  CutSketch,
  StoryboardCutDirection,
  StoryboardCutNarrative,
  StoryboardDocument,
} from '@/types/storyboard'

export type FrameieaMode = 'canvas' | 'board' | 'scroll'
export type FrameieaTool = 'select' | 'pan' | 'cut' | 'sketch' | 'bubble'
export type SketchSubTool = 'pen' | 'eraser' | 'arrow' | 'rect'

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

function createSampleDocument(): StoryboardDocument {
  const base = createEmptyStoryboard('local-demo', { title: 'Frameiea Sample Conti', preset: 'webtoon' })
  const cuts = [
    createEmptyCut(0, {
      direction: { shotSize: 'EWS', cameraAngle: 'High', aspectRatio: 'webtoon', gutterAfterPx: 48 },
      narrative: {
        action: '비 내리는 네온 골목길, 검은 우산을 쓴 주인공이 멈춰 선다.',
        dialogue: '결국 여기까지 왔네.',
        narration: '',
        sfx: '쏴아아—',
        caption: '',
      },
      visuals: {
        candidates: [],
        overlays: [
          { id: makeStoryboardId('ov'), type: 'speech_bubble', x: 68, y: 24, text: '결국 여기까지\n왔네.' },
        ],
      },
    }),
    createEmptyCut(1, {
      direction: { shotSize: 'CU', cameraAngle: 'Eye', aspectRatio: 'webtoon', gutterAfterPx: 64 },
      narrative: {
        action: '우산 아래로 드러나는 날카로운 눈빛.',
        dialogue: '이번엔 놓치지 않아.',
        narration: '',
        sfx: '',
        caption: '',
      },
      visuals: {
        candidates: [],
        overlays: [
          { id: makeStoryboardId('ov'), type: 'speech_bubble', x: 32, y: 74, text: '이번엔 놓치지 않아.' },
        ],
      },
    }),
    createEmptyCut(2, {
      direction: { shotSize: 'MS', cameraAngle: 'Low', aspectRatio: 'webtoon', gutterAfterPx: 48 },
      narrative: {
        action: '골목 끝 셔터가 열리며 붉은 빛이 새어 나온다.',
        dialogue: '',
        narration: '그 문 너머에 모든 답이 있었다.',
        sfx: '끼이익—',
        caption: '',
      },
      visuals: {
        candidates: [],
        overlays: [
          { id: makeStoryboardId('ov'), type: 'narration_box', x: 50, y: 18, text: '그 문 너머에 모든 답이 있었다.' },
        ],
      },
    }),
  ]
  return { ...base, cuts }
}

interface FrameieaState {
  doc: StoryboardDocument
  past: StoryboardDocument[]
  future: StoryboardDocument[]
  mode: FrameieaMode
  tool: FrameieaTool
  tempPan: boolean
  toolLock: boolean
  sketchTool: SketchToolConfig
  selectedCutId: string | null
  canvasPositions: Record<string, { x: number; y: number }>
  hydrated: boolean
  saveStatus: 'saved' | 'saving'
  toast: ToastMessage | null
  hydrate: () => Promise<void>
  setMode: (mode: FrameieaMode) => void
  setTool: (tool: FrameieaTool) => void
  setTempPan: (active: boolean) => void
  setToolLock: (locked: boolean) => void
  setSketchTool: (patch: Partial<SketchToolConfig>) => void
  selectCut: (cutId: string | null) => void
  setCanvasPosition: (cutId: string, pos: { x: number; y: number }) => void
  showToast: (message: string, tone?: 'info' | 'error') => void
  clearToast: () => void
  undo: () => void
  redo: () => void
  setTitle: (title: string) => void
  replaceDocument: (doc: StoryboardDocument) => void
  resetSample: () => void
  addCut: () => void
  insertCutAt: (index: number) => void
  duplicateCut: (cutId: string) => void
  removeCut: (cutId: string) => void
  reorderCuts: (fromIndex: number, toIndex: number) => void
  updateNarrative: (cutId: string, patch: Partial<StoryboardCutNarrative>) => void
  updateDirection: (cutId: string, patch: Partial<StoryboardCutDirection>) => void
  updateSketch: (cutId: string, sketch: CutSketch) => void
  addOverlay: (cutId: string, overlay: Omit<CutOverlay, 'id'>) => void
  updateOverlay: (cutId: string, overlayId: string, patch: Partial<CutOverlay>) => void
  removeOverlay: (cutId: string, overlayId: string) => void
  attachImage: (cutId: string, url: string) => void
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
      void saveBrowserDocument(doc).finally(() => {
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

  return {
    doc: createSampleDocument(),
    past: [],
    future: [],
    mode: 'board',
    tool: 'select',
    tempPan: false,
    toolLock: false,
    sketchTool: { mode: 'pen', color: '#18181b', width: 4 },
    selectedCutId: null,
    canvasPositions: {},
    hydrated: false,
    saveStatus: 'saved',
    toast: null,

    hydrate: async () => {
      const saved = await loadBrowserDocument()
      if (saved) {
        set({
          doc: saved,
          hydrated: true,
          selectedCutId: saved.cuts[0]?.id ?? null,
          canvasPositions: loadCanvasPositions(saved.id),
        })
      } else {
        const sample = get().doc
        set({
          hydrated: true,
          selectedCutId: sample.cuts[0]?.id ?? null,
          canvasPositions: loadCanvasPositions(sample.id),
        })
      }
    },

    setMode: (mode) => set({ mode }),
    setTool: (tool) => set({ tool }),
    setTempPan: (tempPan) => set({ tempPan }),
    setToolLock: (toolLock) => set({ toolLock }),
    setSketchTool: (patch) => set({ sketchTool: { ...get().sketchTool, ...patch } }),
    selectCut: (selectedCutId) => set({ selectedCutId }),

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

    replaceDocument: (doc) => {
      commitDoc(doc, {
        selectedCutId: doc.cuts[0]?.id ?? null,
        canvasPositions: loadCanvasPositions(doc.id),
      })
    },

    resetSample: () => {
      const sample = createSampleDocument()
      commitDoc(sample, {
        selectedCutId: sample.cuts[0]?.id ?? null,
        canvasPositions: loadCanvasPositions(sample.id),
      })
    },

    addCut: () => {
      const next = opAddCut(get().doc)
      const added = next.cuts[next.cuts.length - 1]
      commitDoc(next, { selectedCutId: added?.id ?? null })
    },

    insertCutAt: (index) => {
      const next = opInsertCutAt(get().doc, index)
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

    updateNarrative: (cutId, patch) => {
      const next = opUpdateCutNarrative(get().doc, cutId, patch)
      commitDoc(next)
    },

    updateDirection: (cutId, patch) => {
      const next = opUpdateCutDirection(get().doc, cutId, patch)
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

    toggleWebtoonBg: () => {
      const doc = get().doc
      const nextBg = doc.webtoonBackground === 'dark' ? 'white' : 'dark'
      const next = { ...doc, webtoonBackground: nextBg as 'white' | 'dark', updatedAt: Date.now() }
      commitDoc(next)
    },
  }
})
