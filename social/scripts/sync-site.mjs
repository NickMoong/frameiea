/**
 * Syncs active official Frameiea SNS URLs into:
 *   1. `index.html` JSON-LD `Organization.sameAs` (SEO / Knowledge Graph)
 *   2. `public/links/index.html` (Official `https://frameiea.com/links` Link-in-Bio Hub)
 */
import fs from 'node:fs'
import path from 'node:path'
import { PATHS } from '../lib/paths.mjs'
import { getEnrichedChannels, loadRegistry } from '../lib/store.mjs'

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function buildLinksHtml(activeChannels, registry) {
  const cards = [
    {
      name: 'Launch Frameiea Studio',
      subtitle: '100% Free · No Login · Webtoon, Shorts, Film & AI Video Prompts',
      url: 'https://frameiea.com/?utm_source=links_hub&utm_medium=bio&utm_campaign=primary_cta',
      badge: 'APP',
      primary: true,
      rel: 'noopener noreferrer',
    },
    {
      name: 'GitHub (Open Source · MIT)',
      subtitle: 'Star the repository, inspect AUF v3 spec & MCP server',
      url: registry.repoUrl || 'https://github.com/NickMoong/frameiea',
      badge: 'CODE',
      primary: false,
      rel: 'noopener noreferrer me',
    },
    ...activeChannels.map((ch) => ({
      name: ch.name,
      subtitle: ch.state.handle || ch.desiredHandle,
      url: ch.state.profileUrl,
      badge: ch.category.replace('_', ' ').toUpperCase(),
      primary: false,
      rel: ch.id === 'mastodon' ? 'me noopener noreferrer' : 'noopener noreferrer',
    })),
  ]

  const cardMarkup = cards
    .map(
      (c) => `
      <a class="link-card ${c.primary ? 'primary' : ''}" href="${escapeHtml(c.url)}" target="_blank" rel="${escapeHtml(c.rel)}">
        <div class="card-left">
          <div class="card-title">${escapeHtml(c.name)}</div>
          <div class="card-sub">${escapeHtml(c.subtitle)}</div>
        </div>
        <span class="card-badge">${escapeHtml(c.badge)}</span>
      </a>`,
    )
    .join('\n')

  const sameAsUrls = [
    registry.repoUrl || 'https://github.com/NickMoong/frameiea',
    ...activeChannels.map((ch) => ch.state.profileUrl),
  ].filter((url, idx, arr) => arr.indexOf(url) === idx)

  const profileSchema = JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      url: 'https://frameiea.com/links',
      name: 'Frameiea — Official Links & Channels',
      mainEntity: {
        '@type': 'Organization',
        '@id': 'https://frameiea.com/#organization',
        name: 'Frameiea',
        url: 'https://frameiea.com/',
        logo: 'https://frameiea.com/icon-512.png',
        sameAs: sameAsUrls,
      },
    },
    null,
    2,
  )

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#09090b" />
    <title>Frameiea — Official Links &amp; Channels</title>
    <meta
      name="description"
      content="Official links, studio launcher, GitHub, and social channels for Frameiea — free local-first storyboard, webtoon, and AI video prompt studio."
    />
    <meta
      name="robots"
      content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
    />
    <link rel="canonical" href="https://frameiea.com/links" />
    <meta property="og:site_name" content="Frameiea" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://frameiea.com/links" />
    <meta property="og:title" content="Frameiea — Official Links &amp; Channels" />
    <meta
      property="og:description"
      content="Official links, studio launcher, GitHub, and social channels for Frameiea — free local-first storyboard, webtoon, and AI video prompt studio."
    />
    <meta property="og:image" content="https://frameiea.com/og-image.png" />
    <meta property="og:image:width" content="2880" />
    <meta property="og:image:height" content="1800" />
    <meta property="og:image:alt" content="Frameiea official links and studio channels" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="Frameiea — Official Links &amp; Channels" />
    <meta
      name="twitter:description"
      content="Official links, studio launcher, GitHub, and social channels for Frameiea — free local-first storyboard, webtoon, and AI video prompt studio."
    />
    <meta name="twitter:image" content="https://frameiea.com/og-image.png" />
    <link rel="icon" href="/favicon.ico" sizes="48x48" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=2" />
    <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png" />
    <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <script type="application/ld+json">
