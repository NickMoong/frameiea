/**
 * Multi-channel official API & assisted manual publisher for Frameiea.
 * Zero external dependencies — built purely on Node.js 24 native fetch, FormData, Blob, and crypto.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { getChannelCredentialStatus, loadSocialEnv } from '../env.mjs'
import { PATHS } from '../paths.mjs'
import {
  appendPublishLog,
  findSuccessfulPublish,
  getEnrichedChannels,
  loadPosts,
  renderPostForChannel,
  upsertPost,
} from '../store.mjs'

function percentEncode(str) {
  return encodeURIComponent(String(str)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
}

/**
 * Generates an RFC 5849 OAuth 1.0a Authorization header (HMAC-SHA1) for X API v2 / v1.1.
 */
export function buildOAuth1Header({ method, url, consumerKey, consumerSecret, token, tokenSecret, extraParams = {} }) {
  const parsedUrl = new URL(url)
  const baseUrl = `${parsedUrl.origin}${parsedUrl.pathname}`

  const oauthParams = {
    oauth_consumer_key: consumerKey,
    oauth_nonce: crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_token: token,
    oauth_version: '1.0',
  }

  const allParams = []
  for (const [k, v] of parsedUrl.searchParams.entries()) {
    allParams.push([percentEncode(k), percentEncode(v)])
  }
  for (const [k, v] of Object.entries(extraParams)) {
    allParams.push([percentEncode(k), percentEncode(v)])
  }
  for (const [k, v] of Object.entries(oauthParams)) {
    allParams.push([percentEncode(k), percentEncode(v)])
  }

  allParams.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])))
  const paramString = allParams.map(([k, v]) => `${k}=${v}`).join('&')

  const signatureBase = [
    method.toUpperCase(),
    percentEncode(baseUrl),
    percentEncode(paramString),
  ].join('&')

  const signingKey = `${percentEncode(consumerSecret)}&${percentEncode(tokenSecret)}`
  const signature = crypto.createHmac('sha1', signingKey).update(signatureBase).digest('base64')

  const headerFields = {
    ...oauthParams,
    oauth_signature: signature,
  }

  const headerValue = Object.entries(headerFields)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${percentEncode(k)}="${percentEncode(v)}"`)
    .join(', ')

  return `OAuth ${headerValue}`
}

/**
 * Extracts AT Protocol UTF-8 byte-indexed facets for URLs and hashtags in Bluesky posts.
 */
export function extractBlueskyFacets(text) {
  const facets = []
  const encoder = new TextEncoder()
  const byteIndexOf = (charIndex) => encoder.encode(text.slice(0, charIndex)).length

  const urlRegex = /https?:\/\/[^\s)>"']+/g
  for (const match of text.matchAll(urlRegex)) {
    const uri = match[0].replace(/[.,!?;:]+$/, '')
    const startChar = match.index ?? 0
    const endChar = startChar + uri.length
    facets.push({
      index: { byteStart: byteIndexOf(startChar), byteEnd: byteIndexOf(endChar) },
      features: [{ $type: 'app.bsky.richtext.facet#link', uri }],
    })
  }

  const tagRegex = /(^|\s)#([a-zA-Z0-9_\u3131-\uD79D\u3040-\u30FF\u4E00-\u9FFF]+)/g
  for (const match of text.matchAll(tagRegex)) {
    const prefixLen = match[1].length
    const tag = match[2]
    const startChar = (match.index ?? 0) + prefixLen
    const endChar = startChar + 1 + tag.length
    facets.push({
      index: { byteStart: byteIndexOf(startChar), byteEnd: byteIndexOf(endChar) },
      features: [{ $type: 'app.bsky.richtext.facet#tag', tag }],
    })
  }

  return facets
}

function guessMime(filePath) {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.png') return 'image/png'
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.gif') return 'image/gif'
  if (ext === '.webp') return 'image/webp'
  return 'application/octet-stream'
}

function resolveExistingLocalMedia(mediaList = []) {
  return mediaList
    .filter((m) => typeof m === 'string' && !/^https?:\/\//i.test(m))
    .map((m) => path.resolve(PATHS.root, m))
    .filter((abs) => fs.existsSync(abs))
}

async function parseJsonOrText(res) {
  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    return { raw: text }
  }
}

// =============================================================================
// Platform Publishers
// =============================================================================

async function publishToX(rendered, env, { dryRun }) {
  const segments = rendered.thread && rendered.thread.length > 0 ? rendered.thread : [rendered.text]
  const localMedia = resolveExistingLocalMedia(rendered.media).slice(0, 4)

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      endpoint: 'POST https://api.x.com/2/tweets',
      payload: {
        segments,
        mediaFiles: localMedia.map((p) => path.relative(PATHS.root, p)),
      },
    }
  }

  const mediaIds = []
  for (const filePath of localMedia) {
    const uploadUrl = 'https://upload.twitter.com/1.1/media/upload.json'
    const authHeader = buildOAuth1Header({
      method: 'POST',
      url: uploadUrl,
      consumerKey: env.X_API_KEY,
      consumerSecret: env.X_API_SECRET,
      token: env.X_ACCESS_TOKEN,
      tokenSecret: env.X_ACCESS_SECRET,
    })
    const form = new FormData()
    form.append('media', new Blob([fs.readFileSync(filePath)], { type: guessMime(filePath) }), path.basename(filePath))
    const upRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: { Authorization: authHeader },
      body: form,
    })
    const upBody = await parseJsonOrText(upRes)
    if (!upRes.ok || !upBody.media_id_string) {
      throw new Error(`X media upload failed (${upRes.status}): ${JSON.stringify(upBody)}`)
    }
    mediaIds.push(upBody.media_id_string)
  }

  const tweetIds = []
  let previousId = null
  for (let i = 0; i < segments.length; i++) {
    const url = 'https://api.x.com/2/tweets'
    const body = { text: segments[i] }
    if (i === 0 && mediaIds.length > 0) {
      body.media = { media_ids: mediaIds }
    }
    if (previousId) {
      body.reply = { in_reply_to_tweet_id: previousId }
    }
    const authHeader = buildOAuth1Header({
      method: 'POST',
      url,
      consumerKey: env.X_API_KEY,
      consumerSecret: env.X_API_SECRET,
      token: env.X_ACCESS_TOKEN,
      tokenSecret: env.X_ACCESS_SECRET,
    })
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    const json = await parseJsonOrText(res)
    if (!res.ok || !json?.data?.id) {
      throw new Error(`X publish failed at segment ${i + 1} (${res.status}): ${JSON.stringify(json)}`)
    }
    previousId = json.data.id
    tweetIds.push(previousId)
  }

  return {
    ok: true,
    remoteId: tweetIds[0],
    remoteUrl: `https://x.com/i/web/status/${tweetIds[0]}`,
    extra: { tweetIds },
  }
}

