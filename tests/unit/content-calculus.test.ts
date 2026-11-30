/**
 * Checks every number and formula used in the calculus topics (content/{uk,en}/calculus).
 * Each describe block matches one topic slug. Derivatives are checked with central finite
 * differences, limits numerically, integrals with Simpson's rule; tool presets are run through
 * the same derivative/limit engine the page uses.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'mathjs';
import { parseExpr, evaluate, type E } from '../../src/tools/calculus/ast';
import { limit, parsePoint } from '../../src/tools/calculus/limit';
import { derivative, nthDerivative } from '../../src/tools/calculus/diff';

const SLUGS = ['sets-numbers', 'functions', 'sequences', 'limits', 'remarkable-limits', 'continuity', 'derivative',
  'diff-rules', 'implicit-parametric', 'higher-derivatives', 'lhopital', 'monotonic-extrema', 'convexity-asymptotes',
  'investigation', 'antiderivative', 'integration-methods', 'definite-integral'];

type F = (x: number) => number;
const P = (s: string) => parseExpr(s, parse as never);
const pt = (s: string) => parsePoint(s, (t) => evaluate(P(t), 0));
const d1 = (f: F, x: number, h = 1e-5) => (f(x + h) - f(x - h)) / (2 * h);
const d2 = (f: F, x: number, h = 1e-4) => (f(x + h) - 2 * f(x) + f(x - h)) / (h * h);
const simpson = (f: F, a: number, b: number, n = 2000) => {
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * h);
  return (s * h) / 3;
};
/** f and g agree at the sample points (g is the claimed derivative of F → compare d1(F) with f). */
const sameFn = (f: F, g: F, xs: number[], digits = 5) => { for (const x of xs) expect(f(x), `x=${x}`).toBeCloseTo(g(x), digits); };
const isAntiderivative = (F_: F, f: F, xs: number[]) => sameFn((x) => d1(F_, x), f, xs, 5);
const fe = (e: E): F => (x) => evaluate(e, x);

/** Engine check for a limit preset. */
function engineLimit(expr: string, point: string, want: number) {
  const r = limit(P(expr), pt(point), 'uk');
  expect(r.value, `${expr}`).not.toBeNull();
  const v = r.value!;
  if (Number.isFinite(want)) { expect(v.t).toBe('fin'); if (v.t === 'fin') expect(v.v).toBeCloseTo(want, 9); }
  else { expect(v.t).toBe('inf'); if (v.t === 'inf') expect(v.s).toBe(Math.sign(want)); }
  expect(r.agree, expr).toBe(true);
}
/** Engine check for a derivative preset: n-th derivative equals the stated formula. */
function engineDerivative(expr: string, n: number, want: F, xs: number[]) {
  const r = nthDerivative(P(expr), n);
  sameFn(fe(r[n - 1]!.result), want, xs, 9);
}

describe('calculus topics exist', () => {
  it('both languages, every slug, same order and no lecture field', () => {
    for (const lang of ['uk', 'en']) {
      const files = readdirSync(join('content', lang, 'calculus'));
      SLUGS.forEach((s, i) => {
        expect(files).toContain(`${s}.mdx`);
        const src = readFileSync(join('content', lang, 'calculus', `${s}.mdx`), 'utf8');
        expect(src, `${lang}/${s}`).toMatch(new RegExp(`^order: ${i + 1}$`, 'm'));
        expect(src).not.toMatch(/^lecture:/m);
        expect((src.match(/<Tool /g) ?? []).length, `${lang}/${s}`).toBe(1);
      });
    }
  });
});

describe('sets-numbers', () => {
  it('|x - 2| < 3 ⇔ -1 < x < 5', () => {
    for (let x = -3; x <= 7; x += 0.25) expect(Math.abs(x - 2) < 3).toBe(x > -1 && x < 5);
  });
  it('sup {1 - 1/n} = 1, inf = 0', () => {
    const a = Array.from({ length: 10000 }, (_, i) => 1 - 1 / (i + 1));
    expect(Math.min(...a)).toBe(0);
    expect(a.every((v) => v < 1)).toBe(true);
    for (const eps of [0.1, 0.01, 0.001]) { const n = Math.floor(1 / eps) + 1; expect(1 - 1 / n).toBeGreaterThan(1 - eps); }
  });
});

