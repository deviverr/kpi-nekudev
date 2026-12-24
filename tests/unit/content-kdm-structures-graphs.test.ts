/**
 * Checks the numbers and claims of four КДМ topics (pages and lessons): algebraic-structures, planarity-coloring,
 * network-flows, critical-path. The data is read from the published text where possible, then checked by brute force.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseEdgeList, bipartite, components, degrees } from '../../src/tools/kdm/graph';

const LANGS = ['uk', 'en'] as const;
const page = (lang: string, slug: string) => readFileSync(`content/${lang}/kdm/${slug}.mdx`, 'utf8');
interface Card { t: string; id?: string; answers?: { uk: string[]; en: string[] }; options?: { uk: string[]; en: string[] }; answer?: number; props?: { edges: string } }
const lesson = (slug: string): Card[] => JSON.parse(readFileSync(`lessons/kdm/${slug}.json`, 'utf8')).steps;
const cardOf = (slug: string, id: string) => lesson(slug).find((c) => c.id === id)!;
const gapIs = (slug: string, id: string, n: number) => { for (const l of LANGS) expect(cardOf(slug, id).answers![l]).toEqual([String(n)]); };
const picked = (slug: string, id: string) => { const c = cardOf(slug, id); return c.options!.en[c.answer!]!; };
const range = (n: number, from = 0) => Array.from({ length: n }, (_, i) => i + from);
const rows = (src: string) => src.split('\n').filter((l) => l.startsWith('| ')).map((l) => l.split('|').slice(1, -1).map((c) => c.replace(/\*\*/g, '').trim()));
function perms<T>(a: T[]): T[][] { return a.length ? a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])) : [[]]; }

// ---------- algebraic structures ----------
type Op<T> = (a: T, b: T) => T;
function props<T>(A: T[], op: Op<T>, key: (x: T) => string = String) {
  const eq = (a: T, b: T) => key(a) === key(b), keys = new Set(A.map(key));
  const closed = A.every((a) => A.every((b) => keys.has(key(op(a, b)))));
  const assoc = A.every((a) => A.every((b) => A.every((c) => eq(op(op(a, b), c), op(a, op(b, c))))));
  const comm = A.every((a) => A.every((b) => eq(op(a, b), op(b, a))));
  const e = A.find((x) => A.every((a) => eq(op(x, a), a) && eq(op(a, x), a)));
  const inv = e !== undefined && A.every((a) => A.some((b) => eq(op(a, b), e) && eq(op(b, a), e)));
  return { closed, assoc, comm, e, group: closed && assoc && inv };
}
const add = (n: number): Op<number> => (a, b) => (a + b) % n, mul = (n: number): Op<number> => (a, b) => (a * b) % n;
function ringField(n: number) {
  const Z = range(n), p = props(Z, add(n)), m = props(Z, mul(n));
  const dist = Z.every((a) => Z.every((b) => Z.every((c) => mul(n)(a, add(n)(b, c)) === add(n)(mul(n)(a, b), mul(n)(a, c)) && mul(n)(add(n)(b, c), a) === add(n)(mul(n)(b, a), mul(n)(c, a)))));
  const ring = p.group && p.comm && m.closed && m.assoc && dist;
  return { ring, field: ring && m.comm && m.e === 1 && Z.slice(1).every((a) => Z.some((b) => mul(n)(a, b) === 1)) };
}

