/**
 * Offline PWA Service Worker registration helper.
 * Runs only in production builds so Vite HMR & dev tooling stay unaffected,
 * and fails silently in restricted environments so console stays 100% clean.
 */
export function registerOfflineServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  const env = (import.meta as ImportMeta & { env?: { PROD?: boolean } }).env
  if (!env?.PROD) return

  const protocol = window.location.protocol
  if (protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
    return
  }

  const register = () => {
    void navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch(() => {
        // Silently ignore in sandboxed/private browsing contexts
      })
  }

  if (document.readyState === 'complete') {
    register()
  } else {
    window.addEventListener('load', register, { once: true })
  }
}
