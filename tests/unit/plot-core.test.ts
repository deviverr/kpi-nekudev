import { describe, it, expect } from 'vitest';
import { niceTicks, formatTick, isJump, sample, findRoots, findIntersections, zoomRange, clean, fmt, realPow, realRoot, domainEdge, fitBox, equalUnits, clampLabel } from '../../src/tools/plot/plot-core';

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

describe('real roots of negative numbers', () => {
  it('odd roots are real, even roots are undefined', () => {
    expect(realPow(-8, 1 / 3)).toBeCloseTo(-2, 12);
    expect(realPow(-32, 3 / 5)).toBeCloseTo(-8, 12);
    expect(realPow(-8, 2 / 3)).toBeCloseTo(4, 12);
    expect(realPow(-8, -1 / 3)).toBeCloseTo(-0.5, 12);
    expect(Number.isNaN(realPow(-4, 0.5))).toBe(true);
    expect(Number.isNaN(realPow(-2, Math.SQRT2))).toBe(true);
    expect(realPow(-2, 3)).toBe(-8);
    expect(realPow(9, 0.5)).toBe(3);
    expect(realRoot(-27, 3)).toBeCloseTo(-3, 12);
    expect(realRoot(16, 4)).toBeCloseTo(2, 12);
    expect(Number.isNaN(realRoot(-16, 4))).toBe(true);
  });
  it('x^(1/3) is drawn on both sides of 0', () => {
    const segs = sample((x) => realPow(x, 1 / 3), -8, 8, 400, 10);
    expect(segs.length).toBe(1);
    expect(segs[0]![0]![0]).toBe(-8);
    expect(segs[0]![0]![1]).toBeCloseTo(-2, 12);
  });
});

describe('domain edges', () => {
  const semi = (x: number) => Math.sqrt(4 - x * x);
  it('sqrt(4 − x²) reaches the axis at ±2', () => {
    expect(domainEdge(semi, 1.9, 2.05)).toBeCloseTo(2, 12);
    const segs = sample(semi, -10, 10, 600, 14);
    expect(segs.length).toBe(1);
    const s = segs[0]!, first = s[0]!, last = s[s.length - 1]!;
    expect(first[0]).toBeCloseTo(-2, 9);
    expect(last[0]).toBeCloseTo(2, 9);
    expect(first[1]).toBeLessThan(1e-5);
    expect(last[1]).toBeLessThan(1e-5);
  });
  it('finds both roots ±2 at the edges of the domain, not at poles', () => {
    expect(findRoots(semi, -10, 10, 1500)).toEqual([-2, 2]);
    expect(findRoots((x) => Math.sqrt(x), -3, 3, 1000)).toEqual([0]);
    expect(findRoots((x) => Math.log(x), -3, 3, 1000).map((x) => +x.toFixed(9))).toEqual([1]); // ln x → −∞ at the edge: no root there
    expect(findRoots((x) => Math.sqrt(9 - x * x) + 1, -5, 5)).toEqual([]);
  });
});

describe('view helpers', () => {
  it('fits a parametric curve and keeps equal units', () => {
    const pts: [number, number][] = Array.from({ length: 200 }, (_, i) => { const t = (2 * Math.PI * i) / 199; return [Math.cos(3 * t), Math.sin(2 * t)]; });
    const b = fitBox(pts)!;
    expect(b[0]).toBeLessThan(-1);
    expect(b[1]).toBeGreaterThan(1);
    expect(b[1] - b[0]).toBeLessThan(3);
    const v = equalUnits(b, 600, 300);
    expect((v[1] - v[0]) / 600).toBeCloseTo((v[3] - v[2]) / 300, 12);
    expect(v[0]).toBeLessThanOrEqual(b[0]);
    expect(v[3]).toBeGreaterThanOrEqual(b[3]);
    expect(fitBox([[NaN, 1]])).toBeNull();
  });
  it('keeps axis labels inside the canvas', () => {
    expect(clampLabel(0, 20, 600)).toBe(12);
    expect(clampLabel(600, 20, 600)).toBe(588);
    expect(clampLabel(300, 20, 600)).toBe(300);
  });
});

describe('plot input: Ukrainian function names and implicit products (review 2)', async () => {
  const { parse } = await import('mathjs');
  const { preprocess } = await import('../../src/tools/calculus/ast');
  const ev = (s: string, t: number) => parse(preprocess(s)).compile().evaluate({ t, x: t, ln: Math.log, acot: (v: number) => Math.PI / 2 - Math.atan(v) }) as number;
  it('3tg(t), ctg, arctg, arcctg, sh, ch and |…| work like in the derivative tool', () => {
    expect(preprocess('3tg(t)')).toBe('3tan(t)');
    expect(preprocess('arctg(t) + arcctg(t)')).toBe('atan(t) + acot(t)');
    expect(preprocess('2sh(t) - ch(t)')).toBe('2sinh(t) - cosh(t)');
    expect(preprocess('ln|t|')).toBe('ln(abs(t))');
    for (const t of [-1.2, 0.4, 1.1]) {
      expect(ev('3tg(t)', t)).toBeCloseTo(3 * Math.tan(t), 12);
      expect(ev('4/cos(t)', t)).toBeCloseTo(4 / Math.cos(t), 12);
      expect(ev('2ctg(t)', t)).toBeCloseTo(2 / Math.tan(t), 12);
      expect(ev('arctg(t) + arcctg(t)', t)).toBeCloseTo(Math.PI / 2, 12);
      expect(ev('ch(t)^2 - sh(t)^2', t)).toBeCloseTo(1, 10);
      expect(ev('ln|t|', t)).toBeCloseTo(Math.log(Math.abs(t)), 12);
    }
  });
});

describe('fitBox ignores the far points near a pole (review 2: hyperbola x = 4/cos t, y = 3 tg t)', () => {
  it('the hyperbola fits to a readable box, a circle keeps its full extent', () => {
    const n = 1500, hyp: [number, number][] = [], circ: [number, number][] = [];
    for (let i = 0; i <= n; i++) { const t = (2 * Math.PI * i) / n; hyp.push([4 / Math.cos(t), 3 * Math.tan(t)]); circ.push([Math.cos(t), Math.sin(t)]); }
    const b = fitBox(hyp)!;
    // vertices (±4, 0) visible, the box is tens of units wide, not thousands
    expect(b[0]).toBeLessThan(-4); expect(b[1]).toBeGreaterThan(4);
    expect(b[1] - b[0]).toBeLessThan(200);
    expect(b[3] - b[2]).toBeLessThan(200);
    const c = fitBox(circ)!;
    expect(c[0]).toBeCloseTo(-1.16, 2); expect(c[1]).toBeCloseTo(1.16, 2);
  });
});
