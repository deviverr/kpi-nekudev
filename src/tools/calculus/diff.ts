/** Symbolic differentiation with a named-rule step list (Ukrainian / English). */
import { type E, type Fn, num, neg, add, sub, mul, div, pow, fn, X, E_, hasVar, simp, tidy, toTex, same, isNum } from './ast';
import { simplifyFinal } from './simplify';

export type Rule = 'const' | 'sum' | 'constMul' | 'product' | 'quotient' | 'power' | 'exp' | 'table' | 'log' | 'chain' | 'logdiff' | 'logprop';

export const RULES: Record<Rule, { uk: string; en: string; tex: string }> = {
  const: { uk: 'похідна сталої', en: 'constant', tex: "C' = 0" },
  sum: { uk: 'похідна суми (різниці)', en: 'sum (difference) rule', tex: "(u \\pm v)' = u' \\pm v'" },
  constMul: { uk: 'сталий множник', en: 'constant multiple', tex: "(C u)' = C u'" },
  product: { uk: 'похідна добутку', en: 'product rule', tex: "(uv)' = u'v + uv'" },
  quotient: { uk: 'похідна частки', en: 'quotient rule', tex: "\\left(\\frac{u}{v}\\right)' = \\frac{u'v - uv'}{v^{2}}" },
  power: { uk: 'степенева функція', en: 'power rule', tex: "(x^{n})' = n x^{n-1}" },
  exp: { uk: 'показникова функція', en: 'exponential', tex: "(a^{x})' = a^{x} \\ln a, \\; (e^{x})' = e^{x}" },
  table: { uk: 'таблична похідна', en: 'table derivative', tex: '' },
  log: { uk: 'логарифмічна функція', en: 'logarithm', tex: "(\\log_{a} x)' = \\frac{1}{x \\ln a}" },
  chain: { uk: 'складена функція (ланцюгове правило)', en: 'chain rule', tex: "(f(u))' = f'(u) \\cdot u'" },
  logprop: { uk: 'властивості логарифма', en: 'logarithm properties', tex: '\\ln \\left|\\frac{u}{v}\\right| = \\ln |u| - \\ln |v|, \\; \\ln |uv| = \\ln |u| + \\ln |v|' },
  logdiff: { uk: 'логарифмічне диференціювання', en: 'logarithmic differentiation', tex: "y = u^{v} \\Rightarrow \\ln y = v \\ln u \\Rightarrow \\frac{y'}{y} = (v \\ln u)'" },
};

/** Table derivatives f'(u) and the formula shown to the student. */
const TABLE: Record<Fn, { d: (u: E) => E; tex: string }> = {
  sin: { d: (u) => fn('cos', u), tex: "(\\sin x)' = \\cos x" },
  cos: { d: (u) => neg(fn('sin', u)), tex: "(\\cos x)' = -\\sin x" },
  tan: { d: (u) => div(num(1), pow(fn('cos', u), num(2))), tex: "(\\operatorname{tg} x)' = \\frac{1}{\\cos^{2} x}" },
  cot: { d: (u) => neg(div(num(1), pow(fn('sin', u), num(2)))), tex: "(\\operatorname{ctg} x)' = -\\frac{1}{\\sin^{2} x}" },
  asin: { d: (u) => div(num(1), fn('sqrt', sub(num(1), pow(u, num(2))))), tex: "(\\arcsin x)' = \\frac{1}{\\sqrt{1 - x^{2}}}" },
  acos: { d: (u) => neg(div(num(1), fn('sqrt', sub(num(1), pow(u, num(2)))))), tex: "(\\arccos x)' = -\\frac{1}{\\sqrt{1 - x^{2}}}" },
  atan: { d: (u) => div(num(1), add(num(1), pow(u, num(2)))), tex: "(\\operatorname{arctg} x)' = \\frac{1}{1 + x^{2}}" },
  acot: { d: (u) => neg(div(num(1), add(num(1), pow(u, num(2))))), tex: "(\\operatorname{arcctg} x)' = -\\frac{1}{1 + x^{2}}" },
  ln: { d: (u) => div(num(1), u), tex: "(\\ln x)' = \\frac{1}{x}" },
  sqrt: { d: (u) => div(num(1), mul(num(2), fn('sqrt', u))), tex: "(\\sqrt{x})' = \\frac{1}{2\\sqrt{x}}" },
  abs: { d: (u) => div(u, fn('abs', u)), tex: "(|x|)' = \\frac{x}{|x|}" },
  sinh: { d: (u) => fn('cosh', u), tex: "(\\operatorname{sh} x)' = \\operatorname{ch} x" },
  cosh: { d: (u) => fn('sinh', u), tex: "(\\operatorname{ch} x)' = \\operatorname{sh} x" },
};

export interface DStep { rules: Rule[]; formula: string; tex: string }
/** result: the form reached by the steps; simplified: after cancelling/collecting (equal to result when nothing changes). */
export interface DResult { result: E; steps: DStep[]; simplified: E }

