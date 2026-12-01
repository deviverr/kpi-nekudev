/**
 * Small expression tree for the derivative/limit engine.
 * Parsing goes through mathjs `parse` (passed in, so this module stays light),
 * everything else (simplify, LaTeX, evaluation) is our own.
 */
import { realPow } from '../plot/plot-core';

export type Fn = 'sin' | 'cos' | 'tan' | 'cot' | 'asin' | 'acos' | 'atan' | 'acot' | 'ln' | 'sqrt' | 'abs' | 'sinh' | 'cosh';
export type E =
  | { k: 'num'; v: number }
  | { k: 'sym'; n: string }
  | { k: 'neg'; a: E }
  | { k: 'add'; a: E; b: E }
  | { k: 'sub'; a: E; b: E }
  | { k: 'mul'; a: E; b: E }
  | { k: 'div'; a: E; b: E }
  | { k: 'pow'; a: E; b: E }
  | { k: 'fn'; f: Fn; a: E }
  | { k: 'log'; base: E; a: E };

// ---------- constructors ----------
export const num = (v: number): E => ({ k: 'num', v });
export const sym = (n: string): E => ({ k: 'sym', n });
export const neg = (a: E): E => ({ k: 'neg', a });
export const add = (a: E, b: E): E => ({ k: 'add', a, b });
export const sub = (a: E, b: E): E => ({ k: 'sub', a, b });
export const mul = (a: E, b: E): E => ({ k: 'mul', a, b });
export const div = (a: E, b: E): E => ({ k: 'div', a, b });
export const pow = (a: E, b: E): E => ({ k: 'pow', a, b });
export const fn = (f: Fn, a: E): E => ({ k: 'fn', f, a });
export const log = (base: E, a: E): E => ({ k: 'log', base, a });
export const E_ = sym('e');
export const X = sym('x');

export const isNum = (e: E, v?: number): boolean => e.k === 'num' && (v === undefined || e.v === v);
export const key = (e: E): string => toStr(e);
export const same = (a: E, b: E) => key(a) === key(b);

export function hasVar(e: E, x = 'x'): boolean {
  switch (e.k) {
    case 'num': return false;
    case 'sym': return e.n === x;
    case 'neg': case 'fn': return hasVar(e.a, x);
    case 'log': return hasVar(e.a, x) || hasVar(e.base, x);
    default: return hasVar(e.a, x) || hasVar(e.b, x);
  }
}

export function size(e: E): number {
  switch (e.k) {
    case 'num': case 'sym': return 1;
    case 'neg': case 'fn': return 1 + size(e.a);
    case 'log': return 1 + size(e.a) + size(e.base);
    default: return 1 + size(e.a) + size(e.b);
  }
}

// ---------- input preprocessing ----------
// aliases are replaced also after a digit (3tg(t) → 3tan(t)), but never inside a longer name (arctg ≠ arc + tg)
const A = (n: string) => new RegExp(`(?<![a-z])${n}(?![a-z])`, 'g');
const FN_ALIASES: [RegExp, string][] = [
  [A('arcctg'), 'acot'], [A('arcctan'), 'acot'], [A('arccot'), 'acot'],
  [A('arctg'), 'atan'], [A('arctan'), 'atan'], [A('arcsin'), 'asin'], [A('arccos'), 'acos'],
  [A('ctg'), 'cot'], [A('cotg'), 'cot'], [A('tg'), 'tan'], [A('sh'), 'sinh'], [A('ch'), 'cosh'], [A('lg'), 'log10'],
];
const FN_NAMES = 'sin|cos|tan|cot|asin|acos|atan|acot|ln|log|log10|log2|sqrt|cbrt|abs|exp|sinh|cosh';

/** Index of the matching ')' for '(' at i, or -1. */
function closeParen(s: string, i: number): number {
  let d = 0;
  for (let j = i; j < s.length; j++) { if (s[j] === '(') d++; else if (s[j] === ')') { d--; if (!d) return j; } }
  return -1;
}

/** Function names (raw student spelling) that may be followed directly by a bar: ln|x| → ln(abs(x)). */
const BAR_FN = /(?:^|[^a-z])(?:arcsin|arccos|arctg|arcctg|arctan|arccot|arcctan|asin|acos|atan|acot|sinh|cosh|sin|cos|tg|ctg|cotg|tan|cot|ln|lg|log10|log2|log|sqrt|cbrt|exp|sh|ch|abs)\s*$/i;

/**
 * |x| → abs(x): a bar opens unless it directly follows an operand inside an open bar. Nested bars work: ||x| − 1|.
 * A bar right after a function name always opens and gets its own parentheses: ln|x − 1| → ln(abs(x − 1)).
 */
export function absBars(src: string): string {
  let out = '';
  const close: string[] = [];
  for (const c of src) {
    if (c !== '|') { out += c; continue; }
    const prev = out.trimEnd().slice(-1);
    const operand = /[a-z0-9.)!π]/i.test(prev);
    const afterFn = BAR_FN.test(out);
    if (close.length > 0 && operand && !afterFn) out += close.pop();
    else if (afterFn) { out = `${out.trimEnd()}(abs(`; close.push('))'); }
    else { out += /[a-z]/i.test(prev) ? ' abs(' : 'abs('; close.push(')'); } // x|x| → x abs(x) (implicit product)
  }
  return out;
}

