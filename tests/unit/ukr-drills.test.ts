import { describe, it, expect } from 'vitest';
import { DRILLS, TOPICS, drillsFor, questionKey, isCorrect, optionKey } from '../../src/tools/ukr/drills';
import { newRound, answer, done, score, current, isRepeat, shuffle, MAX_REPEATS } from '../../src/tools/ukr/round';

const seeded = (s: number) => () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };

describe('drill data integrity', () => {
  it('every item has an English instruction; Cyrillic only inside «»', () => {
    for (const d of DRILLS) {
      expect(d.qEn.trim(), d.id).not.toBe('');
      expect(d.qEn.replace(/«[^»]*»/g, ''), d.id).not.toMatch(/[а-яіїєґ]/i);
      expect(d.exEn.trim(), d.id).not.toBe('');
    }
  });
  it('explanations do not use the «вибачаю себе» folk etymology', () => {
    for (const d of DRILLS) expect(d.ex, d.id).not.toMatch(/вибачаю себе/);
  });
  it('has at least 25 items per topic and 250 in total', () => {
    for (const t of TOPICS) expect(drillsFor(t.id).length, t.id).toBeGreaterThanOrEqual(25);
    expect(DRILLS.length).toBeGreaterThanOrEqual(250);
  });
  it('every item has exactly one correct option and unique options', () => {
    for (const d of DRILLS) {
      expect(d.options.length, d.id).toBeGreaterThanOrEqual(2);
      expect(d.answer, d.id).toBeGreaterThanOrEqual(0);
      expect(d.answer, d.id).toBeLessThan(d.options.length);
      const norm = d.options.map((o) => optionKey(d, o));
      expect(new Set(norm).size, `${d.id} options unique: ${d.options.join(' / ')}`).toBe(d.options.length);
      expect(d.options.filter((o) => isCorrect(d, o)).length, d.id).toBe(1);
      expect(d.options.every((o) => o.trim().length > 0), d.id).toBe(true);
    }
  });
  it('explanations are non-empty in both languages', () => {
    for (const d of DRILLS) {
      expect(d.ex.trim().length, d.id).toBeGreaterThan(10);
      expect(d.exEn.trim().length, d.id).toBeGreaterThan(5);
    }
  });
  it('has no duplicate questions and unique ids', () => {
    const keys = DRILLS.map(questionKey);
    const dup = keys.filter((k, i) => keys.indexOf(k) !== i);
    expect(dup).toEqual([]);
    expect(new Set(DRILLS.map((d) => d.id)).size).toBe(DRILLS.length);
  });
  it('gap items contain exactly one gap', () => {
    for (const d of DRILLS.filter((x) => x.kind === 'gap')) expect(d.q.split('___').length, d.id).toBe(2);
    expect(DRILLS.some((d) => d.kind === 'gap')).toBe(true);
    expect(DRILLS.some((d) => d.kind === 'choose')).toBe(true);
  });
  it('keeps Правопис 2019 forms as the correct answers', () => {
    const correctOf = (opt: string) => DRILLS.find((d) => d.options.includes(opt));
    expect(correctOf('проєкт')!.options[0]).toBe('проєкт');
    expect(correctOf('фоє')!.options[0]).toBe('фоє');
    expect(correctOf('пів години')!.options[0]).toBe('пів години');
    expect(correctOf('віцепрезидент')!.options[0]).toBe('віцепрезидент');
  });
});

describe('answer checking', () => {
  it('accepts typed answers case-insensitively and with any apostrophe', () => {
    const d = DRILLS.find((x) => x.options[x.answer] === 'у зв’язку з')!;
    expect(isCorrect(d, "У ЗВ'ЯЗКУ З")).toBe(true);
    expect(isCorrect(d, 'у звʼязку  з')).toBe(true);
    expect(isCorrect(d, 'по причині')).toBe(false);
  });
});

describe('round logic', () => {
  const ids = Array.from({ length: 30 }, (_, i) => `q${i}`);
  it('picks 10 distinct questions', () => {
    const r = newRound(ids, 10, seeded(1));
    expect(r.queue.length).toBe(10);
    expect(new Set(r.queue).size).toBe(10);
    expect(r.total).toBe(10);
  });
  it('shuffle keeps all elements', () => {
    expect(shuffle([1, 2, 3, 4, 5], seeded(7)).sort()).toEqual([1, 2, 3, 4, 5]);
  });
  it('repeats a wrong answer at the end and scores first attempts only', () => {
    let r = newRound(['a', 'b', 'c'], 3, () => 0.999); // no swaps → a, b, c
    expect(r.queue).toEqual(['a', 'b', 'c']);
    r = answer(r, false);            // a wrong → a goes to the end
    expect(r.queue).toEqual(['b', 'c', 'a']);
    r = answer(r, true);             // b
    r = answer(r, true);             // c
    expect(current(r)).toBe('a');
    expect(isRepeat(r)).toBe(true);
    r = answer(r, true);             // a right on repeat
    expect(done(r)).toBe(true);
    expect(score(r)).toBe(2);        // a counted as wrong (first attempt)
  });
  it('limits repeats of the same item', () => {
    let r = newRound(['a'], 1);
    for (let i = 0; i <= MAX_REPEATS; i++) r = answer(r, false);
    expect(done(r)).toBe(true);
    expect(score(r)).toBe(0);
  });
});