describe('algebraic-structures', () => {
  const G = [1, 2, 3, 4];
  it('Cayley table on both pages, abelian group', () => {
    for (const l of LANGS) {
      const t = rows(page(l, 'algebraic-structures')).filter((r) => /^[1-4]$/.test(r[0]!));
      expect(t.map((r) => r.map(Number))).toEqual(G.map((a) => [a, ...G.map((b) => (a * b) % 5)]));
    }
    expect(props(G, mul(5))).toMatchObject({ closed: true, assoc: true, comm: true, e: 1, group: true });
    expect(G.map((a) => G.find((b) => (a * b) % 5 === 1))).toEqual([1, 3, 2, 4]);
    gapIs('algebraic-structures', 'inverse-3', 2);
  });
  it('closure counterexamples', () => {
    expect(props([1, 2, 3], mul(4)).closed).toBe(false);
    expect(props([0, 1, 2, 3], (a, b) => a + b).closed).toBe(false);
    expect(props([1, 3, 5], (a, b) => a + b).closed).toBe(false);
  });
  it('Z_n is always a ring, a field only for prime n', () => {
    for (let n = 2; n <= 13; n++) {
      const prime = range(n - 2, 2).every((d) => n % d);
      expect(ringField(n), `n=${n}`).toEqual({ ring: true, field: prime });
    }
    expect([1, 2, 3, 4, 5].filter((a) => [1, 2, 3, 4, 5].some((b) => (a * b) % 6 === 1))).toEqual([1, 5]);
    expect(picked('algebraic-structures', 'field')).toContain('_7');
  });
  it('permutations of three elements: a non-commutative group', () => {
    const r = props(perms([0, 1, 2]), (f, g) => g.map((x) => f[x]!), (f) => f.join());
    expect(r.group).toBe(true);
    expect(r.comm).toBe(false);
  });
  it('set operations: identities', () => {
    const P = range(8);
    expect(props(P, (a, b) => a | b).e).toBe(0);
    expect(props(P, (a, b) => a & b).e).toBe(7);
  });
  it('2^k mod 5 is an isomorphism from Z_4', () => {
    const f = range(4).map((k) => 2 ** k % 5);
    expect(f).toEqual([1, 2, 4, 3]);
    for (const a of range(4)) for (const b of range(4)) expect(f[(a + b) % 4]).toBe((f[a]! * f[b]!) % 5);
    expect(props(range(4), add(4)).group).toBe(true);
  });
  it('strings: monoid, no inverses, not commutative', () => {
    const S = ['', 'a', 'b', 'ab'];
    for (const a of S) for (const b of S) for (const c of S) expect((a + b) + c).toBe(a + (b + c));
    expect('a' + 'b').not.toBe('b' + 'a');
    expect(S.filter((x) => S.some((y) => x + y === ''))).toEqual(['']);
  });
});

// ---------- planarity and colouring ----------
type E = [number, number];
const same = (u: number, v: number, es: E[]) => es.some(([a, b]) => (a === u && b === v) || (a === v && b === u));
const colorable = (n: number, es: E[], k: number) => range(k ** n).some((code) => {
  const c = range(n).map((i) => Math.floor(code / k ** i) % k);
  return es.every(([u, v]) => c[u] !== c[v]);
});
const chi = (n: number, es: E[]) => range(n, 1).find((k) => colorable(n, es, k))!;
const complete = (n: number): E[] => range(n).flatMap((u) => range(n - u - 1, u + 1).map((v) => [u, v] as E));
const cycle = (n: number): E[] => range(n).map((i) => [i, (i + 1) % n]);
const K33: E[] = [0, 1, 2].flatMap((u) => [3, 4, 5].map((v) => [u, v] as E));
const iso = (n: number, A: E[], B: E[]) => A.length === B.length && perms(range(n)).some((p) => A.every(([u, v]) => same(p[u]!, p[v]!, B)));
function welsh(order: number[], es: E[]) {
  const c = new Map<number, number>();
  for (let k = 1; c.size < order.length; k++) for (const v of order) if (!c.has(v) && !order.some((u) => c.get(u) === k && same(u, v, es))) c.set(v, k);
  return Math.max(...c.values());
}
/** Faces of a rotation system (neighbours in cyclic order): lists of darts. */
function facesOf(rot: number[][]) {
  const seen = new Set<string>(), out: E[][] = [];
  rot.forEach((ns, u0) => ns.forEach((v0) => {
    if (seen.has(`${u0},${v0}`)) return;
    const f: E[] = [];
    let u = u0, v = v0;
    while (!seen.has(`${u},${v}`)) {
      seen.add(`${u},${v}`); f.push([u, v]);
      const r = rot[v]!, w = r[(r.indexOf(u) + 1) % r.length]!;
      u = v; v = w;
    }
    out.push(f);
  }));
  return out;
}
const minFace = (n: number, m: number) => 2 - n + m;