describe('functions', () => {
  it('sqrt(9 - x^2): even, range [0, 3]', () => {
    const f = (x: number) => Math.sqrt(9 - x * x);
    for (const x of [0.3, 1, 2.5, 3]) expect(f(-x)).toBeCloseTo(f(x), 12);
    expect(f(0)).toBe(3); expect(f(3)).toBe(0); expect(Number.isNaN(f(3.1))).toBe(true);
  });
  it('inverse of 2x + 3, composition, period of sin 2x', () => {
    const f = (x: number) => 2 * x + 3, g = (x: number) => (x - 3) / 2;
    for (const x of [-2, 0, 1.5, 7]) { expect(f(g(x))).toBeCloseTo(x, 12); expect(g(f(x))).toBeCloseTo(x, 12); }
    expect(Math.sin(2) ** 2).not.toBeCloseTo(Math.sin(4), 3);
    for (const x of [0.1, 1, 2]) expect(Math.sin(2 * (x + Math.PI))).toBeCloseTo(Math.sin(2 * x), 12);
  });
});

describe('sequences', () => {
  const x = (n: number) => (2 * n * n + 1) / (n * n + 3);
  it('limit 2 and N(0.01) = 22', () => {
    for (const n of [1, 5, 22, 23, 100]) expect(Math.abs(x(n) - 2)).toBeCloseTo(5 / (n * n + 3), 12);
    expect(Math.abs(x(22) - 2)).toBeGreaterThan(0.01);
    for (let n = 23; n < 500; n++) expect(Math.abs(x(n) - 2)).toBeLessThan(0.01);
    expect(22 ** 2).toBe(484); expect(23 ** 2).toBe(529);
    engineLimit('(2x^2+1)/(x^2+3)', 'inf', 2);
  });
  it('(1 + 1/n)^n table', () => {
    const e = (n: number) => (1 + 1 / n) ** n;
    expect(e(1)).toBe(2);
    expect(e(10)).toBeCloseTo(2.5937, 4); expect(e(100)).toBeCloseTo(2.7048, 4); expect(e(1000)).toBeCloseTo(2.7169, 4);
    engineLimit('(1+1/x)^x', 'inf', Math.E);
  });
});

describe('limits', () => {
  it('worked examples', () => {
    engineLimit('(x^2-4)/(x-2)', '2', 4);
    engineLimit('(sqrt(x+4)-2)/x', '0', 0.25);
    engineLimit('(3x^2-x)/(x^2+5)', 'inf', 3);
    engineLimit('(x^3-1)/(x^2-1)', '1', 1.5);
    expect(1 / -1e-9).toBeLessThan(-1e8); expect(Math.abs(-1e-9) / -1e-9).toBe(-1);
  });
});

describe('remarkable-limits', () => {
  it('examples and table', () => {
    engineLimit('sin(3x)/x', '0', 3);
    engineLimit('(1-cos(4x))/x^2', '0', 8);
    engineLimit('(1+3/x)^x', 'inf', Math.exp(3));
    engineLimit('ln(1+3x)/sin(x)', '0', 3);
    engineLimit('tg(2x)/x', '0', 2);
    engineLimit('(e^(2x)-1)/tg(x)', '0', 2);
    const h = 1e-3;
    expect((Math.tan(h) - Math.sin(h)) / h ** 3).toBeCloseTo(0.5, 5);
    expect(Math.sin(1e6) / 1e6).toBeCloseTo(0, 5);
    const a = 1e-6;
    for (const [v, w] of [[Math.asin(a), a], [Math.atan(a), a], [1 - Math.cos(1e-3), 1e-6 / 2], [Math.expm1(a), a], [2 ** a - 1, a * Math.LN2], [(1 + a) ** 3 - 1, 3 * a], [Math.log2(1 + a), a / Math.LN2]] as [number, number][])
      expect(v / w).toBeCloseTo(1, 5);
  });
});

describe('continuity', () => {
  const f = (x: number) => (x * x - 1) / (x * x - x);
  it('removable at 1 (limit 2), infinite at 0', () => {
    expect(f(1 - 1e-7)).toBeCloseTo(2, 5); expect(f(1 + 1e-7)).toBeCloseTo(2, 5);
    expect(f(-1e-8)).toBeLessThan(-1e7); expect(f(1e-8)).toBeGreaterThan(1e7);
    engineLimit('(x^2-1)/(x^2-x)', '1', 2);
  });
  it('jump of g at 0 is -1; e^(1/x)', () => {
    const g = (x: number) => (x < 0 ? x + 1 : x * x);
    expect(g(-1e-9)).toBeCloseTo(1, 8); expect(g(1e-9)).toBeCloseTo(0, 8);
    expect(Math.exp(1 / -1e-3)).toBeLessThan(1e-100); expect(Math.exp(1 / 1e-2)).toBeGreaterThan(1e40);
  });
});