/** Normalise student input to mathjs syntax. */
export function preprocess(src: string): string {
  let s = absBars(src.trim())
    .replace(/[·×]/g, '*').replace(/[−–]/g, '-').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/∞/g, 'Infinity')
    .replace(/√\s*([a-z0-9.]+)/g, 'sqrt($1)').replace(/√/g, 'sqrt').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\*\*/g, '^').replace(/,(?=\d)/g, '.');
  for (const [re, to] of FN_ALIASES) s = s.replace(re, to);
  // log_a(x), log_a x  → logb(a, x)
  s = s.replace(/\blog_\{?([0-9.]+|[a-z]|e)\}?\s*\(/g, 'logb($1, ');
  s = s.replace(/\blog_\{?([0-9.]+|[a-z]|e)\}?\s*([a-z0-9.]+)/g, 'logb($1, $2)');
  // sin^2(x) → (sin(x))^2 ; sin^2 x → (sin(x))^2
  const fnPow = new RegExp(`\\b(${FN_NAMES})\\^(\\d+|\\{\\d+\\}|\\(\\d+\\))\\s*`, 'g');
  let m: RegExpExecArray | null;
  while ((m = fnPow.exec(s))) {
    const start = m.index, after = start + m[0].length, p = m[2]!.replace(/[{}()]/g, '');
    let arg: string, end: number;
    if (s[after] === '(') { end = closeParen(s, after); if (end < 0) break; arg = s.slice(after, end + 1); end++; }
    else { const t = /^[a-z0-9.]+/.exec(s.slice(after)); if (!t) break; arg = `(${t[0]})`; end = after + t[0].length; }
    s = `${s.slice(0, start)}(${m[1]}${arg})^${p}${s.slice(end)}`;
    fnPow.lastIndex = 0;
  }
  // sin x → sin(x)  (single token argument, e.g. "sin x", "ln 2x" → ln(2x))
  s = s.replace(new RegExp(`\\b(${FN_NAMES})\\s+([0-9.]*[a-z]?(?:\\^[0-9]+)?)(?![a-z(])`, 'g'), (all, f, a) => (a ? `${f}(${a})` : all));
  return s;
}

// ---------- friendly parse errors ----------
export class ParseError extends SyntaxError {
  constructor(public code: 'empty' | 'symbol' | 'function' | 'constant' | 'operator', public arg = '') { super(`${code}${arg ? ` ${arg}` : ''}`); }
}

const ERR = {
  uk: {
    empty: 'Введіть вираз.',
    paren: 'Не вистачає закривної дужки «)» (або є зайва відкривна).',
    bar: 'Модуль |…| не закрито: потрібна парна кількість рисок «|».',
    end: 'Вираз обірвано: після знака операції чогось не вистачає.',
    value: 'Пропущено число або змінну: можливо, два знаки операції поспіль (x^^2) або порожні дужки.',
    op: (o: string) => `Неочікуваний знак «${o}».`,
    char: (c: string) => `Неочікуваний символ «${c}».`,
    symbol: (n: string, v: string) => `Невідома змінна «${n}». Змінна — ${v}, сталі — pi та e.`,
    glued: (n: string, f: string) => `Невідоме ім’я «${n}». Можливо, ви мали на увазі «${f} ${n.slice(f.length)}» або «${f}(${n.slice(f.length)})»?`,
    fn: (n: string) => `Невідома функція «${n}». Список функцій — у підказці під полем.`,
    generic: 'Не вдалося прочитати вираз. Перевірте дужки та знаки операцій.',
    at: (k: number) => ` (позиція ${k})`,
  },
  en: {
    empty: 'Type an expression.',
    paren: 'A closing parenthesis “)” is missing (or there is an extra opening one).',
    bar: 'The absolute value |…| is not closed: bars “|” must come in pairs.',
    end: 'The expression ends too early: something is missing after an operator.',
    value: 'A number or variable is missing: perhaps two operators in a row (x^^2) or empty parentheses.',
    op: (o: string) => `Unexpected operator “${o}”.`,
    char: (c: string) => `Unexpected character “${c}”.`,
    symbol: (n: string, v: string) => `Unknown variable “${n}”. The variable is ${v}; constants are pi and e.`,
    glued: (n: string, f: string) => `Unknown name “${n}”. Did you mean “${f} ${n.slice(f.length)}” or “${f}(${n.slice(f.length)})”?`,
    fn: (n: string) => `Unknown function “${n}”. See the list of functions in the hint below the field.`,
    generic: 'Cannot read the expression. Check the parentheses and operators.',
    at: (k: number) => ` (position ${k})`,
  },
};

/** Student-facing message for an error thrown by parseExpr (mathjs messages are translated). */
export function friendlyError(err: unknown, src: string, lang: 'uk' | 'en', v = 'x'): string {
  const L = ERR[lang];
  const msg = err instanceof Error ? err.message : String(err);
  if (err instanceof ParseError) {
    if (err.code === 'empty') return L.empty;
    if (err.code === 'function') return L.fn(err.arg);
    if (err.code === 'symbol') {
      const f = FN_NAMES.split('|').sort((a, b) => b.length - a.length).find((g) => err.arg.startsWith(g) && err.arg.length > g.length);
      return f ? L.glued(err.arg, f) : L.symbol(err.arg, v);
    }
    return L.generic;
  }
  const same = preprocess(src) === src.trim();
  const pos = /\(char (\d+)\)/.exec(msg);
  const at = same && pos ? L.at(+pos[1]!) : '';
  if (/Parenthesis \) expected/.test(msg)) return (src.split('|').length % 2 === 0 ? L.bar : L.paren);
  if (/Unexpected end of expression/.test(msg)) return L.end;
  if (/Value expected/.test(msg)) return L.value + at;
  let m = /Unexpected operator (\S+)/.exec(msg);
  if (m) return L.op(m[1]!) + at;
  m = /Unexpected "(.)"|Syntax error in part "(.)/.exec(msg);
  if (m) return L.char((m[1] ?? m[2])!) + at;
  m = /Undefined symbol (\w+)/.exec(msg);
  if (m) return L.symbol(m[1]!, v);
  m = /Undefined function (\w+)/.exec(msg);
  if (m) return L.fn(m[1]!);
  return L.generic;
}

