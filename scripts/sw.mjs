// Generates dist/sw.js after the build: precache pages + assets (not the 100 MB compiler), runtime cache the rest.
import { generateSW } from 'workbox-build';

const { count, size, warnings } = await generateSW({
  globDirectory: 'dist',
  // Only the shell is precached (~1 MB); pages are cached as you visit them (offline for everything you have opened).
  globPatterns: ['offline/index.html', 'index.html', 'en/index.html', '404.html', 'en/404.html', '*/index.html', 'en/*/index.html', '_astro/*.{css,js}', '*.{svg,png,ico,webmanifest}', 'cat/*.png'],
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
    // Questions of the tests page and hidden tests of the exercises: both work offline once opened.
    { urlPattern: ({ url }) => url.pathname === '/lesson-bank.json' || url.pathname.startsWith('/exercise-tests/'), handler: 'StaleWhileRevalidate', options: { cacheName: 'questions', expiration: { maxEntries: 120 } } },
    { urlPattern: ({ request }) => request.mode === 'navigate', handler: 'NetworkFirst', options: { cacheName: 'pages', networkTimeoutSeconds: 4, precacheFallback: { fallbackURL: '/offline/index.html' } } },
  ],
});
for (const w of warnings) console.warn(w);
console.log(`sw: ${count} files, ${(size / 1024 / 1024).toFixed(1)} MB precached`);