describe('derivative', () => {
  it('x^2: tangent y = 2x - 1, normal y = -x/2 + 3/2 at x0 = 1', () => {
    const f = (x: number) => x * x;
    expect(d1(f, 1)).toBeCloseTo(2, 8);
    const tan = (x: number) => 2 * x - 1, nor = (x: number) => -x / 2 + 1.5;
    expect(tan(1)).toBe(1); expect(nor(1)).toBe(1);
    expect(2 * -0.5).toBe(-1);
    expect(d1(f, 2)).toBeCloseTo(4, 8); expect(4 * 2 - 4).toBe(f(2));
  });
  it('s(t) = t^3 - 2t: v(2) = 10, a(2) = 12', () => {
    const s = (t: number) => t ** 3 - 2 * t;
    expect(d1(s, 2)).toBeCloseTo(10, 6); expect(d2(s, 2)).toBeCloseTo(12, 3);
  });
  it('|x| has different one-sided slopes at 0', () => {
    const h = 1e-6;
    expect((Math.abs(h) - 0) / h).toBe(1); expect((Math.abs(-h) - 0) / -h).toBe(-1);
  });
});

describe('diff-rules', () => {
  const xs = [0.4, 1.3, 2.7];
  it('worked examples', () => {
    sameFn((x) => d1((t) => t ** 3 * Math.log(t), x), (x) => 3 * x * x * Math.log(x) + x * x, xs);
    sameFn((x) => d1((t) => (t * t + 1) / (t - 1), x), (x) => (x * x - 2 * x - 1) / (x - 1) ** 2, [1.4, 2.5, 4]);
    sameFn((x) => d1((t) => Math.sin(t * t), x), (x) => 2 * x * Math.cos(x * x), xs);
    sameFn((x) => d1((t) => Math.tan(3 * t), x), (x) => 3 / Math.cos(3 * x) ** 2, [0.1, 0.3]);
    sameFn((x) => d1((t) => t ** t, x), (x) => x ** x * (Math.log(x) + 1), xs);
    sameFn((x) => d1((t) => Math.sin(5 * t), x), (x) => 5 * Math.cos(5 * x), xs);
    engineDerivative('x^3 ln(x)', 1, (x) => 3 * x * x * Math.log(x) + x * x, xs);
  });
  it('table', () => {
    const T: [F, F, number[]][] = [
      [Math.sqrt, (x) => 1 / (2 * Math.sqrt(x)), xs], [(x) => 1 / x, (x) => -1 / x ** 2, xs], [(x) => 3 ** x, (x) => 3 ** x * Math.log(3), xs],
      [(x) => Math.log(x) / Math.log(5), (x) => 1 / (x * Math.log(5)), xs], [Math.log10, (x) => 1 / (x * Math.LN10), xs],
      [Math.tan, (x) => 1 / Math.cos(x) ** 2, [0.2, 1]], [(x) => 1 / Math.tan(x), (x) => -1 / Math.sin(x) ** 2, [0.4, 2]],
      [Math.asin, (x) => 1 / Math.sqrt(1 - x * x), [-0.5, 0.3]], [Math.acos, (x) => -1 / Math.sqrt(1 - x * x), [-0.5, 0.3]],
      [Math.atan, (x) => 1 / (1 + x * x), xs], [(x) => Math.PI / 2 - Math.atan(x), (x) => -1 / (1 + x * x), xs],
    ];
    for (const [f, df, pts] of T) sameFn((x) => d1(f, x), df, pts);
  });
});

