/**
 * Resolves a bundled `./samples/...` style path against the deployment base, so it also loads on
 * nested routes such as `/s/<shareId>`. Every other URL is returned unchanged.
 */
export function resolvePublicUrl(url: string): string {
  if (!url.startsWith('./')) return url
  const env = (import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env
  return `${env?.BASE_URL ?? './'}${url.slice(2)}`
}
