/**
 * Checks every number, table and formula used in the КДМ topics (content/{uk,en}/kdm).
 * Each describe block matches one topic slug.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readInput, sdnf, sknf, sdnfNumbers, sknfNumbers, zhegalkin, zhegalkinTriangle, properties } from '../../src/tools/kdm/logic';
import { minimize, formDnf, formCnf, kmapLayout, cellMinterm } from '../../src/tools/kdm/minimize';
import { parseSet, regionsMask, evalElements } from '../../src/tools/kdm/sets';
import { parseEdgeList, degrees, adjMatrix, incMatrix, euler, hamilton, bipartite, components, bfs, dfs, dijkstra, prim, kruskal } from '../../src/tools/kdm/graph';

const SLUGS = ['sets', 'relations', 'mappings', 'combinatorics', 'propositional-logic', 'equivalences', 'normal-forms',
  'zhegalkin-post', 'minimization', 'graph-basics', 'paths-connectivity', 'trees', 'graph-algorithms'];

const vec = (s: string) => readInput(s).vec.join('');
const taut = (s: string) => readInput(s).vec.every((x) => x === 1);
const fact = (n: number): number => (n <= 1 ? 1 : n * fact(n - 1));
const C = (n: number, k: number) => fact(n) / (fact(k) * fact(n - k));
const A = (n: number, k: number) => fact(n) / fact(n - k);
const g = (text: string, directed = false) => parseEdgeList(text, directed).g;

describe('kdm topics exist', () => {
  it('both languages, every slug', () => {
    for (const lang of ['uk', 'en']) for (const s of SLUGS) expect(readdirSync(join('content', lang, 'kdm'))).toContain(`${s}.mdx`);
  });
});

describe('sets', () => {
  const U = ['1', '2', '3', '4', '5', '6', '7', '8'], a = ['1', '2', '3', '4'], b = ['3', '4', '5', '6'];
  const ev = (e: string) => evalElements(parseSet(e), a, b, [], U).join(' ');
  it('operations', () => {
    expect(ev('A ∪ B')).toBe('1 2 3 4 5 6');
    expect(ev('A ∩ B')).toBe('3 4');
    expect(ev('A \\ B')).toBe('1 2');
    expect(ev('B \\ A')).toBe('5 6');
    expect(ev('A Δ B')).toBe('1 2 5 6');
    expect(ev("A'")).toBe('5 6 7 8');
    expect(ev("(A ∪ B)'")).toBe('7 8');
    expect(ev("A' ∩ B'")).toBe('7 8');
  });
  it('De Morgan by regions', () => {
    expect(regionsMask(parseSet("(A ∪ B)'"), 2)).toBe(regionsMask(parseSet("A' ∩ B'"), 2));
    expect(regionsMask(parseSet("(A ∩ B)'"), 2)).toBe(regionsMask(parseSet("A' ∪ B'"), 2));
    expect(regionsMask(parseSet('A Δ B'), 2)).toBe(regionsMask(parseSet('(A \\ B) ∪ (B \\ A)'), 2));
  });
  it('inclusion-exclusion', () => {
    expect(4 + 4 - 2).toBe(6);
    expect(12 + 10 + 8 - 5 - 4 - 3 + 2).toBe(20);
    expect(2 ** 4).toBe(16); // |P(A)| for |A| = 4
  });
});

type Rel = [number, number][];
const has = (R: Rel, x: number, y: number) => R.some(([p, q]) => p === x && q === y);
const refl = (X: number[], R: Rel) => X.every((x) => has(R, x, x));
const symm = (R: Rel) => R.every(([x, y]) => has(R, y, x));
const anti = (R: Rel) => R.every(([x, y]) => x === y || !has(R, y, x));
const trans = (R: Rel) => R.every(([x, y]) => R.every(([p, q]) => p !== y || has(R, x, q)));
const relOf = (X: number[], p: (x: number, y: number) => boolean): Rel => X.flatMap((x) => X.filter((y) => p(x, y)).map((y) => [x, y] as [number, number]));

describe('relations', () => {
  const X = [1, 2, 3, 4];
  const R = relOf(X, (x, y) => (x - y) % 2 === 0);
  it('same parity is an equivalence with classes {1,3}, {2,4}', () => {
    expect(R.length).toBe(8);
    expect(refl(X, R) && symm(R) && trans(R)).toBe(true);
    expect(X.filter((y) => has(R, 1, y))).toEqual([1, 3]);
    expect(X.filter((y) => has(R, 2, y))).toEqual([2, 4]);
    expect(X.map((x) => X.map((y) => (has(R, x, y) ? 1 : 0)).join('')).join(' ')).toBe('1010 0101 1010 0101');
  });
  it('≤ is a partial order, < is not reflexive, divisibility is a partial order', () => {
    const le = relOf(X, (x, y) => x <= y), lt = relOf(X, (x, y) => x < y);
    expect(refl(X, le) && anti(le) && trans(le)).toBe(true);
    expect(refl(X, lt)).toBe(false);
    expect(anti(lt) && trans(lt)).toBe(true);
    const D = [1, 2, 3, 4, 6], div = relOf(D, (x, y) => y % x === 0);
    expect(refl(D, div) && anti(div) && trans(div)).toBe(true);
    expect(has(div, 2, 3) || has(div, 3, 2)).toBe(false); // 2 and 3 are incomparable
    expect(div.filter(([x, y]) => x !== y).length).toBe(7); // edges in the tool
  });
  it('|A×B| and the number of relations', () => {
    expect(3 * 2).toBe(6);
    expect(2 ** 6).toBe(64);
  });
});

describe('mappings', () => {
  it('compositions of f(x)=2x+1 and g(x)=x²', () => {
    const f = (x: number) => 2 * x + 1, gg = (x: number) => x * x, finv = (y: number) => (y - 1) / 2;
    expect(gg(f(1))).toBe(9);
    expect(f(gg(1))).toBe(3);
    expect(finv(f(5))).toBe(5);
    expect(gg(-2)).toBe(gg(2));
  });
  it('the mapping in the tool is injective, not surjective', () => {
    const G = g('1 5\n2 4\n3 7\n6', true), d = degrees(G);
    expect([1, 2, 3].every((x) => d[x]!.out === 1)).toBe(true);
    expect([4, 5, 6, 7].map((y) => d[y]!.in)).toEqual([1, 1, 0, 1]);
  });
  it('counts of maps from a 3-set to a 4-set', () => {
    expect(4 ** 3).toBe(64);
    expect(A(4, 3)).toBe(24);
    expect(fact(3)).toBe(6);
  });
});

describe('combinatorics', () => {
  it('formulas', () => {
    expect(10 ** 4).toBe(10000);
    expect(5 + 3).toBe(8);
    expect(5 * 3).toBe(15);
    expect(fact(5)).toBe(120);
    expect(A(10, 3)).toBe(720);
    expect(C(10, 3)).toBe(120);
    expect(10 ** 3).toBe(1000);
    expect(C(3 + 5 - 1, 5)).toBe(21);
    expect(fact(4) / (fact(2) * fact(2))).toBe(6);
  });
  it('multiset count by brute force: 5 pastries of 3 kinds', () => {
    let n = 0;
    for (let x = 0; x <= 5; x++) for (let y = 0; x + y <= 5; y++) n++;
    expect(n).toBe(21);
  });
  it('anagrams of МАМА by brute force', () => {
    const perms = (s: string): string[] => (s.length <= 1 ? [s] : [...s].flatMap((c, i) => perms(s.slice(0, i) + s.slice(i + 1)).map((p) => c + p)));
    expect(new Set(perms('МАМА')).size).toBe(6);
  });
  it('binomial and Pascal', () => {
    expect([0, 1, 2, 3, 4].map((k) => C(4, k))).toEqual([1, 4, 6, 4, 1]);
    expect([0, 1, 2, 3, 4, 5].map((k) => C(5, k))).toEqual([1, 5, 10, 10, 5, 1]);
    expect(C(5, 2)).toBe(C(4, 1) + C(4, 2));
    expect([0, 1, 2, 3, 4].reduce((s, k) => s + C(4, k), 0)).toBe(16);
  });
  it('1..100 divisible by 2 or 3', () => {
    const N = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(N.filter((x) => x % 2 === 0).length).toBe(50);
    expect(N.filter((x) => x % 3 === 0).length).toBe(33);
    expect(N.filter((x) => x % 6 === 0).length).toBe(16);
    expect(N.filter((x) => x % 2 === 0 || x % 3 === 0).length).toBe(67);
    expect(regionsMask(parseSet('A ∪ B'), 2)).toBe(regionsMask(parseSet('(A \\ B) ∪ (A ∩ B) ∪ (B \\ A)'), 2));
  });
});

describe('propositional-logic', () => {
  it('operation table (rows ab = 00 01 10 11)', () => {
    expect(vec('¬a ∨ 0 ∧ b')).toBe('1100');
    expect(vec('a ∧ b')).toBe('0001');
    expect(vec('a ∨ b')).toBe('0111');
    expect(vec('a → b')).toBe('1101');
    expect(vec('a ↔ b')).toBe('1001');
    expect(vec('a ⊕ b')).toBe('0110');
    expect(vec('a ↑ b')).toBe('1110');
    expect(vec('a ↓ b')).toBe('1000');
  });
  it('evaluation example and precedence', () => {
    // (a → b) ∧ ¬c at a=1, b=0, c=0; rows abc, index 0b100 = 4
    expect(readInput('(a → b) ∧ ¬c').vec[4]).toBe(0);
    // a ∨ b ∧ c vs (a ∨ b) ∧ c at a=1, b=0, c=0 (row 0b100 = 4)
    expect(readInput('a ∨ b ∧ c').vec[4]).toBe(1);
    expect(readInput('(a ∨ b) ∧ c').vec[4]).toBe(0);
    expect(vec('a ∨ b ∧ c')).toBe(vec('a ∨ (b ∧ c)'));
    expect(vec('a ∨ b ∧ c')).not.toBe(vec('(a ∨ b) ∧ c'));
    expect(vec('a → b → c')).toBe(vec('a → (b → c)'));
    expect(vec('a ∨ b ∧ ¬c')).toBe('00101111');
  });
});

describe('equivalences', () => {
  const laws = [
    'a ∧ b ↔ b ∧ a', 'a ∨ (b ∨ c) ↔ (a ∨ b) ∨ c', 'a ∧ (b ∨ c) ↔ a ∧ b ∨ a ∧ c', 'a ∨ b ∧ c ↔ (a ∨ b) ∧ (a ∨ c)',
    '¬(a ∧ b) ↔ ¬a ∨ ¬b', '¬(a ∨ b) ↔ ¬a ∧ ¬b', 'a ∨ a ∧ b ↔ a', 'a ∧ (a ∨ b) ↔ a', 'a ∧ b ∨ a ∧ ¬b ↔ a',
    '(a ∨ b) ∧ (a ∨ ¬b) ↔ a', '(a → b) ↔ (¬a ∨ b)', '(a ↔ b) ↔ (a → b) ∧ (b → a)', '(a ⊕ b) ↔ ¬(a ↔ b)',
    'a ∨ ¬a', '¬(a ∧ ¬a)', '¬¬a ↔ a', '(a ↑ b) ↔ ¬(a ∧ b)', '(a ↓ b) ↔ ¬(a ∨ b)', '(a → b) ↔ (¬b → ¬a)', '¬(a → b) ↔ a ∧ ¬b', '(a ⊕ b) ↔ a ∧ ¬b ∨ ¬a ∧ b', 'a ∧ a ↔ a', 'a ∨ a ↔ a',
    'a ∧ 1 ↔ a', '¬(a ∧ 0)', 'a ∨ 0 ↔ a', 'a ∨ 1', 'a ∧ (b ∧ c) ↔ (a ∧ b) ∧ c', 'a ∨ b ↔ b ∨ a',
  ];
  for (const l of laws) it(l, () => expect(taut(l)).toBe(true));
  it('worked simplifications', () => {
    expect(taut('(a → b) ∧ (a → ¬b) ↔ ¬a')).toBe(true);
    expect(taut('(¬a ∨ b) ∧ (¬a ∨ ¬b) ↔ ¬a ∨ b ∧ ¬b')).toBe(true);
    expect(taut('¬(a ∧ ¬b) ∨ b ↔ (a → b)')).toBe(true);
    expect(taut('(a → b) ↔ (b → a)')).toBe(false);
  });
});

describe('normal-forms', () => {
  const f = readInput('(a → b) ∧ c');
  it('table, canonical forms, numeric form', () => {
    expect(f.vec.join('')).toBe('01010001');
    expect(sdnf(f.vec, f.vars)).toBe('¬a∧¬b∧c ∨ ¬a∧b∧c ∨ a∧b∧c');
    expect(sknf(f.vec, f.vars)).toBe('(a ∨ b ∨ c) ∧ (a ∨ ¬b ∨ c) ∧ (¬a ∨ b ∨ c) ∧ (¬a ∨ b ∨ ¬c) ∧ (¬a ∨ ¬b ∨ c)');
    expect(sdnfNumbers(f.vec)).toBe('∨(1, 3, 7)');
    expect(sknfNumbers(f.vec)).toBe('∧(0, 2, 4, 5, 6)');
  });
  it('forms are equivalent to f', () => {
    expect(vec('¬a ∧ ¬b ∧ c ∨ ¬a ∧ b ∧ c ∨ a ∧ b ∧ c')).toBe('01010001');
    expect(vec('(a ∨ b ∨ c) ∧ (a ∨ ¬b ∨ c) ∧ (¬a ∨ b ∨ c) ∧ (¬a ∨ b ∨ ¬c) ∧ (¬a ∨ ¬b ∨ c)')).toBe('01010001');
    expect(vec('¬a ∧ c ∨ b ∧ c')).toBe('01010001'); // a short DNF
  });
});

describe('zhegalkin-post', () => {
  it('triangle for a → b', () => {
    const v = readInput('a → b').vec;
    expect(zhegalkinTriangle(v).map((r) => r.join(''))).toEqual(['1101', '011', '10', '1']);
    expect(zhegalkin(v, ['a', 'b'])).toBe('1 ⊕ a ⊕ a∧b');
    expect(vec('1 ⊕ a ⊕ a ∧ b')).toBe('1101');
  });
  it('more polynomials', () => {
    expect(zhegalkin(readInput('a ∨ b').vec, ['a', 'b'])).toBe('a ⊕ b ⊕ a∧b');
    expect(zhegalkin(readInput('¬a').vec, ['a'])).toBe('1 ⊕ a');
    expect(zhegalkin(readInput('a ↔ b').vec, ['a', 'b'])).toBe('1 ⊕ a ⊕ b');
  });
  const cls = (e: string) => { const p = properties(readInput(e).vec); return (['T0', 'T1', 'S', 'M', 'L'] as const).map((k) => (p[k] ? '+' : '−')).join(''); };
  it('Post table', () => {
    expect(cls('¬a')).toBe('−−+−+');
    expect(cls('a ∧ b')).toBe('++−+−');
    expect(cls('a ∨ b')).toBe('++−+−');
    expect(cls('a ⊕ b')).toBe('+−−−+');
    expect(cls('a → b')).toBe('−+−−−');
    expect(cls('a ↑ b')).toBe('−−−−−');
    expect(cls('a ↓ b')).toBe('−−−−−');
    expect(properties([0, 0]).T0 && properties([0, 0]).M && properties([0, 0]).L && !properties([0, 0]).T1 && !properties([0, 0]).S).toBe(true);
    expect(properties([1, 1]).T1 && !properties([1, 1]).T0).toBe(true);
    expect(cls('0')).toBe('+−−++');
    expect(cls('1')).toBe('−+−++');
    expect(properties(readInput('a ↑ b').vec).complete).toBe(true);
    expect(properties(readInput('a ↓ b').vec).complete).toBe(true);
    // {¬, ∧}: ¬ outside T0, T1, M; ∧ outside S, L
    const n = properties(readInput('¬a').vec), c = properties(readInput('a ∧ b').vec);
    expect(!n.T0 && !n.T1 && !n.M && !c.S && !c.L).toBe(true);
    expect(properties(readInput('a → b').vec).complete).toBe(false);
  });
});

describe('minimization', () => {
  const vars = ['x1', 'x2', 'x3'];
  it('f = ∨(1,3,4,5,7)', () => {
    const r = minimize(3, [1, 3, 4, 5, 7]);
    expect(formDnf(r.cover, vars)).toBe('x3 ∨ x1∧¬x2');
    expect(r.literals).toBe(3);
    const z = minimize(3, [0, 2, 6]);
    expect(formCnf(z.cover, vars)).toBe('(x1 ∨ x3) ∧ (¬x2 ∨ x3)');
    expect(vec('x3 ∨ x1 ∧ ¬x2')).toBe('01011101');
    expect(vec('(x1 ∨ x3) ∧ (¬x2 ∨ x3)')).toBe('01011101');
  });
  it('3-variable map layout as drawn in the topic', () => {
    const L = kmapLayout(3);
    expect([0, 1].map((r) => [0, 1, 2, 3].map((c) => cellMinterm(L, r, c)).join(' '))).toEqual(['0 1 3 2', '4 5 7 6']);
    expect(5 * 3).toBe(15); // literals in the canonical DNF
  });
  it("don't-cares", () => {
    expect(formDnf(minimize(3, [1, 3]).cover, vars)).toBe('¬x1∧x3');
    expect(formDnf(minimize(3, [1, 3], [5, 7]).cover, vars)).toBe('x3');
  });
  it('4-variable example', () => {
    expect(formDnf(minimize(4, [0, 2, 5, 7, 8, 10, 13, 15]).cover, ['x1', 'x2', 'x3', 'x4'])).toBe('¬x2∧¬x4 ∨ x2∧x4');
  });
});

describe('graph-basics', () => {
  const G = g('1 2\n1 3\n2 3\n3 4\n4 5');
  it('degrees, handshake, matrices', () => {
    const d = degrees(G);
    expect([1, 2, 3, 4, 5].map((v) => d[v]!.deg)).toEqual([2, 2, 3, 2, 1]);
    expect(Object.values(d).reduce((s, x) => s + x.deg, 0)).toBe(2 * G.edges.length);
    expect(adjMatrix(G).map((r) => r.join('')).join(' ')).toBe('01100 10100 11010 00101 00010');
    expect(incMatrix(G).map((r) => r.join('')).join(' ')).toBe('11000 10100 01110 00011 00001');
  });
  it('digraph preset: Σout = Σin = m', () => {
    const D = g('1 2 3\n1 3 8\n2 4 1\n3 2 2\n4 3 4\n4 5 2\n5 1 7', true), d = degrees(D);
    expect([1, 2, 3, 4, 5].map((v) => d[v]!.out)).toEqual([2, 1, 1, 2, 1]);
    expect([1, 2, 3, 4, 5].map((v) => d[v]!.in)).toEqual([1, 2, 2, 1, 1]);
  });
  it('K5 has 10 edges', () => expect((5 * 4) / 2).toBe(10));
});

describe('paths-connectivity', () => {
  const env = g('1 2\n2 3\n3 4\n4 1\n1 3\n2 4\n3 5\n4 5');
  it('envelope: Euler trail 1 … 2, Hamiltonian, not bipartite', () => {
    const d = degrees(env);
    expect([1, 2, 3, 4, 5].map((v) => d[v]!.deg)).toEqual([3, 3, 4, 4, 2]);
    const e = euler(env);
    expect(e.kind).toBe('path');
    expect(e.walk[0]).toBe(1);
    expect(e.walk[e.walk.length - 1]).toBe(2);
    expect(e.walk.length).toBe(9);
    expect(hamilton(env)!.cycle).not.toBeNull();
    expect(bipartite(env).ok).toBe(false);
  });
  it('walks quoted in the topic are valid', () => {
    const key = (u: number, v: number) => (u < v ? `${u}-${v}` : `${v}-${u}`);
    const E = new Set(env.edges.map((e) => key(e.u, e.v)));
    const trail = [1, 2, 3, 4, 1, 3, 5, 4, 2];
    const used = trail.slice(1).map((v, i) => key(trail[i]!, v));
    expect(used.every((k) => E.has(k))).toBe(true);
    expect(new Set(used).size).toBe(8);
    const ham = [1, 2, 3, 5, 4, 1];
    expect(ham.slice(1).every((v, i) => E.has(key(ham[i]!, v)))).toBe(true);
    expect(new Set(ham.slice(0, 5)).size).toBe(5);
    expect(['1-2', '2-3', '1-3'].every((k) => E.has(k))).toBe(true);
    expect(hamilton(g('1 2\n2 3\n3 4\n4 5\n5 1'))!.cycle).not.toBeNull();
    expect(euler(g('1 2\n2 3\n3 4\n4 1\n3 5\n4 5')).kind).toBe('path');
  });
  it('C4 is Eulerian; K4 is not; C4 bipartite, triangle not', () => {
    expect(euler(g('1 2\n2 3\n3 4\n4 1')).kind).toBe('cycle');
    expect(euler(g('1 2\n1 3\n1 4\n2 3\n2 4\n3 4')).kind).toBe('none');
    expect(bipartite(g('1 2\n2 3\n3 4\n4 1')).ok).toBe(true);
    expect(bipartite(g('1 2\n2 3\n3 1')).ok).toBe(false);
    expect(components(g('1 2\n3 4\n5')).length).toBe(3);
  });
});

describe('trees', () => {
  const T = g('1 2 4\n1 3 1\n2 3 2\n2 4 5\n3 4 8\n3 5 6\n4 5 3\n4 6 7\n5 6 9');
  it('Kruskal and Prim give weight 18 with 5 edges', () => {
    const k = kruskal(T), p = prim(T, 1);
    expect(k.mstWeight).toBe(18);
    expect(p.mstWeight).toBe(18);
    const ed = (r: typeof k) => r.mstEdges!.map((i) => `${T.edges[i]!.u}-${T.edges[i]!.v}`);
    expect(ed(k)).toEqual(['1-3', '2-3', '4-5', '2-4', '4-6']);
    expect(ed(p)).toEqual(['1-3', '2-3', '2-4', '4-5', '4-6']);
  });
  it('with w(3,5) = 4 the edge {3,5} replaces {2,4}', () => {
    const T2 = g('1 2 4\n1 3 1\n2 3 2\n2 4 5\n3 4 8\n3 5 4\n4 5 3\n4 6 7\n5 6 9');
    const k = kruskal(T2);
    expect(k.mstWeight).toBe(17);
    expect(k.mstEdges!.map((i) => `${T2.edges[i]!.u}-${T2.edges[i]!.v}`).sort()).toEqual(['1-3', '2-3', '3-5', '4-5', '4-6']);
    expect(prim(T2, 1).mstWeight).toBe(17);
  });
  it('K4 has 16 = 4^2 spanning trees', () => {
    const E = [[1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]];
    let n = 0;
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) for (let c = b + 1; c < 6; c++) {
      const sub = [E[a]!, E[b]!, E[c]!].map(([u, v]) => `${u} ${v}`).join('\n');
      if (components(g(sub + '\n1\n2\n3\n4')).length === 1) n++;
    }
    expect(n).toBe(16);
    expect(4 ** 2).toBe(16);
  });
});

describe('graph-algorithms', () => {
  const D = g('1 2 7\n1 3 9\n1 6 14\n2 3 10\n2 4 15\n3 4 11\n3 6 2\n4 5 6\n5 6 9');
  it('Dijkstra from 1', () => {
    const r = dijkstra(D, 1);
    expect(r.dist).toEqual({ 1: 0, 2: 7, 3: 9, 4: 20, 5: 20, 6: 11 });
    expect(r.table!.rows.map((x) => x.cells.join(' '))).toEqual([
      '1 0 ∞ ∞ ∞ ∞ ∞ 1',
      '2 — 7 9 ∞ ∞ 14 2',
      '3 — — 9 22 ∞ 14 3',
      '4 — — — 20 ∞ 11 6',
      '5 — — — 20 20 — 4',
      '6 — — — — 20 — 5',
    ]);
    expect(r.summary.map((m) => m.en)).toContain('5: 1 → 3 → 6 → 5 (20)');
  });
  it('BFS and DFS on the traversal preset', () => {
    const B = g('1 2\n1 3\n2 4\n2 5\n3 6\n3 7\n5 8\n6 8');
    expect(bfs(B, 1).order).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(bfs(B, 1).level).toEqual({ 1: 0, 2: 1, 3: 1, 4: 2, 5: 2, 6: 2, 7: 2, 8: 3 });
    expect(dfs(B, 1).order).toEqual([1, 2, 4, 5, 8, 6, 3, 7]);
  });
});
