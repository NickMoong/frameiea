import { createHash } from 'node:crypto'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Zero-dependency offline PWA Service Worker emitter.
 * Generates a build-hashed `sw.js` that precaches the SPA shell, built JS/CSS chunks,
 * manifest, and icons so Frameiea launches and edits 100% offline.
 */
function frameieaOfflinePwaPlugin(): Plugin {
  return {
    name: 'frameiea-offline-pwa',
    apply: 'build',
    generateBundle(_options, bundle) {
      const bundleAssets = Object.keys(bundle)
        .filter((fileName) => /\.(js|css|svg|png|woff2?)$/i.test(fileName))
        .map((fileName) => `/${fileName.replace(/^\/+/, '')}`)

      const shellAssets = [
        '/',
        '/index.html',
        '/manifest.webmanifest',
        '/favicon.svg',
        '/favicon.ico',
        '/icon-192.png',
        '/icon-512.png',
      ]

      const precacheUrls = Array.from(new Set([...shellAssets, ...bundleAssets])).sort()
      const versionHash = createHash('sha256')
        .update(precacheUrls.join('\n'))
        .digest('hex')
        .slice(0, 12)
      const cacheName = `frameiea-pwa-${versionHash}`

      const swSource = `/* Frameiea Offline PWA Service Worker (${cacheName}) */
const CACHE_NAME = ${JSON.stringify(cacheName)};
const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('frameiea-pwa-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (!req.url.startsWith('http://') && !req.url.startsWith('https://')) return;

  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js') return;

  // SPA navigations (/, /app, /studio): network-first with offline index.html fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          const shell = (await caches.match('/index.html')) || (await caches.match('/'));
          return shell || Response.error();
        })
    );
    return;
  }

  // Immutable content-hashed Vite assets: cache-first
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // Other same-origin static files: stale-while-revalidate
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached || Response.error());
      return cached || fetchPromise;
    })
  );
});
`

      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: swSource,
      })
    },
  }
}

/**
 * Assets are linked from the site root by default so nested routes (`/s/<shareId>`, `/app/...`) can
 * load them. Set FRAMEIEA_BASE_PATH (e.g. `/frameiea/`) when hosting under a sub-path.
 */
const basePath = `/${(process.env.FRAMEIEA_BASE_PATH ?? '').replace(/^\/+|\/+$/g, '')}/`.replace(
  '//',
  '/',
)

export default defineConfig({
  base: basePath,
  plugins: [react(), frameieaOfflinePwaPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/')
          if (normalized.includes('/node_modules/')) {
            if (
              normalized.includes('/node_modules/react/') ||
              normalized.includes('/node_modules/react-dom/') ||
              normalized.includes('/node_modules/scheduler/')
            ) {
              return 'react-vendor'
            }
            if (normalized.includes('/node_modules/@xyflow/') || normalized.includes('/node_modules/d3-')) {
              return 'flow-vendor'
            }
            if (normalized.includes('/node_modules/@dnd-kit/')) {
              return 'dnd-vendor'
            }
            if (normalized.includes('/node_modules/ag-psd/')) {
              return 'psd-vendor'
            }
            if (normalized.includes('/node_modules/mediabunny/')) {
              return 'media-vendor'
            }
            if (normalized.includes('/node_modules/jszip/') || normalized.includes('/node_modules/zod/')) {
              return 'export-vendor'
            }
            if (
              normalized.includes('/node_modules/lucide-react/') ||
              normalized.includes('/node_modules/zustand/') ||
              normalized.includes('/node_modules/perfect-freehand/') ||
              normalized.includes('/node_modules/idb-keyval/')
            ) {
              return 'ui-vendor'
            }
          }
          if (normalized.includes('/src/i18n/locales/')) {
            return 'i18n-locales'
          }
          if (normalized.includes('/src/core/adapters/')) {
            return 'pro-adapters'
          }
          return undefined
        },
      },
    },
  },
})
