import { describe, it, expect } from 'vitest';
import {
  parse, show, evaluate, envOf, vectorOf, readInput, sortVars, varsOf, subformulas, applyOp,
  sdnf, sknf, sdnfNumbers, sknfNumbers, zhegalkin, zhegalkinTriangle, zhegalkinCoeffs, properties, type Node, type Op,
} from '../../src/tools/kdm/logic';

const vec = (s: string) => { const f = readInput(s); return f.vec.join(''); };

describe('parser', () => {
  it('precedence ¬ > ∧ > ∨ > → > ↔', () => {
    expect(show(parse('¬a ∧ b ∨ c → d ↔ e'))).toBe('¬a ∧ b ∨ c → d ↔ e');
    const t = parse('!a & b | c -> d <-> e');
    expect(t.t === 'bin' && t.op).toBe('eq');
    expect(show(parse('a | b & c'))).toBe('a ∨ b ∧ c');
    expect(vec('a | b & c')).toBe(vec('a ∨ (b ∧ c)'));
    expect(vec('a | b & c')).not.toBe(vec('(a ∨ b) ∧ c'));
    expect(vec('!a & b')).toBe(vec('(¬a) ∧ b'));
    expect(vec('a -> b <-> c')).toBe(vec('(a → b) ↔ c'));
  });
  it('→ is right-associative, ∧ ∨ ⊕ left', () => {
    const t = parse('a -> b -> c') as Extract<Node, { t: 'bin' }>;
    expect(t.a).toEqual({ t: 'var', name: 'a' });
    expect(vec('a->b->c')).toBe(vec('a->(b->c)'));
    expect(vec('a->b->c')).not.toBe(vec('(a->b)->c'));
  });
  it('⊕ is at the level of ∨, Sheffer at ∧, Pierce at ∨', () => {
    expect(vec('a ^ b & c')).toBe(vec('a ⊕ (b ∧ c)'));
    expect(vec('a ⊕ b ∨ c')).toBe(vec('(a ⊕ b) ∨ c'));
    expect(vec('a NAND b')).toBe('1110');
    expect(vec('a ↑ b')).toBe('1110');
    expect(vec('a NOR b')).toBe('1000');
    expect(vec('a ↓ b')).toBe('1000');
  });
  it('accepts ASCII and Unicode spellings', () => {
    expect(vec('a*b')).toBe('0001');
    expect(vec('a+b')).toBe('0111');
    expect(vec('a^b')).toBe('0110');
    expect(vec('a=>b')).toBe('1101');
    expect(vec('a<=>b')).toBe('1001');
    expect(vec('~a')).toBe('10');
    expect(vec("a'")).toBe('10');
    expect(vec('a AND NOT b')).toBe('0010');
    expect(vec('ab ∨ c')).toBe(vec('(a ∧ b) ∨ c'));
    expect(vec('x1 x2')).toBe('0001');
    expect(vec('(a|b)(a|c)')).toBe(vec('a ∨ b ∧ c'));
    expect(vec('[a ∨ 0] ∧ 1')).toBe('01');
  });
  it('orders variables and parses x1..x6', () => {
    expect(sortVars(varsOf(parse('x10 ∧ x2 ∨ b ∧ a')))).toEqual(['a', 'b', 'x2', 'x10']);
    expect(readInput('x1 & x2 | x3 & x4 | x5 & x6').vars).toHaveLength(6);
    expect(() => readInput('a&b&c&d&e&f&g')).toThrow(/too many/);
  });
  it('reports errors with position', () => {
    expect(() => parse('a ∧')).toThrow();
    expect(() => parse('(a ∨ b')).toThrow(/missing/);
    expect(() => parse('a $ b')).toThrow();
    try { parse('a ∧ ∧ b'); } catch (e) { expect((e as { pos: number }).pos).toBe(4); }
  });
  it('vector input', () => {
    const f = readInput('01101001');
    expect(f.vars).toEqual(['x1', 'x2', 'x3']);
    expect(f.vec).toEqual([0, 1, 1, 0, 1, 0, 0, 1]);
    expect(f.ast).toBeNull();
    expect(readInput('0110').vars).toEqual(['x1', 'x2']);
  });
  it('subformulas in evaluation order', () => {
    expect(subformulas(parse('¬(a ∧ b) ∨ a ∧ b')).map((n) => show(n))).toEqual(['a ∧ b', '¬(a ∧ b)', '¬(a ∧ b) ∨ a ∧ b']);
  });
});