const CHECK = {
  uk: {
    zero: 'Ділення на нуль: знаменник дорівнює 0, тому вираз не має значення.',
    which: (ys: string[], v: string) => `За якою змінною диференціювати? Знайдено ${ys.map((y) => `«${y}»`).join(', ')}. Змінна тут лише ${v}, сталі — e та pi.`,
    other: (ys: string[], v: string) => `Невідома змінна ${ys.map((y) => `«${y}»`).join(', ')}. Змінна — ${v}, сталі — pi та e.`,
  },
  en: {
    zero: 'Division by zero: the denominator equals 0, so the expression has no value.',
    which: (ys: string[], v: string) => `Which variable should we differentiate with respect to? Found ${ys.map((y) => `“${y}”`).join(', ')}. The only variable here is ${v}; constants are e and pi.`,
    other: (ys: string[], v: string) => `Unknown variable ${ys.map((y) => `“${y}”`).join(', ')}. The variable is ${v}; constants are pi and e.`,
  },
};

/** Letters other than the allowed variables and the constants e, pi (in order of appearance). */
export function foreignSymbols(e: E, vars: string[] = ['x']): string[] {
  const out: string[] = [];
  const walk = (t: E): void => {
    switch (t.k) {
      case 'num': return;
      case 'sym': if (t.n !== 'e' && t.n !== 'pi' && !vars.includes(t.n) && !out.includes(t.n)) out.push(t.n); return;
      case 'neg': case 'fn': walk(t.a); return;
      case 'log': walk(t.base); walk(t.a); return;
      default: walk(t.a); walk(t.b);
    }
  };
  walk(e);
  return out;
}

/** A constant denominator (or logarithm base) that equals 0: 1/0, x/(2 − 2). */
function zeroDivisor(e: E): boolean {
  switch (e.k) {
    case 'num': case 'sym': return false;
    case 'neg': case 'fn': return zeroDivisor(e.a);
    case 'log': return zeroDivisor(e.a) || zeroDivisor(e.base);
    case 'div': if (!hasVar(e.b) && foreignSymbols(e.b).length === 0 && evaluate(e.b, 0) === 0) return true; return zeroDivisor(e.a) || zeroDivisor(e.b);
    case 'pow': if (!hasVar(e.a) && !hasVar(e.b) && evaluate(e.a, 0) === 0 && evaluate(e.b, 0) < 0) return true; return zeroDivisor(e.a) || zeroDivisor(e.b);
    default: return zeroDivisor(e.a) || zeroDivisor(e.b);
  }
}

/**
 * Checks a parsed expression before differentiating or taking a limit: division by a constant zero,
 * letters that are neither the variable nor e, pi. mode 'derivative' asks which variable to use.
 * vars: the variables allowed (['x'] by default; parametric modes may allow ['t']). null when fine.
 */
export function checkInput(e: E, lang: 'uk' | 'en', mode: 'derivative' | 'limit' = 'derivative', vars: string[] = ['x']): string | null {
  const L = CHECK[lang];
  const ys = foreignSymbols(e, vars);
  if (ys.length) return mode === 'derivative' ? L.which(ys, vars.join(', ')) : L.other(ys, vars.join(', '));
  if (zeroDivisor(e)) return L.zero;
  return null;
}

// ---------- mathjs node → E ----------
interface MNode { type: string; value?: unknown; name?: string; fn?: string | { name: string }; op?: string; args?: MNode[]; content?: MNode }

const FN_SET = new Set<Fn>(['sin', 'cos', 'tan', 'cot', 'asin', 'acos', 'atan', 'acot', 'ln', 'sqrt', 'abs', 'sinh', 'cosh']);

export function fromNode(n: MNode, v = 'x'): E {
  switch (n.type) {
    case 'ConstantNode': {
      const x = Number(n.value);
      if (Number.isNaN(x)) throw new ParseError('constant', String(n.value));
      return num(x);
    }
    case 'SymbolNode': {
      const name = n.name!;
      if (name === 'Infinity') return num(Infinity);
      if (name === 'pi' || name === 'e' || name === v || /^[a-z]$/.test(name)) return sym(name);
      throw new ParseError('symbol', name);
    }
    case 'ParenthesisNode': return fromNode(n.content!, v);
    case 'OperatorNode': {
      const a = n.args!.map((x) => fromNode(x, v));
      switch (n.fn) {
        case 'add': return add(a[0]!, a[1]!);
        case 'subtract': return sub(a[0]!, a[1]!);
        case 'multiply': return mul(a[0]!, a[1]!);
        case 'divide': return div(a[0]!, a[1]!);
        case 'pow': return pow(a[0]!, a[1]!);
        case 'unaryMinus': return neg(a[0]!);
        case 'unaryPlus': return a[0]!;
      }
      throw new ParseError('operator', String(n.op));
    }
    case 'FunctionNode': {
      const name = typeof n.fn === 'string' ? n.fn : n.fn!.name;
      const a = n.args!.map((x) => fromNode(x, v));
      if (name === 'logb' && a.length === 2) return log(a[0]!, a[1]!);
      if (name === 'log') return a.length === 2 ? log(a[1]!, a[0]!) : fn('ln', a[0]!);
      if (name === 'log10') return log(num(10), a[0]!);
      if (name === 'log2') return log(num(2), a[0]!);
      if (name === 'exp') return pow(E_, a[0]!);
      if ((name === 'nthRoot' || name === 'root') && a.length === 2) return pow(a[0]!, div(num(1), a[1]!));
      if (name === 'cbrt' && a.length === 1) return pow(a[0]!, div(num(1), num(3)));
      if (FN_SET.has(name as Fn) && a.length === 1) return fn(name as Fn, a[0]!);
      throw new ParseError('function', name);
    }
  }
  throw new SyntaxError(`unsupported ${n.type}`);
}

