/**
 * Checks every number used in the extra calculus topics: taylor, improper-integrals, integral-applications
 * (content/{uk,en}/calculus and lessons/calculus). Integrals, lengths and volumes are compared with numeric integration,
 * Taylor error bounds with the true error.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'mathjs';
import { parseExpr, evaluate } from '../../src/tools/calculus/ast';
import { limit, parsePoint } from '../../src/tools/calculus/limit';

type F = (x: number) => number;
const P = (s: string) => parseExpr(s, parse as never);
const simpson = (f: F, a: number, b: number, n = 4000) => {
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * h);
  return (s * h) / 3;
};
/** ∫_a^∞ f dx for a > 0 with x = 1/u (f decays at least like 1/x²). */
const toInf = (f: F, a: number) => simpson((u) => f(1 / u) / (u * u), 1e-9, 1 / a);
/** ∫_0^b f dx with an integrable 1/√x singularity, x = u². */
const fromZero = (f: F, b: number) => simpson((u) => f(u * u) * 2 * u, 1e-9, Math.sqrt(b));
const page = (lang: string, slug: string) => readFileSync(join('content', lang, 'calculus', `${slug}.mdx`), 'utf8');
const card = (slug: string, id: string) => (JSON.parse(readFileSync(join('lessons', 'calculus', `${slug}.json`), 'utf8')).steps as { id?: string; answer?: number; answers?: { uk: string[] } }[]).find((c) => c.id === id)!;
const gap = (slug: string, id: string) => { const [p, q = '1'] = card(slug, id).answers!.uk[0]!.split('/'); return Number(p) / Number(q); };
function engineLimit(expr: string, point: string, want: number) {
  const r = limit(P(expr), parsePoint(point, (t) => evaluate(P(t), 0)), 'uk');
  expect(r.value, expr).not.toBeNull();
  const v = r.value!;
  if (Number.isFinite(want)) { expect(v.t).toBe('fin'); if (v.t === 'fin') expect(v.v).toBeCloseTo(want, 9); } else expect(v.t).toBe('inf');
}

describe('extra calculus topics exist', () => {
  it('both languages, order, no lecture field and one tool', () => {
    for (const [s, order] of [['taylor', '11\\.5'], ['improper-integrals', '18'], ['integral-applications', '19']] as const) {
      for (const lang of ['uk', 'en']) {
        const src = page(lang, s);
        expect(src).toMatch(new RegExp(`^order: ${order}$`, 'm'));
        expect(src).not.toMatch(/^lecture:/m);
        expect((src.match(/<Tool |<Run/g) ?? []).length).toBe(1);
      }
    }
  });
});

describe('taylor', () => {
  it('e^0.2 and its error bound', () => {
    const p = 1 + 0.2 + 0.2 ** 2 / 2 + 0.2 ** 3 / 6, err = Math.exp(0.2) - p;
    expect(p).toBeCloseTo(1.221333, 6); expect(Math.floor(Math.exp(0.2) * 1e6)).toBe(1221402);
    expect(3 ** 0.2).toBeLessThan(1.25);
    expect(err).toBeGreaterThan(0); expect(err).toBeLessThan((1.25 * 0.0016) / 24); expect((1.25 * 0.0016) / 24).toBeLessThan(1e-4);
    expect(err).toBeCloseTo(0.00007, 5);
  });
  it('sqrt about 4', () => {
    const p = 2 + 0.2 / 4 - 0.2 ** 2 / 64, err = Math.abs(Math.sqrt(4.2) - p);
    expect(p).toBeCloseTo(2.049375, 12);
    expect(err).toBeLessThan(0.008 / (16 * 32)); expect(0.008 / (16 * 32)).toBeLessThan(0.00002);
    // remainder form: the ξ that gives the exact error lies in (4, 4.2)
    const xi = (0.008 / (16 * err)) ** (2 / 5);
    expect(xi).toBeGreaterThan(4); expect(xi).toBeLessThan(4.2);
  });
  it('standard expansions: the error shrinks like the first omitted power', () => {
    const a = 0.7;
    const T: [F, F, number][] = [
      [Math.exp, (x) => 1 + x + x ** 2 / 2, 3],
      [Math.sin, (x) => x - x ** 3 / 6 + x ** 5 / 120, 7],
      [Math.cos, (x) => 1 - x ** 2 / 2 + x ** 4 / 24, 6],
      [(x) => Math.log(1 + x), (x) => x - x ** 2 / 2 + x ** 3 / 3, 4],
      [(x) => (1 + x) ** a, (x) => 1 + a * x + (a * (a - 1)) / 2 * x ** 2, 3],
      [Math.atan, (x) => x - x ** 3 / 3 + x ** 5 / 5, 7],
      [(x) => Math.exp(-x * x), (x) => 1 - x ** 2 + x ** 4 / 2, 6],
      [(x) => Math.cos(2 * x), (x) => 1 - 2 * x * x, 4],
    ];
    for (const [f, p, k] of T) {
      const e = (x: number) => Math.abs(f(x) - p(x));
      expect(Math.log2(e(0.1) / e(0.05))).toBeCloseTo(k, 0);
    }
  });
  it('limits', () => {
    const h = 1e-2;
    expect((Math.log1p(h) - Math.sin(h) + h * h / 2) / h ** 3).toBeCloseTo(0.5, 2);
    engineLimit('(x-sin(x))/x^3', '0', 1 / 6);
    engineLimit('(ln(1+x)-sin(x)+x^2/2)/x^3', '0', 0.5);
    engineLimit('(sin(x)-arctg(x))/x^3', '0', gap('taylor', 'limit'));
  });
  it('lesson', () => {
    expect(gap('taylor', 'coefficient')).toBe(1 / 24);
    const err = Math.abs(Math.sin(0.3) - (0.3 - 0.3 ** 3 / 6));
    expect(err).toBeLessThan(0.3 ** 5 / 120); expect(0.3 ** 5 / 120).toBeCloseTo(0.00002, 6);
    expect(0.3 ** 4 / 120).not.toBeCloseTo(0.3 ** 5 / 120, 6);
  });
});

