// Set expressions over A, B, C and Venn-diagram regions.
// Precedence (highest first): complement (prefix ¬ ! ~, postfix ' ′ or overline) > ∩ (n & * ·, juxtaposition AB)
// > ∪ (u + |), \ (- ∖), Δ (^ d ⊕), all left-associative at the same level.
// Constants: U (universe), ∅ / Ø / 0 (empty set).
// Region index for k sets: bit (k-1-j) = membership in set j, e.g. for 3 sets region 0b101 = A ∩ B̄ ∩ C.

export type SNode =
  | { t: 'set'; name: 'A' | 'B' | 'C' }
  | { t: 'U' } | { t: 'E' }
  | { t: 'comp'; a: SNode }
  | { t: 'bin'; op: 'u' | 'n' | 'd' | 's'; a: SNode; b: SNode };

export class SetParseError extends Error {
  pos: number;
  constructor(msg: string, pos: number) { super(msg); this.pos = pos; }
}

type Tok = { k: 'set'; name: 'A' | 'B' | 'C'; pos: number } | { k: 'U' | 'E' | 'pre' | 'post' | '(' | ')'; pos: number } | { k: 'op'; op: 'u' | 'n' | 'd' | 's'; pos: number };

const SYM: [string, Tok['k'] | 'u' | 'n' | 'd' | 's'][] = [
  ['∪', 'u'], ['u', 'u'], ['+', 'u'], ['|', 'u'], ['∨', 'u'],
  ['∩', 'n'], ['n', 'n'], ['&', 'n'], ['*', 'n'], ['·', 'n'], ['∧', 'n'],
  ['\\', 'd'], ['-', 'd'], ['∖', 'd'], ['−', 'd'],
  ['Δ', 's'], ['∆', 's'], ['△', 's'], ['^', 's'], ['d', 's'], ['⊕', 's'],
  ['¬', 'pre'], ['!', 'pre'], ['~', 'pre'], ["'", 'post'], ['′', 'post'], ['̅', 'post'], ['̄', 'post'],
  ['U', 'U'], ['𝕌', 'U'], ['∅', 'E'], ['Ø', 'E'], ['ø', 'E'], ['0', 'E'],
  ['(', '('], [')', ')'], ['[', '('], [']', ')'],
];

export function tokenizeSet(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i]!;
    if (/\s/.test(ch)) { i++; continue; }
    if (/[ABCabc]/.test(ch)) { out.push({ k: 'set', name: ch.toUpperCase() as 'A' | 'B' | 'C', pos: i }); i++; continue; }
    const m = SYM.find(([t]) => s.startsWith(t, i));
    if (!m) throw new SetParseError(`unexpected ${ch}`, i);
    const [t, k] = m;
    if (k === 'u' || k === 'n' || k === 'd' || k === 's') out.push({ k: 'op', op: k, pos: i });
    else out.push({ k, pos: i } as Tok);
    i += t.length;
  }
  return out;
}

export function parseSet(s: string): SNode {
  const toks = tokenizeSet(s);
  if (!toks.length) throw new SetParseError('empty', 0);
  let p = 0;
  const peek = () => toks[p];
  const starts = (t: Tok | undefined) => !!t && (t.k === 'set' || t.k === 'U' || t.k === 'E' || t.k === '(' || t.k === 'pre');
  function low(): SNode {
    let a = inter();
    for (;;) {
      const t = peek();
      if (t && t.k === 'op' && t.op !== 'n') { p++; a = { t: 'bin', op: t.op, a, b: inter() }; } else return a;
    }
  }
  function inter(): SNode {
    let a = unary();
    for (;;) {
      const t = peek();
      if (t && t.k === 'op' && t.op === 'n') { p++; a = { t: 'bin', op: 'n', a, b: unary() }; }
      else if (starts(t)) a = { t: 'bin', op: 'n', a, b: unary() };
      else return a;
    }
  }
  function unary(): SNode {
    if (peek()?.k === 'pre') { p++; return { t: 'comp', a: unary() }; }
    let n = primary();
    while (peek()?.k === 'post') { p++; n = { t: 'comp', a: n }; }
    return n;
  }
  function primary(): SNode {
    const t = peek();
    if (!t) throw new SetParseError('unexpected end', s.length);
    p++;
    if (t.k === 'set') return { t: 'set', name: t.name };
    if (t.k === 'U') return { t: 'U' };
    if (t.k === 'E') return { t: 'E' };
    if (t.k === '(') {
      const e = low();
      const c = peek();
      if (!c || c.k !== ')') throw new SetParseError('missing )', c ? c.pos : s.length);
      p++;
      return e;
    }
    throw new SetParseError('unexpected token', t.pos);
  }
  const e = low();
  if (p < toks.length) throw new SetParseError('unexpected token', toks[p]!.pos);
  return e;
}

