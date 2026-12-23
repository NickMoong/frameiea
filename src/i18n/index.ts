import { EN_MESSAGES, type MessageKey } from './locales/en'
import { ES_MESSAGES } from './locales/es'
import { JA_MESSAGES } from './locales/ja'
import { KO_MESSAGES } from './locales/ko'
import { ZH_MESSAGES } from './locales/zh'

export type Lang = 'en' | 'ko' | 'ja' | 'zh' | 'es'

export interface SupportedLangMeta {
  code: Lang
  shortLabel: string
  nativeLabel: string
  htmlLang: string
}

export const SUPPORTED_LANGS: readonly SupportedLangMeta[] = [
  { code: 'en', shortLabel: 'EN', nativeLabel: 'English', htmlLang: 'en' },
  { code: 'ko', shortLabel: 'KO', nativeLabel: '한국어', htmlLang: 'ko' },
  { code: 'ja', shortLabel: 'JA', nativeLabel: '日本語', htmlLang: 'ja' },
  { code: 'zh', shortLabel: 'ZH', nativeLabel: '简体中文', htmlLang: 'zh-CN' },
  { code: 'es', shortLabel: 'ES', nativeLabel: 'Español', htmlLang: 'es' },
] as const

/** Locale for dates and numbers in the given UI language. */
export function getLocaleTag(lang: Lang): string {
  return SUPPORTED_LANGS.find((l) => l.code === lang)?.htmlLang ?? 'en'
}

const LANG_CODES = new Set<string>(SUPPORTED_LANGS.map((l) => l.code))
const LANG_STORAGE_KEY = 'frameiea:lang'

export function isSupportedLang(value: string | null | undefined): value is Lang {
  return typeof value === 'string' && LANG_CODES.has(value)
}

export function getInitialLang(): Lang {
  if (typeof window === 'undefined') return 'en'
  try {
    const search = window.location?.search
    if (typeof search === 'string' && search.length > 1) {
      const urlLang = new URLSearchParams(search).get('lang')
      if (isSupportedLang(urlLang)) return urlLang
    }
  } catch {
    // ignore URL parsing errors
  }
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY)
    if (isSupportedLang(saved)) return saved
  } catch {
    // ignore storage errors
  }
  return 'en'
}

export function saveLang(lang: Lang): void {
  if (typeof window !== 'undefined') {
    document.documentElement.lang = lang
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang)
    } catch {
      // ignore storage errors
    }
  }
}

export { EN_MESSAGES, KO_MESSAGES, JA_MESSAGES, ZH_MESSAGES, ES_MESSAGES }
export type { MessageKey }

export const MESSAGES: Record<Lang, Record<MessageKey, string>> = {
  en: EN_MESSAGES,
  ko: KO_MESSAGES,
  ja: JA_MESSAGES,
  zh: ZH_MESSAGES,
  es: ES_MESSAGES,
}

export function t(
  lang: Lang,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  const dict = MESSAGES[lang] ?? MESSAGES.en
  let text: string = dict[key] ?? MESSAGES.en[key] ?? key
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v))
    }
  }
  return text
}