export type Parser = (s: string) => MNode;
export function parseExpr(src: string, parse: Parser, v = 'x'): E {
  if (!src.trim()) throw new ParseError('empty');
  return fromNode(parse(preprocess(src)), v);
}

// ---------- evaluation ----------
export function evaluate(e: E, x: number, v = 'x', scope: Record<string, number> = {}): number {
  const ev = (t: E): number => {
    switch (t.k) {
      case 'num': return t.v;
      case 'sym':
        if (t.n === v) return x;
        if (t.n === 'pi') return Math.PI;
        if (t.n === 'e') return Math.E;
        return scope[t.n] ?? NaN;
      case 'neg': return -ev(t.a);
      case 'add': return ev(t.a) + ev(t.b);
      case 'sub': return ev(t.a) - ev(t.b);
      case 'mul': return ev(t.a) * ev(t.b);
      case 'div': return ev(t.a) / ev(t.b);
      case 'pow': return realPow(ev(t.a), ev(t.b)); // real odd roots: (−8)^(1/3) = −2, (−32)^(3/5) = −8
      case 'log': return Math.log(ev(t.a)) / Math.log(ev(t.base));
      case 'fn': {
        const a = ev(t.a);
        switch (t.f) {
          case 'sin': return Math.sin(a);
          case 'cos': return Math.cos(a);
          case 'tan': return Math.tan(a);
          case 'cot': return 1 / Math.tan(a);
          case 'asin': return Math.asin(a);
          case 'acos': return Math.acos(a);
          case 'atan': return Math.atan(a);
          case 'acot': return Math.PI / 2 - Math.atan(a);
          case 'ln': return Math.log(a);
          case 'sqrt': return Math.sqrt(a);
          case 'abs': return Math.abs(a);
          case 'sinh': return Math.sinh(a);
          case 'cosh': return Math.cosh(a);
        }
      }
    }
  };
  return ev(e);
}

// ---------- printing (mathjs syntax, fully parenthesised) ----------
export function toStr(e: E): string {
  switch (e.k) {
    case 'num': return e.v === Infinity ? 'Infinity' : e.v < 0 ? `(${e.v})` : String(e.v);
    case 'sym': return e.n;
    case 'neg': return `(-${toStr(e.a)})`;
    case 'add': return `(${toStr(e.a)} + ${toStr(e.b)})`;
    case 'sub': return `(${toStr(e.a)} - ${toStr(e.b)})`;
    case 'mul': return `(${toStr(e.a)} * ${toStr(e.b)})`;
    case 'div': return `(${toStr(e.a)} / ${toStr(e.b)})`;
    case 'pow': return `(${toStr(e.a)} ^ ${toStr(e.b)})`;
    case 'fn': return `${e.f === 'ln' ? 'log' : e.f}(${toStr(e.a)})`;
    case 'log': return `log(${toStr(e.a)}, ${toStr(e.base)})`;
  }
}

// ---------- LaTeX (Ukrainian notation: tg, ctg, arctg, arcctg, ln) ----------
const FN_TEX: Record<Fn, string> = {
  sin: '\\sin', cos: '\\cos', tan: '\\operatorname{tg}', cot: '\\operatorname{ctg}', asin: '\\arcsin', acos: '\\arccos',
  atan: '\\operatorname{arctg}', acot: '\\operatorname{arcctg}', ln: '\\ln', sqrt: '\\sqrt', abs: '', sinh: '\\operatorname{sh}', cosh: '\\operatorname{ch}',
};

function numTex(v: number): string {
  if (v === Infinity) return '\\infty';
  if (v === -Infinity) return '-\\infty';
  if (Number.isInteger(v)) return String(v);
  // small rationals as fractions
  for (let q = 2; q <= 1000; q++) {
    const p = v * q;
    if (Math.abs(p - Math.round(p)) < 1e-9) return `${p < 0 ? '-' : ''}\\frac{${Math.abs(Math.round(p))}}{${q}}`;
  }
  return String(+v.toPrecision(10));
}

const PREC: Record<E['k'], number> = { add: 1, sub: 1, neg: 2, mul: 3, div: 3, pow: 5, fn: 4, log: 4, num: 9, sym: 9 };
const isAtom = (e: E) => (e.k === 'num' && e.v >= 0 && Number.isInteger(e.v)) || e.k === 'sym';
const paren = (s: string) => `\\left(${s}\\right)`;

/** Does the LaTeX of e start with a digit (so implicit multiplication would be ambiguous)? */
function startsWithDigit(e: E): boolean {
  switch (e.k) {
    case 'num': return true;
    case 'mul': case 'add': case 'sub': return startsWithDigit(e.a);
    case 'pow': return e.a.k === 'num';
    default: return false;
  }
}

