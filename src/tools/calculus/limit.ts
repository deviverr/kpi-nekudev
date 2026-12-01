/**
 * Limits with steps: substitution, indeterminate forms, L'Hôpital (≤ 4 times),
 * equivalent infinitesimals (first/second remarkable limits), 1^∞ → e^{lim v(u−1)},
 * highest-power method at ±∞. Every answer is checked numerically.
 * When the engine cannot finish symbolically it says so and gives only the numeric estimate.
 */
import { type E, num, sym, neg, add, sub, mul, div, pow, fn, E_, hasVar, simp, tidy, toTex, evaluate, poly, polyE, isNum, same } from './ast';
import { derivative } from './diff';

export type Form = '0/0' | '∞/∞' | '0·∞' | '∞−∞' | '1^∞' | '0^0' | '∞^0';
/** 'bnd': bounded but without a known limit (sin x as x → ∞). */
export type LV = { t: 'fin'; v: number; z: -1 | 0 | 1 } | { t: 'inf'; s: -1 | 0 | 1 } | { t: 'ind'; form: Form } | { t: 'und' } | { t: 'bnd' };
export type Side = -1 | 0 | 1;
/**
 * chain: the expressions this step equates (their limits as x → a on the given side are equal), with the
 * value when the step ends in one. link: the first expression continues the previous step's last one.
 * Used by tests to check that every displayed step is numerically consistent with the previous one.
 */
export interface LChain { a: number; side: Side; es: E[]; val?: LV; link: boolean }
export interface LStep { text?: string; tex?: string; chain?: LChain }
export interface NumEst { kind: 'fin' | 'inf' | 'none'; v?: number; s?: -1 | 0 | 1; rows: [number, number][]; left?: number; right?: number }
/**
 * value: the proved limit or null. dne: the one-sided limits differ (sides holds them), so the limit does not exist.
 * side: the side actually used (a two-sided request becomes one-sided when the function lives on one side only).
 * answerTex: only for a proved result (or dne); estimateTex: the numeric estimate, always formatted for KaTeX.
 */
export interface LimitResult {
  steps: LStep[]; value: LV | null; numeric: NumEst; agree: boolean | null; answerTex: string; estimateTex: string;
  side: Side; dne?: boolean; sides?: { left: LV; right: LV };
}

/** Step texts. Inline formulas are written between $…$ and rendered with KaTeX by the component. */
const STR = {
  uk: {
    subst: 'Підставляємо граничне значення:',
    ind: (f: string) => `Невизначеність виду $${f}$.`,
    lh: (k: number) => `Правило Лопіталя${k > 1 ? ` (${k}-й раз)` : ''}: границя відношення функцій дорівнює границі відношення їхніх похідних.`,
    lhMax: 'Правило Лопіталя застосовано 4 рази, а невизначеність лишається, тому далі не продовжуємо.',
    lhNo: 'Границю відношення похідних знайти не вдалося, тому правило Лопіталя тут не застосовуємо: воно діє лише тоді, коли ця границя існує.',
    termwise: 'Ділимо почленно чисельник на знаменник:',
    negOut: 'Виносимо знак мінус за знак границі:',
    inner: (f: string) => `Функція $${f}$ неперервна, тому шукаємо границю її аргументу:`,
    conjQ: (c: string) => `Множимо чисельник і знаменник на спряжений вираз $${c}$ і застосовуємо формулу $(a - b)(a + b) = a^{2} - b^{2}$:`,
    cancel: (f: string) => `Скорочуємо на $${f} \\ne 0$:`,
    eq: 'Замінюємо нескінченно малі еквівалентними',
    first: 'перша чудова границя',
    second: 'друга чудова границя та її наслідки',
    oneInf: 'Невизначеність $1^{\\infty}$ розкриваємо за допомогою другої чудової границі $\\lim\\limits_{\\alpha \\to 0} (1 + \\alpha)^{1/\\alpha} = e$, звідки $\\lim u^{v} = e^{\\lim v (u - 1)}$:',
    expLn: 'Записуємо $u^{v} = e^{v \\ln u}$ і шукаємо границю показника:',
    zeroInf: 'Невизначеність $0 \\cdot \\infty$ зводимо до частки:',
    infInf: 'Невизначеність $\\infty - \\infty$: зводимо до спільного знаменника.',
    conj: 'Невизначеність $\\infty - \\infty$: множимо й ділимо на спряжений вираз.',
    hp: (k: string) => `Ділимо чисельник і знаменник на $${k}$ — найвищий степінь $x$; доданки нижчих степенів після ділення прямують до 0. Залишаються головні члени:`,
    parts: 'Шукаємо границі складових окремо:',
    factor: (f: string) => `Розкладаємо чисельник і знаменник на множники та скорочуємо на $${f} \\ne 0$:`,
    fail: 'Не вдалося знайти границю символьно. Нижче — лише числова оцінка.',
    und: 'Підстановка не дає визначеного значення (функція не визначена або коливається), тому довести існування границі не вдалося.',
    two: 'Однобічні границі мають різні знаки: при $x \\to a - 0$ і $x \\to a + 0$ функція прямує до $-\\infty$ і $+\\infty$.',
    bndMul: (b: string, bd: string, o: string) => `Функція $${b}$ обмежена${bd}, а $${o}$. Добуток обмеженої функції на нескінченно малу є нескінченно малою:`,
    bndDiv: (b: string, bd: string, o: string) => `Функція $${b}$ обмежена${bd}, а $${o}$. Обмежена функція, поділена на нескінченно велику, прямує до нуля:`,
    bndAdd: (b: string, bd: string, o: string) => `Функція $${b}$ обмежена${bd}, а $${o}$. Сума обмеженої і нескінченно великої функцій є нескінченно великою:`,
    absSide: (u: string, s: string) => `Поблизу граничної точки $${u} ${s} 0$, тому розкриваємо модуль:`,
    onlyRight: (a: string) => `Функція визначена лише праворуч від точки $${a}$, тому шукаємо правобічну границю $x \\to ${a} + 0$.`,
    onlyLeft: (a: string) => `Функція визначена лише ліворуч від точки $${a}$, тому шукаємо лівобічну границю $x \\to ${a} - 0$.`,
    sides: 'Шукаємо однобічні границі.',
    left: (a: string) => `Ліва границя, $x \\to ${a} - 0$:`,
    right: (a: string) => `Права границя, $x \\to ${a} + 0$:`,
    sidesEq: 'Однобічні границі рівні, отже границя існує й дорівнює їм.',
    sidesDiff: (a: string) => `Однобічні границі різні, тому границя при $x \\to ${a}$ не існує.`,
    dne: 'не існує',
    num: 'Числова перевірка:',
    agree: 'Числова оцінка збігається з відповіддю.',
    disagree: 'Увага: числова оцінка не збігається з символьною відповіддю. Перевірте кроки.',
    numNone: 'Числові значення не наближаються до одного числа — границя, імовірно, не існує.',
    numSides: (l: string, r: string) => `Зліва ≈ ${l}, справа ≈ ${r}: однобічні границі різні, границі не існує.`,
    answer: 'Відповідь:',
    unsigned: 'Запис $x \\to \\infty$ означає $|x| \\to \\infty$, тому шукаємо границі при $x \\to +\\infty$ і $x \\to -\\infty$.',
    plusInf: 'При $x \\to +\\infty$:',
    minusInf: 'При $x \\to -\\infty$:',
    infEq: 'Границі при $x \\to +\\infty$ і $x \\to -\\infty$ рівні, отже границя при $x \\to \\infty$ існує й дорівнює їм.',
    infBoth: 'При $x \\to \\pm\\infty$ функція є нескінченно великою (з різними знаками), тобто прямує до $\\infty$.',
    infDiff: 'Границі при $x \\to +\\infty$ і $x \\to -\\infty$ різні, тому границя при $x \\to \\infty$ не існує.',
    onlyPlus: 'Функція визначена лише для досить великих додатних $x$, тому шукаємо границю при $x \\to +\\infty$.',
    onlyMinus: 'Функція визначена лише для досить великих за модулем від’ємних $x$, тому шукаємо границю при $x \\to -\\infty$.',
  },
  en: {
    subst: 'Substitute the limit point:',
    ind: (f: string) => `Indeterminate form $${f}$.`,
    lh: (k: number) => `L’Hôpital’s rule${k > 1 ? ` (time ${k})` : ''}: the limit of a ratio equals the limit of the ratio of derivatives.`,
    lhMax: 'L’Hôpital’s rule was applied 4 times and the form is still indeterminate, so we stop here.',
    lhNo: 'The limit of the ratio of derivatives could not be found, so L’Hôpital’s rule is not used here: it holds only when that limit exists.',
    termwise: 'Divide the numerator by the denominator term by term:',
    negOut: 'Take the minus sign outside the limit:',
    inner: (f: string) => `The function $${f}$ is continuous, so we find the limit of its argument:`,
    conjQ: (c: string) => `Multiply numerator and denominator by the conjugate $${c}$ and use $(a - b)(a + b) = a^{2} - b^{2}$:`,
    cancel: (f: string) => `Cancel $${f} \\ne 0$:`,
    eq: 'Replace infinitesimals with equivalent ones',
    first: 'first remarkable limit',
    second: 'second remarkable limit and its corollaries',
    oneInf: 'The form $1^{\\infty}$ is resolved with the second remarkable limit $\\lim\\limits_{\\alpha \\to 0} (1 + \\alpha)^{1/\\alpha} = e$, hence $\\lim u^{v} = e^{\\lim v (u - 1)}$:',
    expLn: 'Write $u^{v} = e^{v \\ln u}$ and find the limit of the exponent:',
    zeroInf: 'Turn the form $0 \\cdot \\infty$ into a ratio:',
    infInf: 'The form $\\infty - \\infty$: bring to a common denominator.',
    conj: 'The form $\\infty - \\infty$: multiply and divide by the conjugate.',
    hp: (k: string) => `Divide numerator and denominator by $${k}$, the highest power of $x$; lower-order terms tend to 0. The leading terms remain:`,
    parts: 'Find the limits of the parts separately:',
    factor: (f: string) => `Factor numerator and denominator and cancel $${f} \\ne 0$:`,
    fail: 'Could not find the limit symbolically. Below is only the numeric estimate.',
    und: 'Substitution gives no definite value (the function is undefined or oscillates), so the existence of the limit could not be proved.',
    two: 'The one-sided limits have different signs: $-\\infty$ and $+\\infty$ as $x \\to a - 0$ and $x \\to a + 0$.',
    bndMul: (b: string, bd: string, o: string) => `The function $${b}$ is bounded${bd} and $${o}$. A bounded function times an infinitesimal is infinitesimal:`,
    bndDiv: (b: string, bd: string, o: string) => `The function $${b}$ is bounded${bd} and $${o}$. A bounded function divided by an infinitely large one tends to zero:`,
    bndAdd: (b: string, bd: string, o: string) => `The function $${b}$ is bounded${bd} and $${o}$. A bounded function plus an infinitely large one is infinitely large:`,
    absSide: (u: string, s: string) => `Near the limit point $${u} ${s} 0$, so we drop the absolute value:`,
    onlyRight: (a: string) => `The function is defined only to the right of $${a}$, so we find the right-hand limit $x \\to ${a} + 0$.`,
    onlyLeft: (a: string) => `The function is defined only to the left of $${a}$, so we find the left-hand limit $x \\to ${a} - 0$.`,
    sides: 'Find the one-sided limits.',
    left: (a: string) => `Left-hand limit, $x \\to ${a} - 0$:`,
    right: (a: string) => `Right-hand limit, $x \\to ${a} + 0$:`,
    sidesEq: 'The one-sided limits are equal, so the limit exists and equals them.',
    sidesDiff: (a: string) => `The one-sided limits differ, so the limit as $x \\to ${a}$ does not exist.`,
    dne: 'does not exist',
    num: 'Numeric check:',
    agree: 'The numeric estimate agrees with the answer.',
    disagree: 'Warning: the numeric estimate disagrees with the symbolic answer. Check the steps.',
    numNone: 'The numeric values do not approach one number; the limit probably does not exist.',
    numSides: (l: string, r: string) => `From the left ≈ ${l}, from the right ≈ ${r}: the one-sided limits differ, no limit.`,
    answer: 'Answer:',
    unsigned: 'The notation $x \\to \\infty$ means $|x| \\to \\infty$, so we find the limits as $x \\to +\\infty$ and $x \\to -\\infty$.',
    plusInf: 'As $x \\to +\\infty$:',
    minusInf: 'As $x \\to -\\infty$:',
    infEq: 'The limits as $x \\to +\\infty$ and $x \\to -\\infty$ are equal, so the limit as $x \\to \\infty$ exists and equals them.',
    infBoth: 'As $x \\to \\pm\\infty$ the function is infinitely large (with different signs), so it tends to $\\infty$.',
    infDiff: 'The limits as $x \\to +\\infty$ and $x \\to -\\infty$ differ, so the limit as $x \\to \\infty$ does not exist.',
    onlyPlus: 'The function is defined only for large positive $x$, so we find the limit as $x \\to +\\infty$.',
    onlyMinus: 'The function is defined only for large negative $x$, so we find the limit as $x \\to -\\infty$.',
  },
};

