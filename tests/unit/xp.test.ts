import { describe, it, expect } from 'vitest';
import { stageOf, stageProgress, merge, sanitize, emptyProgress, touchStreak, computeXp, XP, STAGES } from '../../src/lib/xp';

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