/** sin x, sin 3x (no parentheses for a bare variable or k·x), otherwise sin(…). */
function fnArg(a: E): string {
  const kx = a.k === 'mul' && a.a.k === 'num' && Number.isInteger(a.a.v) && a.a.v > 0 && a.b.k === 'sym';
  if (a.k === 'fn' && a.f === 'abs') return toTex(a); // ln|x|, sin|x|
  return isAtom(a) || kx ? ` ${toTex(a)}` : paren(toTex(a));
}

export function toTex(e: E): string {
  switch (e.k) {
    case 'num': return numTex(e.v);
    case 'sym': return e.n === 'pi' ? '\\pi' : e.n;
    case 'neg': {
      const s = toTex(e.a);
      return e.a.k === 'add' || e.a.k === 'sub' || (e.a.k === 'num' && e.a.v < 0) || e.a.k === 'neg' ? `-${paren(s)}` : `-${s}`;
    }
    case 'add': {
      if (e.b.k === 'neg') return `${toTex(e.a)} - ${wrap(e.b.a, 1, true)}`;
      if (e.b.k === 'num' && e.b.v < 0) return `${toTex(e.a)} - ${numTex(-e.b.v)}`;
      return `${toTex(e.a)} + ${toTex(e.b)}`;
    }
    case 'sub': return `${toTex(e.a)} - ${wrap(e.b, 1, true)}`;
    case 'mul': {
      const l = wrap(e.a, 3, false), r = wrap(e.b, 3, true);
      // a factor in parentheses needs no dot: 2(x + 1), e^{2x}(…); not after a bare function (sin x (…) is ambiguous)
      const rightmost = (t: E): E => (t.k === 'mul' ? rightmost(t.b) : t);
      const bareFn = (t: E) => { const r = rightmost(t); return r.k === 'fn' || r.k === 'log' || (r.k === 'pow' && r.a.k === 'fn'); };
      const parenRight = (e.b.k === 'add' || e.b.k === 'sub') && !(e.a.k === 'num' && e.a.v < 0) && e.a.k !== 'neg' && e.a.k !== 'div' && !bareFn(e.a);
      const implicit = parenRight || (e.a.k === 'num' && e.a.v >= 0 && !startsWithDigit(e.b) && !(e.b.k === 'div'))
        || (((t) => t.k === 'sym' || (t.k === 'pow' && t.a.k === 'sym' && t.b.k !== 'div'))(rightmost(e.a)) && e.a.k !== 'neg' && (e.b.k === 'fn' || e.b.k === 'log' || (e.b.k === 'pow' && (e.b.a.k === 'fn' || (e.b.a.k === 'sym' && e.b.a.n === 'e')))));
      return implicit ? `${l}${r}` : `${l} \\cdot ${r}`;
    }
    case 'div': return `\\frac{${toTex(e.a)}}{${toTex(e.b)}}`;
    case 'pow': {
      if (e.a.k === 'fn' && e.a.f !== 'sqrt' && e.a.f !== 'abs' && e.b.k === 'num' && Number.isInteger(e.b.v) && e.b.v > 0) {
        return `${FN_TEX[e.a.f]}^{${e.b.v}}${fnArg(e.a.a)}`;
      }
      if (e.b.k === 'div' && isNum(e.b.a, 1) && isNum(e.b.b, 2)) return `\\sqrt{${toTex(e.a)}}`;
      if (e.b.k === 'div' && isNum(e.b.a, 1) && e.b.b.k === 'num' && Number.isInteger(e.b.b.v) && e.b.b.v > 2 && e.b.b.v < 10) return `\\sqrt[${e.b.b.v}]{${toTex(e.a)}}`;
      const base = isAtom(e.a) ? toTex(e.a) : e.a.k === 'fn' && (e.a.f === 'sqrt' || e.a.f === 'abs') ? toTex(e.a) : paren(toTex(e.a));
      return `${base}^{${toTex(e.b)}}`;
    }
    case 'fn':
      if (e.f === 'sqrt') return `\\sqrt{${toTex(e.a)}}`;
      if (e.f === 'abs') return `\\left|${toTex(e.a)}\\right|`;
      return `${FN_TEX[e.f]}${fnArg(e.a)}`;
    case 'log': return `\\log_{${toTex(e.base)}}${fnArg(e.a)}`;
  }
}

function wrap(e: E, p: number, right: boolean): string {
  const s = toTex(e);
  const q = PREC[e.k];
  if (e.k === 'num' && e.v < 0) return paren(s);
  if (e.k === 'neg') return paren(s);
  if (q < p || (right && q === p && (e.k === 'sub' || e.k === 'add'))) return paren(s);
  // a·(fn …) where fn arg is bare would read ambiguously after it: "\sin x \cdot y" is fine
  return s;
}

// ---------- simplification ----------
const gcd = (a: number, b: number): number => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const isInt = (v: number) => Number.isInteger(v) && Math.abs(v) < 2 ** 52;

/** Numeric value of a constant-only rational subtree p/q, if it is one. */
function ratOf(e: E): [number, number] | null {
  if (e.k === 'num' && isInt(e.v)) return [e.v, 1];
  if (e.k === 'neg') { const r = ratOf(e.a); return r ? [-r[0], r[1]] : null; }
  if (e.k === 'div' && e.a.k === 'num' && e.b.k === 'num' && isInt(e.a.v) && isInt(e.b.v) && e.b.v !== 0) return [e.a.v, e.b.v];
  return null;
}
function ratE(p: number, q: number): E {
  if (q < 0) { p = -p; q = -q; }
  const g = gcd(p, q) || 1; p /= g; q /= g;
  if (q === 1) return num(p);
  return p < 0 ? neg(div(num(-p), num(q))) : div(num(p), num(q));
}
function ratOp(a: [number, number], b: [number, number], op: 'add' | 'sub' | 'mul' | 'div'): E | null {
  const [p, q] = a, [r, s] = b;
  let n: number, d: number;
  switch (op) {
    case 'add': n = p * s + r * q; d = q * s; break;
    case 'sub': n = p * s - r * q; d = q * s; break;
    case 'mul': n = p * r; d = q * s; break;
    case 'div': if (r === 0) return null; n = p * s; d = q * r; break;
  }
  if (!isInt(n) || !isInt(d)) return null;
  return ratE(n, d);
}

