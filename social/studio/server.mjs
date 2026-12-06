/**
 * Local-only Frameiea Social Command Center HTTP server (127.0.0.1:4174).
 * Zero external dependencies. Never exposed to production builds.
 */
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  KNOWN_SOCIAL_ENV_KEYS,
  loadSocialEnv,
  maskSecret,
  saveSocialEnvUpdates,
} from '../lib/env.mjs'
import { checkAllHandles } from '../lib/handleChecker.mjs'
import { PATHS } from '../lib/paths.mjs'
import { publishPost, testChannelConnection } from '../lib/publishers/index.mjs'
import {
  deletePost,
  getEnrichedChannels,
  loadPosts,
  loadProfileKit,
  loadPublishLog,
  mintPromoStoryboardUrl,
  renderPostForChannel,
  saveAccountState,
  upsertPost,
} from '../lib/store.mjs'
import { generateAllBrandAssets } from '../scripts/generate-brand-assets.mjs'
import { syncSiteSocialMetadata } from '../scripts/sync-site.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const INDEX_HTML_PATH = path.join(__dirname, 'index.html')

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.md': 'text/markdown; charset=utf-8',
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

function readBodyJson(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 2 * 1024 * 1024) {
        reject(new Error('Request body too large'))
      }
    })
    req.on('end', () => {
      if (!raw.trim()) return resolve({})
      try {
        resolve(JSON.parse(raw))
      } catch (err) {
        reject(new Error(`Invalid JSON body: ${err.message}`))
      }
    })
    req.on('error', reject)
  })
}

function serveStaticFile(res, baseDir, relPath) {
  const safeRel = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '')
  const absPath = path.resolve(baseDir, safeRel)
  if (!absPath.startsWith(path.resolve(baseDir)) || !fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) {
    res.writeHead(404)
    res.end('Not found')
    return
  }
  const ext = path.extname(absPath).toLowerCase()
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' })
  fs.createReadStream(absPath).pipe(res)
}

function buildBootstrapPayload() {
  const env = loadSocialEnv()
  const channels = getEnrichedChannels({ env })
  const profileKit = loadProfileKit()
  const posts = loadPosts().map((post) => {
    const previews = {}
    for (const chId of post.channels || []) {
      const ch = channels.find((c) => c.id === chId)
      if (ch) {
        previews[chId] = renderPostForChannel(post, ch)
      }
    }
    return { ...post, previews }
  })

  const assets = (profileKit.assetsManifest || []).map((a) => {
    const abs = path.resolve(PATHS.root, a.file)
    const exists = fs.existsSync(abs)
    const bytes = exists ? fs.statSync(abs).size : 0
    return {
      ...a,
      exists,
      bytes,
      url: `/brand-assets/${path.basename(a.file)}`,
    }
  })

  const envStatus = {}
  for (const key of KNOWN_SOCIAL_ENV_KEYS) {
    const val = env[key] || ''
    envStatus[key] = {
      configured: Boolean(val),
      masked: maskSecret(val),
    }
  }

  return {
    channels,
    profileKit,
    assets,
    posts,
    publishLog: loadPublishLog().slice(0, 100),
    envStatus,
  }
}

