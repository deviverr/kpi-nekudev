import { describe, it, expect } from 'vitest';
import { parse } from 'mathjs';
import { parseExpr, evaluate, toTex, simp, preprocess, poly, type E } from '../../src/tools/calculus/ast';
import { derivative, nthDerivative, primeTex } from '../../src/tools/calculus/diff';

const P = (s: string) => parseExpr(s, parse as never);
const fd = (e: E, x: number, h = 1e-5) => (evaluate(e, x + h) - evaluate(e, x - h)) / (2 * h);

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// [expression, interval where it is smooth]
const CASES: [string, number, number][] = [
  ['5', 0, 1], ['x', -2, 2], ['3x^2 - 2x + 1', -3, 3], ['x^5', -2, 2], ['x^(-2)', 0.5, 3], ['sqrt(x)', 0.2, 4], ['x^(2/3)', 0.2, 4],
  ['1/x', 0.3, 3], ['sin(x)', -3, 3], ['cos(x)', -3, 3], ['tg(x)', -1.2, 1.2], ['ctg(x)', 0.2, 2.9], ['arcsin(x)', -0.9, 0.9],
  ['arccos(x)', -0.9, 0.9], ['arctg(x)', -3, 3], ['arcctg(x)', -3, 3], ['e^x', -2, 2], ['exp(2x)', -1, 1], ['2^x', -2, 2], ['ln(x)', 0.2, 5],
  ['log_2(x)', 0.2, 5], ['lg x', 0.2, 5], ['x^2 sin(x)', -3, 3], ['x e^x', -2, 2], ['sin(x)/x', 0.3, 3], ['(x^2+1)/(x-1)', 1.2, 4],
  ['sin(x^2)', -2, 2], ['cos(3x+1)', -2, 2], ['sin^2(x)', -3, 3], ['ln(sin(x))', 0.2, 2.9], ['sqrt(1 - x^2)', -0.9, 0.9],
  ['e^(-x^2)', -2, 2], ['x^x', 0.3, 3], ['(sin x)^x', 0.3, 2.5], ['x^sin(x)', 0.3, 3], ['arctg(1/x)', 0.3, 3], ['ln(x^2 + 1)', -3, 3],
  ['tg(x)^3', -1, 1], ['(2x+1)^10', -1, 0.5], ['x ln(x) - x', 0.2, 4], ['e^x sin(x) cos(x)', -2, 2], ['3^(2x)', -1, 1],
  ['arcsin(2x)', -0.4, 0.4], ['1/(1+e^(-x))', -3, 3], ['sqrt(x) + 1/sqrt(x)', 0.3, 4], ['sh(x) + ch(x)', -2, 2],
  ['ln(ln(x))', 1.5, 5], ['log_x(2)', 1.5, 5], ['-x^3', -2, 2], ['(x-1)/(x+1)', 0, 3], ['abs(x)', 0.5, 3], ['x/sqrt(x^2+1)', -3, 3],
];

