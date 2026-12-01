/**
 * Final simplification of derivative results ("Спрощено" line).
 *
 * The expression is turned into a factored rational form  c · Π fᵢ^{eᵢ}  where c is an exact
 * fraction and every fᵢ is a primitive polynomial in x and "atoms" (sin u, cos u, e^u, ln u,
 * roots u^{1/q}, constants such as ln 2). Sums are brought to a common denominator, common
 * factors are pulled out (e^{2x}(…)), and numerators are divided exactly by denominator factors
 * (x/(x²+1)³ → (1 − 5x²)/(x²+1)⁴). tg/ctg are rewritten through sin/cos and folded back when
 * printing (cos x / sin x → ctg x).
 *
 * Safety: the result is checked numerically against the input at several points and is used only
 * when it agrees and is not longer; otherwise the input is returned unchanged.
 */
import { Fraction } from '../linalg/fraction';
import { type E, num, sym, neg, add, sub, mul, div, pow, fn, E_, hasVar, simp, toStr, evaluate, size, isNum } from './ast';

// ---------- polynomials over Q in variables 0 (x) and atoms 1, 2, … ----------
interface Mono { c: Fraction; m: number[] }
type Poly = Map<string, Mono>;

const MAX_TERMS = 400;
class TooBig extends Error {}

const mkey = (m: number[]) => { let n = m.length; while (n && !m[n - 1]) n--; return m.slice(0, n).join(','); };
const mexp = (m: number[], i: number) => m[i] ?? 0;
function mmul(a: number[], b: number[]): number[] { const n = Math.max(a.length, b.length); return Array.from({ length: n }, (_, i) => mexp(a, i) + mexp(b, i)); }
function mdivides(a: number[], b: number[]): boolean { const n = Math.max(a.length, b.length); for (let i = 0; i < n; i++) if (mexp(a, i) > mexp(b, i)) return false; return true; }
function mdiv(b: number[], a: number[]): number[] { const n = Math.max(a.length, b.length); return Array.from({ length: n }, (_, i) => mexp(b, i) - mexp(a, i)); }
/** Lex order, variable 0 (x) first. */
function mcmp(a: number[], b: number[]): number { const n = Math.max(a.length, b.length); for (let i = 0; i < n; i++) { const d = mexp(a, i) - mexp(b, i); if (d) return d; } return 0; }

function pAddTerm(p: Poly, c: Fraction, m: number[]) {
  if (c.isZero()) return;
  const k = mkey(m), t = p.get(k);
  if (t) { const s = t.c.add(c); if (s.isZero()) p.delete(k); else p.set(k, { c: s, m: t.m }); }
  else { p.set(k, { c, m }); if (p.size > MAX_TERMS) throw new TooBig(); }
}
const pConst = (c: Fraction): Poly => { const p: Poly = new Map(); pAddTerm(p, c, []); return p; };
const pVar = (i: number): Poly => { const m: number[] = []; m[i] = 1; for (let j = 0; j < i; j++) m[j] = 0; return new Map([[mkey(m), { c: Fraction.ONE, m }]]); };
function pAdd(a: Poly, b: Poly, sign = 1): Poly { const r: Poly = new Map(a); for (const t of b.values()) pAddTerm(r, sign > 0 ? t.c : t.c.neg(), t.m); return r; }
function pScale(a: Poly, c: Fraction): Poly { const r: Poly = new Map(); for (const t of a.values()) pAddTerm(r, t.c.mul(c), t.m); return r; }
function pMul(a: Poly, b: Poly): Poly { const r: Poly = new Map(); for (const s of a.values()) for (const t of b.values()) pAddTerm(r, s.c.mul(t.c), mmul(s.m, t.m)); return r; }
function pPow(a: Poly, n: number): Poly { let r = pConst(Fraction.ONE); for (let i = 0; i < n; i++) r = pMul(r, a); return r; }
const terms = (p: Poly) => [...p.values()].sort((s, t) => -mcmp(s.m, t.m));
const lead = (p: Poly) => terms(p)[0]!;
const isConstP = (p: Poly) => p.size === 0 || (p.size === 1 && mkey(lead(p).m) === '');
const pKey = (p: Poly) => terms(p).map((t) => `${t.c}@${mkey(t.m)}`).join(' ');

