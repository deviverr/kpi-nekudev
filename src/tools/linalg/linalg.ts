/**
 * Exact linear algebra with step-by-step LaTeX (Ukrainian university notation).
 * Pure module: no DOM. All numbers are Fractions, so 3/7 stays 3/7.
 */
import { Fraction, F } from './fraction';

export type Mat = Fraction[][];
export type Lang = 'uk' | 'en';
/** One line of the solution: plain text and/or display LaTeX. */
export interface Step { text?: string; tex?: string }
export interface Out { steps: Step[]; result?: Mat; value?: Fraction; answer: string; error?: string }

const S = {
  uk: {
    notSquare: 'Матриця має бути квадратною.',
    sizeAdd: 'Для додавання й віднімання матриці мають бути однакового розміру.',
    sizeMul: 'Добуток A·B існує, лише якщо кількість стовпців A дорівнює кількості рядків B.',
    elemMul: 'Елемент cᵢⱼ дорівнює сумі добутків елементів i-го рядка A на відповідні елементи j-го стовпця B:',
    elemAdd: 'Додаємо відповідні елементи:',
    elemSub: 'Віднімаємо відповідні елементи:',
    elemScale: 'Множимо кожен елемент на число:',
    transp: 'Рядки матриці стають стовпцями:',
    f2: 'Визначник другого порядку: добуток елементів головної діагоналі мінус добуток елементів побічної.',
    sarrus: 'Правило Саррюса: дописуємо праворуч перші два стовпці; три добутки вздовж головної діагоналі беремо з «+», три вздовж побічної — з «−».',
    triangle: 'Правило трикутників: з «+» — добуток головної діагоналі і двох трикутників з основами, паралельними їй; з «−» — так само для побічної діагоналі.',
    cof: (i: number) => `Розкладаємо визначник за елементами ${i}-го рядка: Δ = Σ aᵢⱼ·Aᵢⱼ, де Aᵢⱼ = (−1)^(i+j)·Mᵢⱼ — алгебраїчне доповнення.`,
    cofInner: 'Обчислюємо мінори:',
    gaussDet: 'Елементарними перетвореннями рядків зводимо визначник до трикутного вигляду. Додавання до рядка іншого, помноженого на число, визначника не змінює; перестановка двох рядків змінює знак.',
    gaussDetEnd: 'Визначник трикутної матриці дорівнює добутку елементів головної діагоналі:',
    zeroCol: 'У стовпці немає ненульового елемента — визначник дорівнює нулю.',
    singular: 'Δ = 0, отже матриця вироджена й оберненої не існує.',
    adjDet: 'Обчислюємо визначник:',
    adjMinors: 'Обчислюємо мінори Mᵢⱼ (визначники, отримані викресленням i-го рядка та j-го стовпця):',
    adjCof: 'Алгебраїчні доповнення Aᵢⱼ = (−1)^(i+j)·Mᵢⱼ:',
    adjT: 'Приєднана (союзна) матриця — транспонована матриця алгебраїчних доповнень:',
    adjEnd: 'Обернена матриця:',
    check: 'Перевірка:',
    gj: 'Записуємо розширену матрицю (A | E) і елементарними перетвореннями рядків зводимо ліву частину до одиничної: (A | E) ~ (E | A⁻¹).',
    gjFail: 'Ліва частина має нульовий рядок — rang A < n, матриця вироджена, оберненої не існує.',
    rank: 'Елементарними перетвореннями рядків зводимо матрицю до ступінчастого вигляду. Ранг дорівнює кількості ненульових рядків.',
    rankEnd: (r: number) => `Ненульових рядків: ${r}.`,
    sys: 'Система:',
    cramerD: 'Головний визначник системи:',
    cramerZero: 'Δ = 0 — формули Крамера застосувати не можна. Досліджуємо систему методом Гаусса:',
    cramerI: (i: number) => `Визначник Δ${sub(i)}: замінюємо ${i}-й стовпець стовпцем вільних членів.`,
    cramerEnd: 'За формулами Крамера xᵢ = Δᵢ / Δ:',
    matrixM: 'Матричний запис: A·X = B, звідки X = A⁻¹·B.',
    matrixZero: 'det A = 0 — оберненої матриці немає, матричний метод не застосовний. Досліджуємо систему методом Гаусса:',
    matrixInv: 'Знаходимо обернену матрицю через алгебраїчні доповнення:',
    matrixEnd: 'Множимо A⁻¹ на стовпець вільних членів:',
    gaussFwd: 'Прямий хід: записуємо розширену матрицю (A | B) і зводимо її до ступінчастого вигляду.',
    kc: 'За теоремою Кронекера — Капеллі система сумісна тоді й лише тоді, коли rang A = rang (A | B).',
    none: 'rang A ≠ rang (A | B) — система несумісна (розв’язків немає).',
    unique: (n: number) => `rang A = rang (A | B) = ${n} = n — система сумісна й визначена: єдиний розв’язок.`,
    many: (r: number, n: number) => `rang A = rang (A | B) = ${r} < n = ${n} — система сумісна й невизначена: безліч розв’язків, ${n - r} вільн${n - r === 1 ? 'а змінна' : n - r < 5 ? 'і змінні' : 'их змінних'}.`,
    back: 'Зворотний хід: зі ступінчастої матриці записуємо систему й виражаємо змінні знизу вгору.',
    basic: (b: string, f: string) => `Базисні змінні: ${b}; вільні: ${f}.`,
    general: 'Загальний розв’язок:',
    particular: 'Частинний розв’язок (усі вільні змінні дорівнюють 0):',
    answer: 'Відповідь:',
    sizeSys: 'Стовпець вільних членів B має мати стільки рядків, скільки рядків у A, і один стовпець.',
    tooBig: 'Розмір до 6×6.',
  },
  en: {
    notSquare: 'The matrix must be square.',
    sizeAdd: 'Matrices must have the same size to be added or subtracted.',
    sizeMul: 'A·B exists only when the number of columns of A equals the number of rows of B.',
    elemMul: 'Entry cᵢⱼ is the sum of products of row i of A with column j of B:',
    elemAdd: 'Add corresponding entries:',
    elemSub: 'Subtract corresponding entries:',
    elemScale: 'Multiply every entry by the number:',
    transp: 'Rows become columns:',
    f2: '2×2 determinant: product of the main diagonal minus product of the anti-diagonal.',
    sarrus: 'Rule of Sarrus: copy the first two columns to the right; the three main-diagonal products get “+”, the three anti-diagonal products get “−”.',
    triangle: 'Triangle rule: “+” for the main diagonal and the two triangles with a side parallel to it; “−” likewise for the anti-diagonal.',
    cof: (i: number) => `Cofactor expansion along row ${i}: Δ = Σ aᵢⱼ·Aᵢⱼ, where Aᵢⱼ = (−1)^(i+j)·Mᵢⱼ is the cofactor.`,
    cofInner: 'Compute the minors:',
    gaussDet: 'Reduce to triangular form with row operations. Adding a multiple of one row to another keeps the determinant; swapping two rows changes its sign.',
    gaussDetEnd: 'The determinant of a triangular matrix is the product of its diagonal entries:',
    zeroCol: 'The column has no nonzero entry, so the determinant is zero.',
    singular: 'Δ = 0, so the matrix is singular and has no inverse.',
    adjDet: 'Compute the determinant:',
    adjMinors: 'Minors Mᵢⱼ (determinants after deleting row i and column j):',
    adjCof: 'Cofactors Aᵢⱼ = (−1)^(i+j)·Mᵢⱼ:',
    adjT: 'The adjugate is the transposed matrix of cofactors:',
    adjEnd: 'Inverse matrix:',
    check: 'Check:',
    gj: 'Write the augmented matrix (A | E) and reduce the left part to the identity: (A | E) ~ (E | A⁻¹).',
    gjFail: 'The left part has a zero row: rank A < n, the matrix is singular and has no inverse.',
    rank: 'Reduce the matrix to row echelon form. The rank is the number of nonzero rows.',
    rankEnd: (r: number) => `Nonzero rows: ${r}.`,
    sys: 'System:',
    cramerD: 'Determinant of the system:',
    cramerZero: 'Δ = 0, so Cramer’s rule does not apply. Analyse the system by Gaussian elimination:',
    cramerI: (i: number) => `Determinant Δ${sub(i)}: replace column ${i} with the constants.`,
    cramerEnd: 'By Cramer’s rule xᵢ = Δᵢ / Δ:',
    matrixM: 'Matrix form: A·X = B, hence X = A⁻¹·B.',
    matrixZero: 'det A = 0, there is no inverse and the matrix method does not apply. Analyse the system by Gaussian elimination:',
    matrixInv: 'Find the inverse via cofactors:',
    matrixEnd: 'Multiply A⁻¹ by the column of constants:',
    gaussFwd: 'Forward elimination: write the augmented matrix (A | B) and reduce it to row echelon form.',
    kc: 'By the Rouché–Capelli (Kronecker–Capelli) theorem the system is consistent iff rank A = rank (A | B).',
    none: 'rank A ≠ rank (A | B): the system is inconsistent (no solutions).',
    unique: (n: number) => `rank A = rank (A | B) = ${n} = n: the system has a unique solution.`,
    many: (r: number, n: number) => `rank A = rank (A | B) = ${r} < n = ${n}: infinitely many solutions, ${n - r} free variable${n - r > 1 ? 's' : ''}.`,
    back: 'Back substitution: write the system from the echelon matrix and solve for the variables from the bottom up.',
    basic: (b: string, f: string) => `Basic variables: ${b}; free: ${f}.`,
    general: 'General solution:',
    particular: 'Particular solution (all free variables equal 0):',
    answer: 'Answer:',
    sizeSys: 'The constants column B must have as many rows as A and one column.',
    tooBig: 'Size up to 6×6.',
  },
};

