/**
 * Privacy-first, cookieless usage metrics adapter.
 *
 * - Strictly opt-in via build-time environment variables (no hardcoded beacons).
 * - Never sends user content, scripts, titles, images, or PII.
 * - Automatically disabled on localhost / 127.0.0.1 and in automated test runs.
 *
 * Supported providers (configure any one via GitHub Actions repo variables or .env):
 *  1. Umami Cloud / self-hosted: VITE_UMAMI_WEBSITE_ID (+ optional VITE_UMAMI_SCRIPT_URL)
 *  2. Plausible:                 VITE_PLAUSIBLE_DOMAIN (+ optional VITE_PLAUSIBLE_SCRIPT_URL)
 *  3. Cloudflare Web Analytics:  VITE_CF_BEACON_TOKEN
 *  4. GoatCounter:               VITE_GOATCOUNTER_URL
 */

export type AnalyticsEventName =
  | 'mode_switch'
  | 'format_switch'
  | 'export_done'
  | 'script_import'
  | 'animatic_play'
  | 'github_star_click'

export type AnalyticsProps = Record<string, string | number | boolean>

declare global {
  interface Window {
    umami?: {
      track: (event: string, data?: AnalyticsProps) => void
    }
    plausible?: (event: string, options?: { props?: AnalyticsProps }) => void
    goatcounter?: {
      count: (vars: { path: string; title?: string; event?: boolean }) => void
    }
  }
}

let initialized = false

function isLocalEnvironment(): boolean {
  if (typeof window === 'undefined') return true
  const host = window.location?.hostname ?? ''
  return host === 'localhost' || host === '127.0.0.1' || host === '' || host.endsWith('.local')
}

function appendScript(attrs: Record<string, string>): void {
  if (typeof document === 'undefined') return
  const script = document.createElement('script')
  script.defer = true
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'src') {
      script.src = v
    } else {
      script.setAttribute(k, v)
    }
  }
  document.head.appendChild(script)
}

export function initAnalytics(): void {
  if (initialized || typeof window === 'undefined' || isLocalEnvironment()) return
  initialized = true

  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {}

  const umamiId = (env.VITE_UMAMI_WEBSITE_ID as string | undefined)?.trim()
  if (umamiId) {
    const umamiSrc =
      (env.VITE_UMAMI_SCRIPT_URL as string | undefined)?.trim() ||
      'https://cloud.umami.is/script.js'
    appendScript({
      src: umamiSrc,
      'data-website-id': umamiId,
      'data-do-not-track': 'true',
    })
  }

  const plausibleDomain = (env.VITE_PLAUSIBLE_DOMAIN as string | undefined)?.trim()
  if (plausibleDomain) {
    const plausibleSrc =
      (env.VITE_PLAUSIBLE_SCRIPT_URL as string | undefined)?.trim() ||
      'https://plausible.io/js/script.tagged-events.js'
    appendScript({
      src: plausibleSrc,
      'data-domain': plausibleDomain,
    })
  }

  const cfToken = (env.VITE_CF_BEACON_TOKEN as string | undefined)?.trim()
  if (cfToken) {
    appendScript({
      src: 'https://static.cloudflareinsights.com/beacon.min.js',
      'data-cf-beacon': JSON.stringify({ token: cfToken }),
    })
  }

  const goatUrl = (env.VITE_GOATCOUNTER_URL as string | undefined)?.trim()
  if (goatUrl) {
    appendScript({
      src: 'https://gc.zgo.at/count.js',
      'data-goatcounter': goatUrl,
    })
  }
}

export function trackEvent(event: AnalyticsEventName, props?: AnalyticsProps): void {
  if (typeof window === 'undefined' || isLocalEnvironment()) return
  try {
    if (typeof window.umami?.track === 'function') {
      window.umami.track(event, props)
    }
    if (typeof window.plausible === 'function') {
      window.plausible(event, props ? { props } : undefined)
    }
    if (typeof window.goatcounter?.count === 'function') {
      const suffix = props
        ? `/${Object.entries(props)
            .map(([k, v]) => `${k}-${String(v)}`)
            .join('_')}`
        : ''
      window.goatcounter.count({
        path: `event/${event}${suffix}`,
        title: event,
        event: true,
      })
    }
  } catch {
    // Analytics must never interrupt studio interactions.
  }
}