const EPS = 1e-10;

/** Divide polynomial (coefficients, low → high) by (x − a); remainder dropped. */
function synth(c: number[], a: number): number[] {
  const n = c.length - 1, q = Array<number>(n).fill(0);
  let acc = 0;
  for (let i = n; i >= 1; i--) { acc = acc * a + c[i]!; q[i - 1] = acc; }
  return q.map((x) => (Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) : x));
}
const sgn = (x: number): -1 | 0 | 1 => (x > 0 ? 1 : x < 0 ? -1 : 0);
const fin = (v: number, z: -1 | 0 | 1 = 0): LV => (Math.abs(v) < EPS ? { t: 'fin', v: 0, z } : { t: 'fin', v, z: 0 });
const inf = (s: -1 | 0 | 1): LV => ({ t: 'inf', s });
const ind = (form: Form): LV => ({ t: 'ind', form });
const UND: LV = { t: 'und' };
const BND: LV = { t: 'bnd' };
const isZero = (l: LV) => l.t === 'fin' && l.v === 0;
const det = (l: LV) => l.t === 'fin' || l.t === 'inf';

const FORM_TEX: Record<Form, string> = { '0/0': '\\frac{0}{0}', '∞/∞': '\\frac{\\infty}{\\infty}', '0·∞': '0 \\cdot \\infty', '∞−∞': '\\infty - \\infty', '1^∞': '1^{\\infty}', '0^0': '0^{0}', '∞^0': '\\infty^{0}' };

