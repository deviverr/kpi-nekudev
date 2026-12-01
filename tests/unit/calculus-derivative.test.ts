import { describe, it, expect } from 'vitest';
import { parse } from 'mathjs';
import { parseExpr, evaluate, toTex, simp, preprocess, poly, friendlyError, type E } from '../../src/tools/calculus/ast';
import { simplifyFinal } from '../../src/tools/calculus/simplify';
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
  // review cases and more simplification targets
  ['x/(x^2+1)^3', -3, 3], ['e^(2x) cos(3x)', -2, 2], ['tg^2 x', -1.2, 1.2], ['ln(cos x)', -1.3, 1.3], ['|x|', -3, -0.2], ['|x^2 - 4|', -1.5, 1.5],
  ['cbrt(x)', -3, -0.2], ['root(x, 5)', -3, -0.2], ['x^(1/3)', -3, -0.3], ['sqrt(x) + 1/sqrt(x)', 0.3, 4], ['sqrt(1 - x^2)', -0.9, 0.9],
  ['(x^2 - 1)/(x^2 + 1)', -3, 3], ['x^2/(x+1)', 0, 3], ['e^(-x) sin(2x)', -2, 2], ['(x+1)^2 (x-2)^3', -2, 2], ['1/(x^2 - 1)^2', 1.2, 3],
  ['x^3 ln(x)', 0.3, 3], ['(x-1) e^x', -2, 2], ['ln((1+x)/(1-x))', -0.8, 0.8], ['sin(x) cos(x)', -3, 3], ['x sqrt(x^2 + 1)', -2, 2],
];

