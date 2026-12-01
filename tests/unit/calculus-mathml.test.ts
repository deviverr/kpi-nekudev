import { describe, it, expect } from 'vitest';
import katex from 'katex';
import { sanitizeMathMl, katexToMathMl, xmlEntities, wrapMath, solutionMathMl } from '../../src/tools/calculus/mathml';
import { opCramer, opInverseGJ, parseMatrix } from '../../src/tools/linalg/linalg';
import { richHtml, wrapTex } from '../../src/tools/calculus/rich';

/** Minimal well-formedness check: only XML entities, balanced tags. */
function wellFormed(x: string): boolean {
  if (/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/i.test(x)) return false;
  const stack: string[] = [];
  for (const t of x.match(/<[^>]+>/g) ?? []) {
    if (t.endsWith('/>')) continue;
    if (t.startsWith('</')) { if (stack.pop() !== t.slice(2, -1).trim()) return false; } else stack.push(/^<([\w:-]+)/.exec(t)![1]!);
  }
  return stack.length === 0;
}

describe('MathML for Word', () => {
  it('replaces &nbsp; and wraps text that sits between elements', () => {
    const ml = '<math><mrow><mo separator="true">,</mo>&nbsp;<mtext >де </mtext><mi>x</mi> y </mrow></math>';
    const out = sanitizeMathMl(ml);
    expect(out).toBe('<math><mrow><mo separator="true">,</mo><mspace width="0.25em"/><mtext >де </mtext><mi>x</mi><mtext>y</mtext></mrow></math>');
    expect(wellFormed(out)).toBe(true);
    expect(xmlEntities('<mi>&pi;&amp;&nbsp;</mi>')).toBe('<mi>&amp;&#160;</mi>');
    expect(sanitizeMathMl('<mtext>a&nbsp;b</mtext>')).toBe('<mtext>a&#160;b</mtext>');
  });
  it('turns KaTeX output into a standalone block <math> without the annotation', () => {
    const h = katex.renderToString('\\int_0^{\\pi} \\sin^2 x\\,dx = \\frac{\\pi}{2},\\ \\text{де } x', { output: 'mathml', throwOnError: false });
    const m = katexToMathMl(h);
    expect(m.startsWith('<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">')).toBe(true);
    expect(m.endsWith('</math>')).toBe(true);
    expect(m).not.toContain('annotation');
    expect(m).not.toContain('semantics');
    expect(m).toContain('<mfrac>');
    expect(wellFormed(m)).toBe(true);
    expect(katexToMathMl('<span>no math</span>')).toBe('');
    expect(wrapMath('<mi>x</mi>&nbsp;<mo>=</mo>')).toBe('<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mi>x</mi><mspace width="0.25em"/><mo>=</mo></math>');
  });
});

describe('step text with inline formulas', () => {
  it('renders $…$ parts as math and escapes the rest', () => {
    expect(richHtml('Невизначеність виду $1^{\\infty}$ <b>', (t) => `[${t}]`)).toBe('Невизначеність виду [1^{\\infty}] &lt;b&gt;');
    expect(richHtml('no math', (t) => `[${t}]`)).toBe('no math');
    expect(wrapTex('a = b')).toBe('\\displaystyle a = b');
  });
});

describe('whole solution for Word (review 2)', () => {
  const toMml = (t: string, display: boolean) => katex.renderToString(t, { output: 'mathml', displayMode: display, throwOnError: false, strict: 'ignore' });
  it('every step becomes a row of one equation; words are <mtext>, inline formulas stay MathML', () => {
    const m = solutionMathMl([{ text: 'Визначник $\\Delta = -2 \\ne 0$, тому система має єдиний розв’язок.' }, { tex: 'x_1 = \\frac{\\Delta_1}{\\Delta} = 3' }], toMml);
    expect(m.startsWith('<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mtable columnalign="left"')).toBe(true);
    expect(m.match(/<mtr>/g)!.length).toBe(2);
    expect(m).toContain('<mtext>Визначник </mtext>');
    expect(m).toContain('<mtext>, тому система має єдиний розв’язок.</mtext>');
    expect(m).toContain('<mi mathvariant="normal">Δ</mi>');
    expect(m).toContain('<mfrac>');
    expect(m).not.toContain('annotation');
    expect(m.match(/<math/g)!.length).toBe(1);
    expect(wellFormed(m)).toBe(true);
    expect(solutionMathMl([{ text: 'a < b & c' }], toMml)).toContain('<mtext>a &lt; b &amp; c</mtext>');
  });
  it('a Cramer and an inverse-matrix solution are copied in full, not only the answer', () => {
    const A = parseMatrix('2 1 -1; -3 -1 2; -2 1 2'), B = parseMatrix('8; -11; -3');
    for (const out of [opCramer(A, B, 'uk'), opInverseGJ(A, 'uk')]) {
      const m = solutionMathMl(out.steps, toMml);
      expect(m.match(/<mtr>/g)!.length).toBeGreaterThanOrEqual(out.steps.length);
      expect(out.steps.length).toBeGreaterThan(3);
      expect(/<mtext>[^<]*[а-яіїєґ]{4}/i.test(m)).toBe(true);
      expect(wellFormed(m)).toBe(true);
    }
  });
});

describe('whole limit solution for Word and LaTeX (review 3)', () => {
  it('every step of a limit solution is in the MathML and in the LaTeX', async () => {
    const { parse } = await import('mathjs');
    const { parseExpr } = await import('../../src/tools/calculus/ast');
    const { limit } = await import('../../src/tools/calculus/limit');
    const { solutionTex } = await import('../../src/tools/calculus/mathml');
    const r = limit(parseExpr('(sqrt(x+1)-1)/x', parse as never), 0, 'uk');
    const steps = [...r.steps, { text: 'Відповідь:', tex: r.answerTex }];
    const mml = solutionMathMl(steps, (t, d) => katex.renderToString(t, { output: 'mathml', displayMode: d, throwOnError: false, strict: 'ignore' }));
    expect(wellFormed(mml)).toBe(true);
    expect((mml.match(/<mtr>/g) ?? []).length).toBe(steps.reduce((n, s) => n + (s.text ? 1 : 0) + (s.tex ? 1 : 0), 0));
    expect(mml).toContain('Скорочуємо');
    const tex = solutionTex(steps);
    expect(tex).toContain('спряжений вираз');
    expect(tex.endsWith(`\\[ ${r.answerTex} \\]`)).toBe(true);
  });
});