// ---------- extended arithmetic ----------
function addLV(A: LV, B: LV): LV {
  if (A.t === 'und' || B.t === 'und') return UND;
  if (A.t === 'ind') return A;
  if (B.t === 'ind') return B;
  if (A.t === 'bnd' || B.t === 'bnd') {
    const o = A.t === 'bnd' ? B : A;
    return o.t === 'inf' && o.s !== 0 ? o : BND; // bounded + ∞ = ∞, bounded + finite = bounded
  }
  if (A.t === 'fin' && B.t === 'fin') {
    const v = A.v + B.v;
    return fin(v, A.v === 0 && B.v === 0 ? (A.z === B.z ? A.z : 0) : 0);
  }
  if (A.t === 'inf' && B.t === 'inf') return A.s !== 0 && A.s === B.s ? A : ind('∞−∞');
  return A.t === 'inf' ? A : B;
}
function negLV(A: LV): LV {
  if (A.t === 'fin') return { t: 'fin', v: A.v === 0 ? 0 : -A.v, z: (-A.z || 0) as -1 | 0 | 1 };
  if (A.t === 'inf') return inf((-A.s || 0) as -1 | 0 | 1);
  return A;
}
function mulLV(A: LV, B: LV): LV {
  if (A.t === 'und' || B.t === 'und') return UND;
  if (A.t === 'ind') return A;
  if (B.t === 'ind') return B;
  if (A.t === 'bnd' || B.t === 'bnd') {
    const o = A.t === 'bnd' ? B : A;
    if (o.t === 'fin') return o.v === 0 ? fin(0) : BND; // bounded × infinitesimal = infinitesimal
    return o.t === 'bnd' ? BND : UND;
  }
  if (A.t === 'fin' && B.t === 'fin') {
    const v = A.v * B.v;
    const z = A.v === 0 && B.v === 0 ? A.z * B.z : A.v === 0 ? A.z * sgn(B.v) : B.v === 0 ? B.z * sgn(A.v) : 0;
    return fin(v, z as -1 | 0 | 1);
  }
  if (A.t === 'inf' && B.t === 'inf') return inf((A.s * B.s) as -1 | 0 | 1);
  const [I, Fv] = A.t === 'inf' ? [A, B as { t: 'fin'; v: number; z: -1 | 0 | 1 }] : [B as { t: 'inf'; s: -1 | 0 | 1 }, A as { t: 'fin'; v: number; z: -1 | 0 | 1 }];
  if (Fv.v === 0) return ind('0·∞');
  return inf((I.s * sgn(Fv.v)) as -1 | 0 | 1);
}
function divLV(A: LV, B: LV): LV {
  if (A.t === 'und' || B.t === 'und') return UND;
  if (A.t === 'ind') return A;
  if (B.t === 'ind') return B;
  if (B.t === 'bnd') return UND;
  if (A.t === 'bnd') return B.t === 'inf' ? fin(0) : B.t === 'fin' && B.v !== 0 ? BND : UND; // bounded / ∞ → 0
  if (B.t === 'fin' && B.v !== 0) {
    if (A.t === 'fin') return fin(A.v / B.v, (A.z * sgn(B.v)) as -1 | 0 | 1);
    return inf((A.s * sgn(B.v)) as -1 | 0 | 1);
  }
  if (B.t === 'fin') { // → 0
    if (A.t === 'fin') return A.v === 0 ? ind('0/0') : inf((sgn(A.v) * B.z) as -1 | 0 | 1);
    return inf((A.s * B.z) as -1 | 0 | 1);
  }
  if (A.t === 'fin') return fin(0, (sgn(A.v) * B.s) as -1 | 0 | 1);
  return ind('∞/∞');
}
const isOddInt = (p: number) => Number.isInteger(p) && Math.abs(p) % 2 === 1;
const isEvenInt = (p: number) => Number.isInteger(p) && p % 2 === 0;
function powLV(A: LV, B: LV, baseConst: boolean, expConst: boolean): LV {
  if (A.t === 'und' || B.t === 'und') return UND;
  if (A.t === 'ind') return A;
  if (B.t === 'ind') return B;
  if (A.t === 'bnd') return B.t === 'fin' && Number.isInteger(B.v) && B.v > 0 ? BND : UND;
  if (B.t === 'bnd') return UND;
  if (A.t === 'fin' && B.t === 'fin') {
    const b = A.v, p = B.v;
    if (b === 0) {
      if (p === 0) return expConst || baseConst ? fin(1) : ind('0^0');
      const zs: -1 | 0 | 1 = isEvenInt(p) ? 1 : isOddInt(p) ? A.z : 1;
      return p > 0 ? fin(0, zs) : inf(zs);
    }
    let v = Math.pow(b, p);
    if (b < 0 && !Number.isInteger(p)) { const q = 1 / p; if (Math.abs(q - Math.round(q)) < 1e-9 && Math.round(q) % 2) v = -Math.pow(-b, p); }
    return Number.isFinite(v) ? fin(v) : UND;
  }
  if (A.t === 'fin' && B.t === 'inf') {
    const b = A.v;
    if (Math.abs(b - 1) < EPS) return baseConst ? fin(1) : ind('1^∞');
    if (b < 0) return UND;
    if (B.s === 0) return UND;
    const big = b > 1;
    return (B.s > 0) === big ? inf(1) : fin(0, 1);
  }
  if (A.t === 'inf' && B.t === 'fin') {
    const p = B.v;
    if (p === 0) return expConst ? fin(1) : ind('∞^0');
    if (p < 0) return fin(0, A.s > 0 ? 1 : 0);
    if (A.s > 0) return inf(1);
    if (A.s < 0) return isEvenInt(p) ? inf(1) : isOddInt(p) ? inf(-1) : UND;
    return isEvenInt(p) ? inf(1) : inf(0);
  }
  // inf ^ inf
  if (A.t === 'inf' && B.t === 'inf') { if (A.s > 0) return B.s > 0 ? inf(1) : B.s < 0 ? fin(0, 1) : UND; return UND; }
  return UND;
}
const BOUNDED_FN = new Set(['sin', 'cos', 'atan', 'acot']);
function fnLV(f: string, A: LV): LV {
  if (A.t === 'bnd') return BOUNDED_FN.has(f) || f === 'abs' ? BND : UND;
  if (A.t !== 'fin' && A.t !== 'inf') return A;
  if (A.t === 'inf') {
    switch (f) {
      case 'sin': case 'cos': return BND;
      case 'atan': return A.s ? fin((A.s * Math.PI) / 2) : UND;
      case 'acot': return A.s > 0 ? fin(0, 1) : A.s < 0 ? fin(Math.PI) : UND;
      case 'ln': return A.s > 0 ? inf(1) : UND;
      case 'sqrt': return A.s > 0 ? inf(1) : UND;
      case 'abs': return inf(1);
      case 'sinh': return inf(A.s);
      case 'cosh': return inf(1);
      default: return UND;
    }
  }
  const v = A.v;
  switch (f) {
    case 'ln': if (v === 0) return A.z < 0 ? UND : inf(-1); if (v < 0) return UND; return fin(Math.log(v));
    case 'sqrt': if (v < 0) return UND; return fin(Math.sqrt(v), 1);
    case 'abs': return fin(Math.abs(v), 1);
    case 'asin': case 'acos': if (Math.abs(v) > 1 + EPS) return UND; break;
    case 'tan': if (Math.abs(Math.cos(v)) < 1e-12) return inf(0); break;
    case 'cot': if (Math.abs(Math.sin(v)) < 1e-12) return inf(v === 0 ? A.z : 0); break;
  }
  const r = evaluate(fn(f as never, num(v)), 0);
  if (!Number.isFinite(r)) return UND;
  const keep = f === 'sin' || f === 'tan' || f === 'asin' || f === 'atan' || f === 'sinh';
  return fin(r, v === 0 && keep ? A.z : 0);
}

// ---------- asymptotics at ±∞: e ~ c·x^d ----------
type Asym = { c: number; d: number } | null;
function asym(e: E, dir: 1 | -1): Asym {
  if (!hasVar(e)) { const c = evaluate(e, 0); return Number.isFinite(c) && c !== 0 ? { c, d: 0 } : null; }
  const p = poly(e);
  if (p) { const d = p.length - 1; return { c: p[d]! * (dir < 0 && d % 2 ? -1 : 1), d }; }
  switch (e.k) {
    case 'sym': return { c: dir, d: 1 };
    case 'neg': { const a = asym(e.a, dir); return a && { c: -a.c, d: a.d }; }
    case 'mul': { const a = asym(e.a, dir), b = asym(e.b, dir); return a && b && { c: a.c * b.c, d: a.d + b.d }; }
    case 'div': { const a = asym(e.a, dir), b = asym(e.b, dir); return a && b && { c: a.c / b.c, d: a.d - b.d }; }
    case 'add': case 'sub': {
      const a = asym(e.a, dir), b0 = asym(e.b, dir);
      if (!a || !b0) return null;
      const b = e.k === 'sub' ? { c: -b0.c, d: b0.d } : b0;
      if (Math.abs(a.d - b.d) > 1e-12) return a.d > b.d ? a : b;
      const c = a.c + b.c;
      return Math.abs(c) > 1e-12 ? { c, d: a.d } : null;
    }
    case 'pow': {
      if (hasVar(e.b)) return null;
      const n = evaluate(e.b, 0), a = asym(e.a, dir);
      if (!a || a.c < 0 && !Number.isInteger(n)) return null;
      return { c: Math.sign(a.c) ** (Number.isInteger(n) ? n : 1) * Math.abs(a.c) ** n, d: a.d * n };
    }
    case 'fn': {
      if (e.f !== 'sqrt' && e.f !== 'abs') return null;
      const a = asym(e.a, dir);
      if (!a) return null;
      if (e.f === 'abs') return { c: Math.abs(a.c), d: a.d };
      return a.c > 0 ? { c: Math.sqrt(a.c), d: a.d / 2 } : null;
    }
    default: return null;
  }
}