async function publishToBluesky(rendered, env, { dryRun }) {
  const segments = rendered.thread && rendered.thread.length > 0 ? rendered.thread : [rendered.text]
  const localMedia = resolveExistingLocalMedia(rendered.media)
    .filter((p) => !p.endsWith('.gif'))
    .slice(0, 4)

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      endpoint: 'POST https://bsky.social/xrpc/com.atproto.repo.createRecord',
      payload: {
        segments: segments.map((s) => ({ text: s, facets: extractBlueskyFacets(s) })),
        mediaFiles: localMedia.map((p) => path.relative(PATHS.root, p)),
      },
    }
  }

  const sessionRes = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: env.BSKY_IDENTIFIER,
      password: env.BSKY_APP_PASSWORD,
    }),
  })
  const session = await parseJsonOrText(sessionRes)
  if (!sessionRes.ok || !session.accessJwt) {
    throw new Error(`Bluesky auth failed (${sessionRes.status}): ${JSON.stringify(session)}`)
  }

  const uploadedImages = []
  for (const filePath of localMedia) {
    const upRes = await fetch('https://bsky.social/xrpc/com.atproto.repo.uploadBlob', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.accessJwt}`,
        'Content-Type': guessMime(filePath),
      },
      body: fs.readFileSync(filePath),
    })
    const upJson = await parseJsonOrText(upRes)
    if (!upRes.ok || !upJson.blob) {
      throw new Error(`Bluesky blob upload failed (${upRes.status}): ${JSON.stringify(upJson)}`)
    }
    uploadedImages.push({ alt: rendered.title || 'Frameiea preview', image: upJson.blob })
  }

  let rootRef = null
  let parentRef = null
  const uris = []

  for (let i = 0; i < segments.length; i++) {
    const record = {
      $type: 'app.bsky.feed.post',
      text: segments[i],
      facets: extractBlueskyFacets(segments[i]),
      createdAt: new Date().toISOString(),
    }
    if (i === 0 && uploadedImages.length > 0) {
      record.embed = { $type: 'app.bsky.embed.images', images: uploadedImages }
    } else if (i === 0 && (rendered.shareUrl || rendered.targetUrl)) {
      record.embed = {
        $type: 'app.bsky.embed.external',
        external: {
          uri: rendered.shareUrl || rendered.targetUrl,
          title: rendered.title || 'Frameiea Interactive Storyboard',
          description: 'Open & remix this live storyboard in Frameiea (no login, 100% free).',
        },
      }
    }
    if (rootRef && parentRef) {
      record.reply = { root: rootRef, parent: parentRef }
    }

    const res = await fetch('https://bsky.social/xrpc/com.atproto.repo.createRecord', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.accessJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        repo: session.did,
        collection: 'app.bsky.feed.post',
        record,
      }),
    })
    const json = await parseJsonOrText(res)
    if (!res.ok || !json.uri) {
      throw new Error(`Bluesky post failed (${res.status}): ${JSON.stringify(json)}`)
    }
    const ref = { uri: json.uri, cid: json.cid }
    if (!rootRef) rootRef = ref
    parentRef = ref
    uris.push(json.uri)
  }

  const rkey = uris[0].split('/').pop()
  return {
    ok: true,
    remoteId: uris[0],
    remoteUrl: `https://bsky.app/profile/${session.handle}/post/${rkey}`,
    extra: { uris },
  }
}

