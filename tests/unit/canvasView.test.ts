import { describe, expect, it } from 'vitest'
import {
  buildAutoLayoutPositions,
  collectReferencedAssetUris,
  extractCanvasPositions,
  syncCanvasPositionsToDocument,
} from '@/core/canvasView'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'

describe('AUF v3 views.canvas & asset URI helpers', () => {
  it('syncs cut coordinates into jsoncanvas/1.0 while preserving custom non-cut nodes and edges', () => {
    const base = createEmptyStoryboard('proj-canvas', { title: 'Canvas Test' })
    const c1 = createEmptyCut(0, { narrative: { action: 'Beat 1' } })
    const c2 = createEmptyCut(1, { narrative: { action: 'Beat 2' } })
    const doc = {
      ...base,
      cuts: [c1, c2],
      views: {
        canvas: {
          schema: 'jsoncanvas/1.0' as const,
          nodes: [
            {
              id: 'group_act1',
              type: 'group' as const,
              x: 0,
              y: 0,
              width: 800,
              height: 400,
              text: 'Act 1',
            },
          ],
          edges: [
            {
              id: 'edge_custom_1',
              fromNode: 'group_act1',
              toNode: `node_${c1.id}`,
              label: 'ref',
            },
          ],
        },
      },
    }

    const synced = syncCanvasPositionsToDocument(doc, {
      [c1.id]: { x: 120.4, y: 80.7 },
      [c2.id]: { x: 520, y: 240 },
    })

    expect(synced.extensionsUsed).toContain('auf_canvas_view')
    expect(synced.views?.canvas?.schema).toBe('jsoncanvas/1.0')
    expect(synced.views?.canvas?.nodes).toHaveLength(3)
    expect(synced.views?.canvas?.nodes.some((n) => n.id === 'group_act1')).toBe(true)
    expect(synced.views?.canvas?.edges.some((e) => e.id === 'edge_custom_1')).toBe(true)
    expect(
      synced.views?.canvas?.edges.some(
        (e) => e.fromNode === `node_${c1.id}` && e.toNode === `node_${c2.id}`,
      ),
    ).toBe(true)

    const extracted = extractCanvasPositions(synced)
    expect(extracted[c1.id]).toEqual({ x: 120, y: 81 })
    expect(extracted[c2.id]).toEqual({ x: 520, y: 240 })
  })

  it('prefers views.canvas over legacy localStorage positions while falling back for unmapped cuts', () => {
    const base = createEmptyStoryboard('proj-legacy')
    const c1 = createEmptyCut(0)
    const c2 = createEmptyCut(1)
    const doc = {
      ...base,
      cuts: [c1, c2],
      views: {
        canvas: {
          schema: 'jsoncanvas/1.0' as const,
          nodes: [{ id: `node_${c1.id}`, type: 'cut' as const, cutId: c1.id, x: 400, y: 300 }],
          edges: [],
        },
      },
    }

    const merged = extractCanvasPositions(doc, {
      [c1.id]: { x: 10, y: 20 },
      [c2.id]: { x: 90, y: 110 },
    })
    expect(merged[c1.id]).toEqual({ x: 400, y: 300 })
    expect(merged[c2.id]).toEqual({ x: 90, y: 110 })

    const auto = buildAutoLayoutPositions(doc)
    expect(auto[c1.id]).toEqual({ x: 60, y: 60 })
    expect(auto[c2.id]).toEqual({ x: 360, y: 60 })
  })

  it('collects auf-asset:// URIs across cuts, audioTracks, and root assets only', () => {
    const base = createEmptyStoryboard('proj-assets')
    const c1 = createEmptyCut(0, {
      visuals: {
        candidates: [
          {
            id: 'cand-1',
            kind: 'image',
            url: 'auf-asset://assets/aaa111.webp',
            assetId: 'ast_1',
            source: 'upload',
            createdAt: 1,
          },
          {
            id: 'cand-2',
            kind: 'image',
            url: 'https://example.com/pic.png',
            source: 'external',
            createdAt: 2,
          },
        ],
        overlays: [],
      },
    })
    const doc = {
      ...base,
      cuts: [c1],
      audioTracks: [
        {
          id: 'trk-1',
          name: 'BGM',
          role: 'music' as const,
          clips: [
            {
              id: 'clip-1',
              uri: 'auf-asset://assets/bgm222.mp3',
              startMs: 0,
              durationMs: 4000,
            },
          ],
        },
      ],
    }

    const uris = collectReferencedAssetUris(doc)
    expect([...uris].sort()).toEqual([
      'auf-asset://assets/aaa111.webp',
      'auf-asset://assets/bgm222.mp3',
    ])
  })
})