// ---------- nice number recognition ----------
export function niceTex(v: number): string {
  if (!Number.isFinite(v)) return v > 0 ? '+\\infty' : '-\\infty';
  const close = (a: number, b: number) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b));
  const frac = (p: number, q: number, tail = '') => {
    const s = p < 0 ? '-' : '';
    const P = Math.abs(p);
    if (q === 1) return `${s}${P === 1 && tail ? '' : P}${tail}`;
    return `${s}\\frac{${P === 1 && tail ? '' : P}${tail}}{${q}}`;
  };
  for (let q = 1; q <= 60; q++) { const p = Math.round(v * q); if (close(p / q, v)) return frac(p, q); }
  for (let q = 1; q <= 12; q++) { const p = Math.round((v * q) / Math.PI); if (p && close((p * Math.PI) / q, v)) return frac(p, q, '\\pi'); }
  for (let q = 1; q <= 12; q++) for (let p = -12; p <= 12; p++) if (p && close(Math.exp(p / q), v)) return p === q ? 'e' : `e^{${frac(p, q)}}`;
  for (let k = 2; k <= 50; k++) { if (Number.isInteger(Math.sqrt(k))) continue; for (let q = 1; q <= 12; q++) { const p = Math.round((v * q) / Math.sqrt(k)); if (p && close((p * Math.sqrt(k)) / q, v)) return frac(p, q, `\\sqrt{${k}}`); } }
  for (let k = 2; k <= 20; k++) for (let q = 1; q <= 6; q++) { const p = Math.round((v * q) / Math.log(k)); if (p && close((p * Math.log(k)) / q, v)) return frac(p, q, `\\ln ${k}`); }
  return `${+v.toPrecision(8)}`;
}
export function lvTex(l: LV | null): string {
  if (!l) return '?';
  if (l.t === 'fin') return niceTex(l.v);
  if (l.t === 'inf') return l.s > 0 ? '+\\infty' : l.s < 0 ? '-\\infty' : '\\infty';
  if (l.t === 'ind') return `\\left[${FORM_TEX[l.form]}\\right]`;
  return '\\nexists';
}

// ---------- number formatting (no raw e-notation for students) ----------
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };

/** Plain-text number for tables: 1.0000 × 10⁻⁵, −2.5, +∞, — for undefined. Unicode minus throughout. */
export function fmtNum(v: number): string {
  if (Number.isNaN(v)) return '—';
  if (!Number.isFinite(v)) return v > 0 ? '+∞' : '−∞';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e6 || a < 1e-4) {
    const [m, k] = v.toExponential(4).split('e') as [string, string];
    return `${m} × 10${String(+k).split('').map((c) => SUP[c]).join('')}`.replace(/-/g, '−');
  }
  return String(+v.toPrecision(8)).replace(/-/g, '−');
}

/** KaTeX number: 0.333333, -3.5 \cdot 10^{-7}; |v| < 1e-6 is shown as 0 when zeroOk. */
export function numTex(v: number, zeroOk = false): string {
  if (!Number.isFinite(v)) return v > 0 ? '+\\infty' : v < 0 ? '-\\infty' : '?';
  if (zeroOk && Math.abs(v) < 1e-6) return '0';
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e6 || a < 1e-3)) {
    const [m, k] = v.toExponential(3).split('e') as [string, string];
    return `${+m} \\cdot 10^{${+k}}`;
  }
  return String(+v.toPrecision(6));
}

// ---------- the solver ----------
export function parsePoint(s: string, ev: (t: string) => number): number {
  const t = s.trim().replace(/\s+/g, '').replace(/−/g, '-').toLowerCase();
  if (/^(\+?(inf|infinity|∞)|\+∞)$/.test(t)) return Infinity;
  if (/^-(inf|infinity|∞)$/.test(t)) return -Infinity;
  const v = ev(s);
  if (Number.isNaN(v)) throw new SyntaxError('point');
  return v;
}

export function pointTex(a: number, side: Side = 0): string {
  const p = a === Infinity ? '+\\infty' : a === -Infinity ? '-\\infty' : niceTex(a);
  return side && Number.isFinite(a) ? `${p} ${side < 0 ? '-' : '+'} 0` : p;
}

const sameLV = (A: LV, B: LV) => (A.t === 'fin' && B.t === 'fin' && Math.abs(A.v - B.v) <= 1e-9 * Math.max(1, Math.abs(A.v))) || (A.t === 'inf' && B.t === 'inf' && A.s === B.s && A.s !== 0);

/** Sign of e close to the point on the given side (numeric), 0 when unclear or different on the two sides. */
function signNear(e: E, a: number, side: Side): -1 | 0 | 1 {
  const one = (s: -1 | 1): -1 | 0 | 1 => {
    const ys = Number.isFinite(a) ? [1e-3, 1e-5].map((h) => evaluate(e, a + s * h)) : [1e4, 1e7].map((t) => evaluate(e, a > 0 ? t : -t));
    const g = ys.map((y) => (Number.isFinite(y) && y !== 0 ? Math.sign(y) : 0));
    return g[0] === g[1] ? (g[0] as -1 | 0 | 1) : 0;
  };
  if (!Number.isFinite(a) || side) return one(side < 0 ? -1 : 1);
  const l = one(-1), r = one(1);
  return l === r ? l : 0;
}

/** Is f defined (not NaN) close to a on the side s? */
function definedNear(e: E, a: number, s: -1 | 1): boolean {
  return [1e-3, 1e-5, 1e-7].filter((h) => !Number.isNaN(evaluate(e, a + s * h))).length >= 2;
}

interface Core { steps: LStep[]; value: LV | null }

