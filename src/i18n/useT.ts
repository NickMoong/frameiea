import { useFrameieaStore } from '@/store/useFrameieaStore'
import { t, type MessageKey } from './index'

export function useT() {
  const lang = useFrameieaStore((s) => s.lang)
  return {
    lang,
    t: (key: MessageKey, vars?: Record<string, string | number>) => t(lang, key, vars),
  }
}