const SUB = '₀₁₂₃₄₅₆₇₈₉';
export const sub = (i: number) => String(i).split('').map((c) => SUB[+c]).join('');

// ---------- basics ----------
export const clone = (A: Mat): Mat => A.map((r) => r.slice());
export const fromNumbers = (rows: (number | string)[][]): Mat => rows.map((r) => r.map((x) => F(x)));
export const identity = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? Fraction.ONE : Fraction.ZERO)));
export const eqMat = (A: Mat, B: Mat) => A.length === B.length && A.every((r, i) => r.length === B[i]!.length && r.every((x, j) => x.eq(B[i]![j]!)));
export const isSquare = (A: Mat) => A.length > 0 && A.every((r) => r.length === A.length);

/** Parse "1 2; 3 4", newlines, commas between numbers, fractions "1/2", decimals. */
export function parseMatrix(text: string): Mat {
  const rows = text.trim().replace(/^\[+|\]+$/g, '').split(/\s*(?:;|\n|\]\s*,?\s*\[)\s*/).filter((r) => r.trim());
  if (!rows.length) throw new SyntaxError('empty');
  const M = rows.map((r) => {
    const t = r.replace(/[[\]]/g, '').trim();
    const cells = /\s/.test(t) ? t.split(/\s*,\s+|\s+|\t+/).map((c) => c.replace(/,$/, '')) : t.split(',');
    return cells.filter(Boolean).map((x) => F(x));
  });
  const w = M[0]!.length;
  if (!w || !M.every((r) => r.length === w)) throw new SyntaxError('ragged');
  return M;
}

export function add(A: Mat, B: Mat): Mat { return A.map((r, i) => r.map((x, j) => x.add(B[i]![j]!))); }
export function subM(A: Mat, B: Mat): Mat { return A.map((r, i) => r.map((x, j) => x.sub(B[i]![j]!))); }
export function scale(A: Mat, k: Fraction): Mat { return A.map((r) => r.map((x) => x.mul(k))); }
export function transpose(A: Mat): Mat { return A[0]!.map((_, j) => A.map((r) => r[j]!)); }
export function mul(A: Mat, B: Mat): Mat {
  return A.map((r) => B[0]!.map((_, j) => r.reduce((s, x, k) => s.add(x.mul(B[k]![j]!)), Fraction.ZERO)));
}
export function minorMat(A: Mat, i: number, j: number): Mat {
  return A.filter((_, r) => r !== i).map((r) => r.filter((_, c) => c !== j));
}