export function setsUsed(n: SNode, acc = new Set<string>()): Set<string> {
  if (n.t === 'set') acc.add(n.name);
  else if (n.t === 'comp') setsUsed(n.a, acc);
  else if (n.t === 'bin') { setsUsed(n.a, acc); setsUsed(n.b, acc); }
  return acc;
}

/** Bitmask over the 2^k regions (bit r set = region r belongs to the result). */
export function regionsMask(n: SNode, k: 2 | 3): number {
  const R = 1 << k, full = (1 << R) - 1;
  const setMask = (j: number) => { let m = 0; for (let r = 0; r < R; r++) if ((r >> (k - 1 - j)) & 1) m |= 1 << r; return m; };
  const go = (x: SNode): number => {
    switch (x.t) {
      case 'set': { const j = 'ABC'.indexOf(x.name); return j < k ? setMask(j) : 0; }
      case 'U': return full;
      case 'E': return 0;
      case 'comp': return full & ~go(x.a);
      case 'bin': {
        const a = go(x.a), b = go(x.b);
        return x.op === 'u' ? a | b : x.op === 'n' ? a & b : x.op === 'd' ? a & ~b : a ^ b;
      }
    }
  };
  return go(n);
}

/** Direct membership evaluation (used by elements mode and as a reference in tests). */
export function member(n: SNode, inA: boolean, inB: boolean, inC: boolean): boolean {
  switch (n.t) {
    case 'set': return n.name === 'A' ? inA : n.name === 'B' ? inB : inC;
    case 'U': return true;
    case 'E': return false;
    case 'comp': return !member(n.a, inA, inB, inC);
    case 'bin': {
      const a = member(n.a, inA, inB, inC), b = member(n.b, inA, inB, inC);
      return n.op === 'u' ? a || b : n.op === 'n' ? a && b : n.op === 'd' ? a && !b : a !== b;
    }
  }
}

export const regionList = (mask: number, k: 2 | 3) => Array.from({ length: 1 << k }, (_, r) => r).filter((r) => (mask >> r) & 1);

export function regionLabel(r: number, k: 2 | 3, style: 'plain' | 'html' = 'plain'): string {
  return 'ABC'.slice(0, k).split('').map((s, j) => {
    const inS = (r >> (k - 1 - j)) & 1;
    if (inS) return s;
    return style === 'html' ? `<span class="ov"><span class="sr-only sr-neg">¬</span>${s}</span>` : `${s}'`;
  }).join(' ∩ ');
}

const PREC = { u: 1, d: 1, s: 1, n: 2 } as const;
const OPS = { u: '∪', n: '∩', d: '\\', s: 'Δ' } as const;
export function showSet(n: SNode): string {
  switch (n.t) {
    case 'set': return n.name;
    case 'U': return 'U';
    case 'E': return '∅';
    case 'comp': return n.a.t === 'set' || n.a.t === 'U' || n.a.t === 'E' || n.a.t === 'comp' ? `${showSet(n.a)}'` : `(${showSet(n.a)})'`;
    case 'bin': {
      const w = (c: SNode, right: boolean) => {
        const s = showSet(c);
        if (c.t !== 'bin') return s;
        const need = PREC[c.op] < PREC[n.op] || (PREC[c.op] === PREC[n.op] && (right || c.op !== n.op));
        return need ? `(${s})` : s;
      };
      return `${w(n.a, false)} ${OPS[n.op]} ${w(n.b, true)}`;
    }
  }
}

export function parseList(s: string): string[] {
  return [...new Set(s.replace(/[{}]/g, ' ').split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))];
}

/** Elements mode: the resulting set for concrete A, B, C (universe defaults to A ∪ B ∪ C). */
export function evalElements(n: SNode, A: string[], B: string[], C: string[], U?: string[]): string[] {
  const uni = U && U.length ? U : [...new Set([...A, ...B, ...C])];
  const a = new Set(A), b = new Set(B), c = new Set(C);
  return uni.filter((x) => member(n, a.has(x), b.has(x), c.has(x)));
}
