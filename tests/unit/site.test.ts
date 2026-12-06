import { describe, expect, it } from 'vitest'
import { SITE_CONFIG } from '@/config/site'

describe('SITE_CONFIG single source of truth', () => {
  it('defines canonical HTTPS URLs for the site and repository', () => {
    expect(SITE_CONFIG.siteUrl).toBe('https://nickmoong.github.io/frameiea/')
    expect(SITE_CONFIG.repoUrl).toBe('https://github.com/NickMoong/frameiea')
    expect(SITE_CONFIG.issuesUrl).toBe('https://github.com/NickMoong/frameiea/issues')
    expect(SITE_CONFIG.licenseUrl).toBe('https://github.com/NickMoong/frameiea/blob/main/LICENSE')
    expect(SITE_CONFIG.philosophyUrl).toBe(
      'https://github.com/NickMoong/frameiea/blob/main/PHILOSOPHY.md',
    )

    const urls = [
      SITE_CONFIG.siteUrl,
      SITE_CONFIG.repoUrl,
      SITE_CONFIG.issuesUrl,
      SITE_CONFIG.licenseUrl,
      SITE_CONFIG.philosophyUrl,
    ]
    for (const rawUrl of urls) {
      const parsed = new URL(rawUrl)
      expect(parsed.protocol).toBe('https:')
    }

    expect(SITE_CONFIG.issuesUrl.startsWith(SITE_CONFIG.repoUrl)).toBe(true)
    expect(SITE_CONFIG.licenseUrl.startsWith(SITE_CONFIG.repoUrl)).toBe(true)
    expect(SITE_CONFIG.philosophyUrl.startsWith(SITE_CONFIG.repoUrl)).toBe(true)
  })

  it('exposes valid application metadata and MIT license fields', () => {
    expect(SITE_CONFIG.appName).toBe('Frameiea')
    expect(SITE_CONFIG.licenseName).toBe('MIT')
    expect(SITE_CONFIG.appVersion).toBe('0.1.0')
    expect(SITE_CONFIG.appVersion).toMatch(/^\d+\.\d+\.\d+$/)
  })
})
