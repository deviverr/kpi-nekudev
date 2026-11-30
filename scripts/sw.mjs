// Generates dist/sw.js after the build: precache pages + assets (not the 100 MB compiler), runtime cache the rest.
import { generateSW } from 'workbox-build';

const { count, size, warnings } = await generateSW({
  globDirectory: 'dist',
  globPatterns: ['**/*.{html,css,js,mjs,svg,png,ico,webmanifest,woff2,json}'],
  globIgnores: ['**/llvm*', '**/pagefind/**', 'sw.js', 'workbox-*.js', '**/og.png', '_astro/mathlive*', '_astro/esm.*', '_astro/editor.*', '_astro/katex.*', '_astro/*.woff2'],
  swDest: 'dist/sw.js',
  maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
  cleanupOutdatedCaches: true,
  clientsClaim: true,
  skipWaiting: true,
  navigateFallback: null,
  dontCacheBustURLsMatching: /\/_astro\//,
  runtimeCaching: [
    { urlPattern: ({ url }) => url.pathname.startsWith('/api/'), handler: 'NetworkOnly' },
    { urlPattern: ({ url }) => /\/_astro\/llvm/.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'compiler', expiration: { maxEntries: 8 } } },
    { urlPattern: ({ url }) => url.pathname.startsWith('/_astro/'), handler: 'CacheFirst', options: { cacheName: 'assets', expiration: { maxEntries: 200 } } },
    { urlPattern: ({ url }) => url.pathname.startsWith('/pagefind/'), handler: 'StaleWhileRevalidate', options: { cacheName: 'search' } },
    { urlPattern: ({ request }) => request.mode === 'navigate', handler: 'NetworkFirst', options: { cacheName: 'pages', networkTimeoutSeconds: 4 } },
  ],
});
for (const w of warnings) console.warn(w);
console.log(`sw: ${count} files, ${(size / 1024 / 1024).toFixed(1)} MB precached`);
