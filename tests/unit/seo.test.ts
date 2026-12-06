import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const PUBLIC_DIR = path.join(ROOT_DIR, 'public')
const SITE_ORIGIN = 'https://frameiea.com'

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8')
}

function urlToHtmlFile(url: string): string {
  const parsed = new URL(url)
  expect(parsed.origin).toBe(SITE_ORIGIN)
  const cleanPath = parsed.pathname.replace(/^\/+|\/+$/g, '')
  if (!cleanPath) return path.join(ROOT_DIR, 'index.html')
  return path.join(PUBLIC_DIR, cleanPath, 'index.html')
}

function extractCanonical(html: string): string | null {
  const m = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"\s*\/?>/i)
  return m ? m[1] : null
}

function extractHreflangs(html: string): Map<string, string> {
  const map = new Map<string, string>()
  const regex = /<link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"\s*\/?>/gi
  let match: RegExpExecArray | null
  while ((match = regex.exec(html)) !== null) {
    map.set(match[1], match[2])
  }
  return map
}

function extractJsonLdBlocks(html: string): unknown[] {
  const blocks: unknown[] = []
  const regex = /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi
  let match: RegExpExecArray | null
  while ((match = regex.exec(html)) !== null) {
    blocks.push(JSON.parse(match[1]))
  }
  return blocks
}

function extractSummaryTexts(html: string): string[] {
  const summaries: string[] = []
  const regex = /<summary>([\s\S]*?)<\/summary>/gi
  let match: RegExpExecArray | null
  while ((match = regex.exec(html)) !== null) {
    summaries.push(
      match[1]
        .replace(/<[^>]+>/g, '')
        .replaceAll('&amp;', '&')
        .replace(/\s+/g, ' ')
        .trim(),
    )
  }
  return summaries
}