describe('planarity-coloring', () => {
  const W: E[] = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 0], [4, 1], [4, 2], [4, 3]];
  const rot = [[1, 4, 3], [2, 4, 0], [3, 4, 1], [0, 4, 2], [0, 1, 2, 3]];
  it('the mapping on the page is an isomorphism G → H', () => {
    for (const l of LANGS) {
      const src = page(l, 'planarity-coloring');
      const H = /\$(ac, [a-e, ]+)\$/.exec(src)![1]!.split(', ').map((s) => [...s].map((c) => c.charCodeAt(0) - 97) as E);
      const p = [...src.matchAll(/\$([1-5]) \\to ([a-e])\$/g)].map((m) => m[2]!.charCodeAt(0) - 97);
      expect(p).toHaveLength(5);
      expect(new Set(p).size).toBe(5);
      expect(H).toHaveLength(8);
      for (const [u, v] of complete(5)) expect(same(p[u]!, p[v]!, H)).toBe(same(u, v, W));
    }
  });
  it('faces, Euler, self-dual', () => {
    const fs = facesOf(rot);
    expect(fs.map((f) => f.length).sort()).toEqual([3, 3, 3, 3, 4]);
    expect(5 - W.length + fs.length).toBe(2);
    const at = (u: number, v: number) => fs.findIndex((f) => f.some(([a, b]) => a === u && b === v));
    const dual = W.map(([u, v]) => [at(u, v), at(v, u)] as E);
    expect(iso(5, W, dual)).toBe(true);
  });
  it('chromatic numbers by brute force', () => {
    expect(chi(5, W)).toBe(3);
    for (const n of [1, 2, 3, 4, 5]) expect(chi(n, complete(n))).toBe(n);
    for (const n of [3, 4, 5, 6, 7]) expect(chi(n, cycle(n))).toBe(n % 2 ? 3 : 2);
    expect(chi(6, K33)).toBe(2);
    expect(chi(4, [])).toBe(1);
    gapIs('planarity-coloring', 'odd-cycle', chi(5, cycle(5)));
  });
  it('C6 and two triangles: same degrees, not isomorphic', () => {
    const two: E[] = [[0, 1], [1, 2], [2, 0], [3, 4], [4, 5], [5, 3]];
    expect(iso(6, cycle(6), two)).toBe(false);
    const gr = (es: E[]) => parseEdgeList(es.map(([u, v]) => `${u + 1} ${v + 1}`).join('\n'), false).g;
    for (const es of [cycle(6), two]) expect(Object.values(degrees(gr(es))).every((d) => d.deg === 2)).toBe(true);
    expect([components(gr(cycle(6))).length, components(gr(two)).length]).toEqual([1, 2]);
    expect(picked('planarity-coloring', 'iso')).toContain('components');
  });
  it('edge bounds: K5 and K3,3', () => {
    expect([complete(5).length, 3 * 5 - 6]).toEqual([10, 9]);
    expect([K33.length, 2 * 6 - 4, 3 * 6 - 6]).toEqual([9, 8, 12]);
    // no embedding of K5 or K3,3 reaches the number of faces Euler's formula needs (all rotation systems)
    const maxFaces = (n: number, es: E[]) => {
      const opts = range(n).map((v) => { const ns = range(n).filter((u) => same(u, v, es)); return perms(ns.slice(1)).map((p) => [ns[0]!, ...p]); });
      let best = 0;
      const go = (v: number, r: number[][]) => { if (v === n) best = Math.max(best, facesOf(r).length); else for (const o of opts[v]!) go(v + 1, [...r, o]); };
      go(0, []);
      return best;
    };
    expect(maxFaces(4, complete(4))).toBe(minFace(4, 6));
    expect(maxFaces(5, W)).toBe(minFace(5, 8));
    expect(maxFaces(5, complete(5))).toBeLessThan(minFace(5, 10));
    expect(maxFaces(6, K33)).toBeLessThan(minFace(6, 9));
  });
  it('Welsh–Powell: optimal on G, 3 colours on the path', () => {
    const path: E[] = range(5).map((i) => [i, i + 1]);
    expect(welsh([4, 0, 1, 2, 3], W)).toBe(3);
    expect(welsh([2, 5, 3, 4, 1, 6].map((x) => x - 1), path)).toBe(3);
    expect(chi(6, path)).toBe(2);
  });
  it('lesson: faces and the K3,3 tool preset', () => {
    gapIs('planarity-coloring', 'euler', minFace(7, 11));
    expect(11).toBeLessThanOrEqual(3 * 7 - 6);
    const { g, errors } = parseEdgeList(lesson('planarity-coloring').find((c) => c.t === 'tool')!.props!.edges, false);
    expect(errors).toEqual([]);
    expect(g.edges).toHaveLength(9);
    expect(bipartite(g)).toMatchObject({ ok: true, parts: [[1, 2, 3], [4, 5, 6]] });
  });
});