${profileSchema}
    </script>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        min-height: 100vh;
        background: radial-gradient(ellipse at 50% 0%, #0f172a 0%, #09090b 65%);
        color: #f4f4f5;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, "Noto Sans KR", sans-serif;
        display: flex;
        justify-content: center;
        padding: 48px 20px 72px;
      }
      main {
        width: 100%;
        max-width: 560px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 24px;
      }
      .header {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 12px;
      }
      .logo {
        width: 72px;
        height: 72px;
        border-radius: 20px;
        padding: 10px;
        background: rgba(24, 24, 27, 0.9);
        border: 1px solid rgba(56, 189, 248, 0.3);
        box-shadow: 0 16px 40px rgba(37, 99, 235, 0.25);
      }
      h1 {
        font-size: 28px;
        font-weight: 800;
        letter-spacing: -0.02em;
      }
      .tagline {
        font-size: 15px;
        color: #a1a1aa;
        line-height: 1.5;
        max-width: 440px;
      }
      .links {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .link-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 16px 20px;
        border-radius: 16px;
        text-decoration: none;
        color: #f4f4f5;
        background: rgba(24, 24, 27, 0.85);
        border: 1px solid rgba(63, 63, 70, 0.7);
        transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease;
      }
      .link-card:hover {
        transform: translateY(-2px);
        border-color: rgba(56, 189, 248, 0.65);
        background: rgba(24, 24, 27, 1);
      }
      .link-card.primary {
        background: linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(37, 99, 235, 0.35));
        border-color: rgba(56, 189, 248, 0.55);
      }
      .card-title {
        font-size: 16px;
        font-weight: 700;
        margin-bottom: 3px;
      }
      .card-sub {
        font-size: 13px;
        color: #a1a1aa;
      }
      .card-badge {
        flex-shrink: 0;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.06em;
        padding: 4px 10px;
        border-radius: 9999px;
        background: rgba(56, 189, 248, 0.12);
        border: 1px solid rgba(56, 189, 248, 0.3);
        color: #7dd3fc;
      }
      footer {
        margin-top: 12px;
        font-size: 12px;
        color: #71717a;
        text-align: center;
      }
      footer a { color: #7dd3fc; text-decoration: none; }
    </style>
  </head>
  <body>
    <main>
      <div class="header">
        <img class="logo" src="/favicon.svg?v=2" alt="Frameiea" width="72" height="72" />
        <h1>Frameiea</h1>
        <p class="tagline">Story First, Drawing Optional.<br />Free local-first storyboard, webtoon &amp; AI video prompt studio.</p>
      </div>
      <section class="links" aria-label="Official Frameiea Links">
${cardMarkup}
      </section>
      <footer>
        <p>MIT Open Source · <a href="https://frameiea.com/">frameiea.com</a></p>
      </footer>
    </main>
  </body>
</html>
`
}

export function syncSiteSocialMetadata({ indexHtmlPath = PATHS.indexHtml, linksHtmlPath = PATHS.linksHtml } = {}) {
  const registry = loadRegistry()
  const channels = getEnrichedChannels()
  const activeChannels = channels.filter(
    (ch) =>
      ['profile_ready', 'api_connected', 'active'].includes(ch.state.status) &&
      typeof ch.state.profileUrl === 'string' &&
      /^https:\/\//i.test(ch.state.profileUrl) &&
      !ch.state.profileUrl.includes('{handle}'),
  )

  const sameAs = [
    registry.repoUrl || 'https://github.com/NickMoong/frameiea',
    ...activeChannels.map((ch) => ch.state.profileUrl),
  ].filter((url, idx, arr) => arr.indexOf(url) === idx)

  let indexUpdated = false
  if (fs.existsSync(indexHtmlPath)) {
    const html = fs.readFileSync(indexHtmlPath, 'utf8')
    const sameAsPattern = /"sameAs":\s*\[[^\]]*\]/
    if (sameAsPattern.test(html)) {
      const replacement = `"sameAs": ${JSON.stringify(sameAs)}`
      const nextHtml = html.replace(sameAsPattern, replacement)
      if (nextHtml !== html) {
        fs.writeFileSync(indexHtmlPath, nextHtml, 'utf8')
        indexUpdated = true
      }
    }
  }

  fs.mkdirSync(path.dirname(linksHtmlPath), { recursive: true })
  const linksHtml = buildLinksHtml(activeChannels, registry)
  fs.writeFileSync(linksHtmlPath, linksHtml, 'utf8')

  return {
    activeChannelCount: activeChannels.length,
    sameAs,
    indexUpdated,
    linksHtmlPath,
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('sync-site.mjs')) {
  const res = syncSiteSocialMetadata()
  console.log(`Synced Frameiea official links (${res.activeChannelCount} active SNS channels + GitHub).`)
  console.log(`  - sameAs entries: ${res.sameAs.length} (index.html updated: ${res.indexUpdated})`)
  console.log(`  - Link-in-Bio page written: ${res.linksHtmlPath}`)
}
