import { describe, it, expect } from 'vitest';
import { Fraction, F } from '../../src/tools/linalg/fraction';
import {
  fromNumbers, parseMatrix, det, inverse, mul, identity, eqMat, rank, solve, minorMat, transpose,
  opDet, opInverseAdj, opInverseGJ, opRank, opCramer, opMatrixMethod, opGauss, opMul, opAdd, opScale, opTranspose,
  texOp, type Mat,
} from '../../src/tools/linalg/linalg';

// deterministic PRNG
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const randMat = (m: number, n: number, lo = -5, hi = 5): Mat => fromNumbers(Array.from({ length: m }, () => Array.from({ length: n }, () => ri(lo, hi))));

/** Leibniz formula: brute-force determinant. */
function detBrute(A: Mat): Fraction {
  const n = A.length;
  if (n === 1) return A[0]![0]!;
  let s = Fraction.ZERO;
  for (let j = 0; j < n; j++) {
    const t = A[0]![j]!.mul(detBrute(minorMat(A, 0, j)));
    s = j % 2 ? s.sub(t) : s.add(t);
  }
  return s;
}
/** Rank as the largest nonzero minor (brute force over row/col subsets). */
function rankBrute(A: Mat): number {
  const m = A.length, n = A[0]!.length;
  const subsets = (k: number, N: number): number[][] => {
    const out: number[][] = [];
    const rec = (start: number, cur: number[]) => { if (cur.length === k) { out.push(cur.slice()); return; } for (let i = start; i < N; i++) { cur.push(i); rec(i + 1, cur); cur.pop(); } };
    rec(0, []); return out;
  };
  for (let k = Math.min(m, n); k > 0; k--) for (const R of subsets(k, m)) for (const C of subsets(k, n)) if (!detBrute(R.map((i) => C.map((j) => A[i]![j]!))).isZero()) return k;
  return 0;
}
const matVec = (A: Mat, x: Fraction[]) => A.map((r) => r.reduce((s, a, j) => s.add(a.mul(x[j]!)), Fraction.ZERO));

describe('Fraction', () => {
  it('normalises and does exact arithmetic', () => {
    expect(new Fraction(6n, -8n).toString()).toBe('-3/4');
    expect(F('1/3').add(F('1/6')).toString()).toBe('1/2');
    expect(F('3/7').mul(F('7/3')).isOne()).toBe(true);
    expect(F(1).div(F(7)).add(F(2).div(F(7))).toString()).toBe('3/7');
    expect(F('0.25').toString()).toBe('1/4');
    expect(F('-1.5').toString()).toBe('-3/2');
    expect(F('2,5').toString()).toBe('5/2');
    expect(F('1e3').toString()).toBe('1000');
    expect(F('−2').toString()).toBe('-2');
    expect(F('2/4').eq(F('1/2'))).toBe(true);
    expect(F('1/3').cmp(F('1/2'))).toBe(-1);
    expect(F('-3/7').toTex()).toBe('-\\frac{3}{7}');
    expect(F('-3').toTexParen()).toBe('\\left(-3\\right)');
    expect(() => F('abc')).toThrow();
    expect(() => F(1).div(F(0))).toThrow();
  });
  it('handles big numbers without overflow', () => {
    let x = F(1);
    for (let i = 0; i < 40; i++) x = x.mul(F(1000003));
    expect(x.div(x).isOne()).toBe(true);
    expect(F('1/3').toNumber()).toBeCloseTo(0.3333333);
  });
});

describe('parse', () => {
  it('reads semicolon, newline and fraction input', () => {
    expect(parseMatrix('1 2; 3 4').map((r) => r.map(String))).toEqual([['1', '2'], ['3', '4']]);
    expect(parseMatrix('1, 2\n3, -1/2').map((r) => r.map(String))).toEqual([['1', '2'], ['3', '-1/2']]);
    expect(parseMatrix('[[1,2],[3,4]]').map((r) => r.map(String))).toEqual([['1', '2'], ['3', '4']]);
    expect(parseMatrix('0.5 2,5').map((r) => r.map(String))).toEqual([['1/2', '5/2']]);
    expect(() => parseMatrix('1 2; 3')).toThrow();
  });
});

