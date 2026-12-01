/**
 * Extra check for C topics: every program in content/{uk,en}/c that content-code.test.ts runs
 * must also compile without a single warning (clang -std=c17 -Wall -Wextra).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { runClang } from '@yowasp/clang';
import { compileC } from '../../src/tools/c/compile-core';

const SLUGS = ['strings', 'structs', 'enums', 'multi-file', 'memory-model', 'dynamic-memory', 'realloc', 'streams',
  'argc-argv', 'files-dirs', 'undefined-behavior', 'debugging', 'git', 'flowcharts'];

const snips: { name: string; code: string }[] = [];
for (const lang of ['uk', 'en']) {
  const dir = join('content', lang, 'c');
  for (const f of readdirSync(dir)) {
    if (!SLUGS.includes(f.replace(/\.mdx$/, ''))) continue;
    const src = readFileSync(join(dir, f), 'utf8');
    let n = 0;
    for (const m of src.matchAll(/```c\n([\s\S]*?)```/g)) if (/\bint\s+main\s*\(/.test(m[1]!)) snips.push({ name: `${lang}/${f} #${++n}`, code: m[1]! });
    for (const m of src.matchAll(/<Tool id="flowchart"[^>]*code=\{`([\s\S]*?)`\}/g))
      snips.push({ name: `${lang}/${f} flowchart #${++n}`, code: m[1]!.replace(/\\\\/g, '\\') });
    for (const m of src.matchAll(/<Run[^>]*code=\{`([\s\S]*?)`\}/g))
      snips.push({ name: `${lang}/${f} #${++n}`, code: m[1]!.replace(/\\\\/g, '\\').replace(/\\`/g, '`').replace(/\\\$/g, '$') });
  }
}

describe('C topics compile without warnings', () => {
  it('C topic order is 1…N without gaps, the same in both languages; flowcharts come third', () => {
    const orders = (lang: string) => Object.fromEntries(readdirSync(join('content', lang, 'c')).map((f) => [f, Number(readFileSync(join('content', lang, 'c', f), 'utf8').match(/\norder: (\d+)\n/)![1])]));
    const uk = orders('uk');
    expect(orders('en')).toEqual(uk);
    expect(Object.values(uk).sort((a, b) => a - b)).toEqual(Object.keys(uk).map((_, i) => i + 1));
    expect(uk['flowcharts.mdx']).toBe(3);
  });
  it('every topic exists in both languages', () => {
    for (const lang of ['uk', 'en']) for (const s of SLUGS) expect(readdirSync(join('content', lang, 'c'))).toContain(`${s}.mdx`);
  });
  for (const s of snips) {
    if (/expect:\s*compile-error/.test(s.code)) continue;
    it(s.name, async () => {
      const r = await compileC(runClang as never, s.code);
      expect(r.ok, r.diagnostics).toBe(true);
      expect(r.diagnostics.trim(), r.diagnostics).toBe('');
    }, 60000);
  }
});
