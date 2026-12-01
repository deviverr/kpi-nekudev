/**
 * MathML for Word: well-formed XML (no HTML-only entities such as &nbsp;, no bare text between
 * elements) so Word's equation import accepts the paste. Pure string functions, no DOM.
 */

const XML_ENTITIES = new Set(['amp', 'lt', 'gt', 'quot', 'apos']);
/** HTML/MathML named entities that renderers emit, as code points. Unknown names are dropped. */
const NAMED: Record<string, number> = {
  nbsp: 160, thinsp: 8201, ThinSpace: 8201, MediumSpace: 8287, ensp: 8194, emsp: 8195, VeryThinSpace: 8202,
  NegativeThinSpace: 8203, ZeroWidthSpace: 8203, InvisibleTimes: 8290, it: 8290, ApplyFunction: 8289, af: 8289,
  InvisibleComma: 8291, ic: 8291, minus: 8722, times: 215, middot: 183, sdot: 8901, hellip: 8230, infin: 8734,
  le: 8804, ge: 8805, ne: 8800, pm: 177, deg: 176, prime: 8242, rarr: 8594, larr: 8592, harr: 8596,
};
const TOKENS = new Set(['mi', 'mn', 'mo', 'mtext', 'ms', 'annotation', 'annotation-xml']);

/** Replace non-XML named entities with numeric references (&nbsp; → &#160;). */
export function xmlEntities(s: string): string {
  return s.replace(/&([a-zA-Z][a-zA-Z0-9]*);/g, (all, name: string) => (XML_ENTITIES.has(name) ? all : name in NAMED ? `&#${NAMED[name]};` : ''));
}

/**
 * Make MathML safe for strict XML parsers (Word): numeric entities only, and text that sits directly
 * between elements becomes <mspace> (if it is only spaces) or <mtext>.
 */
export function sanitizeMathMl(mml: string): string {
  const src = xmlEntities(mml);
  const parts = src.match(/<[^>]*>|[^<]+/g) ?? [];
  const stack: string[] = [];
  let out = '';
  for (const p of parts) {
    if (p.startsWith('<')) {
      if (/^<\//.test(p)) stack.pop();
      else if (!/^<[!?]/.test(p) && !/\/>$/.test(p)) stack.push((/^<([\w:-]+)/.exec(p)?.[1] ?? '').toLowerCase().replace(/^.*:/, ''));
      out += p;
      continue;
    }
    if (stack.some((t) => TOKENS.has(t)) || !stack.length) { out += p; continue; }
    const hasNbsp = /&#160;|&#xa0;|\u00a0/i.test(p);
    const stripped = p.replace(/&#160;|&#xa0;|\u00a0/gi, ' ');
    if (!stripped.trim()) { if (hasNbsp) out += '<mspace width="0.25em"/>'; continue; }
    out += `<mtext>${p.trim()}</mtext>`;
  }
  return out;
}

/**
 * KaTeX output (renderToString with output: 'mathml') → a standalone <math display="block"> element
 * without the <semantics>/<annotation> wrapper (Word shows the annotation text otherwise).
 */
export function katexToMathMl(html: string, display = true): string {
  const m = /<math[\s\S]*<\/math>/.exec(html);
  if (!m) return '';
  let s = m[0];
  s = s.replace(/<annotation[\s\S]*?<\/annotation>/g, '').replace(/<\/?semantics>/g, '');
  s = s.replace(/^<math([^>]*)>/, (_, attrs: string) => {
    let a = attrs.replace(/\sdisplay="[^"]*"/, '');
    if (!/xmlns=/.test(a)) a = ` xmlns="http://www.w3.org/1998/Math/MathML"${a}`;
    return `<math${a}${display ? ' display="block"' : ''}>`;
  });
  return sanitizeMathMl(s);
}

/** Wrap MathML content (without <math>) in a block <math> element. */
export function wrapMath(inner: string): string {
  return sanitizeMathMl(`<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">${inner}</math>`);
}

/** Inner content of a <math> element produced by katexToMathMl (no wrapper). */
function mathInner(mml: string): string {
  return mml.replace(/^<math[^>]*>/, '').replace(/<\/math>$/, '');
}
const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The whole worked solution as one MathML equation for Word: every step is a left-aligned row of an
 * <mtable>; a formula step is the formula itself, a text step keeps its words as <mtext> with the inline
 * formulas ($…$) between them. toMml renders LaTeX to KaTeX MathML output (renderToString with output: 'mathml').
 */
export function solutionMathMl(steps: { text?: string; tex?: string }[], toMml: (tex: string, display: boolean) => string): string {
  const rows: string[] = [];
  for (const s of steps) {
    if (s.text) {
      const parts = s.text.split('$').map((p, i) => {
        if (i % 2) return p.trim() ? `<mrow>${mathInner(katexToMathMl(toMml(p, false), false))}</mrow>` : '';
        return p ? `<mtext>${escText(p).replace(/^ | $/g, ' ')}</mtext>` : '';
      }).join('');
      if (parts) rows.push(parts);
    }
    if (s.tex) rows.push(mathInner(katexToMathMl(toMml(s.tex, true), false)));
  }
  const body = rows.map((r) => `<mtr><mtd><mrow>${r}</mrow></mtd></mtr>`).join('');
  return wrapMath(`<mtable columnalign="left" rowspacing="0.6em">${body}</mtable>`);
}

/** The whole solution as LaTeX: text lines keep their inline $…$ formulas, display formulas go in \[ … \]. */
export function solutionTex(steps: { text?: string; tex?: string }[]): string {
  return steps.map((s) => [s.text ?? '', s.tex ? `\\[ ${s.tex} \\]` : ''].filter(Boolean).join('\n')).filter(Boolean).join('\n\n');
}