async function publishToThreads(rendered, env, { dryRun }) {
  const segments = rendered.thread && rendered.thread.length > 0 ? rendered.thread : [rendered.text]
  const imageUrl = rendered.publicImageUrl || rendered.media.find((m) => /^https?:\/\//i.test(m)) || null

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      endpoint: `POST https://graph.threads.net/v1.0/${env.THREADS_USER_ID || '<THREADS_USER_ID>'}/threads`,
      payload: { segments, imageUrl },
    }
  }

  let replyToId = null
  const publishedIds = []

  for (let i = 0; i < segments.length; i++) {
    const params = new URLSearchParams({
      media_type: i === 0 && imageUrl ? 'IMAGE' : 'TEXT',
      text: segments[i],
      access_token: env.THREADS_ACCESS_TOKEN,
    })
    if (i === 0 && imageUrl) params.set('image_url', imageUrl)
    if (replyToId) params.set('reply_to_id', replyToId)

    const createRes = await fetch(`https://graph.threads.net/v1.0/${env.THREADS_USER_ID}/threads`, {
      method: 'POST',
      body: params,
    })
    const created = await parseJsonOrText(createRes)
    if (!createRes.ok || !created.id) {
      throw new Error(`Threads container creation failed (${createRes.status}): ${JSON.stringify(created)}`)
    }

    const pubParams = new URLSearchParams({
      creation_id: created.id,
      access_token: env.THREADS_ACCESS_TOKEN,
    })
    const pubRes = await fetch(`https://graph.threads.net/v1.0/${env.THREADS_USER_ID}/threads_publish`, {
      method: 'POST',
      body: pubParams,
    })
    const published = await parseJsonOrText(pubRes)
    if (!pubRes.ok || !published.id) {
      throw new Error(`Threads publish failed (${pubRes.status}): ${JSON.stringify(published)}`)
    }
    replyToId = published.id
    publishedIds.push(published.id)
  }

  return {
    ok: true,
    remoteId: publishedIds[0],
    remoteUrl: `https://www.threads.net/@frameiea`,
    extra: { publishedIds },
  }
}

async function publishToInstagram(rendered, env, { dryRun }) {
  const imageUrl = rendered.publicImageUrl || rendered.media.find((m) => /^https?:\/\//i.test(m))
    || 'https://frameiea.com/og-image.png'

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      endpoint: `POST https://graph.facebook.com/v21.0/${env.INSTAGRAM_USER_ID || '<INSTAGRAM_USER_ID>'}/media`,
      payload: { image_url: imageUrl, caption: rendered.text },
    }
  }

  const createParams = new URLSearchParams({
    image_url: imageUrl,
    caption: rendered.text,
    access_token: env.INSTAGRAM_ACCESS_TOKEN,
  })
  const createRes = await fetch(`https://graph.facebook.com/v21.0/${env.INSTAGRAM_USER_ID}/media`, {
    method: 'POST',
    body: createParams,
  })
  const created = await parseJsonOrText(createRes)
  if (!createRes.ok || !created.id) {
    throw new Error(`Instagram container failed (${createRes.status}): ${JSON.stringify(created)}`)
  }

  const pubParams = new URLSearchParams({
    creation_id: created.id,
    access_token: env.INSTAGRAM_ACCESS_TOKEN,
  })
  const pubRes = await fetch(`https://graph.facebook.com/v21.0/${env.INSTAGRAM_USER_ID}/media_publish`, {
    method: 'POST',
    body: pubParams,
  })
  const published = await parseJsonOrText(pubRes)
  if (!pubRes.ok || !published.id) {
    throw new Error(`Instagram publish failed (${pubRes.status}): ${JSON.stringify(published)}`)
  }

  return {
    ok: true,
    remoteId: published.id,
    remoteUrl: 'https://www.instagram.com/frameiea/',
  }
}