/** Exact division a / b over Q[x, atoms]; null if b does not divide a. */
function pDivExact(a: Poly, b: Poly): Poly | null {
  const lb = lead(b);
  let r: Poly = new Map(a);
  const q: Poly = new Map();
  for (let guard = 0; r.size; guard++) {
    if (guard > 2000) return null;
    const lr = lead(r);
    if (!mdivides(lb.m, lr.m)) return null;
    const c = lr.c.div(lb.c), m = mdiv(lr.m, lb.m);
    pAddTerm(q, c, m);
    const t: Poly = new Map([[mkey(m), { c, m }]]);
    r = pAdd(r, pMul(t, b), -1);
  }
  return q;
}

const bgcd = (a: bigint, b: bigint): bigint => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };

/** P = content · primitive, primitive has integer coprime coefficients and a positive leading term. */
function primitive(p: Poly): [Fraction, Poly] {
  let g = 0n, l = 1n;
  for (const t of p.values()) { g = bgcd(g, t.c.n); l = (l * t.c.d) / bgcd(l, t.c.d); }
  let c = new Fraction(g || 1n, l);
  if (lead(p).c.sign < 0) c = c.neg();
  return [c, pScale(p, c.inv())];
}
function monoGcd(p: Poly): number[] {
  let g: number[] | null = null;
  for (const t of p.values()) g = g === null ? t.m.slice() : g.map((e, i) => Math.min(e, mexp(t.m, i)));
  return g ?? [];
}

// ---------- atoms ----------
type AtomKind = 'x' | 'const' | 'fn' | 'exp' | 'root' | 'gen';
interface Atom { id: number; key: string; kind: AtomKind; e: E; b?: E; u?: E; q?: number; f?: string; arg?: E; red?: FR }

class Ctx {
  atoms: Atom[] = [];
  byKey = new Map<string, Atom>();
  constructor(public v: string) { this.atoms.push({ id: 0, key: v, kind: 'x', e: sym(v) }); }
  atom(key: string, make: () => Omit<Atom, 'id' | 'key'>): Atom {
    let a = this.byKey.get(key);
    if (!a) { a = { id: this.atoms.length, key, ...make() }; this.atoms.push(a); this.byKey.set(key, a); }
    return a;
  }
}

// ---------- factored rationals ----------
interface Factor { p: Poly; e: number }
interface FR { c: Fraction; f: Map<string, Factor> }

const frConst = (c: Fraction): FR => ({ c, f: new Map() });
function addFactor(fr: FR, p: Poly, e: number) {
  if (!e) return;
  const k = pKey(p), t = fr.f.get(k);
  const ne = (t?.e ?? 0) + e;
  if (ne) fr.f.set(k, { p, e: ne }); else fr.f.delete(k);
}
function frClone(a: FR): FR { return { c: a.c, f: new Map(a.f) }; }

