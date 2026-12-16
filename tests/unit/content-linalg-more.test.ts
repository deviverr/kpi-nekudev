/**
 * Checks every number used in the extra linear algebra topics: self-adjoint-operators, jordan-form, quadratic-forms
 * (content/{uk,en}/linalg and lessons/linalg). Decompositions are verified by multiplying back.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { all, create } from 'mathjs';
import { fromNumbers, det, inverse, mul, transpose, rank, eqMat, subM, identity, scale, opEigen, charPoly, parseMatrix } from '../../src/tools/linalg/linalg';
import { F } from '../../src/tools/linalg/fraction';

const M = fromNumbers;
type Mat = ReturnType<typeof M>;
const math = create(all!);
const str = (A: Mat) => A.map((r) => r.map((x) => x.toString()).join(' ')).join('; ');
const d = (rows: number[][]) => Number(det(M(rows)).toString());
const pow = (A: Mat, n: number): Mat => (n === 0 ? identity(A.length) : mul(A, pow(A, n - 1)));
const isEig = (A: number[][], l: number, v: number[]) => {
  expect(v.some((x) => x !== 0)).toBe(true);
  expect(A.map((r) => r.reduce((s, x, i) => s + x * v[i]!, 0))).toEqual(v.map((x) => l * x));
};
const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);
const page = (lang: string, slug: string) => readFileSync(join('content', lang, 'linalg', `${slug}.mdx`), 'utf8');
const lesson = (slug: string) => JSON.parse(readFileSync(join('lessons', 'linalg', `${slug}.json`), 'utf8')).steps as { id?: string; answer?: number; answers?: { uk: string[] } }[];
const card = (slug: string, id: string) => lesson(slug).find((c) => c.id === id)!;
const gap = (slug: string, id: string) => card(slug, id).answers!.uk[0]!;

describe('extra linalg topics exist', () => {
  it('both languages, order, lecture and one tool', () => {
    for (const [s, order, lec] of [['self-adjoint-operators', 17, 13], ['jordan-form', 18, 14], ['quadratic-forms', 19, 14]] as const) {
      for (const lang of ['uk', 'en']) {
        const src = page(lang, s);
        expect(src).toMatch(new RegExp(`^order: ${order}$`, 'm'));
        expect(src).toMatch(new RegExp(`^lecture: .*${lec}`, 'm'));
        expect((src.match(/<Tool |<Run/g) ?? []).length).toBe(1);
      }
    }
  });
});

describe('self-adjoint-operators', () => {
  const A = [[5, 2], [2, 2]];
  it('orthonormal diagonalization', () => {
    expect(charPoly(M(A)).map(Number).map(Math.abs).sort()).toEqual([1, 6, 7]);
    isEig(A, 1, [1, -2]); isEig(A, 6, [2, 1]);
    expect(dot([1, -2], [2, 1])).toBe(0);
    const P = M([[1, 2], [-2, 1]]);
    expect(str(mul(transpose(P), P))).toBe('5 0; 0 5');
    // Q = P/sqrt5, so QᵀAQ = PᵀAP / 5 and Q D Qᵀ = P D Pᵀ / 5
    expect(str(scale(mul(mul(transpose(P), M(A)), P), F('1/5')))).toBe('1 0; 0 6');
    expect(str(scale(mul(mul(P, M([[1, 0], [0, 6]])), transpose(P)), F('1/5')))).toBe('5 2; 2 2');
    expect(Number(det(P)) / 5).toBe(1);
  });
  it('adjoint: (Ax, y) = (x, A^T y), and the Gram matrix formula', () => {
    const B = [[1, 3], [0, 2]], x = [1, 1], y = [2, -1];
    const ap = (A_: number[][], v: number[]) => A_.map((r) => dot(r, v));
    expect(ap(B, x)).toEqual([4, 2]);
    expect(ap([[1, 0], [3, 2]], y)).toEqual([2, 4]);
    expect(dot([4, 2], y)).toBe(6); expect(dot(x, [2, 4])).toBe(6);
    // basis a1 = (1, 0), a2 = (1, 2): Γ = TᵀT; the operator with matrix B there has adjoint Γ⁻¹BᵀΓ
    const T = M([[1, 1], [0, 2]]), G = mul(transpose(T), T), Bm = M(B);
    const star = mul(mul(inverse(G)!, transpose(Bm)), G);
    const std = mul(mul(T, Bm), inverse(T)!);
    expect(eqMat(mul(mul(T, star), inverse(T)!), transpose(std))).toBe(true);
    expect(eqMat(star, transpose(Bm))).toBe(false);
  });
  it('repeated eigenvalue', () => {
    const S = [[2, 1, 1], [1, 2, 1], [1, 1, 2]];
    isEig(S, 4, [1, 1, 1]); isEig(S, 1, [1, -1, 0]); isEig(S, 1, [1, 1, -2]);
    expect([dot([1, 1, 1], [1, -1, 0]), dot([1, 1, 1], [1, 1, -2]), dot([1, -1, 0], [1, 1, -2])]).toEqual([0, 0, 0]);
    expect(rank(subM(M(S), identity(3)))).toBe(1);
  });
  it('rotation and reflection are orthogonal; the reflection axis is at φ/2', () => {
    for (const f of [0.3, 1.2, 2.5]) {
      const c = Math.cos(f), s = Math.sin(f);
      for (const [Q, dt] of [[[[c, -s], [s, c]], 1], [[[c, s], [s, -c]], -1]] as [number[][], number][]) {
        const q = math.multiply(math.transpose(Q), Q) as number[][];
        expect(q[0]![0]).toBeCloseTo(1, 12); expect(q[0]![1]).toBeCloseTo(0, 12); expect(q[1]![1]).toBeCloseTo(1, 12);
        expect(math.det(Q)).toBeCloseTo(dt, 12);
      }
      const v = [Math.cos(f / 2), Math.sin(f / 2)];
      expect(c * v[0]! + s * v[1]!).toBeCloseTo(v[0]!, 12); expect(s * v[0]! - c * v[1]!).toBeCloseTo(v[1]!, 12);
    }
    const U = M([[1, 1], [0, 1]]);
    expect(det(U).toString()).toBe('1'); expect(eqMat(mul(transpose(U), U), identity(2))).toBe(false);
  });
  it('tool preset and the suggested non-symmetric matrix', () => {
    const r = opEigen(parseMatrix('5 2; 2 2'), 'uk');
    expect(r.eigen!.map((e) => Number(e.value)).sort()).toEqual([1, 6]);
    const n = opEigen(parseMatrix('4 1; 2 3'), 'uk').eigen!;
    const [p, q] = n.map((e) => e.vectors![0]!.map(Number));
    expect(dot(p!, q!)).not.toBe(0);
  });
  it('lesson', () => {
    expect(gap('self-adjoint-operators', 'adjoint')).toBe('7');
    expect(1 * 3 + 3 * Number(gap('self-adjoint-operators', 'orthogonal-pair'))).toBe(0);
    expect(Math.hypot(6, 8)).toBe(Number(gap('self-adjoint-operators', 'length')));
    const orth = [M([[1, 1], [1, -1]]), M([[1, 1], [0, 1]]), M([['3/5', '4/5'], ['4/5', '-3/5']]), M([['3/5', '4/5'], ['4/5', '3/5']])].map((Q) => eqMat(mul(transpose(Q), Q), identity(2)));
    expect(orth).toEqual([false, false, true, false]);
    expect(card('self-adjoint-operators', 'orthogonal-matrix').answer).toBe(2);
    expect([[[1, 2], [-2, 1]], [[3, -1], [-1, 0]], [[1, 1], [0, 1]], [[0, 2], [3, 0]]].map((x) => eqMat(M(x), transpose(M(x))))).toEqual([false, true, false, false]);
    expect(card('self-adjoint-operators', 'symmetric').answer).toBe(1);
  });
});

describe('jordan-form', () => {
  it('A^5 by diagonalization', () => {
    const A = M([[4, -2], [1, 1]]), P = M([[1, 2], [1, 1]]), Pi = M([[-1, 2], [1, -1]]), D = M([[2, 0], [0, 3]]);
    isEig([[4, -2], [1, 1]], 2, [1, 1]); isEig([[4, -2], [1, 1]], 3, [2, 1]);
    expect(eqMat(mul(P, Pi), identity(2))).toBe(true);
    expect(eqMat(mul(mul(P, D), Pi), A)).toBe(true);
    expect(str(pow(D, 5))).toBe('32 0; 0 243');
    expect(str(mul(mul(P, pow(D, 5)), Pi))).toBe('454 -422; 211 -179');
    expect(str(pow(A, 5))).toBe('454 -422; 211 -179');
  });
  it('Jordan form of B', () => {
    const B = M([[3, 1], [-1, 1]]), N = subM(B, scale(identity(2), F(2))), P = M([[1, 1], [-1, 0]]);
    expect(str(N)).toBe('1 1; -1 -1'); expect(rank(N)).toBe(1);
    expect(str(mul(N, M([[1], [-1]])))).toBe('0; 0');
    expect(str(mul(N, M([[1], [0]])))).toBe('1; -1');
    const J = mul(mul(inverse(P)!, B), P);
    expect(str(J)).toBe('2 1; 0 2');
    expect(eqMat(mul(mul(P, J), inverse(P)!), B)).toBe(true);
    expect(str(pow(B, 3))).toBe('20 12; -12 -4');
    for (const n of [2, 3, 4, 7]) expect(str(pow(J, n))).toBe(`${2 ** n} ${n * 2 ** (n - 1)}; 0 ${2 ** n}`);
  });
  it('table for order 3 and the block-count formula', () => {
    const blocks = (sizes: number[], l: number) => { // Jordan matrix from block sizes
      const n = sizes.reduce((a, b) => a + b), J = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? l : 0)));
      let o = 0; for (const k of sizes) { for (let i = 0; i < k - 1; i++) J[o + i]![o + i + 1] = 1; o += k; }
      return M(J);
    };
    for (const [sizes, r] of [[[1, 1, 1], 0], [[2, 1], 1], [[3], 2], [[2, 2], 2], [[3, 1], 2]] as [number[], number][]) {
      const n = sizes.reduce((a, b) => a + b), N = subM(blocks(sizes, 5), scale(identity(n), F(5)));
      expect(rank(N)).toBe(r); expect(n - r).toBe(sizes.length);
      for (const k of [1, 2, 3]) expect(rank(pow(N, k - 1)) - rank(pow(N, k))).toBe(sizes.filter((s) => s >= k).length);
    }
  });
  it('tool preset: one eigenvector for the double eigenvalue', () => {
    const e = opEigen(parseMatrix('3 1; -1 1'), 'uk').eigen!;
    expect(e).toHaveLength(1); expect(e[0]!.mult).toBe(2); expect(e[0]!.vectors).toHaveLength(1);
    expect(opEigen(parseMatrix('4 -2; 1 1'), 'uk').eigen).toHaveLength(2);
  });
  it('lesson', () => {
    expect(gap('jordan-form', 'power')).toBe(String(2 ** 10));
    expect(gap('jordan-form', 'blocks')).toBe('2');
    expect(pow(M([[3, 1], [0, 3]]), 2)[0]![1]!.toString()).toBe(gap('jordan-form', 'block-square'));
    const diag = ['2 0; 0 2', '1 1; 0 2', '0 1; 1 0', '2 1; 0 2'].map((s) => opEigen(parseMatrix(s), 'uk').eigen!.reduce((n, e) => n + e.vectors!.length, 0) === 2);
    expect(diag).toEqual([true, true, true, false]);
    expect(card('jordan-form', 'diagonalizable').answer).toBe(3);
  });
});

describe('quadratic-forms', () => {
  const minors = (A: number[][]) => A.map((_, k) => d(A.slice(0, k + 1).map((r) => r.slice(0, k + 1))));
  it("Lagrange's method multiplies back", () => {
    const A = [[1, 2, -1], [2, 1, 1], [-1, 1, 3]];
    const U = M([[1, 2, -1], [0, 1, -1], [0, 0, 1]]); // y = Ux, f = yᵀDy
    expect(eqMat(mul(mul(transpose(U), M([[1, 0, 0], [0, -3, 0], [0, 0, 5]])), U), M(A))).toBe(true);
    for (const [x, y, z] of [[1, 2, 3], [-2, 1, 4], [3, -5, 1]] as number[][]) {
      const f = x! ** 2 + y! ** 2 + 3 * z! ** 2 + 4 * x! * y! - 2 * x! * z! + 2 * y! * z!;
      expect((x! + 2 * y! - z!) ** 2 - 3 * (y! - z!) ** 2 + 5 * z! ** 2).toBe(f);
      expect(dot([x!, y!, z!], A.map((r) => dot(r, [x!, y!, z!])))).toBe(f);
    }
    expect(minors(A)).toEqual([1, -3, -15]);
    const ev = (math.eigs(A).values as number[]);
    expect([ev.filter((v) => v > 0).length, ev.filter((v) => v < 0).length]).toEqual([2, 1]);
  });
  it("Sylvester's criterion", () => {
    const P = [[2, 1, 0], [1, 2, 1], [0, 1, 2]];
    expect(minors(P)).toEqual([2, 3, 4]);
    expect((math.eigs(P).values as number[]).every((v) => v > 0)).toBe(true);
    expect(minors(P.map((r) => r.map((x) => -x)))).toEqual([-2, 3, -4]);
    expect(minors([[0, 0], [0, -1]]).map(Math.abs)).toEqual([0, 0]);
  });
  it('curve: rotation, translation, parametric preset', () => {
    const f = (x: number, y: number) => 5 * x * x + 4 * x * y + 2 * y * y - 14 * x - 8 * y + 5, s = Math.sqrt(5);
    for (const [u, v] of [[0, 0], [1, 2], [-3, 0.5], [2, -1]] as [number, number][]) {
      const x = (u + 2 * v) / s, y = (-2 * u + v) / s;
      expect(u * u + 6 * v * v + (2 / s) * u - (36 / s) * v + 5).toBeCloseTo(f(x, y), 10);
      expect((u + 1 / s) ** 2 + 6 * (v - 3 / s) ** 2 - 6).toBeCloseTo(f(x, y), 10);
    }
    // centre: u = -1/√5, v = 3/√5 → (1, 1)
    expect((-1 / s + 6 / s) / s).toBeCloseTo(1, 12); expect((2 / s + 3 / s) / s).toBeCloseTo(1, 12);
    for (const lang of ['uk', 'en']) {
      const src = page(lang, 'quadratic-forms');
      const xt = math.compile(src.match(/xt="([^"]+)"/)![1]!), yt = math.compile(src.match(/yt="([^"]+)"/)![1]!);
      const dist: number[] = [];
      for (let t = 0; t < 2 * Math.PI; t += 0.01) {
        const x = xt.evaluate({ t }) as number, y = yt.evaluate({ t }) as number;
        expect(f(x, y)).toBeCloseTo(0, 9); dist.push(Math.hypot(x - 1, y - 1));
      }
      expect(Math.max(...dist)).toBeCloseTo(Math.sqrt(6), 3); expect(Math.min(...dist)).toBeCloseTo(1, 3);
    }
  });
  it('lesson', () => {
    expect(gap('quadratic-forms', 'matrix')).toBe('-4');
    for (const [x, y] of [[1, 2], [3, -1]] as [number, number][]) {
      expect((x + 3 * y) ** 2 - 4 * y * y).toBe(x * x + 6 * x * y + 5 * y * y);
      expect((x - 2 * y) ** 2 + Number(gap('quadratic-forms', 'lagrange')) * y * y).toBe(x * x - 4 * x * y + 7 * y * y);
    }
    const pd = [[[1, 2], [2, 1]], [[-2, 0], [0, -3]], [[2, 1], [1, 3]], [[4, 2], [2, 1]]].map((A) => minors(A).every((m) => m > 0));
    expect(pd).toEqual([false, false, true, false]);
    expect(card('quadratic-forms', 'sylvester').answer).toBe(2);
    expect(d([[1, 2], [2, 1]])).toBe(-3); expect(d([[2, 1], [1, 3]])).toBe(5);
    isEig([[3, 1], [1, 3]], 2, [1, -1]); isEig([[3, 1], [1, 3]], 4, [1, 1]);
    expect(Math.sqrt(8 / 2)).toBe(Number(gap('quadratic-forms', 'semi-axis')));
  });
});