async function publishToLinkedIn(rendered, env, { dryRun }) {
  const body = {
    author: env.LINKEDIN_AUTHOR_URN || 'urn:li:organization:<ID>',
    commentary: rendered.text,
    visibility: 'PUBLIC',
    distribution: {
      feedDistribution: 'MAIN_FEED',
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    content: {
      article: {
        source: rendered.shareUrl || rendered.targetUrl,
        title: rendered.title,
        description: 'Frameiea — Free local-first storyboard, webtoon & AI video studio in your browser.',
      },
    },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  }

  if (dryRun) {
    return { ok: true, dryRun: true, endpoint: 'POST https://api.linkedin.com/rest/posts', payload: body }
  }

  const res = await fetch('https://api.linkedin.com/rest/posts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.LINKEDIN_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
      'X-Restli-Protocol-Version': '2.0.0',
      'Linkedin-Version': '202501',
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const errBody = await parseJsonOrText(res)
    throw new Error(`LinkedIn publish failed (${res.status}): ${JSON.stringify(errBody)}`)
  }
  const urn = res.headers.get('x-restli-id') || ''
  return {
    ok: true,
    remoteId: urn,
    remoteUrl: urn ? `https://www.linkedin.com/feed/update/${encodeURIComponent(urn)}/` : 'https://www.linkedin.com/company/frameiea/',
  }
}

async function publishToDiscord(rendered, env, { dryRun }) {
  const payload = {
    username: 'Frameiea Studio',
    avatar_url: 'https://frameiea.com/icon-512.png',
    embeds: [
      {
        title: rendered.title,
        description: rendered.text.slice(0, 4000),
        url: rendered.shareUrl || rendered.targetUrl,
        color: 0x2563eb,
        thumbnail: { url: 'https://frameiea.com/icon-512.png' },
        image: { url: rendered.publicImageUrl || 'https://frameiea.com/og-image.png' },
        footer: { text: 'Frameiea — Story First, Drawing Optional · frameiea.com' },
        timestamp: new Date().toISOString(),
      },
    ],
  }

  if (dryRun) {
    return { ok: true, dryRun: true, endpoint: 'POST <DISCORD_WEBHOOK_URL>', payload }
  }

  const url = env.DISCORD_WEBHOOK_URL.includes('?')
    ? `${env.DISCORD_WEBHOOK_URL}&wait=true`
    : `${env.DISCORD_WEBHOOK_URL}?wait=true`

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const json = await parseJsonOrText(res)
  if (!res.ok) {
    throw new Error(`Discord webhook failed (${res.status}): ${JSON.stringify(json)}`)
  }
  return {
    ok: true,
    remoteId: json.id || 'discord_msg',
    remoteUrl: json.channel_id ? `https://discord.com/channels/@me/${json.channel_id}/${json.id}` : 'https://discord.com',
  }
}

async function publishToDevTo(rendered, env, { dryRun }) {
  const cleanTags = rendered.tags
    .map((t) => t.replace(/^#/, '').toLowerCase().replace(/[^a-z0-9]/g, ''))
    .filter(Boolean)
    .slice(0, 4)

  const payload = {
    article: {
      title: rendered.title,
      published: true,
      body_markdown: rendered.text,
      tags: cleanTags.length ? cleanTags : ['opensource', 'react', 'webdev', 'ai'],
      canonical_url: rendered.canonicalUrl,
      main_image: rendered.publicImageUrl || 'https://frameiea.com/og-image.png',
    },
  }

  if (dryRun) {
    return { ok: true, dryRun: true, endpoint: 'POST https://dev.to/api/articles', payload }
  }

  const res = await fetch('https://dev.to/api/articles', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': env.DEVTO_API_KEY,
    },
    body: JSON.stringify(payload),
  })
  const json = await parseJsonOrText(res)
  if (!res.ok || !json.url) {
    throw new Error(`Dev.to publish failed (${res.status}): ${JSON.stringify(json)}`)
  }
  return {
    ok: true,
    remoteId: String(json.id),
    remoteUrl: json.url,
  }
}

async function publishToHashnode(rendered, env, { dryRun }) {
  const cleanTags = rendered.tags
    .map((t) => t.replace(/^#/, '').toLowerCase().replace(/[^a-z0-9-]/g, ''))
    .filter(Boolean)
    .slice(0, 5)
    .map((slug) => ({ slug, name: slug }))

  const variables = {
    input: {
      title: rendered.title,
      contentMarkdown: rendered.text,
      publicationId: env.HASHNODE_PUBLICATION_ID || '<HASHNODE_PUBLICATION_ID>',
      tags: cleanTags,
      originalArticleURL: rendered.canonicalUrl,
      coverImageOptions: {
        coverImageURL: rendered.publicImageUrl || 'https://frameiea.com/og-image.png',
      },
    },
  }

  if (dryRun) {
    return { ok: true, dryRun: true, endpoint: 'POST https://gql.hashnode.com/', payload: variables }
  }

  const res = await fetch('https://gql.hashnode.com/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: env.HASHNODE_TOKEN,
    },
    body: JSON.stringify({
      query: `mutation PublishPost($input: PublishPostInput!) { publishPost(input: $input) { post { id url } } }`,
      variables,
    }),
  })
  const json = await parseJsonOrText(res)
  const post = json?.data?.publishPost?.post
  if (!res.ok || !post?.url) {
    throw new Error(`Hashnode publish failed (${res.status}): ${JSON.stringify(json)}`)
  }
  return { ok: true, remoteId: post.id, remoteUrl: post.url }
}

async function publishToMastodon(rendered, env, { dryRun }) {
  const baseUrl = (env.MASTODON_INSTANCE_URL || 'https://mastodon.social').replace(/\/$/, '')
  const segments = rendered.thread && rendered.thread.length > 0 ? rendered.thread : [rendered.text]
  const localMedia = resolveExistingLocalMedia(rendered.media).slice(0, 4)

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      endpoint: `POST ${baseUrl}/api/v1/statuses`,
      payload: { segments, mediaFiles: localMedia.map((p) => path.relative(PATHS.root, p)) },
    }
  }

  const mediaIds = []
  for (const filePath of localMedia) {
    const form = new FormData()
    form.append('file', new Blob([fs.readFileSync(filePath)], { type: guessMime(filePath) }), path.basename(filePath))
    form.append('description', rendered.title || 'Frameiea Storyboard Studio')
    const upRes = await fetch(`${baseUrl}/api/v2/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.MASTODON_ACCESS_TOKEN}` },
      body: form,
    })
    const upJson = await parseJsonOrText(upRes)
    if (!upRes.ok || !upJson.id) {
      throw new Error(`Mastodon media upload failed (${upRes.status}): ${JSON.stringify(upJson)}`)
    }
    mediaIds.push(upJson.id)
  }

  let replyTo = null
  let firstStatus = null
  for (let i = 0; i < segments.length; i++) {
    const body = { status: segments[i], visibility: 'public' }
    if (i === 0 && mediaIds.length > 0) body.media_ids = mediaIds
    if (replyTo) body.in_reply_to_id = replyTo

    const res = await fetch(`${baseUrl}/api/v1/statuses`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.MASTODON_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    const json = await parseJsonOrText(res)
    if (!res.ok || !json.id) {
      throw new Error(`Mastodon publish failed (${res.status}): ${JSON.stringify(json)}`)
    }
    if (!firstStatus) firstStatus = json
    replyTo = json.id
  }

  return {
    ok: true,
    remoteId: firstStatus.id,
    remoteUrl: firstStatus.url,
  }
}