function frFromPoly(P: Poly, ctx: Ctx): FR {
  if (!P.size) return frConst(Fraction.ZERO);
  P = reducePolyRoots(P, ctx);
  if (!P.size) return frConst(Fraction.ZERO);
  const [c, P1] = primitive(P);
  const g = monoGcd(P1);
  const fr = frConst(c);
  let P2: Poly = P1;
  if (g.some((x) => x > 0)) {
    P2 = new Map();
    for (const t of P1.values()) pAddTerm(P2, t.c, mdiv(t.m, g));
    g.forEach((e, i) => { if (e > 0) addFactor(fr, pVar(i), e); });
  }
  if (!isConstP(P2)) addFactor(fr, P2, 1);
  return reduceRoots(fr, ctx);
}
function frMul(a: FR, b: FR): FR {
  const r: FR = { c: a.c.mul(b.c), f: new Map(a.f) };
  if (r.c.isZero()) return frConst(Fraction.ZERO);
  for (const t of b.f.values()) addFactor(r, t.p, t.e);
  return r;
}
function frInv(a: FR): FR {
  if (a.c.isZero()) throw new RangeError('division by zero');
  const r: FR = { c: a.c.inv(), f: new Map() };
  for (const [k, t] of a.f) r.f.set(k, { p: t.p, e: -t.e });
  return r;
}
function frPow(a: FR, n: number, ctx: Ctx): FR {
  if (Math.abs(n) > 60) throw new TooBig();
  if (n < 0) return frPow(frInv(a), -n, ctx);
  let c = Fraction.ONE;
  for (let i = 0; i < n; i++) c = c.mul(a.c);
  const r: FR = { c, f: new Map() };
  if (n === 0) return frConst(Fraction.ONE);
  for (const [k, t] of a.f) r.f.set(k, { p: t.p, e: t.e * n });
  return reduceRoots(r, ctx);
}
/** Expand c·Π p^e (all e ≥ 0) into one polynomial. */
function expand(c: Fraction, fs: Factor[]): Poly {
  let p = pConst(c);
  for (const t of fs) p = pMul(p, pPow(t.p, t.e));
  return p;
}
function frAdd(a: FR, b: FR, ctx: Ctx, sign = 1): FR {
  if (b.c.isZero()) return a;
  if (a.c.isZero()) return sign > 0 ? b : { ...b, c: b.c.neg() };
  const keys = new Set([...a.f.keys(), ...b.f.keys()]);
  const common: Factor[] = [], ra: Factor[] = [], rb: Factor[] = [];
  for (const k of keys) {
    const ta = a.f.get(k), tb = b.f.get(k), p = (ta ?? tb)!.p;
    const ea = ta?.e ?? 0, eb = tb?.e ?? 0, g = Math.min(ea, eb);
    if (g) common.push({ p, e: g });
    if (ea - g) ra.push({ p, e: ea - g });
    if (eb - g) rb.push({ p, e: eb - g });
  }
  const S = pAdd(expand(a.c, ra), expand(sign > 0 ? b.c : b.c.neg(), rb));
  let r = frFromPoly(S, ctx);
  if (r.c.isZero()) return r;
  for (const t of common) addFactor(r, t.p, t.e);
  r = cancel(r, ctx);
  return reduceRoots(r, ctx);
}
/** Divide numerator sum-factors by denominator factors while exact. */
function cancel(fr: FR, ctx: Ctx): FR {
  let r = frClone(fr);
  for (let changed = true, guard = 0; changed && guard < 50; guard++) {
    changed = false;
    for (const [kd, d] of r.f) {
      if (d.e >= 0) continue;
      for (const [kn, n] of r.f) {
        if (n.e <= 0 || kn === kd || n.p.size < 2) continue;
        const q = pDivExact(n.p, d.p);
        if (!q) continue;
        addFactor(r, n.p, -1);
        addFactor(r, d.p, 1);
        r = frMul(r, frFromPoly(q, ctx));
        changed = true;
        break;
      }
      if (changed) break;
    }
  }
  return r;
}

/** The single sum factor p of a root atom's base u = c·p (e.g. 1 − x² for √(1 − x²)), if any. */
function rootSum(at: Atom): { p: Poly; c: Fraction } | null {
  if (at.kind !== 'root' || !at.red || at.red.f.size !== 1) return null;
  const t = [...at.red.f.values()][0]!;
  return t.e === 1 && t.p.size > 1 ? { p: t.p, c: at.red.c } : null;
}

/**
 * Root atom R = u^{1/q}: R^q = u. Numerator powers e ≥ q are reduced (√u² → u); in the denominator a
 * sum base is absorbed into the root instead: √(1 − x²)·(1 − x²) → (1 − x²)^{3/2}.
 */
function reduceRoots(fr: FR, ctx: Ctx): FR {
  let r = fr;
  for (const at of ctx.atoms) {
    const rs = rootSum(at);
    if (!rs) continue;
    const t = r.f.get(pKey(rs.p));
    if (!t || t.e >= 0) continue;
    // p^k = (R^q / c)^k
    r = frClone(r);
    addFactor(r, rs.p, -t.e);
    addFactor(r, pVar(at.id), at.q! * t.e);
    let c = Fraction.ONE;
    for (let i = 0; i < -t.e; i++) c = c.mul(rs.c);
    r.c = r.c.mul(c);
  }
  for (const [, t] of r.f) {
    if (t.p.size !== 1) continue;
    const mono = lead(t.p);
    const ids = mono.m.map((e, i) => (e ? i : -1)).filter((i) => i >= 0);
    if (ids.length !== 1) continue;
    const at = ctx.atoms[ids[0]!]!;
    if (at.kind !== 'root' || !at.red || Math.abs(t.e) < at.q! || (t.e < 0 && rootSum(at))) continue;
    const k = Math.trunc(t.e / at.q!);
    r = frClone(r);
    addFactor(r, t.p, -k * at.q!);
    r = frMul(r, frPow(at.red, k, ctx));
  }
  return r;
}
/** R^j with j ≥ q inside a polynomial: replace R^q by u when u is a polynomial. */
function reducePolyRoots(P: Poly, ctx: Ctx): Poly {
  let out = P;
  for (const at of ctx.atoms) {
    if (at.kind !== 'root' || !at.red || [...at.red.f.values()].some((t) => t.e < 0)) continue;
    const q = at.q!, i = at.id;
    if (![...out.values()].some((t) => mexp(t.m, i) >= q)) continue;
    const u = expand(at.red.c, [...at.red.f.values()]);
    const r: Poly = new Map();
    for (const t of out.values()) {
      const e = mexp(t.m, i), k = Math.floor(e / q);
      const m = t.m.slice(); m[i] = e - k * q;
      let term: Poly = new Map([[mkey(m), { c: t.c, m }]]);
      if (k) term = pMul(term, pPow(u, k));
      for (const s of term.values()) pAddTerm(r, s.c, s.m);
    }
    out = r;
  }
  return out;
}

