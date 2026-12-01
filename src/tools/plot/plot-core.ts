/** Pure numeric helpers for the function plotter (no DOM). */

export type F1 = (x: number) => number;

/** "Nice" tick step (1, 2, 5 × 10^k) and tick values covering [min, max]. */
export function niceTicks(min: number, max: number, maxTicks = 8): { step: number; ticks: number[] } {
  if (!(max > min) || !Number.isFinite(min) || !Number.isFinite(max)) return { step: 1, ticks: [] };
  const raw = (max - min) / Math.max(1, maxTicks);
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  const step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  const ticks: number[] = [];
  const start = Math.ceil(min / step - 1e-9);
  for (let i = start; i * step <= max + step * 1e-9; i++) ticks.push(clean(i * step, step));
  return { step, ticks };
}

/** Remove float noise: 0.30000000000000004 → 0.3 relative to the step. */
export function clean(v: number, step: number): number {
  const d = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  const r = +v.toFixed(Math.min(15, d));
  return Object.is(r, -0) ? 0 : r;
}

export function formatTick(v: number, step: number): string {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e6 || a < 1e-4) return v.toExponential(Math.max(0, Math.min(6, -Math.floor(Math.log10(step)) + Math.floor(Math.log10(a)))));
  const d = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  return v.toFixed(d).replace('-', '−');
}

/**
 * Is there a discontinuity (pole or jump) between a and b?
 * Bisect towards the half with the larger change: for a continuous function
 * the change shrinks below `thresh`; at a jump or pole it does not.
 */
export function isJump(f: F1, a: number, b: number, fa: number, fb: number, thresh: number): boolean {
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) return true;
  for (let i = 0; i < 60; i++) {
    if (Math.abs(fb - fa) < thresh) return false;
    const m = (a + b) / 2, fm = f(m);
    if (!Number.isFinite(fm)) return true;
    if (Math.abs(fm - fa) > Math.abs(fb - fm)) { b = m; fb = fm; } else { a = m; fa = fm; }
    if (b - a <= 1e-13 * Math.max(1, Math.abs(a))) break;
  }
  return Math.abs(fb - fa) >= thresh;
}

/**
 * Real power b^p: odd roots of negative numbers are real, (−8)^(1/3) = −2, (−32)^(3/5) = −8.
 * p is matched to a fraction m/q (q ≤ 99); for odd q the result is (−1)^m·|b|^p, for even q it is NaN.
 */
export function realPow(b: number, p: number): number {
  if (b >= 0 || Number.isInteger(p) || !Number.isFinite(p)) return Math.pow(b, p);
  for (let q = 1; q <= 99; q++) {
    const m = Math.round(p * q);
    if (Math.abs(m / q - p) < 1e-12) return q % 2 === 1 ? (m % 2 === 0 ? 1 : -1) * Math.pow(-b, p) : NaN;
  }
  return NaN;
}

/** Real n-th root: root(−8, 3) = −2; even roots of negatives are NaN. */
export function realRoot(x: number, n: number): number {
  if (!Number.isInteger(n) || n === 0) return NaN;
  if (x >= 0) return Math.pow(x, 1 / n);
  return Math.abs(n) % 2 === 1 ? -Math.pow(-x, 1 / n) : NaN;
}

/**
 * Edge of the domain between a (f finite there when finiteAtA) and b: the point closest to the
 * undefined side where f is still finite (bisection, ~1e-15 relative).
 */
export function domainEdge(f: F1, a: number, b: number): number {
  // invariant: f(lo) finite, f(hi) not finite
  let lo = a, hi = b;
  for (let i = 0; i < 80; i++) {
    const m = (lo + hi) / 2;
    if (m === lo || m === hi) break;
    if (Number.isFinite(f(m))) lo = m; else hi = m;
  }
  return lo;
}

