/**
 * Facts of the Shell sort topic (passes, shift counts, gap sequences) recomputed by code,
 * and countable or repeatable facts of the ukr topics language-policy, scientific-style, academic-integrity, communication.
 * Law titles, numbers and dates were compared with zakon.rada.gov.ua on 16.12.2026; here we keep both languages and lessons in step.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { TOPICS } from '../../src/tools/ukr/drills';

const LANGS = ['uk', 'en'] as const;
const UKR = { 'language-policy': 0.5, 'scientific-style': 12.5, 'academic-integrity': 16.1, communication: 16.2 };
const page = (lang: string, subject: string, slug: string) => readFileSync(`content/${lang}/${subject}/${slug}.mdx`, 'utf8');
const lesson = (subject: string, slug: string) => readFileSync(`lessons/${subject}/${slug}.json`, 'utf8');
const card = (subject: string, slug: string, id: string) => JSON.parse(lesson(subject, slug)).steps.find((c: { id?: string }) => c.id === id);

function shell(input: number[], gaps: number[]) {
  const a = [...input];
  let shifts = 0;
  const passes: { gap: number; after: string; shifts: number }[] = [];
  for (const gap of gaps) {
    let s = 0;
    for (let i = gap; i < a.length; i++) {
      const key = a[i]!;
      let j = i;
      while (j >= gap && a[j - gap]! > key) { a[j] = a[j - gap]!; j -= gap; s++; }
      a[j] = key;
    }
    shifts += s;
    passes.push({ gap, after: a.join(' '), shifts: s });
  }
  return { a, shifts, passes };
}
const shellGaps = (n: number) => { const g: number[] = []; for (let h = n >> 1; h > 0; h >>= 1) g.push(h); return g; };
const knuthGaps = (n: number) => { let h = 1; while (h < Math.floor(n / 3)) h = 3 * h + 1; const g: number[] = []; for (; h > 0; h = Math.floor(h / 3)) g.push(h); return g; };
const CIURA = [701, 301, 132, 57, 23, 10, 4, 1];
const inversions = (a: number[]) => a.reduce((s, x, i) => s + a.slice(i + 1).filter((y) => y < x).length, 0);

describe('shell-sort', () => {
  const A = [9, 6, 8, 7, 2, 4, 3, 1];
  it('table of passes and total shifts', () => {
    const r = shell(A, shellGaps(8));
    expect(r.shifts).toBe(10);
    expect(inversions(A)).toBe(24);
    expect(shell(A, [1]).shifts).toBe(24);
    for (const l of LANGS) {
      const src = page(l, 'asd', 'shell-sort');
      for (const p of r.passes) {
        expect(src).toMatch(new RegExp(`^\\| ${p.gap} \\|.*\\| \`${p.after}\` \\| ${p.shifts} \\|$`, 'm'));
        expect(src).toContain(`gap ${p.gap}: ${p.after}`);
      }
    }
    const c = card('asd', 'shell-sort', 'first-pass');
    expect(c.options.uk[c.answer]).toBe(`\`${r.passes[0]!.after}\``);
  });
  it('gap sequences', () => {
    expect(shellGaps(8)).toEqual([4, 2, 1]);
    expect(knuthGaps(1000)).toEqual([364, 121, 40, 13, 4, 1]);
    for (const h of knuthGaps(1e6)) expect(Math.floor((3 * h + 1) / 3)).toBe(h);
    for (const l of LANGS) {
      const src = page(l, 'asd', 'shell-sort');
      expect(src).toContain('121, 40, 13, 4, 1');
      expect(src.split(CIURA.join(', ')).length - 1).toBe(2); // table and program
    }
    expect(lesson('asd', 'shell-sort')).toContain([...CIURA].reverse().join(', '));
  });
  it('shift counts printed by the program', () => {
    const a: number[] = [];
    for (let i = 0, x = 1; i < 1000; i++) { x = (x * 1103 + 12345) % 65536; expect(x * 1103 + 12345).toBeLessThan(2 ** 31); a.push(x % 10007); }
    const want = { insertion: [1], Shell: shellGaps(1000), Knuth: knuthGaps(1000), Ciura: CIURA };
    for (const [name, gaps] of Object.entries(want)) {
      const r = shell(a, gaps);
      expect(r.a).toEqual([...a].sort((x, y) => x - y));
      for (const l of LANGS) expect(page(l, 'asd', 'shell-sort')).toMatch(new RegExp(`^${name}: +${r.shifts}$`, 'm'));
    }
  });
  it('bad input for Shell gaps: only the last pass works, quadratic growth', () => {
    const bad = (n: number) => Array.from({ length: n }, (_, i) => (i % 2 ? n / 2 + (i + 1) / 2 : i / 2 + 1));
    expect(bad(8)).toEqual([1, 5, 2, 6, 3, 7, 4, 8]);
    for (const n of [8, 64, 1024]) {
      const r = shell(bad(n), shellGaps(n));
      expect(r.passes.slice(0, -1).every((p) => p.shifts === 0)).toBe(true);
      expect(r.shifts).toBe(((n / 2) * (n / 2 - 1)) / 2);
    }
  });
  it('an h-sorted array stays h-sorted after a k-sort', () => {
    const a = Array.from({ length: 200 }, (_, i) => (i * 7919) % 211);
    const r = shell(a, [13, 4]).a;
    for (const h of [13, 4]) for (let i = 0; i + h < r.length; i++) expect(r[i]!).toBeLessThanOrEqual(r[i + h]!);
  });
  it('exchange at distance h fixes at most 2h − 1 inversions', () => {
    for (const h of [1, 2, 5]) {
      const a = [h, ...Array.from({ length: h - 1 }, (_, i) => i + 1), 0]; // the largest first, the smallest last
      const b = [...a]; [b[0], b[h]] = [b[h]!, b[0]!];
      expect(inversions(a) - inversions(b)).toBe(2 * h - 1);
    }
  });
  it('not stable', () => {
    const a = ['2a', '2b', '1', '3'];
    for (const gap of shellGaps(4)) for (let i = gap; i < 4; i++) {
      const key = a[i]!; let j = i;
      while (j >= gap && a[j - gap]![0]! > key[0]!) { a[j] = a[j - gap]!; j -= gap; }
      a[j] = key;
    }
    expect(a).toEqual(['1', '2b', '2a', '3']);
  });
});

describe('new pages: structure', () => {
  const all: [string, string, number][] = [...Object.entries(UKR).map(([s, o]) => ['ukr', s, o] as [string, string, number]), ['asd', 'shell-sort', 5.5]];
  for (const [subject, slug, order] of all) {
    it(`${subject}/${slug}`, () => {
      const [uk, en] = LANGS.map((l) => page(l, subject, slug)) as [string, string];
      for (const s of [uk, en]) expect(Number(s.match(/^order: (.+)$/m)![1])).toBe(order);
      expect(uk.match(/^## /gm)!.length).toBe(en.match(/^## /gm)!.length);
      expect(uk.match(/^\|/gm)!.length).toBe(en.match(/^\|/gm)!.length);
      expect(uk.match(/^- /gm)!.length).toBe(en.match(/^- /gm)!.length);
      const tools = [uk, en].map((s) => (s.match(/<Tool [^>]*\/>/g) ?? []).join());
      expect(tools[0]).toBe(tools[1]);
      const topic = tools[0]!.match(/topic="([^"]+)"/)?.[1];
      if (topic) expect(TOPICS.some((t) => t.id === topic)).toBe(true);
    });
  }
});

describe('ukr facts', () => {
  it('laws carry the same number and date everywhere', () => {
    const laws: Record<string, string> = { '2704-VIII': '25.04.2019', '5029-VI': '03.07.2012', '8312-XI': '28.10.1989', '4742-IX': '18.12.2025', '2145-VIII': '05.09.2017' };
    const texts = Object.keys(UKR).flatMap((s) => [...LANGS.map((l) => page(l, 'ukr', s).split('---').slice(2).join('---')), lesson('ukr', s)]);
    const seen = new Set<string>();
    for (const t of texts) for (const m of t.matchAll(/(\d\d\.\d\d\.\d{4})(?: р\.)?,? (?:№|No\.) (\d+-[IVX]+)/g)) {
      expect(laws[m[2]!], m[0]).toBe(m[1]);
      seen.add(m[2]!);
    }
    expect([...seen].sort()).toEqual(Object.keys(laws).sort());
  });
  it('timeline card is chronological', () => {
    const years = card('ukr', 'language-policy', 'timeline').why.uk.match(/\d{4}/g).map(Number);
    expect(years).toEqual([1989, 1996, 2012, 2018, 2019]);
    expect(card('ukr', 'language-policy', 'timeline').items.uk).toHaveLength(years.length);
  });
  it('13 kinds of violation in Article 18; the articles in the table', () => {
    const kinds = ['відчуження авторства', 'академічний плагіат', 'приписування авторства', 'самоплагіат', 'фабрикація', 'фальсифікація',
      'недоброчесне використання результатів, згенерованих штучним інтелектом', 'недоброчесне оцінювання', 'несамостійне виконання завдання',
      'недозволена допомога', 'академічний саботаж', 'схиляння до порушення академічної доброчесності', 'інституційні порушення академічної доброчесності'];
    expect(page('uk', 'ukr', 'academic-integrity')).toContain(`${kinds.length} видів порушень`);
    expect(page('en', 'ukr', 'academic-integrity')).toContain(`${kinds.length} kinds of violation`);
    const arts = (l: string, re: RegExp) => [...page(l, 'ukr', 'academic-integrity').matchAll(re)].map((m) => Number(m[1]));
    expect(arts('uk', /^\|.*\(ст\. (\d+)\)/gm)).toEqual([24, 26, 27, 28, 29, 31]);
    expect(arts('en', /^\|.*\(Art\. (\d+)\)/gm)).toEqual([24, 26, 27, 28, 29, 31]);
  });
  it('references are the same on both pages and in the lesson', () => {
    const refs = (l: string) => page(l, 'ukr', 'academic-integrity').split('\n').filter((r) => / : монографія|A high-speed|Закон України від|^\| стандарт|^\| standard|та ін\./.test(r)).map((r) => r.split('|')[2]!.trim());
    expect(refs('uk')).toHaveLength(5);
    expect(refs('en')).toEqual(refs('uk'));
    expect(card('ukr', 'academic-integrity', 'book').items.uk.join(' ')).toBe(refs('uk')[0]);
  });
  it('five utterances in the language functions table', () => {
    for (const l of LANGS) expect(page(l, 'ukr', 'language-policy').split('\n## ')[1]!.match(/^\| \*/gm)).toHaveLength(5);
  });
});