/** Plain determinant by fraction Gaussian elimination (no steps). */
export function det(A: Mat): Fraction {
  const M = clone(A), n = M.length;
  let d = Fraction.ONE;
  for (let c = 0; c < n; c++) {
    let p = c;
    while (p < n && M[p]![c]!.isZero()) p++;
    if (p === n) return Fraction.ZERO;
    if (p !== c) { [M[p], M[c]] = [M[c]!, M[p]!]; d = d.neg(); }
    d = d.mul(M[c]![c]!);
    for (let i = c + 1; i < n; i++) {
      if (M[i]![c]!.isZero()) continue;
      const k = M[i]![c]!.div(M[c]![c]!);
      M[i] = M[i]!.map((x, j) => x.sub(k.mul(M[c]![j]!)));
    }
  }
  return d;
}

// ---------- LaTeX ----------
export function texMat(A: Mat, aug = 0, env: 'p' | 'v' = 'p'): string {
  const n = A[0]?.length ?? 0;
  const body = A.map((r) => r.map((x) => x.toTex()).join(' & ')).join(' \\\\ ');
  if (aug > 0) {
    const spec = 'c'.repeat(n - aug) + '|' + 'c'.repeat(aug);
    const [l, r] = env === 'v' ? ['|', '|'] : ['(', ')'];
    return `\\left${l}\\begin{array}{${spec}} ${body} \\end{array}\\right${r}`;
  }
  return `\\begin{${env}matrix} ${body} \\end{${env}matrix}`;
}
const texDet = (A: Mat) => texMat(A, 0, 'v');

/** a·b·c with negatives in parentheses. */
const prod = (xs: Fraction[]) => xs.map((x) => x.toTexParen()).join(' \\cdot ');

/** Linear combination: 2x_1 - x_2 + \frac12 x_3 (zero terms dropped; "0" if empty). */
export function texLinear(coefs: Fraction[], vars: string[], c?: Fraction): string {
  let out = '';
  coefs.forEach((k, j) => {
    if (k.isZero()) return;
    const a = k.abs();
    const coef = a.isOne() ? '' : a.toTex();
    out += (k.sign < 0 ? (out ? ' - ' : '-') : out ? ' + ' : '') + coef + vars[j];
  });
  if (c && !c.isZero()) out += c.sign < 0 ? (out ? ' - ' : '-') + c.abs().toTex() : (out ? ' + ' : '') + c.toTex();
  return out || '0';
}

export const xs = (n: number) => Array.from({ length: n }, (_, j) => `x_{${j + 1}}`);

// ---------- row operations ----------
/** R_i ← a·R_i + b·R_j (comb), swap, or R_i ← k·R_i. */
export type Op = { t: 'swap'; i: number; j: number } | { t: 'scale'; i: number; k: Fraction } | { t: 'comb'; i: number; a: Fraction; j: number; b: Fraction };

export function texOp(op: Op): string {
  const R = (i: number) => `R_{${i + 1}}`;
  if (op.t === 'swap') return `${R(op.i)} \\leftrightarrow ${R(op.j)}`;
  const coef = (k: Fraction) => (k.isOne() ? '' : k.eq(F(-1)) ? '-' : k.toTex());
  if (op.t === 'scale') return `${coef(op.k)}${R(op.i)} \\to ${R(op.i)}`;
  const b = op.b.abs();
  return `${coef(op.a)}${R(op.i)} ${op.b.sign < 0 ? '-' : '+'} ${b.isOne() ? '' : b.toTex()}${R(op.j)} \\to ${R(op.i)}`;
}

export function applyOp(M: Mat, op: Op) {
  if (op.t === 'swap') { [M[op.i], M[op.j]] = [M[op.j]!, M[op.i]!]; return; }
  if (op.t === 'scale') { M[op.i] = M[op.i]!.map((x) => x.mul(op.k)); return; }
  const rj = M[op.j]!;
  M[op.i] = M[op.i]!.map((x, c) => op.a.mul(x).add(op.b.mul(rj[c]!)));
}

const opsTex = (ops: Op[]) => `\\begin{array}{l} ${ops.map(texOp).join(' \\\\ ')} \\end{array}`;
/** "~ M   (ops)" line. */
const simLine = (M: Mat, ops: Op[], aug: number) => `\\sim ${texMat(M, aug)} \\quad ${opsTex(ops)}`;

function bgcd(a: bigint, b: bigint): bigint { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; }

/**
 * Elimination op that zeroes M[i][c] using pivot row r.
 * integer=true keeps integer matrices integer: a·R_i − b·R_r (a, b from the lcm), which scales the row.
 */
function elimOp(M: Mat, i: number, r: number, c: number, integer: boolean): Op {
  const p = M[r]![c]!, v = M[i]![c]!;
  const q = v.div(p);
  if (!integer || q.isInt() || !p.isInt() || !v.isInt()) return { t: 'comb', i, a: Fraction.ONE, j: r, b: q.neg() };
  const g = bgcd(p.n, v.n);
  let a = new Fraction(p.n / g), b = new Fraction(-v.n / g);
  if (a.sign < 0) { a = a.neg(); b = b.neg(); }
  return { t: 'comb', i, a, j: r, b };
}

function choosePivot(M: Mat, r: number, c: number): number {
  let best = -1;
  for (let i = r; i < M.length; i++) {
    const v = M[i]![c]!;
    if (v.isZero()) continue;
    if (best < 0) best = i;
    if (v.abs().isOne()) return i;
  }
  return best;
}

