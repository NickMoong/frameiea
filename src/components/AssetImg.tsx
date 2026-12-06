import type { ImgHTMLAttributes } from 'react'
import { useAssetUrl } from '@/hooks/useAssetUrl'

export interface AssetImgProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src: string | undefined
}

/**
 * Drop-in `<img>` wrapper that transparently resolves `auf-asset://` local Blob URIs
 * alongside `data:`, `blob:`, and `https://` URLs. Safe to use inside `.map()` loops.
 */
export function AssetImg({ src, ...rest }: AssetImgProps) {
  const resolved = useAssetUrl(src)
  if (!resolved) return null
  return <img src={resolved} {...rest} />
}
