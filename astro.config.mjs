import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import svelte from '@astrojs/svelte';
import sitemap from '@astrojs/sitemap';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import stripMarkers from './src/lib/md/strip-markers.mjs';
import sections from './src/lib/md/sections.mjs';

export default defineConfig({
  site: 'https://kpi.nekudev.com',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  i18n: {
    locales: ['uk', 'en'],
    defaultLocale: 'uk',
    routing: { prefixDefaultLocale: false },
  },
  markdown: {
    remarkPlugins: [remarkMath, stripMarkers],
    rehypePlugins: [rehypeKatex, sections],
    shikiConfig: { themes: { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' }, defaultColor: false },
  },
  integrations: [
    mdx(),
    svelte(),
    sitemap({ i18n: { defaultLocale: 'uk', locales: { uk: 'uk-UA', en: 'en' } } }),
  ],
  vite: {
    optimizeDeps: { exclude: ['@yowasp/clang'] },
    worker: { format: 'es' },
    // Never inline assets as data: URLs (the compiler fetches its wasm parts; CSP allows only 'self').
    build: { assetsInlineLimit: 0 },
    server: { proxy: { '/api': 'http://127.0.0.1:8799' } },
    preview: { proxy: { '/api': 'http://127.0.0.1:8799' } },
  },
});