const P = (e: E) => `\\left(${toTex(e)}\\right)'`;
const W = (e: E) => (e.k === 'add' || e.k === 'sub' || e.k === 'neg' || (e.k === 'num' && e.v < 0) ? `\\left(${toTex(e)}\\right)` : toTex(e));
const isX = (e: E, v: string) => e.k === 'sym' && e.n === v;

export function derivative(e: E, v = 'x'): DResult {
  const steps: DStep[] = [];
  const xv = v === 'x' ? X : ({ k: 'sym', n: v } as E);

  const D = (e: E): E => {
    if (!hasVar(e, v)) return num(0);
    if (isX(e, v)) return num(1);
    const step: DStep = { rules: [], formula: '', tex: '' };
    const push = (rules: Rule[], formula: string, expansion: string) => {
      step.rules = rules; step.formula = formula; step.tex = `${P(e)} = ${expansion}`;
      steps.push(step);
    };
    const finish = (r: E) => {
      const s = tidy(simp(r), v);
      const t = toTex(s);
      if (!step.tex.endsWith(`= ${t}`)) step.tex += ` = ${t}`;
      return s;
    };
    switch (e.k) {
      case 'neg': {
        push(['constMul'], RULES.constMul.tex, `-${P(e.a)}`);
        return finish(neg(D(e.a)));
      }
      case 'add': case 'sub': {
        const op = e.k === 'add' ? '+' : '-';
        push(['sum'], RULES.sum.tex, `${P(e.a)} ${op} ${P(e.b)}`);
        const da = D(e.a), db = D(e.b);
        return finish(e.k === 'add' ? add(da, db) : sub(da, db));
      }
      case 'mul': {
        if (!hasVar(e.a, v)) { push(['constMul'], RULES.constMul.tex, `${W(e.a)} \\cdot ${P(e.b)}`); return finish(mul(e.a, D(e.b))); }
        if (!hasVar(e.b, v)) { push(['constMul'], RULES.constMul.tex, `${W(e.b)} \\cdot ${P(e.a)}`); return finish(mul(e.b, D(e.a))); }
        push(['product'], RULES.product.tex, `${P(e.a)} \\cdot ${W(e.b)} + ${W(e.a)} \\cdot ${P(e.b)}`);
        const da = D(e.a), db = D(e.b);
        return finish(add(mul(da, e.b), mul(e.a, db)));
      }
      case 'div': {
        if (!hasVar(e.b, v)) { push(['constMul'], RULES.constMul.tex, `\\frac{${P(e.a)}}{${toTex(e.b)}}`); return finish(div(D(e.a), e.b)); }
        const b2 = e.b.k === 'num' || e.b.k === 'sym' ? toTex(e.b) : `\\left(${toTex(e.b)}\\right)`;
        push(['quotient'], RULES.quotient.tex, `\\frac{${P(e.a)} \\cdot ${W(e.b)} - ${W(e.a)} \\cdot ${P(e.b)}}{${b2}^{2}}`);
        const da = D(e.a), db = D(e.b);
        return finish(div(sub(mul(da, e.b), mul(e.a, db)), pow(e.b, num(2))));
      }
      case 'pow': {
        const vb = hasVar(e.a, v), ve = hasVar(e.b, v);
        if (vb && !ve) {
          const n = e.b, n1 = simp(sub(n, num(1)));
          const base = isX(e.a, v) ? toTex(e.a) : `\\left(${toTex(e.a)}\\right)`;
          const core = isNum(n1, 1) ? `${W(n)}${isX(e.a, v) ? '' : ' \\cdot '}${base}` : `${W(n)} \\cdot ${base}^{${toTex(n1)}}`;
          if (isX(e.a, v)) { push(['power'], RULES.power.tex, core); return finish(mul(n, pow(e.a, n1))); }
          push(['power', 'chain'], RULES.power.tex, `${core} \\cdot ${P(e.a)}`);
          return finish(mul(mul(n, pow(e.a, n1)), D(e.a)));
        }
        if (!vb && ve) {
          const isE = e.a.k === 'sym' && e.a.n === 'e';
          const lnA = isE ? '' : ` \\ln ${e.a.k === 'num' || e.a.k === 'sym' ? toTex(e.a) : `\\left(${toTex(e.a)}\\right)`}`;
          const core = `${toTex(e)}${lnA}`;
          const rules: Rule[] = isX(e.b, v) ? ['exp'] : ['exp', 'chain'];
          push(rules, RULES.exp.tex, isX(e.b, v) ? core : `${core} \\cdot ${P(e.b)}`);
          const f = isE ? e : mul(e, fn('ln', e.a));
          return finish(isX(e.b, v) ? f : mul(f, D(e.b)));
        }
        // u^v: logarithmic differentiation
        const inner = mul(e.b, fn('ln', e.a));
        push(['logdiff'], RULES.logdiff.tex, `${toTex(e)} \\cdot ${P(inner)}`);
        return finish(mul(e, D(inner)));
      }
      case 'fn': {
        if (e.f === 'ln' && e.a.k === 'fn' && e.a.f === 'abs') {
          // (ln|u|)' = u'/u: the modulus disappears, ln|x| checks an integration answer
          const u = e.a.a;
          if ((u.k === 'div' || u.k === 'mul') && hasVar(u.a, v) && hasVar(u.b, v)) {
            // ln|p/q| = ln|p| − ln|q|, ln|pq| = ln|p| + ln|q|: the textbook way, and the result stays factored
            const lp = fn('ln', fn('abs', u.a)), lq = fn('ln', fn('abs', u.b));
            const split = u.k === 'div' ? sub(lp, lq) : add(lp, lq);
            push(['logprop'], RULES.logprop.tex, P(split));
            return finish(D(split));
          }
          const tex = "(\\ln |x|)' = \\frac{1}{x}";
          if (isX(u, v)) { push(['table'], tex, `\\frac{1}{${toTex(u)}}`); return finish(div(num(1), u)); }
          push(['table', 'chain'], tex, `\\frac{1}{${toTex(u)}} \\cdot ${P(u)}`);
          return finish(div(D(u), u));
        }
        const t = TABLE[e.f];
        const fu = t.d(e.a);
        if (isX(e.a, v)) { push(['table'], t.tex, toTex(simp(fu))); return finish(fu); }
        push(['table', 'chain'], t.tex, `${W(simp(fu))} \\cdot ${P(e.a)}`);
        return finish(mul(fu, D(e.a)));
      }
      case 'log': {
        if (hasVar(e.base, v)) {
          // log_u(w) = ln w / ln u
          const q = div(fn('ln', e.a), fn('ln', e.base));
          push(['log'], RULES.log.tex, P(q));
          return finish(D(q));
        }
        const base = e.base.k === 'num' || e.base.k === 'sym' ? toTex(e.base) : `\\left(${toTex(e.base)}\\right)`;
        const core = `\\frac{1}{${W(e.a)} \\ln ${base}}`;
        if (isX(e.a, v)) { push(['log'], RULES.log.tex, core); return finish(div(num(1), mul(e.a, fn('ln', e.base)))); }
        push(['log', 'chain'], RULES.log.tex, `${core} \\cdot ${P(e.a)}`);
        return finish(mul(div(num(1), mul(e.a, fn('ln', e.base))), D(e.a)));
      }
      default: return num(0);
    }
  };

  if (!hasVar(e, v)) {
    steps.push({ rules: ['const'], formula: RULES.const.tex, tex: `${P(e)} = 0` });
    return { result: num(0), steps, simplified: num(0) };
  }
  void xv;
  const r = tidy(simp(D(e)), v);
  return { result: r, steps, simplified: simplifyFinal(r, v) };
}

