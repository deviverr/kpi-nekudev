// Prints every cheat sheet to dist/pdf/<lang>-<slug>.pdf using the running preview server (default :4322).
import { chromium } from '@playwright/test';
import { readdirSync, mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:4322';
mkdirSync('dist/pdf', { recursive: true });
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const page = await browser.newPage();
for (const lang of ['uk', 'en']) {
  for (const f of readdirSync(`docs/${lang}`).filter((f) => f.startsWith('cheat-'))) {
    const slug = f.replace(/\.mdx$/, '');
    await page.goto(`${base}${lang === 'uk' ? '' : '/en'}/docs/${slug}/`, { waitUntil: 'networkidle' });
    await page.emulateMedia({ media: 'print', colorScheme: 'light' });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; localStorage.setItem('cat-hidden', '1'); });
    const out = `dist/pdf/${lang}-${slug}.pdf`;
    await page.pdf({ path: out, format: 'A4', printBackground: false, preferCSSPageSize: true });
    const pages = await page.evaluate(() => Math.ceil(document.body.scrollHeight / 1123));
    console.log(out, pages > 0 ? '' : '');
  }
}
await browser.close();
