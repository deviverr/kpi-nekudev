// Every topic/doc exists in both languages with the same order; UI dictionaries have the same keys.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

let bad = 0;
const fail = (m) => { console.error('i18n:', m); bad++; };
for (const base of ['content', 'docs']) {
  const list = (lang) => {
    const out = new Map();
    const root = join(base, lang);
    if (!existsSync(root)) return out;
    const walk = (d, rel) => readdirSync(d, { withFileTypes: true }).forEach((e) => {
      if (e.isDirectory()) walk(join(d, e.name), rel + e.name + '/');
      else if (e.name.endsWith('.mdx')) {
        const src = readFileSync(join(d, e.name), 'utf8');
        out.set(rel + e.name, src.match(/^order:\s*(\d+)/m)?.[1]);
      }
    });
    walk(root, '');
    return out;
  };
  const uk = list('uk'), en = list('en');
  for (const [k, o] of uk) { if (!en.has(k)) fail(`${base}/en/${k} missing`); else if (en.get(k) !== o) fail(`${base} ${k}: order ${o} vs ${en.get(k)}`); }
  for (const k of en.keys()) if (!uk.has(k)) fail(`${base}/uk/${k} missing`);
}
// UI keys: en is typed as Record<Key,string>, so tsc enforces completeness; here we check for empty strings.
const ui = readFileSync('src/i18n/ui.ts', 'utf8');
for (const m of ui.matchAll(/'([\w.]+)':\s*''/g)) fail(`empty UI string ${m[1]}`);
if (bad) { console.error(`${bad} i18n problems`); process.exit(1); }
console.log('i18n ok');
