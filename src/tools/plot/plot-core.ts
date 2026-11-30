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

/** Sample y = f(x) into polylines, split at non-finite values and at discontinuities. */
export function sample(f: F1, x0: number, x1: number, n: number, viewH: number): [number, number][][] {
  const segs: [number, number][][] = [];
  let cur: [number, number][] = [];
  let px = NaN, py = NaN;
  const big = viewH * 0.4;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = f(x);
    if (!Number.isFinite(y)) { if (cur.length) segs.push(cur); cur = []; px = NaN; continue; }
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
  return roots.sort((p, q) => p - q);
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
