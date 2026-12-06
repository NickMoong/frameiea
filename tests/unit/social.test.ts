import { describe, expect, it } from 'vitest'
import {
  getChannelCredentialStatus,
  maskSecret,
  parseEnvContent,
} from '../../social/lib/env.mjs'
import {
  buildOAuth1Header,
  extractBlueskyFacets,
  publishPost,
} from '../../social/lib/publishers/index.mjs'
import {
  buildUtmUrl,
  getEnrichedChannels,
  loadPosts,
  loadProfileKit,
  loadRegistry,
  mintPromoStoryboardUrl,
  renderPostForChannel,
} from '../../social/lib/store.mjs'
import { buildLinksHtml } from '../../social/scripts/sync-site.mjs'

describe('Frameiea Social Command Center', () => {
  it('defines all 17 channels with unique IDs and valid profile bios within character limits', () => {
    const registry = loadRegistry()
    const kit = loadProfileKit()
    const channels = getEnrichedChannels({ env: {} })

    expect(registry.primaryHandle).toBe('frameiea')
    expect(channels.length).toBeGreaterThanOrEqual(15)

    const ids = new Set(channels.map((c) => c.id))
    expect(ids.size).toBe(channels.length)

    for (const ch of channels) {
      expect(ch.profileKit.bio.length).toBeGreaterThan(20)
      if (ch.limits?.bioMaxChars) {
        expect(
          ch.profileKit.bio.length,
          `${ch.id} bio exceeds bioMaxChars (${ch.profileKit.bio.length}/${ch.limits.bioMaxChars})`,
        ).toBeLessThanOrEqual(ch.limits.bioMaxChars)
      }
      expect(ch.profileKit.utmWebsiteUrl).toContain(`utm_source=${ch.id}`)
    }

    expect(kit.assetsManifest.length).toBe(9)
  })

  it('preserves #share= hash fragments when appending UTM parameters', () => {
    const url = buildUtmUrl('https://frameiea.com/#share=v1.abc123', {
      source: 'x',
      medium: 'social',
      campaign: 'launch',
      content: 'post-1',
    })
    expect(url).toBe(
      'https://frameiea.com/?utm_source=x&utm_medium=social&utm_campaign=launch&utm_content=post-1#share=v1.abc123',
    )
  })

  it('mints live Frameiea #share= storyboard URLs from promo specs', () => {
    const minted = mintPromoStoryboardUrl(
      {
        title: 'Promo Test',
        format: 'shorts',
        script: 'Opening shot\n"Hook line!"\n\nSecond shot',
      },
      { source: 'bluesky', medium: 'social', campaign: 'test' },
    )
    expect(minted).not.toBeNull()
    expect(minted?.url).toContain('https://frameiea.com/?utm_source=bluesky')
    expect(minted?.url).toContain('#share=v1.')
    expect(minted?.cutCount).toBe(2)
    expect(minted?.tooLarge).toBe(false)
  })

  it('validates every campaign post across all of its target channels with zero validation errors', () => {
    const channels = getEnrichedChannels({ env: {} })
    const posts = loadPosts()
    expect(posts.length).toBeGreaterThanOrEqual(8)

    for (const post of posts) {
      expect(post.channels.length).toBeGreaterThan(0)
      for (const chId of post.channels) {
        const ch = channels.find((c) => c.id === chId)
        expect(ch, `Unknown channel ${chId} in post ${post.id}`).toBeDefined()
        const rendered = renderPostForChannel(post, ch!)
        expect(
          rendered.validation.errors,
          `Validation errors for ${post.id} -> ${chId}: ${rendered.validation.errors.join('; ')}`,
        ).toEqual([])
      }
    }
  })

  it('parses .env content, masks secrets, and checks channel credentials', () => {
    const parsed = parseEnvContent(`
      # comment
      BSKY_IDENTIFIER=frameiea.bsky.social
      BSKY_APP_PASSWORD="abcd-efgh-ijkl-mnop"
    `)
    expect(parsed.BSKY_IDENTIFIER).toBe('frameiea.bsky.social')
    expect(parsed.BSKY_APP_PASSWORD).toBe('abcd-efgh-ijkl-mnop')
    expect(maskSecret('abcd-efgh-ijkl-mnop')).toBe('abc••••nop')

    const bsky = getEnrichedChannels({ env: parsed }).find((c) => c.id === 'bluesky')!
    expect(getChannelCredentialStatus(bsky, parsed).configured).toBe(true)
    expect(getChannelCredentialStatus(bsky, {}).configured).toBe(false)
  })

  it('builds valid RFC 5849 OAuth 1.0a headers and UTF-8 byte-indexed Bluesky facets', () => {
    const auth = buildOAuth1Header({
      method: 'POST',
      url: 'https://api.x.com/2/tweets',
      consumerKey: 'ck',
      consumerSecret: 'cs',
      token: 'tk',
      tokenSecret: 'ts',
    })
    expect(auth.startsWith('OAuth ')).toBe(true)
    expect(auth).toContain('oauth_signature_method="HMAC-SHA1"')
    expect(auth).toContain('oauth_signature=')

    const text = '프레임이아 오픈소스 https://frameiea.com/ #Frameiea'
    const facets = extractBlueskyFacets(text)
    expect(facets.length).toBe(2)

    const buf = Buffer.from(text, 'utf8')
    const linkSlice = buf
      .subarray(facets[0].index.byteStart, facets[0].index.byteEnd)
      .toString('utf8')
    const tagSlice = buf
      .subarray(facets[1].index.byteStart, facets[1].index.byteEnd)
      .toString('utf8')
    expect(linkSlice).toBe('https://frameiea.com/')
    expect(tagSlice).toBe('#Frameiea')
  })

  it('supports dry-run multi-channel publishing without external API calls', async () => {
    const res = await publishPost({
      postId: 'launch-global-x-bsky',
      channelIds: ['x', 'bluesky', 'discord'],
      dryRun: true,
      env: {},
    })
    expect(res.dryRun).toBe(true)
    expect(res.results.length).toBe(3)
    for (const item of res.results) {
      expect(item.ok).toBe(true)
      expect(item.status).toBe('dry_run_ok')
    }
  })

  it('builds clean frameiea.com/links HTML including active channels', () => {
    const registry = loadRegistry()
    const html = buildLinksHtml(
      [
        {
          id: 'mastodon',
          name: 'Mastodon',
          category: 'open_web',
          desiredHandle: '@frameiea@mastodon.social',
          state: {
            handle: '@frameiea@mastodon.social',
            profileUrl: 'https://mastodon.social/@frameiea',
          },
        },
      ],
      registry,
    )
    expect(html).toContain('Frameiea — Official Links')
    expect(html).toContain('https://mastodon.social/@frameiea')
    expect(html).toContain('rel="me noopener noreferrer"')
  })
})