export function createSocialStudioHandler() {
  return async (req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
    const pathname = reqUrl.pathname

    try {
      // Static assets
      if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(fs.readFileSync(INDEX_HTML_PATH, 'utf8'))
        return
      }
      if (req.method === 'GET' && pathname.startsWith('/brand-assets/')) {
        return serveStaticFile(res, PATHS.brandAssetsDir, pathname.slice('/brand-assets/'.length))
      }
      if (req.method === 'GET' && pathname.startsWith('/public-assets/')) {
        return serveStaticFile(res, path.join(PATHS.root, 'public'), pathname.slice('/public-assets/'.length))
      }
      if (req.method === 'GET' && pathname.startsWith('/docs-assets/')) {
        return serveStaticFile(res, path.join(PATHS.root, 'docs'), pathname.slice('/docs-assets/'.length))
      }

      // API routes
      if (req.method === 'GET' && pathname === '/api/bootstrap') {
        return sendJson(res, 200, buildBootstrapPayload())
      }

      if (req.method === 'POST' && pathname.startsWith('/api/accounts/')) {
        const channelId = decodeURIComponent(pathname.slice('/api/accounts/'.length))
        const body = await readBodyJson(req)
        const updated = saveAccountState(channelId, {
          ...(body.status !== undefined ? { status: body.status } : {}),
          ...(body.handle !== undefined ? { handle: body.handle } : {}),
          ...(body.profileUrl !== undefined ? { profileUrl: body.profileUrl } : {}),
          ...(body.emailUsed !== undefined ? { emailUsed: body.emailUsed } : {}),
          ...(body.twoFactorEnabled !== undefined ? { twoFactorEnabled: Boolean(body.twoFactorEnabled) } : {}),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
        })
        return sendJson(res, 200, { ok: true, account: updated })
      }

      if (req.method === 'POST' && pathname === '/api/handles/check') {
        const body = await readBodyJson(req)
        const results = await checkAllHandles({ handle: body.handle || 'frameiea', persist: true })
        return sendJson(res, 200, { ok: true, results })
      }

      if (req.method === 'POST' && pathname === '/api/assets/generate') {
        const generated = await generateAllBrandAssets()
        return sendJson(res, 200, { ok: true, generated })
      }

      if (req.method === 'POST' && pathname.startsWith('/api/channels/') && pathname.endsWith('/test')) {
        const channelId = decodeURIComponent(pathname.slice('/api/channels/'.length, -'/test'.length))
        const result = await testChannelConnection(channelId)
        return sendJson(res, 200, result)
      }

      if (req.method === 'POST' && pathname === '/api/env') {
        const body = await readBodyJson(req)
        saveSocialEnvUpdates(body.updates || {})
        return sendJson(res, 200, { ok: true })
      }

      if (req.method === 'POST' && pathname === '/api/posts') {
        const body = await readBodyJson(req)
        const saved = upsertPost(body)
        return sendJson(res, 200, { ok: true, post: saved })
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/posts/')) {
        const postId = decodeURIComponent(pathname.slice('/api/posts/'.length))
        const deleted = deletePost(postId)
        return sendJson(res, deleted ? 200 : 404, { ok: deleted })
      }

      if (req.method === 'POST' && pathname === '/api/posts/preview') {
        const body = await readBodyJson(req)
        const channels = getEnrichedChannels()
        const previews = {}
        for (const chId of body.channels || []) {
          const ch = channels.find((c) => c.id === chId)
          if (ch) previews[chId] = renderPostForChannel(body, ch)
        }
        return sendJson(res, 200, { ok: true, previews })
      }

      if (req.method === 'POST' && pathname.startsWith('/api/posts/') && pathname.endsWith('/publish')) {
        const postId = decodeURIComponent(pathname.slice('/api/posts/'.length, -'/publish'.length))
        const body = await readBodyJson(req)
        const outcome = await publishPost({
          postId,
          channelIds: body.channelIds || null,
          dryRun: body.dryRun !== false,
          force: Boolean(body.force),
        })
        return sendJson(res, 200, { ok: true, outcome })
      }

      if (req.method === 'POST' && pathname === '/api/storyboard/mint') {
        const body = await readBodyJson(req)
        const minted = mintPromoStoryboardUrl({
          title: body.title || 'Frameiea Demo',
          format: body.format || 'shorts',
          script: body.script || '',
        })
        return sendJson(res, 200, { ok: Boolean(minted), minted })
      }

      if (req.method === 'POST' && pathname === '/api/site/sync') {
        const synced = syncSiteSocialMetadata()
        return sendJson(res, 200, { ok: true, synced })
      }

      sendJson(res, 404, { ok: false, error: 'Route not found' })
    } catch (err) {
      sendJson(res, 500, { ok: false, error: String(err?.message || err) })
    }
  }
}

export function startSocialStudioServer({ port = 4174, host = '127.0.0.1' } = {}) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(createSocialStudioHandler())
    server.on('error', reject)
    server.listen(port, host, () => {
      const url = `http://${host}:${port}`
      console.log(`\n🚀 Frameiea Social Command Center running locally at: ${url}`)
      console.log(`   Secrets file: ${PATHS.envLocalFile} (strictly gitignored)`)
      console.log(`   Press Ctrl+C to stop.\n`)
      resolve({ server, url, port, host })
    })
  })
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('server.mjs')) {
  const port = Number(process.env.SOCIAL_STUDIO_PORT || 4174)
  startSocialStudioServer({ port }).catch((err) => {
    console.error('Failed to start Social Studio server:', err)
    process.exit(1)
  })
}
