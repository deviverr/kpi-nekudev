import { describe, it, expect } from 'vitest';
import { stageOf, stageProgress, merge, sanitize, emptyProgress, touchStreak, computeXp, XP, STAGES, MAX_CODE_TOTAL } from '../../src/lib/xp';

describe('xp rules', () => {
  it('stages follow thresholds', () => {
    expect(stageOf(0)).toBe(0);
    expect(stageOf(STAGES[1] - 1)).toBe(0);
    expect(stageOf(STAGES[1])).toBe(1);
    expect(stageOf(999999)).toBe(4);
    expect(stageProgress(999999)).toBe(1);
  });
  it('xp is computed from facts', () => {
    const p = emptyProgress();
    p.read = { a: 1, b: 2 }; p.solved = { x: 3 }; p.xp_extra = 5;
    expect(computeXp(p)).toBe(2 * XP.read + XP.solve + 5);
  });
  it('merge: the code edited last wins, whichever device was active last', () => {
    const a = emptyProgress(); a.code = { e1: 'new' }; a.codeAt = { e1: 200 }; a.updated = 200;
    const b = emptyProgress(); b.code = { e1: 'old' }; b.codeAt = { e1: 100 }; b.updated = 900;
    for (const m of [merge(a, b), merge(b, a)]) expect([m.code.e1, m.codeAt.e1]).toEqual(['new', 200]);
  });
  it('merge: a deleted formula stays deleted, a formula saved again comes back', () => {
    const a = emptyProgress(); a.formulas = ['x', 'y']; a.formAt = { x: 100 }; a.updated = 100;
    const b = emptyProgress(); b.formulas = ['y']; b.formAt = { x: -200 }; b.updated = 200;
    expect(merge(a, b).formulas).toEqual(['y']);
    a.formAt = { x: 300 };
    expect(merge(a, b).formulas.sort()).toEqual(['x', 'y']);
  });
  it('merge: a new device with default settings does not reset the kitten and the goal', () => {
    const a = emptyProgress(); a.catName = 'Мурчик'; a.goal = 50; a.updated = 100;
    const b = emptyProgress(); b.read = { t: 1 }; b.updated = 900;
    for (const m of [merge(a, b), merge(b, a)]) expect([m.catName, m.goal]).toEqual(['Мурчик', 50]);
  });
  it('sanitize pulls back times from a device with a wrong clock', () => {
    const now = Date.UTC(2026, 11, 1), far = Date.UTC(2099, 0, 1);
    const p = sanitize({ updated: far, setAt: far, code: { a: 'x' }, codeAt: { a: far }, streak: { last: '2099-01-01', days: 4 }, days: { '2099-01-01': 5, '2026-11-30': 7 } }, now);
    expect([p.updated, p.setAt, p.codeAt.a, p.streak.last, p.days]).toEqual([now, now, now, '2026-12-01', { '2026-11-30': 7 }]);
  });
  it('drops the oldest code when there is too much of it', () => {
    const code = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`c${i}`, 'x'.repeat(19000)]));
    const p = sanitize({ code, codeAt: Object.fromEntries(Object.keys(code).map((k, i) => [k, i + 1])) });
    expect(Object.values(p.code).join('').length).toBeLessThanOrEqual(MAX_CODE_TOTAL);
    expect('c19' in p.code && !('c0' in p.code)).toBe(true);
  });
  it('merge is a union and never double counts', () => {
    const a = emptyProgress(); a.read = { t1: 5 }; a.solved = { e1: 9 }; a.updated = 10; a.code = { e1: 'new' };
    const b = emptyProgress(); b.read = { t1: 3, t2: 4 }; b.updated = 5; b.code = { e1: 'old', e2: 'x' };
    const m = merge(a, b);
    expect(Object.keys(m.read).sort()).toEqual(['t1', 't2']);
    expect(m.read.t1).toBe(3);
    expect(m.code).toEqual({ e1: 'new', e2: 'x' });
    expect(m.xp).toBe(2 * XP.read + XP.solve);
    expect(merge(m, m).xp).toBe(m.xp);
  });
  it('streak counts consecutive days', () => {
    const p = emptyProgress();
    expect(touchStreak(p, new Date('2026-11-01T10:00:00Z'))).toBe(XP.streakDay);
    expect(touchStreak(p, new Date('2026-11-01T20:00:00Z'))).toBe(0);
    touchStreak(p, new Date('2026-11-02T10:00:00Z'));
    expect(p.streak.days).toBe(2);
    touchStreak(p, new Date('2026-11-05T10:00:00Z'));
    expect(p.streak.days).toBe(1);
  });
  it('sanitize drops junk', () => {
    const p = sanitize({ read: { ok: 1, bad: 'x' }, code: { a: 5 }, formulas: [1, 'x'], xp_extra: -5, xp: 1e9 });
    expect(p.read).toEqual({ ok: 1 });
    expect(p.code).toEqual({});
    expect(p.formulas).toEqual(['x']);
    expect(p.xp).toBe(XP.read);
    expect(sanitize(null)).toEqual(emptyProgress());
  });
});
