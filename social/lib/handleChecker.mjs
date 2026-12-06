/**
 * Polite, public-endpoint handle availability checker for `frameiea`.
 * Never bypasses logins, CAPTCHAs, or anti-bot walls: platforms that require
 * authenticated checks are transparently reported as `verify_manually`.
 */
import { getEnrichedChannels, saveAccountState } from './store.mjs'

const USER_AGENT = 'Frameiea-Brand-Check/1.0 (+https://frameiea.com/)'

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json, text/html;q=0.9',
        ...(options.headers || {}),
      },
    })
  } finally {
    clearTimeout(timer)
  }
}

async function checkSingleChannel(channel, rawHandle = 'frameiea') {
  const handle = rawHandle.replace(/^@/, '').replace(/^u\//, '').toLowerCase()
  const checkedAt = new Date().toISOString()

  try {
    switch (channel.id) {
      case 'bluesky': {
        const res = await fetchWithTimeout(
          `https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(`${handle}.bsky.social`)}`,
        )
        if (res.status === 400 || res.status === 404) {
          return {
            channelId: channel.id,
            handle: `@${handle}.bsky.social (and @frameiea.com via DNS)`,
            status: 'available',
            detail: 'AT Protocol resolveHandle returned not found (handle available)',
            checkedAt,
          }
        }
        if (res.ok) {
          return {
            channelId: channel.id,
            handle: `@${handle}.bsky.social`,
            status: 'taken',
            detail: 'Existing DID resolved for handle',
            checkedAt,
          }
        }
        return { channelId: channel.id, handle, status: 'verify_manually', detail: `HTTP ${res.status}`, checkedAt }
      }

      case 'devto': {
        const res = await fetchWithTimeout(
          `https://dev.to/api/users/by_username?url=${encodeURIComponent(handle)}`,
        )
        if (res.status === 404) {
          return { channelId: channel.id, handle: `@${handle}`, status: 'available', detail: 'Forem user API returned 404', checkedAt }
        }
        if (res.ok) {
          return { channelId: channel.id, handle: `@${handle}`, status: 'taken', detail: 'User already registered on Dev.to', checkedAt }
        }
        return { channelId: channel.id, handle: `@${handle}`, status: 'verify_manually', detail: `HTTP ${res.status}`, checkedAt }
      }

      case 'reddit': {
        const res = await fetchWithTimeout(
          `https://www.reddit.com/api/username_available.json?user=${encodeURIComponent(handle)}`,
        )
        if (res.ok) {
          const text = (await res.text()).trim()
          if (text === 'true') {
            return { channelId: channel.id, handle: `u/${handle}`, status: 'available', detail: 'Reddit username_available API returned true', checkedAt }
          }
          if (text === 'false') {
            return { channelId: channel.id, handle: `u/${handle}`, status: 'taken', detail: 'Reddit username already taken', checkedAt }
          }
        }
        return { channelId: channel.id, handle: `u/${handle}`, status: 'verify_manually', detail: `HTTP ${res.status}`, checkedAt }
      }

      case 'mastodon': {
        const res = await fetchWithTimeout(
          `https://mastodon.social/api/v1/accounts/lookup?acct=${encodeURIComponent(handle)}`,
        )
        if (res.status === 404) {
          return { channelId: channel.id, handle: `@${handle}@mastodon.social`, status: 'available', detail: 'Mastodon lookup returned 404', checkedAt }
        }
        if (res.ok) {
          return { channelId: channel.id, handle: `@${handle}@mastodon.social`, status: 'taken', detail: 'Account exists on mastodon.social', checkedAt }
        }
        return { channelId: channel.id, handle: `@${handle}@mastodon.social`, status: 'verify_manually', detail: `HTTP ${res.status}`, checkedAt }
      }

      case 'hashnode': {
        const res = await fetchWithTimeout('https://gql.hashnode.com/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: `query($username: String!) { user(username: $username) { id username } }`,
            variables: { username: handle },
          }),
        })
        if (res.ok) {
          const json = await res.json()
          if (json?.data?.user === null) {
            return { channelId: channel.id, handle: `@${handle}`, status: 'available', detail: 'Hashnode GraphQL returned user=null', checkedAt }
          }
          if (json?.data?.user?.id) {
            return { channelId: channel.id, handle: `@${handle}`, status: 'taken', detail: 'Username exists on Hashnode', checkedAt }
          }
        }
        return { channelId: channel.id, handle: `@${handle}`, status: 'verify_manually', detail: `HTTP ${res.status}`, checkedAt }
      }

      case 'youtube': {
        const res = await fetchWithTimeout(`https://www.youtube.com/@${encodeURIComponent(handle)}`, {
          redirect: 'follow',
        })
        if (res.status === 404) {
          return { channelId: channel.id, handle: `@${handle}`, status: 'available', detail: 'YouTube handle URL returned 404', checkedAt }
        }
        if (res.status === 200) {
          const html = await res.text()
          if (html.includes('404 Not Found') || !html.includes(`/@${handle}`)) {
            return { channelId: channel.id, handle: `@${handle}`, status: 'verify_manually', detail: 'Check inside YouTube Studio during handle claim', checkedAt }
          }
          return { channelId: channel.id, handle: `@${handle}`, status: 'taken', detail: 'Channel page exists at /@handle', checkedAt }
        }
        return { channelId: channel.id, handle: `@${handle}`, status: 'verify_manually', detail: `HTTP ${res.status}`, checkedAt }
      }

      case 'naver_blog': {
        const res = await fetchWithTimeout(`https://velog.io/@${encodeURIComponent(handle)}`)
        if (res.status === 404) {
          return { channelId: channel.id, handle: `velog.io/@${handle}`, status: 'available', detail: 'Velog profile returned 404 (Naver Blog ID verify during signup)', checkedAt }
        }
        if (res.status === 200) {
          return { channelId: channel.id, handle: `velog.io/@${handle}`, status: 'taken', detail: 'Velog profile exists', checkedAt }
        }
        return { channelId: channel.id, handle: `@${handle}`, status: 'verify_manually', detail: `HTTP ${res.status}`, checkedAt }
      }

      default: {
        return {
          channelId: channel.id,
          handle: channel.desiredHandle,
          status: 'verify_manually',
          detail: 'Requires authenticated signup flow to verify exact availability',
          checkedAt,
        }
      }
    }
  } catch (err) {
    return {
      channelId: channel.id,
      handle: channel.desiredHandle,
      status: 'verify_manually',
      detail: err?.name === 'AbortError' ? 'Request timed out' : String(err?.message || err),
      checkedAt,
    }
  }
}

export async function checkAllHandles({ handle = 'frameiea', persist = true } = {}) {
  const channels = getEnrichedChannels()
  const results = await Promise.all(channels.map((ch) => checkSingleChannel(ch, handle)))

  if (persist) {
    for (const res of results) {
      saveAccountState(res.channelId, { handleCheck: res })
    }
  }

  return results
}