/** Split a product into numeric coefficient and the remaining factors. */
function factors(e: E, out: E[] = []): E[] {
  if (e.k === 'mul') { factors(e.a, out); factors(e.b, out); } else out.push(e);
  return out;
}
const baseExp = (e: E): [E, E] => (e.k === 'pow' ? [e.a, e.b] : e.k === 'fn' && e.f === 'sqrt' ? [e.a, div(num(1), num(2))] : [e, num(1)]);

function simpMul(a: E, b: E): E {
  // pull negatives out
  if (a.k === 'neg') return neg(simpMul(a.a, b));
  if (b.k === 'neg') return neg(simpMul(a, b.a));
  if (isNum(a, 0) || isNum(b, 0)) return num(0);
  if (isNum(a, 1)) return b;
  if (isNum(b, 1)) return a;
  if (a.k === 'num' && a.v < 0) return neg(simpMul(num(-a.v), b));
  if (b.k === 'num' && b.v < 0) return neg(simpMul(a, num(-b.v)));
  // fractions: a·(p/q) → (a·p)/q
  if (b.k === 'div') return simp1(div(simpMul(a, b.a), b.b));
  if (a.k === 'div') return simp1(div(simpMul(a.a, b), a.b));
  const fs = [...factors(a), ...factors(b)];
  // numeric coefficient
  let coef: [number, number] = [1, 1];
  const rest: E[] = [];
  for (const f of fs) {
    const r = ratOf(f);
    if (r) { const c = ratOp(coef, r, 'mul'); const cr = c && ratOf(c); if (cr) { coef = cr; continue; } }
    rest.push(f);
  }
  // combine equal bases: x·x² → x³
  const merged: E[] = [];
  for (const f of rest) {
    const [b1, e1] = baseExp(f);
    const idx = merged.findIndex((g) => same(baseExp(g)[0], b1) && (hasVar(b1) || b1.k === 'sym'));
    if (idx >= 0) {
      const [, e0] = baseExp(merged[idx]!);
      merged[idx] = simp1(pow(b1, simp(add(e0, e1))));
    } else merged.push(f);
  }
  const fl = merged.filter((f) => !isNum(f, 1));
  // order: numbers, then constants (π, e…), then the rest in original order
  fl.sort((p, q) => rank(p) - rank(q));
  const body: E | null = fl.length ? fl.reduce((s, f) => mul(s, f)) : null;
  const c = ratE(coef[0], coef[1]);
  if (coef[0] === 0) return num(0);
  if (!body) return c;
  if (coef[0] === 1 && coef[1] === 1) return body;
  if (coef[0] === -1 && coef[1] === 1) return neg(body);
  if (coef[1] !== 1) { // (p/q)·body → p·body / q
    const p = coef[0];
    const top = Math.abs(p) === 1 ? body : mul(num(Math.abs(p)), body);
    const r = div(top, num(coef[1]));
    return p < 0 ? neg(r) : r;
  }
  return coef[0] < 0 ? neg(mul(num(-coef[0]), body)) : mul(num(coef[0]), body);
}
const rank = (e: E) => (e.k === 'num' ? 0 : !hasVar(e) ? 1 : e.k === 'sym' || (e.k === 'pow' && e.a.k === 'sym' && hasVar(e.a)) ? 2 : 3);

function simpDiv(a: E, b: E): E {
  if (isNum(b, 1)) return a;
  if (isNum(a, 0)) return num(0);
  if (a.k === 'neg') return neg(simpDiv(a.a, b));
  if (b.k === 'neg') return neg(simpDiv(a, b.a));
  if (same(a, b)) return num(1);
  const ra = ratOf(a), rb = ratOf(b);
  if (ra && rb) { const r = ratOp(ra, rb, 'div'); if (r) return r; }
  if (a.k === 'div') return simpDiv(a.a, simpMul(a.b, b));
  if (b.k === 'div') return simpDiv(simpMul(a, b.b), b.a);
  // cancel common numeric factor and equal factors
  const fa = factors(a), fb = factors(b);
  let changed = false;
  for (let i = 0; i < fa.length; i++) {
    const [ba, ea] = baseExp(fa[i]!);
    const j = fb.findIndex((g) => same(baseExp(g)[0], ba));
    if (j < 0) continue;
    const [, eb] = baseExp(fb[j]!);
    const ra2 = ratOf(ea), rb2 = ratOf(eb);
    if (!ra2 || !rb2) continue;
    const d = ra2[0] / ra2[1] - rb2[0] / rb2[1];
    changed = true;
    if (Math.abs(d) < 1e-12) { fa[i] = num(1); fb[j] = num(1); }
    else if (d > 0) { fa[i] = simp1(pow(ba, simp(sub(ea, eb)))); fb[j] = num(1); }
    else { fa[i] = num(1); fb[j] = simp1(pow(ba, simp(sub(eb, ea)))); }
  }
  // numeric coefficients
  const ca = fa.findIndex((f) => f.k === 'num' && isInt(f.v)), cb = fb.findIndex((f) => f.k === 'num' && isInt(f.v));
  if (ca >= 0 && cb >= 0) {
    const p = (fa[ca] as { v: number }).v, q = (fb[cb] as { v: number }).v, g = gcd(p, q);
    if (g > 1) { fa[ca] = num(p / g); fb[cb] = num(q / g); changed = true; }
  }
  if (changed) {
    const A = fa.reduce((s, f) => simpMul(s, f), num(1) as E);
    const B = fb.reduce((s, f) => simpMul(s, f), num(1) as E);
    if (isNum(B, 1)) return A;
    return div(A, B);
  }
  return div(a, b);
}

