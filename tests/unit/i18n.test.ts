import { afterEach, describe, expect, it, vi } from 'vitest'
import { ACT_META, STORY_ACT_ORDER, getActLabel } from '@/core/storyArc'
import {
  EN_MESSAGES,
  KO_MESSAGES,
  getInitialLang,
  saveLang,
  t,
  type MessageKey,
} from '@/i18n'

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{[a-zA-Z0-9_]+\}/g) ?? []
  return [...new Set(matches)].sort()
}

describe('i18n dictionary & English-first defaults', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('maintains 100% key parity and non-empty strings between EN_MESSAGES and KO_MESSAGES', () => {
    const enKeys = Object.keys(EN_MESSAGES).sort()
    const koKeys = Object.keys(KO_MESSAGES).sort()

    expect(enKeys).toEqual(koKeys)

    for (const key of enKeys as MessageKey[]) {
      const enVal = EN_MESSAGES[key]
      const koVal = KO_MESSAGES[key]

      expect(enVal.trim().length, `EN_MESSAGES["${key}"] must be non-empty`).toBeGreaterThan(0)
      expect(koVal.trim().length, `KO_MESSAGES["${key}"] must be non-empty`).toBeGreaterThan(0)
      expect(
        extractPlaceholders(koVal),
        `Placeholder mismatch for key "${key}"`,
      ).toEqual(extractPlaceholders(enVal))
    }
  })

  it('defaults getInitialLang() to "en" when window or saved preference is absent or invalid', () => {
    // Node environment (no window)
    expect(getInitialLang()).toBe('en')

    // Browser environment with empty localStorage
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

    // Invalid saved value falls back to 'en'
    store.set('frameiea:lang', 'fr')
    expect(getInitialLang()).toBe('en')

    // Explicit 'ko' and 'en' preferences persist via saveLang
    saveLang('ko')
    expect(getInitialLang()).toBe('ko')
    expect(document.documentElement.lang).toBe('ko')

    saveLang('en')
    expect(getInitialLang()).toBe('en')
    expect(document.documentElement.lang).toBe('en')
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

  it('interpolates template variables via t()', () => {
    expect(t('en', 'board.takeBadge', { current: 2, total: 5 })).toBe('Take 2/5')
    expect(t('ko', 'board.takeBadge', { current: 2, total: 5 })).toBe('시안 2/5')
  })

  it('uses English-first ACT_META and returns expected EN/KO labels from getActLabel()', () => {
    expect(ACT_META.intro.label).toBe('Intro')
    expect(ACT_META.intro.labelKo).toBe('도입')
    expect(ACT_META.event.label).toBe('Event')
    expect(ACT_META.event.labelKo).toBe('전개')
    expect(ACT_META.tension.label).toBe('Tension')
    expect(ACT_META.tension.labelKo).toBe('위기')
    expect(ACT_META.climax.label).toBe('Climax')
    expect(ACT_META.climax.labelKo).toBe('절정')

    for (const act of STORY_ACT_ORDER) {
      expect(getActLabel(act, 'en')).toBe(ACT_META[act].label)
      expect(getActLabel(act, 'ko')).toBe(ACT_META[act].labelKo)
    }
  })
})
