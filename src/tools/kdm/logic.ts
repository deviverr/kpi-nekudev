// Boolean formulas: parser, truth tables, normal forms, Zhegalkin polynomial, Post classes.
//
// Precedence (highest first), all binary operators left-associative except →:
//   1. ¬ (prefix ¬ ! ~ NOT; postfix ' or combining overline)
//   2. ∧ & && * · AND, juxtaposition (ab = a∧b), | Sheffer (↑ NAND)
//   3. ∨ || + | OR, ⊕ ^ XOR, ↓ Pierce (NOR)
//   4. → -> => (right-associative: a→b→c = a→(b→c))
//   5. ↔ <-> <=> = ≡
// ASCII `|` means ∨ (as in programming); type `↑` or NAND for the Sheffer stroke.
// Rows of a truth table are numbered with the first variable as the most significant bit.

export type Op = 'and' | 'or' | 'xor' | 'imp' | 'eq' | 'nand' | 'nor';
export type Node =
  | { t: 'var'; name: string }
  | { t: 'const'; v: 0 | 1 }
  | { t: 'not'; a: Node }
  | { t: 'bin'; op: Op; a: Node; b: Node };

export class ParseError extends Error {
  pos: number;
  constructor(msg: string, pos: number) { super(msg); this.pos = pos; }
}

type Tok =
  | { k: 'var'; name: string; pos: number }
  | { k: 'const'; v: 0 | 1; pos: number }
  | { k: 'op'; op: Op; pos: number }
  | { k: 'not'; pos: number }
  | { k: 'post'; pos: number }
  | { k: '('; pos: number }
  | { k: ')'; pos: number };

const KW: Record<string, Op | 'not'> = { NOT: 'not', AND: 'and', OR: 'or', XOR: 'xor', NAND: 'nand', NOR: 'nor', IMP: 'imp', EQ: 'eq' };
const SYM: [string, Op | 'not' | 'post'][] = [
  ['<->', 'eq'], ['<=>', 'eq'], ['->', 'imp'], ['=>', 'imp'], ['&&', 'and'], ['||', 'or'], ['==', 'eq'],
  ['¬', 'not'], ['!', 'not'], ['~', 'not'], ["'", 'post'], ['′', 'post'], ['̅', 'post'], ['̄', 'post'],
  ['∧', 'and'], ['&', 'and'], ['*', 'and'], ['·', 'and'], ['⋅', 'and'],
  ['∨', 'or'], ['|', 'or'], ['+', 'or'], ['⊕', 'xor'], ['^', 'xor'],
  ['→', 'imp'], ['⇒', 'imp'], ['⊃', 'imp'], ['↔', 'eq'], ['⇔', 'eq'], ['≡', 'eq'], ['=', 'eq'],
  ['↑', 'nand'], ['↓', 'nor'],
];

export function tokenize(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i]!;
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '(' || ch === '[') { out.push({ k: '(', pos: i }); i++; continue; }
    if (ch === ')' || ch === ']') { out.push({ k: ')', pos: i }); i++; continue; }
    if (ch === '0' || ch === '1') { out.push({ k: 'const', v: ch === '1' ? 1 : 0, pos: i }); i++; continue; }
    const m = /^[A-Za-z]+[0-9]*/.exec(s.slice(i));
    if (m) {
      const run = m[0];
      const letters = /^[A-Za-z]+/.exec(run)![0];
      const kw = KW[letters.toUpperCase()];
      if (kw && letters.length >= 2 && letters.length === run.length) {
        out.push(kw === 'not' ? { k: 'not', pos: i } : { k: 'op', op: kw, pos: i });
      } else {
        // every letter is a variable; trailing digits belong to the last letter (x1, ax2 = a x2)
        for (let j = 0; j < letters.length; j++) {
          const last = j === letters.length - 1;
          out.push({ k: 'var', name: last ? letters[j]! + run.slice(letters.length) : letters[j]!, pos: i + j });
        }
      }
      i += run.length;
      continue;
    }
    const sym = SYM.find(([t]) => s.startsWith(t, i));
    if (!sym) throw new ParseError(`unexpected ${ch}`, i);
    const [t, k] = sym;
    if (k === 'not') out.push({ k: 'not', pos: i });
    else if (k === 'post') out.push({ k: 'post', pos: i });
    else out.push({ k: 'op', op: k, pos: i });
    i += t.length;
  }
  return out;
}