async function publishToReddit(rendered, env, { dryRun }) {
  const sr = (rendered.subreddit || 'SideProject').replace(/^r\//, '')
  const formBody = {
    api_type: 'json',
    kind: 'self',
    sr,
    title: rendered.title,
    text: rendered.text,
  }

  if (dryRun) {
    return { ok: true, dryRun: true, endpoint: 'POST https://oauth.reddit.com/api/submit', payload: formBody }
  }

  const basicAuth = Buffer.from(`${env.REDDIT_CLIENT_ID}:${env.REDDIT_CLIENT_SECRET}`).toString('base64')
  const ua = env.REDDIT_USER_AGENT || 'frameiea-social-studio/1.0 (by /u/frameiea)'
  const tokenRes = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'User-Agent': ua,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'password',
      username: env.REDDIT_USERNAME,
      password: env.REDDIT_PASSWORD,
    }),
  })
  const tokenJson = await parseJsonOrText(tokenRes)
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(`Reddit OAuth failed (${tokenRes.status}): ${JSON.stringify(tokenJson)}`)
  }

  const subRes = await fetch('https://oauth.reddit.com/api/submit', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenJson.access_token}`,
      'User-Agent': ua,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(formBody),
  })
  const subJson = await parseJsonOrText(subRes)
  const url = subJson?.json?.data?.url
  const errors = subJson?.json?.errors
  if (!subRes.ok || (Array.isArray(errors) && errors.length > 0)) {
    throw new Error(`Reddit submit failed (${subRes.status}): ${JSON.stringify(subJson)}`)
  }
  return {
    ok: true,
    remoteId: subJson?.json?.data?.id || sr,
    remoteUrl: url || `https://www.reddit.com/r/${sr}/`,
  }
}