// ---------- flows ----------
type Arc = [string, string, number];
const cutCap = (arcs: Arc[], S: string[]) => arcs.filter(([u, v]) => S.includes(u) && !S.includes(v)).reduce((s, a) => s + a[2], 0);
const cuts = (arcs: Arc[]) => [['s'], ['s', 'a'], ['s', 'b'], ['s', 'a', 'b']].map((S) => ({ S, c: cutCap(arcs, S) })).sort((x, y) => x.c - y.c);
/** Independent maximum: tries every integer flow. */
function bruteFlow(arcs: Arc[]) {
  let best = 0;
  const go = (i: number, f: number[]) => {
    if (i < arcs.length) { for (let x = 0; x <= arcs[i]![2]; x++) go(i + 1, [...f, x]); return; }
    const net = (v: string) => arcs.reduce((s, [a, b], k) => s + (a === v ? f[k]! : 0) - (b === v ? f[k]! : 0), 0);
    if (net('a') === 0 && net('b') === 0) best = Math.max(best, net('s'));
  };
  go(0, []);
  return best;
}

describe('network-flows', () => {
  for (const l of LANGS) {
    it(`${l}: every step is a valid flow, the last equals the minimum cut`, () => {
      const r = rows(page(l, 'network-flows'));
      const t = r.filter((x) => x[0]!.includes('\\to'));
      expect(t).toHaveLength(5);
      const arcs = t.map((x) => [...x[0]!.replace(/\$/g, '').split(' \\to '), Number(x[1])] as unknown as Arc);
      const value = r[r.indexOf(t[4]!) + 1]!.slice(2).map(Number);
      for (const k of [0, 1, 2]) {
        const f = t.map((x) => Number(x[k + 2]));
        f.forEach((x, i) => { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(arcs[i]![2]); });
        const net = (v: string) => arcs.reduce((s, [a, b], i) => s + (a === v ? f[i]! : 0) - (b === v ? f[i]! : 0), 0);
        expect([net('s'), net('a'), net('b'), net('t')]).toEqual([value[k], 0, 0, -value[k]!]);
      }
      const c = cuts(arcs);
      expect(value).toEqual([2, 3, 5]);
      expect(bruteFlow(arcs)).toBe(5);
      expect(c[0]).toEqual({ S: ['s', 'b'], c: 5 });
      expect(c[1]!.c).toBeGreaterThan(5);
      gapIs('network-flows', 'cut', cutCap(arcs, ['s', 'b']));
      const more = arcs.map(([u, v, x]) => [u, v, u === 'b' ? 4 : x] as Arc); // the "try it" change
      expect(bruteFlow(more)).toBe(7);
      expect(cuts(more)[0]).toEqual({ S: ['s'], c: 7 });
    });
  }
  it('lesson arithmetic', () => {
    gapIs('network-flows', 'conservation', 4 + 3 - 5);
    expect(picked('network-flows', 'bottleneck')).toBe(String(Math.min(4, 2, 3)));
  });
});