const LEVEL: Record<Op, number> = { eq: 1, imp: 2, or: 3, xor: 3, nor: 3, and: 4, nand: 4 };

export function parse(s: string): Node {
  const toks = tokenize(s);
  if (!toks.length) throw new ParseError('empty', 0);
  let p = 0;
  const peek = () => toks[p];
  const startsPrimary = (t: Tok | undefined) => !!t && (t.k === 'var' || t.k === 'const' || t.k === '(' || t.k === 'not');

  function level(lv: number): Node {
    if (lv === 5) return unary();
    if (lv === 2) {
      const a = level(3);
      const t = peek();
      if (t && t.k === 'op' && t.op === 'imp') { p++; return { t: 'bin', op: 'imp', a, b: level(2) }; }
      return a;
    }
    let a = level(lv + 1);
    for (;;) {
      const t = peek();
      if (t && t.k === 'op' && LEVEL[t.op] === lv) { p++; a = { t: 'bin', op: t.op, a, b: level(lv + 1) }; continue; }
      if (lv === 4 && startsPrimary(t)) { a = { t: 'bin', op: 'and', a, b: level(5) }; continue; }
      return a;
    }
  }
  function unary(): Node {
    const t = peek();
    if (t && t.k === 'not') { p++; return { t: 'not', a: unary() }; }
    let n = primary();
    while (peek()?.k === 'post') { p++; n = { t: 'not', a: n }; }
    return n;
  }
  function primary(): Node {
    const t = peek();
    if (!t) throw new ParseError('unexpected end', s.length);
    p++;
    if (t.k === 'var') return { t: 'var', name: t.name };
    if (t.k === 'const') return { t: 'const', v: t.v };
    if (t.k === '(') {
      const e = level(1);
      const c = peek();
      if (!c || c.k !== ')') throw new ParseError('missing )', c ? c.pos : s.length);
      p++;
      return e;
    }
    throw new ParseError('unexpected token', t.pos);
  }
  const e = level(1);
  if (p < toks.length) throw new ParseError('unexpected token', toks[p]!.pos);
  return e;
}

function varKey(v: string): [string, number] {
  const m = /^([A-Za-z]+)(\d*)$/.exec(v)!;
  return [m[1]!, m[2] ? Number(m[2]) : -1];
}
export function sortVars(vs: Iterable<string>): string[] {
  return [...new Set(vs)].sort((a, b) => {
    const [la, na] = varKey(a), [lb, nb] = varKey(b);
    return la < lb ? -1 : la > lb ? 1 : na - nb;
  });
}

export function varsOf(n: Node, acc = new Set<string>()): Set<string> {
  if (n.t === 'var') acc.add(n.name);
  else if (n.t === 'not') varsOf(n.a, acc);
  else if (n.t === 'bin') { varsOf(n.a, acc); varsOf(n.b, acc); }
  return acc;
}

export function applyOp(op: Op, a: number, b: number): 0 | 1 {
  switch (op) {
    case 'and': return (a & b) as 0 | 1;
    case 'or': return (a | b) as 0 | 1;
    case 'xor': return (a ^ b) as 0 | 1;
    case 'imp': return (a && !b ? 0 : 1);
    case 'eq': return (a === b ? 1 : 0);
    case 'nand': return (a & b ? 0 : 1);
    case 'nor': return (a | b ? 0 : 1);
  }
}

export function evaluate(n: Node, env: Record<string, number>): 0 | 1 {
  switch (n.t) {
    case 'var': return (env[n.name] ? 1 : 0);
    case 'const': return n.v;
    case 'not': return evaluate(n.a, env) ? 0 : 1;
    case 'bin': return applyOp(n.op, evaluate(n.a, env), evaluate(n.b, env));
  }
}

export function envOf(vars: string[], row: number): Record<string, number> {
  const n = vars.length, env: Record<string, number> = {};
  vars.forEach((v, j) => { env[v] = (row >> (n - 1 - j)) & 1; });
  return env;
}

export function vectorOf(n: Node, vars: string[]): number[] {
  return Array.from({ length: 1 << vars.length }, (_, i) => evaluate(n, envOf(vars, i)));
}