describe('implicit-parametric', () => {
  it('x^2 + y^2 = 25 at (3, 4): y\' = -3/4, y\'\' = -25/64', () => {
    const y = (x: number) => Math.sqrt(25 - x * x);
    expect(d1(y, 3)).toBeCloseTo(-0.75, 7);
    expect(d2(y, 3)).toBeCloseTo(-25 / 64, 4);
  });
  it('x = 2cos t, y = 3sin t at t = π/4', () => {
    const y = (x: number) => 3 * Math.sqrt(1 - (x * x) / 4); // upper half of the ellipse
    const t = Math.PI / 4, x0 = 2 * Math.cos(t);
    expect(x0).toBeCloseTo(Math.SQRT2, 12); expect(y(x0)).toBeCloseTo((3 * Math.SQRT2) / 2, 12);
    expect(d1(y, x0)).toBeCloseTo(-1.5, 7); expect(-1.5 / Math.tan(t)).toBeCloseTo(-1.5, 12);
    expect(d2(y, x0)).toBeCloseTo((-3 * Math.SQRT2) / 2, 4);
    expect(-3 / (4 * Math.sin(t) ** 3)).toBeCloseTo((-3 * Math.SQRT2) / 2, 12);
    expect(Math.sin(t) ** 3).toBeCloseTo(Math.SQRT2 / 4, 12);
    expect((-3 * Math.SQRT2) / 2).toBeCloseTo(-2.121, 3);
    // general formula (y''x' - y'x'')/x'^3
    for (const s of [0.5, 1, 2]) {
      const xp = -2 * Math.sin(s), xpp = -2 * Math.cos(s), yp = 3 * Math.cos(s), ypp = -3 * Math.sin(s);
      expect((ypp * xp - yp * xpp) / xp ** 3).toBeCloseTo(-3 / (4 * Math.sin(s) ** 3), 10);
    }
  });
});

describe('higher-derivatives', () => {
  it('(x e^x)^(n) = (x + n) e^x', () => {
    const f = (x: number) => x * Math.exp(x);
    for (const x of [-1, 0.5, 1.2]) { expect(d1(f, x)).toBeCloseTo((x + 1) * Math.exp(x), 6); expect(d2(f, x)).toBeCloseTo((x + 2) * Math.exp(x), 3); }
    engineDerivative('x e^x', 2, (x) => (x + 2) * Math.exp(x), [-1, 0.5, 1.2]);
    engineDerivative('x e^x', 3, (x) => (x + 3) * Math.exp(x), [-1, 0.5, 1.2]);
    engineDerivative('sin(x)', 3, (x) => Math.sin(x + 1.5 * Math.PI), [0.2, 1, 2]);
    engineDerivative('ln(x)', 4, (x) => -6 / x ** 4, [0.5, 2]);
    engineDerivative('3^x', 2, (x) => 3 ** x * Math.log(3) ** 2, [0.5, 2]);
  });
  it('sqrt(4.02) ≈ 2.005', () => {
    expect(2 + 0.25 * 0.02).toBeCloseTo(2.005, 12);
    expect(Math.sqrt(4.02)).toBeCloseTo(2.0049938, 6);
    expect(Math.abs(Math.sqrt(4.02) - 2.005)).toBeLessThan(1e-5);
    sameFn((x) => d1((t) => Math.sin(t * t), x), (x) => 2 * x * Math.cos(x * x), [0.5, 1.5]);
  });
});

describe('lhopital', () => {
  it('(cos x)^(1/x^2) → e^(-1/2)', () => {
    engineLimit('(cos(x))^(1/x^2)', '0', Math.exp(-0.5));
    expect(Math.cos(1e-3) ** (1 / 1e-6)).toBeCloseTo(Math.exp(-0.5), 6);
    expect(Math.exp(-0.5)).toBeCloseTo(0.6065, 4);
  });
  it('table of forms', () => {
    engineLimit('(x - sin(x))/x^3', '0', 1 / 6);
    engineLimit('ln(x)/x', 'inf', 0);
    engineLimit('x ln(x)', '0', 0);
    engineLimit('1/x - 1/(e^x-1)', '0', 0.5);
    engineLimit('x^x', '0', 1);
    expect(1e8 ** (1 / 1e8)).toBeCloseTo(1, 6);
    expect(Math.cos(0) / (0 + 1)).toBe(1);
    expect((1e7 + Math.sin(1e7)) / 1e7).toBeCloseTo(1, 6);
  });
});

describe('monotonic-extrema', () => {
  const f = (x: number) => x ** 3 - 3 * x;
  it('x^3 - 3x', () => {
    expect(d1(f, -1)).toBeCloseTo(0, 8); expect(d1(f, 1)).toBeCloseTo(0, 8);
    expect(d1(f, -2)).toBeGreaterThan(0); expect(d1(f, 0)).toBeLessThan(0); expect(d1(f, 2)).toBeGreaterThan(0);
    expect(f(-1)).toBe(2); expect(f(1)).toBe(-2);
    expect(d2(f, -1)).toBeCloseTo(-6, 3); expect(d2(f, 1)).toBeCloseTo(6, 3);
    const vals = [f(0), f(1), f(2)];
    expect(vals).toEqual([0, -2, 2]);
    let mx = -Infinity, mn = Infinity;
    for (let x = 0; x <= 2; x += 1e-4) { mx = Math.max(mx, f(x)); mn = Math.min(mn, f(x)); }
    expect(mx).toBeCloseTo(2, 3); expect(mn).toBeCloseTo(-2, 6);
  });
  it('fence: x = 10, S = 200', () => {
    const S = (x: number) => x * (40 - 2 * x);
    let best = 0, bx = 0;
    for (let x = 0; x <= 20; x += 0.001) if (S(x) > best) { best = S(x); bx = x; }
    expect(bx).toBeCloseTo(10, 2); expect(S(10)).toBe(200); expect(40 - 2 * 10).toBe(20);
  });
});