interface Echelon { M: Mat; steps: Step[]; pivots: [number, number][]; swaps: number; zeroCol?: number }
/** Forward elimination over the first `cols` columns. */
function forward(A: Mat, cols: number, aug: number, integer: boolean, stopOnZeroCol = false): Echelon {
  const M = clone(A), steps: Step[] = [], pivots: [number, number][] = [];
  let r = 0, swaps = 0;
  for (let c = 0; c < cols && r < M.length; c++) {
    const p = choosePivot(M, r, c);
    if (p < 0) { if (stopOnZeroCol) return { M, steps, pivots, swaps, zeroCol: c }; continue; }
    if (p !== r) {
      const op: Op = { t: 'swap', i: r, j: p };
      applyOp(M, op); swaps++;
      steps.push({ tex: simLine(M, [op], aug) });
    }
    const ops: Op[] = [];
    for (let i = r + 1; i < M.length; i++) {
      if (M[i]![c]!.isZero()) continue;
      const op = elimOp(M, i, r, c, integer);
      applyOp(M, op); ops.push(op);
    }
    if (ops.length) steps.push({ tex: simLine(M, ops, aug) });
    pivots.push([r, c]); r++;
  }
  return { M, steps, pivots, swaps };
}

// ---------- operations ----------
type Res = Out;
const fail = (error: string): Res => ({ steps: [], answer: '', error });

export function opAdd(A: Mat, B: Mat, lang: Lang, minus = false): Res {
  const L = S[lang];
  if (A.length !== B.length || A[0]!.length !== B[0]!.length) return fail(L.sizeAdd);
  const C = minus ? subM(A, B) : add(A, B);
  const s = minus ? '-' : '+';
  const mid = A.map((r, i) => r.map((x, j) => `${x.toTex()} ${s} ${B[i]![j]!.toTexParen()}`));
  const midTex = `\\begin{pmatrix} ${mid.map((r) => r.join(' & ')).join(' \\\\ ')} \\end{pmatrix}`;
  const ans = `A ${s} B = ${texMat(C)}`;
  return { steps: [{ text: minus ? L.elemSub : L.elemAdd }, { tex: `A ${s} B = ${texMat(A)} ${s} ${texMat(B)} = ${midTex} = ${texMat(C)}` }], result: C, answer: ans };
}

export function opScale(A: Mat, k: Fraction, lang: Lang): Res {
  const C = scale(A, k);
  const mid = A.map((r) => r.map((x) => `${k.toTexParen()} \\cdot ${x.toTexParen()}`));
  const midTex = `\\begin{pmatrix} ${mid.map((r) => r.join(' & ')).join(' \\\\ ')} \\end{pmatrix}`;
  return { steps: [{ text: S[lang].elemScale }, { tex: `${k.toTexParen()} \\cdot ${texMat(A)} = ${midTex} = ${texMat(C)}` }], result: C, answer: `${k.toTexParen()} A = ${texMat(C)}` };
}

export function opTranspose(A: Mat, lang: Lang): Res {
  const C = transpose(A);
  return { steps: [{ text: S[lang].transp }, { tex: `A^{T} = ${texMat(A)}^{T} = ${texMat(C)}` }], result: C, answer: `A^{T} = ${texMat(C)}` };
}

export function opMul(A: Mat, B: Mat, lang: Lang): Res {
  const L = S[lang];
  if (A[0]!.length !== B.length) return fail(L.sizeMul);
  const C = mul(A, B), m = A.length, p = B[0]!.length, n = B.length;
  const steps: Step[] = [{ text: L.elemMul }, { tex: `c_{ij} = \\sum_{k=1}^{${n}} a_{ik} b_{kj}` }];
  const entry = (i: number, j: number) => A[i]!.map((x, k) => `${x.toTexParen()} \\cdot ${B[k]![j]!.toTexParen()}`).join(' + ');
  const cells: [number, number][] = [];
  for (let i = 0; i < m; i++) for (let j = 0; j < p; j++) cells.push([i, j]);
  const showAll = m * p <= 9 && n <= 3;
  for (const [i, j] of cells.slice(0, showAll ? cells.length : 2)) {
    steps.push({ tex: `c_{${i + 1}${j + 1}} = ${entry(i, j)} = ${C[i]![j]!.toTex()}` });
  }
  if (!showAll) steps.push({ text: '…' });
  steps.push({ tex: `A \\cdot B = ${texMat(A)} \\cdot ${texMat(B)} = ${texMat(C)}` });
  return { steps, result: C, answer: `A \\cdot B = ${texMat(C)}` };
}

// ----- determinant -----
export type DetMethod = 'formula' | 'sarrus' | 'triangle' | 'cofactor' | 'gauss';

function det2Tex(A: Mat): { tex: string; value: Fraction } {
  const [[a, b], [c, d]] = A as [[Fraction, Fraction], [Fraction, Fraction]];
  const v = a.mul(d).sub(b.mul(c));
  return { tex: `${prod([a, d])} - ${prod([b, c])} = ${a.mul(d).toTex()} - ${b.mul(c).toTexParen()} = ${v.toTex()}`, value: v };
}

function det3Tex(A: Mat): { tex: string; value: Fraction } {
  const a = (i: number, j: number) => A[i]![j]!;
  const plus = [[a(0, 0), a(1, 1), a(2, 2)], [a(0, 1), a(1, 2), a(2, 0)], [a(0, 2), a(1, 0), a(2, 1)]];
  const minus = [[a(0, 2), a(1, 1), a(2, 0)], [a(0, 0), a(1, 2), a(2, 1)], [a(0, 1), a(1, 0), a(2, 2)]];
  const pv = plus.map((t) => t.reduce((s, x) => s.mul(x), Fraction.ONE));
  const mv = minus.map((t) => t.reduce((s, x) => s.mul(x), Fraction.ONE));
  const value = pv.reduce((s, x) => s.add(x), Fraction.ZERO).sub(mv.reduce((s, x) => s.add(x), Fraction.ZERO));
  const l1 = plus.map(prod).join(' + ') + ' - ' + minus.map(prod).join(' - ');
  const l2 = pv.map((x, i) => (i ? x.sign < 0 ? `- ${x.abs().toTex()}` : `+ ${x.toTex()}` : x.toTex())).join(' ')
    + ' ' + mv.map((x) => (x.sign < 0 ? `+ ${x.abs().toTex()}` : `- ${x.toTex()}`)).join(' ');
  return { tex: `${l1} = ${l2} = ${value.toTex()}`, value };
}