function exportManualPacket(rendered, channel) {
  fs.mkdirSync(PATHS.outboxDir, { recursive: true })
  const outPath = path.join(PATHS.outboxDir, `${rendered.postId}-${channel.id}.md`)
  const sections = [
    `# Publish Packet: ${channel.name}`,
    '',
    `- **Post ID**: \`${rendered.postId}\``,
    `- **Submit / Publish URL**: ${channel.signupUrl}`,
    `- **Target UTM URL**: ${rendered.targetUrl}`,
    rendered.shareUrl ? `- **Live Interactive Storyboard URL**: ${rendered.shareUrl}` : null,
    rendered.media.length ? `- **Attach Media**:\n${rendered.media.map((m) => `  - \`${path.resolve(PATHS.root, m)}\``).join('\n')}` : null,
    rendered.tags.length ? `- **Tags**: ${rendered.tags.join(', ')}` : null,
    '',
    '---',
    '',
    '## Title',
    '```text',
    rendered.title,
    '```',
    '',
    '## Body / Copy',
    '```text',
    rendered.thread && rendered.thread.length > 0
      ? rendered.thread.map((t, i) => `[${i + 1}/${rendered.thread.length}]\n${t}`).join('\n\n---\n\n')
      : rendered.text,
    '```',
    rendered.firstComment
      ? `\n## First Comment (Post immediately after submitting)\n\`\`\`text\n${rendered.firstComment}\n\`\`\`\n`
      : null,
  ].filter((line) => line !== null)

  fs.writeFileSync(outPath, `${sections.join('\n')}\n`, 'utf8')
  return {
    ok: true,
    manualExport: true,
    outboxFile: outPath,
    submitUrl: channel.signupUrl,
  }
}

const API_PUBLISHERS = {
  x: publishToX,
  bluesky: publishToBluesky,
  threads: publishToThreads,
  instagram: publishToInstagram,
  linkedin: publishToLinkedIn,
  discord: publishToDiscord,
  devto: publishToDevTo,
  hashnode: publishToHashnode,
  mastodon: publishToMastodon,
  reddit: publishToReddit,
}

/**
 * Tests live API credentials for a channel without posting public content.
 */