describe('Google Search & Technical SEO invariants', () => {
  const sitemapXml = readText('public/sitemap.xml')
  const sitemapUrls = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])

  it('lists valid HTTPS canonical URLs in sitemap.xml with lastmod and matching HTML files', () => {
    expect(sitemapUrls.length).toBeGreaterThanOrEqual(10)
    expect(new Set(sitemapUrls).size).toBe(sitemapUrls.length)

    const urlBlocks = [...sitemapXml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1])
    expect(urlBlocks.length).toBe(sitemapUrls.length)

    for (const block of urlBlocks) {
      expect(block).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/)
    }

    for (const url of sitemapUrls) {
      const htmlPath = urlToHtmlFile(url)
      expect(fs.existsSync(htmlPath), `Missing HTML file for sitemap URL ${url}: ${htmlPath}`).toBe(
        true,
      )
      const html = fs.readFileSync(htmlPath, 'utf8')
      expect(extractCanonical(html), `Canonical mismatch on ${url}`).toBe(url)
    }
  })

  it('enforces complete metadata, favicons, and valid JSON-LD on every indexable page', () => {
    for (const url of sitemapUrls) {
      const html = fs.readFileSync(urlToHtmlFile(url), 'utf8')

      expect(html, `${url} missing <title>`).toMatch(/<title>[^<]+<\/title>/i)
      expect(html, `${url} missing meta description`).toMatch(/name="description"/i)
      expect(html, `${url} missing robots directive`).toMatch(/name="robots"[^>]*index,\s*follow/i)
      expect(html, `${url} missing og:title`).toMatch(/property="og:title"/i)
      expect(html, `${url} missing og:image`).toMatch(/property="og:image"/i)
      expect(html, `${url} missing twitter:card`).toMatch(/name="twitter:card"/i)
      expect(html, `${url} missing 48x48 favicon`).toContain('/favicon-48x48.png')
      expect(html, `${url} missing 192x192 icon`).toContain('/icon-192.png')
      expect(html, `${url} missing favicon.ico`).toContain('/favicon.ico')

      const blocks = extractJsonLdBlocks(html)
      expect(blocks.length, `${url} must contain valid JSON-LD`).toBeGreaterThan(0)
    }
  })

  it('maintains strictly reciprocal hreflang clusters across HTML pages and sitemap.xml', () => {
    const htmlHreflangs = new Map<string, Map<string, string>>()

    for (const url of sitemapUrls) {
      const html = fs.readFileSync(urlToHtmlFile(url), 'utf8')
      const alternates = extractHreflangs(html)
      htmlHreflangs.set(url, alternates)

      if (alternates.size > 0) {
        expect(alternates.has('x-default'), `${url} hreflang cluster missing x-default`).toBe(true)
        const values = [...alternates.values()]
        expect(values, `${url} must self-reference in hreflang`).toContain(url)
      }
    }

    // Verify bidirectional reciprocity
    for (const [sourceUrl, alternates] of htmlHreflangs.entries()) {
      for (const [langCode, targetUrl] of alternates.entries()) {
        if (langCode === 'x-default') continue
        const targetMap = htmlHreflangs.get(targetUrl)
        expect(targetMap, `Target ${targetUrl} referenced from ${sourceUrl} not in sitemap`).toBeDefined()
        const targetValues = [...(targetMap?.values() ?? [])]
        expect(
          targetValues,
          `Missing reciprocal hreflang return tag on ${targetUrl} back to ${sourceUrl}`,
        ).toContain(sourceUrl)
      }
    }

    // Verify sitemap.xml xhtml:link matches HTML alternates 1-to-1
    const urlBlocks = [...sitemapXml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1])
    for (const block of urlBlocks) {
      const loc = block.match(/<loc>([^<]+)<\/loc>/)?.[1]
      expect(loc).toBeDefined()
      const smLinks = new Map<string, string>()
      for (const m of block.matchAll(/<xhtml:link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"\s*\/>/g)) {
        smLinks.set(m[1], m[2])
      }
      expect(smLinks, `Sitemap hreflang mismatch for ${loc}`).toEqual(htmlHreflangs.get(loc!))
    }
  })

  it('ensures every FAQPage JSON-LD question is visibly rendered in page HTML', () => {
    for (const url of sitemapUrls) {
      const html = fs.readFileSync(urlToHtmlFile(url), 'utf8')
      const summaries = extractSummaryTexts(html)
      const blocks = extractJsonLdBlocks(html)

      for (const block of blocks) {
        const nodes = Array.isArray((block as { '@graph'?: unknown[] })['@graph'])
          ? (block as { '@graph': Record<string, unknown>[] })['@graph']
          : [block as Record<string, unknown>]

        for (const node of nodes) {
          if (node['@type'] !== 'FAQPage') continue
          const questions = (node.mainEntity as { name: string }[]) ?? []
          expect(questions.length, `${url} FAQPage must have questions`).toBeGreaterThan(0)
          for (const q of questions) {
            expect(
              summaries,
              `Hidden FAQPage schema violation on ${url}: "${q.name}" is not visibly rendered in <summary>`,
            ).toContain(q.name)
          }
        }
      }
    }
  })

  it('prevents soft-404s in firebase.json, provides noindex 404.html, and exposes robots.txt sitemap', () => {
    const robotsTxt = readText('public/robots.txt')
    expect(robotsTxt).toContain('Sitemap: https://frameiea.com/sitemap.xml')

    const notFoundHtml = readText('public/404.html')
    expect(notFoundHtml).toMatch(/name="robots"\s+content="noindex,\s*follow"/i)

    const firebaseConfig = JSON.parse(readText('firebase.json')) as {
      hosting: {
        headers: { source: string; headers: { key: string; value: string }[] }[]
        rewrites: { source: string; destination: string }[]
      }
    }

    // Must not use blanket ** -> /index.html soft-404 rewrite
    const hasCatchAllRewrite = firebaseConfig.hosting.rewrites.some((r) => r.source === '**')
    expect(hasCatchAllRewrite).toBe(false)
    expect(firebaseConfig.hosting.rewrites.some((r) => r.source === '/app')).toBe(true)
    expect(firebaseConfig.hosting.rewrites.some((r) => r.source === '/studio')).toBe(true)

    // Security headers must be configured
    const globalHeaders = firebaseConfig.hosting.headers.find((h) => h.source === '**')
    expect(globalHeaders).toBeDefined()
    const keys = globalHeaders?.headers.map((h) => h.key) ?? []
    expect(keys).toContain('X-Content-Type-Options')
    expect(keys).toContain('Referrer-Policy')
    expect(keys).toContain('X-Frame-Options')
  })
})