// ---------- printing ----------
export type Style = 'plain' | 'latex' | 'html';

const OPS: Record<Op, Record<Style, string>> = {
  and: { plain: '∧', latex: '\\land', html: '∧' },
  or: { plain: '∨', latex: '\\lor', html: '∨' },
  xor: { plain: '⊕', latex: '\\oplus', html: '⊕' },
  imp: { plain: '→', latex: '\\to', html: '→' },
  eq: { plain: '↔', latex: '\\leftrightarrow', html: '↔' },
  nand: { plain: '↑', latex: '\\mid', html: '|' },
  nor: { plain: '↓', latex: '\\downarrow', html: '↓' },
};

const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function varStr(name: string, style: Style): string {
  const m = /^([A-Za-z]+)(\d+)$/.exec(name);
  if (!m) return style === 'html' ? `<i>${escHtml(name)}</i>` : name;
  if (style === 'latex') return `${m[1]}_{${m[2]}}`;
  if (style === 'html') return `<i>${m[1]}</i><sub>${m[2]}</sub>`;
  return name;
}

export function negStr(inner: string, style: Style, atomic: boolean): string {
  if (style === 'latex') return `\\overline{${inner}}`;
  if (style === 'html') return atomic ? `<span class="ov"><span class="sr-only sr-neg">¬</span>${inner}</span>` : `¬(${inner})`;
  return atomic ? `¬${inner}` : `¬(${inner})`;
}

const prec = (n: Node) => (n.t === 'bin' ? LEVEL[n.op] : 9);

export function show(n: Node, style: Style = 'plain'): string {
  switch (n.t) {
    case 'var': return varStr(n.name, style);
    case 'const': return String(n.v);
    case 'not': {
      const atomic = n.a.t !== 'bin';
      const inner = show(n.a, style);
      if (style === 'plain' && n.a.t === 'not') return `¬${inner}`;
      return negStr(inner, style, atomic);
    }
    case 'bin': {
      const lv = LEVEL[n.op];
      const wrap = (c: Node, right: boolean) => {
        const s = show(c, style);
        if (c.t !== 'bin') return s;
        const cl = prec(c);
        const need = cl < lv || (cl === lv && (c.op !== n.op || n.op === 'nand' || n.op === 'nor' || (n.op === 'imp' ? !right : right)));
        return need ? (style === 'latex' ? `\\left(${s}\\right)` : `(${s})`) : s;
      };
      return `${wrap(n.a, false)} ${OPS[n.op][style]} ${wrap(n.b, true)}`;
    }
  }
}

/** Non-trivial subformulas in evaluation order (post-order), deduplicated. */
export function subformulas(n: Node): Node[] {
  const out: Node[] = [], seen = new Set<string>();
  const walk = (m: Node) => {
    if (m.t === 'var' || m.t === 'const') return;
    if (m.t === 'not') walk(m.a);
    else { walk(m.a); walk(m.b); }
    const k = show(m);
    if (!seen.has(k)) { seen.add(k); out.push(m); }
  };
  walk(n);
  return out;
}

// ---------- input: formula or vector ----------
export interface Fn { vars: string[]; vec: number[]; ast: Node | null }

export const isVector = (s: string) => {
  const t = s.replace(/[\s,]/g, '');
  return /^[01]+$/.test(t) && t.length >= 2 && (t.length & (t.length - 1)) === 0 && t.length <= 64;
};

export function readInput(s: string, maxVars = 6): Fn {
  if (isVector(s)) {
    const t = s.replace(/[\s,]/g, '');
    const n = Math.log2(t.length);
    return { vars: Array.from({ length: n }, (_, i) => `x${i + 1}`), vec: [...t].map(Number), ast: null };
  }
  const ast = parse(s);
  const vars = sortVars(varsOf(ast));
  if (vars.length > maxVars) throw new ParseError(`too many variables (${vars.length} > ${maxVars})`, 0);
  return { vars, vec: vectorOf(ast, vars), ast };
}

