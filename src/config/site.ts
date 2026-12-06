export const SITE_CONFIG = {
  siteUrl: 'https://nickmoong.github.io/frameiea/',
  repoUrl: 'https://github.com/NickMoong/frameiea',
  issuesUrl: 'https://github.com/NickMoong/frameiea/issues',
  licenseUrl: 'https://github.com/NickMoong/frameiea/blob/main/LICENSE',
  philosophyUrl: 'https://github.com/NickMoong/frameiea/blob/main/PHILOSOPHY.md',
  licenseName: 'MIT',
  appName: 'Frameiea',
  appVersion: '0.1.0',
} as const

export type SiteConfig = typeof SITE_CONFIG