function core(e0: E, a: number, side: Side, lang: 'uk' | 'en', nest = 0): Core {
  const L = STR[lang];
  const steps: LStep[] = [];
  const at = `\\lim_{x \\to ${pointTex(a, side)}}`;
  const infPt = !Number.isFinite(a);
  let lh = 0;
  /** true when the next chain step does not continue the previous one (first step, parts, sub-limits). */
  let brk = true;
  const push = (st: LStep, es?: E[], val?: LV | null) => {
    if (es) { st.chain = { a, side, es, val: val && det(val) ? val : undefined, link: !brk }; brk = false; }
    steps.push(st);
  };
  /** Where the bounded-function rule fired last (for the explanation step). */
  type Hit = { kind: 'mul' | 'div' | 'add'; b: E; o: E };
  let hit: Hit | null = null;
  const took = (): Hit | null => hit;

  const lim0raw = (e: E): LV => {
    if (!hasVar(e)) { const v = evaluate(e, 0); return Number.isFinite(v) ? fin(v) : v === Infinity ? inf(1) : v === -Infinity ? inf(-1) : UND; }
    if (infPt && (e.k === 'add' || e.k === 'sub')) {
      const p = poly(e);
      if (p) { const d = p.length - 1; return d === 0 ? fin(p[0]!) : inf((sgn(p[d]!) * (a < 0 && d % 2 ? -1 : 1)) as -1 | 1); }
      const s = asym(e, a > 0 ? 1 : -1);
      if (s && s.d > 0) return inf(sgn(s.c));
      if (s && s.d < 0) return fin(0);
    }
    const record = (kind: 'mul' | 'div' | 'add', A: LV, B: LV, r: LV, ea: E, eb: E): LV => {
      if ((A.t === 'bnd' || B.t === 'bnd') && det(r)) hit = A.t === 'bnd' ? { kind, b: ea, o: eb } : { kind, b: eb, o: ea };
      return r;
    };
    switch (e.k) {
      case 'num': return fin(e.v);
      case 'sym': return e.n === 'x' ? (infPt ? inf(a > 0 ? 1 : -1) : fin(a, side)) : fin(evaluate(e, 0));
      case 'neg': return negLV(lim0(e.a));
      case 'add': { const A = lim0(e.a), B = lim0(e.b); return record('add', A, B, addLV(A, B), e.a, e.b); }
      case 'sub': { const A = lim0(e.a), B = lim0(e.b); return record('add', A, B, addLV(A, negLV(B)), e.a, e.b); }
      case 'mul': { const A = lim0(e.a), B = lim0(e.b); return record('mul', A, B, mulLV(A, B), e.a, e.b); }
      case 'div': {
        const A = lim0(e.a), B = lim0(e.b), r = divLV(A, B);
        if (A.t === 'bnd' && det(r)) hit = { kind: 'div', b: e.a, o: e.b };
        return r;
      }
      case 'pow': {
        // the base or the exponent may itself be indeterminate ((2x+3)/(2x+1) → 1 as x → ∞): resolve it
        // first, so that u^v is classified by the limits of u and v (1^∞, 0^0, ∞^0), never as the form of u
        let A = lim0(e.a), B = lim0(e.b);
        if (A.t === 'ind') A = quiet(e.a) ?? A;
        if (B.t === 'ind') B = quiet(e.b) ?? B;
        return powLV(A, B, !hasVar(e.a), !hasVar(e.b));
      }
      case 'fn': return fnLV(e.f, lim0(e.a));
      case 'log': return divLV(fnLV('ln', lim0(e.a)), fnLV('ln', lim0(e.base)));
    }
  };
  /** Limit of a sub-expression found without recording steps (the main solver shows the steps it needs). */
  const quiet = (u: E): LV | null => {
    if (infPt && u.k === 'div') {
      const sn = asym(u.a, a > 0 ? 1 : -1), sd = asym(u.b, a > 0 ? 1 : -1);
      if (sn && sd) return sn.d > sd.d + 1e-12 ? inf(sgn(sn.c / sd.c)) : sn.d < sd.d - 1e-12 ? fin(0) : fin(sn.c / sd.c);
    }
    if (nest > 3) return null;
    const r = core(u, a, side, lang, nest + 1).value;
    return r && det(r) ? r : null;
  };
  /** A zero limit gets the sign of the function near the point (needed for c/0 = ±∞ and one-sided limits). */
  const lim0 = (e: E): LV => {
    const r = lim0raw(e);
    if (r.t === 'fin' && r.v === 0 && r.z === 0 && hasVar(e)) return { t: 'fin', v: 0, z: signNear(e, a, side) };
    return r;
  };

  const T = (e: E) => toTex(e);
  const limTex = (e: E) => (hasVar(e) ? `${at} ${e.k === 'add' || e.k === 'sub' ? `\\left(${T(e)}\\right)` : T(e)}` : T(e));
  const bndText = () => {
    const h = hit!;
    const ol = lvTex(lim0(h.o));
    const bd = h.b.k === 'fn' && (h.b.f === 'sin' || h.b.f === 'cos') ? ` ($\\left|${T(h.b)}\\right| \\le 1$)` : '';
    const o = `${limTex(h.o)} = ${ol}`;
    return h.kind === 'mul' ? L.bndMul(T(h.b), bd, o) : h.kind === 'div' ? L.bndDiv(T(h.b), bd, o) : L.bndAdd(T(h.b), bd, o);
  };

  /** Equivalent infinitesimals; returns the replaced expression and used families. */
  const equiv = (e: E, used: Set<'first' | 'second'>): E => {
    const to0 = (u: E) => isZero(lim0(u));
    const to1 = (u: E) => { const l = lim0(u); return l.t === 'fin' && Math.abs(l.v - 1) < EPS; };
    switch (e.k) {
      case 'mul': return mul(equiv(e.a, used), equiv(e.b, used));
      case 'neg': return neg(equiv(e.a, used));
      case 'pow': return !hasVar(e.b) && hasVar(e.a) ? pow(equiv(e.a, used), e.b) : e;
      case 'fn':
        if ((e.f === 'sin' || e.f === 'tan' || e.f === 'asin' || e.f === 'atan' || e.f === 'sinh') && to0(e.a)) { used.add('first'); return e.a; }
        if (e.f === 'ln' && to1(e.a) && hasVar(e.a)) { used.add('second'); return simp(sub(e.a, num(1))); }
        return e;
      case 'sub':
        if (isNum(e.b, 1) && e.a.k === 'pow' && !hasVar(e.a.a) && to0(e.a.b)) { used.add('second'); return e.a.a.k === 'sym' && e.a.a.n === 'e' ? e.a.b : mul(e.a.b, fn('ln', e.a.a)); }
        if (isNum(e.b, 1) && e.a.k === 'pow' && !hasVar(e.a.b) && !Number.isInteger(evaluate(e.a.b, 0)) && to1(e.a.a)) { used.add('second'); return mul(e.a.b, simp(sub(e.a.a, num(1)))); }
        if (isNum(e.a, 1) && e.b.k === 'fn' && e.b.f === 'cos' && to0(e.b.a)) { used.add('first'); return div(pow(e.b.a, num(2)), num(2)); }
        return e;
      default: return e;
    }
  };

  const solve = (e: E, depth: number): LV | null => {
    if (depth > 14) return null;
    hit = null;
    const v = lim0(e);
    if (det(v)) {
      if (depth > 0 && hasVar(e)) push(took() ? { text: bndText(), tex: `${limTex(e)} = ${lvTex(v)}` } : { tex: `${limTex(e)} = ${lvTex(v)}` }, [e], v);
      return v;
    }
    if (v.t === 'und' || v.t === 'bnd') {
      // maybe the parts resolve (e.g. sin(x)/x pieces) — only for structural nodes
      if (e.k !== 'div' && e.k !== 'mul') { steps.push({ text: L.und }); return null; }
    }
    if (v.t === 'ind' && e.k !== 'neg') { if (depth === 0) steps.push({ text: L.ind(FORM_TEX[v.form]) }); else push({ text: L.ind(FORM_TEX[v.form]), tex: `${limTex(e)} = ${lvTex(v)}` }, [e]); }
    switch (e.k) {
      case 'neg': {
        // −p/q is the same fraction as (−p)/q: keep the minus inside so that no step loses it
        if (e.a.k === 'div') return quotient(e.a.a.k === 'neg' ? e.a.a.a : neg(e.a.a), e.a.b, depth);
        push({ text: L.negOut, tex: `${limTex(e)} = -${limTex(e.a)}` }, [e]);
        brk = true;
        const r = solve(e.a, depth + 1);
        return r && negLV(r);
      }
      case 'fn': {
        steps.push({ text: L.inner(T(fn(e.f, sym('u')))) });
        brk = true;
        const r = solve(e.a, depth + 1);
        return r && fnLV(e.f, r);
      }
      case 'div': return quotient(e.a, e.b, depth);
      case 'mul': {
        const la = lim0(e.a), lb = lim0(e.b);
        if (det(la) && det(lb)) {
          // 0·∞ → ratio; keep logarithms/inverse trig in the numerator
          const [zero, big] = isZero(la) ? [e.a, e.b] : [e.b, e.a];
          const keepTop = (t: E) => t.k === 'fn' && (t.f === 'ln' || t.f === 'atan' || t.f === 'acot') || t.k === 'log';
          const q = keepTop(big) ? div(big, simp(div(num(1), zero))) : div(zero, simp(div(num(1), big)));
          push({ text: L.zeroInf, tex: `${limTex(e)} = ${limTex(q)}` }, [e, q]);
          return solve(q, depth + 1);
        }
        steps.push({ text: L.parts });
        brk = true;
        const ra = solve(e.a, depth + 1);
        brk = true;
        const rb = solve(e.b, depth + 1);
        if (!ra || !rb) return null;
        const r = mulLV(ra, rb);
        return det(r) ? r : null;
      }
      case 'add': case 'sub': {
        const la = lim0(e.a), lb = lim0(e.b);
        if (det(la) && det(lb)) {
          // ∞ − ∞
          const A = e.a, B = e.k === 'sub' ? e.b : neg(e.b);
          const sq = (t: E) => t.k === 'fn' && t.f === 'sqrt';
          if (sq(A) || sq(B)) {
            const q2 = div(tidy(simp(sub(pow(A, num(2)), pow(B, num(2))))), add(A, B));
            push({ text: L.conj, tex: `${limTex(e)} = ${at} \\frac{\\left(${T(A)}\\right)^{2} - \\left(${T(B)}\\right)^{2}}{${T(add(A, B))}} = ${limTex(q2)}` }, [e, q2]);
            return solve(q2, depth + 1);
          }
          const nd = (t: E): [E, E] => (t.k === 'div' ? [t.a, t.b] : t.k === 'neg' && t.a.k === 'div' ? [neg(t.a.a), t.a.b] : [t, num(1)]);
          const [p, q] = nd(A), [r, s] = nd(B);
          if (!isNum(q, 1) || !isNum(s, 1)) {
            const common = same(q, s) ? div(tidy(simp(sub(p, r))), q) : div(tidy(simp(sub(mul(p, s), mul(r, q)))), simp(mul(q, s)));
            push({ text: L.infInf, tex: `${limTex(e)} = ${limTex(common)}` }, [e, common]);
            return solve(common, depth + 1);
          }
          return null;
        }
        steps.push({ text: L.parts });
        brk = true;
        const ra = solve(e.a, depth + 1);
        brk = true;
        const rb = solve(e.b, depth + 1);
        if (!ra || !rb) return null;
        const r = addLV(ra, e.k === 'sub' ? negLV(rb) : rb);
        return det(r) ? r : null;
      }
      case 'pow': {
        if (v.t === 'ind' && v.form === '1^∞') {
          const raw = mul(e.b, sub(e.a, num(1)));
          // u = p/q: u − 1 = (p − q)/q, so the exponent becomes one fraction (highest-power method applies)
          const um1 = e.a.k === 'div' ? div(tidy(simp(sub(e.a.a, e.a.b))), e.a.b) : sub(e.a, num(1));
          const ex = tidy(simp(mul(e.b, um1)));
          const rawT = `e^{${at} ${T(raw)}}`, exT = `e^{${limTex(ex)}}`;
          push({ text: L.oneInf, tex: `${limTex(e)} = ${rawT}${rawT === exT ? '' : ` = ${exT}`}` }, [e, pow(E_, ex)]);
          brk = true;
          const r = solve(ex, depth + 1);
          return r && expLV(r);
        }
        if (v.t === 'ind' && (v.form === '0^0' || v.form === '∞^0')) {
          const ex = simp(mul(e.b, fn('ln', e.a)));
          push({ text: L.expLn, tex: `${limTex(e)} = e^{${limTex(ex)}}` }, [e, pow(E_, ex)]);
          brk = true;
          const r = solve(ex, depth + 1);
          return r && expLV(r);
        }
        brk = true;
        const ra = solve(e.a, depth + 1);
        brk = true;
        const rb = solve(e.b, depth + 1);
        if (!ra || !rb) return null;
        const r = powLV(ra, rb, !hasVar(e.a), !hasVar(e.b));
        return det(r) ? r : null;
      }
      default: return null;
    }
  };

  const expLV = (r: LV): LV | null => (r.t === 'fin' ? fin(Math.exp(r.v)) : r.t === 'inf' ? (r.s > 0 ? inf(1) : r.s < 0 ? fin(0, 1) : null) : null);

  const quotient = (n: E, d: E, depth: number): LV | null => {
    let ln = lim0(n), ld = lim0(d);
    if (!det(ln) || !det(ld)) {
      brk = true;
      const rn = det(ln) ? ln : solve(n, depth + 1);
      brk = true;
      const rd = det(ld) ? ld : solve(d, depth + 1);
      if (!rn || !rd) return null;
      ln = rn; ld = rd;
      const r = divLV(ln, ld);
      if (det(r)) return r;
    }
    const q = div(n, d);
    const r0 = divLV(ln, ld);
    if (r0.t !== 'ind') return det(r0) ? r0 : null;
    // rational function at a finite point: cancel (x − a)
    if (!infPt && r0.form === '0/0') {
      const pn = poly(n), pd = poly(d);
      if (pn && pd && pn.length > 1 && pd.length > 1) {
        let A = pn, B = pd, k = 0;
        const at0 = (c: number[]) => Math.abs(c.reduceRight((s, x) => s * a + x, 0)) < 1e-9;
        while (A.length > 1 && B.length > 1 && at0(A) && at0(B) && k < 10) { A = synth(A, a); B = synth(B, a); k++; }
        if (k > 0) {
          const xa = a === 0 ? 'x' : `x ${a < 0 ? '+' : '-'} ${niceTex(Math.abs(a))}`;
          const fac = a === 0 ? (k === 1 ? 'x' : `x^{${k}}`) : k === 1 ? `\\left(${xa}\\right)` : `\\left(${xa}\\right)^{${k}}`;
          const NA = polyE(A), NB = polyE(B);
          const wrapP = (t: E) => (isNum(t, 1) ? '' : t.k === 'add' || t.k === 'sub' ? ` \\left(${T(t)}\\right)` : ` ${T(t)}`);
          const q2 = simp(div(NA, NB));
          push({ text: L.factor(a === 0 ? 'x' : `(${xa})`), tex: `${limTex(q)} = ${at} \\frac{${fac}${wrapP(NA)}}{${fac}${wrapP(NB)}} = ${limTex(q2)}` }, [q, q2]);
          return solve(q2, depth + 1);
        }
      }
    }
    // highest-power method at ±∞
    if (infPt) {
      const dir = a > 0 ? 1 : -1;
      const sn = asym(n, dir), sd = asym(d, dir);
      if (sn && sd) {
        const k = Math.max(sn.d, sd.d);
        const xk = k === 1 ? 'x' : `x^{${niceTex(k)}}`;
        const lead = (s: { c: number; d: number }) => {
          const c = s.c * (dir < 0 && Number.isInteger(s.d) && s.d % 2 ? -1 : 1);
          const xp = s.d === 0 ? '' : s.d === 1 ? 'x' : `x^{${niceTex(s.d)}}`;
          return xp ? (c === 1 ? xp : c === -1 ? `-${xp}` : `${niceTex(c)}${xp}`) : niceTex(c);
        };
        const res: LV = sn.d > sd.d + 1e-12 ? inf(sgn(sn.c / sd.c)) : sn.d < sd.d - 1e-12 ? fin(0) : fin(sn.c / sd.c);
        push({ text: L.hp(xk), tex: `${limTex(q)} = ${at} \\frac{${lead(sn)}}{${lead(sd)}} = ${lvTex(res)}` }, [q], res);
        return res;
      }
    }
    // at ±∞ without a power asymptotic (x + sin x)/x: divide term by term, 1 + sin x / x
    if (infPt && r0.form === '∞/∞' && (n.k === 'add' || n.k === 'sub')) {
      const t1 = simp(div(n.a, d)), t2 = simp(div(n.b, d));
      const sum = n.k === 'add' ? add(t1, t2) : sub(t1, t2);
      if (det(lim0(sum))) {
        push({ text: L.termwise, tex: `${limTex(q)} = ${limTex(sum)}` }, [q, sum]);
        return solve(sum, depth + 1);
      }
    }
    // roots at a finite point (0/0): multiply by the conjugate and cancel, as taught before derivatives
    if (!infPt && r0.form === '0/0') {
      const isRoot = (t: E): boolean => (t.k === 'neg' ? isRoot(t.a) : t.k === 'fn' && t.f === 'sqrt' && hasVar(t.a));
      const sqT = (t: E) => (t.k === 'num' || t.k === 'sym' ? `${T(t)}^{2}` : `\\left(${T(t)}\\right)^{2}`);
      const at0 = (c: number[]) => Math.abs(c.reduceRight((s, x) => s * a + x, 0)) < 1e-9;
      for (const top of [true, false]) {
        const t = top ? n : d, o = top ? d : n;
        if (t.k !== 'add' && t.k !== 'sub') continue;
        const A = t.a, B = t.k === 'sub' ? t.b : simp(neg(t.b)); // t = A − B
        if (!isRoot(A) && !isRoot(B)) continue;
        const c = simp(add(A, B));
        const prod = tidy(simp(sub(pow(A, num(2)), pow(B, num(2)))));
        let P = poly(prod), Q = poly(o), k = 0;
        if (!P || !Q) continue;
        while (P.length > 1 && Q.length > 1 && at0(P) && at0(Q) && k < 10) { P = synth(P, a); Q = synth(Q, a); k++; }
        if (k === 0) continue;
        const PE = polyE(P), QE = polyE(Q), QC = isNum(QE, 1) ? c : mul(QE, c);
        const rest = top ? div(PE, QC) : isNum(PE, 1) ? QC : div(QC, PE);
        if (!det(lim0(rest))) continue;
        const oc = mul(o, c);
        const q1 = top ? div(prod, oc) : div(oc, prod);
        const tc = `\\left(${T(t)}\\right)\\left(${T(c)}\\right)`, ocT = T(oc), sq = `${sqT(A)} - ${sqT(B)}`;
        push({ text: L.conjQ(T(c)), tex: `${limTex(q)} = ${at} \\frac{${top ? tc : ocT}}{${top ? ocT : tc}} = ${at} \\frac{${top ? sq : ocT}}{${top ? ocT : sq}} = ${limTex(q1)}` }, [q, q1]);
        const xa = a === 0 ? 'x' : `x ${a < 0 ? '+' : '-'} ${niceTex(Math.abs(a))}`;
        const fac = k === 1 ? (a === 0 ? 'x' : `(${xa})`) : a === 0 ? `x^{${k}}` : `(${xa})^{${k}}`;
        push({ text: L.cancel(fac), tex: `${limTex(q1)} = ${limTex(rest)}` }, [q1, rest]);
        return solve(rest, depth + 1);
      }
    }
    // equivalent infinitesimals (0/0)
    if (r0.form === '0/0') {
      const used = new Set<'first' | 'second'>();
      const n2 = equiv(n, used), d2 = equiv(d, used);
      if (used.size) {
        const q2 = simp(div(n2, d2));
        const fam = [...used].map((u) => (u === 'first' ? L.first : L.second)).join('; ');
        const eqTex = [
          used.has('first') ? '\\sin u \\sim u,\\; \\operatorname{tg} u \\sim u,\\; \\arcsin u \\sim u,\\; \\operatorname{arctg} u \\sim u,\\; 1 - \\cos u \\sim \\frac{u^{2}}{2}' : '',
          used.has('second') ? '\\ln(1 + u) \\sim u,\\; e^{u} - 1 \\sim u,\\; a^{u} - 1 \\sim u \\ln a,\\; (1+u)^{\\alpha} - 1 \\sim \\alpha u' : '',
        ].filter(Boolean).join(',\\; ');
        steps.push({ text: `${L.eq} (${fam}, $u \\to 0$):`, tex: eqTex });
        const mid = `${at} \\frac{${T(n2)}}{${T(d2)}}`, end = limTex(q2);
        push({ tex: `${limTex(q)} = ${mid}${mid === end ? '' : ` = ${end}`}` }, [q, q2]);
        return solve(q2, depth + 1);
      }
    }
    if (lh >= 4) { steps.push({ text: L.lhMax }); return null; }
    // L'Hôpital's rule holds only when lim f'/g' exists: solve that limit first and keep the steps only on success
    lh++;
    const dn = derivative(n).result, dd = derivative(d).result;
    const q2 = simp(div(dn, dd));
    const mark = steps.length, brk0 = brk;
    push({ text: L.lh(lh), tex: `${limTex(q)} = ${at} \\frac{\\left(${T(n)}\\right)'}{\\left(${T(d)}\\right)'} = ${at} \\frac{${T(dn)}}{${T(dd)}}${same(q2, div(dn, dd)) ? '' : ` = ${limTex(q2)}`}` }, [q, div(dn, dd), q2]);
    const r = solve(q2, depth + 1);
    if (r && det(r)) return r;
    steps.splice(mark); brk = brk0; lh--;
    steps.push({ text: L.lhNo });
    return null;
  };

  /** |u| = ±u when the sign of u near the point is known. */
  const unAbs = (e: E): E => {
    switch (e.k) {
      case 'num': case 'sym': return e;
      case 'neg': return neg(unAbs(e.a));
      case 'fn': {
        const inner = unAbs(e.a);
        if (e.f === 'abs' && hasVar(inner)) {
          const l = lim0(inner);
          const s = l.t === 'fin' && l.v !== 0 ? sgn(l.v) : l.t === 'inf' && l.s ? l.s : signNear(inner, a, side);
          if (s) {
            steps.push({ text: L.absSide(T(inner), s > 0 ? '>' : '<'), tex: `${T(e)} = ${s > 0 ? T(inner) : T(simp(neg(inner)))}` });
            return s > 0 ? inner : neg(inner);
          }
        }
        return { ...e, a: inner };
      }
      case 'log': return { ...e, a: unAbs(e.a), base: unAbs(e.base) };
      default: return { ...e, a: unAbs(e.a), b: unAbs(e.b) } as E;
    }
  };

  // run
  const e1 = unAbs(e0);
  const e = simp(e1);
  hit = null;
  const v0 = lim0(e);
  if (det(v0) && took()) push({ text: bndText(), tex: `${limTex(e0)} = ${lvTex(v0)}` }, [e0], v0);
  else push({ text: L.subst, tex: `${limTex(e0)} = ${v0.t === 'und' || v0.t === 'bnd' ? '\\,?' : lvTex(v0)}` }, [e0], v0);
  let value = det(v0) ? v0 : solve(e, 0);
  if (value && value.t === 'inf' && value.s === 0) steps.push({ text: L.two });
  if (value && !det(value)) value = null;
  return { steps, value };
}

