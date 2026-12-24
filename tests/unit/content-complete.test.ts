/** Every topic is finished: both languages, sources, an interactive part, common mistakes, a lesson and a place in the course path. */
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { SUBJECTS } from '../../src/data/subjects';
import { UNITS } from '../../src/data/units';
import { TOOLS } from '../../src/data/tools';
import { deckById } from '../../src/tools/cards/decks';

const MISTAKES = { uk: '## Типові помилки', en: '## Common mistakes' };
const slugs = (dir: string) => readdirSync(dir).map((f) => f.replace(/\.mdx$/, '')).sort();

for (const s of SUBJECTS) {
  describe(s.id, () => {
    const uk = slugs(`content/uk/${s.id}`);
    it('has the same topics in both languages and in the course path', () => {
      expect(slugs(`content/en/${s.id}`)).toEqual(uk);
      expect(UNITS[s.id]!.flatMap((u) => u.slugs).sort()).toEqual(uk);
    });
    for (const slug of uk) {
      it(slug, () => {
        expect(existsSync(`lessons/${s.id}/${slug}.json`), 'lesson').toBe(true);
        for (const lang of ['uk', 'en'] as const) {
          const src = readFileSync(`content/${lang}/${s.id}/${slug}.mdx`, 'utf8');
          const [, front = '', ...body] = src.split(/^---$/m);
          expect(front, `${lang}: sources`).toMatch(/^sources:\n(\s+- title: .+\n\s+url: https?:\/\/\S+\n?)+/m);
          expect(body.join('---'), `${lang}: interactive part`).toMatch(/<(Run|Tool|Practice)\b/);
          expect(src, `${lang}: common mistakes`).toContain(MISTAKES[lang]);
          for (const m of src.matchAll(/<Tool id="([\w-]+)"/g)) expect(TOOLS.some((t) => t.id === m[1]), `tool ${m[1]}`).toBe(true);
          for (const m of src.matchAll(/deck="([\w-]+)"/g)) expect(deckById(m[1]!), `deck ${m[1]}`).toBeDefined();
        }
      });
    }
  });
}