// ---------- E → FR ----------
function ratApprox(v: number, maxQ: number): [number, number] | null {
  if (!Number.isFinite(v)) return null;
  for (let q = 1; q <= maxQ; q++) { const p = Math.round(v * q); if (Math.abs(p / q - v) < 1e-12 * Math.max(1, Math.abs(v))) return [p, q]; }
  return null;
}
function atomFR(a: Atom): FR { const fr = frConst(Fraction.ONE); addFactor(fr, pVar(a.id), 1); return fr; }

/** Inner arguments (of sin, e^…) are simplified on their own so equal atoms get equal keys. */
function clean(e: E, v: string): E {
  try { const c = new Ctx(v); return frToE(toFR(simp(e), c), c); } catch { return simp(e); }
}

function toFR(e: E, ctx: Ctx): FR {
  const v = ctx.v;
  switch (e.k) {
    case 'num': {
      if (!Number.isFinite(e.v)) throw new RangeError('inf');
      const r = ratApprox(e.v, 1000);
      return frConst(r ? new Fraction(r[0], r[1]) : Fraction.parse(e.v));
    }
    case 'sym':
      if (e.n === v) return atomFR(ctx.atoms[0]!);
      return atomFR(ctx.atom(`c:${e.n}`, () => ({ kind: 'const', e })));
    case 'neg': { const r = toFR(e.a, ctx); return { ...r, c: r.c.neg() }; }
    case 'add': return frAdd(toFR(e.a, ctx), toFR(e.b, ctx), ctx);
    case 'sub': return frAdd(toFR(e.a, ctx), toFR(e.b, ctx), ctx, -1);
    case 'mul': return reduceRoots(cancel(frMul(toFR(e.a, ctx), toFR(e.b, ctx)), ctx), ctx);
    case 'div': return reduceRoots(cancel(frMul(toFR(e.a, ctx), frInv(toFR(e.b, ctx))), ctx), ctx);
    case 'log': return toFR(div(fn('ln', e.a), fn('ln', e.base)), ctx);
    case 'fn': {
      if (e.f === 'tan') return toFR(div(fn('sin', e.a), fn('cos', e.a)), ctx);
      if (e.f === 'cot') return toFR(div(fn('cos', e.a), fn('sin', e.a)), ctx);
      if (e.f === 'sqrt') return toFR(pow(e.a, div(num(1), num(2))), ctx);
      const arg = clean(e.a, v);
      const node = fn(e.f, arg);
      return atomFR(ctx.atom(`f:${toStr(node)}`, () => ({ kind: hasVar(arg, v) ? 'fn' : 'const', e: node, f: e.f, arg })));
    }
    case 'pow': {
      const vb = hasVar(e.a, v), ve = hasVar(e.b, v);
      if (!ve) {
        const r = ratApprox(evaluate(e.b, 0, v), 24);
        if (r && r[1] === 1) return frPow(toFR(e.a, ctx), r[0], ctx);
        if (r && vb) {
          const base = clean(e.a, v), q = r[1];
          const at = ctx.atom(`r:${q}:${toStr(base)}`, () => ({ kind: 'root', e: base, u: base, q }));
          if (!at.red) at.red = toFR(base, ctx);
          return reduceRoots(frPow(atomFR(at), r[0], ctx), ctx);
        }
        const node = pow(clean(e.a, v), clean(e.b, v));
        return atomFR(ctx.atom(`g:${toStr(node)}`, () => ({ kind: vb ? 'gen' : 'const', e: node })));
      }
      if (!vb) {
        // b^u with a constant base: atom b^w with u = ±w
        const b = simp(e.a);
        let u = clean(e.b, v), s = 1;
        if (u.k === 'neg') { u = u.a; s = -1; }
        const node = pow(b, u);
        const at = ctx.atom(`e:${toStr(node)}`, () => ({ kind: 'exp', e: node, b, u }));
        return s > 0 ? atomFR(at) : frInv(atomFR(at));
      }
      const node = pow(clean(e.a, v), clean(e.b, v));
      return atomFR(ctx.atom(`g:${toStr(node)}`, () => ({ kind: 'gen', e: node })));
    }
  }
}