function answerOf(e0: E, a: number, side: Side, value: LV): string {
  const T = toTex(e0);
  return `\\lim_{x \\to ${pointTex(a, side)}} ${e0.k === 'add' || e0.k === 'sub' ? `\\left(${T}\\right)` : T} = ${lvTex(value)}`;
}

function estimateOf(e0: E, a: number, side: Side, n: NumEst): string {
  const T = toTex(e0);
  const lim = `\\lim_{x \\to ${pointTex(a, side)}} ${e0.k === 'add' || e0.k === 'sub' ? `\\left(${T}\\right)` : T}`;
  if (n.kind === 'fin') {
    // ≈ 0 only when the table clearly tends to 0
    // the values closest to the point, in order of approach (every second row for a two-sided table)
    const dist = (x: number) => (Number.isFinite(a) ? Math.abs(x - a) : 1 / Math.abs(x));
    const ys = n.rows.filter((r) => !Number.isFinite(a) || side || r[0] > a).sort((p, q) => dist(q[0]) - dist(p[0])).map((r) => Math.abs(r[1])).filter(Number.isFinite);
    const last = ys.slice(-3);
    const shrinking = last.length === 3 && last[1]! < 0.5 * last[0]! && last[2]! < 0.5 * last[1]!;
    const tends0 = Math.abs(n.v!) < 1e-6 || (Math.abs(n.v!) < 1e-3 && shrinking);
    return `${lim} \\approx ${tends0 ? '0' : numTex(n.v!)}`;
  }
  if (n.kind === 'inf') return `${lim} = ${n.s! > 0 ? '+\\infty' : n.s! < 0 ? '-\\infty' : '\\infty'}\\;(?)`;
  return '';
}