describe('improper-integrals', () => {
  it('worked examples', () => {
    expect(toInf((x) => 1 / (x * x - 1), 2)).toBeCloseTo(Math.log(3) / 2, 7);
    expect(Math.log(3) / 2).toBeCloseTo(0.549, 3);
    expect(fromZero((x) => 1 / Math.sqrt(x), 4)).toBeCloseTo(4, 7);
    for (const p of [1.5, 2, 3]) expect((1 - 1e12 ** (1 - p)) / (p - 1)).toBeCloseTo(1 / (p - 1), 5);
    expect(toInf((x) => x ** -3, 1)).toBeCloseTo(1 / 2, 8);
    expect(fromZero((x) => x ** -0.5, 1)).toBeCloseTo(2, 7);
    expect(-1 / 2 - -1 / -1).toBe(-1.5);
  });
  it('comparison table', () => {
    for (const x of [1, 2, 10, 1e3]) {
      expect(1 / (x ** 3 + x + 1)).toBeLessThan(1 / x ** 3);
      expect(Math.abs(Math.sin(x) / x ** 2)).toBeLessThanOrEqual(1 / x ** 2);
    }
    expect(((2 * 1e12 + 1) / (1e18 + 1e6 + 4)) * 1e6).toBeCloseTo(2, 9);
    expect(toInf((x) => 1 / (x ** 3 + x + 1), 1)).toBeLessThan(0.5);
    expect(fromZero((x) => Math.cos(x) / Math.sqrt(x), 1)).toBeLessThan(2);
    // the divergent one keeps growing by about 2 ln 10 per decade
    const g: F = (x) => (2 * x * x + 1) / (x ** 3 + x + 4);
    const dec = (a: number) => simpson((u) => g(Math.exp(u)) * Math.exp(u), Math.log(a), Math.log(10 * a));
    expect(dec(1e3)).toBeCloseTo(2 * Math.log(10), 3); expect(dec(1e6)).toBeCloseTo(2 * Math.log(10), 5);
  });
  it('tool preset and suggested expressions', () => {
    for (const lang of ['uk', 'en']) expect(page(lang, 'improper-integrals')).toContain('expr="1 - 1/x" point="+inf"');
    engineLimit('1 - 1/x', '+inf', 1);
    engineLimit('ln(x)', '+inf', Infinity);
    engineLimit('2sqrt(x) - 2', '+inf', Infinity);
    for (const b of [3, 10]) {
      expect(simpson((t) => 1 / t ** 2, 1, b)).toBeCloseTo(1 - 1 / b, 8);
      expect(simpson((t) => 1 / Math.sqrt(t), 1, b)).toBeCloseTo(2 * Math.sqrt(b) - 2, 8);
    }
  });
  it('lesson', () => {
    expect(toInf((x) => 4 / x ** 3, 1)).toBeCloseTo(gap('improper-integrals', 'infinite'), 7);
    expect(fromZero((x) => 1 / Math.sqrt(x), 9)).toBeCloseTo(gap('improper-integrals', 'unbounded'), 7);
    expect(simpson((x) => 6 * Math.exp(-3 * x), 0, 15)).toBeCloseTo(gap('improper-integrals', 'exponent'), 7);
    expect((1e6 * 5 * 1e6) / (1e12 + 3)).toBeCloseTo(5, 9);
  });
});