export async function testChannelConnection(channelId, env = loadSocialEnv()) {
  const channel = getEnrichedChannels({ env }).find((c) => c.id === channelId)
  if (!channel) throw new Error(`Unknown channel: ${channelId}`)
  const cred = getChannelCredentialStatus(channel, env)
  if (channel.publishMode !== 'api') {
    return { ok: true, mode: 'manual', message: `${channel.name} uses copy-ready manual publish packets.` }
  }
  if (!cred.configured) {
    return { ok: false, mode: 'api', message: `Missing env vars: ${cred.missing.join(', ')}` }
  }

  try {
    switch (channelId) {
      case 'bluesky': {
        const res = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: env.BSKY_IDENTIFIER, password: env.BSKY_APP_PASSWORD }),
        })
        const json = await parseJsonOrText(res)
        return res.ok
          ? { ok: true, message: `Authenticated as @${json.handle} (${json.did})` }
          : { ok: false, message: `Auth failed (${res.status}): ${json.message || JSON.stringify(json)}` }
      }
      case 'x': {
        const url = 'https://api.x.com/2/users/me'
        const auth = buildOAuth1Header({
          method: 'GET',
          url,
          consumerKey: env.X_API_KEY,
          consumerSecret: env.X_API_SECRET,
          token: env.X_ACCESS_TOKEN,
          tokenSecret: env.X_ACCESS_SECRET,
        })
        const res = await fetch(url, { headers: { Authorization: auth } })
        const json = await parseJsonOrText(res)
        return res.ok && json?.data?.username
          ? { ok: true, message: `Authenticated as @${json.data.username}` }
          : { ok: false, message: `X auth failed (${res.status}): ${JSON.stringify(json)}` }
      }
      case 'devto': {
        const res = await fetch('https://dev.to/api/users/me', { headers: { 'api-key': env.DEVTO_API_KEY } })
        const json = await parseJsonOrText(res)
        return res.ok && json?.username
          ? { ok: true, message: `Authenticated as @${json.username} on Dev.to` }
          : { ok: false, message: `Dev.to auth failed (${res.status})` }
      }
      case 'mastodon': {
        const baseUrl = (env.MASTODON_INSTANCE_URL || 'https://mastodon.social').replace(/\/$/, '')
        const res = await fetch(`${baseUrl}/api/v1/accounts/verify_credentials`, {
          headers: { Authorization: `Bearer ${env.MASTODON_ACCESS_TOKEN}` },
        })
        const json = await parseJsonOrText(res)
        return res.ok && json?.acct
          ? { ok: true, message: `Authenticated as @${json.acct}` }
          : { ok: false, message: `Mastodon auth failed (${res.status})` }
      }
      case 'discord': {
        const res = await fetch(env.DISCORD_WEBHOOK_URL)
        const json = await parseJsonOrText(res)
        return res.ok && json?.id
          ? { ok: true, message: `Webhook ready: ${json.name} (channel ${json.channel_id})` }
          : { ok: false, message: `Discord webhook invalid (${res.status})` }
      }
      case 'threads': {
        const res = await fetch(
          `https://graph.threads.net/v1.0/${env.THREADS_USER_ID}?fields=id,username&access_token=${encodeURIComponent(env.THREADS_ACCESS_TOKEN)}`,
        )
        const json = await parseJsonOrText(res)
        return res.ok && json?.id
          ? { ok: true, message: `Threads connected: @${json.username || json.id}` }
          : { ok: false, message: `Threads auth failed (${res.status}): ${JSON.stringify(json)}` }
      }
      case 'instagram': {
        const res = await fetch(
          `https://graph.facebook.com/v21.0/${env.INSTAGRAM_USER_ID}?fields=id,username&access_token=${encodeURIComponent(env.INSTAGRAM_ACCESS_TOKEN)}`,
        )
        const json = await parseJsonOrText(res)
        return res.ok && json?.id
          ? { ok: true, message: `Instagram connected: @${json.username || json.id}` }
          : { ok: false, message: `Instagram auth failed (${res.status}): ${JSON.stringify(json)}` }
      }
      case 'linkedin': {
        const res = await fetch('https://api.linkedin.com/v2/userinfo', {
          headers: { Authorization: `Bearer ${env.LINKEDIN_ACCESS_TOKEN}` },
        })
        const json = await parseJsonOrText(res)
        return res.ok
          ? { ok: true, message: `LinkedIn token valid (${json.name || env.LINKEDIN_AUTHOR_URN})` }
          : { ok: false, message: `LinkedIn auth failed (${res.status})` }
      }
      case 'hashnode': {
        const res = await fetch('https://gql.hashnode.com/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: env.HASHNODE_TOKEN },
          body: JSON.stringify({ query: '{ me { username } }' }),
        })
        const json = await parseJsonOrText(res)
        return res.ok && json?.data?.me?.username
          ? { ok: true, message: `Hashnode connected as @${json.data.me.username}` }
          : { ok: false, message: `Hashnode auth failed (${res.status})` }
      }
      case 'reddit': {
        const basicAuth = Buffer.from(`${env.REDDIT_CLIENT_ID}:${env.REDDIT_CLIENT_SECRET}`).toString('base64')
        const res = await fetch('https://www.reddit.com/api/v1/access_token', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'User-Agent': env.REDDIT_USER_AGENT || 'frameiea-social-studio/1.0',
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            grant_type: 'password',
            username: env.REDDIT_USERNAME,
            password: env.REDDIT_PASSWORD,
          }),
        })
        const json = await parseJsonOrText(res)
        return res.ok && json?.access_token
          ? { ok: true, message: `Reddit OAuth connected as u/${env.REDDIT_USERNAME}` }
          : { ok: false, message: `Reddit auth failed (${res.status})` }
      }
      default:
        return { ok: false, message: 'No connection tester defined.' }
    }
  } catch (err) {
    return { ok: false, message: String(err?.message || err) }
  }
}

