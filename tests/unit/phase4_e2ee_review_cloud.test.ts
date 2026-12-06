import { describe, expect, it } from 'vitest'
import { IndexedDBAssetStore, type AssetKvBackend } from '@/adapters/assetStore'
import {
  CloudSyncWorkspaceAdapter,
  ProgressiveAuthAdapter,
  getDefaultCloudConfig,
  type CloudKvBackend,
  type CloudSandboxState,
} from '@/adapters/cloudSyncAdapter'
import {
  E2EEShortLinkShareAdapter,
  createEncryptedAufzBundle,
  decryptEncryptedAufzBundle,
} from '@/adapters/e2eeShareAdapter'
import { IndexedDBWorkspaceAdapter, type WorkspaceKvBackend } from '@/adapters/indexedDbWorkspace'
import { SnapshotStore, type SnapshotKvBackend } from '@/adapters/snapshotStore'
import {
  buildE2eeShareUrl,
  decryptBytesE2ee,
  decryptJsonE2ee,
  encryptBytesE2ee,
  encryptJsonE2ee,
  generateE2eeKey,
  isE2eeEnvelope,
  parseE2eeShareLocation,
} from '@/core/e2ee'
import {
  getBoardPrivacyMode,
  getReviewComments,
  opAddReviewComment,
  opRemoveReviewComment,
  opReplyReviewComment,
  opSetBoardPrivacyMode,
  opToggleResolveReviewComment,
} from '@/core/review'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'
import { diffStoryboardSnapshots } from '@/core/snapshots'
import type { StoryboardDocument } from '@/types/storyboard'

function createMemKv<T = unknown>(): CloudKvBackend &
  SnapshotKvBackend &
  WorkspaceKvBackend &
  AssetKvBackend {
  const map = new Map<string, T>()
  return {
    async get<V>(key: string) {
      return map.get(key) as V | undefined
    },
    async set<V>(key: string, value: V) {
      map.set(key, value as unknown as T)
    },
    async del(key: string) {
      map.delete(key)
    },
    async keys() {
      return [...map.keys()]
    },
  }
}

function makeSampleDoc(id = 'sb_p4'): StoryboardDocument {
  return {
    ...createEmptyStoryboard(id, {
      title: 'Secret Webtoon Ep.01',
      activeFormat: 'webtoon',
      defaultAspectRatio: 'webtoon',
    }),
    cuts: [
      createEmptyCut(0, {
        direction: { shotSize: 'EWS', durationMs: 2500 },
        narrative: {
          act: 'intro',
          action: 'Secret rooftop opening scene',
          dialogue: 'Nobody must see this draft.',
          narration: '',
          sfx: '',
          caption: '',
        },
      }),
      createEmptyCut(1, {
        direction: { shotSize: 'CU', durationMs: 3000 },
        narrative: {
          act: 'tension',
          action: 'Close-up on mysterious keycard',
          dialogue: '',
          narration: '',
          sfx: 'Beep!',
          caption: '',
        },
      }),
    ],
  }
}

