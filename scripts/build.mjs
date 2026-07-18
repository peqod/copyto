// Orchestrates the three Vite builds that make up the extension.
//
// They cannot be one build: the service worker needs a single ESM file, the
// content script needs IIFE, and the dashboard is an HTML entry. Each writes
// into the same dist/ with emptyOutDir disabled, so dist/ is cleaned once here.

import { rm, mkdir, cp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'vite';

const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist');
const watch = process.argv.includes('--watch');

const configs = [
  'vite.config.background.ts',
  'vite.config.content.ts',
  'vite.config.ts', // dashboard last: slowest, and the other two are load-bearing
];

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(resolve(root, 'public'), dist, { recursive: true });

for (const configFile of configs) {
  await build({
    configFile: resolve(root, configFile),
    ...(watch ? { build: { watch: {} } } : {}),
  });
}

if (!watch) {
  console.log('\nBuilt to dist/. Load it unpacked at chrome://extensions.');
}