/**
 * Publishes a post from `social/content/posts.json` to one or more target channels.
 */
export async function publishPost({
  postId,
  channelIds = null,
  dryRun = true,
  force = false,
  env = loadSocialEnv(),
}) {
  const posts = loadPosts()
  const post = posts.find((p) => p.id === postId)
  if (!post) throw new Error(`Post not found: ${postId}`)

  const allChannels = getEnrichedChannels({ env })
  const targetIds = Array.isArray(channelIds) && channelIds.length > 0 ? channelIds : post.channels
  if (!targetIds || targetIds.length === 0) {
    throw new Error(`No target channels configured for post: ${postId}`)
  }

  const results = []

  for (const channelId of targetIds) {
    const channel = allChannels.find((c) => c.id === channelId)
    if (!channel) {
      results.push({ channelId, ok: false, status: 'error', error: `Unknown channel: ${channelId}` })
      continue
    }

    const rendered = renderPostForChannel(post, channel)
    if (!rendered.validation.ok) {
      results.push({
        channelId,
        ok: false,
        status: 'validation_failed',
        errors: rendered.validation.errors,
        warnings: rendered.validation.warnings,
      })
      continue
    }

    if (!dryRun && !force) {
      const prior = findSuccessfulPublish(post.id, channel.id)
      if (prior) {
        results.push({
          channelId,
          ok: true,
          status: 'skipped_already_published',
          remoteUrl: prior.remoteUrl,
          publishedAt: prior.timestamp,
        })
        continue
      }
    }

    const publisher = API_PUBLISHERS[channel.id]
    const cred = getChannelCredentialStatus(channel, env)

    if (!publisher || channel.publishMode !== 'api' || (!dryRun && !cred.configured)) {
      const packet = exportManualPacket(rendered, channel)
      const reason =
        channel.publishMode === 'api' && !cred.configured
          ? `API keys missing (${cred.missing.join(', ')}) — exported copy-ready packet instead.`
          : 'Manual channel — exported copy-ready publish packet.'

      if (!dryRun) {
        appendPublishLog({
          postId: post.id,
          channelId: channel.id,
          status: 'manual_packet_ready',
          dryRun: false,
          outboxFile: packet.outboxFile,
          submitUrl: packet.submitUrl,
        })
      }

      results.push({
        channelId,
        ok: true,
        status: 'manual_packet_ready',
        dryRun,
        message: reason,
        outboxFile: packet.outboxFile,
        submitUrl: packet.submitUrl,
        rendered,
      })
      continue
    }

    try {
      const outcome = await publisher(rendered, env, { dryRun })
      if (!dryRun) {
        appendPublishLog({
          postId: post.id,
          channelId: channel.id,
          status: 'published',
          dryRun: false,
          remoteId: outcome.remoteId || null,
          remoteUrl: outcome.remoteUrl || null,
        })
      }
      results.push({
        channelId,
        ok: true,
        status: dryRun ? 'dry_run_ok' : 'published',
        dryRun,
        ...outcome,
        warnings: rendered.validation.warnings,
      })
    } catch (err) {
      if (!dryRun) {
        appendPublishLog({
          postId: post.id,
          channelId: channel.id,
          status: 'failed',
          dryRun: false,
          error: String(err?.message || err),
        })
      }
      results.push({
        channelId,
        ok: false,
        status: 'failed',
        dryRun,
        error: String(err?.message || err),
      })
    }
  }

  if (!dryRun) {
    const anyPublished = results.some((r) => r.status === 'published' || r.status === 'skipped_already_published')
    const allPublished = results.every((r) => r.status === 'published' || r.status === 'skipped_already_published')
    if (allPublished) {
      upsertPost({ ...post, status: 'published' })
    } else if (anyPublished) {
      upsertPost({ ...post, status: 'partial' })
    }
  }

  return { postId: post.id, title: post.title, dryRun, results }
}

/**
 * Runs all posts with status === 'scheduled' whose scheduledAt <= now.
 */
export async function runScheduledQueue({ dryRun = false, env = loadSocialEnv() } = {}) {
  const now = Date.now()
  const posts = loadPosts()
  const due = posts.filter((p) => {
    if (p.status !== 'scheduled' || !p.scheduledAt) return false
    const ts = Date.parse(p.scheduledAt)
    return Number.isFinite(ts) && ts <= now
  })

  const runs = []
  for (const post of due) {
    runs.push(await publishPost({ postId: post.id, dryRun, env }))
  }
  return { checkedAt: new Date(now).toISOString(), dueCount: due.length, runs }
}
