<!--
  Function plotter on <canvas>: several y = f(x), parametric x(t), y(t), pan/zoom, trace, roots and intersections, PNG export.
  Real odd roots: x^(1/3), x^(3/5), cbrt(x), root(x, n), nthRoot(x, n) are defined for x < 0.
  Parametric curves are fitted to the view with equal units (unless `view` is given).
  Props:
    lang  'uk' | 'en'
    fns   preset functions, e.g. ['sin(x)', 'x^2 - 2']  (Ukrainian names tg, ctg, arctg, ln, lg, log_2(x) work)
    mode  'fn' | 'param'  (default 'fn')
    xt, yt, tmin, tmax  preset for parametric mode (default circle-like curve)
    view  [xmin, xmax, ymin, ymax]
  arcctg x takes values in (0, π) as in Ukrainian courses (mathjs acot would give (−π/2, π/2]).
-->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { niceTicks, formatTick, sample, findRoots, findIntersections, zoomRange, fmt, realPow, realRoot, fitBox, equalUnits, clampLabel, type F1 } from '../../tools/plot/plot-core';
  import { preprocess, friendlyError } from '../../tools/calculus/ast';
  import { toolUsed } from '../../lib/progress';

  let { lang, fns: fns0 = ['sin(x)', 'x^2/4 - 1'], mode: mode0 = 'fn', xt = 'cos(3t)', yt = 'sin(2t)', tmin = '0', tmax = '2pi', view = undefined }:
    { lang: 'uk' | 'en'; fns?: string[]; mode?: 'fn' | 'param'; xt?: string; yt?: string; tmin?: string; tmax?: string; view?: [number, number, number, number] } = $props();

  const T = {
    uk: {
      fn: 'Функції', param: 'Параметрична', add: 'Додати функцію', remove: 'Прибрати', zoomIn: 'Збільшити', zoomOut: 'Зменшити', reset: 'Скинути вигляд',
      roots: 'Нулі', inter: 'Перетини', none: 'у видимій області немає', bad: 'Помилка у виразі', loading: 'Завантаження…', mode: 'Режим',
      canvas: 'Графік функцій. Стрілки — зсув, + і − — масштаб, 0 — початковий вигляд.', trace: 'Точка', visible: 'видимо', of: 'і',
      hint: 'Перетягуйте графік, масштабуйте Ctrl + коліщатко, кнопками ± або двома пальцями. Наведіть або торкніться — побачите координати.',
      tRange: 'Межі t', tBad: 'межі t мають бути числами, наприклад 0 і 2pi.', show: 'Показати', png: 'Зберегти PNG', help: 'Як вводити',
      syntax: 'Множення — * або пропуск (2x, 3tg(t)), степінь — ^, модуль — |x| або abs(x). Функції: sin, cos, tg, ctg, arcsin, arccos, arctg, arcctg, sh, ch, ln, lg, log_2(x), sqrt(x), cbrt(x) — кубічний корінь, root(x, n) — корінь n-го степеня (для непарного n і x < 0 теж), e^x, pi. У параметричному режимі змінна — t.',
    },
    en: {
      fn: 'Functions', param: 'Parametric', add: 'Add function', remove: 'Remove', zoomIn: 'Zoom in', zoomOut: 'Zoom out', reset: 'Reset view',
      roots: 'Roots', inter: 'Intersections', none: 'none in view', bad: 'Error in expression', loading: 'Loading…', mode: 'Mode',
      canvas: 'Function plot. Arrows pan, + and − zoom, 0 resets.', trace: 'Point', visible: 'visible', of: 'and',
      hint: 'Drag to pan, zoom with Ctrl + wheel, the ± buttons or two fingers. Hover or tap to see coordinates.',
      tRange: 't range', tBad: 'the t range must be numbers, e.g. 0 and 2pi.', show: 'Show', png: 'Save PNG', help: 'How to type',
      syntax: 'Multiply with * or a space (2x, 3tan(t)), power ^, absolute value |x| or abs(x). Functions: sin, cos, tan/tg, cot/ctg, arcsin, arccos, arctan/arctg, arccot/arcctg, sinh/sh, cosh/ch, ln, lg, log_2(x), sqrt(x), cbrt(x) for the cube root, root(x, n) for the n-th root (also for odd n and x < 0), e^x, pi. In parametric mode the variable is t.',
    },
  }[lang];

  const PALETTE = 6;
  interface Row { src: string; err: string; f: F1 | null; on: boolean; c: number }
  let rows = $state<Row[]>(fns0.slice(0, 8).map((src, i) => ({ src, err: '', f: null, on: true, c: i % PALETTE })));
  let mode = $state<'fn' | 'param'>(mode0);
  let px = $state({ xt, yt, tmin, tmax, err: '' });
  let fx: F1 | null = null, fy: F1 | null = null;

  let canvas: HTMLCanvasElement;
  let wrap: HTMLDivElement;
  let W = 600, H = 400, dpr = 1;
  let vx0 = -10, vx1 = 10, vy0 = -7, vy1 = 7;
  let trace = $state<{ x: number; y: number; c: number; name: string } | null>(null);
  let rootsOut = $state<{ label: string; c: number; pts: string[] }[]>([]);
  let ready = $state(false);
  let math: typeof import('mathjs') | null = null;
  let ro: ResizeObserver | null = null;
  let mo: MutationObserver | null = null;
  let rootTimer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;
  const uid = `pl${Math.random().toString(36).slice(2, 7)}`;

  /** ^ → real power, nthRoot/root/cbrt → real roots, so odd roots of negative x are drawn. */
  function realify(node: import('mathjs').MathNode): import('mathjs').MathNode {
    const m = math!;
    const tr = (n: import('mathjs').MathNode): import('mathjs').MathNode => {
      const kids = () => ((n as unknown as { args: import('mathjs').MathNode[] }).args).map((a) => a.transform(tr));
      if ((n as { isOperatorNode?: boolean }).isOperatorNode && (n as unknown as { fn: string }).fn === 'pow') return new m.FunctionNode(new m.SymbolNode('rpow_'), kids());
      if ((n as { isFunctionNode?: boolean }).isFunctionNode) {
        const name = (n as unknown as { fn: { name?: string } }).fn.name;
        if (name === 'nthRoot' || name === 'root') return new m.FunctionNode(new m.SymbolNode('rroot_'), kids());
        if (name === 'cbrt') return new m.FunctionNode(new m.SymbolNode('rcbrt_'), kids());
      }
      return n;
    };
    return node.transform(tr);
  }

  function compile(src: string, v: 'x' | 't'): F1 {
    const code = realify(math!.parse(preprocess(src))).compile();
    const scope: Record<string, unknown> = {
      ln: Math.log, acot: (x: number) => Math.PI / 2 - Math.atan(x), logb: (b: number, x: number) => Math.log(x) / Math.log(b), [v]: 0,
      rpow_: (b: number, p: number) => (typeof b === 'number' && typeof p === 'number' ? realPow(b, p) : NaN),
      rroot_: (x: number, n = 2) => realRoot(x, n), rcbrt_: (x: number) => Math.cbrt(x),
    };
    code.evaluate(scope); // throws on unknown symbols
    return (x: number) => {
      scope[v] = x;
      try { const r = code.evaluate(scope); return typeof r === 'number' ? r : NaN; } catch { return NaN; }
    };
  }

  function recompile(user = false) {
    if (!math) return;
    let ok = false;
    for (const r of rows) {
      if (!r.src.trim()) { r.f = null; r.err = ''; continue; }
      try { r.f = compile(r.src, 'x'); r.err = ''; ok = true; } catch (e) { r.f = null; r.err = `${T.bad}: ${friendlyError(e, r.src, lang, 'x')}`; }
    }
    try {
      fx = compile(px.xt, 't'); fy = compile(px.yt, 't'); px.err = '';
      evalT(px.tmin); evalT(px.tmax);
      if (mode === 'param') ok = true;
    } catch (e) { fx = fy = null; px.err = `${T.bad}: ${paramError(e)}`; }
    if (user && ok && dirty) { toolUsed(); dirty = false; }
    if (refit && mode === 'param') { refit = false; resetView(); return; }
    draw(); scheduleRoots();
  }
  /** Never a raw (English) mathjs message: say which field is wrong and why, in the page language. */
  function paramError(e: unknown): string {
    for (const [name, src] of [['x(t)', px.xt], ['y(t)', px.yt]] as const) {
      try { compile(src, 't'); } catch (x) { return `${name}: ${friendlyError(x, src, lang, 't')}`; }
    }
    void e;
    return T.tBad;
  }
  let refit = mode0 === 'param';
  function evalT(s: string): number {
    const v = math!.evaluate(preprocess(s));
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('t');
    return v;
  }

  // ---------- view ----------
  function paramPoints(n = 1500): [number, number][] {
    if (!fx || !fy) return [];
    try {
      const t0 = evalT(px.tmin), t1 = evalT(px.tmax);
      return Array.from({ length: n + 1 }, (_, i) => { const t = t0 + ((t1 - t0) * i) / n; return [fx!(t), fy!(t)] as [number, number]; });
    } catch { return []; }
  }

  function resetView(fit = true) {
    if (view) { [vx0, vx1, vy0, vy1] = view; }
    else { vx0 = -10; vx1 = 10; const h = (10 * H) / W; vy0 = -h; vy1 = h; }
    if (mode === 'param') {
      // fit the curve, then equal units on both axes (circles stay circles)
      const box = !view && fit ? fitBox(paramPoints()) : null;
      [vx0, vx1, vy0, vy1] = equalUnits(box ?? [vx0, vx1, vy0, vy1], W, H);
    }
    trace = null; draw(); scheduleRoots();
  }
  const sy = (y: number) => H - ((y - vy0) / (vy1 - vy0)) * H;
  const wx = (p: number) => vx0 + (p / W) * (vx1 - vx0);
  const wy = (p: number) => vy0 + ((H - p) / H) * (vy1 - vy0);

  function zoom(k: number, cx = (vx0 + vx1) / 2, cy = (vy0 + vy1) / 2) {
    const nx = zoomRange(vx0, vx1, cx, k), ny = zoomRange(vy0, vy1, cy, k);
    if (nx[1] - nx[0] < 1e-9 || nx[1] - nx[0] > 1e9) return;
    [vx0, vx1] = nx; [vy0, vy1] = ny;
    draw(); scheduleRoots();
  }
  function pan(dx: number, dy: number) { vx0 += dx; vx1 += dx; vy0 += dy; vy1 += dy; draw(); scheduleRoots(); }

  // ---------- drawing ----------
  function css(name: string) { return getComputedStyle(wrap).getPropertyValue(name).trim() || '#888'; }
  interface Colors { bg: string; fg: string; muted: string; line: string; curve: (c: number) => string }
  const LIGHT = ['#8a5300', '#0b5cad', '#b3261e', '#1d7a3a', '#6a3fb5', '#00756a'];
  const themeColors = (): Colors => ({ bg: css('--bg2'), fg: css('--fg'), muted: css('--muted'), line: css('--line'), curve: (c) => css(`--c${c}`) });

  function draw() {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render(ctx, W, H, themeColors(), false);
  }

  /** Grid, axes with labels, curves (and the trace point on screen, a legend in the export). */
  function render(ctx: CanvasRenderingContext2D, w: number, h: number, col: Colors, exporting: boolean) {
    const X = (x: number) => ((x - vx0) / (vx1 - vx0)) * w;
    const Y = (y: number) => h - ((y - vy0) / (vy1 - vy0)) * h;
    ctx.fillStyle = col.bg; ctx.fillRect(0, 0, w, h);
    const tx = niceTicks(vx0, vx1, Math.max(3, Math.floor(w / 80)));
    const ty = niceTicks(vy0, vy1, Math.max(3, Math.floor(h / 60)));
    // grid
    ctx.strokeStyle = col.line; ctx.lineWidth = 1; ctx.beginPath();
    for (const t of tx.ticks) { const p = Math.round(X(t)) + 0.5; ctx.moveTo(p, 0); ctx.lineTo(p, h); }
    for (const t of ty.ticks) { const p = Math.round(Y(t)) + 0.5; ctx.moveTo(0, p); ctx.lineTo(w, p); }
    ctx.stroke();
    // axes
    const ax = Math.min(Math.max(Y(0), 0), h), ay = Math.min(Math.max(X(0), 0), w);
    ctx.strokeStyle = col.muted; ctx.lineWidth = 1.3; ctx.beginPath();
    ctx.moveTo(0, Math.round(ax) + 0.5); ctx.lineTo(w, Math.round(ax) + 0.5);
    ctx.moveTo(Math.round(ay) + 0.5, 0); ctx.lineTo(Math.round(ay) + 0.5, h);
    ctx.stroke();
    // labels, kept inside the canvas
    ctx.fillStyle = col.muted; ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const ly = ax > h - 18 ? h - 16 : ax + 3;
    for (const t of tx.ticks) {
      if (t === 0) continue;
      const s = formatTick(t, tx.step), tw = ctx.measureText(s).width;
      ctx.fillText(s, clampLabel(X(t), tw, w), ly);
    }
    ctx.textAlign = ay > w - 40 ? 'right' : 'left'; ctx.textBaseline = 'middle';
    const lx = ay > w - 40 ? w - 4 : ay + 4;
    for (const t of ty.ticks) if (t !== 0) ctx.fillText(formatTick(t, ty.step), lx, Math.min(Math.max(Y(t), 8), h - 8));
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    if (X(0) > 0 && X(0) < w && Y(0) > 0 && Y(0) < h) ctx.fillText('0', X(0) + 4, Y(0) + 3);
    ctx.fillStyle = col.fg;
    ctx.fillText('x', w - 12, ax > h - 18 ? h - 32 : ax + 16 > h - 14 ? ax - 16 : ax + 16);
    ctx.fillText('y', ay > w - 40 ? w - 24 : ay + 8, 4);

    // curves
    ctx.lineWidth = 2; ctx.lineJoin = 'round';
    const clampY = (p: number) => Math.max(-h * 4, Math.min(h * 5, p));
    const stroke = (segs: [number, number][][], color: string) => {
      ctx.strokeStyle = color; ctx.beginPath();
      for (const s of segs) s.forEach(([x, y], i) => { const PX = X(x), PY = clampY(Y(y)); if (i) ctx.lineTo(PX, PY); else ctx.moveTo(PX, PY); });
      ctx.stroke();
    };
    const legend: { c: number; text: string }[] = [];
    if (mode === 'fn') {
      rows.forEach((r, i) => {
        if (!r.on || !r.f) return;
        stroke(sample(r.f, vx0, vx1, Math.ceil(w * 1.5), vy1 - vy0), col.curve(r.c));
        legend.push({ c: r.c, text: `f${sub(i + 1)}(x) = ${r.src}` });
      });
    } else if (fx && fy) {
      try {
        const t0 = evalT(px.tmin), t1 = evalT(px.tmax), n = 3000;
        const segs: [number, number][][] = []; let cur: [number, number][] = [];
        const diag = Math.hypot(vx1 - vx0, vy1 - vy0);
        let prev: [number, number] | null = null;
        for (let i = 0; i <= n; i++) {
          const t = t0 + ((t1 - t0) * i) / n, x = fx(t), y = fy(t);
          if (!Number.isFinite(x) || !Number.isFinite(y)) { if (cur.length) segs.push(cur); cur = []; prev = null; continue; }
          if (prev && Math.hypot(x - prev[0], y - prev[1]) > diag * 0.5) { segs.push(cur); cur = []; }
          cur.push([x, y]); prev = [x, y];
        }
        if (cur.length) segs.push(cur);
        stroke(segs, col.curve(0));
        legend.push({ c: 0, text: `x(t) = ${px.xt},  y(t) = ${px.yt},  t ∈ [${px.tmin}; ${px.tmax}]` });
      } catch { /* bad t range shown in UI */ }
    }
    if (exporting && legend.length) {
      ctx.font = '13px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      const lw = Math.min(w - 16, Math.max(...legend.map((l) => ctx.measureText(l.text).width)) + 34), lh = 20 * legend.length + 8;
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(8, 8, lw, lh);
      ctx.strokeStyle = col.line; ctx.lineWidth = 1; ctx.strokeRect(8.5, 8.5, lw, lh);
      legend.forEach((l, i) => {
        const y = 22 + 20 * i;
        ctx.strokeStyle = col.curve(l.c); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(14, y); ctx.lineTo(32, y); ctx.stroke();
        ctx.fillStyle = col.fg; ctx.fillText(l.text, 38, y);
      });
    }
    // trace point (screen only)
    if (trace && !exporting) {
      const PX = X(trace.x), PY = Y(trace.y);
      if (PX >= -5 && PX <= w + 5 && PY >= -5 && PY <= h + 5) {
        ctx.fillStyle = col.curve(trace.c); ctx.beginPath(); ctx.arc(PX, PY, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = col.bg; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
  }

  /** PNG for a report: 2× resolution, white background, light-theme colours, legend. */
  function exportPng() {
    const k = 2, c = document.createElement('canvas');
    c.width = W * k; c.height = H * k;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    render(ctx, W, H, { bg: '#ffffff', fg: '#000000', muted: '#444444', line: '#e2e2e2', curve: (i) => LIGHT[i % LIGHT.length]! }, true);
    c.toBlob((b) => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = mode === 'param' ? 'curve.png' : 'graph.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toolUsed();
    }, 'image/png');
  }

  // ---------- roots ----------
  function scheduleRoots() {
    clearTimeout(rootTimer);
    rootTimer = setTimeout(computeRoots, 180);
  }
  function computeRoots() {
    if (mode !== 'fn') { rootsOut = []; return; }
    const out: { label: string; c: number; pts: string[] }[] = [];
    const live = rows.map((r, i) => ({ r, i })).filter(({ r }) => r.on && r.f);
    for (const { r, i } of live) {
      const xs = findRoots(r.f!, vx0, vx1, 1500);
      out.push({ label: `${T.roots} f${sub(i + 1)}`, c: r.c, pts: xs.slice(0, 12).map((x) => `x ≈ ${fmt(x)}`) });
    }
    for (let a = 0; a < live.length; a++) for (let b = a + 1; b < live.length; b++) {
      const A = live[a]!, B = live[b]!;
      const pts = findIntersections(A.r.f!, B.r.f!, vx0, vx1, 1500).filter(([, y]) => y >= vy0 - (vy1 - vy0) && y <= vy1 + (vy1 - vy0));
      out.push({ label: `${T.inter} f${sub(A.i + 1)} ${T.of} f${sub(B.i + 1)}`, c: A.r.c, pts: pts.slice(0, 12).map(([x, y]) => `(${fmt(x)}; ${fmt(y)})`) });
    }
    rootsOut = out;
  }
  const sub = (n: number) => String(n).split('').map((d) => '₀₁₂₃₄₅₆₇₈₉'[+d]).join('');

  // ---------- pointer ----------
  const pointers = new Map<number, { x: number; y: number }>();
  let dragged = false;
  let pinchDist = 0;

  function local(e: PointerEvent | WheelEvent) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  function updateTrace(p: { x: number; y: number }) {
    const x = wx(p.x);
    let best: { x: number; y: number; c: number; name: string } | null = null, bd = Infinity;
    if (mode === 'fn') {
      rows.forEach((r, i) => {
        if (!r.on || !r.f) return;
        const y = r.f(x);
        if (!Number.isFinite(y)) return;
        const d = Math.abs(sy(y) - p.y);
        if (d < bd) { bd = d; best = { x, y, c: r.c, name: `f${sub(i + 1)}` }; }
      });
    }
    trace = best; draw();
  }

  function onDown(e: PointerEvent) {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    dragged = false;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchDist = Math.hypot(a!.x - b!.x, a!.y - b!.y); }
  }
  function onMove(e: PointerEvent) {
    const p = local(e);
    const prev = pointers.get(e.pointerId);
    if (!prev) { if (e.pointerType === 'mouse') updateTrace(p); return; }
    if (pointers.size === 1) {
      const dx = p.x - prev.x, dy = p.y - prev.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) dragged = true;
      if (dragged) { const kx = (vx1 - vx0) / W, ky = (vy1 - vy0) / H; vx0 -= dx * kx; vx1 -= dx * kx; vy0 += dy * ky; vy1 += dy * ky; draw(); }
      pointers.set(e.pointerId, p);
      if (dragged) return;
    } else if (pointers.size === 2) {
      pointers.set(e.pointerId, p);
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (pinchDist > 0 && d > 0) { const m = { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 }; zoom(pinchDist / d, wx(m.x), wy(m.y)); }
      pinchDist = d; dragged = true;
    }
  }
  function onUp(e: PointerEvent) {
    const p = local(e);
    pointers.delete(e.pointerId);
    if (!dragged) updateTrace(p);
    else scheduleRoots();
    if (pointers.size < 2) pinchDist = 0;
  }
  function onWheel(e: WheelEvent) {
    // Plain wheel scrolls the page; Ctrl/⌘ + wheel (or trackpad pinch, which sets ctrlKey) zooms.
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const p = local(e);
    zoom(Math.exp(Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 100) * 0.0025), wx(p.x), wy(p.y));
  }
  function onKey(e: KeyboardEvent) {
    const kx = (vx1 - vx0) * 0.1, ky = (vy1 - vy0) * 0.1;
    const map: Record<string, () => void> = {
      ArrowLeft: () => pan(-kx, 0), ArrowRight: () => pan(kx, 0), ArrowUp: () => pan(0, ky), ArrowDown: () => pan(0, -ky),
      '+': () => zoom(0.8), '=': () => zoom(0.8), '-': () => zoom(1.25), '_': () => zoom(1.25), '0': () => resetView(),
    };
    const f = map[e.key];
    if (f) { e.preventDefault(); f(); }
  }

  function resize() {
    if (!wrap || !canvas) return;
    const w = Math.max(240, Math.floor(wrap.clientWidth));
    const h = Math.round(Math.min(Math.max(w * 0.7, 260), 520));
    if (w === W && h === H) return;
    const first = !ready;
    // keep the x range, adapt the y range to the new aspect
    const cy = (vy0 + vy1) / 2, hy = ((vx1 - vx0) * h) / w / 2;
    W = w; H = h; dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    if (!first && !view) { vy0 = cy - hy; vy1 = cy + hy; }
    draw();
  }

  onMount(async () => {
    resize();
    resetView();
    ro = new ResizeObserver(() => resize());
    ro.observe(wrap);
    mo = new MutationObserver(() => draw());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    canvas.addEventListener('wheel', onWheel, { passive: false });
    math = await import('mathjs');
    ready = true;
    recompile();
  });
  onDestroy(() => { ro?.disconnect(); mo?.disconnect(); clearTimeout(rootTimer); canvas?.removeEventListener('wheel', onWheel); });

  let editTimer: ReturnType<typeof setTimeout> | undefined;
  function edited() { dirty = true; if (mode === 'param') refit = true; clearTimeout(editTimer); editTimer = setTimeout(() => recompile(true), 250); }
  function addRow() {
    const used = new Set(rows.map((r) => r.c));
    const c = [...Array(PALETTE).keys()].find((k) => !used.has(k)) ?? rows.length % PALETTE;
    rows.push({ src: '', err: '', f: null, on: true, c });
    setTimeout(() => (document.getElementById(`${uid}-f${rows.length - 1}`) as HTMLInputElement | null)?.focus(), 0);
  }
  function removeRow(i: number) { rows.splice(i, 1); trace = null; recompile(); }