function check(value: LV | null, numeric: NumEst): boolean | null {
  if (!value) return null;
  if (value.t === 'fin' && numeric.kind === 'fin') return Math.abs(value.v - numeric.v!) <= 2e-3 * Math.max(1, Math.abs(value.v));
  if (value.t === 'inf' && numeric.kind === 'inf') return value.s === numeric.s || value.s === 0 || numeric.s === 0;
  if (value.t === 'inf' && value.s === 0 && numeric.kind === 'none') return true;
  return false;
}

/**
 * Limit of e0 as x → a (side −1: a − 0, +1: a + 0, 0: two-sided).
 * A two-sided limit at a finite point becomes one-sided when f is defined on one side only (x ln x at 0),
 * and when the two one-sided limits differ the result is dne with both values.
 */
export function limit(e0: E, a: number, lang: 'uk' | 'en', side: Side = 0): LimitResult {
  const L = STR[lang];
  if (!Number.isFinite(a)) side = 0;
  const done = (c: Core, s: Side, pre: LStep[] = []): LimitResult => {
    const steps = [...pre, ...c.steps];
    if (!c.value) steps.push({ text: L.fail });
    const numeric = numericLimit(e0, a, s);
    return { steps, value: c.value, numeric, agree: check(c.value, numeric), answerTex: c.value ? answerOf(e0, a, s, c.value) : '', estimateTex: estimateOf(e0, a, s, numeric), side: s };
  };
  if (side !== 0 || !Number.isFinite(a)) return done(core(e0, a, side, lang), side);
  const aT = pointTex(a);
  const defL = definedNear(e0, a, -1), defR = definedNear(e0, a, 1);
  if (defR && !defL) return done(core(e0, a, 1, lang), 1, [{ text: L.onlyRight(aT) }]);
  if (defL && !defR) return done(core(e0, a, -1, lang), -1, [{ text: L.onlyLeft(aT) }]);
  const c0 = core(e0, a, 0, lang);
  if (c0.value && !(c0.value.t === 'inf' && c0.value.s === 0)) return done(c0, 0);
  const cl = core(e0, a, -1, lang), cr = core(e0, a, 1, lang);
  if (!cl.value || !cr.value) return done(c0, 0);
  const steps: LStep[] = [{ text: L.sides }, { text: L.left(aT) }, ...cl.steps, { text: L.right(aT) }, ...cr.steps];
  const numeric = numericLimit(e0, a, 0);
  if (sameLV(cl.value, cr.value)) {
    steps.push({ text: L.sidesEq });
    return { steps, value: cl.value, numeric, agree: check(cl.value, numeric), answerTex: answerOf(e0, a, 0, cl.value), estimateTex: estimateOf(e0, a, 0, numeric), side: 0 };
  }
  steps.push({ text: L.sidesDiff(aT) });
  const answerTex = `${answerOf(e0, a, -1, cl.value)},\\quad ${answerOf(e0, a, 1, cr.value)}`;
  const agree = numeric.kind === 'none' || (numeric.kind === 'inf' && numeric.s === 0);
  return { steps, value: null, dne: true, sides: { left: cl.value, right: cr.value }, numeric, agree, answerTex, estimateTex: estimateOf(e0, a, 0, numeric), side: 0 };
}

