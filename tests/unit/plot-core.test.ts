import { describe, it, expect } from 'vitest';
import { niceTicks, formatTick, isJump, sample, findRoots, findIntersections, zoomRange, clean, fmt } from '../../src/tools/plot/plot-core';

describe('ticks', () => {
  it('chooses 1-2-5 steps and covers the range', () => {
    expect(niceTicks(0, 10, 5)).toEqual({ step: 2, ticks: [0, 2, 4, 6, 8, 10] });
    expect(niceTicks(-1, 1, 4).ticks).toEqual([-1, -0.5, 0, 0.5, 1]);
    expect(niceTicks(0, 1, 10).ticks).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
    expect(niceTicks(-7.3, 12.1, 8).step).toBe(5);
    expect(niceTicks(0.0013, 0.0021, 4).step).toBeCloseTo(0.0002, 12);
    expect(niceTicks(1, 1).ticks).toEqual([]);
    for (const [a, b] of [[-3.7, 9.2], [100, 2300], [-0.004, 0.003]] as const) {
      const { step, ticks } = niceTicks(a, b, 8);
      expect(ticks.length).toBeGreaterThanOrEqual(3);
      expect(ticks.length).toBeLessThanOrEqual(17);
      expect(ticks[0]!).toBeGreaterThanOrEqual(a - 1e-12);
      expect(ticks[ticks.length - 1]!).toBeLessThanOrEqual(b + 1e-12);
      expect(ticks[0]! - a).toBeLessThan(step);
    }
  });
  it('formats ticks without float noise', () => {
    expect(clean(0.1 + 0.2, 0.1)).toBe(0.3);
    expect(formatTick(0.30000000000000004, 0.1)).toBe('0.3');
    expect(formatTick(-2, 1)).toBe('−2');
    expect(formatTick(0, 0.5)).toBe('0');
    expect(formatTick(2.5, 0.5)).toBe('2.5');
    expect(fmt(1.41421356237)).toBe('1.41421');
    expect(fmt(-1e-13)).toBe('0');
  });
  it('zooms around a point', () => {
    expect(zoomRange(-10, 10, 0, 0.5)).toEqual([-5, 5]);
    expect(zoomRange(0, 10, 10, 2)).toEqual([-10, 10]);
  });
});

describe('asymptotes and jumps', () => {
  it('detects poles and jumps but not steep continuous parts', () => {
    expect(isJump(Math.tan, 1.5, 1.65, Math.tan(1.5), Math.tan(1.65), 5)).toBe(true);
    expect(isJump((x) => 1 / x, -0.01, 0.02, -100, 50, 5)).toBe(true);
    expect(isJump(Math.sign, -0.3, 0.2, -1, 1, 1)).toBe(true);
    expect(isJump((x) => 100 * x, -0.1, 0.1, -10, 10, 5)).toBe(false);
    expect(isJump((x) => x ** 3, 2, 3, 8, 27, 10)).toBe(false);
    expect(isJump(Math.exp, 4, 5, Math.exp(4), Math.exp(5), 50)).toBe(false);
  });
  it('splits tan and 1/x into separate branches', () => {
    const t = sample(Math.tan, -5, 5, 600, 10);
    expect(t.length).toBe(5); // poles at ±π/2, ±3π/2 → 5 branches
    const r = sample((x) => 1 / x, -3, 3, 600, 6);
    expect(r.length).toBe(2);
    const c = sample((x) => x * x, -3, 3, 600, 10);
    expect(c.length).toBe(1);
    const s = sample(Math.sqrt, -3, 3, 600, 10);
    expect(s.length).toBe(1);
    expect(s[0]![0]![0]).toBeGreaterThanOrEqual(0);
  });
});

describe('roots and intersections', () => {
  it('finds simple roots accurately', () => {
    const r = findRoots((x) => x * x - 2, -3, 3);
    expect(r.length).toBe(2);
    expect(r[0]).toBeCloseTo(-Math.SQRT2, 10);
    expect(r[1]).toBeCloseTo(Math.SQRT2, 10);
    const s = findRoots(Math.sin, -7, 7);
    expect(s.map((x) => +x.toFixed(9))).toEqual([-2, -1, 0, 1, 2].map((k) => +(k * Math.PI).toFixed(9)));
    expect(findRoots((x) => Math.cos(x) - x, -2, 2)[0]).toBeCloseTo(0.739085133215, 10);
  });
  it('finds touching (double) roots', () => {
    const r = findRoots((x) => (x - 1) ** 2, -2, 3);
    expect(r.length).toBe(1);
    expect(r[0]).toBeCloseTo(1, 4);
  });
  it('does not report poles or jumps as roots', () => {
    expect(findRoots((x) => 1 / x, -2, 2)).toEqual([]);
    expect(findRoots(Math.tan, 1, 2)).toEqual([]);
    expect(findRoots(Math.sign, -1, 1.3).length).toBeLessThanOrEqual(1); // sign(0)=0 is a genuine zero value
    const t = findRoots(Math.tan, -4, 4);
    expect(t.map((x) => +x.toFixed(8))).toEqual([-Math.PI, 0, Math.PI].map((x) => +x.toFixed(8)));
  });
  it('finds intersections', () => {
    const p = findIntersections((x) => x * x, (x) => x + 2, -5, 5);
    expect(p.length).toBe(2);
    expect(p[0]![0]).toBeCloseTo(-1, 10);
    expect(p[0]![1]).toBeCloseTo(1, 10);
    expect(p[1]![0]).toBeCloseTo(2, 10);
    expect(p[1]![1]).toBeCloseTo(4, 10);
    expect(findIntersections(Math.sin, Math.cos, 0, 1)[0]![0]).toBeCloseTo(Math.PI / 4, 10);
    expect(findIntersections((x) => x, (x) => x + 1, -5, 5)).toEqual([]);
  });
});
