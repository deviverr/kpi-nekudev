import { describe, it, expect } from 'vitest';
import {
  resumeState, gradeStat as grade_,
  normAnswer, checkGap, checkOrder, shuffleOrder, gradeStat, dueAt, dueQuestions, dueCount, mistakeQuestions,
  topicQuiz, subjectExam, lessonScore, score, catalogOf, qid, type BankQ,
} from '../../src/lib/lesson/quiz';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 1, 12);
const rng = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const q = (id: string, lesson = 'c/a', subject = 'c'): BankQ => ({ id: `${lesson}#${id}`, lesson, subject, card: { t: 'choice', id, q: { uk: 'q', en: 'q' }, options: { uk: ['a', 'b'], en: ['a', 'b'] }, answer: 0, why: { uk: 'w', en: 'w' } } });

describe('answer checking', () => {
  it('gap: trims, ignores case, unifies apostrophes', () => {
    expect(normAnswer('  Пам’ять  ')).toBe("пам'ять");
    expect(checkGap(["пам'ять"], 'ПАМʼЯТЬ')).toBe(true);
    expect(checkGap(["пам'ять"], 'Пам`ять')).toBe(true);
    expect(checkGap([';', 'крапка з комою'], ' Крапка  з комою ')).toBe(true);
    expect(checkGap([';'], ':')).toBe(false);
    expect(checkGap([';'], '   ')).toBe(false);
  });
  it('gap: the same number written another way is accepted', () => {
    expect(checkGap(['-3'], '−3')).toBe(true);
    expect(checkGap(['10000'], '10 000')).toBe(true);
    expect(checkGap(['1/2'], '0,5')).toBe(true);
    expect(checkGap(['2.5'], '5 / 2')).toBe(true);
    expect(checkGap(['12'], '1 2')).toBe(false);
    expect(checkGap(['3'], '3.0')).toBe(false); // int division in C gives 3
    expect(checkGap(['3'], '6/2')).toBe(false);
    expect(checkGap(['1/6'], '0,17')).toBe(false);
    expect(checkGap(['05.12.2026'], '5.12.2026')).toBe(false);
  });
  it('order: exact sequence, duplicates interchangeable', () => {
    expect(checkOrder(['a', 'b', 'c'], [0, 1, 2])).toBe(true);
    expect(checkOrder(['a', 'b', 'c'], [1, 0, 2])).toBe(false);
    expect(checkOrder(['}', 'x', '}'], [2, 1, 0])).toBe(true);
    expect(checkOrder(['a', 'b'], [0])).toBe(false);
  });
  it('shuffleOrder never returns the solved order', () => {
    const items = ['a', 'b', 'c', 'd'];
    for (let s = 1; s < 50; s++) {
      const o = shuffleOrder(items, rng(s));
      expect(o.slice().sort()).toEqual([0, 1, 2, 3]);
      expect(checkOrder(items, o)).toBe(false);
    }
    expect(shuffleOrder(['x', 'x'])).toEqual([0, 1]);
  });
});

describe('Leitner stats and due logic', () => {
  it('right moves up a box, wrong resets to box 1 and needs two right answers', () => {
    let s = gradeStat(undefined, true, T0);
    expect(s).toEqual({ right: 1, wrong: 0, lastSeen: T0, box: 2 });
    s = gradeStat(s, false, T0 + 1);
    expect(s).toEqual({ right: 1, wrong: 1, lastSeen: T0 + 1, box: 1, fix: 2 });
    s = gradeStat(s, true, T0 + 2);
    expect(s.fix).toBe(1);
    s = gradeStat(s, true, T0 + 3);
    expect(s.fix).toBeUndefined();
    expect(s.box).toBe(3);
    for (let i = 0; i < 10; i++) s = gradeStat(s, true, T0);
    expect(s.box).toBe(5);
  });
  it('due time follows box intervals 0,1,3,7,14 days', () => {
    expect(dueAt({ right: 0, wrong: 1, lastSeen: T0, box: 1 })).toBe(T0);
    expect(dueAt({ right: 1, wrong: 0, lastSeen: T0, box: 2 })).toBe(T0 + DAY);
    expect(dueAt({ right: 1, wrong: 0, lastSeen: T0, box: 3 })).toBe(T0 + 3 * DAY);
    expect(dueAt({ right: 1, wrong: 0, lastSeen: T0, box: 5 })).toBe(T0 + 14 * DAY);
  });
  it('daily review: only seen and due, lowest box first, at most 15', () => {
    const bank = Array.from({ length: 30 }, (_, i) => q(`q${i}`));
    const st: Record<string, ReturnType<typeof gradeStat>> = {};
    st[bank[0]!.id] = { right: 1, wrong: 0, lastSeen: T0, box: 2 }; // due T0+1d
    st[bank[1]!.id] = { right: 0, wrong: 1, lastSeen: T0, box: 1 }; // due now
    st[bank[2]!.id] = { right: 3, wrong: 0, lastSeen: T0, box: 4 }; // due T0+7d
    expect(dueQuestions(bank, st, T0).map((x) => x.id)).toEqual([bank[1]!.id]);
    expect(dueQuestions(bank, st, T0 + 2 * DAY).map((x) => x.id)).toEqual([bank[1]!.id, bank[0]!.id]);
    expect(dueCount(bank, st, T0 + 8 * DAY)).toBe(3);
    for (const b of bank) st[b.id] = { right: 0, wrong: 1, lastSeen: T0, box: 1 };
    expect(dueQuestions(bank, st, T0)).toHaveLength(15);
    expect(dueQuestions(bank, {}, T0)).toEqual([]);
  });
  it('mistakes: pending fixes, most recent first', () => {
    const bank = [q('a'), q('b'), q('c')];
    const st = {
      [bank[0]!.id]: { right: 0, wrong: 1, lastSeen: T0, box: 1, fix: 2 },
      [bank[1]!.id]: { right: 1, wrong: 1, lastSeen: T0 + 5, box: 2, fix: 1 },
      [bank[2]!.id]: { right: 3, wrong: 1, lastSeen: T0 + 9, box: 3 },
    };
    expect(mistakeQuestions(bank, st).map((x) => x.id)).toEqual([bank[1]!.id, bank[0]!.id]);
  });
});