/** Short exact value of a small determinant with one-line working (used for minors). */
function detInline(A: Mat): { tex: string; value: Fraction } {
  if (A.length === 1) return { tex: A[0]![0]!.toTex(), value: A[0]![0]! };
  if (A.length === 2) return det2Tex(A);
  if (A.length === 3) return det3Tex(A);
  const v = det(A);
  return { tex: v.toTex(), value: v };
}

function cofactorSteps(A: Mat, row: number, L: (typeof S)['uk'], steps: Step[], depth: number, name: string): Fraction {
  const n = A.length;
  if (n <= 3) { const r = detInline(A); steps.push({ tex: `${name} = ${texDet(A)} = ${r.tex}` }); return r.value; }
  if (depth === 0) steps.push({ text: L.cof(row + 1) });
  const terms: { a: Fraction; j: number; M: Mat }[] = [];
  A[row]!.forEach((a, j) => { if (!a.isZero()) terms.push({ a, j, M: minorMat(A, row, j) }); });
  const sgn = (j: number) => ((row + j) % 2 === 0 ? 1 : -1);
  const fmt = (parts: string[]) => parts.join(' ').replace(/^\+ /, '') || '0';
  const symb = fmt(terms.map((t) => `+ ${t.a.toTexParen()} \\cdot A_{${row + 1}${t.j + 1}}`));
  const withMinors = fmt(terms.map((t) => `${sgn(t.j) > 0 ? '+' : '-'} ${t.a.toTexParen()} \\cdot ${texDet(t.M)}`));
  steps.push({ tex: `${name} = ${symb} = ${withMinors}` });
  if (depth === 0 && terms.length) steps.push({ text: L.cofInner });
  const vals = terms.map((t) => {
    const nm = `M_{${row + 1}${t.j + 1}}`;
    if (t.M.length <= 3) { const r = detInline(t.M); steps.push({ tex: `${nm} = ${r.tex}` }); return r.value; }
    // deeper: expand along the row with most zeros
    const zr = bestRow(t.M);
    return cofactorSteps(t.M, zr, L, steps, depth + 1, nm);
  });
  const value = terms.reduce((s, t, k) => s.add(t.a.mul(vals[k]!).mul(F(sgn(t.j)))), Fraction.ZERO);
  steps.push({ tex: `${name} = ${fmt(terms.map((t, k) => `${sgn(t.j) > 0 ? '+' : '-'} ${t.a.toTexParen()} \\cdot ${vals[k]!.toTexParen()}`))} = ${value.toTex()}` });
  return value;
}

export function bestRow(A: Mat): number {
  let best = 0, bz = -1;
  A.forEach((r, i) => { const z = r.filter((x) => x.isZero()).length; if (z > bz) { bz = z; best = i; } });
  return best;
}

export function opDet(A: Mat, lang: Lang, method: DetMethod = 'formula', row = 0): Res {
  const L = S[lang];
  if (!isSquare(A)) return fail(L.notSquare);
  const n = A.length;
  const steps: Step[] = [];
  let value: Fraction;
  if (n === 1) { value = A[0]![0]!; steps.push({ tex: `\\Delta = ${value.toTex()}` }); }
  else if (method === 'gauss') value = detGauss(A, L, steps);
  else if (method === 'cofactor' && n >= 3) {
    if (n === 3) {
      // explicit 3×3 expansion with 2×2 minors
      steps.push({ text: L.cof(row + 1) });
      const terms = A[row]!.map((a, j) => ({ a, j, M: minorMat(A, row, j) }));
      const sg = (j: number) => ((row + j) % 2 === 0 ? '+' : '-');
      steps.push({ tex: `\\Delta = ${terms.map((t) => `${sg(t.j)} ${t.a.toTexParen()} \\cdot ${texDet(t.M)}`).join(' ').replace(/^\+ /, '')}` });
      const vals = terms.map((t) => (t.a.isZero() ? Fraction.ZERO : det2Tex(t.M).value));
      terms.forEach((t, k) => { if (!t.a.isZero()) steps.push({ tex: `M_{${row + 1}${t.j + 1}} = ${det2Tex(t.M).tex}` }); else void k; });
      value = terms.reduce((s, t, k) => s.add(t.a.mul(vals[k]!).mul(F((row + t.j) % 2 ? -1 : 1))), Fraction.ZERO);
      steps.push({ tex: `\\Delta = ${terms.map((t, k) => `${sg(t.j)} ${t.a.toTexParen()} \\cdot ${vals[k]!.toTexParen()}`).join(' ').replace(/^\+ /, '')} = ${value.toTex()}` });
    } else value = cofactorSteps(A, row, L, steps, 0, '\\Delta');
  } else if (n === 2) {
    steps.push({ text: L.f2 });
    const r = det2Tex(A); value = r.value;
    steps.push({ tex: `\\Delta = ${texDet(A)} = ${r.tex}` });
  } else if (n === 3) {
    const tri = method === 'triangle';
    steps.push({ text: tri ? L.triangle : L.sarrus });
    if (!tri) {
      const ext = A.map((r) => [...r, r[0]!, r[1]!]);
      steps.push({ tex: `\\left|\\begin{array}{ccc|cc} ${ext.map((r) => r.map((x) => x.toTex()).join(' & ')).join(' \\\\ ')} \\end{array}\\right.` });
    }
    const r = det3Tex(A); value = r.value;
    steps.push({ tex: `\\Delta = ${texDet(A)} = ${r.tex}` });
  } else {
    // n ≥ 4 and "formula": fall back to cofactor expansion along the chosen row
    value = cofactorSteps(A, row, L, steps, 0, '\\Delta');
  }
  return { steps, value, answer: `\\Delta = ${value.toTex()}` };
}