describe('determinant', () => {
  it('hand-checked values', () => {
    expect(det(fromNumbers([[1, 2], [3, 4]])).toString()).toBe('-2');
    expect(det(fromNumbers([[2, -1, 3], [1, 4, 0], [5, 2, 1]])).toString()).toBe(String(2 * 4 * 1 + -1 * 0 * 5 + 3 * 1 * 2 - 3 * 4 * 5 - 2 * 0 * 2 - -1 * 1 * 1));
    expect(det(fromNumbers([[1, 2, 3], [4, 5, 6], [7, 8, 9]])).isZero()).toBe(true);
    expect(det(fromNumbers([[0, 1], [1, 0]])).toString()).toBe('-1');
  });
  it('every method equals the Leibniz brute force on random matrices', () => {
    for (let t = 0; t < 60; t++) {
      const n = ri(1, 5), A = randMat(n, n);
      const ref = detBrute(A);
      expect(det(A).eq(ref)).toBe(true);
      for (const m of ['formula', 'sarrus', 'triangle', 'gauss', 'cofactor'] as const) {
        const r = opDet(A, 'uk', m, ri(0, n - 1));
        expect(r.value!.eq(ref), `${m} n=${n}`).toBe(true);
        expect(r.steps.length).toBeGreaterThan(0);
      }
    }
  });
  it('Gauss method handles a zero first pivot (swap changes sign) and zero columns', () => {
    const A = fromNumbers([[0, 2, 1], [1, 1, 1], [2, 0, 3]]);
    const r = opDet(A, 'uk', 'gauss');
    expect(r.value!.eq(detBrute(A))).toBe(true);
    expect(r.steps.some((s) => s.tex?.includes('\\leftrightarrow'))).toBe(true);
    expect(opDet(fromNumbers([[0, 1], [0, 2]]), 'en', 'gauss').value!.isZero()).toBe(true);
  });
  it('rejects non-square', () => {
    expect(opDet(fromNumbers([[1, 2, 3]]), 'uk').error).toBeTruthy();
  });
});

describe('inverse', () => {
  it('A·A⁻¹ = E exactly on random invertible matrices, both methods', () => {
    let done = 0;
    while (done < 40) {
      const n = ri(1, 5), A = randMat(n, n);
      if (detBrute(A).isZero()) continue;
      done++;
      const E = identity(n);
      const inv = inverse(A)!;
      expect(eqMat(mul(A, inv), E)).toBe(true);
      expect(eqMat(mul(inv, A), E)).toBe(true);
      const adj = opInverseAdj(A, 'uk');
      const gj = opInverseGJ(A, 'en');
      expect(eqMat(adj.result!, inv)).toBe(true);
      expect(eqMat(gj.result!, inv)).toBe(true);
    }
  });
  it('hand-checked 2×2 inverse with fractions', () => {
    const r = opInverseAdj(fromNumbers([[2, 1], [7, 4]]), 'uk');
    expect(r.result!.map((x) => x.map(String))).toEqual([['4', '-1'], ['-7', '2']]);
    const s = opInverseAdj(fromNumbers([[1, 2], [3, 4]]), 'uk');
    expect(s.result!.map((x) => x.map(String))).toEqual([['-2', '1'], ['3/2', '-1/2']]);
  });
  it('singular matrices have no inverse', () => {
    const A = fromNumbers([[1, 2, 3], [2, 4, 6], [1, 0, 1]]);
    expect(inverse(A)).toBeNull();
    expect(opInverseAdj(A, 'uk').result).toBeUndefined();
    expect(opInverseGJ(A, 'uk').result).toBeUndefined();
  });
});

describe('rank', () => {
  it('equals the largest nonzero minor on random matrices (incl. dependent rows)', () => {
    for (let t = 0; t < 50; t++) {
      const m = ri(1, 4), n = ri(1, 4);
      let A = randMat(m, n, -3, 3);
      if (m > 1 && t % 3 === 0) A[m - 1] = A[0]!.map((x, j) => x.mul(F(2)).sub(A[1 % m]![j]!)); // force dependence
      if (t % 7 === 0) A = A.map((r) => r.map(() => F(0)));
      expect(rank(A)).toBe(rankBrute(A));
      expect(opRank(A, 'uk').value!.toNumber()).toBe(rankBrute(A));
    }
  });
  it('hand-checked', () => {
    expect(rank(fromNumbers([[1, 2, 3], [4, 5, 6], [7, 8, 9]]))).toBe(2);
    expect(rank(fromNumbers([[1, 2], [2, 4]]))).toBe(1);
  });
});

