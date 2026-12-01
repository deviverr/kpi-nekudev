/**
 * Checks the ЗСЖ (zszh) and ОНС (ons) topics in content/{uk,en}/{zszh,ons}:
 * both languages exist with the same order, sources are https, and every number
 * a topic cites agrees with the matching flashcard in src/tools/cards/decks.ts.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DECKS } from '../../src/tools/cards/decks';

const TOPICS: Record<string, string[]> = {
  zszh: ['health', 'activity', 'sleep', 'nutrition', 'bad-habits', 'stress', 'first-aid', 'study-health'],
  ons: ['academic-integrity', 'scientific-works', 'paper-structure', 'sources', 'citation', 'methods', 'writing'],
};
const DECK_OF: Record<string, string> = { zszh: 'zszh-basics', ons: 'ons-basics' };

const read = (lang: string, subj: string, slug: string) => readFileSync(join('content', lang, subj, `${slug}.mdx`), 'utf8');
const front = (src: string) => src.split('---')[1];
const order = (src: string) => Number(/^order:\s*(\d+)/m.exec(front(src) ?? '')?.[1]);

describe('ons/zszh topics exist in both languages with the same order', () => {
  for (const [subj, slugs] of Object.entries(TOPICS)) {
    it(subj, () => {
      for (const lang of ['uk', 'en']) {
        const files = readdirSync(join('content', lang, subj)).filter((f) => f.endsWith('.mdx')).sort();
        expect(files).toEqual(slugs.map((s) => `${s}.mdx`).sort());
      }
      slugs.forEach((slug, i) => {
        const uk = read('uk', subj, slug), en = read('en', subj, slug);
        expect(order(uk)).toBe(i + 1);
        expect(order(en)).toBe(i + 1);
        for (const src of [uk, en]) {
          const urls = [...(front(src) ?? '').matchAll(/url:\s*(\S+)/g)].map((m) => m[1]!);
          expect(urls.length).toBeGreaterThanOrEqual(1);
          for (const u of urls) expect(u.startsWith('https://')).toBe(true);
          expect(src).toContain(`<Tool id="cards" deck="${DECK_OF[subj]!}" />`);
        }
      });
    });
  }
});

// [subject, slug, card id, text in UA topic and UA card, text in EN topic and EN card]
const NUMBERS: [string, string, string, string, string][] = [
  ['zszh', 'activity', 'pa-adult-aerobic', '150–300 хв', '150–300 min'],
  ['zszh', 'activity', 'pa-adult-aerobic', '75–150 хв', '75–150 min'],
  ['zszh', 'activity', 'pa-adult-strength', '2 дні на тиждень', '2 or more days a week'],
  ['zszh', 'activity', 'pa-extra', '300 хв помірної', '300 min moderate'],
  ['zszh', 'activity', 'pa-risk', '20–30 %', '20–30%'],
  ['zszh', 'sleep', 'sleep-nsf', '7–9 годин на добу', '7–9 hours per day'],
  ['zszh', 'sleep', 'sleep-aasm', '7 або більше годин', '7 or more hours'],
  ['zszh', 'nutrition', 'diet-fv', '400 г', '400 g'],
  ['zszh', 'nutrition', 'diet-fv', '5 порцій', '5 portions'],
  ['zszh', 'nutrition', 'diet-sugar', '10 %', '10%'],
  ['zszh', 'nutrition', 'diet-sugar', '5 %', '5%'],
  ['zszh', 'nutrition', 'diet-fat', '30 %', '30%'],
  ['zszh', 'nutrition', 'diet-fat', '1 %', '1%'],
  ['zszh', 'nutrition', 'diet-salt', '5 г', '5 g'],
  ['zszh', 'nutrition', 'bmi-adult', 'ІМТ ≥ 25', 'BMI ≥ 25'],
  ['zszh', 'nutrition', 'bmi-adult', 'ІМТ ≥ 30', 'BMI ≥ 30'],
  ['zszh', 'bad-habits', 'tobacco-deaths', '8 мільйонів', '8 million'],
  ['zszh', 'bad-habits', 'alcohol-carcinogen', 'групи 1', 'Group 1'],
  ['zszh', 'first-aid', 'aid-112', '112', '112'],
  ['zszh', 'first-aid', 'aid-112', '103', '103'],
  ['zszh', 'first-aid', 'aid-check', '10 с', '10 s'],
  ['zszh', 'first-aid', 'aid-cpr-rate', '100–120', '100–120'],
  ['zszh', 'first-aid', 'aid-cpr-rate', 'щонайменше 5 см', 'at least 5 cm'],
  ['zszh', 'first-aid', 'aid-cpr-rate', 'не більше 6 см', 'not more than 6 cm'],
  ['zszh', 'first-aid', 'aid-cpr-ratio', '30 : 2', '30 : 2'],
  ['zszh', 'first-aid', 'aid-choking', '5 ударів між лопатками', 'up to 5 back blows'],
  ['ons', 'academic-integrity', 'ai-law', '4742-IX', '4742-IX'],
  ['ons', 'academic-integrity', 'ai-law', '18.12.2025', '18.12.2025'],
  ['ons', 'academic-integrity', 'ai-law', 'ст. 18', 'Art. 18'],
  ['ons', 'citation', 'dstu8302', '8302:2015', '8302:2015'],
  ['ons', 'citation', 'apa-intext', 'Watson & Crick, 1953', 'Watson & Crick, 1953'],
];

const card = (deck: string, id: string) => {
  const c = DECKS.find((d) => d.id === deck)!.cards.find((x) => x.id === id);
  if (!c) throw new Error(`no card ${id} in ${deck}`);
  return c;
};

describe('numbers in topics agree with the flashcards', () => {
  for (const [subj, slug, id, uk, en] of NUMBERS) {
    it(`${subj}/${slug} ~ ${id}: ${uk} / ${en}`, () => {
      const c = card(DECK_OF[subj]!, id);
      expect(read('uk', subj, slug)).toContain(uk);
      expect(read('en', subj, slug).toLowerCase()).toContain(en.toLowerCase());
      if (id === 'apa-intext') {
        // the card shows the pattern (Smith, 2020); the topic applies it to a real article
        expect(c.a.uk).toMatch(/\(\p{L}+, \d{4}\)/u);
        expect(c.a.en).toMatch(/\(\p{L}+, \d{4}\)/u);
        return;
      }
      expect(`${c.q.uk} ${c.a.uk}`).toContain(uk);
      expect(`${c.q.en} ${c.a.en}`.toLowerCase()).toContain(en.toLowerCase());
    });
  }
});

describe('citation examples follow their styles', () => {
  it('APA 7 reference and DSTU 8302 reference for the same article', () => {
    for (const lang of ['uk', 'en']) {
      const t = read(lang, 'ons', 'citation');
      expect(t).toContain('Watson, J. D., & Crick, F. H. C. (1953). Molecular structure of nucleic acids: A structure for deoxyribose nucleic acid. *Nature*, *171*(4356), 737–738. https://doi.org/10.1038/171737a0');
      expect(t).toContain('Watson J. D., Crick F. H. C. Molecular structure of nucleic acids: a structure for deoxyribose nucleic acid. Nature. 1953. Vol. 171, No. 4356. P. 737–738. DOI: 10.1038/171737a0.');
      expect(t).toContain('(Watson & Crick, 1953, p. 737)');
    }
  });
});

describe('arithmetic in examples', () => {
  it('activity: weekly minutes', () => {
    const moderate = 3 * 40 + 40, vigorousEq = 25 * 2;
    expect(moderate).toBe(160);
    expect(moderate + vigorousEq).toBe(210);
    const weekly = 210;
    expect(weekly >= 150 && weekly <= 300).toBe(true);
  });
  it('nutrition: sugar grams and BMI', () => {
    expect((2000 * 0.1) / 4).toBe(50);
    expect((2000 * 0.05) / 4).toBe(25);
    expect(1.75 ** 2).toBeCloseTo(3.0625, 10);
    expect(Math.round((70 / 1.75 ** 2) * 10) / 10).toBe(22.9);
  });
  it('sleep: 7:30 minus 7 h is 0:30', () => {
    expect((7 * 60 + 30 - 7 * 60) / 60).toBe(0.5);
  });
});