function detGauss(A: Mat, L: (typeof S)['uk'], steps: Step[]): Fraction {
  steps.push({ text: L.gaussDet });
  const M = clone(A), n = M.length;
  let sign = 1;
  let line = `\\Delta = ${texDet(M)}`;
  for (let c = 0; c < n; c++) {
    const p = choosePivot(M, c, c);
    if (p < 0) {
      steps.push({ tex: line });
      steps.push({ text: L.zeroCol });
      steps.push({ tex: `\\Delta = 0` });
      return Fraction.ZERO;
    }
    if (p !== c) {
      const op: Op = { t: 'swap', i: c, j: p };
      applyOp(M, op); sign = -sign;
      steps.push({ tex: line });
      line = `= ${sign < 0 ? '-' : ''}${texDet(M)} \\quad ${opsTex([op])}`;
    }
    const ops: Op[] = [];
    for (let i = c + 1; i < n; i++) {
      if (M[i]![c]!.isZero()) continue;
      const op = elimOp(M, i, c, c, false);
      applyOp(M, op); ops.push(op);
    }
    if (ops.length) { steps.push({ tex: line }); line = `= ${sign < 0 ? '-' : ''}${texDet(M)} \\quad ${opsTex(ops)}`; }
  }
  steps.push({ tex: line });
  const diag = M.map((r, i) => r[i]!);
  const v = diag.reduce((s, x) => s.mul(x), Fraction.ONE).mul(F(sign));
  steps.push({ text: L.gaussDetEnd });
  steps.push({ tex: `\\Delta = ${sign < 0 ? `-\\left(${prod(diag)}\\right)` : prod(diag)} = ${v.toTex()}` });
  return v;
}