// ---------- critical path ----------
type W3 = { i: number; j: number; d: number };
/** Independent method: enumerate all paths; earliest = longest path from 1, latest = T − longest path to the end. */
function longest(w: W3[], from: number, to: number): number {
  return from === to ? 0 : Math.max(-Infinity, ...w.filter((x) => x.i === from).map((x) => x.d + longest(w, x.j, to)));
}
const pathsTo = (w: W3[], v: number, end: number): number[][] => (v === end ? [[v]] : w.filter((x) => x.i === v).flatMap((x) => pathsTo(w, x.j, end).map((p) => [v, ...p])));
const pert = (a: number, m: number, b: number) => (a + 4 * m + b) / 6;

describe('critical-path', () => {
  for (const l of LANGS) {
    it(`${l}: times, floats and the critical path`, () => {
      const src = page(l, 'critical-path');
      const t = rows(src).filter((x) => /^\(\d, \d\)$/.test(x[1] ?? ''));
      expect(t).toHaveLength(7);
      const w = t.map((x) => { const [i, j] = x[1]!.match(/\d/g)!.map(Number); return { i: i!, j: j!, d: Number(x[2]) }; });
      const A = range(5, 1).map((v) => longest(w, 1, v)), T = A[4]!, B = range(5, 1).map((v) => T - longest(w, v, 5));
      expect(A).toEqual([0, 3, 7, 9, 12]);
      expect(B).toEqual([0, 3, 7, 10, 12]);
      for (const [k, x] of w.entries()) {
        const tf = B[x.j - 1]! - A[x.i - 1]! - x.d, ff = A[x.j - 1]! - A[x.i - 1]! - x.d;
        expect([Number(t[k]![3]), Number(t[k]![4])], t[k]![0]).toEqual([tf, ff]);
        expect(ff).toBeGreaterThanOrEqual(0);
        expect(ff).toBeLessThanOrEqual(tf);
        // meaning of TF: a delay by TF keeps the duration, one more day does not
        const late = (d: number) => longest(w.map((y, n) => (n === k ? { ...y, d: y.d + d } : y)), 1, 5);
        expect([late(tf), late(tf + 1)]).toEqual([T, T + 1]);
      }
      const len = (p: number[]) => p.slice(1).reduce((s, j, k) => s + w.find((x) => x.i === p[k] && x.j === j)!.d, 0);
      expect(pathsTo(w, 1, 5).filter((p) => len(p) === T)).toEqual([[1, 2, 3, 5]]);
      const w2 = w.map((x) => (x.i === 2 && x.j === 4 ? { ...x, d: 8 } : x)); // the "try it" change
      expect(longest(w2, 1, 5)).toBe(13);
      expect(3 + 8 + 2).toBe(13);
    });
  }
  it('PERT estimates', () => {
    expect(pert(3, 4, 11)).toBe(5);
    expect((11 - 3) / 6).toBeCloseTo(1.33, 2);
    gapIs('critical-path', 'pert', pert(2, 5, 14));
    expect((2 + 5 + 14) / 3).toBe(7);
  });
  it('lesson arithmetic', () => {
    gapIs('critical-path', 'earliest', Math.max(3 + 6, 7 + 1));
    gapIs('critical-path', 'latest', Math.min(10 - 1, 12 - 5));
    expect(picked('critical-path', 'float')).toBe('$TF = 1$, $FF = 0$');
  });
});
