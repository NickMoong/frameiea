import fs from 'node:fs'
import path from 'node:path'
import { buildAufDocument, encodeFrameieaShareUrl, splitScriptToCuts } from '../../mcp/lib.mjs'
import { getChannelCredentialStatus, loadSocialEnv } from './env.mjs'
import { PATHS } from './paths.mjs'

export const ACCOUNT_STATUSES = [
  'not_created',
  'reserved',
  'profile_ready',
  'api_connected',
  'active',
  'paused',
]

export const POST_STATUSES = ['draft', 'ready', 'scheduled', 'published', 'partial']

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true })
}

function readJsonSafe(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch {
    return fallback
  }
}

function writeJsonAtomic(filePath, data) {
  ensureDir(path.dirname(filePath))
  const tmpPath = `${filePath}.tmp`
  fs.writeFileSync(tmpPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  fs.renameSync(tmpPath, filePath)
}

/**
 * Appends UTM query parameters to a URL while strictly preserving `#share=...` hashes.
 */
export function buildUtmUrl(rawUrl, { source, medium = 'social', campaign = 'organic', content = '' } = {}) {
  if (!rawUrl) return ''
  try {
    const u = new URL(rawUrl)
    if (source && !u.searchParams.has('utm_source')) u.searchParams.set('utm_source', source)
    if (medium && !u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium', medium)
    if (campaign && !u.searchParams.has('utm_campaign')) u.searchParams.set('utm_campaign', campaign)
    if (content && !u.searchParams.has('utm_content')) u.searchParams.set('utm_content', content)
    return u.toString()
  } catch {
    return rawUrl
  }
}

/**
 * Builds a live `#share=v1...` Frameiea interactive storyboard URL from either
 * structured cuts or a raw script string, with optional UTM attribution params.
 */
export function mintPromoStoryboardUrl(spec, utmOptions = null) {
  if (!spec) return null
  const cuts = Array.isArray(spec.cuts) && spec.cuts.length > 0
    ? spec.cuts
    : spec.script
      ? splitScriptToCuts(spec.script, spec.format || 'shorts')
      : []

  if (cuts.length === 0) return null

  const doc = buildAufDocument({
    title: spec.title || 'Frameiea Demo Storyboard',
    format: spec.format || 'shorts',
    styleBible: spec.styleBible,
    characterAnchors: spec.characterAnchors,
    cuts,
  })
  const share = encodeFrameieaShareUrl(doc)
  const url = utmOptions ? buildUtmUrl(share.url, utmOptions) : share.url
  return {
    url,
    hash: share.hash,
    payloadChars: share.payloadChars,
    tooLarge: share.tooLarge,
    cutCount: doc.cuts.length,
    format: doc.activeFormat,
    title: doc.title,
  }
}

export function loadRegistry() {
  return readJsonSafe(PATHS.registry, { brandName: 'Frameiea', primaryHandle: 'frameiea', channels: [] })
}

export function loadProfileKit() {
  return readJsonSafe(PATHS.profileKit, { brand: {}, taglines: {}, bios: {}, hashtags: {}, assetsManifest: [] })
}

export function loadAccountStates(stateFile = PATHS.accountStateFile) {
  return readJsonSafe(stateFile, { updatedAt: null, accounts: {} })
}

export function saveAccountState(channelId, patch, stateFile = PATHS.accountStateFile) {
  const current = loadAccountStates(stateFile)
  const prev = current.accounts[channelId] ?? {}
  const nextAccount = {
    ...prev,
    ...patch,
    updatedAt: new Date().toISOString(),
  }
  if (nextAccount.status && !ACCOUNT_STATUSES.includes(nextAccount.status)) {
    throw new Error(`Invalid account status: ${nextAccount.status}`)
  }
  current.accounts[channelId] = nextAccount
  current.updatedAt = new Date().toISOString()
  writeJsonAtomic(stateFile, current)
  return nextAccount
}

/**
 * Returns full enriched channel records combining public registry, profile kit bios,
 * local account status (gitignored), and live API credential status.
 */
export function getEnrichedChannels({ env = loadSocialEnv(), stateFile = PATHS.accountStateFile } = {}) {
  const registry = loadRegistry()
  const kit = loadProfileKit()
  const localState = loadAccountStates(stateFile)

  return registry.channels.map((ch) => {
    const saved = localState.accounts[ch.id] ?? {}
    const credentials = getChannelCredentialStatus(ch, env)
    const cleanHandle = (saved.handle || ch.desiredHandle || registry.primaryHandle)
      .replace(/^@/, '')
      .replace(/^u\//, '')
      .split('@')[0]
    const defaultProfileUrl = ch.profileUrlTemplate
      ? ch.profileUrlTemplate.replace('{handle}', cleanHandle)
      : ''
    const bioText = kit.bios?.[ch.bioKey] || kit.taglines?.[ch.bioKey] || kit.bios?.short_en || ''
    const utmWebsiteUrl = buildUtmUrl(registry.websiteUrl || 'https://frameiea.com/', {
      source: ch.id,
      medium: 'profile',
      campaign: 'brand_bio',
    })
    const utmLinksUrl = buildUtmUrl(kit.brand?.linksUrl || 'https://frameiea.com/links', {
      source: ch.id,
      medium: 'profile',
      campaign: 'link_in_bio',
    })

    return {
      ...ch,
      state: {
        status: saved.status || 'not_created',
        handle: saved.handle || ch.desiredHandle,
        profileUrl: saved.profileUrl || defaultProfileUrl,
        emailUsed: saved.emailUsed || '',
        twoFactorEnabled: Boolean(saved.twoFactorEnabled),
        notes: saved.notes || '',
        handleCheck: saved.handleCheck || null,
        updatedAt: saved.updatedAt || null,
      },
      credentials,
      profileKit: {
        displayName: registry.brandName,
        bio: bioText,
        bioLength: bioText.length,
        bioMaxChars: ch.limits?.bioMaxChars ?? null,
        taglineEn: kit.taglines?.tagline_en || '',
        taglineKo: kit.taglines?.tagline_ko || '',
        utmWebsiteUrl,
        utmLinksUrl,
      },
    }
  })
}

export function loadPosts(postsFile = PATHS.postsFile) {
  const data = readJsonSafe(postsFile, { version: 1, posts: [] })
  return Array.isArray(data.posts) ? data.posts : []
}

export function savePosts(posts, postsFile = PATHS.postsFile) {
  writeJsonAtomic(postsFile, {
    version: 1,
    updatedAt: new Date().toISOString(),
    posts,
  })
  return posts
}

export function upsertPost(postInput, postsFile = PATHS.postsFile) {
  const posts = loadPosts(postsFile)
  const id = String(postInput.id || `post-${Date.now().toString(36)}`).trim()
  const now = new Date().toISOString()
  const idx = posts.findIndex((p) => p.id === id)
  const existing = idx >= 0 ? posts[idx] : null

  const normalized = {
    id,
    title: String(postInput.title || 'Untitled Post').trim(),
    campaign: String(postInput.campaign || 'evergreen').trim(),
    pillar: String(postInput.pillar || 'demo').trim(),
    locale: String(postInput.locale || 'en').trim(),
    status: POST_STATUSES.includes(postInput.status) ? postInput.status : existing?.status || 'draft',
    scheduledAt: postInput.scheduledAt ?? existing?.scheduledAt ?? null,
    targetUrl: postInput.targetUrl || existing?.targetUrl || 'https://frameiea.com/',
    channels: Array.isArray(postInput.channels) ? postInput.channels : existing?.channels || [],
    media: Array.isArray(postInput.media) ? postInput.media : existing?.media || [],
    tags: Array.isArray(postInput.tags) ? postInput.tags : existing?.tags || [],
    shareBoardSpec: postInput.shareBoardSpec ?? existing?.shareBoardSpec ?? null,
    baseCopy: String(postInput.baseCopy ?? existing?.baseCopy ?? ''),
    variants: postInput.variants ?? existing?.variants ?? {},
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  }

  if (idx >= 0) {
    posts[idx] = normalized
  } else {
    posts.unshift(normalized)
  }

  savePosts(posts, postsFile)
  return normalized
}

export function deletePost(postId, postsFile = PATHS.postsFile) {
  const posts = loadPosts(postsFile)
  const filtered = posts.filter((p) => p.id !== postId)
  if (filtered.length === posts.length) return false
  savePosts(filtered, postsFile)
  return true
}

export function loadPublishLog(logFile = PATHS.publishLogFile) {
  const data = readJsonSafe(logFile, { entries: [] })
  return Array.isArray(data.entries) ? data.entries : []
}

export function appendPublishLog(entry, logFile = PATHS.publishLogFile) {
  const entries = loadPublishLog(logFile)
  const fullEntry = {
    id: `pub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  }
  entries.unshift(fullEntry)
  writeJsonAtomic(logFile, { entries })
  return fullEntry
}

export function findSuccessfulPublish(postId, channelId, logFile = PATHS.publishLogFile) {
  const entries = loadPublishLog(logFile)
  return entries.find(
    (e) => e.postId === postId && e.channelId === channelId && e.status === 'published' && !e.dryRun,
  )
}

/**
 * Replaces template placeholders `{{URL}}`, `{{SHARE_URL}}`, `{{GITHUB_URL}}` in copy
 * and builds channel-specific payload + preflight validation warnings/errors.
 */
export function renderPostForChannel(post, channel) {
  const variant = post.variants?.[channel.id] ?? {}
  const utmTargetUrl = buildUtmUrl(variant.url || post.targetUrl || 'https://frameiea.com/', {
    source: channel.id,
    medium: 'social',
    campaign: post.campaign || 'organic',
    content: post.id,
  })
  const utmGithubUrl = buildUtmUrl('https://github.com/NickMoong/frameiea', {
    source: channel.id,
    medium: 'social',
    campaign: post.campaign || 'organic',
    content: post.id,
  })

  const shareInfo = post.shareBoardSpec
    ? mintPromoStoryboardUrl(post.shareBoardSpec, {
        source: channel.id,
        medium: 'social',
        campaign: post.campaign || 'organic',
        content: post.id,
      })
    : null

  const applyTokens = (str) =>
    String(str || '')
      .replaceAll('{{URL}}', utmTargetUrl)
      .replaceAll('{{GITHUB_URL}}', utmGithubUrl)
      .replaceAll('{{SHARE_URL}}', shareInfo?.url || utmTargetUrl)
      .trim()

  const rawText = variant.text ?? post.baseCopy ?? ''
  const text = applyTokens(rawText)
  const thread = Array.isArray(variant.thread)
    ? variant.thread.map((seg) => applyTokens(seg)).filter(Boolean)
    : null
  const title = applyTokens(variant.title || post.title)
  const tags = Array.isArray(variant.tags) ? variant.tags : post.tags || []
  const media = Array.isArray(variant.media) ? variant.media : post.media || []

  const rendered = {
    postId: post.id,
    channelId: channel.id,
    channelName: channel.name,
    title,
    text,
    thread,
    tags,
    media,
    targetUrl: utmTargetUrl,
    shareUrl: shareInfo?.url || null,
    subreddit: variant.subreddit || null,
    canonicalUrl: variant.canonicalUrl || utmTargetUrl,
    publicImageUrl: variant.publicImageUrl || null,
    firstComment: variant.firstComment ? applyTokens(variant.firstComment) : null,
  }

  const validation = validateRenderedPost(rendered, channel)
  return { ...rendered, validation }
}

export function validateRenderedPost(rendered, channel) {
  const errors = []
  const warnings = []
  const limits = channel.limits ?? {}

  const segments = rendered.thread && rendered.thread.length > 0 ? rendered.thread : [rendered.text]
  if (segments.every((s) => !s || !s.trim())) {
    errors.push('Post text is empty.')
  }

  if (limits.maxChars) {
    segments.forEach((seg, idx) => {
      // X (t.co) and Mastodon both count every URL as 23 characters
      const effectiveLen =
        channel.id === 'x' || channel.id === 'mastodon'
          ? seg.replace(/https?:\/\/\S+/g, 'x'.repeat(23)).length
          : seg.length
      if (effectiveLen > limits.maxChars) {
        const label = segments.length > 1 ? `Thread #${idx + 1}` : 'Post body'
        errors.push(`${label} exceeds ${channel.name} limit (${effectiveLen}/${limits.maxChars} chars).`)
      }
    })
  }

  if (limits.titleMaxChars && rendered.title && rendered.title.length > limits.titleMaxChars) {
    errors.push(`Title exceeds ${channel.name} limit (${rendered.title.length}/${limits.titleMaxChars} chars).`)
  }

  if (limits.maxTags && rendered.tags.length > limits.maxTags) {
    warnings.push(`Too many tags for ${channel.name} (${rendered.tags.length}/${limits.maxTags}); extra tags will be trimmed.`)
  }

  if (limits.requiresMedia && rendered.media.length === 0 && !rendered.publicImageUrl) {
    errors.push(`${channel.name} requires at least one image or publicImageUrl.`)
  }

  for (const mediaRel of rendered.media) {
    if (/^https?:\/\//i.test(mediaRel)) continue
    const abs = path.resolve(PATHS.root, mediaRel)
    if (!fs.existsSync(abs)) {
      warnings.push(`Media file not found locally yet: ${mediaRel} (run npm run social:assets).`)
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
  }
}
