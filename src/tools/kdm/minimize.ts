// Quine–McCluskey prime implicants + exact minimum cover (branch and bound, equivalent to Petrick),
// and Karnaugh-map geometry for 2–4 variables.
// A cube is {mask, val}: bit (n-1-j) of mask is set when variable j appears in the term, val gives its value.

import { varStr, negStr, type Style } from './logic';

export interface Cube { mask: number; val: number }
export interface MinResult {
  primes: Cube[];
  essential: Cube[];
  cover: Cube[];
  literals: number;
}

const pop = (x: number) => { let c = 0; while (x) { x &= x - 1; c++; } return c; };
export const cubeLiterals = (c: Cube) => pop(c.mask);
export const covers = (c: Cube, m: number) => (m & c.mask) === c.val;
export const cubeKey = (c: Cube) => `${c.mask}:${c.val}`;
export function cubeCells(c: Cube, n: number): number[] {
  const out: number[] = [];
  for (let m = 0; m < 1 << n; m++) if (covers(c, m)) out.push(m);
  return out;
}

export function primeImplicants(n: number, on: number[], dc: number[] = []): Cube[] {
  const full = (1 << n) - 1;
  let cur = new Map<string, Cube>();
  for (const m of new Set([...on, ...dc])) cur.set(`${full}:${m}`, { mask: full, val: m });
  const primes = new Map<string, Cube>();
  while (cur.size) {
    const list = [...cur.values()];
    const used = new Set<string>();
    const next = new Map<string, Cube>();
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!, b = list[j]!;
        if (a.mask !== b.mask) continue;
        const d = a.val ^ b.val;
        if (d && (d & (d - 1)) === 0) {
          const c = { mask: a.mask & ~d, val: a.val & ~d };
          next.set(cubeKey(c), c);
          used.add(cubeKey(a)); used.add(cubeKey(b));
        }
      }
    }
    for (const c of list) if (!used.has(cubeKey(c))) primes.set(cubeKey(c), c);
    cur = next;
  }
  return [...primes.values()].sort((a, b) => pop(a.mask) - pop(b.mask) || b.mask - a.mask || a.val - b.val);
}

/** Minimum-literal cover of `on` by implicants of on ∪ dc (ties: fewer terms). */
export function minimize(n: number, on: number[], dc: number[] = []): MinResult {
  const onSet = [...new Set(on)].filter((m) => !dc.includes(m)).sort((a, b) => a - b);
  const primes = primeImplicants(n, onSet, dc);
  if (!onSet.length) return { primes: [], essential: [], cover: [], literals: 0 };
  const byM = onSet.map((m) => primes.filter((p) => covers(p, m)));
  const essential: Cube[] = [];
  byM.forEach((ps) => { if (ps.length === 1 && !essential.includes(ps[0]!)) essential.push(ps[0]!); });

  let best: Cube[] | null = null, bestCost = Infinity;
  const minPrime = Math.min(...primes.map((p) => cubeLiterals(p) * 64 + 1));
  function solve(left: number[], chosen: Cube[], c: number) {
    if (c >= bestCost) return;
    if (!left.length) { best = chosen.slice(); bestCost = c; return; }
    if (c + minPrime >= bestCost) return;
    let pick = left[0]!, cands = primes.filter((p) => covers(p, pick));
    for (const m of left) {
      const cs = primes.filter((p) => covers(p, m));
      if (cs.length < cands.length) { pick = m; cands = cs; }
    }
    for (const p of [...cands].sort((a, b) => cubeLiterals(a) - cubeLiterals(b))) {
      chosen.push(p);
      solve(left.filter((m) => !covers(p, m)), chosen, c + cubeLiterals(p) * 64 + 1);
      chosen.pop();
    }
  }
  solve(onSet, [], 0);
  const cover = (best ?? []) as Cube[];
  return { primes, essential, cover, literals: cover.reduce((s, c) => s + cubeLiterals(c), 0) };
}