function simpPow(a: E, b: E): E {
  if (isNum(b, 0)) return num(1);
  if (isNum(b, 1)) return a;
  if (isNum(a, 1)) return num(1);
  if (isNum(a, 0) && b.k === 'num' && b.v > 0) return num(0);
  if (a.k === 'num' && b.k === 'num' && isInt(a.v) && isInt(b.v)) {
    if (b.v > 0 && Math.abs(Math.pow(a.v, b.v)) < 1e15) return num(Math.pow(a.v, b.v));
    if (b.v < 0 && Math.abs(Math.pow(a.v, -b.v)) < 1e15) return ratE(1, Math.pow(a.v, -b.v));
  }
  if (a.k === 'pow') { const r1 = ratOf(a.b), r2 = ratOf(b); if (r1 && r2) { const r = ratOp(r1, r2, 'mul'); if (r) return simpPow(a.a, r); } }
  if (a.k === 'fn' && a.f === 'sqrt' && isNum(b, 2)) return a.a;
  // |u|^{2k} = u^{2k}
  if (a.k === 'fn' && a.f === 'abs' && b.k === 'num' && Number.isInteger(b.v) && b.v % 2 === 0) return simpPow(a.a, b);
  if (a.k === 'sym' && a.n === 'e' && b.k === 'fn' && b.f === 'ln') return b.a;
  // x^(-n) → 1/x^n
  if (b.k === 'neg' && ratOf(b.a)) return simpDiv(num(1), simpPow(a, b.a));
  if (b.k === 'num' && b.v < 0) return simpDiv(num(1), simpPow(a, num(-b.v)));
  // x^(1/2) → sqrt x
  if (b.k === 'div' && isNum(b.a, 1) && isNum(b.b, 2)) return fn('sqrt', a);
  return pow(a, b);
}

function simpAdd(a: E, b: E): E {
  if (isNum(a, 0)) return b;
  if (isNum(b, 0)) return a;
  const ra = ratOf(a), rb = ratOf(b);
  if (ra && rb) { const r = ratOp(ra, rb, 'add'); if (r) return r; }
  if (b.k === 'neg') return simpSub(a, b.a);
  if (b.k === 'num' && b.v < 0) return simpSub(a, num(-b.v));
  if (a.k === 'neg') return simpSub(b, a.a);
  if (a.k === 'sub' && same(a.b, b)) return a.a;
  const ta = term(a), tb = term(b);
  if (same(ta[1], tb[1])) { const c = ratOp(ta[0], tb[0], 'add'); if (c) return simp1(mul(c, ta[1])); }
  return add(a, b);
}

function simpSub(a: E, b: E): E {
  if (isNum(b, 0)) return a;
  if (isNum(a, 0)) return simp1(neg(b));
  if (same(a, b)) return num(0);
  const ra = ratOf(a), rb = ratOf(b);
  if (ra && rb) { const r = ratOp(ra, rb, 'sub'); if (r) return r; }
  if (b.k === 'neg') return simpAdd(a, b.a);
  if (b.k === 'num' && b.v < 0) return simpAdd(a, num(-b.v));
  if (a.k === 'neg') return simp1(neg(simpAdd(a.a, b)));
  if (a.k === 'add' && same(a.a, b)) return a.b;
  if (a.k === 'add' && same(a.b, b)) return a.a;
  const ta = term(a), tb = term(b);
  if (same(ta[1], tb[1])) { const c = ratOp(ta[0], tb[0], 'sub'); if (c) return simp1(mul(c, ta[1])); }
  return sub(a, b);
}

/** c·body split for collecting like terms. */
function term(e: E): [[number, number], E] {
  if (e.k === 'neg') { const [[p, q], b] = term(e.a); return [[-p, q], b]; }
  if (e.k === 'mul') { const r = ratOf(e.a); if (r) return [r, e.b]; }
  if (e.k === 'div' && e.b.k === 'num' && isInt(e.b.v)) { const [[p, q], b] = term(e.a); return [[p, q * e.b.v], b]; }
  return [[1, 1], e];
}

function simpFn(f: Fn, a: E): E {
  const z = isNum(a, 0);
  if (z && (f === 'sin' || f === 'tan' || f === 'asin' || f === 'atan' || f === 'sqrt' || f === 'abs' || f === 'sinh')) return num(0);
  if (z && (f === 'cos' || f === 'cosh')) return num(1);
  if (f === 'ln' && isNum(a, 1)) return num(0);
  if (f === 'ln' && a.k === 'sym' && a.n === 'e') return num(1);
  if (f === 'ln' && a.k === 'pow' && a.a.k === 'sym' && a.a.n === 'e') return a.b;
  if (f === 'sqrt' && a.k === 'num' && isInt(a.v) && a.v >= 0 && Number.isInteger(Math.sqrt(a.v))) return num(Math.sqrt(a.v));
  return fn(f, a);
}

