import { describe, it, expect } from 'vitest';
import { parse } from 'mathjs';
import { parseExpr, evaluate } from '../../src/tools/calculus/ast';
import { limit, limitInf, isUnsignedInf, niceTex, parsePoint, numericLimit, fmtNum, numTex, LIMIT_STRINGS } from '../../src/tools/calculus/limit';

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
    expect(t('(x^2-1)/(x-1)', '1')).toContain('скорочуємо на $(x - 1) \\ne 0$');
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

  it('two-sided limit of 1/x at 0 does not exist: one-sided limits −∞ and +∞ (KPI notation a − 0, a + 0)', () => {
    const r = limit(P('1/x'), 0, 'uk');
    expect(r.value).toBeNull();
    expect(r.dne).toBe(true);
    expect(r.sides).toEqual({ left: { t: 'inf', s: -1 }, right: { t: 'inf', s: 1 } });
    expect(r.answerTex).toBe('\\lim_{x \\to 0 - 0} \\frac{1}{x} = -\\infty,\\quad \\lim_{x \\to 0 + 0} \\frac{1}{x} = +\\infty');
    expect(r.steps.at(-1)!.text).toContain('не існує');
    expect(r.numeric.kind).toBe('inf');
    expect(r.numeric.s).toBe(0);
  });

  it('one-sided limits: side selector, |x| opened by sign, domain forces the side', () => {
    const side = (s: string, p: number, sd: -1 | 0 | 1) => limit(P(s), p, 'uk', sd);
    expect(side('1/x', 0, 1).value).toEqual({ t: 'inf', s: 1 });
    expect(side('1/x', 0, -1).value).toEqual({ t: 'inf', s: -1 });
    expect(side('1/x', 0, -1).answerTex).toBe('\\lim_{x \\to 0 - 0} \\frac{1}{x} = -\\infty');
    expect(side('1/(x-1)', 1, -1).value).toEqual({ t: 'inf', s: -1 });
    expect(side('1/(x-1)', 1, 1).value).toEqual({ t: 'inf', s: 1 });
    const l = side('x/abs(x)', 0, -1), r = side('|x|/x', 0, 1);
    expect(l.value).toMatchObject({ t: 'fin', v: -1 });
    expect(r.value).toMatchObject({ t: 'fin', v: 1 });
    const two = side('x/|x|', 0, 0);
    expect(two.dne).toBe(true);
    expect(two.sides!.left).toMatchObject({ t: 'fin', v: -1 });
    expect(two.sides!.right).toMatchObject({ t: 'fin', v: 1 });
    const e = side('e^(1/x)', 0, 0);
    expect(e.dne).toBe(true);
    expect(e.sides!.left).toMatchObject({ t: 'fin', v: 0 });
    expect(e.sides!.right).toEqual({ t: 'inf', s: 1 });
    // x ln x is defined only for x > 0: the answer is the right-hand limit and says so
    const xl = side('x ln(x)', 0, 0);
    expect(xl.side).toBe(1);
    expect(xl.steps[0]!.text).toContain('лише праворуч');
    expect(xl.answerTex).toBe('\\lim_{x \\to 0 + 0} x\\ln x = 0');
    expect(xl.estimateTex.endsWith('\\approx 0')).toBe(true);
    expect(side('sqrt(x)', 0, 0).side).toBe(1);
    // equal one-sided limits: the limit exists
    expect(side('1/x^2', 0, 0).value).toEqual({ t: 'inf', s: 1 });
    expect(side('abs(x)', 0, 0).value).toMatchObject({ t: 'fin', v: 0 });
  });

  it('bounded function times an infinitesimal (or over an infinitely large one)', () => {
    const r = limit(P('sin(x)/x'), Infinity, 'uk');
    expect(r.value).toMatchObject({ t: 'fin', v: 0 });
    expect(r.answerTex).toBe('\\lim_{x \\to +\\infty} \\frac{\\sin x}{x} = 0');
    expect(r.steps[0]!.text).toContain('обмежена');
    expect(r.agree).toBe(true);
    expect(limit(P('cos(x)/x^2'), -Infinity, 'en').value).toMatchObject({ t: 'fin', v: 0 });
    expect(limit(P('x sin(1/x)'), 0, 'uk').value).toMatchObject({ t: 'fin', v: 0 });
    expect(limit(P('(sin(x) + 2cos(x))/sqrt(x)'), Infinity, 'uk').value).toMatchObject({ t: 'fin', v: 0 });
    expect(limit(P('x + sin(x)'), Infinity, 'uk').value).toEqual({ t: 'inf', s: 1 });
    expect(limit(P('arctg(x)/x'), Infinity, 'uk').value).toMatchObject({ t: 'fin', v: 0 });
  });

  it('never shows a wrong answer: failures give only a properly formatted estimate', () => {
    const r = limit(P('sin(x)'), Infinity, 'uk');
    expect(r.answerTex).toBe('');
    expect(r.steps.some((s) => s.text === 'Не вдалося знайти границю символьно. Нижче — лише числова оцінка.')).toBe(true);
    const en = limit(P('sin(x)'), Infinity, 'en');
    expect(en.steps.some((s) => s.text?.startsWith('Could not find the limit symbolically'))).toBe(true);
    for (const L of Object.values(LIMIT_STRINGS)) {
      const all = Object.values(L).map((v) => (typeof v === 'function' ? (v as (...a: string[]) => string)('a', 'b', 'c') : v)).join(' ');
      expect(all).not.toMatch(/рушій|engine/);
      expect(all).not.toMatch(/\^\(|lim \(/); // formulas are KaTeX ($…$), not ASCII
    }
    expect(fmtNum(-1e-5)).toBe('−1.0000 × 10⁻⁵');
    expect(fmtNum(2.5e7)).toBe('2.5000 × 10⁷');
    expect(fmtNum(-0.25)).toBe('−0.25');
    expect(numTex(-3.49994e-7)).toBe('-3.5 \\cdot 10^{-7}');
    expect(numTex(-3.49994e-7, true)).toBe('0');
    expect(numTex(0.333333333)).toBe('0.333333');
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

describe('1^∞ with rational bases (review 2)', () => {
  // hand-checked: lim v(u − 1) by the highest power of x, answer e^{that}
  const ONE_INF: [string, number, string][] = [
    ['((2x+3)/(2x+1))^(x+1)', 1, 'e'], // (x+1)·2/(2x+1) → 1
    ['((x+1)/(x-1))^x', 2, 'e^{2}'], // x·2/(x−1) → 2
    ['((x^2+1)/(x^2-2))^(x^2)', 3, 'e^{3}'], // x²·3/(x²−2) → 3
    ['((3x-1)/(3x+2))^(2x)', -2, 'e^{-2}'], // 2x·(−3)/(3x+2) → −2
    ['(x/(x+1))^x', -1, 'e^{-1}'], // x·(−1)/(x+1) → −1
    ['((x+2)/(x+1))^(3x-1)', 3, 'e^{3}'], // (3x−1)/(x+1) → 3
  ];
  it('classifies u^v as 1^∞ (not the ∞/∞ of the base) and finds e^{lim v(u−1)}', () => {
    for (const [s, k, tex] of ONE_INF) {
      const r = limit(P(s), Infinity, 'uk');
      const txt = JSON.stringify(r.steps.map((x) => x.text ?? x.tex));
      expect(r.steps[0]!.tex, s).toContain('\\left[1^{\\infty}\\right]');
      expect(r.steps.some((x) => x.text === LIMIT_STRINGS.uk.oneInf), txt).toBe(true);
      expect(r.value, txt).toMatchObject({ t: 'fin' });
      expect((r.value as { v: number }).v, s).toBeCloseTo(Math.exp(k), 9);
      expect(r.answerTex.endsWith(`= ${tex}`), r.answerTex).toBe(true);
      expect(r.agree, s).toBe(true);
      // unsigned x → ∞: both sides give the same value
      const u = limitInf(P(s), 'uk');
      expect((u.value as { v: number }).v, s).toBeCloseTo(Math.exp(k), 9);
      expect(u.answerTex.startsWith('\\lim_{x \\to \\infty}'), u.answerTex).toBe(true);
    }
  });
  it('the exponent becomes one fraction: (x+1)((2x+3)/(2x+1) − 1) = (2x+2)/(2x+1)', () => {
    const r = limit(P('((2x+3)/(2x+1))^(x+1)'), Infinity, 'uk');
    expect(r.steps.some((x) => x.tex?.includes('e^{\\lim_{x \\to +\\infty} \\frac{2x + 2}{2x + 1}}'))).toBe(true);
    expect(r.steps.some((x) => x.text?.includes('\\frac{\\infty}{\\infty}') && x.tex?.includes('^{x + 1} ='))).toBe(false);
  });
});

describe('x → ∞ means |x| → ∞ (review 2)', () => {
  it('recognises unsigned infinity', () => {
    for (const s of ['inf', ' ∞ ', 'Infinity']) expect(isUnsignedInf(s), s).toBe(true);
    for (const s of ['+inf', '-inf', '−∞', '0', 'pi']) expect(isUnsignedInf(s), s).toBe(false);
  });
  it('different limits at +∞ and −∞: the limit does not exist, both one-sided values are given', () => {
    const a = limitInf(P('arctg(x)'), 'uk');
    expect(a.dne).toBe(true);
    expect(a.value).toBeNull();
    expect(a.sides!.right).toMatchObject({ t: 'fin' });
    expect((a.sides!.right as { v: number }).v).toBeCloseTo(Math.PI / 2, 12);
    expect((a.sides!.left as { v: number }).v).toBeCloseTo(-Math.PI / 2, 12);
    expect(a.answerTex).toBe('\\lim_{x \\to +\\infty} \\operatorname{arctg} x = \\frac{\\pi}{2},\\quad \\lim_{x \\to -\\infty} \\operatorname{arctg} x = -\\frac{\\pi}{2}');
    expect(a.steps.at(-1)!.text).toBe(LIMIT_STRINGS.uk.infDiff);
    expect(a.steps[0]!.text).toBe(LIMIT_STRINGS.uk.unsigned);
    const e = limitInf(P('e^x'), 'en');
    expect(e.dne).toBe(true);
    expect(e.sides!.right).toEqual({ t: 'inf', s: 1 });
    expect(e.sides!.left).toMatchObject({ t: 'fin', v: 0 });
    expect(e.answerTex).toBe('\\lim_{x \\to +\\infty} e^{x} = +\\infty,\\quad \\lim_{x \\to -\\infty} e^{x} = 0');
    const c = limitInf(P('arcctg(x)'), 'uk');
    expect(c.dne).toBe(true);
    expect((c.sides!.left as { v: number }).v).toBeCloseTo(Math.PI, 12);
  });
  it('equal limits exist; +∞ and −∞ together give the unsigned ∞', () => {
    const r = limitInf(P('(3x^2+2x)/(5x^2-1)'), 'uk');
    expect(r.value).toMatchObject({ t: 'fin', v: 0.6 });
    expect(r.answerTex).toBe('\\lim_{x \\to \\infty} \\frac{3x^{2} + 2x}{5x^{2} - 1} = \\frac{3}{5}');
    expect(limitInf(P('sin(x)/x'), 'uk').value).toMatchObject({ t: 'fin', v: 0 });
    expect(limitInf(P('x^2'), 'uk').value).toEqual({ t: 'inf', s: 1 });
    const c = limitInf(P('x^3'), 'uk');
    expect(c.value).toEqual({ t: 'inf', s: 0 });
    expect(c.answerTex).toBe('\\lim_{x \\to \\infty} x^{3} = \\infty');
    expect(c.agree).toBe(true);
  });
  it('a function defined only for x > 0 uses x → +∞', () => {
    const r = limitInf(P('ln(x)/x'), 'uk');
    expect(r.steps[0]!.text).toBe(LIMIT_STRINGS.uk.onlyPlus);
    expect(r.value).toMatchObject({ t: 'fin', v: 0 });
  });
});

describe('every displayed step is consistent with the previous one (review 3)', () => {
  type St = { chain?: { a: number; side: -1 | 0 | 1; es: unknown[]; val?: { t: string; v?: number; s?: number }; link: boolean }; tex?: string };
  /** Numeric limit of an expression near the step's point; null when the table does not settle. */
  const near = (e: unknown, a: number, side: -1 | 0 | 1) => {
    const n = numericLimit(e as never, a, side);
    return n.kind === 'fin' ? { t: 'fin', v: n.v! } : n.kind === 'inf' ? { t: 'inf', s: n.s! } : null;
  };
  const agree = (x: { t: string; v?: number; s?: number } | null, y: { t: string; v?: number; s?: number } | null) =>
    !!x && !!y && x.t === y.t && (x.t === 'fin' ? Math.abs(x.v! - y.v!) <= 5e-3 * Math.max(1, Math.abs(y.v!)) : x.s === y.s || x.s === 0 || y.s === 0);
  const checkSteps = (label: string, steps: St[]) => {
    let prev: unknown = null;
    for (const st of steps) {
      const c = st.chain;
      if (!c) continue;
      const lims = c.es.map((e) => near(e, c.a, c.side));
      if (c.link && prev) expect(agree(near(prev, c.a, c.side), lims[0]!), `${label}: link into ${st.tex}`).toBe(true);
      for (let i = 1; i < lims.length; i++) expect(agree(lims[i - 1]!, lims[i]!), `${label}: inside ${st.tex}`).toBe(true);
      if (c.val) expect(agree(lims.at(-1)!, c.val.t === 'fin' ? { t: 'fin', v: c.val.v } : { t: 'inf', s: c.val.s }), `${label}: value of ${st.tex}`).toBe(true);
      prev = c.es.at(-1);
    }
  };
  const EXTRA: [string, string][] = [['ln(cos(x))/x^2', '0'], ['(x+sin(x))/x', 'inf'], ['(sqrt(x+1)-1)/x', '0'], ['x/(sqrt(x+4)-2)', '0'], ['-sin(x)/x', '0'], ['(cos(x)-1)/x^2', '0']];
  it('checks all classic cases and the review examples', () => {
    for (const [s, p] of [...CASES.map(([a, b]) => [a, b] as [string, string]), ...EXTRA]) {
      const r = limit(P(s), pt(p), 'uk');
      expect(r.steps.filter((x) => (x as St).chain).length, s).toBeGreaterThan(0);
      checkSteps(`${s} @ ${p}`, r.steps as St[]);
    }
  });
  it('ln(cos x)/x² keeps the minus sign through every step: −1/2', () => {
    const r = limit(P('ln(cos(x))/x^2'), 0, 'uk');
    expect(r.value).toMatchObject({ t: 'fin', v: -0.5 });
    const tex = r.steps.map((x) => x.tex ?? '').join('\n');
    expect(tex).not.toMatch(/\\lim_\{x \\to 0\} \\frac\{\\sin x\}\{2x\}/);
    expect(tex).toContain('\\frac{-x}{2x} = -\\frac{1}{2}');
    // no step repeats the same expression twice ('= lim (cos x − 1)/x² = lim (cos x − 1)/x²')
    for (const t of r.steps.map((x) => x.tex ?? '')) { const parts = t.split(' = '); for (let i = 1; i < parts.length; i++) expect(parts[i], t).not.toBe(parts[i - 1]); }
  });
  it('(x + sin x)/x at ∞: no L’Hôpital (lim of f′/g′ does not exist); divides by x and uses the bounded rule', () => {
    for (const r of [limit(P('(x+sin(x))/x'), Infinity, 'uk'), limitInf(P('(x+sin(x))/x'), 'uk')]) {
      expect(r.value).toMatchObject({ t: 'fin', v: 1 });
      const all = r.steps.map((x) => `${x.text ?? ''} ${x.tex ?? ''}`).join('\n');
      expect(all).not.toContain('Правило Лопіталя:');
      expect(all).toContain('Ділимо почленно');
      expect(all).toContain('1 + \\frac{\\sin x}{x}');
      expect(all).toContain('обмежена');
    }
  });
  it('L’Hôpital is never claimed when the limit of the derivatives ratio is not found', () => {
    const r = limit(P('(x + sin(x))/(x + cos(x))'), Infinity, 'uk');
    const all = r.steps.map((x) => `${x.text ?? ''} ${x.tex ?? ''}`).join('\n');
    if (!r.value) expect(all).not.toContain('Правило Лопіталя:');
    else expect(r.value).toMatchObject({ t: 'fin', v: 1 });
  });
  it('roots: conjugate first, then cancel (no L’Hôpital)', () => {
    const r = limit(P('(sqrt(x+1)-1)/x'), 0, 'uk');
    expect(r.value).toMatchObject({ t: 'fin', v: 0.5 });
    const all = r.steps.map((x) => `${x.text ?? ''} ${x.tex ?? ''}`).join('\n');
    expect(all).toContain('спряжений вираз $\\sqrt{x + 1} + 1$');
    expect(all).toContain('\\frac{1}{\\sqrt{x + 1} + 1} = \\frac{1}{2}');
    expect(all).not.toContain('Лопіталя');
    const d = limit(P('x/(sqrt(x+4)-2)'), 0, 'en');
    expect(d.value).toMatchObject({ t: 'fin', v: 4 });
    expect(d.steps.some((x) => x.text?.includes('conjugate'))).toBe(true);
    const f = limit(P('(sqrt(x)-2)/(x-4)'), 4, 'uk');
    expect(f.value).toMatchObject({ t: 'fin', v: 0.25 });
    expect(f.steps.some((x) => x.text?.includes('$(x - 4) \\ne 0$'))).toBe(true);
  });
});
