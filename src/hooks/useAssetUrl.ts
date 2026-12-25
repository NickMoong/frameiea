import { useEffect, useState } from 'react'
import { assetStore } from '@/adapters/assetStore'
import { resolvePublicUrl } from '@/config/publicUrl'
import { isAufAssetUri } from '@/core/canvasView'

/**
 * Resolves an image or media URL (`auf-asset://...`, `data:...`, `https://...`, `blob:...`)
 * into a browser-renderable `src` string with synchronous warm-cache hit (zero flicker).
 */
export function useAssetUrl(url: string | undefined): string | undefined {
  const [resolved, setResolved] = useState<string | undefined>(() => {
    if (!url) return undefined
    if (!isAufAssetUri(url)) return resolvePublicUrl(url)
    return assetStore.peekObjectUrl(url) ?? undefined
  })

  useEffect(() => {
    if (!url) {
      setResolved(undefined)
      return
    }
    if (!isAufAssetUri(url)) {
      setResolved(resolvePublicUrl(url))
      return
    }

    const warm = assetStore.peekObjectUrl(url)
    if (warm) {
      setResolved(warm)
      return
    }

    let cancelled = false
    void assetStore
      .resolveObjectUrl(url)
      .catch(() => null)
      .then((objectUrl) => {
        if (!cancelled) {
          setResolved(objectUrl ?? undefined)
        }
      })

    const unsubscribe = assetStore.subscribe((cachedUri, objectUrl) => {
      if (!cancelled && cachedUri === url) {
        setResolved(objectUrl)
      }
    })

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [url])

  return resolved
}
