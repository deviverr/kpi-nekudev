/** Step text with inline formulas between $…$ → HTML (text escaped, formulas rendered by the given function). */
export function richHtml(text: string, renderMath: (tex: string) => string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return text.split('$').map((part, i) => (i % 2 ? renderMath(part) : esc(part))).join('');
}

/** KaTeX source for a display formula that may wrap: inline mode breaks lines after top-level = + − signs. */
export const wrapTex = (tex: string) => `\\displaystyle ${tex}`;
