import { describe, it, expect } from 'vitest';
import { merge, sanitize, emptyProgress, touchStreak, currentStreak, computeXp, addDayXp, daysBetween, dayKey, cleanCatName, XP, HISTORY_DAYS, type Progress } from '../../src/lib/xp';

const at = (s: string) => new Date(s);

function full(): Progress {
  const p = emptyProgress();
  p.read = { t1: 5 }; p.solved = { e1: 9 }; p.code = { e1: 'x' };
  p.q = { 'c/a#x': { right: 2, wrong: 1, lastSeen: 100, box: 3 }, 'c/a#y': { right: 0, wrong: 1, lastSeen: 50, box: 1, fix: 2 } };
  p.lessons = { 'c/a': { done: true, step: 0, bestScore: 80, at: 100 }, 'c/b': { done: false, step: 3, bestScore: 0 } };
  p.goal = 50; p.days = { '2026-11-01': 30 }; p.ach = { 'first-lesson': 7 };
  p.stats = { reviews: 4, noHint: 1, exam: 70 };
  p.catName = 'Мурчик'; p.catItems = { owned: ['party-hat'], worn: 'party-hat' };
  p.streak = { last: '2026-11-01', days: 8, freezes: 1, best: 8 };
  p.updated = 10; p.xp_extra = 0;
  p.xp = computeXp(p);
  return p;
}

