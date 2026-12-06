import { describe, expect, it } from 'vitest'
import { zeroServerShareAdapter } from '@/adapters/zeroServerShare'
import { createShareLink, parseShareHash } from '@/core/shareLink'
import { createTemplateDocument, isStarterTemplateId, STARTER_TEMPLATES } from '@/core/templates'

describe('shareLink', () => {
  it('round-trips a storyboard document via #share= hash', async () => {
    const doc = createTemplateDocument('ai-shorts', 'ko')
    const result = await createShareLink(doc, 'https://frameiea.com/')

    expect(result.tooLarge).toBe(false)
    expect(result.strippedImagesCount).toBe(0)
    expect(result.url.startsWith('https://frameiea.com/#share=')).toBe(true)

    const decoded = await parseShareHash(result.hash)
    expect(decoded).not.toBeNull()
    expect(decoded?.title).toBe(doc.title)
    expect(decoded?.cuts.length).toBe(doc.cuts.length)
    expect(decoded?.styleBible?.visualStyle).toBe(doc.styleBible?.visualStyle)
    expect(decoded?.cuts[0]?.narrative.action).toBe(doc.cuts[0]?.narrative.action)
  })

  it('strips inline data-URL images while keeping external URLs', async () => {
    const doc = createTemplateDocument('webtoon-ep1', 'en')
    doc.cuts[0].visuals.candidates = [
      {
        id: 'cand-inline',
        kind: 'image',
        url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
        source: 'upload',
        createdAt: 1,
      },
      {
        id: 'cand-remote',
        kind: 'image',
        url: 'https://example.com/frame.png',
        source: 'external',
        createdAt: 2,
      },
    ]

    const result = await createShareLink(doc, 'https://frameiea.com/')
    expect(result.strippedImagesCount).toBe(1)

    const decoded = await parseShareHash(result.hash)
    expect(decoded?.cuts[0]?.visuals.candidates).toHaveLength(1)
    expect(decoded?.cuts[0]?.visuals.candidates[0]?.url).toBe('https://example.com/frame.png')
  })

  it('returns null for malformed share hashes', async () => {
    expect(await parseShareHash('')).toBeNull()
    expect(await parseShareHash('#share=invalid')).toBeNull()
    expect(await parseShareHash('#share=v1.not-valid-deflate')).toBeNull()
  })

  it('strips local auf-asset:// images/audio and prunes local doc.assets via ZeroServerShareAdapter', async () => {
    const doc = createTemplateDocument('webtoon-ep1', 'en')
    doc.assets = {
      ast_local: {
        id: 'ast_local',
        kind: 'image',
        mime: 'image/webp',
        uri: 'auf-asset://assets/abc123.webp',
      },
      ast_ext: {
        id: 'ast_ext',
        kind: 'image',
        mime: 'image/png',
        uri: 'https://cdn.example.com/ref.png',
      },
    }
    doc.cuts[0].visuals.candidates = [
      {
        id: 'cand-local-asset',
        kind: 'image',
        url: 'auf-asset://assets/abc123.webp',
        assetId: 'ast_local',
        source: 'upload',
        createdAt: 1,
      },
      {
        id: 'cand-remote',
        kind: 'image',
        url: 'https://cdn.example.com/ref.png',
        source: 'external',
        createdAt: 2,
      },
    ]
    doc.audioTracks = [
      {
        id: 'trk-bgm',
        name: 'BGM',
        role: 'music',
        clips: [
          {
            id: 'clip-local',
            uri: 'auf-asset://assets/bgm999.mp3',
            startMs: 0,
            durationMs: 3000,
          },
        ],
      },
    ]

    const published = await zeroServerShareAdapter.publish(
      doc,
      undefined,
      'url_hash',
      'https://frameiea.com/',
    )
    expect(published.strippedAssetsCount).toBe(1)
    expect(published.tooLarge).toBe(false)

    const resolved = await zeroServerShareAdapter.resolve(published.url)
    expect(resolved).not.toBeNull()
    expect(resolved?.readOnly).toBe(true)
    expect(resolved?.doc.cuts[0].visuals.candidates).toHaveLength(1)
    expect(resolved?.doc.cuts[0].visuals.candidates[0].url).toBe('https://cdn.example.com/ref.png')
    expect(resolved?.doc.audioTracks).toBeUndefined()
    expect(resolved?.doc.assets?.ast_local).toBeUndefined()
    expect(resolved?.doc.assets?.ast_ext?.uri).toBe('https://cdn.example.com/ref.png')
  })
})

describe('starter templates', () => {
  it('creates valid documents for every starter template in EN and KO', () => {
    for (const tpl of STARTER_TEMPLATES) {
      expect(isStarterTemplateId(tpl.id)).toBe(true)
      const enDoc = createTemplateDocument(tpl.id, 'en')
      const koDoc = createTemplateDocument(tpl.id, 'ko')
      expect(enDoc.cuts.length).toBeGreaterThanOrEqual(4)
      expect(koDoc.cuts.length).toBeGreaterThanOrEqual(4)
      expect(enDoc.activeFormat).toBe(tpl.format)
      expect(koDoc.activeFormat).toBe(tpl.format)
    }
    expect(isStarterTemplateId('non-existent')).toBe(false)
  })
})