/** Sample y = f(x) into polylines, split at non-finite values and at discontinuities; domain edges are sampled exactly. */
export function sample(f: F1, x0: number, x1: number, n: number, viewH: number): [number, number][][] {
  const segs: [number, number][][] = [];
  let cur: [number, number][] = [];
  let px = NaN, py = NaN, lastX = NaN;
  const big = viewH * 0.4;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = f(x);
    if (!Number.isFinite(y)) {
      // finite → undefined: close the branch exactly at the domain edge (e.g. sqrt(4 − x²) at x = 2)
      if (cur.length && Number.isFinite(px) && Number.isNaN(y)) { const xe = domainEdge(f, px, x); const ye = f(xe); if (xe > px && Number.isFinite(ye)) cur.push([xe, ye]); }
      if (cur.length) segs.push(cur);
      cur = []; px = NaN; lastX = x; continue;
    }
    if (!cur.length && i > 0 && Number.isFinite(lastX) && Number.isNaN(f(lastX))) {
      // undefined → finite: start the branch at the domain edge
      const xe = domainEdge(f, x, lastX); const ye = f(xe);
      if (xe < x && Number.isFinite(ye)) { cur.push([xe, ye]); px = xe; py = ye; }
    }
    lastX = x;
    if (Number.isFinite(px) && Math.abs(y - py) > big && isJump(f, px, x, py, y, big)) {
      if (cur.length) segs.push(cur);
      cur = [];
    }
    cur.push([x, y]);
    px = x; py = y;
  }
  if (cur.length) segs.push(cur);
  return segs;
}

function bisect(f: F1, a: number, b: number, fa: number): number {
  for (let i = 0; i < 100; i++) {
    const m = (a + b) / 2, fm = f(m);
    if (fm === 0 || b - a < 1e-15 * Math.max(1, Math.abs(m))) return m;
    if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; } else b = m;
  }
  return (a + b) / 2;
}

function goldenMinAbs(f: F1, a: number, b: number): number {
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a), d = a + g * (b - a);
  for (let i = 0; i < 100; i++) {
    if (Math.abs(f(c)) < Math.abs(f(d))) b = d; else a = c;
    c = b - g * (b - a); d = a + g * (b - a);
  }
  return (a + b) / 2;
}

/** Roots of f in [a, b]: sign changes (excluding poles/jumps) and touching zeros. */
export function findRoots(f: F1, a: number, b: number, n = 1000): number[] {
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i <= n; i++) { const x = a + ((b - a) * i) / n; xs.push(x); ys.push(f(x)); }
  const finite = ys.filter(Number.isFinite).map(Math.abs);
  const scale = finite.length ? Math.max(1e-300, finite.sort((p, q) => p - q)[Math.floor(finite.length / 2)]!) : 1;
  const roots: number[] = [];
  const tol = (b - a) * 1e-7;
  const pushRoot = (r: number) => { if (!roots.some((q) => Math.abs(q - r) < Math.max(tol, 1e-12))) roots.push(r); };
  for (let i = 0; i < n; i++) {
    const y0 = ys[i]!, y1 = ys[i + 1]!;
    if (!Number.isFinite(y0) || !Number.isFinite(y1)) continue;
    if (y0 === 0) { pushRoot(xs[i]!); continue; }
    if (Math.sign(y0) !== Math.sign(y1) && y1 !== 0) {
      const r = bisect(f, xs[i]!, xs[i + 1]!, y0);
      // a pole also changes sign: reject when |f| does not get small, or when it's a jump
      const fr = Math.abs(f(r));
      if (fr <= 1e-6 * scale + 1e-12) pushRoot(r);
    }
    // touching zero (local minimum of |f| without sign change)
    if (i > 0) {
      const ym = ys[i - 1]!;
      if (Number.isFinite(ym) && Math.abs(y0) < Math.abs(ym) && Math.abs(y0) <= Math.abs(y1) && Math.sign(ym) === Math.sign(y0) && Math.sign(y0) === Math.sign(y1)) {
        const r = goldenMinAbs(f, xs[i - 1]!, xs[i + 1]!);
        if (Math.abs(f(r)) < 1e-10 * Math.max(1, scale)) pushRoot(r);
      }
    }
  }
  if (Number.isFinite(ys[n]!) && ys[n] === 0) pushRoot(xs[n]!);
  // zeros at the edges of the domain (sqrt(4 − x²) at ±2): f is defined on one side only
  for (let i = 0; i < n; i++) {
    const y0 = ys[i]!, y1 = ys[i + 1]!;
    const f0 = Number.isFinite(y0), f1 = Number.isFinite(y1);
    if (f0 === f1 || (f0 ? !Number.isNaN(y1) : !Number.isNaN(y0))) continue;
    const xe = f0 ? domainEdge(f, xs[i]!, xs[i + 1]!) : domainEdge(f, xs[i + 1]!, xs[i]!);
    const ye = f(xe);
    if (Number.isFinite(ye) && Math.abs(ye) <= 1e-6 * Math.max(1, scale)) pushRoot(snap(xe));
  }
  return roots.sort((p, q) => p - q);
}

