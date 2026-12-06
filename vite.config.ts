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

export default defineConfig({
  base: './',
  plugins: [react(), frameieaOfflinePwaPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'flow-vendor': ['@xyflow/react'],
          'dnd-vendor': ['@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities'],
          'export-vendor': ['jszip', 'zod'],
          'psd-vendor': ['ag-psd'],
        },
      },
    },
  },
})