describe('Phase 4: Zero-Knowledge E2EE, Async Pin Review, Version Diff & Hybrid Cloud Sync', () => {
  it('encrypts & decrypts binary and JSON payloads with AES-256-GCM and rejects wrong keys or tampering', async () => {
    const secretText = 'Top-secret unreleased webtoon manuscript!'
    const plainBytes = new TextEncoder().encode(secretText)
    const { envelopeBytes, keyBase64Url } = await encryptBytesE2ee(plainBytes)

    expect(isE2eeEnvelope(envelopeBytes)).toBe(true)
    expect(keyBase64Url.length).toBe(43) // 256-bit key in base64url
    // Ciphertext must NOT contain plaintext bytes
    expect(new TextDecoder().decode(envelopeBytes)).not.toContain('Top-secret')

    const decrypted = await decryptBytesE2ee(envelopeBytes, keyBase64Url)
    expect(new TextDecoder().decode(decrypted)).toBe(secretText)

    // Wrong key fails authentication
    const wrong = await generateE2eeKey()
    await expect(decryptBytesE2ee(envelopeBytes, wrong.keyBase64Url)).rejects.toThrow()

    // Tampered ciphertext byte fails GCM tag
    const tampered = new Uint8Array(envelopeBytes)
    tampered[tampered.length - 1] ^= 0xff
    await expect(decryptBytesE2ee(tampered, keyBase64Url)).rejects.toThrow()

    // JSON helper + URL fragment parsing
    const jsonEnc = await encryptJsonE2ee({ hello: 'frameiea', cuts: 3 })
    const jsonDec = await decryptJsonE2ee<{ hello: string; cuts: number }>(
      jsonEnc.envelopeBytes,
      jsonEnc.keyBase64Url,
    )
    expect(jsonDec).toEqual({ hello: 'frameiea', cuts: 3 })

    const url = buildE2eeShareUrl('https://frameiea.com', 'sh_abc123', keyBase64Url)
    const parsedUrl = new URL(url)
    expect(parsedUrl.pathname).toBe('/s/sh_abc123')
    expect(parsedUrl.hash).toBe(`#key=${keyBase64Url}`)
    expect(parseE2eeShareLocation(parsedUrl.pathname, parsedUrl.hash)).toEqual({
      shareId: 'sh_abc123',
      keyBase64Url,
    })
  })

  it('publishes & resolves media-rich E2EE short links where server only sees opaque ciphertext', async () => {
    const assetsA = new IndexedDBAssetStore(createMemKv())
    const assetsB = new IndexedDBAssetStore(createMemKv())
    const imgBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4])
    const put = await assetsA.putBlob(new Blob([imgBytes], { type: 'image/png' }), {
      optimizeRaster: false,
    })

    const doc = makeSampleDoc('sb_e2ee_share')
    doc.assets = { [put.asset.id]: put.asset }
    doc.cuts[0].visuals.candidates = [
      {
        id: 'cand_1',
        kind: 'image',
        url: put.asset.uri,
        assetId: put.asset.id,
        source: 'upload',
        createdAt: Date.now(),
      },
    ]
    doc.cuts[0].visuals.activeCandidateId = 'cand_1'

    // Offline .aufz.enc round-trip
    const offlineBundle = await createEncryptedAufzBundle(doc, assetsA)
    expect(isE2eeEnvelope(offlineBundle.envelopeBytes)).toBe(true)
    expect(offlineBundle.assetCount).toBe(1)
    const restoredOffline = await decryptEncryptedAufzBundle(
      offlineBundle.envelopeBytes,
      offlineBundle.keyBase64Url,
      assetsB,
    )
    expect(restoredOffline.doc.title).toBe('Secret Webtoon Ep.01')
    expect(restoredOffline.restoredAssetsCount).toBe(1)

    // E2EE Short-Link HTTP round-trip (verify server receives ZERO plaintext & ZERO key)
    const serverStore = new Map<string, Uint8Array>()
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input)
      if (url.endsWith('/shares') && init?.method === 'POST') {
        const bodyBlob = init.body as Blob
        const bytes = new Uint8Array(await bodyBlob.arrayBuffer())
        // Zero-knowledge assertion: server payload is encrypted envelope with no plaintext title
        expect(isE2eeEnvelope(bytes)).toBe(true)
        expect(new TextDecoder().decode(bytes)).not.toContain('Secret Webtoon')
        serverStore.set('sh_e2ee_99', bytes)
        return new Response(JSON.stringify({ shareId: 'sh_e2ee_99' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.endsWith('/shares/sh_e2ee_99') && init?.method === 'GET') {
        const bytes = serverStore.get('sh_e2ee_99')!
        return new Response(bytes, { status: 200 })
      }
      return new Response('Not Found', { status: 404 })
    }

    const adapter = new E2EEShortLinkShareAdapter({
      endpointUrl: 'https://share.frameiea.test',
      viewerOrigin: 'https://frameiea.com',
      fetchImpl: mockFetch,
    })

    const published = await adapter.publish(doc, assetsA, 'e2ee_link')
    expect(published.url).toMatch(/^https:\/\/frameiea\.com\/s\/sh_e2ee_99#key=/)
    expect(published.strippedAssetsCount).toBe(0)

    const assetsC = new IndexedDBAssetStore(createMemKv())
    const resolved = await adapter.resolve(published.url, assetsC)
    expect(resolved?.doc.title).toBe('Secret Webtoon Ep.01')
    expect(resolved?.readOnly).toBe(true)
    const restoredBlob = await assetsC.getBlob(put.asset.uri)
    expect(restoredBlob).not.toBeNull()
  })

  it('supports AUF v3 pin comments, replies, resolve/reopen, and Cut-Level Snapshot Diff', async () => {
    let doc = makeSampleDoc('sb_review')
    expect(getBoardPrivacyMode(doc)).toBe('e2ee_private')

    doc = opSetBoardPrivacyMode(doc, 'collab_review')
    expect(getBoardPrivacyMode(doc)).toBe('collab_review')

    const { doc: withPin, commentId } = opAddReviewComment(doc, {
      cutId: doc.cuts[0].id,
      x: 32.5,
      y: 64.2,
      author: 'Director Kim',
      text: 'Tighten crop on the rooftop silhouette',
    })
    expect(getReviewComments(withPin)).toHaveLength(1)

    const withReply = opReplyReviewComment(withPin, commentId, 'Artist Lee', 'Done in v2!')
    expect(getReviewComments(withReply)[0].replies).toHaveLength(1)

    const resolvedDoc = opToggleResolveReviewComment(withReply, commentId)
    expect(getReviewComments(resolvedDoc)[0].resolved).toBe(true)

    const removedDoc = opRemoveReviewComment(resolvedDoc, commentId)
    expect(getReviewComments(removedDoc)).toHaveLength(0)

    // Snapshot Store & Structural Diff
    const snapStore = new SnapshotStore(createMemKv())
    const { snapshot } = await snapStore.saveSnapshot(doc, 'v1 Rough Conti')
    expect(snapshot.cutCount).toBe(2)

    const editedDoc: StoryboardDocument = {
      ...doc,
      cuts: [
        {
          ...doc.cuts[0],
          direction: { ...doc.cuts[0].direction, shotSize: 'CU', durationMs: 3500 },
          narrative: { ...doc.cuts[0].narrative, action: 'Updated closer rooftop opening' },
        },
        doc.cuts[1],
        createEmptyCut(2, {
          direction: { shotSize: 'WS', durationMs: 2000 },
          narrative: { act: 'climax', action: 'New cliffhanger cut', dialogue: '', narration: '', sfx: '', caption: '' },
        }),
      ],
    }

    const diff = diffStoryboardSnapshots(snapshot.doc, editedDoc)
    expect(diff.added).toBe(1)
    expect(diff.modified).toBe(1)
    expect(diff.removed).toBe(0)
    expect(diff.unchanged).toBe(1)
    expect(diff.durationDeltaMs).toBe(3000) // +1000ms on cut 0, +2000ms on cut 2
    const modItem = diff.items.find((i) => i.status === 'modified')
    expect(modItem?.changedFields).toEqual(expect.arrayContaining(['action', 'shotSize', 'durationMs']))
  })

  it('runs Hybrid Privacy Cloud Sync (E2EE vs Collab), Safe LWW Conflict Copies, Offline Queue & Non-Destructive Migration', async () => {
    const cloudKv = createMemKv()
    const localKv = createMemKv()
    const assets = new IndexedDBAssetStore(createMemKv())
    const localAdapter = new IndexedDBWorkspaceAdapter(localKv, assets)

    const localDoc = makeSampleDoc('sb_local_1')
    await localAdapter.saveProject(localDoc)

    let online = true
    const cloudAdapter = new CloudSyncWorkspaceAdapter({
      config: getDefaultCloudConfig(),
      kv: cloudKv,
      assets,
      isOnline: () => online,
    })
    const auth = new ProgressiveAuthAdapter({
      getCloudSync: () => cloudAdapter,
      localWorkspace: localAdapter,
    })

    // 1) Progressive Sign-In + Non-Destructive Local Migration
    const session = await auth.signIn('github', { displayName: 'Indie Creator' })
    expect(session.provider).toBe('github')
    const migration = await auth.migrateLocalProjects([])
    expect(migration.migrated).toBe(1)
    // Local IndexedDB copy stays untouched!
    expect(await localAdapter.listProjects()).toHaveLength(1)

    // Verify E2EE private board is encrypted at rest inside remote sandbox KV!
    const rawSandbox = await cloudKv.get<CloudSandboxState>('frameiea:cloud-sandbox:v1')
    expect(rawSandbox?.records[localDoc.id]?.encrypted).toBe(true)
    expect(rawSandbox?.records[localDoc.id]?.payload).not.toContain('Secret Webtoon')

    // Load back decrypts cleanly
    const loaded = await cloudAdapter.loadProject(localDoc.id)
    expect(loaded?.doc.title).toBe('Secret Webtoon Ep.01')

    // 2) Safe LWW Conflict Copy when expectedBaseRev mismatches remote revision
    const conflictingEdit: StoryboardDocument = {
      ...localDoc,
      title: 'Device B Conflicting Edit',
      updatedAt: Date.now() + 5000,
    }
    const conflictRes = await cloudAdapter.saveProject(conflictingEdit, 'rev_stale_device_a')
    expect(conflictRes.status).toBe('conflict_copied')
    expect(conflictRes.projects.length).toBe(2)

    // 3) Offline Queue -> auto-flush when back online
    online = false
    const offlineDoc: StoryboardDocument = {
      ...opSetBoardPrivacyMode(localDoc, 'collab_review'),
      title: 'Offline Queued Collab Edit',
      updatedAt: Date.now() + 10_000,
    }
    await expect(cloudAdapter.saveProject(offlineDoc)).rejects.toThrow(/Offline/i)
    expect(await cloudAdapter.getOfflineQueue()).toHaveLength(1)

    online = true
    const flushed = await cloudAdapter.flushOfflineQueue()
    expect(flushed.flushed).toBe(1)
    expect(flushed.remaining).toBe(0)
    const refreshedSandbox = await cloudKv.get<CloudSandboxState>('frameiea:cloud-sandbox:v1')
    expect(refreshedSandbox?.records[localDoc.id]?.encrypted).toBe(false)
    expect(refreshedSandbox?.records[localDoc.id]?.privacyMode).toBe('collab_review')
  })
})
