/** Exact rational numbers on bigint. Always normalised: d > 0, gcd(n, d) = 1. */

const babs = (x: bigint) => (x < 0n ? -x : x);
function gcd(a: bigint, b: bigint): bigint {
  a = babs(a); b = babs(b);
  while (b) { [a, b] = [b, a % b]; }
  return a;
}

export class Fraction {
  readonly n: bigint;
  readonly d: bigint;

  constructor(n: bigint | number, d: bigint | number = 1n) {
    let N = BigInt(n), D = BigInt(d);
    if (D === 0n) throw new RangeError('division by zero');
    if (D < 0n) { N = -N; D = -D; }
    const g = gcd(N, D) || 1n;
    this.n = N / g; this.d = D / g;
  }

  static readonly ZERO = new Fraction(0n);
  static readonly ONE = new Fraction(1n);

  /** Parse "3", "-3/7", "0.25", "-1.5e2", "2,5". Throws on garbage. */
  static parse(s: string | number | bigint | Fraction): Fraction {
    if (s instanceof Fraction) return s;
    if (typeof s === 'bigint') return new Fraction(s);
    if (typeof s === 'number') {
      if (!Number.isFinite(s)) throw new RangeError('not finite');
      if (Number.isInteger(s)) return new Fraction(BigInt(s));
      return Fraction.parse(String(s));
    }
    const t = s.trim().replace(',', '.').replace(/[−–]/g, '-');
    const fr = /^([+-]?\d+)\s*\/\s*([+-]?\d+)$/.exec(t);
    if (fr) return new Fraction(BigInt(fr[1]!), BigInt(fr[2]!));
    const dec = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(t);
    if (!dec || (!dec[2] && !dec[3])) throw new SyntaxError(`not a number: ${s}`);
    const sign = dec[1] === '-' ? -1n : 1n;
    const frac = dec[3] ?? '';
    let n = BigInt((dec[2] || '0') + frac) * sign;
    let d = 10n ** BigInt(frac.length);
    const e = dec[4] ? parseInt(dec[4], 10) : 0;
    if (Math.abs(e) > 1000) throw new RangeError('exponent too large');
    if (e > 0) n *= 10n ** BigInt(e); else if (e < 0) d *= 10n ** BigInt(-e);
    return new Fraction(n, d);
  }

  add(o: Fraction) { return new Fraction(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o: Fraction) { return new Fraction(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o: Fraction) { return new Fraction(this.n * o.n, this.d * o.d); }
  div(o: Fraction) {
    if (o.n === 0n) throw new RangeError('division by zero');
    return new Fraction(this.n * o.d, this.d * o.n);
  }
  neg() { return new Fraction(-this.n, this.d); }
  inv() { return Fraction.ONE.div(this); }
  abs() { return this.n < 0n ? this.neg() : this; }
  get sign(): -1 | 0 | 1 { return this.n === 0n ? 0 : this.n < 0n ? -1 : 1; }
  isZero() { return this.n === 0n; }
  isOne() { return this.n === 1n && this.d === 1n; }
  isInt() { return this.d === 1n; }
  eq(o: Fraction) { return this.n === o.n && this.d === o.d; }
  cmp(o: Fraction) { const x = this.n * o.d - o.n * this.d; return x === 0n ? 0 : x < 0n ? -1 : 1; }
  toNumber() { return Number(this.n) / Number(this.d); }
  toString() { return this.d === 1n ? String(this.n) : `${this.n}/${this.d}`; }
  /** LaTeX: 3, -\frac{3}{7}. */
  toTex() {
    if (this.d === 1n) return String(this.n);
    return `${this.n < 0n ? '-' : ''}\\frac{${babs(this.n)}}{${this.d}}`;
  }
  /** LaTeX that is safe as a factor/term: negatives wrapped in parentheses. */
  toTexParen() { return this.n < 0n ? `\\left(${this.toTex()}\\right)` : this.toTex(); }
}

export const F = (x: string | number | bigint | Fraction) => Fraction.parse(x);
