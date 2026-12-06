import { afterEach, describe, expect, it, vi } from 'vitest'
import { ACT_META, STORY_ACT_ORDER, getActLabel } from '@/core/storyArc'
import {
  EN_MESSAGES,
  ES_MESSAGES,
  JA_MESSAGES,
  KO_MESSAGES,
  MESSAGES,
  SUPPORTED_LANGS,
  ZH_MESSAGES,
  getInitialLang,
  isSupportedLang,
  saveLang,
  t,
  type Lang,
  type MessageKey,
} from '@/i18n'

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{[a-zA-Z0-9_]+\}/g) ?? []
  return [...new Set(matches)].sort()
}

describe('i18n dictionary & 5-language support', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('maintains 100% key parity, non-empty strings, and matching placeholders across all 5 locales', () => {
    const enKeys = Object.keys(EN_MESSAGES).sort()
    const locales: [Lang, Record<MessageKey, string>][] = [
      ['ko', KO_MESSAGES],
      ['ja', JA_MESSAGES],
      ['zh', ZH_MESSAGES],
      ['es', ES_MESSAGES],
    ]

    expect(SUPPORTED_LANGS.map((l) => l.code)).toEqual(['en', 'ko', 'ja', 'zh', 'es'])

    for (const [code, dict] of locales) {
      expect(Object.keys(dict).sort(), `${code} keys must match EN_MESSAGES`).toEqual(enKeys)
      expect(MESSAGES[code]).toBe(dict)

      for (const key of enKeys as MessageKey[]) {
        const enVal = EN_MESSAGES[key]
        const locVal = dict[key]

        expect(enVal.trim().length, `EN_MESSAGES["${key}"] must be non-empty`).toBeGreaterThan(0)
        expect(locVal.trim().length, `${code}["${key}"] must be non-empty`).toBeGreaterThan(0)
        expect(
          extractPlaceholders(locVal),
          `Placeholder mismatch in ${code} for key "${key}"`,
        ).toEqual(extractPlaceholders(enVal))
      }
    }
  })

  it('defaults getInitialLang() to "en" and persists all 5 supported languages', () => {
    expect(getInitialLang()).toBe('en')
    expect(isSupportedLang('fr')).toBe(false)

    const store = new Map<string, string>()
    vi.stubGlobal('window', {})
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v)
      },
    })
    vi.stubGlobal('document', { documentElement: { lang: 'en' } })

    expect(getInitialLang()).toBe('en')

    store.set('frameiea:lang', 'fr')
    expect(getInitialLang()).toBe('en')

    for (const { code } of SUPPORTED_LANGS) {
      expect(isSupportedLang(code)).toBe(true)
      saveLang(code)
      expect(getInitialLang()).toBe(code)
      expect(document.documentElement.lang).toBe(code)
    }
  })

  it('defaults getInitialLang() to "en" if localStorage throws', () => {
    vi.stubGlobal('window', {})
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('SecurityError')
      },
    })
    expect(getInitialLang()).toBe('en')
  })

  it('prefers valid ?lang= query parameter over localStorage in getInitialLang()', () => {
    const store = new Map<string, string>([['frameiea:lang', 'en']])
    vi.stubGlobal('window', { location: { search: '?lang=ko' } })
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
    })
    expect(getInitialLang()).toBe('ko')

    vi.stubGlobal('window', { location: { search: '?lang=invalid' } })
    expect(getInitialLang()).toBe('en')
  })

  it('interpolates template variables via t() across locales', () => {
    expect(t('en', 'board.takeBadge', { current: 2, total: 5 })).toBe('Take 2/5')
    expect(t('ko', 'board.takeBadge', { current: 2, total: 5 })).toBe('시안 2/5')
    expect(t('ja', 'board.takeBadge', { current: 2, total: 5 })).toBe('案 2/5')
    expect(t('zh', 'board.takeBadge', { current: 2, total: 5 })).toBe('版本 2/5')
    expect(t('es', 'board.takeBadge', { current: 2, total: 5 })).toBe('Toma 2/5')
  })

  it('returns localized ACT labels for all 5 languages from getActLabel()', () => {
    expect(ACT_META.intro.label).toBe('Intro')
    expect(ACT_META.intro.labelKo).toBe('도입')

    for (const act of STORY_ACT_ORDER) {
      expect(getActLabel(act, 'en')).toBe(ACT_META[act].label)
      expect(getActLabel(act, 'ko')).toBe(ACT_META[act].labelKo)
      expect(getActLabel(act, 'ja').length).toBeGreaterThan(0)
      expect(getActLabel(act, 'zh').length).toBeGreaterThan(0)
      expect(getActLabel(act, 'es').length).toBeGreaterThan(0)
    }
  })
})
