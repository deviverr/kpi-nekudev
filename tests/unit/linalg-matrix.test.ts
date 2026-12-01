import { describe, it, expect } from 'vitest';
import { Fraction, F } from '../../src/tools/linalg/fraction';
import {
  fromNumbers, parseMatrix, det, inverse, mul, identity, eqMat, rank, solve, minorMat, transpose,
  opDet, opInverseAdj, opInverseGJ, opRank, opCramer, opMatrixMethod, opGauss, opMul, opAdd, opScale, opTranspose,
  texOp, opEigen, charPoly, rationalRoots, texPoly, MatrixParseError, type Mat,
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
  it('reports where the bad entry is (paste from text must not fail silently)', () => {
    const err = (t: string) => { try { parseMatrix(t); return null; } catch (e) { return e as MatrixParseError; } };
    expect(err('a 1\n2 3')).toMatchObject({ code: 'cell', row: 1, col: 1, token: 'a' });
    expect(err('1 2; 3 x5')).toMatchObject({ code: 'cell', row: 2, col: 2, token: 'x5' });
    expect(err('1 2; 3')).toMatchObject({ code: 'ragged', row: 2 });
    expect(err('   ')).toMatchObject({ code: 'empty' });
    expect(err('1 2; 3 4')).toBeNull();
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
  it('nested cofactor expansion never reuses a name: sub-minors are Δ₁, Δ₂, …', () => {
    const A = fromNumbers([[1, 2, 3, 4, 5], [2, 1, 0, 1, 2], [3, 0, 1, 2, 1], [1, 1, 1, 1, 0], [0, 2, 1, 3, 1]]);
    const r = opDet(A, 'uk', 'cofactor', 0);
    expect(r.value!.eq(detBrute(A))).toBe(true);
    expect(r.value!.toString()).toBe('-60');
    // every "name = …" definition with a determinant appears once
    const defs = r.steps.map((s) => /^(M_\{\d+\}|\\Delta_\{\d+\}) = \\begin\{vmatrix\}/.exec(s.tex ?? '')?.[1]).filter(Boolean);
    expect(new Set(defs).size).toBe(defs.length);
    expect(r.steps.some((s) => s.tex?.startsWith('M_{11} = 1 \\cdot \\Delta_{1}'))).toBe(true);
    expect(r.steps.filter((s) => s.tex?.startsWith('M_{11} = ')).length).toBe(2); // expansion + value, nothing reassigned
  });
  it('Sarrus (extended table) and the triangle rule are different write-ups of the same value', () => {
    const A = fromNumbers([[2, 1, -1], [0, 3, 2], [1, -2, 4]]);
    const s = opDet(A, 'uk', 'sarrus'), t = opDet(A, 'uk', 'triangle');
    expect(s.value!.toString()).toBe('37');
    expect(t.value!.toString()).toBe('37');
    expect(s.steps[0]!.text).toContain('Саррюса');
    expect(s.steps.some((x) => x.tex?.includes('{ccc|cc}'))).toBe(true);
    expect(t.steps[0]!.text).toContain('трикутників');
    expect(t.steps.some((x) => x.tex?.includes('{ccc|cc}'))).toBe(false);
    expect(t.steps.some((x) => x.tex?.startsWith('\\Delta = a_{11}a_{22}a_{33}'))).toBe(true);
    // old presets with method "formula" still work (3×3 → Sarrus)
    expect(opDet(A, 'uk', 'formula').steps[0]!.text).toContain('Саррюса');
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
  it('cofactors are written the same way for every entry: A₁₃ = (−1)^{1+3}·(−3) = −3', () => {
    const r = opInverseAdj(fromNumbers([[2, 1, 1], [1, 3, 2], [1, 0, 0]]), 'uk');
    const rows = r.steps.filter((s) => s.tex?.startsWith('A_{'));
    expect(rows.length).toBe(3);
    expect(rows[0]!.tex).toBe('A_{11} = (-1)^{1+1} \\cdot 0 = 0,\\quad A_{12} = (-1)^{1+2} \\cdot \\left(-2\\right) = 2,\\quad A_{13} = (-1)^{1+3} \\cdot \\left(-3\\right) = -3');
    expect(rows[1]!.tex).toContain('A_{22} = (-1)^{2+2} \\cdot \\left(-1\\right) = -1');
    expect(r.steps.every((s) => !(s.tex ?? '').includes('= -0'))).toBe(true);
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

describe('eigenvalues and eigenvectors', () => {
  const vecOk = (A: Mat, l: Fraction, v: Fraction[]) => mul(A, v.map((x) => [x])).every((r, i) => r[0]!.eq(v[i]!.mul(l))) && v.some((x) => !x.isZero());
  it('characteristic polynomial (hand-checked)', () => {
    expect(texPoly(charPoly(fromNumbers([[2, 1], [1, 2]])))).toBe('\\lambda^{2} - 4\\lambda + 3');
    expect(texPoly(charPoly(fromNumbers([[2, 0, 0], [0, 3, 4], [0, 4, 9]])))).toBe('-\\lambda^{3} + 14\\lambda^{2} - 35\\lambda + 22');
    expect(rationalRoots([F(-6), F(11), F(-6), F(1)]).roots.map(String)).toEqual(['1', '2', '3']);
    expect(rationalRoots([F(1), F(0), F(-4)]).roots.map(String)).toEqual(['-1/2', '1/2']);
    expect(rationalRoots([F(-2), F(0), F(1)]).roots).toEqual([]);
  });
  it('2×2 and 3×3 with rational eigenvalues: Av = λv for every vector', () => {
    const cases: [number[][], string[]][] = [
      [[[2, 1], [1, 2]], ['1', '3']],
      [[[4, 1], [2, 3]], ['2', '5']],
      [[[2, 0, 0], [0, 3, 4], [0, 4, 9]], ['1', '2', '11']],
      [[[1, 1, 1], [1, 1, 1], [1, 1, 1]], ['0', '3']],
      [[[2, 1, 0], [0, 2, 0], [0, 0, 3]], ['2', '3']],
      [[[4, -2, 1], [1, 1, 1], [0, 0, 2]], ['2', '3']],
    ];
    for (const [a, want] of cases) {
      const A = fromNumbers(a), r = opEigen(A, 'uk');
      const vals = r.eigen!.filter((e) => e.value).map((e) => e.value!.toString());
      expect(vals, JSON.stringify(a)).toEqual(want);
      for (const e of r.eigen!) for (const v of e.vectors ?? []) expect(vecOk(A, e.value!, v), `${JSON.stringify(a)} λ=${e.value}`).toBe(true);
      // multiplicities add up to n
      expect(r.eigen!.reduce((s, e) => s + e.mult, 0)).toBe(a.length);
    }
    const ones = opEigen(fromNumbers([[1, 1, 1], [1, 1, 1], [1, 1, 1]]), 'uk');
    expect(ones.eigen![0]!.mult).toBe(2);
    expect(ones.eigen![0]!.vectors!.length).toBe(2); // two free variables for λ = 0
    expect(ones.answer).toContain('\\lambda_{1} = \\lambda_{2} = 0');
  });
  it('irrational and complex eigenvalues: exact for quadratics, numeric for cubics with a note', () => {
    const q = opEigen(fromNumbers([[1, 2], [3, 4]]), 'uk');
    expect(q.eigen!.map((e) => e.tex)).toEqual(['\\frac{5}{2} - \\frac{1}{2}\\sqrt{33}', '\\frac{5}{2} + \\frac{1}{2}\\sqrt{33}']);
    expect(q.eigen![1]!.approx).toBeCloseTo((5 + Math.sqrt(33)) / 2, 10);
    expect(opEigen(fromNumbers([[0, -1], [1, 0]]), 'uk').eigen!.map((e) => e.tex)).toEqual(['-i', 'i']);
    const c = opEigen(fromNumbers([[1, 2, 0], [0, 1, 3], [4, 0, 1]]), 'uk');
    expect(c.eigen!.every((e) => e.numeric)).toBe(true);
    expect(c.steps.some((s) => s.text?.includes('наближено'))).toBe(true);
    // λ³ − 3λ² + 3λ − 25 = (λ − 1)³ − 24: real root 1 + ∛24
    expect(parseFloat(c.eigen![0]!.tex)).toBeCloseTo(1 + Math.cbrt(24), 3);
    // one rational root + an irrational quadratic factor stays exact
    const m = opEigen(fromNumbers([[2, 0, 0], [0, 1, 2], [0, 3, 4]]), 'en');
    expect(m.eigen!.map((e) => e.tex)).toEqual(['2', '\\frac{5}{2} - \\frac{1}{2}\\sqrt{33}', '\\frac{5}{2} + \\frac{1}{2}\\sqrt{33}']);
    expect(opEigen(fromNumbers([[1, 2, 3, 4], [1, 2, 3, 4], [1, 2, 3, 4], [1, 2, 3, 4]]), 'uk').error).toBeTruthy();
  });
});

describe('double eigenvalue (review 3)', () => {
  it('[[1,1],[0,1]]: D = 0, λ₁ = λ₂ = 1, algebraic multiplicity 2, one eigenvector C(1, 0)ᵀ', () => {
    const r = opEigen(fromNumbers([[1, 1], [0, 1]]), 'uk');
    const all = JSON.stringify(r.steps);
    expect(all).not.toContain('sqrt{0}');
    expect(all).not.toContain('ірраціональних');
    expect(r.eigen).toHaveLength(1);
    expect(r.eigen![0]!.value!.toString()).toBe('1');
    expect(r.eigen![0]!.mult).toBe(2);
    expect(r.eigen![0]!.vectors!.map((v) => v.map(String))).toEqual([['1', '0']]);
    expect(r.answer.startsWith('\\lambda_{1} = \\lambda_{2} = 1:\\; X = C')).toBe(true);
    expect(r.steps.some((s) => s.tex?.includes('D = ') && s.tex.includes('\\lambda_{1} = \\lambda_{2} = \\frac{2}{2} = 1'))).toBe(true);
    expect(r.steps.some((s) => s.text?.includes('алгебраїчна кратність (кратність кореня) — 2, геометрична (кількість лінійно незалежних власних векторів) — 1'))).toBe(true);
  });
  it('[[2,0],[0,2]]: λ₁ = λ₂ = 2 with two independent eigenvectors (geometric multiplicity 2)', () => {
    const r = opEigen(fromNumbers([[2, 0], [0, 2]]), 'en');
    expect(r.eigen).toHaveLength(1);
    expect(r.eigen![0]!.mult).toBe(2);
    expect(r.eigen![0]!.vectors).toHaveLength(2);
    expect(r.steps.some((s) => s.text?.includes('geometric multiplicity (number of linearly independent eigenvectors) 2'))).toBe(true);
    expect(r.answer).not.toContain('sqrt');
  });
  it('3×3 with a double root in the quadratic factor', () => {
    const r = opEigen(fromNumbers([[3, 0, 0], [0, 1, 1], [0, 0, 1]]), 'uk');
    const one = r.eigen!.find((e) => e.value?.toString() === '1')!;
    expect(one.mult).toBe(2);
    expect(one.vectors).toHaveLength(1);
    expect(r.eigen!.reduce((s, e) => s + e.mult, 0)).toBe(3);
  });
});