// ----- random formula generator -----
function rnd(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const OPS: Op[] = ['and', 'or', 'xor', 'imp', 'eq', 'nand', 'nor'];
function randomFormula(r: () => number, vars: string[], depth: number): Node {
  if (depth === 0 || r() < 0.25) return r() < 0.05 ? { t: 'const', v: r() < 0.5 ? 0 : 1 } : { t: 'var', name: vars[Math.floor(r() * vars.length)]! };
  if (r() < 0.2) return { t: 'not', a: randomFormula(r, vars, depth - 1) };
  return { t: 'bin', op: OPS[Math.floor(r() * OPS.length)]!, a: randomFormula(r, vars, depth - 1), b: randomFormula(r, vars, depth - 1) };
}
function bruteEval(n: Node, env: Record<string, number>): number {
  if (n.t === 'var') return env[n.name]!;
  if (n.t === 'const') return n.v;
  if (n.t === 'not') return 1 - bruteEval(n.a, env);
  const a = bruteEval(n.a, env), b = bruteEval(n.b, env);
  return { and: a * b, or: Math.max(a, b), xor: (a + b) % 2, imp: Math.max(1 - a, b), eq: a === b ? 1 : 0, nand: 1 - a * b, nor: 1 - Math.max(a, b) }[n.op];
}

describe('truth table and normal forms on 200 random formulas', () => {
  const r = rnd(42);
  const cases = Array.from({ length: 200 }, (_, i) => {
    const pool = ['a', 'b', 'c', 'd', 'x1', 'x2'].slice(0, 1 + (i % 6));
    return randomFormula(r, pool, 4);
  });
  it('printing round-trips through the parser and the table matches brute force', () => {
    for (const f of cases) {
      const vars = sortVars(varsOf(f));
      const v = vectorOf(f, vars);
      v.forEach((x, i) => expect(x).toBe(bruteEval(f, envOf(vars, i))));
      const re = parse(show(f));
      expect(vectorOf(re, vars)).toEqual(v);
    }
  });
  it('ДДНФ, ДКНФ and the Zhegalkin polynomial equal the function', () => {
    for (const f of cases) {
      const vars = sortVars(varsOf(f));
      if (!vars.length) continue;
      const v = vectorOf(f, vars);
      for (const form of [sdnf(v, vars), sknf(v, vars), zhegalkin(v, vars)]) {
        const g = parse(form);
        for (let i = 0; i < v.length; i++) expect(evaluate(g, envOf(vars, i))).toBe(v[i]);
      }
    }
  });
});

describe('canonical forms by hand', () => {
  it('xor of 2', () => {
    const v = [0, 1, 1, 0], vars = ['x', 'y'];
    expect(sdnf(v, vars)).toBe('¬x∧y ∨ x∧¬y');
    expect(sknf(v, vars)).toBe('(x ∨ y) ∧ (¬x ∨ ¬y)');
    expect(sdnfNumbers(v)).toBe('∨(1, 2)');
    expect(sknfNumbers(v)).toBe('∧(0, 3)');
    expect(zhegalkin(v, vars)).toBe('x ⊕ y');
  });
  it('implication and majority', () => {
    expect(zhegalkin([1, 1, 0, 1], ['a', 'b'])).toBe('1 ⊕ a ⊕ a∧b');
    expect(zhegalkin([0, 0, 0, 1, 0, 1, 1, 1], ['a', 'b', 'c'])).toBe('a∧b ⊕ a∧c ⊕ b∧c');
    expect(sdnf([0, 0, 0, 0], ['a', 'b'])).toBe('0');
    expect(sknf([1, 1], ['a'])).toBe('1');
    expect(sdnf([1, 0, 0, 0, 0, 0, 0, 1], ['a', 'b', 'c'], 'latex')).toBe('\\overline{a} \\overline{b} \\overline{c} \\lor a b c');
  });
  it('Zhegalkin triangle for 01101001 (x1⊕x2⊕x3)', () => {
    const t = zhegalkinTriangle([0, 1, 1, 0, 1, 0, 0, 1]);
    expect(t[1]).toEqual([1, 0, 1, 1, 1, 0, 1]);
    expect(zhegalkinCoeffs([0, 1, 1, 0, 1, 0, 0, 1])).toEqual([0, 1, 1, 0, 1, 0, 0, 0]);
    expect(zhegalkin([0, 1, 1, 0, 1, 0, 0, 1], ['x1', 'x2', 'x3'])).toBe('x1 ⊕ x2 ⊕ x3');
  });
  it('triangle of a → b as in the lesson: rows 1101, 011, 10, 1; the left column 1,0,1,1 gives the coefficients', () => {
    const t = zhegalkinTriangle([1, 1, 0, 1]);
    expect(t).toEqual([[1, 1, 0, 1], [0, 1, 1], [1, 0], [1]]);
    expect(t.map((r) => r[0])).toEqual(zhegalkinCoeffs([1, 1, 0, 1]));
    expect(zhegalkinCoeffs([1, 1, 0, 1])).toEqual([1, 0, 1, 1]);
  });
  it('HTML minterms put one bar over each negated letter (¬a∧¬b is ā b̄, not a bar over ab)', () => {
    const h = sdnf([1, 1, 0, 1], ['a', 'b'], 'html');
    const first = h.split(' ∨ ')[0]!;
    expect(first.match(/<span class="ov">/g)?.length).toBe(2);
    expect(first).toBe('<span class="ov"><span class="sr-only sr-neg">¬</span><i>a</i></span><span class="ov"><span class="sr-only sr-neg">¬</span><i>b</i></span>');
  });
  it('applyOp table', () => {
    expect([0, 1].flatMap((a) => [0, 1].map((b) => applyOp('imp', a, b)))).toEqual([1, 1, 0, 1]);
  });
});

describe('Post classes', () => {
  const P = (s: string) => properties(readInput(s).vec);
  it('known functions', () => {
    expect(P('a ∧ b')).toMatchObject({ T0: true, T1: true, S: false, M: true, L: false, complete: false });
    expect(P('a ∨ b')).toMatchObject({ T0: true, T1: true, S: false, M: true, L: false });
    expect(P('a ⊕ b')).toMatchObject({ T0: true, T1: false, S: false, M: false, L: true });
    expect(P('¬a')).toMatchObject({ T0: false, T1: false, S: true, M: false, L: true });
    expect(P('a → b')).toMatchObject({ T0: false, T1: true, S: false, M: false, L: false });
    expect(P('a ↑ b')).toMatchObject({ T0: false, T1: false, S: false, M: false, L: false, complete: true });
    expect(P('a ↓ b').complete).toBe(true);
    expect(P('ab ∨ ac ∨ bc')).toMatchObject({ S: true, M: true, L: false, T0: true, T1: true });
    expect(P('a ⊕ b ⊕ c')).toMatchObject({ S: true, L: true, M: false });
    expect(P('a ↔ b')).toMatchObject({ T0: false, T1: true, L: true, S: false });
  });
  it('tautology / contradiction', () => {
    expect(P('a ∨ ¬a')).toMatchObject({ taut: true, sat: true, contra: false });
    expect(P('a ∧ ¬a')).toMatchObject({ taut: false, sat: false, contra: true });
    expect(P('(a → b) ∧ a → b').taut).toBe(true);
  });
});
