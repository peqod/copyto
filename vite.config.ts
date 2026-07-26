import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'node:path';

// Dashboard: a normal extension page. ES modules are fine here.
// publicDir is disabled because scripts/build.mjs copies public/ to dist/ root,
// not into the dashboard subdirectory.
export default defineConfig({
  root: resolve(import.meta.dirname, 'src/dashboard'),
  base: './',
  publicDir: false,
  plugins: [svelte()],
  build: {
    outDir: resolve(import.meta.dirname, 'dist/dashboard'),
    emptyOutDir: false,
    target: 'chrome120',
    rollupOptions: {
      output: {
        // Unhashed names keep manifest.json paths stable across builds.
        entryFileNames: '[name].js',
        chunkFileNames: '[name].js',
        assetFileNames: '[name][extname]',
      },
    },
  },
});
