/**
 * Checks every number used in the linear algebra topics (content/{uk,en}/linalg).
 * Each describe block matches one topic slug; exact arithmetic via src/tools/linalg.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromNumbers, det, inverse, mul, transpose, rank, solve, eqMat, subM, identity, scale } from '../../src/tools/linalg/linalg';
import { F } from '../../src/tools/linalg/fraction';

const SLUGS = ['matrices', 'determinants', 'rank', 'inverse', 'cramer', 'gauss', 'vectors', 'dot-product', 'cross-product',
  'line-2d', 'conics', 'space-lines-planes', 'quadric-surfaces', 'linear-spaces', 'euclidean-spaces', 'linear-operators'];

type V = number[];
const M = fromNumbers;
const str = (A: ReturnType<typeof M>) => A.map((r) => r.map((x) => x.toString()).join(' ')).join('; ');
const d = (rows: number[][]) => det(M(rows)).toString();
const dot = (a: V, b: V) => a.reduce((s, x, i) => s + x * b[i]!, 0);
const len = (a: V) => Math.sqrt(dot(a, a));
const cross = (a: V, b: V): V => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const deg = (rad: number) => (rad * 180) / Math.PI;

describe('linalg topics exist', () => {
  it('both languages, every slug, order and lecture', () => {
    SLUGS.forEach((s, i) => {
      for (const lang of ['uk', 'en']) {
        expect(readdirSync(join('content', lang, 'linalg'))).toContain(`${s}.mdx`);
        const src = readFileSync(join('content', lang, 'linalg', `${s}.mdx`), 'utf8');
        expect(src).toMatch(new RegExp(`^order: ${i + 1}$`, 'm'));
        expect(/^lecture:/m.test(src)).toBe(i < 12);
        expect(src.match(/<Tool /g)?.length).toBe(1);
      }
    });
  });
});

describe('matrices', () => {
  const A = M([[2, -1, 0], [1, 3, 2]]), B = M([[1, 2], [0, -1], [3, 1]]);
  it('AB, BA, transpose', () => {
    expect(str(mul(A, B))).toBe('2 5; 7 1');
    expect(str(mul(B, A))).toBe('4 5 4; -1 -3 -2; 7 0 2');
    expect(str(transpose(A))).toBe('2 1; -1 3; 0 2');
    expect(str(scale(A, F(3)))).toBe('6 -3 0; 3 9 6');
  });
});

describe('determinants', () => {
  it('2x2 and 3x3', () => {
    expect(d([[3, -2], [4, 5]])).toBe('23');
    expect(d([[2, 1, -1], [0, 3, 2], [1, -2, 4]])).toBe('37');
    // Sarrus terms and the cofactor expansion along row 1
    expect(2 * 3 * 4 + 1 * 2 * 1 + -1 * 0 * -2).toBe(26);
    expect(-1 * 3 * 1 + 1 * 0 * 4 + 2 * 2 * -2).toBe(-11);
    expect(2 * (3 * 4 - 2 * -2) - 1 * (0 * 4 - 2 * 1) + -1 * (0 * -2 - 3 * 1)).toBe(37);
    // swapping rows changes the sign, a zero row gives 0
    expect(d([[0, 3, 2], [2, 1, -1], [1, -2, 4]])).toBe('-37');
    expect(d([[2, 1, -1], [4, 2, -2], [1, -2, 4]])).toBe('0');
  });
});

describe('rank', () => {
  it('rank 2', () => {
    expect(rank(M([[1, 2, -1, 3], [2, 4, 1, 0], [3, 6, 0, 3]]))).toBe(2);
    expect(d([[2, -1], [4, 1]])).toBe('6');
    expect(d([[-1, 3], [1, 0]])).toBe('-3');
    expect(rank(M([[1, 2, -1, 3], [2, 4, 1, 0], [3, 6, 0, 4]]))).toBe(3);
    expect(rank(M([[1, 2, -1, 3], [0, 0, 3, -6], [0, 0, 0, 0]]))).toBe(2);
  });
});

describe('inverse', () => {
  const A = M([[2, 1], [5, 3]]), B = M([[1, 2], [3, 4]]);
  it('inverse and matrix equations', () => {
    expect(d([[2, 1], [5, 3]])).toBe('1');
    const Ai = inverse(A)!;
    expect(str(Ai)).toBe('3 -1; -5 2');
    expect(eqMat(mul(A, Ai), identity(2))).toBe(true);
    const X1 = mul(Ai, B), X2 = mul(B, Ai);
    expect(str(X1)).toBe('0 2; 1 -2');
    expect(str(X2)).toBe('-7 3; -11 5');
    expect(eqMat(mul(A, X1), B)).toBe(true);
    expect(eqMat(mul(X2, A), B)).toBe(true);
    expect(d([[1, 2, 0], [0, 1, 1], [1, 0, 2]])).toBe('4');
  });
});

describe('cramer', () => {
  const A = [[1, 2, -1], [2, -1, 1], [3, 1, 2]], b = [2, 3, 11];
  const repl = (j: number) => A.map((r, i) => r.map((x, k) => (k === j ? b[i]! : x)));
  it('determinants and solution', () => {
    expect(d(A)).toBe('-10');
    expect([0, 1, 2].map((j) => d(repl(j)))).toEqual(['-10', '-20', '-30']);
    const s = solve(M(A), b.map((x) => F(x)));
    expect(s.kind).toBe('unique');
    if (s.kind === 'unique') expect(s.x.map(String)).toEqual(['1', '2', '3']);
  });
});

describe('gauss', () => {
  const A = [[1, 1, -1], [2, 3, 1], [3, 4, 0]];
  it('infinitely many solutions', () => {
    expect(rank(M(A))).toBe(2);
    expect(rank(M(A.map((r, i) => [...r, [1, 5, 6][i]!])))).toBe(2);
    const s = solve(M(A), [1, 5, 6].map((x) => F(x)));
    expect(s.kind).toBe('many');
    for (const c of [0, 1, -2, 5]) {
      const x = [-2 + 4 * c, 3 - 3 * c, c];
      expect(A.map((r) => dot(r, x))).toEqual([1, 5, 6]);
    }
  });
  it('inconsistent when 6 becomes 7', () => {
    expect(rank(M(A.map((r, i) => [...r, [1, 5, 7][i]!])))).toBe(3);
    expect(solve(M(A), [1, 5, 7].map((x) => F(x))).kind).toBe('none');
  });
});

describe('vectors', () => {
  it('coordinates, length, combination', () => {
    const AB = [4 - 1, 2 - -2, 3 - 3];
    expect(AB).toEqual([3, 4, 0]);
    expect(len(AB)).toBe(5);
    const a = [2, -1, 2], b = [1, 0, -3];
    expect(len(a)).toBe(3);
    expect(a.map((x, i) => 2 * x - b[i]!)).toEqual([3, -2, 7]);
    expect(a.map((x, i) => x + b[i]!)).toEqual([3, -1, -1]);
    // direction cosines squared sum to 1
    expect(a.reduce((s, x) => s + (x / 3) ** 2, 0)).toBeCloseTo(1, 12);
  });
});

describe('dot-product', () => {
  const a = [2, -1, 2], b = [1, 1, 4];
  it('angle, projection, orthogonality', () => {
    expect(dot(a, b)).toBe(9);
    expect(len(b)).toBeCloseTo(3 * Math.SQRT2, 12);
    expect(deg(Math.acos(dot(a, b) / (len(a) * len(b))))).toBeCloseTo(45, 10);
    expect(dot(a, b) / len(a)).toBe(3);
    expect(dot(a, [1, 2, 0])).toBe(0);
    expect(len(a)).toBe(3);
  });
});

describe('cross-product', () => {
  const a = [1, 2, 2], b = [2, 1, -2], c = [1, 1, 1];
  it('area, volume, coplanarity', () => {
    expect(cross(a, b)).toEqual([-6, 6, -3]);
    expect(len(cross(a, b))).toBe(9);
    expect(dot(cross(a, b), a)).toBe(0);
    expect(d([[1, 2, 2], [2, 1, -2], [1, 1, 1]])).toBe('-3');
    expect(dot(cross(a, b), c)).toBe(-3);
    expect(d([a, b, c])).toBe('-3');
    expect(d([a, b, [3, 3, 0]])).toBe('0');
  });
});

describe('line-2d', () => {
  it('line through A(1,3), B(4,-3)', () => {
    const L = (x: number, y: number) => 2 * x + y - 5;
    expect(L(1, 3)).toBe(0);
    expect(L(4, -3)).toBe(0);
    expect(L(5 / 2, 0)).toBe(0);
    expect(L(0, 5)).toBe(0);
    // intersection with y = 3x + 1 at (4/5, 17/5); y = 0.5x + 1 is perpendicular (k1 k2 = -1)
    expect(-2 * 0.8 + 5).toBeCloseTo(3.4, 12);
    expect(3 * 0.8 + 1).toBeCloseTo(3.4, 12);
    expect(-2 * 0.5).toBe(-1);
    expect((-3 - 3) / (4 - 1)).toBe(-2);
    expect(Math.abs(L(4, 2)) / Math.sqrt(5)).toBeCloseTo(Math.sqrt(5), 12);
    // angle with 3x - y + 1 = 0
    expect(Math.abs((3 - -2) / (1 + -2 * 3))).toBe(1);
    expect(dot([2, 1], [3, -1]) / (Math.sqrt(5) * Math.sqrt(10))).toBeCloseTo(Math.SQRT1_2, 12);
  });
});

describe('conics', () => {
  it('ellipse, hyperbola, parabola, circle', () => {
    expect(Math.sqrt(25 - 9)).toBe(4);
    expect(4 / 5).toBe(0.8);
    // a focal property check: |MF1| + |MF2| = 2a at M(0, 3)
    expect(Math.hypot(4, 3) + Math.hypot(-4, 3)).toBe(10);
    expect(Math.sqrt(16 + 9)).toBe(5);
    expect(5 / 4).toBe(1.25);
    // parabola y^2 = 8x: 2p = 8, focus (2, 0); point (2, 4) is 4 from the focus and from x = -2
    expect(4 ** 2).toBe(8 * 2);
    expect(Math.hypot(2 - 2, 4)).toBe(2 - -2);
    // circle x^2 + y^2 - 2x + 4y - 4 = 0 -> (x-1)^2 + (y+2)^2 = 9
    for (const [x, y] of [[0, 0], [3, -1], [-2, 5]] as const) {
      expect(x * x + y * y - 2 * x + 4 * y - 4).toBe((x - 1) ** 2 + (y + 2) ** 2 - 9);
    }
  });
});

describe('space-lines-planes', () => {
  const P = (x: number, y: number, z: number) => x + y + 2 * z - 5;
  it('plane through three points', () => {
    expect(cross([1, 1, -1], [2, 0, -1])).toEqual([-1, -1, -2]);
    expect([P(1, 0, 2), P(2, 1, 1), P(3, 0, 1)]).toEqual([0, 0, 0]);
    expect(d([[1, 1, -1], [2, 0, -1], [-1, 1, 0]])).toBe('0');
    expect(P(0, 1, 2)).toBe(0);
    expect(d([[1, 1, -1], [2, 0, -1], [-1, 1, 1]])).toBe('-2');
    expect(Math.abs(P(0, 0, 0)) / Math.sqrt(6)).toBeCloseTo(5 / Math.sqrt(6), 12);
  });
  it('line meets plane at t = 1', () => {
    const at = (t: number) => [1 + 2 * t, -1 + t, 3 - 2 * t] as const;
    expect(P(...at(1))).toBe(0);
    expect(at(1)).toEqual([3, 0, 1]);
    expect(P(...at(0))).toBe(1);
  });
});

describe('quadric-surfaces', () => {
  it('completing squares', () => {
    for (const [x, y, z] of [[0, 0, 0], [1, 2, 3], [-2, 5, -1], [3, -4, 2]] as const) {
      const lhs = x * x + 4 * y * y - z * z - 2 * x + 8 * y + 1;
      const can = (x - 1) ** 2 / 4 + (y + 1) ** 2 - z * z / 4 - 1;
      expect(lhs).toBe(4 * can);
    }
  });
});

describe('linear-spaces', () => {
  it('dependence, basis, coordinates', () => {
    const a1 = [1, 0, 2], a2 = [2, 1, 3], a3 = [0, 1, -1];
    expect(a2.map((x, i) => x - 2 * a1[i]!)).toEqual(a3);
    expect(rank(M([a1, a2, a3]))).toBe(2);
    expect(rank(M([a1, a2, [0, 1, 0]]))).toBe(3);
    expect(d([a1, a2, a3])).toBe('0');
    expect(a1.map((x, i) => -x + 2 * a2[i]!)).toEqual([3, 2, 4]);
  });
});

describe('euclidean-spaces', () => {
  it('Gram–Schmidt', () => {
    const b1 = [F(1), F(1), F(0)], b2 = [F('1/2'), F('-1/2'), F(1)], b3 = [F('-2/3'), F('2/3'), F('2/3')];
    const fdot = (u: typeof b1, v: typeof b1) => u.reduce((s, x, i) => s.add(x.mul(v[i]!)), F(0));
    const a2 = [F(1), F(0), F(1)], a3 = [F(0), F(1), F(1)];
    // b2 = a2 - (a2,b1)/(b1,b1) b1
    const k21 = fdot(a2, b1).div(fdot(b1, b1));
    expect(k21.toString()).toBe('1/2');
    expect(a2.map((x, i) => x.sub(k21.mul(b1[i]!)).toString())).toEqual(b2.map(String));
    const k31 = fdot(a3, b1).div(fdot(b1, b1)), k32 = fdot(a3, b2).div(fdot(b2, b2));
    expect([k31.toString(), k32.toString(), fdot(b2, b2).toString()]).toEqual(['1/2', '1/3', '3/2']);
    expect(a3.map((x, i) => x.sub(k31.mul(b1[i]!)).sub(k32.mul(b2[i]!)).toString())).toEqual(b3.map(String));
    expect([fdot(b1, b2), fdot(b1, b3), fdot(b2, b3)].every((x) => x.isZero())).toBe(true);
    expect(fdot(b3, b3).toString()).toBe('4/3');
    const G = mul(M([[1, 1, 0], [1, -1, 2], [-1, 1, 1]]), transpose(M([[1, 1, 0], [1, -1, 2], [-1, 1, 1]])));
    expect(str(G)).toBe('2 0 0; 0 6 0; 0 0 3');
    // orthonormal vectors e2 = (1,-1,2)/sqrt6, e3 = (-1,1,1)/sqrt3 are b2, b3 divided by their norms
    expect(Math.sqrt(1.5) * 2).toBeCloseTo(Math.sqrt(6), 12);
    expect(Math.sqrt(4 / 3) * 1.5).toBeCloseTo(Math.sqrt(3), 12);
  });
});

describe('linear-operators', () => {
  const A = M([[4, 1], [2, 3]]);
  it('eigenvalues and eigenvectors', () => {
    // λ² − 7λ + 10 = 0
    for (const l of [2, 5]) expect(det(subM(A, scale(identity(2), F(l)))).isZero()).toBe(true);
    expect(det(subM(A, scale(identity(2), F(3)))).toString()).toBe('-2');
    expect(str(mul(A, M([[1], [-2]])))).toBe('2; -4');
    expect(str(mul(A, M([[1], [1]])))).toBe('5; 5');
    expect(d([[2, 1], [2, 1]])).toBe('0');
    expect(d([[1, 1], [2, 0]])).toBe('-2');
    expect([4 + 3, 4 * 3 - 1 * 2]).toEqual([7, 10]);
  });
});