</script>

<div class="plot" bind:this={wrap}>
  <div class="row top">
    <div class="seg" role="radiogroup" aria-label={T.mode}>
      <button type="button" role="radio" aria-checked={mode === 'fn'} class:on={mode === 'fn'} onclick={() => { mode = 'fn'; trace = null; recompile(); resetView(); }}>y = f(x)</button>
      <button type="button" role="radio" aria-checked={mode === 'param'} class:on={mode === 'param'} onclick={() => { mode = 'param'; trace = null; refit = true; recompile(); }}>{T.param}</button>
    </div>
    <span class="grow"></span>
    <button type="button" aria-label={T.zoomIn} title={T.zoomIn} onclick={() => zoom(0.8)}>+</button>
    <button type="button" aria-label={T.zoomOut} title={T.zoomOut} onclick={() => zoom(1.25)}>−</button>
    <button type="button" onclick={() => resetView()}>{T.reset}</button>
  </div>

  {#if mode === 'fn'}
    <ul class="fns">
      {#each rows as r, i}
        <li>
          <span class="sw" style="background: var(--c{r.c})" aria-hidden="true"></span>
          <label class="fl" for="{uid}-f{i}">f{sub(i + 1)}(x) =</label>
          <input id="{uid}-f{i}" type="text" bind:value={r.src} oninput={edited} autocomplete="off" spellcheck="false" autocapitalize="off" aria-invalid={!!r.err} aria-describedby={r.err ? `${uid}-e${i}` : undefined} />
          <label class="vis"><input type="checkbox" bind:checked={r.on} onchange={() => { draw(); scheduleRoots(); }} /><span class="sr-only">{T.show} f{sub(i + 1)}</span></label>
          <button type="button" class="x" aria-label="{T.remove} f{sub(i + 1)}" onclick={() => removeRow(i)}>×</button>
          {#if r.err}<p class="bad err" id="{uid}-e{i}">{r.err}</p>{/if}
        </li>
      {/each}
    </ul>
    {#if rows.length < 8}<button type="button" class="small" onclick={addRow}>+ {T.add}</button>{/if}
  {:else}
    <div class="pgrid">
      <label>x(t) = <input type="text" bind:value={px.xt} oninput={edited} autocomplete="off" spellcheck="false" /></label>
      <label>y(t) = <input type="text" bind:value={px.yt} oninput={edited} autocomplete="off" spellcheck="false" /></label>
      <label>{T.tRange}: <span class="trange"><input type="text" bind:value={px.tmin} oninput={edited} aria-label="t min" /> … <input type="text" bind:value={px.tmax} oninput={edited} aria-label="t max" /></span></label>
    </div>
    {#if px.err}<p class="bad err">{px.err}</p>{/if}
  {/if}

  <div class="cv">
    <canvas bind:this={canvas} tabindex="0" role="application" aria-label={T.canvas} aria-describedby="{uid}-hint"
      onpointerdown={onDown} onpointermove={onMove} onpointerup={onUp} onpointercancel={onUp}
      onpointerleave={(e) => { if (e.pointerType === 'mouse' && !pointers.size) { trace = null; draw(); } }}
      onkeydown={onKey}></canvas>
    {#if !ready}<span class="muted load">{T.loading}</span>{/if}
  </div>
  <p class="muted hint" id="{uid}-hint">{T.hint}</p>
  <div class="row exp">
    <button type="button" class="small" onclick={exportPng} disabled={!ready}>↓ {T.png}</button>
    <details class="help"><summary>{T.help}</summary><p class="muted">{T.syntax}</p></details>
  </div>
  <p class="trace" aria-live="polite">{#if trace}<span class="sw" style="background: var(--c{trace.c})" aria-hidden="true"></span> {trace.name}: ({fmt(trace.x)}; {fmt(trace.y)}){:else}&nbsp;{/if}</p>

  {#if mode === 'fn' && rootsOut.length}
    <ul class="roots" aria-live="polite">
      {#each rootsOut as g}
        <li><span class="sw" style="background: var(--c{g.c})" aria-hidden="true"></span> {g.label}: {#if g.pts.length}{g.pts.join(', ')}{:else}<span class="muted">{T.none}</span>{/if}</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .plot {
    --c0: #f0b54a; --c1: #6cb6ff; --c2: #ff8a80; --c3: #6fcf87; --c4: #c9a2ff; --c5: #4fd1c5;
    margin: 0.5rem 0;
  }
  :global(:root[data-theme='light']) .plot { --c0: #8a5300; --c1: #0b5cad; --c2: #b3261e; --c3: #1d7a3a; --c4: #6a3fb5; --c5: #00756a; }
  .top { margin-bottom: 0.5rem; }
  .grow { flex: 1; }
  .top button { min-width: 2.4rem; justify-content: center; }
  .seg { display: inline-flex; border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; }
  .seg button { border: 0; border-radius: 0; background: var(--bg2); }
  .seg button.on { background: var(--accent); color: var(--accent-fg); font-weight: 600; }
  .fns { list-style: none; padding: 0; margin: 0 0 0.4rem; }
  .fns li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; margin: 0.3rem 0; }
  .fl { font: 14px var(--mono); color: var(--muted); white-space: nowrap; }
  .fns input[type='text'] { flex: 1; min-width: 8rem; font: 15px var(--mono); color: var(--fg); }
  .vis { display: inline-flex; align-items: center; min-height: 2.2rem; padding: 0 0.2rem; }
  .vis input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  .x { min-width: 2.2rem; justify-content: center; padding: 0.2rem 0.4rem; }
  .err { flex-basis: 100%; margin: 0; font-size: 0.85rem; }
  .sw { display: inline-block; width: 0.8rem; height: 0.8rem; border-radius: 50%; flex: none; vertical-align: -0.05em; }
  button.small { font-size: 0.85rem; min-height: 2rem; }
  .pgrid { display: grid; gap: 0.4rem; }
  .pgrid label { font: 14px var(--mono); color: var(--muted); display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; }
  .pgrid input { flex: 1; min-width: 7rem; font: 15px var(--mono); color: var(--fg); }
  .trange { display: inline-flex; gap: 0.3rem; align-items: center; flex: 1; }
  .trange input { width: 5rem; flex: 1; }
  .cv { position: relative; margin-top: 0.6rem; border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; line-height: 0; }
  canvas { display: block; touch-action: none; cursor: crosshair; max-width: 100%; }
  canvas:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  .load { position: absolute; top: 0.6rem; left: 0.8rem; line-height: 1.4; }
  .hint { font-size: 0.82rem; margin: 0.3rem 0 0; }
  .exp { margin-top: 0.3rem; align-items: flex-start; gap: 0.5rem 0.8rem; }
  .help { font-size: 0.82rem; flex: 1; min-width: 12rem; }
  .help summary { cursor: pointer; color: var(--muted); min-height: 2rem; display: flex; align-items: center; }
  .help p { margin: 0.2rem 0; }
  .trace { font: 14px var(--mono); margin: 0.3rem 0; min-height: 1.4em; }
  .roots { list-style: none; padding: 0; margin: 0.3rem 0; font-size: 0.9rem; }
  .roots li { margin: 0.2rem 0; font-variant-numeric: tabular-nums; }
</style>
