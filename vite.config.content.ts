import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Content script: IIFE, not ESM. MV3 content scripts declared in the manifest
// are not module scripts, so `import` at runtime is unavailable — everything
// must be inlined into one self-executing bundle.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: false,
    target: 'chrome120',
    lib: {
      entry: resolve(import.meta.dirname, 'src/capture/content.ts'),
      formats: ['iife'],
      name: 'CopyToContent',
      fileName: () => 'content.js',
    },
    rollupOptions: {
      output: { inlineDynamicImports: true, extend: true },
    },
  },
});
