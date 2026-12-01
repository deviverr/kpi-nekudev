// Link checker over dist/. --internal: only internal links (CI); default also checks external links (cached HEAD/GET).
import { readdirSync, readFileSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const internalOnly = process.argv.includes('--internal');
const root = 'dist';
const pages = [];
const walk = (d) => readdirSync(d).forEach((f) => { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.html')) pages.push(p); });
walk(root);
const internal = new Map(), external = new Map();
for (const p of pages) {
  const html = readFileSync(p, 'utf8');
  for (const m of html.matchAll(/<(?:a|link)\b[^>]*\bhref="([^"]+)"/g)) {
    const u = m[1].replace(/&amp;/g, '&');
    if (/^(mailto:|tel:|javascript:|#|data:)/.test(u)) continue;
    if (/^https?:\/\//.test(u)) {
      if (u.startsWith('https://kpi.nekudev.com')) { (internal.get(u.slice(23) || '/') ?? internal.set(u.slice(23) || '/', new Set()).get(u.slice(23) || '/')).add(p); continue; }
      (external.get(u) ?? external.set(u, new Set()).get(u)).add(p);
    } else if (u.startsWith('/')) (internal.get(u) ?? internal.set(u, new Set()).get(u)).add(p);
  }
}
let bad = 0;
for (const [u, from] of internal) {
  const path = decodeURI(u.split(/[?#]/)[0]);
  if (path.startsWith('/api/')) continue;
  if (process.argv.includes('--skip-pdf') && path.startsWith('/pdf/')) continue; // PDFs are generated at deploy time
  const ok = existsSync(join(root, path)) && (statSync(join(root, path)).isFile() || existsSync(join(root, path, 'index.html')));
  if (!ok) { bad++; console.error(`broken internal ${u} (from ${[...from][0]})`); }
}
console.log(`internal: ${internal.size} checked`);
if (!internalOnly) {
  const cacheFile = '.agent/link-cache.json';
  const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {};
  const urls = [...external.keys()];
  const check = async (u) => {
    if (cache[u]?.ok && Date.now() - cache[u].t < 7 * 864e5) return cache[u];
    let status = 0;
    for (const method of ['HEAD', 'GET']) {
      try {
        const r = await fetch(u, { method, redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (link-check)', accept: 'text/html,*/*' }, signal: AbortSignal.timeout(15000) });
        status = r.status;
        if (r.ok) break;
      } catch { status = -1; }
    }
    const ok = (status >= 200 && status < 400) || status === 403 || status === 429; // some sites block bots
    return (cache[u] = { ok, status, t: Date.now() });
  };
  const queue = [...urls];
  await Promise.all(Array.from({ length: 8 }, async () => { while (queue.length) { const u = queue.pop(); await check(u); } }));
  writeFileSync(cacheFile, JSON.stringify(cache, null, 1));
  for (const u of urls) if (!cache[u].ok) { bad++; console.error(`broken external ${u} [${cache[u].status}] (from ${[...external.get(u)][0]})`); }
  const soft = urls.filter((u) => [403, 429].includes(cache[u].status));
  if (soft.length) console.warn(`unverifiable (403/429, bot-blocked): ${soft.length}\n  ${soft.join('\n  ')}`);
  console.log(`external: ${urls.length} checked`);
}
if (bad) { console.error(`${bad} broken links`); process.exit(1); }
