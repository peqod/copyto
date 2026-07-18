import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Service worker: MV3 allows ES modules via "type": "module" in the manifest,
// but the worker must be a single file — Chrome will not resolve split chunks
// for a registered service worker path.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: false,
    target: 'chrome120',
    lib: {
      entry: resolve(import.meta.dirname, 'src/background/index.ts'),
      formats: ['es'],
      fileName: () => 'background.js',
    },
    rollupOptions: {
      output: { inlineDynamicImports: true },
    },
  },
});