describe('convexity-asymptotes', () => {
  it('x^3 - 3x^2: inflection (1, -2)', () => {
    const f = (x: number) => x ** 3 - 3 * x * x;
    expect(f(1)).toBe(-2);
    expect(d2(f, 0.5)).toBeLessThan(0); expect(d2(f, 1.5)).toBeGreaterThan(0);
    const g = (x: number) => x ** 4;
    expect(d2(g, -0.1)).toBeGreaterThan(0); expect(d2(g, 0.1)).toBeGreaterThan(0);
  });
  it('(x^2 + 1)/(x - 1): x = 1 and y = x + 1', () => {
    const f = (x: number) => (x * x + 1) / (x - 1);
    expect(f(1 + 1e-8)).toBeGreaterThan(1e7); expect(f(1 - 1e-8)).toBeLessThan(-1e7);
    engineLimit('(x^2+1)/(x^2-x)', 'inf', 1);
    for (const x of [3, 10, 100]) expect((x * x + 1) / (x - 1) - x).toBeCloseTo((x + 1) / (x - 1), 9);
    engineLimit('(x+1)/(x-1)', 'inf', 1);
    engineLimit('(2x+1)/(x-3)', 'inf', 2);
    expect(f(1e6) - (1e6 + 1)).toBeCloseTo(0, 5);
    expect(Math.atan(1e9)).toBeCloseTo(Math.PI / 2, 8);
  });
});

describe('investigation', () => {
  const y = (x: number) => x ** 3 / (x * x - 1);
  const yp = (x: number) => (x * x * (x * x - 3)) / (x * x - 1) ** 2;
  const ypp = (x: number) => (2 * x * (x * x + 3)) / (x * x - 1) ** 3;
  const xs = [-3, -1.5, -0.5, 0.3, 0.7, 1.2, 2, 4];
  it('derivatives', () => {
    sameFn((x) => d1(y, x), yp, xs);
    sameFn((x) => d1(yp, x), ypp, xs);
    engineDerivative('x^3/(x^2-1)', 1, yp, xs);
  });
  it('extrema, inflection, asymptotes', () => {
    const r3 = Math.sqrt(3);
    expect(yp(r3)).toBeCloseTo(0, 12); expect(y(r3)).toBeCloseTo((3 * r3) / 2, 12); expect(y(r3)).toBeCloseTo(2.598, 3);
    expect(y(-r3)).toBeCloseTo((-3 * r3) / 2, 12);
    expect(yp(-2)).toBeGreaterThan(0); expect(yp(-1.5)).toBeLessThan(0); expect(yp(-0.5)).toBeLessThan(0); expect(yp(0.5)).toBeLessThan(0);
    expect(yp(1.5)).toBeLessThan(0); expect(yp(2)).toBeGreaterThan(0);
    expect(ypp(-2)).toBeLessThan(0); expect(ypp(-0.5)).toBeGreaterThan(0); expect(ypp(0.5)).toBeLessThan(0); expect(ypp(2)).toBeGreaterThan(0);
    expect(y(1 + 1e-8)).toBeGreaterThan(1e6); expect(y(1 - 1e-8)).toBeLessThan(-1e6);
    expect(y(-0.7)).toBeCloseTo(-y(0.7), 12);
    engineLimit('x^2/(x^2-1)', 'inf', 1);
    for (const x of [3, 10, 100]) expect(y(x) - x).toBeCloseTo(x / (x * x - 1), 9);
    engineLimit('x/(x^2-1)', 'inf', 0);
    expect(y(10) - 10).toBeGreaterThan(0);
  });
});

