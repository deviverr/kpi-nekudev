import { describe, it, expect } from 'vitest';
import { parse } from 'mathjs';
import { parseExpr, evaluate } from '../../src/tools/calculus/ast';
import { limit, niceTex, parsePoint, numericLimit } from '../../src/tools/calculus/limit';

const P = (s: string) => parseExpr(s, parse as never);
const pt = (s: string) => parsePoint(s, (t) => evaluate(P(t), 0));
const I = Infinity;

// [expr, point, expected value (number or ±Infinity), expected LaTeX of the value (optional)]
const CASES: [string, string, number, string?][] = [
  ['sin(x)/x', '0', 1, '1'],
  ['(1+1/x)^x', 'inf', Math.E, 'e'],
  ['(x^2-1)/(x-1)', '1', 2, '2'],
  ['(1-cos(x))/x^2', '0', 0.5, '\\frac{1}{2}'],
  ['tg(3x)/x', '0', 3],
  ['sin(5x)/sin(2x)', '0', 2.5, '\\frac{5}{2}'],
  ['(e^x - 1)/x', '0', 1],
  ['ln(1+x)/x', '0', 1],
  ['(1+x)^(1/x)', '0', Math.E, 'e'],
  ['(1+2/x)^x', 'inf', Math.exp(2), 'e^{2}'],
  ['(3x^2 + 2x)/(5x^2 - 1)', 'inf', 0.6, '\\frac{3}{5}'],
  ['(x^3 + 1)/(x^2 + 4)', 'inf', I],
  ['(2x + 1)/(x^2 + 1)', 'inf', 0],
  ['(x^3 + 1)/(x^2 + 4)', '-inf', -I],
  ['x ln(x)', '0', 0],
  ['ln(x)/x', 'inf', 0],
  ['e^x/x^3', 'inf', I],
  ['(x - sin(x))/x^3', '0', 1 / 6, '\\frac{1}{6}'],
  ['(2^x - 1)/x', '0', Math.LN2, '\\ln 2'],
  ['sqrt(x^2 + x) - x', 'inf', 0.5],
  ['1/x - 1/sin(x)', '0', 0],
  ['x^x', '0', 1],
  ['arctg(x)', 'inf', Math.PI / 2, '\\frac{\\pi}{2}'],
  ['(x^2 - 4)/(x^2 - 3x + 2)', '2', 4],
  ['arcsin(3x)/x', '0', 3],
  ['(sqrt(x+1) - 1)/x', '0', 0.5],
  ['(x^2 + 3x)/(x + 1)', '2', 10 / 3],
  ['1/x^2', '0', I],
  ['(1 - 1/x)^(2x)', 'inf', Math.exp(-2)],
  ['sqrt(4x^2 + 1)/(x + 3)', 'inf', 2],
];

describe('limits', () => {
  it(`${CASES.length} classic limits: symbolic answer, LaTeX and numeric agreement`, () => {
    expect(CASES.length).toBeGreaterThanOrEqual(20);
    for (const [s, p, want, tex] of CASES) {
      const r = limit(P(s), pt(p), 'uk');
      expect(r.value, `${s} @ ${p}: ${JSON.stringify(r.steps.map((x) => x.text ?? x.tex))}`).not.toBeNull();
      const v = r.value!;
      if (Number.isFinite(want)) {
        expect(v.t, s).toBe('fin');
        if (v.t === 'fin') expect(v.v, s).toBeCloseTo(want, 9);
      } else {
        expect(v.t, s).toBe('inf');
        if (v.t === 'inf') expect(v.s, s).toBe(Math.sign(want));
      }
      expect(r.agree, `${s} numeric ${JSON.stringify(r.numeric)}`).toBe(true);
      if (tex) expect(r.answerTex.endsWith(`= ${tex}`), `${s}: ${r.answerTex}`).toBe(true);
    }
  });

  it('names the methods used', () => {
    const t = (s: string, p: string) => limit(P(s), pt(p), 'uk').steps.map((x) => `${x.text ?? ''} ${x.tex ?? ''}`).join('\n');
    expect(t('sin(x)/x', '0')).toContain('перша чудова границя');
    expect(t('(1+1/x)^x', 'inf')).toContain('другої чудової границі');
    expect(t('(x^2-1)/(x-1)', '1')).toContain('скорочуємо на (x - 1)');
    expect(t('ln(x)/x', 'inf')).toContain('Лопіталя');
    expect(t('(x^2-1)/(x-1)', '1')).toContain('\\frac{0}{0}');
    expect(t('(3x^2 + 2x)/(5x^2 - 1)', 'inf')).toContain('найвищий степінь');
    expect(t('e^x/x^3', 'inf')).toContain('(3-й раз)');
  });

  it('is honest when it cannot do it', () => {
    const r = limit(P('sin(x)'), Infinity, 'uk');
    expect(r.value).toBeNull();
    expect(r.steps.some((s) => s.text?.includes('лише числова оцінка'))).toBe(true);
    expect(r.numeric.kind).toBe('none');
    const osc = limit(P('sin(1/x)'), 0, 'en');
    expect(osc.value).toBeNull();
  });

  it('two-sided infinite limit of 1/x at 0', () => {
    const r = limit(P('1/x'), 0, 'uk');
    expect(r.value).toEqual({ t: 'inf', s: 0 });
    expect(r.numeric.kind).toBe('inf');
    expect(r.numeric.s).toBe(0);
  });

  it('numeric estimates and helpers', () => {
    expect(numericLimit(P('sin(x)/x'), 0).v).toBeCloseTo(1, 6);
    expect(numericLimit(P('ln(x)'), 0).kind).toBe('inf');
    expect(numericLimit(P('abs(x)/x'), 0).kind).toBe('none');
    expect(niceTex(Math.PI / 4)).toBe('\\frac{\\pi}{4}');
    expect(niceTex(-1.5)).toBe('-\\frac{3}{2}');
    expect(niceTex(Math.sqrt(2) / 2)).toBe('\\frac{\\sqrt{2}}{2}');
    expect(pt('-∞')).toBe(-Infinity);
    expect(pt('pi/2')).toBeCloseTo(Math.PI / 2, 12);
  });
});
