import { describe, it, expect } from 'vitest';
import katex from 'katex';
import { sanitizeMathMl, katexToMathMl, xmlEntities, wrapMath } from '../../src/tools/calculus/mathml';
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