describe('derivative engine', () => {
  it(`matches finite differences on ${CASES.length} expressions at random points`, () => {
    expect(CASES.length).toBeGreaterThanOrEqual(40);
    for (const [s, lo, hi] of CASES) {
      const e = P(s);
      const d = derivative(e).result;
      for (let k = 0; k < 4; k++) {
        const x = lo + (hi - lo) * rnd();
        const num = fd(e, x), sym = evaluate(d, x);
        expect(Number.isFinite(sym), `${s} at ${x}: ${toTex(d)}`).toBe(true);
        expect(Math.abs(sym - num), `${s} at ${x}: d=${toTex(d)} sym=${sym} num=${num}`).toBeLessThan(1e-4 * Math.max(1, Math.abs(num)));
      }
    }
  });

  it('names the rules and uses Ukrainian notation', () => {
    const r = derivative(P('x^2 sin(x)'));
    expect(r.steps[0]!.rules).toEqual(['product']);
    expect(toTex(r.result)).toBe('2x\\sin x + x^{2}\\cos x');
    const t = derivative(P('tg(x^2)'));
    expect(t.steps[0]!.rules).toEqual(['table', 'chain']);
    expect(t.steps[0]!.tex).toContain('\\cos^{2}');
    expect(toTex(P('arctg(x) + ctg(x) + ln(x)'))).toBe('\\operatorname{arctg} x + \\operatorname{ctg} x + \\ln x');
    expect(derivative(P('x^x')).steps[0]!.rules).toEqual(['logdiff']);
    expect(derivative(P('7')).steps[0]!.rules).toEqual(['const']);
  });

  it('hand-checked results', () => {
    const d = (s: string) => toTex(derivative(P(s)).result);
    expect(d('x^3')).toBe('3x^{2}');
    expect(d('3x^2 - 2x + 1')).toBe('6x - 2');
    expect(d('sin(x)')).toBe('\\cos x');
    expect(d('cos(x)')).toBe('-\\sin x');
    expect(d('e^x')).toBe('e^{x}');
    expect(d('ln(x)')).toBe('\\frac{1}{x}');
    expect(d('sqrt(x)')).toBe('\\frac{1}{2\\sqrt{x}}');
    expect(d('arctg(x)')).toBe('\\frac{1}{x^{2} + 1}');
    expect(d('arcsin(2x)')).toBe('\\frac{2}{\\sqrt{1 - 4x^{2}}}');
  });

  it('higher-order derivatives', () => {
    const r = nthDerivative(P('x^4'), 4);
    expect(r.map((x) => toTex(x.result))).toEqual(['4x^{3}', '12x^{2}', '24x', '24']);
    const s = nthDerivative(P('sin(x)'), 4);
    expect(toTex(s[3]!.result)).toBe('\\sin x');
    const e = nthDerivative(P('x e^x'), 3);
    for (const x of [-1, 0.3, 1.7]) expect(evaluate(e[2]!.result, x)).toBeCloseTo((x + 3) * Math.exp(x), 8);
    expect(primeTex(2)).toBe("y''");
    expect(primeTex(5)).toBe('y^{(5)}');
  });
});

describe('simplification and parsing sanity', () => {
  const S = (s: string) => toTex(simp(P(s)));
  it('folds constants and neutral elements', () => {
    expect(S('0 + x*1')).toBe('x');
    expect(S('x*x')).toBe('x^{2}');
    expect(S('x^2 * x^3')).toBe('x^{5}');
    expect(S('2*3*x')).toBe('6x');
    expect(S('x - x')).toBe('0');
    expect(S('6x/3')).toBe('2x');
    expect(S('x^1 + 0')).toBe('x');
    expect(S('-(-x)')).toBe('x');
    expect(S('2x + 3x')).toBe('5x');
    expect(S('ln(e^x)')).toBe('x');
    expect(S('x^3/x')).toBe('x^{2}');
  });
  it('simplification preserves values', () => {
    for (const s of ['(x+1)^2/(x+1)', '2*x*sin(x)/x', 'x^(1/2)*x^(1/2)', '(x^2-1)*3/6', '1/(1/x)', '-x*-x', 'e^x*e^x']) {
      const a = P(s), b = simp(a);
      for (const x of [0.37, 1.9, 2.6]) expect(evaluate(b, x)).toBeCloseTo(evaluate(a, x), 10);
    }
  });
  it('understands Ukrainian function names and loose input', () => {
    expect(preprocess('tg x + ctg x + arctg x + arcctg x')).toBe('tan(x) + cot(x) + atan(x) + acot(x)');
    expect(evaluate(P('sin^2 x + cos^2 x'), 0.7)).toBeCloseTo(1, 12);
    expect(evaluate(P('log_2(8)'), 0)).toBeCloseTo(3, 12);
    expect(evaluate(P('2x·3'), 1)).toBe(6);
    expect(evaluate(P('√x'), 9)).toBe(3);
    expect(() => P('foo(x)')).toThrow();
  });
  it('extracts polynomials', () => {
    expect(poly(P('(x+1)^2'))).toEqual([1, 2, 1]);
    expect(poly(P('3x^3 - x/2'))).toEqual([0, -0.5, 0, 3]);
    expect(poly(P('sin(x)'))).toBeNull();
  });
});
