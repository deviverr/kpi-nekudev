import { describe, it, expect } from 'vitest';
import { minimize, primeImplicants, covers, cubeLiterals, formDnf, formCnf, kmapLayout, cellMinterm, cubeRects, type Cube } from '../../src/tools/kdm/minimize';
import { parse, evaluate, envOf } from '../../src/tools/kdm/logic';

/** Independent reference: minimum total literals over ALL implicant covers (memoised set cover). */
function bruteMinLiterals(n: number, on: number[], dc: number[]): number {
  const N = 1 << n, allowed = new Set([...on, ...dc]);
  const cubes: Cube[] = [];
  for (let mask = 0; mask < N; mask++) for (let val = 0; val < N; val++) {
    if ((val & ~mask) !== 0) continue;
    let ok = true;
    for (let m = 0; m < N && ok; m++) if ((m & mask) === val && !allowed.has(m)) ok = false;
    if (ok) cubes.push({ mask, val });
  }
  const need = on.filter((m) => !dc.includes(m));
  const idx = new Map(need.map((m, i) => [m, i]));
  const cubeBits = cubes.map((c) => need.reduce((b, m) => (covers(c, m) ? b | (1 << idx.get(m)!) : b), 0));
  const memo = new Map<number, number>();
  const g = (left: number): number => {
    if (!left) return 0;
    const hit = memo.get(left);
    if (hit !== undefined) return hit;
    const low = left & -left;
    let best = Infinity;
    cubes.forEach((c, i) => { if (cubeBits[i]! & low) best = Math.min(best, cubeLiterals(c) + g(left & ~cubeBits[i]!)); });
    memo.set(left, best);
    return best;
  };
  return g((1 << need.length) - 1);
}

function check(n: number, on: number[], dc: number[]) {
  const r = minimize(n, on, dc);
  const vars = ['a', 'b', 'c', 'd'].slice(0, n);
  for (let m = 0; m < 1 << n; m++) {
    if (dc.includes(m)) continue;
    const got = r.cover.some((c) => covers(c, m)) ? 1 : 0;
    expect(got).toBe(on.includes(m) ? 1 : 0);
  }
  // printed form evaluates the same
  const f = parse(formDnf(r.cover, vars));
  for (let m = 0; m < 1 << n; m++) if (!dc.includes(m)) expect(evaluate(f, envOf(vars, m))).toBe(on.includes(m) ? 1 : 0);
  expect(r.literals).toBe(bruteMinLiterals(n, on, dc));
  return r;
}

describe('Quine–McCluskey + exact cover', () => {
  it('hand-checked examples', () => {
    // f = ∨(0,1,2,5,6,7) (3 vars): classic cyclic core, minimal = 6 literals (3 terms of 2)
    const r = check(3, [0, 1, 2, 5, 6, 7], []);
    expect(r.cover).toHaveLength(3);
    expect(r.literals).toBe(6);
    expect(r.primes).toHaveLength(6);
    // f = ∨(0,2,8,10) → ¬b¬d (corners)
    const c = minimize(4, [0, 2, 8, 10]);
    expect(formDnf(c.cover, ['a', 'b', 'c', 'd'])).toBe('¬b∧¬d');
    // majority
    expect(formDnf(minimize(3, [3, 5, 6, 7]).cover, ['a', 'b', 'c']).split(' ∨ ').sort()).toEqual(['a∧b', 'a∧c', 'b∧c']);
    // with don't cares: on = 1,3,5 ; dc = 7 → c
    expect(formDnf(minimize(3, [1, 3, 5], [7]).cover, ['a', 'b', 'c'])).toBe('c');
    // constants
    expect(formDnf(minimize(2, []).cover, ['a', 'b'])).toBe('0');
    expect(formDnf(minimize(2, [0, 1, 2, 3]).cover, ['a', 'b'])).toBe('1');
    // МКНФ from zeros: f = a ∨ b → zeros {0} → (a ∨ b)
    expect(formCnf(minimize(2, [0]).cover, ['a', 'b'])).toBe('a ∨ b');
    expect(formCnf(minimize(3, [0, 1]).cover, ['a', 'b', 'c'])).toBe('a ∨ b');
  });
  it('prime implicants of ∨(4,8,10,11,12,15) + d(9,14)', () => {
    const p = primeImplicants(4, [4, 8, 10, 11, 12, 15], [9, 14]);
    expect(p.map((c) => formDnf([c], ['a', 'b', 'c', 'd'])).sort()).toEqual(['a∧c', 'a∧¬b', 'a∧¬d', 'b∧¬c∧¬d'].sort());
  });
  it('all 256 three-variable functions are minimal', () => {
    for (let f = 0; f < 256; f++) check(3, Array.from({ length: 8 }, (_, i) => i).filter((i) => (f >> i) & 1), []);
  });
  it('300 random four-variable functions (with don’t-cares) are minimal', () => {
    let s = 12345;
    const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
    for (let k = 0; k < 300; k++) {
      const on: number[] = [], dc: number[] = [];
      for (let m = 0; m < 16; m++) { const x = r(); if (x < 0.45) on.push(m); else if (k % 2 && x < 0.55) dc.push(m); }
      check(4, on, dc);
    }
  });
});

describe('Karnaugh geometry', () => {
  it('Gray code layout', () => {
    const L = kmapLayout(4);
    expect([0, 1, 2, 3].map((c) => cellMinterm(L, 0, c))).toEqual([0, 1, 3, 2]);
    expect([0, 1, 2, 3].map((r) => cellMinterm(L, r, 0))).toEqual([0, 4, 12, 8]);
    expect(cellMinterm(kmapLayout(3), 1, 2)).toBe(7);
    expect(cellMinterm(kmapLayout(2), 1, 0)).toBe(2);
  });
  it('wraparound and corners split into open rectangles', () => {
    const L = kmapLayout(4);
    const corners = cubeRects({ mask: 0b0101, val: 0 }, L); // ¬b¬d
    expect(corners).toHaveLength(4);
    expect(corners.every((q) => q.r.openLo || q.r.openHi)).toBe(true);
    const side = cubeRects({ mask: 0b0001, val: 0 }, L); // ¬d: columns 00 and 10
    expect(side).toHaveLength(2);
    expect(side[0]!.c).toMatchObject({ a: 0, b: 0, openLo: true });
    expect(side[1]!.c).toMatchObject({ a: 3, b: 3, openHi: true });
    const mid = cubeRects({ mask: 0b0101, val: 0b0101 }, L); // b d: rows 01,11 cols 01,11
    expect(mid).toEqual([{ r: { a: 1, b: 2, openLo: false, openHi: false }, c: { a: 1, b: 2, openLo: false, openHi: false } }]);
    expect(cubeRects({ mask: 0, val: 0 }, L)).toHaveLength(1);
  });
});

describe('accessible negation in HTML output', () => {
  const textOf = (html: string) => html.replace(/<[^>]+>/g, '');
  it('overline terms carry a hidden ¬ so screen readers read the negation', () => {
    const r = minimize(4, [0, 2, 5, 7, 8, 10, 13, 15], []);
    const html = formDnf(r.cover, ['x1', 'x2', 'x3', 'x4'], 'html');
    expect(html).toContain('sr-neg');
    const t = textOf(html).replace(/\s+/g, '');
    expect(t.split('∨').sort()).toEqual(['x2x4', '¬x2¬x4']);
  });
});
