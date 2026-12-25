import { useMemo, useState } from 'react'
import {
  Background,
  Controls,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeChange,
  type NodePositionChange,
} from '@xyflow/react'
import { GitBranch, LayoutGrid, Maximize2, PlusSquare } from 'lucide-react'
import { getAspectRatioClass, projectStoryForFormat } from '@/core/formats'
import { getActiveCutVisual } from '@/core/schema'
import { ACT_META, getActLabel } from '@/core/storyArc'
import { useT } from '@/i18n/useT'
import { CutSketchCanvas } from '@/components/CutSketchCanvas'
import { CutVisualMedia } from '@/components/CutVisualMedia'
import { EmptyLaunchpad } from '@/components/StoryBeatPlaceholder'
import { useFrameieaStore } from '@/store/useFrameieaStore'

export interface CanvasModeProps {
  onOpenScriptImport?: () => void
}

export function CanvasMode({ onOpenScriptImport }: CanvasModeProps = {}) {
  const {
    doc,
    activeFormat,
    selectedCutId,
    selectCut,
    setFocusCutId,
    addCut,
    tool,
    tempPan,
    canvasPositions,
    setCanvasPosition,
    autoLayoutCanvas,
    showCanvasEdges,
    setShowCanvasEdges,
  } = useFrameieaStore()
  const { t, lang } = useT()

  const [draggingPositions, setDraggingPositions] = useState<
    Record<string, { x: number; y: number }>
  >({})

  const projection = useMemo(
    () => projectStoryForFormat(doc, activeFormat),
    [doc, activeFormat],
  )

  if (doc.cuts.length === 0) {
    return <EmptyLaunchpad onOpenScriptImport={onOpenScriptImport} />
  }

  const handleNodesChange = (changes: NodeChange[]) => {
    const posChanges = changes.filter(
      (c): c is NodePositionChange => c.type === 'position' && Boolean(c.position),
    )
    if (posChanges.length === 0) return
    setDraggingPositions((prev) => {
      const next = { ...prev }
      for (const change of posChanges) {
        if (change.position) {
          next[change.id] = change.position
        }
      }
      return next
    })
  }

  const nodes: Node[] = doc.cuts.map((cut, idx) => {
    const visual = getActiveCutVisual(cut)
    const isSelected = cut.id === selectedCutId
    const savedPos = canvasPositions[cut.id]
    const position =
      draggingPositions[cut.id] ??
      savedPos ?? { x: (idx % 3) * 300 + 60, y: Math.floor(idx / 3) * 280 + 60 }
    const act = cut.narrative.act
    const actMeta = act ? ACT_META[act] : null
    const projected = projection.cuts[idx]
    const effectiveRatio = projected?.effectiveAspectRatio ?? cut.direction.aspectRatio ?? doc.defaultAspectRatio
    const durSec = ((projected?.effectiveDurationMs ?? cut.direction.durationMs ?? 2500) / 1000).toFixed(1)
    const hasVisualOrSketch = Boolean(visual?.url) || Boolean(cut.visuals.sketch?.strokes.length)

    return {
      id: cut.id,
      position,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      draggable: !tempPan && tool !== 'pan',
      data: {
        label: (
          <div
            onClick={() => selectCut(cut.id)}
            onDoubleClick={() => {
              selectCut(cut.id)
              setFocusCutId(cut.id)
            }}
            className={`group w-64 overflow-hidden rounded-2xl border bg-white text-left shadow-sm transition dark:bg-zinc-900 ${
              isSelected
                ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'
            }`}
            title={t('canvas.nodeTitle')}
          >
            <div className={`h-1 w-full ${actMeta ? actMeta.barClass : 'bg-zinc-200 dark:bg-zinc-800'}`} />
            <div className="p-3">
              <div className="mb-2 flex items-center justify-between gap-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span>CUT {String(idx + 1).padStart(2, '0')}</span>
                  {actMeta && act && (
                    <span className={`rounded-full px-1.5 py-0.5 text-[11px] ${actMeta.badgeClass}`}>
                      {getActLabel(act, lang)}
                    </span>
                  )}
                  {projected?.slideBadge && (
                    <span className="rounded bg-indigo-500/15 px-1 font-mono text-[11px] text-indigo-600 dark:text-indigo-300">
                      {projected.slideBadge}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span>{cut.direction.shotSize || 'MS'}</span>
                  <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">· {durSec}s</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      selectCut(cut.id)
                      setFocusCutId(cut.id)
                    }}
                    className="tap reveal-on-hover nodrag rounded p-0.5 text-zinc-500 dark:text-zinc-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/40"
                    title={t('board.focusStage')}
                    aria-label={t('board.focusStage')}
                  >
                    <Maximize2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {hasVisualOrSketch ? (
                <>
                  <div className="mb-2 flex h-28 w-full items-center justify-center overflow-hidden rounded-xl bg-zinc-100 p-1.5 dark:bg-zinc-950">
                    <div
                      className={`relative h-full max-w-full overflow-hidden rounded-lg border border-zinc-200/70 bg-white dark:border-zinc-800 dark:bg-zinc-900 ${getAspectRatioClass(
                        effectiveRatio,
                      )}`}
                    >
                      {visual?.url && (
                        <CutVisualMedia
                          visual={visual}
                          focalPoint={projected?.focalPoint}
                          cropZoom={projected?.cropZoom}
                          className="h-full w-full object-cover"
                          previewMode="hover"
                        />
                      )}
                      {cut.visuals.sketch && cut.visuals.sketch.strokes.length > 0 && (
                        <CutSketchCanvas
                          sketch={cut.visuals.sketch}
                          aspectRatio={effectiveRatio}
                          editable={false}
                          showGuides={false}
                          onChange={() => {}}
                        />
                      )}
                    </div>
                  </div>
                  <p className="line-clamp-2 text-xs text-zinc-700 dark:text-zinc-300">
                    {cut.narrative.dialogue
                      ? `“${cut.narrative.dialogue}”`
                      : cut.narrative.action || t('canvas.noAction')}
                  </p>
                </>
              ) : (
                <div className="space-y-2 rounded-xl border border-zinc-100 bg-zinc-50/70 p-2.5 dark:border-zinc-800/80 dark:bg-zinc-950/60">
                  <p className="line-clamp-3 text-xs leading-relaxed text-zinc-700 dark:text-zinc-200">
                    {cut.narrative.action.trim() || t('canvas.noAction')}
                  </p>
                  {(cut.narrative.dialogue.trim() || cut.narrative.sfx.trim()) && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {cut.narrative.dialogue.trim() && (
                        <span className="line-clamp-1 rounded-md bg-zinc-200/70 px-1.5 py-0.5 text-[11px] font-medium text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                          “{cut.narrative.dialogue}”
                        </span>
                      )}
                      {cut.narrative.sfx.trim() && (
                        <span className="rounded bg-white px-1.5 py-0.5 text-[11px] italic text-zinc-500 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-400 dark:ring-zinc-700">
                          {cut.narrative.sfx}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ),
      },
      style: { background: 'transparent', border: 'none', padding: 0, width: 256 },
    }
  })

  const edges: Edge[] = showCanvasEdges
    ? doc.cuts.slice(0, -1).map((cut, idx) => ({
        id: `edge-${cut.id}-${doc.cuts[idx + 1].id}`,
        source: cut.id,
        target: doc.cuts[idx + 1].id,
        type: 'smoothstep',
        style: { stroke: '#6366f1', strokeWidth: 1.5, opacity: 0.55 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: '#6366f1',
        },
      }))
    : []

  return (
    <div className="relative h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={handleNodesChange}
        panOnDrag={tempPan || tool === 'pan'}
        onNodeDragStop={(_, node) => {
          setDraggingPositions((prev) => {
            if (!(node.id in prev)) return prev
            const next = { ...prev }
            delete next[node.id]
            return next
          })
          setCanvasPosition(node.id, {
            x: Math.round(node.position.x),
            y: Math.round(node.position.y),
          })
        }}
        fitView
        fitViewOptions={{ padding: 0.15, minZoom: 0.25 }}
        minZoom={0.1}
      >
        <Background gap={20} size={1} />
        {/* On phones the toolbar covers this corner, and pinching zooms there anyway. */}
        <Controls className="!hidden md:!flex" />
      </ReactFlow>

      {/* Top-Left Canvas Controls */}
      <div className="no-print pointer-events-none absolute left-3 right-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-2xl border border-zinc-200/90 bg-white/90 p-1 shadow-sm backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/90">
          <button
            type="button"
            onClick={autoLayoutCanvas}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <LayoutGrid className="h-3.5 w-3.5 text-indigo-500" />
            <span>{t('canvas.autoLayout')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCanvasEdges(!showCanvasEdges)}
            className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium transition ${
              showCanvasEdges
                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span>{showCanvasEdges ? t('canvas.edgesOn') : t('canvas.edgesOff')}</span>
          </button>

          <button
            type="button"
            onClick={addCut}
            className="flex items-center gap-1.5 rounded-xl bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <PlusSquare className="h-3.5 w-3.5" />
            <span>{t('canvas.addBeat')}</span>
          </button>
        </div>

        <div className="hidden rounded-full border border-zinc-200/80 bg-white/85 px-3 py-1 text-[11px] text-zinc-500 shadow-sm backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/85 dark:text-zinc-400 lg:inline-block">
          {t('canvas.nodeTitle')}
        </div>
      </div>
    </div>
  )
}
