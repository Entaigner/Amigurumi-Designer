import { defineConfig } from 'vite';
import { localPlugin } from './tools/vite-plugin-local.js';
import { noticesPlugin } from './tools/vite-plugin-notices.js';

/**
 * The download build: `npm run build:local` makes dist-local/, a folder that opens
 * by double-clicking index.html, with no server. One classic script holds the whole app (and the
 * PDF maker, which the web build loads later), so the page needs no other code file.
 */
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    outDir: 'dist-local',
    chunkSizeWarningLimit: 4000,
    rolldownOptions: {
      output: { format: 'iife', inlineDynamicImports: true },
      // A classic script has no import.meta; the only uses left (jsPDF's and Vite's loaders
      // of later parts) get {} and are never needed, as every part is already in the script.
      onLog(level, log, handler) {
        if (log.code !== 'EMPTY_IMPORT_META') handler(level, log);
      },
    },
  },
  worker: { format: 'iife' },
  plugins: [noticesPlugin(), localPlugin()],
});
