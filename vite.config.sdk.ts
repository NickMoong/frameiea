import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'

/**
 * Standalone SDK + CLI library build (`npm run build:sdk`).
 * Emits zero-DOM ESM modules ready for npm publishing (`@frameiea/auf` + `auf` CLI):
 *   - `dist-sdk/auf-core.mjs`
 *   - `dist-sdk/auf-cli.mjs`
 */
export default defineConfig({
  publicDir: false,
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist-sdk',
    emptyOutDir: true,
    target: 'node18',
    lib: {
      entry: {
        'auf-core': fileURLToPath(new URL('./src/core/auf.ts', import.meta.url)),
        'auf-cli': fileURLToPath(new URL('./cli/auf-cli.ts', import.meta.url)),
      },
      formats: ['es'],
    },
    rollupOptions: {
      external: ['ag-psd', 'jszip', 'zod', /^node:/],
      output: {
        entryFileNames: '[name].mjs',
        chunkFileNames: 'chunks/[name]-[hash].mjs',
      },
    },
  },
})
