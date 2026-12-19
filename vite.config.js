import { defineConfig, loadEnv } from 'vite';
import { noticesPlugin } from './tools/vite-plugin-notices.js';
import { precachePlugin } from './tools/vite-plugin-precache.js';
import { translationsPlugin } from './tools/vite-plugin-translations.js';

/**
 * three.js alone is ~600 kB minified, the app with its texts in every language ~300 kB; it is
 * bundled once and cached for offline use (kB).
 */
const CHUNK_SIZE_WARNING_KB = 1000;

export default defineConfig(({ mode }) => {
  // The translating setup: VITE_TRANSLATE=true in .env.local, dev server only.
  const translating = loadEnv(mode, import.meta.dirname, 'VITE_').VITE_TRANSLATE === 'true';
  return {
    // Relative asset paths, so the app can be deployed under any sub-path.
    base: './',
    build: { target: 'es2022', chunkSizeWarningLimit: CHUNK_SIZE_WARNING_KB },
    // Notices first, so the service worker's file list includes them.
    plugins: [
      noticesPlugin(),
      precachePlugin(),
      translating && translationsPlugin({ root: import.meta.dirname }),
    ],
  };
});
