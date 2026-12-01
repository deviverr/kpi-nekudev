// Renders public/og.png (1200x630) from the kitten sprite with Playwright.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

const sheet = readFileSync('public/cat/cwat.png').toString('base64');
const logo = readFileSync('public/icon.svg', 'utf8');
const html = `<!doctype html><html><body style="margin:0;width:1200px;height:630px;background:#121316;display:flex;align-items:center;gap:64px;padding:0 96px;box-sizing:border-box;font-family:-apple-system,system-ui,sans-serif;color:#e9e7e3">
<div style="width:320px;height:320px;background:url(data:image/png;base64,${sheet}) no-repeat;background-size:2560px 1600px;background-position:0 -960px;image-rendering:pixelated;flex:none"></div>
<div><div style="font-size:76px;font-weight:700;letter-spacing:-1px;line-height:1.05">KPI_LEARN</div>
<div style="font-size:34px;color:#a3a19c;margin-top:24px;line-height:1.35">Перший курс КПІ<br>C · АСД · лінійна алгебра<br>матаналіз · КДМ · українська мова</div>
<div style="font-size:30px;color:#f0b54a;margin-top:36px">kpi.nekudev.com</div></div></body></html>`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.setContent(html);
writeFileSync('public/og.png', await p.screenshot({ type: 'png' }));
await b.close();
console.log('og.png written', logo.length > 0);