/** Unsigned infinity in the input: 'inf', '∞', 'infinity' without a sign (x → ∞ means |x| → ∞). */
export function isUnsignedInf(s: string): boolean {
  return /^(inf|infinity|∞)$/.test(s.trim().replace(/\s+/g, '').toLowerCase());
}

/**
 * Limit as x → ∞ in the KPI sense (|x| → ∞): both x → +∞ and x → −∞ are computed.
 * Equal values: that value; +∞ and −∞: ∞ (unsigned); otherwise the limit does not exist and both
 * one-sided values are given (arctg x, e^x). A function defined on one side only uses that side.
 */
export function limitInf(e0: E, lang: 'uk' | 'en'): LimitResult {
  const L = STR[lang];
  const T = toTex(e0);
  const body = e0.k === 'add' || e0.k === 'sub' ? `\\left(${T}\\right)` : T;
  const defined = (s: 1 | -1) => [1e3, 1e5, 1e7].filter((t) => !Number.isNaN(evaluate(e0, s * t))).length >= 2;
  const dp = defined(1), dm = defined(-1);
  if (dp !== dm) {
    const r = limit(e0, dp ? Infinity : -Infinity, lang);
    return { ...r, steps: [{ text: dp ? L.onlyPlus : L.onlyMinus }, ...r.steps] };
  }
  const cp = core(e0, Infinity, 0, lang), cm = core(e0, -Infinity, 0, lang);
  const np = numericLimit(e0, Infinity), nm = numericLimit(e0, -Infinity);
  const rows = [...nm.rows, ...np.rows].sort((p, q) => p[0] - q[0]);
  const lastY = (n: NumEst) => { const r = n.rows[n.rows.length - 1]; return r ? r[1] : NaN; };
  const numeric: NumEst = np.kind === 'fin' && nm.kind === 'fin' && Math.abs(np.v! - nm.v!) <= 2e-3 * Math.max(1, Math.abs(np.v!))
    ? { kind: 'fin', v: np.v, rows }
    : np.kind === 'inf' && nm.kind === 'inf' ? { kind: 'inf', s: np.s === nm.s ? np.s : 0, rows }
      : { kind: 'none', rows, left: lastY(nm), right: lastY(np) };
  const steps: LStep[] = [{ text: L.unsigned }, { text: L.plusInf }, ...cp.steps, { text: L.minusInf }, ...cm.steps];
  const lim = `\\lim_{x \\to \\infty} ${body}`;
  const one = (a: number, v: LV) => `\\lim_{x \\to ${a > 0 ? '+' : '-'}\\infty} ${body} = ${lvTex(v)}`;
  const est = numeric.kind === 'fin' ? `${lim} \\approx ${numTex(numeric.v!, true)}` : numeric.kind === 'inf' ? `${lim} = ${numeric.s! > 0 ? '+\\infty' : numeric.s! < 0 ? '-\\infty' : '\\infty'}\\;(?)` : '';
  const base = { numeric, side: 0 as Side, estimateTex: est };
  if (!cp.value || !cm.value) {
    steps.push({ text: L.fail });
    return { ...base, steps, value: null, agree: null, answerTex: '' };
  }
  if (sameLV(cp.value, cm.value)) {
    steps.push({ text: L.infEq });
    return { ...base, steps, value: cp.value, agree: check(cp.value, numeric), answerTex: `${lim} = ${lvTex(cp.value)}` };
  }
  if (cp.value.t === 'inf' && cm.value.t === 'inf' && cp.value.s && cm.value.s) {
    const v = inf(0);
    steps.push({ text: L.infBoth });
    return { ...base, steps, value: v, agree: check(v, numeric), answerTex: `${lim} = \\infty` };
  }
  steps.push({ text: L.infDiff });
  const agree = !(numeric.kind === 'fin' || (numeric.kind === 'inf' && numeric.s !== 0));
  return { ...base, steps, value: null, dne: true, sides: { left: cm.value, right: cp.value }, agree, answerTex: `${one(1, cp.value)},\\quad ${one(-1, cm.value)}` };
}

/** Sample f approaching a (from one side when side ≠ 0) and estimate the limit. */
export function numericLimit(e: E, a: number, side: Side = 0): NumEst {
  const f = (x: number) => evaluate(e, x);
  const rows: [number, number][] = [];
  const seq = (pts: number[]) => pts.map((x) => { const y = f(x); rows.push([x, y]); return y; });
  const judge = (ys: number[]): { kind: 'fin' | 'inf' | 'none'; v?: number; s?: -1 | 0 | 1 } => {
    const ok = ys.filter((y) => !Number.isNaN(y));
    if (ok.length < 3) return { kind: 'none' };
    const [y3, y4, y5] = ys.slice(-3) as [number, number, number];
    if ([y3, y4, y5].some((y) => !Number.isFinite(y))) {
      if (Math.abs(y5) === Infinity) return { kind: 'inf', s: sgn(y5) };
      return { kind: 'none' };
    }
    if (Math.abs(y5) > 1e3 && Math.abs(y5) > 3 * Math.abs(y3) && sgn(y5) === sgn(y4)) return { kind: 'inf', s: sgn(y5) };
    if (Math.abs(y5 - y4) <= 1e-3 * Math.max(1, Math.abs(y5))) return { kind: 'fin', v: y5 };
    return { kind: 'none' };
  };
  /** Slow (logarithmic) divergence: keep going far beyond the table. */
  const creep = (pts: number[], base: number): -1 | 1 | 0 => {
    const ys = pts.map(f);
    if (ys.some((y) => !Number.isFinite(y))) return 0;
    const [y1, y2] = ys as [number, number];
    const ok = Math.abs(y2) > 10 && Math.abs(y1) > 1.2 * Math.abs(base) && Math.abs(y2) > 1.2 * Math.abs(y1) && sgn(y1) === sgn(y2) && sgn(y1) === sgn(base);
    return ok ? (sgn(y2) as -1 | 1) : 0;
  };
  if (!Number.isFinite(a)) {
    const s = a > 0 ? 1 : -1;
    const ys = seq([1e2, 1e3, 1e4, 1e5, 1e6].map((x) => s * x));
    const j = judge(ys);
    if (j.kind === 'none') { const c = creep([s * 1e9, s * 1e12], ys[4]!); if (c) return { kind: 'inf', s: c, rows }; }
    return { ...j, rows };
  }
  const hs = [1e-1, 1e-2, 1e-3, 1e-4, 1e-5];
  const oneSide = (s: -1 | 1) => {
    const ys = seq(hs.map((h) => a + s * h));
    let j = judge(ys);
    if (j.kind === 'none' && Number.isFinite(ys[4]!)) { const c = creep([a + s * 1e-8, a + s * 1e-12], ys[4]!); if (c) j = { kind: 'inf', s: c }; }
    return { ys, j };
  };
  if (side) {
    const { ys, j } = oneSide(side);
    rows.sort((p, q) => p[0] - q[0]);
    return side < 0 ? { ...j, rows, left: ys[4] } : { ...j, rows, right: ys[4] };
  }
  const { ys: left, j: jl } = oneSide(-1), { ys: right, j: jr } = oneSide(1);
  rows.sort((p, q) => p[0] - q[0]);
  const lv = left[left.length - 1], rv = right[right.length - 1];
  if (jl.kind === 'none' && left.every((y) => Number.isNaN(y))) return { ...jr, rows, right: rv };
  if (jr.kind === 'none' && right.every((y) => Number.isNaN(y))) return { ...jl, rows, left: lv };
  if (jl.kind === 'fin' && jr.kind === 'fin') {
    if (Math.abs(jl.v! - jr.v!) <= 2e-3 * Math.max(1, Math.abs(jl.v!))) return { kind: 'fin', v: (jl.v! + jr.v!) / 2, rows, left: lv, right: rv };
    return { kind: 'none', rows, left: lv, right: rv };
  }
  if (jl.kind === 'inf' && jr.kind === 'inf') return { kind: 'inf', s: jl.s === jr.s ? jl.s : 0, rows, left: lv, right: rv };
  return { kind: 'none', rows, left: lv, right: rv };
}

export { STR as LIMIT_STRINGS };
export const _internal = { E_ };