// ---------- canonical forms ----------
export function minterm(row: number, vars: string[], style: Style): string {
  const n = vars.length;
  return vars.map((v, j) => {
    const s = varStr(v, style);
    return (row >> (n - 1 - j)) & 1 ? s : negStr(s, style, true);
  }).join(style === 'latex' ? ' ' : style === 'plain' ? '∧' : '');
}
export function maxterm(row: number, vars: string[], style: Style): string {
  const n = vars.length;
  const sep = style === 'latex' ? ' \\lor ' : ' ∨ ';
  return vars.map((v, j) => {
    const s = varStr(v, style);
    return (row >> (n - 1 - j)) & 1 ? negStr(s, style, true) : s;
  }).join(sep);
}

const ones = (vec: number[]) => vec.flatMap((x, i) => (x ? [i] : []));
const zeros = (vec: number[]) => vec.flatMap((x, i) => (x ? [] : [i]));

/** ДДНФ; '0' when the function is identically 0 (no ДДНФ). */
export function sdnf(vec: number[], vars: string[], style: Style = 'plain'): string {
  const rows = ones(vec);
  if (!rows.length) return '0';
  if (!vars.length) return '1';
  return rows.map((r) => minterm(r, vars, style)).join(style === 'latex' ? ' \\lor ' : ' ∨ ');
}
/** ДКНФ; '1' when the function is identically 1 (no ДКНФ). */
export function sknf(vec: number[], vars: string[], style: Style = 'plain'): string {
  const rows = zeros(vec);
  if (!rows.length) return '1';
  if (!vars.length) return '0';
  const wrap = (s: string) => (vars.length > 1 ? (style === 'latex' ? `\\left(${s}\\right)` : `(${s})`) : s);
  return rows.map((r) => wrap(maxterm(r, vars, style))).join(style === 'latex' ? ' ' : style === 'plain' ? ' ∧ ' : ' ');
}
export const sdnfNumbers = (vec: number[]) => `∨(${ones(vec).join(', ')})`;
export const sknfNumbers = (vec: number[]) => `∧(${zeros(vec).join(', ')})`;

// ---------- Zhegalkin ----------
/** Triangle: rows[0] = vector, rows[k][i] = rows[k-1][i] ⊕ rows[k-1][i+1]; coefficient of set k is rows[k][0]. */
export function zhegalkinTriangle(vec: number[]): number[][] {
  const rows = [vec.slice()];
  for (let k = 1; k < vec.length; k++) {
    const prev = rows[k - 1]!;
    rows.push(prev.slice(1).map((x, i) => x ^ prev[i]!));
  }
  return rows;
}
export const zhegalkinCoeffs = (vec: number[]) => zhegalkinTriangle(vec).map((r) => r[0]!);

export function monomial(k: number, vars: string[], style: Style): string {
  const n = vars.length;
  const vs = vars.filter((_, j) => (k >> (n - 1 - j)) & 1).map((v) => varStr(v, style));
  return vs.length ? vs.join(style === 'plain' ? '∧' : style === 'latex' ? ' ' : '') : '1';
}
export function zhegalkin(vec: number[], vars: string[], style: Style = 'plain'): string {
  const c = zhegalkinCoeffs(vec);
  const pc = (k: number) => k.toString(2).replace(/0/g, '').length;
  const ks = c.flatMap((x, k) => (x ? [k] : [])).sort((a, b) => pc(a) - pc(b) || b - a);
  const terms = ks.map((k) => monomial(k, vars, style));
  return terms.length ? terms.join(style === 'latex' ? ' \\oplus ' : ' ⊕ ') : '0';
}

// ---------- properties ----------
export interface Props { taut: boolean; contra: boolean; sat: boolean; T0: boolean; T1: boolean; S: boolean; M: boolean; L: boolean; complete: boolean }

export function properties(vec: number[]): Props {
  const N = vec.length;
  const T0 = vec[0] === 0, T1 = vec[N - 1] === 1;
  let S = true, M = true;
  for (let i = 0; i < N; i++) {
    if (vec[i] === vec[N - 1 - i]) S = false;
    for (let j = 0; j < N; j++) if ((i & j) === i && vec[i]! > vec[j]!) M = false;
  }
  const L = zhegalkinCoeffs(vec).every((x, k) => !x || (k & (k - 1)) === 0);
  const taut = vec.every((x) => x === 1), contra = vec.every((x) => x === 0);
  return { taut, contra, sat: !contra, T0, T1, S, M, L, complete: !T0 && !T1 && !S && !M && !L };
}

export const bits = (row: number, n: number) => (n ? row.toString(2).padStart(n, '0') : '');