describe('antiderivative', () => {
  const xs = [0.5, 1.4, 3];
  it('examples', () => {
    isAntiderivative((x) => x ** 3 + Math.log(Math.abs(x)) - Math.sin(x), (x) => 3 * x * x + 1 / x - Math.cos(x), [...xs, -0.7, -2]);
    isAntiderivative((x) => x * x / 2 + 2 * x + Math.log(Math.abs(x)), (x) => (x + 1) ** 2 / x, [...xs, -1.5]);
    engineDerivative('x^3 + ln(x) - sin(x)', 1, (x) => 3 * x * x + 1 / x - Math.cos(x), xs);
  });
  it('table', () => {
    const a = 2;
    const T: [F, F, number[]][] = [
      [(x) => x ** 4 / 4, (x) => x ** 3, xs], [(x) => 5 ** x / Math.log(5), (x) => 5 ** x, xs], [(x) => -Math.cos(x), Math.sin, xs],
      [Math.sin, Math.cos, xs], [Math.tan, (x) => 1 / Math.cos(x) ** 2, [0.3, 1]], [(x) => -1 / Math.tan(x), (x) => 1 / Math.sin(x) ** 2, [0.5, 2]],
      [Math.atan, (x) => 1 / (1 + x * x), xs], [Math.asin, (x) => 1 / Math.sqrt(1 - x * x), [-0.4, 0.6]],
      [(x) => Math.atan(x / a) / a, (x) => 1 / (x * x + a * a), xs], [(x) => Math.asin(x / a), (x) => 1 / Math.sqrt(a * a - x * x), [-1, 0.5, 1.5]],
      [(x) => Math.log(Math.abs((x - a) / (x + a))) / (2 * a), (x) => 1 / (x * x - a * a), [0.5, 3, -5]],
      [(x) => Math.log(Math.abs(x + Math.sqrt(x * x + a * a))), (x) => 1 / Math.sqrt(x * x + a * a), [-1, 2]],
      [(x) => Math.log(Math.abs(x + Math.sqrt(x * x - a * a))), (x) => 1 / Math.sqrt(x * x - a * a), [2.5, 4]],
      [(x) => Math.log(Math.abs(x)), (x) => 1 / x, [-2, 0.5]],
      [(x) => Math.sin(3 * x + 1) / 3, (x) => Math.cos(3 * x + 1), xs],
    ];
    for (const [Fa, f, pts] of T) isAntiderivative(Fa, f, pts);
  });
});

describe('integration-methods', () => {
  const xs = [0.4, 1.1, 2.3];
  it('substitution and parts', () => {
    isAntiderivative((x) => Math.sin(x * x), (x) => 2 * x * Math.cos(x * x), xs);
    isAntiderivative((x) => -Math.log(Math.abs(Math.cos(x))), Math.tan, [0.3, 1, 2]);
    isAntiderivative((x) => (x - 1) * Math.exp(x), (x) => x * Math.exp(x), xs);
    isAntiderivative((x) => x * Math.log(x) - x, Math.log, xs);
    engineDerivative('(x-1) e^x', 1, (x) => x * Math.exp(x), xs);
    engineDerivative('x ln(x) - x', 1, Math.log, xs);
    engineDerivative('ln(abs((x-2)/(x-1)))', 1, (x) => 1 / (x * x - 3 * x + 2), [2.5, 4]);
  });
  it('partial fractions', () => {
    for (const x of [0, 3, 5.5, -2]) expect(1 / ((x - 1) * (x - 2))).toBeCloseTo(-1 / (x - 1) + 1 / (x - 2), 12);
    isAntiderivative((x) => Math.log(Math.abs((x - 2) / (x - 1))), (x) => 1 / (x * x - 3 * x + 2), [0.5, 1.5, 3, 5]);
  });
});

describe('definite-integral', () => {
  it('Simpson agrees with Newton–Leibniz', () => {
    expect(simpson((x) => x * x, 0, 2)).toBeCloseTo(8 / 3, 10);
    expect(simpson((x) => x - x * x, 0, 1)).toBeCloseTo(1 / 6, 10);
    expect(simpson(Math.sin, 0, Math.PI)).toBeCloseTo(2, 10);
    expect(simpson((x) => 2 * x * Math.exp(x * x), 0, 1)).toBeCloseTo(Math.E - 1, 9);
    expect(simpson((x) => x ** 3, -1, 1)).toBeCloseTo(0, 12);
    expect(simpson((x) => Math.abs(x ** 3), -1, 1)).toBeCloseTo(0.5, 9);
    for (const x of [0.2, 0.5, 0.9]) expect(x).toBeGreaterThan(x * x);
  });
});
