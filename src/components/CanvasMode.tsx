import { Background, Controls, ReactFlow, type Node } from '@xyflow/react'
import { getActiveCutVisual } from '@/core/schema'
import { CutSketchCanvas } from '@/components/CutSketchCanvas'
import { useFrameieaStore } from '@/store/useFrameieaStore'

export function CanvasMode() {
  const {
    doc,
    selectedCutId,
    selectCut,
    setMode,
    tool,
    tempPan,
    canvasPositions,
    setCanvasPosition,
  } = useFrameieaStore()

  const nodes: Node[] = doc.cuts.map((cut, idx) => {
    const visual = getActiveCutVisual(cut)
    const isSelected = cut.id === selectedCutId
    const savedPos = canvasPositions[cut.id]
    const position = savedPos ?? { x: (idx % 3) * 320 + 60, y: Math.floor(idx / 3) * 260 + 60 }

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
            className={`w-64 rounded-xl border bg-white p-3 text-left shadow-sm transition dark:bg-zinc-900 ${
              isSelected
                ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                : 'border-zinc-200 dark:border-zinc-800'
            }`}
            title="클릭: 선택 · 드래그: 자유 배치 · 더블클릭: 보드에서 편집"
          >
            <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-zinc-500">
              <span>CUT #{idx + 1}</span>
              <span>{cut.direction.shotSize || 'MS'}</span>
            </div>
            <div className="relative mb-2 h-28 w-full overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">
              {visual?.url ? (
                <img src={visual.url} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-zinc-400">
                  비주얼 슬롯
                </div>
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
              {cut.narrative.action || '(지문 없음)'}
            </p>
          </div>
        ),
      },
      style: { background: 'transparent', border: 'none', padding: 0, width: 256 },
    }
  })

  return (
    <div className="h-[calc(100vh-3.5rem)] w-full">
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
    </div>
  )
}