function simp1(e: E): E {
  switch (e.k) {
    case 'num': return e.v < 0 && e.v !== -Infinity ? neg(num(-e.v)) : e;
    case 'sym': return e;
    case 'neg': {
      if (e.a.k === 'neg') return e.a.a;
      if (isNum(e.a, 0)) return num(0);
      return e;
    }
    case 'add': return simpAdd(e.a, e.b);
    case 'sub': return simpSub(e.a, e.b);
    case 'mul': return simpMul(e.a, e.b);
    case 'div': return simpDiv(e.a, e.b);
    case 'pow': return simpPow(e.a, e.b);
    case 'fn': return simpFn(e.f, e.a);
    case 'log': return isNum(e.a, 1) ? num(0) : same(e.a, e.base) ? num(1) : e;
  }
}

function simpOnce(e: E): E {
  switch (e.k) {
    case 'num': case 'sym': return simp1(e);
    case 'neg': case 'fn': return simp1({ ...e, a: simpOnce(e.a) } as E);
    case 'log': return simp1(log(simpOnce(e.base), simpOnce(e.a)));
    default: return simp1({ ...e, a: simpOnce(e.a), b: simpOnce(e.b) } as E);
  }
}

/** Bottom-up rewriting to a fixpoint (bounded). */
export function simp(e: E): E {
  let cur = e;
  for (let i = 0; i < 12; i++) {
    const next = simpOnce(cur);
    if (same(next, cur)) return next;
    cur = next;
  }
  return cur;
}

// ---------- polynomials in x (for limits at infinity) ----------
export function poly(e: E, v = 'x'): number[] | null {
  const P = (t: E): number[] | null => {
    if (!hasVar(t, v)) { const c = evaluate(t, 0, v); return Number.isFinite(c) ? [c] : null; }
    switch (t.k) {
      case 'sym': return [0, 1];
      case 'neg': { const a = P(t.a); return a && a.map((c) => -c); }
      case 'add': case 'sub': {
        const a = P(t.a), b = P(t.b);
        if (!a || !b) return null;
        const n = Math.max(a.length, b.length);
        return Array.from({ length: n }, (_, i) => (a[i] ?? 0) + (t.k === 'add' ? 1 : -1) * (b[i] ?? 0));
      }
      case 'mul': {
        const a = P(t.a), b = P(t.b);
        if (!a || !b) return null;
        const r = Array<number>(a.length + b.length - 1).fill(0);
        a.forEach((x, i) => b.forEach((y, j) => { r[i + j]! += x * y; }));
        return r;
      }
      case 'div': {
        if (hasVar(t.b, v)) return null;
        const a = P(t.a), c = evaluate(t.b, 0, v);
        return a && c ? a.map((x) => x / c) : null;
      }
      case 'pow': {
        if (hasVar(t.b, v)) return null;
        const n = evaluate(t.b, 0, v);
        if (!Number.isInteger(n) || n < 0 || n > 30) return null;
        const a = P(t.a);
        if (!a) return null;
        let r = [1];
        for (let i = 0; i < n; i++) { const s = Array<number>(r.length + a.length - 1).fill(0); r.forEach((x, p) => a.forEach((y, q) => { s[p + q]! += x * y; })); r = s; }
        return r;
      }
      default: return null;
    }
  };
  const r = P(e);
  if (!r) return null;
  while (r.length > 1 && Math.abs(r[r.length - 1]!) < 1e-12) r.pop();
  return r;
}

/** Polynomial coefficients → expression c_n x^n + … + c_0 (integers / small rationals). */
export function polyE(c: number[], v = 'x'): E {
  const x = sym(v);
  let out: E | null = null;
  const asc = c[c.length - 1]! < 0 && (c[0] ?? 0) > 0;
  const order = c.map((_, i) => i);
  if (!asc) order.reverse();
  for (const i of order) {
    const k = c[i]!;
    if (Math.abs(k) < 1e-12) continue;
    const mono: E = i === 0 ? num(Math.abs(k)) : simp(mul(num(Math.abs(k)), i === 1 ? x : pow(x, num(i))));
    const m2 = mono.k === 'num' && !Number.isInteger(mono.v) ? ratFromFloat(mono.v) : mono;
    out = out === null ? (k < 0 ? neg(m2) : m2) : k < 0 ? sub(out, m2) : add(out, m2);
  }
  return out ?? num(0);
}
function ratFromFloat(v: number): E {
  for (let q = 2; q <= 1000; q++) { const p = v * q; if (Math.abs(p - Math.round(p)) < 1e-9) return ratE(Math.round(p), q); }
  return num(v);
}

/** Expand polynomial numerators/denominators and whole polynomials when that is shorter or cleaner. */
export function tidy(e: E, v = 'x'): E {
  const nice = (c: number[]) => c.every((k) => Math.abs(k * 1000 - Math.round(k * 1000)) < 1e-6);
  const T = (t: E): E => {
    if (t.k === 'div') {
      const a = T(t.a), b = T(t.b);
      return simp(div(a, b));
    }
    if (t.k === 'fn') return fn(t.f, T(t.a));
    if (t.k === 'pow' && !hasVar(t.b, v)) return simp(pow(T(t.a), t.b));
    if (t.k === 'neg') return neg(T(t.a));
    if ((t.k === 'add' || t.k === 'sub' || t.k === 'mul') && hasVar(t, v)) {
      const p = poly(t, v);
      if (p && nice(p) && p.length > 1) return polyE(p, v);
    }
    return t;
  };
  return T(e);
}
