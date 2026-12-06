/**
 * Pure AUF v3 `views.canvas` (Obsidian JSON Canvas 1.0) & asset URI reference helpers.
 * Zero DOM dependencies — 100% unit-testable in Node.
 */
import { AUF_ASSET_URI_PREFIX } from '@/core/archive'
import type {
  AufCanvasEdge,
  AufCanvasNode,
  StoryboardDocument,
} from '@/types/storyboard'

export type CanvasPositionMap = Record<string, { x: number; y: number }>

const DEFAULT_NODE_WIDTH = 256
const DEFAULT_NODE_HEIGHT = 220

export function getDefaultCanvasPosition(index: number): { x: number; y: number } {
  return {
    x: (index % 3) * 300 + 60,
    y: Math.floor(index / 3) * 280 + 60,
  }
}

export function buildAutoLayoutPositions(doc: StoryboardDocument): CanvasPositionMap {
  const positions: CanvasPositionMap = {}
  doc.cuts.forEach((cut, idx) => {
    positions[cut.id] = getDefaultCanvasPosition(idx)
  })
  return positions
}

/**
 * Extract cut positions from `doc.views.canvas` (AUF v3 canonical source of truth),
 * optionally falling back to legacy `localStorage` positions for cuts not yet in `views.canvas`.
 */
export function extractCanvasPositions(
  doc: StoryboardDocument,
  legacyPositions?: CanvasPositionMap,
): CanvasPositionMap {
  const result: CanvasPositionMap = {}

  if (legacyPositions) {
    for (const cut of doc.cuts) {
      const legacy = legacyPositions[cut.id]
      if (legacy && Number.isFinite(legacy.x) && Number.isFinite(legacy.y)) {
        result[cut.id] = { x: Math.round(legacy.x), y: Math.round(legacy.y) }
      }
    }
  }

  for (const node of doc.views?.canvas?.nodes ?? []) {
    if (node.type === 'cut' && node.cutId && Number.isFinite(node.x) && Number.isFinite(node.y)) {
      result[node.cutId] = { x: Math.round(node.x), y: Math.round(node.y) }
    }
  }

  return result
}

/**
 * Synchronize a cut position map into `doc.views.canvas` (`schema: 'jsoncanvas/1.0'`),
 * preserving any non-cut nodes (`text`, `file`, `group`) and custom non-sequential edges.
 */
export function syncCanvasPositionsToDocument(
  doc: StoryboardDocument,
  positions: CanvasPositionMap,
  options?: { touchTimestamp?: boolean },
): StoryboardDocument {
  const existingCanvas = doc.views?.canvas
  const existingNodes = existingCanvas?.nodes ?? []
  const existingByCutId = new Map<string, AufCanvasNode>()
  const preservedOtherNodes: AufCanvasNode[] = []

  for (const node of existingNodes) {
    if (node.type === 'cut' && node.cutId) {
      existingByCutId.set(node.cutId, node)
    } else {
      preservedOtherNodes.push(node)
    }
  }

  const cutNodeIdByCutId = new Map<string, string>()
  const cutNodes: AufCanvasNode[] = doc.cuts.map((cut, idx) => {
    const existing = existingByCutId.get(cut.id)
    const explicit = positions[cut.id]
    const fallback = getDefaultCanvasPosition(idx)
    const x = Math.round(explicit?.x ?? existing?.x ?? fallback.x)
    const y = Math.round(explicit?.y ?? existing?.y ?? fallback.y)
    const id = existing?.id || `node_${cut.id}`
    cutNodeIdByCutId.set(cut.id, id)
    return {
      ...existing,
      id,
      type: 'cut',
      cutId: cut.id,
      x,
      y,
      width: existing?.width ?? DEFAULT_NODE_WIDTH,
      height: existing?.height ?? DEFAULT_NODE_HEIGHT,
    }
  })

  const validCutNodeIds = new Set(cutNodes.map((n) => n.id))
  const preservedCustomEdges: AufCanvasEdge[] = (existingCanvas?.edges ?? []).filter(
    (edge) =>
      !edge.id.startsWith('edge_seq_') &&
      (!edge.fromNode.startsWith('node_') || validCutNodeIds.has(edge.fromNode)) &&
      (!edge.toNode.startsWith('node_') || validCutNodeIds.has(edge.toNode)),
  )

  const sequentialEdges: AufCanvasEdge[] = []
  for (let i = 0; i < doc.cuts.length - 1; i += 1) {
    const fromNode = cutNodeIdByCutId.get(doc.cuts[i].id)
    const toNode = cutNodeIdByCutId.get(doc.cuts[i + 1].id)
    if (fromNode && toNode) {
      sequentialEdges.push({
        id: `edge_seq_${doc.cuts[i].id}_${doc.cuts[i + 1].id}`,
        fromNode,
        toNode,
      })
    }
  }

  const extensionsUsed = new Set(doc.extensionsUsed ?? [])
  extensionsUsed.add('auf_canvas_view')

  return {
    ...doc,
    extensionsUsed: [...extensionsUsed],
    views: {
      ...doc.views,
      canvas: {
        schema: 'jsoncanvas/1.0',
        nodes: [...cutNodes, ...preservedOtherNodes],
        edges: [...sequentialEdges, ...preservedCustomEdges],
      },
    },
    ...(options?.touchTimestamp ? { updatedAt: Date.now() } : {}),
  }
}

/** Check whether a URI points into the local content-addressed `AssetStore` (`auf-asset://...`). */
export function isAufAssetUri(uri: string | undefined | null): uri is string {
  return typeof uri === 'string' && uri.startsWith(AUF_ASSET_URI_PREFIX)
}

/** Collect every `auf-asset://` URI referenced anywhere inside a StoryboardDocument. */
export function collectReferencedAssetUris(doc: StoryboardDocument): Set<string> {
  const uris = new Set<string>()
  const addIfAsset = (uri: string | undefined) => {
    if (isAufAssetUri(uri)) uris.add(uri)
  }

  for (const cut of doc.cuts) {
    for (const cand of cut.visuals.candidates) {
      addIfAsset(cand.url)
      if (cand.assetId && doc.assets?.[cand.assetId]) {
        addIfAsset(doc.assets[cand.assetId].uri)
      }
    }
  }

  for (const track of doc.audioTracks ?? []) {
    for (const clip of track.clips) {
      addIfAsset(clip.uri)
      if (clip.assetId && doc.assets?.[clip.assetId]) {
        addIfAsset(doc.assets[clip.assetId].uri)
      }
    }
  }

  for (const asset of Object.values(doc.assets ?? {})) {
    addIfAsset(asset.uri)
  }

  return uris
}