describe('derivative engine', () => {
  it(`matches finite differences on ${CASES.length} expressions at random points`, () => {
    expect(CASES.length).toBeGreaterThanOrEqual(40);
    for (const [s, lo, hi] of CASES) {
      const e = P(s);
      const r = derivative(e);
      for (const d of [r.result, r.simplified]) {
        for (let k = 0; k < 4; k++) {
          const x = lo + (hi - lo) * rnd();
          const num = fd(e, x), sym = evaluate(d, x);
          expect(Number.isFinite(sym), `${s} at ${x}: ${toTex(d)}`).toBe(true);
          expect(Math.abs(sym - num), `${s} at ${x}: d=${toTex(d)} sym=${sym} num=${num}`).toBeLessThan(1e-4 * Math.max(1, Math.abs(num)));
        }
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

describe('final simplification («Спрощено»)', () => {
  const S1 = (s: string, n = 1) => toTex(nthDerivative(P(s), n)[n - 1]!.simplified);
  it('cancels common factors and collects like terms (hand-checked)', () => {
    expect(S1('x/(x^2+1)^3')).toBe('\\frac{1 - 5x^{2}}{\\left(x^{2} + 1\\right)^{4}}');
    expect(S1('x/(x^2+1)^3', 2)).toBe('\\frac{30x^{3} - 18x}{\\left(x^{2} + 1\\right)^{5}}');
    expect(S1('e^(2x) cos(3x)', 2)).toBe('e^{2x}\\left(-5\\cos 3x - 12\\sin 3x\\right)');
    expect(S1('e^(2x) cos(3x)')).toBe('e^{2x}\\left(2\\cos 3x - 3\\sin 3x\\right)');
    expect(S1('arctg(1/x)')).toBe('-\\frac{1}{x^{2} + 1}');
    expect(S1('ln(sin x)')).toBe('\\operatorname{ctg} x');
    expect(S1('ln(cos x)')).toBe('-\\operatorname{tg} x');
    expect(S1('x e^x', 2)).toBe('e^{x}\\left(x + 2\\right)');
    expect(S1('(x-1) e^x')).toBe('xe^{x}');
    expect(S1('sqrt(1 - x^2)', 2)).toBe('-\\frac{1}{\\left(1 - x^{2}\\right)^{\\frac{3}{2}}}');
    expect(S1('sqrt(x) + 1/sqrt(x)')).toBe('\\frac{x - 1}{2x\\sqrt{x}}');
    expect(S1('e^(-x^2)', 2)).toBe('e^{-x^{2}}\\left(4x^{2} - 2\\right)');
  });
  it('keeps already simple results and never changes values', () => {
    expect(S1('x^2 sin(x)')).toBe('2x\\sin x + x^{2}\\cos x');
    expect(S1('x^3')).toBe('3x^{2}');
    expect(S1('(x^2+1)/(x-1)')).toBe('\\frac{x^{2} - 2x - 1}{\\left(x - 1\\right)^{2}}');
    for (const [s, lo, hi] of CASES) {
      const r = nthDerivative(P(s), 2);
      for (const k of [0, 1]) {
        const a = r[k]!.result, b = simplifyFinal(a);
        for (let i = 0; i < 3; i++) {
          const x = lo + (hi - lo) * rnd(), ya = evaluate(a, x);
          if (Number.isFinite(ya)) expect(evaluate(b, x), `${s} (${k + 1}) at ${x}: ${toTex(a)} vs ${toTex(b)}`).toBeCloseTo(ya, 6);
        }
      }
    }
  });
  it('second derivatives computed from the simplified first one match finite differences', () => {
    for (const [s, lo, hi] of CASES) {
      const e = P(s), d2 = nthDerivative(e, 2)[1]!.simplified;
      const f2 = (x: number, h = 1e-4) => (evaluate(e, x + h) - 2 * evaluate(e, x) + evaluate(e, x - h)) / (h * h);
      for (let i = 0; i < 2; i++) {
        const x = lo + (hi - lo) * (0.1 + 0.8 * rnd());
        const want = f2(x), got = evaluate(d2, x);
        if (Number.isFinite(want) && Math.abs(want) < 1e4) expect(Math.abs(got - want), `${s}'' at ${x}: ${toTex(d2)}`).toBeLessThan(2e-3 * Math.max(1, Math.abs(want)));
      }
    }
  });
});

describe('parser: |x|, roots, friendly errors', () => {
  it('reads |x| and nested bars', () => {
    expect(preprocess('|x|')).toBe('abs(x)');
    expect(preprocess('||x| - 1|')).toBe('abs(abs(x) - 1)');
    expect(preprocess('2|x - 1| + |x|')).toBe('2abs(x - 1) + abs(x)');
    expect(evaluate(P('||x| - 1|'), -3)).toBe(2);
    expect(toTex(derivative(P('|x|')).result)).toBe('\\frac{x}{\\left|x\\right|}');
  });
  it('real odd roots of negative numbers', () => {
    expect(evaluate(P('x^(1/3)'), -8)).toBeCloseTo(-2, 12);
    expect(evaluate(P('cbrt(x)'), -27)).toBeCloseTo(-3, 12);
    expect(evaluate(P('root(x, 5)'), -32)).toBeCloseTo(-2, 12);
    expect(evaluate(P('x^(3/5)'), -32)).toBeCloseTo(-8, 12);
    expect(evaluate(P('x^(2/3)'), -8)).toBeCloseTo(4, 12);
    expect(Number.isNaN(evaluate(P('sqrt(x)'), -4))).toBe(true);
    expect(toTex(P('cbrt(x)'))).toBe('\\sqrt[3]{x}');
  });
  it('translates parser errors (uk/en) instead of raw mathjs messages', () => {
    const err = (s: string, lang: 'uk' | 'en' = 'uk') => { try { P(s); return ''; } catch (e) { return friendlyError(e, s, lang); } };
    expect(err('x^^2')).toBe('Пропущено число або змінну: можливо, два знаки операції поспіль (x^^2) або порожні дужки. (позиція 3)');
    expect(err('sin(x')).toBe('Не вистачає закривної дужки «)» (або є зайва відкривна).');
    expect(err('|x')).toBe('Модуль |…| не закрито: потрібна парна кількість рисок «|».');
    expect(err('x +')).toBe('Вираз обірвано: після знака операції чогось не вистачає.');
    expect(err('foo(x)')).toBe('Невідома функція «foo». Список функцій — у підказці під полем.');
    expect(err('sinx')).toBe('Невідоме ім’я «sinx». Можливо, ви мали на увазі «sin x» або «sin(x)»?');
    expect(err('')).toBe('Введіть вираз.');
    expect(err('x^^2', 'en')).toMatch(/^A number or variable is missing/);
    expect(err('sin(x', 'en')).toBe('A closing parenthesis “)” is missing (or there is an extra opening one).');
    for (const s of ['x^^2', 'sin(x', '(', '2*', 'x)', '#', 'foo(x)', 'xy+']) expect(err(s)).not.toMatch(/expected|char|Unexpected|Undefined/);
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

describe('ln|u| and other function|…| input (review 2)', () => {
  it('a function name followed by |…| parses as f(|…|)', () => {
    expect(preprocess('ln|x|')).toBe('ln(abs(x))');
    expect(preprocess('ln|x-1|')).toBe('ln(abs(x-1))');
    expect(preprocess('sin|x|')).toBe('sin(abs(x))');
    expect(preprocess('ln |x+1| - 3tg(x)')).toBe('ln(abs(x+1)) - 3tan(x)');
    expect(preprocess('|ln|x||')).toBe('abs(ln(abs(x)))');
    expect(preprocess('x|x|')).toBe('x abs(x)');
    expect(preprocess('||x| - 1|')).toBe('abs(abs(x) - 1)');
    expect(toTex(P('ln|x|'))).toBe('\\ln\\left|x\\right|');
    for (const x of [-2.5, -0.3, 0.7, 4]) {
      expect(evaluate(P('ln|x-1|'), x)).toBeCloseTo(Math.log(Math.abs(x - 1)), 12);
      expect(evaluate(P('sin|x|'), x)).toBeCloseTo(Math.sin(Math.abs(x)), 12);
    }
  });
  it('(ln|x|)\' = 1/x, (ln|x − 1|)\' = 1/(x − 1), (ln|(x−2)/(x−1)|)\' = 1/((x−2)(x−1))', () => {
    const cases: [string, string, (x: number) => number][] = [
      ['ln|x|', '\\frac{1}{x}', (x) => 1 / x],
      ['ln(abs(x))', '\\frac{1}{x}', (x) => 1 / x],
      ['ln|x-1|', '\\frac{1}{x - 1}', (x) => 1 / (x - 1)],
      ['ln(abs((x-2)/(x-1)))', '\\frac{1}{\\left(x - 2\\right)\\left(x - 1\\right)}', (x) => 1 / ((x - 2) * (x - 1))],
      ['ln|(x-2)/(x-1)|', '\\frac{1}{\\left(x - 2\\right)\\left(x - 1\\right)}', (x) => 1 / ((x - 2) * (x - 1))],
    ];
    for (const [s, tex, f] of cases) {
      const e = P(s), d = derivative(e);
      expect(toTex(d.simplified), s).toBe(tex);
      for (const x of [-3.3, -0.6, 0.4, 1.6, 2.7, 5.1]) {
        expect(evaluate(d.simplified, x), `${s} @ ${x}`).toBeCloseTo(f(x), 8);
        expect(evaluate(d.simplified, x), `${s} numeric @ ${x}`).toBeCloseTo(fd(e, x), 5);
      }
    }
    const d = derivative(P('ln|(x-2)/(x-1)|'));
    expect(d.steps[0]!.rules).toEqual(['logprop']);
  });
  it('|u|² = u² and x/|x|² = 1/x', () => {
    expect(toTex(simp(P('abs(x)^2')))).toBe('x^{2}');
    expect(toTex(simp(P('x/abs(x)^2')))).toBe('\\frac{1}{x}');
    expect(toTex(simp(P('abs(x-1)^4')))).toBe('\\left(x - 1\\right)^{4}');
    expect(toTex(simp(P('abs(x)^3')))).toBe('\\left|x\\right|^{3}');
  });
  it('unknown functions get a Ukrainian message, also from mathjs', () => {
    expect(friendlyError(new Error('Undefined function foo'), 'foo(t)', 'uk', 't')).toBe('Невідома функція «foo». Список функцій — у підказці під полем.');
    expect(friendlyError(new Error('Undefined symbol y'), 'y', 'uk', 't')).toBe('Невідома змінна «y». Змінна — t, сталі — pi та e.');
  });
});

describe('input checks and whole-solution export (review 3)', () => {
  it('1/0 is a division-by-zero error; letters other than x, e, pi are rejected', async () => {
    const { checkInput, foreignSymbols } = await import('../../src/tools/calculus/ast');
    expect(checkInput(P('1/0'), 'uk')).toContain('Ділення на нуль');
    expect(checkInput(P('x/(2-2)'), 'en')).toContain('Division by zero');
    expect(checkInput(P('0^(-1)'), 'uk')).toContain('Ділення на нуль');
    expect(checkInput(P('x^2+y'), 'uk')).toBe('За якою змінною диференціювати? Знайдено «y». Змінна тут лише x, сталі — e та pi.');
    expect(checkInput(P('a x + b'), 'uk', 'limit')).toBe('Невідома змінна «a», «b». Змінна — x, сталі — pi та e.');
    expect(checkInput(P('e^x + pi x + 1/x'), 'uk')).toBeNull();
    expect(checkInput(P('sin(t)'), 'uk', 'derivative', ['t'])).toBeNull();
    expect(foreignSymbols(P('t^2 + x'), ['t'])).toEqual(['x']);
  });
  it('derivativeSolution has every rule step and ends with the answer', async () => {
    const { derivativeSolution } = await import('../../src/tools/calculus/diff');
    const { solutionTex } = await import('../../src/tools/calculus/mathml');
    const e = P('e^(2x)/(x^2+1)');
    const rs = nthDerivative(e, 1);
    const sol = derivativeSolution(e, rs, 'uk');
    expect(sol[0]!.tex).toBe(`y' = \\left(${toTex(e)}\\right)'`);
    expect(sol.length).toBe(rs[0]!.steps.length + 2);
    expect(sol.some((s) => s.text?.startsWith('похідна частки'))).toBe(true);
    expect(sol.at(-1)).toEqual({ text: 'Відповідь:', tex: `y' = ${toTex(rs[0]!.simplified)}` });
    const tex = solutionTex(sol);
    expect(tex).toContain('похідна частки');
    expect(tex.split('\\[').length - 1).toBe(sol.filter((s) => s.tex).length);
    const two = derivativeSolution(P('x^3'), nthDerivative(P('x^3'), 2), 'en');
    expect(two[0]).toEqual({ text: 'Derivative of order 1' });
    expect(two.at(-1)!.tex).toBe("y'' = 6x");
  });
});