describe('systems', () => {
  it('unique solution: Cramer, matrix method and Gauss agree and satisfy A·x = b', () => {
    let done = 0;
    while (done < 30) {
      const n = ri(1, 4), A = randMat(n, n);
      if (detBrute(A).isZero()) continue;
      done++;
      const B = randMat(n, 1, -9, 9), b = B.map((r) => r[0]!);
      const c = opCramer(A, B, 'uk'), mm = opMatrixMethod(A, B, 'uk'), g = opGauss(A, B, 'uk');
      const x = c.result!.map((r) => r[0]!);
      expect(matVec(A, x).every((v, i) => v.eq(b[i]!))).toBe(true);
      expect(eqMat(mm.result!, c.result!)).toBe(true);
      expect(eqMat(g.result!, c.result!)).toBe(true);
    }
  });
  it('hand-checked 3×3 system', () => {
    const A = fromNumbers([[2, 1, -1], [-3, -1, 2], [-2, 1, 2]]), B = fromNumbers([[8], [-11], [-3]]);
    const g = opGauss(A, B, 'uk');
    expect(g.result!.map((r) => String(r[0]))).toEqual(['2', '3', '-1']);
    const c = opCramer(A, B, 'en');
    expect(c.answer).toBe('x_{1} = 2,\\; x_{2} = 3,\\; x_{3} = -1');
  });
  it('no solutions (Kronecker–Capelli)', () => {
    const A = fromNumbers([[1, 1], [2, 2]]), B = fromNumbers([[1], [3]]);
    expect(solve(A, [F(1), F(3)]).kind).toBe('none');
    const g = opGauss(A, B, 'uk');
    expect(g.steps.some((s) => s.tex?.includes('\\operatorname{rang} A = 1, \\quad \\operatorname{rang} (A \\mid B) = 2'))).toBe(true);
    // Cramer falls back to Gauss when Δ = 0
    expect(opCramer(A, B, 'uk').answer).toContain('немає');
  });
  it('infinitely many: every parameter choice satisfies the system', () => {
    for (let t = 0; t < 30; t++) {
      const m = ri(1, 4), n = ri(2, 5);
      const A = randMat(m, n, -3, 3);
      if (m > 1) A[m - 1] = A[0]!.map((x, j) => x.add(A[1 % m]![j]!));
      const x0 = Array.from({ length: n }, () => F(ri(-4, 4)));
      const b = matVec(A, x0); // consistent by construction
      const s = solve(A, b);
      expect(s.kind).not.toBe('none');
      if (s.kind === 'many') {
        expect(s.free.length).toBe(n - rankBrute(A));
        for (let k = 0; k < 3; k++) {
          const params = s.free.map(() => F(ri(-5, 5)));
          const x = s.expr.map((e) => e.k.reduce((acc, kk, f) => acc.add(kk.mul(params[s.free.indexOf(f)] ?? Fraction.ZERO)), e.c));
          expect(matVec(A, x).every((v, i) => v.eq(b[i]!))).toBe(true);
        }
      } else if (s.kind === 'unique') {
        expect(matVec(A, s.x).every((v, i) => v.eq(b[i]!))).toBe(true);
      }
    }
  });
  it('hand-checked infinite system with general solution text', () => {
    const A = fromNumbers([[1, 1, 1], [2, 2, 2]]), B = fromNumbers([[3], [6]]);
    const g = opGauss(A, B, 'uk');
    expect(g.answer).toContain('x_{1} = '.slice(0, 0) + '-x_{2} - x_{3} + 3');
    expect(g.answer).toContain('x_{2}, x_{3} \\in \\mathbb{R}');
  });
});

describe('basic ops and notation', () => {
  const A = fromNumbers([[1, 2], [3, 4]]), B = fromNumbers([[0, 1], [1, 0]]);
  it('sum, difference, scalar, product, transpose', () => {
    expect(opAdd(A, B, 'uk').result!.map((r) => r.map(String))).toEqual([['1', '3'], ['4', '4']]);
    expect(opAdd(A, B, 'uk', true).result!.map((r) => r.map(String))).toEqual([['1', '1'], ['2', '4']]);
    expect(opScale(A, F('1/2'), 'uk').result!.map((r) => r.map(String))).toEqual([['1/2', '1'], ['3/2', '2']]);
    const p = opMul(A, B, 'uk');
    expect(p.result!.map((r) => r.map(String))).toEqual([['2', '1'], ['4', '3']]);
    expect(p.steps.some((s) => s.tex === 'c_{11} = 1 \\cdot 0 + 2 \\cdot 1 = 2')).toBe(true);
    expect(opMul(fromNumbers([[1, 2, 3]]), A, 'uk').error).toBeTruthy();
    expect(eqMat(opTranspose(fromNumbers([[1, 2, 3]]), 'uk').result!, transpose(fromNumbers([[1, 2, 3]])))).toBe(true);
  });
  it('row operations are written R₂ − 3R₁ → R₂', () => {
    expect(texOp({ t: 'comb', i: 1, a: F(1), j: 0, b: F(-3) })).toBe('R_{2} - 3R_{1} \\to R_{2}');
    expect(texOp({ t: 'comb', i: 2, a: F(2), j: 0, b: F(1) })).toBe('2R_{3} + R_{1} \\to R_{3}');
    expect(texOp({ t: 'swap', i: 0, j: 1 })).toBe('R_{1} \\leftrightarrow R_{2}');
    expect(texOp({ t: 'scale', i: 0, k: F('1/3') })).toBe('\\frac{1}{3}R_{1} \\to R_{1}');
    const r = opRank(fromNumbers([[1, 2], [3, 4]]), 'uk');
    expect(r.steps.some((s) => s.tex?.includes('\\sim') && s.tex.includes('R_{2} - 3R_{1} \\to R_{2}'))).toBe(true);
  });
});