/** y', y'', y''', y^{(4)}, … */
export function primeTex(n: number, y = 'y'): string {
  return n <= 3 ? `${y}${"'".repeat(n)}` : `${y}^{(${n})}`;
}

export function nthDerivative(e: E, n: number, v = 'x'): DResult[] {
  const out: DResult[] = [];
  let cur = e;
  for (let i = 0; i < n; i++) {
    const r = derivative(cur, v);
    out.push(r);
    cur = r.simplified;
  }
  return out;
}

const SOL = {
  uk: { order: (n: number) => `Похідна ${n}-го порядку`, simplified: 'Спрощено:', answer: 'Відповідь:' },
  en: { order: (n: number) => `Derivative of order ${n}`, simplified: 'Simplified:', answer: 'Answer:' },
};

/**
 * The whole worked solution as steps (text with inline $…$ formulas, display tex), in the order shown on
 * the page: for every order the derivative to find, each rule with its formula, the simplified result.
 * Used by «Копіювати LaTeX» and «Копіювати для Word (MathML)».
 */
export function derivativeSolution(e: E, results: DResult[], lang: 'uk' | 'en'): { text?: string; tex?: string }[] {
  const L = SOL[lang];
  const out: { text?: string; tex?: string }[] = [];
  results.forEach((r, k) => {
    if (results.length > 1) out.push({ text: L.order(k + 1) });
    out.push({ tex: `${primeTex(k + 1)} = \\left(${toTex(k === 0 ? e : results[k - 1]!.simplified)}\\right)'` });
    for (const s of r.steps) out.push({ text: `${s.rules.map((x) => RULES[x][lang]).join(' + ')}${s.formula ? `: $${s.formula}$` : ''}`, tex: s.tex });
    const resT = toTex(r.result), simT = toTex(r.simplified);
    const label = k === results.length - 1 ? L.answer : simT !== resT ? L.simplified : undefined;
    out.push(label ? { text: label, tex: `${primeTex(k + 1)} = ${simT}` } : { tex: `${primeTex(k + 1)} = ${simT}` });
  });
  return out;
}

export { same, isNum, E_ };