// ---------- printing ----------
/** Conjunction for МДНФ (cube of ones). */
export function termDnf(c: Cube, vars: string[], style: Style): string {
  const n = vars.length;
  const lits = vars.flatMap((v, j) => {
    const b = 1 << (n - 1 - j);
    if (!(c.mask & b)) return [];
    const s = varStr(v, style);
    return [c.val & b ? s : negStr(s, style, true)];
  });
  return lits.length ? lits.join(style === 'plain' ? '∧' : style === 'latex' ? ' ' : '') : '1';
}
/** Disjunction for МКНФ (cube of zeros: variable = 0 gives x, = 1 gives ¬x). */
export function termCnf(c: Cube, vars: string[], style: Style): string {
  const n = vars.length;
  const lits = vars.flatMap((v, j) => {
    const b = 1 << (n - 1 - j);
    if (!(c.mask & b)) return [];
    const s = varStr(v, style);
    return [c.val & b ? negStr(s, style, true) : s];
  });
  return lits.length ? lits.join(style === 'latex' ? ' \\lor ' : ' ∨ ') : '0';
}
export function formDnf(cover: Cube[], vars: string[], style: Style = 'plain'): string {
  if (!cover.length) return '0';
  return cover.map((c) => termDnf(c, vars, style)).join(style === 'latex' ? ' \\lor ' : ' ∨ ');
}
export function formCnf(cover: Cube[], vars: string[], style: Style = 'plain'): string {
  if (!cover.length) return '1';
  const wrap = (c: Cube, s: string) => (cubeLiterals(c) > 1 && cover.length > 1 ? (style === 'latex' ? `\\left(${s}\\right)` : `(${s})`) : s);
  return cover.map((c) => wrap(c, termCnf(c, vars, style))).join(style === 'plain' ? ' ∧ ' : style === 'latex' ? ' ' : ' ');
}

// ---------- Karnaugh geometry ----------
export const GRAY2 = [0, 1, 3, 2];
export interface KLayout { n: number; rowBits: number; colBits: number; rowCodes: number[]; colCodes: number[] }

export function kmapLayout(n: number): KLayout {
  const rowBits = n === 4 ? 2 : 1, colBits = n - rowBits;
  const codes = (b: number) => (b === 2 ? GRAY2 : [0, 1]);
  return { n, rowBits, colBits, rowCodes: codes(rowBits), colCodes: codes(colBits) };
}
export const cellMinterm = (L: KLayout, r: number, c: number) => (L.rowCodes[r]! << L.colBits) | L.colCodes[c]!;

export interface Seg { a: number; b: number; openLo: boolean; openHi: boolean }
export interface Rect { r: Seg; c: Seg }

/** Split a set of cyclic indices 0..len-1 into contiguous segments; wrapped parts are open at the map edge. */
function segments(idx: number[], len: number): Seg[] {
  if (idx.length === len) return [{ a: 0, b: len - 1, openLo: false, openHi: false }];
  const s = new Set(idx);
  const runs: Seg[] = [];
  for (let i = 0; i < len; i++) {
    if (!s.has(i) || s.has(i - 1)) continue;
    let j = i;
    while (s.has(j + 1)) j++;
    runs.push({ a: i, b: j, openLo: false, openHi: false });
  }
  if (runs.length === 2 && runs[0]!.a === 0 && runs[1]!.b === len - 1) { runs[0]!.openLo = true; runs[1]!.openHi = true; }
  return runs;
}

export function cubeRects(c: Cube, L: KLayout): Rect[] {
  const rowMask = ((1 << L.rowBits) - 1) << L.colBits, colMask = (1 << L.colBits) - 1;
  const rows = L.rowCodes.flatMap((code, r) => (((code << L.colBits) & c.mask & rowMask) === (c.val & rowMask) ? [r] : []));
  const cols = L.colCodes.flatMap((code, i) => ((code & c.mask & colMask) === (c.val & colMask) ? [i] : []));
  const rs = segments(rows, L.rowCodes.length), cs = segments(cols, L.colCodes.length);
  return rs.flatMap((r) => cs.map((cc) => ({ r, c: cc })));
}