/** Snap to a nearby "round" value (6 significant digits) when the difference is float noise. */
function snap(x: number): number {
  const r = +x.toPrecision(10);
  return Math.abs(r - x) < 1e-9 * Math.max(1, Math.abs(x)) ? r : x;
}

/** Bounding box of a parametric curve with a margin, the view then gets equal units on both axes. */
export function fitBox(pts: [number, number][], margin = 0.08): [number, number, number, number] | null {
  const ok = pts.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 1e6 && Math.abs(y) <= 1e6);
  if (!ok.length) return null;
  /** Full range, or the 5–95 % range widened 1.5× when a few points near a pole (x = 4/cos t) stretch it 10× and more. */
  const span = (v: number[]): [number, number] => {
    v.sort((p, q) => p - q);
    const lo = v[0]!, hi = v[v.length - 1]!;
    const a = v[Math.floor(v.length * 0.05)]!, b = v[Math.ceil(v.length * 0.95) - 1]!;
    if (v.length < 20 || hi - lo <= 10 * (b - a) || b - a <= 0) return [lo, hi];
    const c = (a + b) / 2, h = (b - a) * 0.75;
    return [Math.max(lo, c - h), Math.min(hi, c + h)];
  };
  const [x0, x1] = span(ok.map((p) => p[0])), [y0, y1] = span(ok.map((p) => p[1]));
  if (!(x1 >= x0) || !(y1 >= y0)) return null;
  const s = Math.max(x1 - x0, y1 - y0, 1e-6);
  const mx = Math.max((x1 - x0) * margin, s * margin * 0.5), my = Math.max((y1 - y0) * margin, s * margin * 0.5);
  return [x0 - mx, x1 + mx, y0 - my, y1 + my];
}

/** Equal units on both axes: widen the narrower span of [x0,x1]×[y0,y1] to the canvas aspect w:h. */
export function equalUnits(v: [number, number, number, number], w: number, h: number): [number, number, number, number] {
  const [x0, x1, y0, y1] = v;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const u = Math.max((x1 - x0) / w, (y1 - y0) / h);
  return [cx - (u * w) / 2, cx + (u * w) / 2, cy - (u * h) / 2, cy + (u * h) / 2];
}

/** Keep a centred label of width tw inside [pad, w − pad]. */
export function clampLabel(x: number, tw: number, w: number, pad = 2): number {
  return Math.min(Math.max(x, tw / 2 + pad), w - tw / 2 - pad);
}

/** Intersections of f and g in [a, b] as points (x, y). */
export function findIntersections(f: F1, g: F1, a: number, b: number, n = 1000): [number, number][] {
  return findRoots((x) => f(x) - g(x), a, b, n).map((x) => [x, f(x)] as [number, number]).filter(([, y]) => Number.isFinite(y));
}

/** Zoom the range [lo, hi] by factor k around the point c. */
export function zoomRange(lo: number, hi: number, c: number, k: number): [number, number] {
  return [c - (c - lo) * k, c + (hi - c) * k];
}

/** Round for display: 6 significant digits, tiny values → 0. */
export function fmt(v: number): string {
  if (Math.abs(v) < 1e-10) return '0';
  return String(+v.toPrecision(6)).replace('-', '−');
}
