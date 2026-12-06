import { Background, Controls, ReactFlow, type Node } from '@xyflow/react'
import { PlusSquare } from 'lucide-react'
import { getActiveCutVisual } from '@/core/schema'
import { ACT_META, getActLabel } from '@/core/storyArc'
import { useT } from '@/i18n/useT'
import { CutSketchCanvas } from '@/components/CutSketchCanvas'
import { StoryBeatPlaceholder } from '@/components/StoryBeatPlaceholder'
import { useFrameieaStore } from '@/store/useFrameieaStore'

export function CanvasMode() {
  const {
    doc,
    selectedCutId,
    selectCut,
    setMode,
    addCut,
    tool,
    tempPan,
    canvasPositions,
    setCanvasPosition,
  } = useFrameieaStore()
  const { t, lang } = useT()

  if (doc.cuts.length === 0) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {t('board.empty')}
        </p>
        <button
          type="button"
          onClick={addCut}
          className="flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          <PlusSquare className="h-4 w-4" />
          {t('board.addFirstCut')}
        </button>
      </div>
    )
  }

  const nodes: Node[] = doc.cuts.map((cut, idx) => {
    const visual = getActiveCutVisual(cut)
    const isSelected = cut.id === selectedCutId
    const savedPos = canvasPositions[cut.id]
    const position = savedPos ?? { x: (idx % 3) * 300 + 60, y: Math.floor(idx / 3) * 260 + 60 }
    const act = cut.narrative.act
    const actMeta = act ? ACT_META[act] : null

    return {
      id: cut.id,
      position,
      draggable: !tempPan && tool !== 'pan',
      data: {
        label: (
          <div
            onClick={() => selectCut(cut.id)}
            onDoubleClick={() => {
              selectCut(cut.id)
              setMode('board')
            }}
            className={`w-64 overflow-hidden rounded-2xl border bg-white text-left shadow-sm transition dark:bg-zinc-900 ${
              isSelected
                ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'
            }`}
            title={t('canvas.nodeTitle')}
          >
            <div className={`h-1 w-full ${actMeta ? actMeta.barClass : 'bg-zinc-200 dark:bg-zinc-800'}`} />
            <div className="p-3">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-zinc-500">
                <div className="flex items-center gap-1.5">
                  <span>CUT {String(idx + 1).padStart(2, '0')}</span>
                  {actMeta && act && (
                    <span className={`rounded-full px-1.5 py-0.2 text-[10px] ${actMeta.badgeClass}`}>
                      {getActLabel(act, lang)}
                    </span>
                  )}
                </div>
                <span>{cut.direction.shotSize || 'MS'}</span>
              </div>
              <div className="relative mb-2 h-28 w-full overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800">
                {visual?.url ? (
                  <img src={visual.url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <StoryBeatPlaceholder
                    cut={cut}
                    index={idx}
                    defaultAspectRatio={doc.defaultAspectRatio}
                    compact
                    dimmed={Boolean(cut.visuals.sketch?.strokes.length)}
                  />
                )}
                {cut.visuals.sketch && cut.visuals.sketch.strokes.length > 0 && (
                  <CutSketchCanvas
                    sketch={cut.visuals.sketch}
                    aspectRatio={cut.direction.aspectRatio}
                    editable={false}
                    onChange={() => {}}
                  />
                )}
              </div>
              <p className="line-clamp-2 text-xs text-zinc-700 dark:text-zinc-300">
                {cut.narrative.dialogue
                  ? `“${cut.narrative.dialogue}”`
                  : cut.narrative.action || t('canvas.noAction')}
              </p>
            </div>
          </div>
        ),
      },
      style: { background: 'transparent', border: 'none', padding: 0, width: 256 },
    }
  })

  return (
    <div className="relative h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={[]}
        panOnDrag={tempPan || tool === 'pan'}
        onNodeDragStop={(_, node) => {
          setCanvasPosition(node.id, {
            x: Math.round(node.position.x),
            y: Math.round(node.position.y),
          })
        }}
        fitView
      >
        <Background gap={20} size={1} />
        <Controls />
      </ReactFlow>

      <div className="no-print pointer-events-none absolute left-4 top-3 rounded-full border border-zinc-200/80 bg-white/85 px-3 py-1 text-[11px] text-zinc-500 shadow-sm backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/85 dark:text-zinc-400">
        {t('canvas.nodeTitle')}
      </div>
    </div>
  )
}