// ---------- FR → E ----------
function ratE(c: Fraction): E { return c.isInt() ? num(Number(c.n)) : div(num(Number(c.n)), num(Number(c.d))); }

function atomPow(a: Atom, k: number): E {
  if (k === 1 && a.kind !== 'exp' && a.kind !== 'root') return a.e;
  switch (a.kind) {
    case 'exp': return k === 1 ? a.e : pow(a.b!, simp(mul(num(k), a.u!)));
    case 'root': {
      const g = Number(bgcd(BigInt(k), BigInt(a.q!)));
      const p = k / g, q = a.q! / g;
      if (q === 1) return p === 1 ? a.u! : pow(a.u!, num(p));
      if (p === 1 && q === 2) return fn('sqrt', a.u!);
      return pow(a.u!, div(num(p), num(q)));
    }
    default: return pow(a.e, num(k));
  }
}

/** Printing order inside a product: π-like constants, x, functions of x, exponentials, constant functions (ln 2). */
function rankAtom(a: Atom): number {
  switch (a.kind) {
    case 'const': return a.e.k === 'sym' ? 0 : 5;
    case 'x': return 1;
    case 'root': return 2;
    case 'fn': return 3;
    case 'exp': case 'gen': return 4;
  }
}

function monoE(m: number[], ctx: Ctx): E | null {
  const fs = m.map((e, i) => ({ e, a: ctx.atoms[i]! })).filter((t) => t.e > 0).sort((s, t) => rankAtom(s.a) - rankAtom(t.a) || s.a.id - t.a.id);
  if (!fs.length) return null;
  return fs.map((t) => atomPow(t.a, t.e)).reduce((s, f) => mul(s, f));
}

function polyE(p: Poly, ctx: Ctx): E {
  let ts = terms(p);
  // 1 − 5x² rather than −5x² + 1: positive terms first when the leading one is negative
  if (ts[0]!.c.sign < 0 && ts.some((t) => t.c.sign > 0)) ts = [...ts.filter((t) => t.c.sign > 0), ...ts.filter((t) => t.c.sign < 0)];
  let out: E | null = null;
  for (const t of ts) {
    const a = t.c.abs(), m = monoE(t.m, ctx);
    let body: E;
    if (!m) body = ratE(a);
    else if (a.isOne()) body = m;
    else if (a.isInt()) body = mul(num(Number(a.n)), m);
    else body = div(a.n === 1n ? m : mul(num(Number(a.n)), m), num(Number(a.d)));
    out = out === null ? (t.c.sign < 0 ? neg(body) : body) : t.c.sign < 0 ? sub(out, body) : add(out, body);
  }
  return out ?? num(0);
}

const singleVar = (p: Poly): number => {
  if (p.size !== 1) return -1;
  const m = lead(p).m, ids = m.map((e, i) => (e ? i : -1)).filter((i) => i >= 0);
  return ids.length === 1 && m[ids[0]!] === 1 ? ids[0]! : -1;
};