describe('question selection', () => {
  const bank = [
    ...Array.from({ length: 12 }, (_, i) => q(`a${i}`, 'c/a', 'c')),
    ...Array.from({ length: 3 }, (_, i) => q(`b${i}`, 'c/b', 'c')),
    ...Array.from({ length: 40 }, (_, i) => q(`k${i}`, 'kdm/x', 'kdm')),
  ];
  it('topic quiz: up to 10 questions of the lesson, no duplicates', () => {
    const t = topicQuiz(bank, 'c/a', rng(3));
    expect(t).toHaveLength(10);
    expect(new Set(t.map((x) => x.id)).size).toBe(10);
    expect(t.every((x) => x.lesson === 'c/a')).toBe(true);
    expect(topicQuiz(bank, 'c/b', rng(3))).toHaveLength(3);
  });
  it('subject exam: 20–30 from one subject, or all when fewer', () => {
    for (let s = 1; s < 30; s++) {
      const e = subjectExam(bank, 'kdm', rng(s));
      expect(e.length).toBeGreaterThanOrEqual(20);
      expect(e.length).toBeLessThanOrEqual(30);
      expect(new Set(e.map((x) => x.id)).size).toBe(e.length);
      expect(e.every((x) => x.subject === 'kdm')).toBe(true);
    }
    expect(subjectExam(bank, 'c', rng(1))).toHaveLength(15);
  });
  it('scores and helpers', () => {
    expect(score(4, 5)).toBe(80);
    expect(score(0, 0)).toBe(0);
    expect(lessonScore({ a: true, b: false, c: true }, ['a', 'b', 'c', 'd'])).toBe(50);
    expect(qid('c/a', 'x')).toBe('c/a#x');
    expect(catalogOf({ lessons: [
      { key: 'c/b', subject: 'c', slug: 'b', order: 2, title: { uk: '', en: '' }, href: { uk: '', en: '' } },
      { key: 'c/a', subject: 'c', slug: 'a', order: 1, title: { uk: '', en: '' }, href: { uk: '', en: '' } },
    ] })).toEqual({ c: ['c/a', 'c/b'] });
  });
});

describe('resuming a lesson', () => {
  const steps = [{ t: 'explain' }, { t: 'choice', id: 'a' }, { t: 'gap', id: 'b' }, { t: 'code', id: 'c' }, { t: 'order', id: 'd' }, { t: 'choice', id: 'e' }];
  const ok = grade_(undefined, true, 1), bad = grade_(undefined, false, 1);
  it('keeps right answers and brings mistakes back', () => {
    expect(resumeState(steps, 's/x', 4, { 's/x#a': ok, 's/x#b': bad }, { 's/x#c': 1 })).toEqual({ firstTry: { a: true, b: false, c: true }, redo: [2] });
  });
  it('a corrected mistake lowers the score but does not come back; a skipped task counts as not done', () => {
    expect(resumeState(steps, 's/x', 4, { 's/x#a': ok, 's/x#b': grade_(bad, true, 2) }, {})).toEqual({ firstTry: { a: true, b: false, c: false }, redo: [] });
  });
  it('the current question was already answered wrong: its first try stays wrong', () => {
    expect(resumeState(steps, 's/x', 4, { 's/x#d': bad }, { 's/x#c': 1 })).toEqual({ firstTry: { c: true, d: false }, redo: [] });
  });
});