describe('integral-applications', () => {
  it('areas', () => {
    expect(simpson((y) => y + 2 - y * y, -1, 2)).toBeCloseTo(9 / 2, 10);
    expect(10 / 3 + 7 / 6).toBeCloseTo(9 / 2, 12);
    expect(simpson((t) => (1 - t * t) * 3 * t * t, -1, 1)).toBeCloseTo(4 / 5, 9);
    // same area from the Cartesian form y = 1 - x^(2/3)
    expect(2 * simpson((x) => 1 - Math.cbrt(x) ** 2, 0, 1, 200000)).toBeCloseTo(4 / 5, 5);
    // spiral r = φ: polar formula against the shoelace area of the closed figure
    const n = 20000; let sh = 0;
    for (let i = 0; i < n; i++) { const a = (Math.PI * i) / n, b = (Math.PI * (i + 1)) / n; sh += (a * Math.cos(a) * b * Math.sin(b) - b * Math.cos(b) * a * Math.sin(a)) / 2; }
    expect(sh).toBeCloseTo(Math.PI ** 3 / 6, 5); expect(Math.PI ** 3 / 6).toBeCloseTo(5.17, 2);
  });
  it('arc lengths', () => {
    const dy = (x: number) => x * x / 2 - 1 / (2 * x * x);
    const f = (x: number) => x ** 3 / 6 + 1 / (2 * x);
    for (const x of [1, 1.4, 2]) expect((f(x + 1e-5) - f(x - 1e-5)) / 2e-5).toBeCloseTo(dy(x), 7);
    expect(simpson((x) => Math.sqrt(1 + dy(x) ** 2), 1, 2)).toBeCloseTo(17 / 12, 10);
    expect(13 / 12 + 1 / 3).toBeCloseTo(17 / 12, 12);
    const L = simpson((t) => Math.sqrt(t * t + 1), 0, Math.PI);
    expect(L).toBeCloseTo(6.11, 2);
    let poly = 0; const n = 20000;
    for (let i = 0; i < n; i++) { const a = (Math.PI * i) / n, b = (Math.PI * (i + 1)) / n; poly += Math.hypot(b * Math.cos(b) - a * Math.cos(a), b * Math.sin(b) - a * Math.sin(a)); }
    expect(poly).toBeCloseTo(L, 5);
  });
  it('volumes', () => {
    expect(Math.PI * simpson((x) => x ** 4, 0, 2)).toBeCloseTo((32 * Math.PI) / 5, 9);
    expect(2 * Math.PI * simpson((x) => x ** 3, 0, 2)).toBeCloseTo(8 * Math.PI, 9);
    // rings about Oy: cylinder minus the paraboloid part, x² = y
    expect(Math.PI * simpson((y) => 4 - y, 0, 4)).toBeCloseTo(8 * Math.PI, 9);
    // surface formula: frustum-free check on the cone y = x, 0..3 (lateral area π r l)
    expect(2 * Math.PI * simpson((x) => x * Math.SQRT2, 0, 3)).toBeCloseTo(Math.PI * 3 * 3 * Math.SQRT2, 9);
  });
  it('lesson', () => {
    expect(simpson((t) => t * 2 * t, 0, 3)).toBeCloseTo(gap('integral-applications', 'parametric'), 9);
    expect(simpson((x) => Math.sqrt(x), 0, 9, 400000)).toBeCloseTo(18, 5);
    expect(simpson((t) => t, 0, 3)).toBeCloseTo(4.5, 9);
    expect(simpson(() => Math.hypot(3, 4), 0, 2)).toBeCloseTo(gap('integral-applications', 'length'), 9);
    expect(simpson((x) => x * x, 0, 3)).toBeCloseTo(gap('integral-applications', 'cone'), 9);
    expect((3 ** 2 * 3) / 3).toBe(9);
  });
});