describe('progress sanitize', () => {
  it('round-trips every field', () => {
    const p = full();
    expect(sanitize(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
  it('old progress (no new fields) loads with defaults', () => {
    const p = sanitize({ v: 1, read: { a: 1 }, solved: {}, code: {}, formulas: [], streak: { last: '2026-11-01', days: 2 }, updated: 1 });
    expect(p.goal).toBe(20);
    expect(p.catName).toBe('cwat');
    expect(p.q).toEqual({});
    expect(p.lessons).toEqual({});
    expect(p.stats).toEqual({ reviews: 0, noHint: 0, exam: 0 });
    expect(p.xp).toBe(XP.read);
  });
  it('drops junk in new fields', () => {
    const p = sanitize({
      q: { a: { right: -5, wrong: 'x', lastSeen: 1, box: 99, fix: 7 }, b: 5 },
      lessons: { l: { done: 'yes', step: 1e9, bestScore: 500 } },
      goal: 33, days: { '2026-13-45': 5, 'nope': 3, '2026-11-02': -1, '2026-11-03': 12 },
      ach: { x: 'y', ok: 3 }, stats: { reviews: -1, exam: 1000 },
      catName: '<script>', catItems: { owned: ['crown', 'BAD ID', 5], worn: 'bow-tie' },
    });
    expect(p.q).toEqual({ a: { right: 0, wrong: 0, lastSeen: 1, box: 5, fix: 2 } });
    expect(p.lessons.l).toEqual({ done: false, step: 100, bestScore: 100 });
    expect(p.goal).toBe(20);
    expect(p.days).toEqual({ '2026-11-03': 12 });
    expect(p.ach).toEqual({ ok: 3 });
    expect(p.stats).toEqual({ reviews: 0, noHint: 0, exam: 100 });
    expect(p.catName).toBe('script');
    expect(p.catItems).toEqual({ owned: ['crown'], worn: null });
  });
  it('cat name validation', () => {
    expect(cleanCatName('  Мур   чик ')).toBe('Мур чик');
    expect(cleanCatName('')).toBeNull();
    expect(cleanCatName('   ')).toBeNull();
    expect(cleanCatName('x'.repeat(24))).toBe('x'.repeat(24));
    expect(cleanCatName('x'.repeat(25))).toBeNull();
    expect(cleanCatName(5)).toBeNull();
  });
});

describe('progress merge', () => {
  it('never loses data from either side', () => {
    const a = full();
    const b = emptyProgress();
    b.q = { 'c/z#k': { right: 1, wrong: 0, lastSeen: 5, box: 2 } };
    b.lessons = { 'c/z': { done: true, step: 0, bestScore: 100 } };
    b.days = { '2026-11-02': 15 }; b.ach = { 'streak-3': 4 }; b.catItems = { owned: ['crown'], worn: null };
    b.updated = 5;
    for (const m of [merge(a, b), merge(b, a)]) {
      expect(Object.keys(m.q).sort()).toEqual(['c/a#x', 'c/a#y', 'c/z#k']);
      expect(Object.keys(m.lessons).sort()).toEqual(['c/a', 'c/b', 'c/z']);
      expect(m.days).toEqual({ '2026-11-01': 30, '2026-11-02': 15 });
      expect(Object.keys(m.ach).sort()).toEqual(['first-lesson', 'streak-3']);
      expect(m.catItems.owned.sort()).toEqual(['crown', 'party-hat']);
      expect(m.stats).toEqual({ reviews: 4, noHint: 1, exam: 70 });
      expect(m.xp).toBe(computeXp(m));
    }
  });
  it('per-field rules: max counters, newest answer state, done is sticky, newer settings win', () => {
    const a = emptyProgress(), b = emptyProgress();
    a.q = { k: { right: 5, wrong: 0, lastSeen: 10, box: 4 } };
    b.q = { k: { right: 1, wrong: 2, lastSeen: 20, box: 1, fix: 2 } };
    a.lessons = { l: { done: true, step: 0, bestScore: 90 } };
    b.lessons = { l: { done: false, step: 4, bestScore: 60, at: 99 } };
    a.ach = { x: 50 }; b.ach = { x: 30 };
    a.goal = 100; a.catName = 'Old'; a.updated = 1;
    b.goal = 10; b.catName = 'New'; b.catItems = { owned: ['crown'], worn: 'crown' }; b.updated = 2;
    const m = merge(a, b);
    expect(m.q.k).toEqual({ right: 5, wrong: 2, lastSeen: 20, box: 1, fix: 2 });
    expect(m.lessons.l).toEqual({ done: true, step: 4, bestScore: 90, at: 99 });
    expect(m.ach.x).toBe(30);
    expect(m.goal).toBe(10);
    expect(m.catName).toBe('New');
    expect(m.catItems.worn).toBe('crown');
  });
  it('is idempotent and does not double count XP', () => {
    const a = full();
    const m = merge(a, a);
    expect(m.xp).toBe(a.xp);
    expect(merge(m, m)).toEqual(m);
    expect(sanitize(JSON.parse(JSON.stringify(merge(a, emptyProgress()))))).toEqual(merge(a, emptyProgress()));
  });
  it('xp counts lessons, first right answers and reviews', () => {
    const p = emptyProgress();
    p.lessons = { a: { done: true, step: 0, bestScore: 0 }, b: { done: false, step: 2, bestScore: 0 } };
    p.q = { x: { right: 3, wrong: 0, lastSeen: 0, box: 2 }, y: { right: 0, wrong: 2, lastSeen: 0, box: 1 } };
    p.stats.reviews = 5;
    expect(computeXp(p)).toBe(XP.lesson + XP.check + 5 * XP.review);
  });
  it('streak: later day wins, best is the max', () => {
    const a = emptyProgress(), b = emptyProgress();
    a.streak = { last: '2026-11-05', days: 2, freezes: 0, best: 2 };
    b.streak = { last: '2026-11-03', days: 20, freezes: 2, best: 20 };
    expect(merge(a, b).streak).toEqual({ last: '2026-11-05', days: 2, freezes: 0, best: 20 });
  });
});

describe('daily XP history', () => {
  it('adds to the UTC day and keeps the last 60 days', () => {
    const p = emptyProgress();
    addDayXp(p, at('2026-11-01T23:30:00Z'), 10);
    addDayXp(p, at('2026-11-01T01:00:00Z'), 5);
    addDayXp(p, at('2026-11-02T00:10:00Z'), 0);
    expect(p.days).toEqual({ '2026-11-01': 15 });
    for (let i = 0; i < 80; i++) addDayXp(p, new Date(Date.UTC(2026, 0, 1) + i * 86_400_000), 1);
    expect(Object.keys(p.days)).toHaveLength(HISTORY_DAYS);
    expect(p.days['2026-11-01']).toBe(15);
  });
});

describe('streak with freezes (UTC days)', () => {
  it('day arithmetic', () => {
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(dayKey(at('2026-11-01T23:59:59-05:00'))).toBe('2026-11-02');
  });
  it('same UTC day across time zones counts once', () => {
    const p = emptyProgress();
    expect(touchStreak(p, at('2026-11-01T00:30:00+02:00'))).toBe(XP.streakDay); // 2026-10-31 UTC
    expect(touchStreak(p, at('2026-10-31T20:00:00-03:00'))).toBe(0); // 23:00 UTC same day
    expect(p.streak.days).toBe(1);
    touchStreak(p, at('2026-11-01T00:05:00Z'));
    expect(p.streak.days).toBe(2);
  });
  it('earns a freeze every 7 days, at most 2', () => {
    const p = emptyProgress();
    for (let i = 0; i < 21; i++) touchStreak(p, new Date(Date.UTC(2026, 10, 1 + i, 12)));
    expect(p.streak.days).toBe(21);
    expect(p.streak.freezes).toBe(2);
    expect(p.streak.best).toBe(21);
  });
  it('a missed day uses a freeze; streak survives without counting the frozen day', () => {
    const p = emptyProgress();
    for (let i = 0; i < 7; i++) touchStreak(p, new Date(Date.UTC(2026, 10, 1 + i, 12)));
    expect(p.streak.freezes).toBe(1);
    expect(currentStreak(p, new Date(Date.UTC(2026, 10, 9, 12)))).toBe(7); // 8th missed, covered
    touchStreak(p, new Date(Date.UTC(2026, 10, 9, 12)));
    expect(p.streak.days).toBe(8);
    expect(p.streak.freezes).toBe(0);
  });
  it('gap larger than freezes resets to 1', () => {
    const p = emptyProgress();
    p.streak = { last: '2026-11-01', days: 10, freezes: 1, best: 10 };
    expect(currentStreak(p, at('2026-11-04T10:00:00Z'))).toBe(0);
    touchStreak(p, at('2026-11-04T10:00:00Z'));
    expect(p.streak.days).toBe(1);
    expect(p.streak.freezes).toBe(1);
    expect(p.streak.best).toBe(10);
  });
  it('two missed days with two freezes keep the streak', () => {
    const p = emptyProgress();
    p.streak = { last: '2026-11-01', days: 14, freezes: 2 };
    touchStreak(p, at('2026-11-04T10:00:00Z'));
    expect(p.streak).toMatchObject({ days: 15, freezes: 0 });
  });
  it('current streak is shown as-is today and yesterday', () => {
    const p = emptyProgress();
    p.streak = { last: '2026-11-01', days: 4 };
    expect(currentStreak(p, at('2026-11-01T23:00:00Z'))).toBe(4);
    expect(currentStreak(p, at('2026-11-02T23:00:00Z'))).toBe(4);
    expect(currentStreak(p, at('2026-11-03T00:00:00Z'))).toBe(0);
    expect(currentStreak(emptyProgress(), at('2026-11-03T00:00:00Z'))).toBe(0);
  });
});