// ----- inverse -----
export function inverse(A: Mat): Mat | null {
  const n = A.length, M = A.map((r, i) => [...r, ...identity(n)[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c; while (p < n && M[p]![c]!.isZero()) p++;
    if (p === n) return null;
    [M[p], M[c]] = [M[c]!, M[p]!];
    const pv = M[c]![c]!;
    M[c] = M[c]!.map((x) => x.div(pv));
    for (let i = 0; i < n; i++) if (i !== c && !M[i]![c]!.isZero()) { const k = M[i]![c]!; M[i] = M[i]!.map((x, j) => x.sub(k.mul(M[c]![j]!))); }
  }
  return M.map((r) => r.slice(n));
}

/** Writes 1/d · M nicely: \frac{1}{d} with M, or −\frac{1}{d}. */
const invFactor = (d: Fraction) => (d.isOne() ? '' : `${d.inv().toTex()} \\cdot `);

export function opInverseAdj(A: Mat, lang: Lang, brief = false): Res {
  const L = S[lang];
  if (!isSquare(A)) return fail(L.notSquare);
  const n = A.length, steps: Step[] = [];
  steps.push({ text: L.adjDet });
  const d0 = opDet(A, lang, n <= 3 ? 'formula' : 'gauss');
  if (brief && n > 1) steps.push({ tex: `\\Delta = ${texDet(A)} = ${d0.value!.toTex()}` }); else steps.push(...d0.steps);
  const d = d0.value!;
  if (d.isZero()) { steps.push({ text: L.singular }); return { steps, answer: '\\Delta = 0', value: d }; }
  if (n === 1) {
    const R = [[d.inv()]];
    steps.push({ tex: `A^{-1} = ${texMat(R)}` });
    return { steps, result: R, value: d, answer: `A^{-1} = ${texMat(R)}` };
  }
  steps.push({ text: L.adjMinors });
  const Mn: Mat = A.map((r, i) => r.map((_, j) => {
    const sm = minorMat(A, i, j);
    const r2 = detInline(sm);
    if (n === 2) steps.push({ tex: `M_{${i + 1}${j + 1}} = a_{${2 - i}${2 - j}} = ${r2.value.toTex()}` });
    else steps.push({ tex: `M_{${i + 1}${j + 1}} = ${texDet(sm)} = ${n <= 4 ? r2.tex : r2.value.toTex()}` });
    return r2.value;
  }));
  const C: Mat = Mn.map((r, i) => r.map((v, j) => ((i + j) % 2 ? v.neg() : v)));
  steps.push({ text: L.adjCof });
  steps.push({ tex: C.map((r, i) => r.map((v, j) => `A_{${i + 1}${j + 1}} = ${(i + j) % 2 ? '-' : ''}${Mn[i]![j]!.toTexParen()}${(i + j) % 2 ? ` = ${v.toTex()}` : ''}`).join(', \\; ')).join(' \\\\ ') });
  const adj = transpose(C);
  steps.push({ text: L.adjT });
  const sym = `\\begin{pmatrix} ${adj.map((r, i) => r.map((_, j) => `A_{${j + 1}${i + 1}}`).join(' & ')).join(' \\\\ ')} \\end{pmatrix}`;
  steps.push({ tex: `\\tilde{A} = ${sym} = ${texMat(adj)}` });
  const R = scale(adj, d.inv());
  steps.push({ text: L.adjEnd });
  steps.push({ tex: `A^{-1} = \\frac{1}{\\Delta}\\,\\tilde{A} = ${invFactor(d)}${texMat(adj)} = ${texMat(R)}` });
  if (!brief) {
    steps.push({ text: L.check });
    steps.push({ tex: `A \\cdot A^{-1} = ${texMat(mul(A, R))} = E` });
  }
  return { steps, result: R, value: d, answer: `A^{-1} = ${texMat(R)}` };
}

export function opInverseGJ(A: Mat, lang: Lang): Res {
  const L = S[lang];
  if (!isSquare(A)) return fail(L.notSquare);
  const n = A.length, steps: Step[] = [{ text: L.gj }];
  let M: Mat = A.map((r, i) => [...r, ...identity(n)[i]!]);
  steps.push({ tex: `(A \\mid E) = ${texMat(M, n)}` });
  const fw = forward(M, n, n, true, true);
  steps.push(...fw.steps);
  M = fw.M;
  if (fw.zeroCol !== undefined || fw.pivots.length < n) { steps.push({ text: L.gjFail }); return { steps, answer: '\\det A = 0' }; }
  // backward: zero entries above pivots
  for (let c = n - 1; c > 0; c--) {
    const ops: Op[] = [];
    for (let i = c - 1; i >= 0; i--) {
      if (M[i]![c]!.isZero()) continue;
      const op = elimOp(M, i, c, c, true);
      applyOp(M, op); ops.push(op);
    }
    if (ops.length) steps.push({ tex: simLine(M, ops, n) });
  }
  const ops: Op[] = [];
  for (let i = 0; i < n; i++) if (!M[i]![i]!.isOne()) { const op: Op = { t: 'scale', i, k: M[i]![i]!.inv() }; applyOp(M, op); ops.push(op); }
  if (ops.length) steps.push({ tex: simLine(M, ops, n) });
  const R = M.map((r) => r.slice(n));
  steps.push({ tex: `A^{-1} = ${texMat(R)}` });
  steps.push({ text: L.check });
  steps.push({ tex: `A \\cdot A^{-1} = ${texMat(mul(A, R))} = E` });
  return { steps, result: R, answer: `A^{-1} = ${texMat(R)}` };
}

// ----- rank -----
export function rank(A: Mat): number { return forward(A, A[0]!.length, 0, false).pivots.length; }

export function opRank(A: Mat, lang: Lang): Res {
  const L = S[lang];
  const steps: Step[] = [{ text: L.rank }, { tex: `A = ${texMat(A)}` }];
  const fw = forward(A, A[0]!.length, 0, true);
  steps.push(...fw.steps);
  const r = fw.pivots.length;
  steps.push({ text: L.rankEnd(r) });
  steps.push({ tex: `\\operatorname{rang} A = ${r}` });
  return { steps, value: F(r), answer: `\\operatorname{rang} A = ${r}` };
}

// ----- systems -----
export function texSystem(A: Mat, b: Fraction[]): string {
  const v = xs(A[0]!.length);
  return `\\begin{cases} ${A.map((r, i) => `${texLinear(r, v)} = ${b[i]!.toTex()}`).join(' \\\\ ')} \\end{cases}`;
}

const col = (B: Mat) => B.map((r) => r[0]!);
const checkSys = (A: Mat, B: Mat) => B.length === A.length && B.every((r) => r.length === 1);

export function opCramer(A: Mat, B: Mat, lang: Lang): Res {
  const L = S[lang];
  if (!checkSys(A, B)) return fail(L.sizeSys);
  if (!isSquare(A)) return fail(L.notSquare);
  const n = A.length, b = col(B);
  const steps: Step[] = [{ text: L.sys }, { tex: texSystem(A, b) }, { text: L.cramerD }];
  const d0 = opDet(A, lang, n <= 3 ? 'formula' : 'gauss');
  steps.push(...d0.steps.filter((s) => s.tex));
  const d = d0.value!;
  if (d.isZero()) {
    steps.push({ text: L.cramerZero });
    const g = opGauss(A, B, lang);
    return { ...g, steps: [...steps, ...g.steps.slice(2)] };
  }
  const xsv: Fraction[] = [];
  for (let i = 0; i < n; i++) {
    const Ai = A.map((r, k) => r.map((x, j) => (j === i ? b[k]! : x)));
    steps.push({ text: L.cramerI(i + 1) });
    const di = n <= 3 ? detInline(Ai) : { tex: det(Ai).toTex(), value: det(Ai) };
    steps.push({ tex: `\\Delta_{${i + 1}} = ${texDet(Ai)} = ${di.tex}` });
    xsv.push(di.value.div(d));
  }
  steps.push({ text: L.cramerEnd });
  const D = d.toTex();
  const ratio = (di: Fraction) => (di.isInt() && d.isInt() && d.sign > 0 ? `\\frac{${di.toTex()}}{${D}}` : `${di.toTexParen()} : ${d.toTexParen()}`);
  steps.push({ tex: xsv.map((x, i) => { const r = ratio(x.mul(d)); return `x_{${i + 1}} = \\frac{\\Delta_{${i + 1}}}{\\Delta} = ${r}${r === x.toTex() ? '' : ` = ${x.toTex()}`}`; }).join(', \\quad ') });
  const answer = xsv.map((x, i) => `x_{${i + 1}} = ${x.toTex()}`).join(',\\; ');
  steps.push({ text: L.answer }, { tex: answer });
  return { steps, result: xsv.map((x) => [x]), answer };
}

export function opMatrixMethod(A: Mat, B: Mat, lang: Lang): Res {
  const L = S[lang];
  if (!checkSys(A, B)) return fail(L.sizeSys);
  if (!isSquare(A)) return fail(L.notSquare);
  const b = col(B);
  const steps: Step[] = [{ text: L.sys }, { tex: texSystem(A, b) }, { text: L.matrixM }];
  steps.push({ tex: `A = ${texMat(A)}, \\quad X = \\begin{pmatrix} ${xs(A.length).join(' \\\\ ')} \\end{pmatrix}, \\quad B = ${texMat(B)}` });
  const d = det(A);
  if (d.isZero()) {
    steps.push({ tex: `\\det A = 0` }, { text: L.matrixZero });
    const g = opGauss(A, B, lang);
    return { ...g, steps: [...steps, ...g.steps.slice(2)] };
  }
  steps.push({ text: L.matrixInv });
  const inv = opInverseAdj(A, lang, true);
  steps.push(...inv.steps);
  const X = mul(inv.result!, B);
  steps.push({ text: L.matrixEnd });
  steps.push({ tex: `X = A^{-1} B = ${texMat(inv.result!)} \\cdot ${texMat(B)} = ${texMat(X)}` });
  const answer = X.map((r, i) => `x_{${i + 1}} = ${r[0]!.toTex()}`).join(',\\; ');
  steps.push({ text: L.answer }, { tex: answer });
  return { steps, result: X, answer };
}

export type Solution =
  | { kind: 'none' }
  | { kind: 'unique'; x: Fraction[] }
  /** x[j] = const + Σ coef[f]·x_f for free f; free[] lists free indices. */
  | { kind: 'many'; free: number[]; expr: { c: Fraction; k: Fraction[] }[] };

/** Solve exactly (no steps). */
export function solve(A: Mat, b: Fraction[]): Solution {
  const n = A[0]!.length;
  const M = A.map((r, i) => [...r, b[i]!]);
  const fw = forward(M, n, 1, false);
  return backSolve(fw.M, fw.pivots, n);
}

function backSolve(M: Mat, pivots: [number, number][], n: number): Solution {
  // inconsistency: a row 0…0 | c≠0
  for (const r of M) if (r.slice(0, n).every((x) => x.isZero()) && !r[n]!.isZero()) return { kind: 'none' };
  const pivCols = new Set(pivots.map((p) => p[1]));
  const free = [...Array(n).keys()].filter((j) => !pivCols.has(j));
  const expr: { c: Fraction; k: Fraction[] }[] = Array.from({ length: n }, (_, j) => ({ c: Fraction.ZERO, k: Array.from({ length: n }, (_, f) => (f === j && !pivCols.has(j) ? Fraction.ONE : Fraction.ZERO)) }));
  for (let t = pivots.length - 1; t >= 0; t--) {
    const [r, c] = pivots[t]!;
    const row = M[r]!, p = row[c]!;
    let cst = row[n]!; let k = Array.from({ length: n }, () => Fraction.ZERO);
    for (let j = c + 1; j < n; j++) {
      const a = row[j]!;
      if (a.isZero()) continue;
      cst = cst.sub(a.mul(expr[j]!.c));
      k = k.map((x, f) => x.sub(a.mul(expr[j]!.k[f]!)));
    }
    expr[c] = { c: cst.div(p), k: k.map((x) => x.div(p)) };
  }
  if (!free.length) return { kind: 'unique', x: expr.map((e) => e.c) };
  return { kind: 'many', free, expr };
}

export function opGauss(A: Mat, B: Mat, lang: Lang): Res {
  const L = S[lang];
  if (!checkSys(A, B)) return fail(L.sizeSys);
  const n = A[0]!.length, b = col(B), V = xs(n);
  const steps: Step[] = [{ text: L.sys }, { tex: texSystem(A, b) }, { text: L.gaussFwd }];
  const M0 = A.map((r, i) => [...r, b[i]!]);
  steps.push({ tex: `(A \\mid B) = ${texMat(M0, 1)}` });
  const fw = forward(M0, n, 1, true);
  steps.push(...fw.steps);
  const M = fw.M;
  const rA = fw.pivots.length;
  const rAB = M.filter((r) => r.some((x) => !x.isZero())).length;
  steps.push({ text: L.kc });
  steps.push({ tex: `\\operatorname{rang} A = ${rA}, \\quad \\operatorname{rang} (A \\mid B) = ${rAB}` });
  if (rA !== rAB) {
    const bad = M.find((r) => r.slice(0, n).every((x) => x.isZero()) && !r[n]!.isZero())!;
    steps.push({ tex: `0 = ${bad[n]!.toTex()} \\; \\text{—}\\; ${lang === 'uk' ? '\\text{суперечність}' : '\\text{contradiction}'}` });
    steps.push({ text: L.none });
    return { steps, answer: lang === 'uk' ? '\\text{розв’язків немає}' : '\\text{no solutions}' };
  }
  const sol = backSolve(M, fw.pivots, n);
  steps.push({ text: sol.kind === 'unique' ? L.unique(n) : L.many(rA, n) });
  steps.push({ text: L.back });
  const rows = fw.pivots.map(([r]) => M[r]!);
  steps.push({ tex: `\\begin{cases} ${rows.map((r) => `${texLinear(r.slice(0, n), V)} = ${r[n]!.toTex()}`).join(' \\\\ ')} \\end{cases}` });
  if (sol.kind === 'unique') {
    for (let t = fw.pivots.length - 1; t >= 0; t--) {
      const [r, c] = fw.pivots[t]!;
      const row = M[r]!;
      const others = row.slice(0, n).map((a, j) => ({ a, j })).filter(({ a, j }) => j > c && !a.isZero());
      const num = others.length ? `${row[n]!.toTex()} ${others.map(({ a, j }) => `${a.sign < 0 ? '+' : '-'} ${a.abs().toTex()} \\cdot ${sol.x[j]!.toTexParen()}`).join(' ')}` : row[n]!.toTex();
      const p = row[c]!;
      const lhs = p.isOne() && !others.length ? '' : p.isOne() ? `${num} = ` : `\\frac{${num}}{${p.toTex()}} = `;
      steps.push({ tex: `${V[c]} = ${lhs}${sol.x[c]!.toTex()}` });
    }
    const answer = sol.x.map((x, j) => `x_{${j + 1}} = ${x.toTex()}`).join(',\\; ');
    steps.push({ text: L.answer }, { tex: answer });
    return { steps, result: sol.x.map((x) => [x]), answer };
  }
  if (sol.kind === 'many') {
    const piv = fw.pivots.map((p) => p[1]);
    steps.push({ text: L.basic(piv.map((j) => `x${sub(j + 1)}`).join(', '), sol.free.map((j) => `x${sub(j + 1)}`).join(', ')) });
    const exprTex = (j: number) => texLinear(sol.expr[j]!.k, V, sol.expr[j]!.c);
    for (let t = fw.pivots.length - 1; t >= 0; t--) {
      const c = fw.pivots[t]![1];
      steps.push({ tex: `${V[c]} = ${exprTex(c)}` });
    }
    steps.push({ text: L.general });
    const gen = `X = \\begin{pmatrix} ${V.map((_, j) => exprTex(j)).join(' \\\\ ')} \\end{pmatrix}, \\quad ${sol.free.map((j) => V[j]).join(', ')} \\in \\mathbb{R}`;
    steps.push({ tex: gen });
    steps.push({ text: L.particular });
    steps.push({ tex: `X_{0} = ${texMat(sol.expr.map((e) => [e.c]))}` });
    return { steps, answer: gen };
  }
  return { steps, answer: '' };
}

export { S as LINALG_STRINGS };
