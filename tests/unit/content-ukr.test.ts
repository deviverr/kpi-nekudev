/**
 * Consistency checks for the Ukrainian-language topics (content/{uk,en}/ukr).
 * - every topic exists in both languages with the same order number;
 * - every <Tool> preset points at existing drill topics / templates and every Word-check query finds something;
 * - every "wrong → right" table row that the error map (src/tools/ukr/words.ts) also knows gives the same correction;
 * - outside the "wrong" columns and the mistakes block, no topic uses a form that words.ts lists as a misspelling.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WORDS, ERRORS } from '../../src/tools/ukr/words';
import { search, norm } from '../../src/tools/ukr/search';
import { TOPICS } from '../../src/tools/ukr/drills';
import { templateById } from '../../src/tools/ukr/templates';

const SLUGS = ['norms', 'pravopys-2019', 'apostrophe-soft-sign', 'consonants', 'prefixes', 'capital-letters', 'compound-words',
  'loanwords', 'vocative', 'punctuation', 'business-style', 'documents', 'terminology', 'calques-surzhyk', 'numerals', 'rhetoric'];
/** Added later; their facts are checked in content-ukr-shell.test.ts. */
const MORE = ['language-policy', 'scientific-style', 'academic-integrity', 'communication'];
const LANGS = ['uk', 'en'] as const;

const file = (lang: string, slug: string) => readFileSync(join('content', lang, 'ukr', `${slug}.mdx`), 'utf8');
const front = (src: string) => src.split('---')[1] ?? '';
const body = (src: string) => src.split('---').slice(2).join('---');
const field = (src: string, key: string) => front(src).match(new RegExp(`^${key}:\\s*(.+)$`, 'm'))?.[1];

/** Table rows as arrays of trimmed cells, without the header separator. */
function tables(src: string): string[][][] {
  const out: string[][][] = [];
  let cur: string[][] = [];
  for (const line of body(src).split('\n')) {
    if (line.startsWith('|')) {
      if (/^\|[-| ]+\|$/.test(line)) continue;
      cur.push(line.slice(1, -1).split('|').map((c) => c.trim()));
    } else if (cur.length) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}

const plain = (s: string) => norm(s.replace(/[*«»]/g, ''));

describe('ukr topics exist', () => {
  it('both languages, every slug, nothing extra', () => {
    for (const lang of LANGS) expect(readdirSync(join('content', lang, 'ukr')).sort()).toEqual([...SLUGS, ...MORE].map((s) => `${s}.mdx`).sort());
  });
  it('same order numbers in both languages, 1..16 as listed', () => {
    SLUGS.forEach((s, i) => {
      for (const lang of LANGS) expect(Number(field(file(lang, s), 'order')), `${lang}/${s}`).toBe(i + 1);
    });
  });
  it('UA pages have term; rhetoric credits lecture 6 in both languages', () => {
    for (const s of SLUGS) expect(field(file('uk', s), 'term'), s).toBeTruthy();
    for (const lang of LANGS) expect(field(file(lang, 'rhetoric'), 'lecture')).toMatch(/6/);
  });
  it('same section structure in both languages', () => {
    const map: Record<string, string> = { 'Приклад': 'Example', 'Спробуйте': 'Try it', 'Типові помилки': 'Common mistakes' };
    for (const s of SLUGS) {
      const uk = body(file('uk', s)).match(/^## .+$/gm)!.map((h) => h.slice(3));
      const en = body(file('en', s)).match(/^## .+$/gm)!.map((h) => h.slice(3));
      expect(en.length, s).toBe(uk.length);
      uk.forEach((h, i) => { if (map[h]) expect(en[i], `${s}: ${h}`).toBe(map[h]); });
    }
  });
  it('exactly one <Tool> in each topic, the same in both languages', () => {
    for (const s of SLUGS) {
      const t = LANGS.map((l) => file(l, s).match(/<Tool [^>]*\/>/g) ?? []);
      expect(t[0]!.length, s).toBe(1);
      expect(t[1], s).toEqual(t[0]);
    }
  });
});

describe('tool presets are valid', () => {
  const tools = SLUGS.map((s) => file('uk', s).match(/<Tool [^>]*\/>/)![0]);
  it('drill topics exist', () => {
    for (const t of tools.filter((x) => x.includes('id="drill"'))) {
      const topic = t.match(/topic="([^"]+)"/)![1]!;
      expect(TOPICS.some((x) => x.id === topic), topic).toBe(true);
    }
  });
  it('templates exist', () => {
    for (const t of tools.filter((x) => x.includes('id="templates"'))) expect(templateById(t.match(/template="([^"]+)"/)![1]!)).toBeTruthy();
  });
  it('every Word-check query finds an exact entry', () => {
    for (const t of tools.filter((x) => x.includes('id="spell"'))) {
      const q = t.match(/q="([^"]+)"/)![1]!;
      expect(search(q).some((h) => h.dist === 0), q).toBe(true);
    }
  });
});

describe('wrong → right tables agree with the error map', () => {
  const byWrong = new Map(ERRORS.map((e) => [norm(e.wrong), e]));
  const rightParts = (s: string) => s.split(',').map((x) => plain(x)).filter(Boolean);
  for (const lang of LANGS) {
    for (const s of ['calques-surzhyk', 'business-style']) {
      it(`${lang}/${s}`, () => {
        let checked = 0;
        for (const t of tables(file(lang, s))) {
          for (const [wrong, right] of t.slice(1)) {
            const e = byWrong.get(plain(wrong!));
            if (!e) continue;
            checked++;
            const allowed = rightParts(e.right);
            for (const r of rightParts(right!)) expect(allowed, `${wrong} → ${r}`).toContain(r);
          }
        }
        expect(checked).toBeGreaterThanOrEqual(10);
      });
    }
  }
  it('calques table is identical in both languages', () => {
    expect(tables(file('en', 'calques-surzhyk'))[0]!.slice(1)).toEqual(tables(file('uk', 'calques-surzhyk'))[0]!.slice(1));
  });
});

describe('no misspelling from words.ts is presented as correct', () => {
  const ERRATA = new Set<string>();
  const wrongForms = new Map<string, string>();
  for (const w of WORDS) for (const x of w.wrong) if (!x.includes(' ')) wrongForms.set(norm(x), w.plain);
  const WRONG_HEADERS = /^(Було|Before|Неправильно|Wrong|Калька або помилка|Calque or mistake|Не варто|Avoid|Помилка → норма|Mistake → norm|Речення з помилкою)/;

  for (const lang of LANGS) {
    it(lang, () => {
      for (const s of SLUGS) {
        let src = body(file(lang, s)).replace(/<div class="mistake">[\s\S]*?<\/div>/g, '');
        // drop "wrong" table columns and the left side of "a → b"
        for (const t of tables(file(lang, s))) {
          const header = t[0]!;
          for (const row of t) {
            row.forEach((cell, i) => {
              const h = header[i] ?? '';
              const drop = WRONG_HEADERS.test(h) ? cell : cell.includes('→') ? cell.split('→').slice(0, -1).join(' ') : '';
              if (drop) src = src.replace(drop, ' ');
            });
          }
        }
        src = src.replace(/[^\s|]*\s*→/g, ' ');
        const tokens = src.toLowerCase().match(/[а-яґєії’'-]+/g) ?? [];
        for (const tok of tokens) {
          const k = norm(tok.replace(/^-+|-+$/g, ''));
          if (wrongForms.has(k) && !ERRATA.has(k)) expect.fail(`${lang}/${s}: «${tok}» is listed in words.ts as a misspelling of «${wrongForms.get(k)}»`);
        }
      }
    });
  }
});