function frToE(fr: FR, ctx: Ctx): E {
  if (fr.c.isZero()) return num(0);
  type Item = { atom?: Atom; p: Poly; e: number };
  const items: Item[] = [...fr.f.values()].map((t) => { const i = singleVar(t.p); return { atom: i >= 0 ? ctx.atoms[i] : undefined, p: t.p, e: t.e }; });
  const extra: { e: E; rank: number }[] = [];
  // sin/cos pairs with opposite exponents → tg / ctg
  for (const s of items) {
    if (!s.atom || s.atom.f !== 'sin' || !s.e) continue;
    const c = items.find((t) => t.atom?.f === 'cos' && t.e && toStr(t.atom.arg!) === toStr(s.atom!.arg!));
    if (!c || Math.sign(c.e) === Math.sign(s.e)) continue;
    const k = Math.min(Math.abs(s.e), Math.abs(c.e));
    const f = s.e > 0 ? 'tan' : 'cot';
    extra.push({ e: k === 1 ? fn(f, s.atom.arg!) : pow(fn(f, s.atom.arg!), num(k)), rank: 3 });
    s.e -= Math.sign(s.e) * k; c.e -= Math.sign(c.e) * k;
  }
  const live = items.filter((t) => t.e);
  const isExpLike = (t: Item) => t.atom && (t.atom.kind === 'exp' || t.atom.kind === 'gen');
  // exponentials always stay in the numerator: e^{-x²}
  const front: { e: E; rank: number }[] = [...extra];
  const numMonos: Item[] = [], denMonos: Item[] = [], numSums: Item[] = [], denSums: Item[] = [];
  for (const t of live) {
    if (isExpLike(t)) front.push({ e: atomPow(t.atom!, t.e), rank: rankAtom(t.atom!) });
    else if (t.atom) (t.e > 0 ? numMonos : denMonos).push(t);
    else (t.e > 0 ? numSums : denSums).push(t);
  }
  let c = fr.c;
  const sign = c.sign;
  c = c.abs();
  const parts: { e: E; rank: number }[] = [...front];
  const single = numSums.length === 1 && numSums[0]!.e === 1 ? numSums[0]! : null;
  if (single) {
    // distribute the coefficient (with its sign) and x, sin x, … into the only sum: (1 − 5x²), e^{2x}(−5cos 3x − 12 sin 3x)
    let P = pScale(single.p, new Fraction(BigInt(sign) * c.n));
    for (const t of numMonos) P = pMul(P, pPow(t.p, t.e));
    c = new Fraction(1n, c.d);
    parts.push({ e: polyE(P, ctx), rank: 9 });
  } else {
    for (const t of numMonos) parts.push({ e: atomPow(t.atom!, t.e), rank: rankAtom(t.atom!) });
    numSums.forEach((t, i) => {
      let p = t.p;
      if (i === 0 && sign < 0 && t.e === 1) p = pScale(p, new Fraction(-1));
      parts.push({ e: t.e === 1 ? polyE(p, ctx) : pow(polyE(p, ctx), num(t.e)), rank: 9 });
    });
  }
  const absorbed = single !== null || (sign < 0 && numSums.some((t, i) => i === 0 && t.e === 1));
  parts.sort((s, t) => s.rank - t.rank);
  let top: E | null = parts.length ? parts.map((p) => p.e).reduce((s, f) => mul(s, f)) : null;
  if (c.n !== 1n || !top) top = top ? mul(num(Number(c.n)), top) : num(Number(c.n));
  const den: E[] = [];
  if (c.d !== 1n) den.push(num(Number(c.d)));
  for (const t of denMonos.sort((s, u) => rankAtom(s.atom!) - rankAtom(u.atom!))) den.push(atomPow(t.atom!, -t.e));
  for (const t of denSums) den.push(t.e === -1 ? polyE(t.p, ctx) : pow(polyE(t.p, ctx), num(-t.e)));
  let out: E = den.length ? div(top, den.reduce((s, f) => mul(s, f))) : top;
  if (sign < 0 && !absorbed) out = neg(out);
  return out;
}

// ---------- public ----------
const PTS = [-2.31, -1.13, -0.37, 0.29, 0.83, 1.37, 2.61, 3.9, 0.07, 5.3];

function agrees(a: E, b: E, v: string): boolean {
  let n = 0;
  for (const x of PTS) {
    const ya = evaluate(a, x, v), yb = evaluate(b, x, v);
    if (!Number.isFinite(ya)) continue;
    if (!Number.isFinite(yb)) return false;
    if (Math.abs(ya - yb) > 1e-7 * Math.max(1, Math.abs(ya))) return false;
    n++;
  }
  return n >= 2;
}

/** Simplified form of e (or e itself when simplification does not help or cannot be verified). */
export function simplifyFinal(e: E, v = 'x'): E {
  if (!hasVar(e, v) || e.k === 'num' || e.k === 'sym') return e;
  try {
    const ctx = new Ctx(v);
    const r = frToE(toFR(e, ctx), ctx);
    if (isNum(r, 0) && !agrees(e, num(0), v)) return e;
    if (size(r) >= size(e)) return e;
    return agrees(e, r, v) ? r : e;
  } catch {
    return e;
  }
}

export const _internal = { E_ };
