import { describe, expect, it } from 'vitest'
import { IndexedDBAssetStore, type AssetKvBackend } from '@/adapters/assetStore'
import { ProjectLibraryStore, type LibraryKvBackend } from '@/adapters/libraryStore'
import { getVisibleOverlaysForFormat, projectStoryForFormat } from '@/core/formats'
import {
  opAddScene,
  opAssignCutToScene,
  opClearCutFormatOverride,
  opRemoveScene,
  opSetCutFormatOverride,
  opToggleCutFormatHiddenOverlay,
  opUpdateScene,
} from '@/core/ops'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'

function createMemKv(): AssetKvBackend & LibraryKvBackend {
  const map = new Map<string, unknown>()
  return {
    get: async <T>(k: string) => map.get(k) as T | undefined,
    set: async (k: string, v: unknown) => {
      map.set(k, v)
    },
    del: async (k: string) => {
      map.delete(k)
    },
    keys: async () => [...map.keys()],
  }
}

describe('Phase 2: Scene hierarchy, formatOverrides & Series Asset Library', () => {
  it('manages AUF v3 scenes with bidirectional cut links and preserves cuts when removing a scene', () => {
    const base = createEmptyStoryboard('series-neon', { title: 'EP.01' })
    const c1 = createEmptyCut(0, { narrative: { action: 'Beat 1' } })
    const c2 = createEmptyCut(1, { narrative: { action: 'Beat 2' } })
    const doc0 = { ...base, cuts: [c1, c2] }

    const { doc: doc1, sceneId: sc1 } = opAddScene(doc0, {
      heading: 'INT. ALLEY - NIGHT',
      cutIds: [c1.id],
    })
    expect(doc1.scenes).toHaveLength(1)
    expect(doc1.scenes?.[0].cutIds).toEqual([c1.id])
    expect(doc1.cuts[0].sceneId).toBe(sc1)
    expect(doc1.cuts[1].sceneId).toBeUndefined()

    const doc2 = opUpdateScene(doc1, sc1, { heading: 'EXT. ROOFTOP - RAIN' })
    expect(doc2.scenes?.[0].heading).toBe('EXT. ROOFTOP - RAIN')

    const doc3 = opAssignCutToScene(doc2, c2.id, sc1)
    expect(doc3.scenes?.[0].cutIds).toEqual([c1.id, c2.id])
    expect(doc3.cuts[1].sceneId).toBe(sc1)

    // Unassign cut 1
    const doc4 = opAssignCutToScene(doc3, c1.id, null)
    expect(doc4.scenes?.[0].cutIds).toEqual([c2.id])
    expect(doc4.cuts[0].sceneId).toBeUndefined()

    // Removing scene keeps all cuts intact
    const doc5 = opRemoveScene(doc4, sc1)
    expect(doc5.scenes).toBeUndefined()
    expect(doc5.cuts).toHaveLength(2)
    expect(doc5.cuts[1].sceneId).toBeUndefined()
  })

  it('applies non-destructive formatOverrides (focalPoint, cropZoom, hiddenOverlayIds) per format without mutating other formats', () => {
    const base = createEmptyStoryboard('series-multi', { title: 'Cross Format' })
    const c1 = createEmptyCut(0, {
      visuals: {
        candidates: [],
        overlays: [
          {
            id: 'ov-bottom',
            type: 'speech_bubble',
            x: 50,
            y: 85, // collides with Shorts bottom HUD
            text: 'Watch out!',
          },
          {
            id: 'ov-top',
            type: 'narration_box',
            x: 50,
            y: 18,
            text: 'Midnight.',
          },
        ],
      },
    })
    const doc0 = { ...base, cuts: [c1] }

    // Before hiding, Shorts flags HUD collision
    const shortsBefore = projectStoryForFormat(doc0, 'shorts')
    expect(shortsBefore.cuts[0].warnings).toContain('shorts_hud_collision')

    // Apply Shorts-only focalPoint, cropZoom, durationMs, and hide bottom bubble
    let doc1 = opSetCutFormatOverride(doc0, c1.id, 'shorts', {
      focalPoint: { x: 0.25, y: 0.75 },
      cropZoom: 1.4,
      durationMs: 1800,
    })
    doc1 = opToggleCutFormatHiddenOverlay(doc1, c1.id, 'shorts', 'ov-bottom')

    const shortsAfter = projectStoryForFormat(doc1, 'shorts')
    expect(shortsAfter.cuts[0].hasFormatOverride).toBe(true)
    expect(shortsAfter.cuts[0].focalPoint).toEqual({ x: 0.25, y: 0.75 })
    expect(shortsAfter.cuts[0].cropZoom).toBe(1.4)
    expect(shortsAfter.cuts[0].effectiveDurationMs).toBe(1800)
    expect(shortsAfter.cuts[0].hiddenOverlayIds).toEqual(['ov-bottom'])
    expect(shortsAfter.cuts[0].warnings).not.toContain('shorts_hud_collision')
    expect(getVisibleOverlaysForFormat(doc1.cuts[0], 'shorts').map((o) => o.id)).toEqual(['ov-top'])

    // Webtoon format remains completely unaffected
    const webtoonView = projectStoryForFormat(doc1, 'webtoon')
    expect(webtoonView.cuts[0].hasFormatOverride).toBe(false)
    expect(webtoonView.cuts[0].focalPoint).toBeUndefined()
    expect(getVisibleOverlaysForFormat(doc1.cuts[0], 'webtoon')).toHaveLength(2)

    // Clearing Shorts override restores base defaults
    const cleared = opClearCutFormatOverride(doc1, c1.id, 'shorts')
    expect(projectStoryForFormat(cleared, 'shorts').cuts[0].hasFormatOverride).toBe(false)
    expect(getVisibleOverlaysForFormat(cleared.cuts[0], 'shorts')).toHaveLength(2)
  })

  it('stores and filters Series Asset Library items across episodes and reports referenced auf-asset URIs', async () => {
    const kv = createMemKv()
    const assets = new IndexedDBAssetStore(kv)
    const library = new ProjectLibraryStore(kv, assets)

    const { item: vis1 } = await library.addItem({
      kind: 'visual',
      projectId: 'series-a',
      title: 'Lead Character Sheet',
      mediaKind: 'image',
      uri: 'auf-asset://assets/hero001.webp',
      assetId: 'ast_hero001',
    })
    await library.addItem({
      kind: 'style',
      projectId: 'series-a',
      title: 'Noir Rain Bible',
      styleBible: { visualStyle: '35mm neon noir', genre: 'Thriller' },
    })
    await library.addItem({
      kind: 'character',
      projectId: 'series-b',
      title: 'Other Series Hero',
      ref: { id: 'ref-b', title: 'Mira', type: 'Character' },
    })

    const seriesA = await library.listByProject('series-a')
    expect(seriesA).toHaveLength(2)
    const all = await library.listAll()
    expect(all).toHaveLength(3)

    const uris = await library.collectReferencedAssetUris()
    expect([...uris]).toEqual(['auf-asset://assets/hero001.webp'])

    const remaining = await library.removeItem(vis1.id)
    expect(remaining).toHaveLength(2)
    expect([...(await library.collectReferencedAssetUris())]).toEqual([])
  })
})
