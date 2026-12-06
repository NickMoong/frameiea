import { useCallback } from 'react'
import { useFrameieaStore } from '@/store/useFrameieaStore'
import { t as translate, type MessageKey } from './index'

export function useT() {
  const lang = useFrameieaStore((s) => s.lang)
  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang],
  )
  return {
    lang,
    t,
  }
}
