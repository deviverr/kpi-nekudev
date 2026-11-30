<!--
  Function plotter on <canvas>: several y = f(x), parametric x(t), y(t), pan/zoom, trace, roots and intersections.
  Props:
    lang  'uk' | 'en'
    fns   preset functions, e.g. ['sin(x)', 'x^2 - 2']  (Ukrainian names tg, ctg, arctg, ln, lg, log_2(x) work)
    mode  'fn' | 'param'  (default 'fn')
    xt, yt, tmin, tmax  preset for parametric mode (default circle-like curve)
    view  [xmin, xmax, ymin, ymax]
-->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { niceTicks, formatTick, sample, findRoots, findIntersections, zoomRange, fmt, type F1 } from '../../tools/plot/plot-core';
  import { preprocess } from '../../tools/calculus/ast';
  import { toolUsed } from '../../lib/progress';

  let { lang, fns: fns0 = ['sin(x)', 'x^2/4 - 1'], mode: mode0 = 'fn', xt = 'cos(3t)', yt = 'sin(2t)', tmin = '0', tmax = '2pi', view = undefined }:
    { lang: 'uk' | 'en'; fns?: string[]; mode?: 'fn' | 'param'; xt?: string; yt?: string; tmin?: string; tmax?: string; view?: [number, number, number, number] } = $props();

  const T = {
    uk: {
      fn: 'Функції', param: 'Параметрична', add: 'Додати функцію', remove: 'Прибрати', zoomIn: 'Збільшити', zoomOut: 'Зменшити', reset: 'Скинути вигляд',
      roots: 'Нулі', inter: 'Перетини', none: 'у видимій області немає', bad: 'Помилка у виразі', loading: 'Завантаження…', mode: 'Режим',
      canvas: 'Графік функцій. Стрілки — зсув, + і − — масштаб, 0 — початковий вигляд.', trace: 'Точка', visible: 'видимо', of: 'і',
      hint: 'Перетягуйте графік, масштабуйте Ctrl + коліщатко, кнопками ± або двома пальцями. Наведіть або торкніться — побачите координати.',
      tRange: 'Межі t', show: 'Показати',
    },
    en: {
      fn: 'Functions', param: 'Parametric', add: 'Add function', remove: 'Remove', zoomIn: 'Zoom in', zoomOut: 'Zoom out', reset: 'Reset view',
      roots: 'Roots', inter: 'Intersections', none: 'none in view', bad: 'Error in expression', loading: 'Loading…', mode: 'Mode',
      canvas: 'Function plot. Arrows pan, + and − zoom, 0 resets.', trace: 'Point', visible: 'visible', of: 'and',
      hint: 'Drag to pan, zoom with Ctrl + wheel, the ± buttons or two fingers. Hover or tap to see coordinates.',
      tRange: 't range', show: 'Show',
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

  function compile(src: string, v: 'x' | 't'): F1 {
    const code = math!.compile(preprocess(src));
    const scope: Record<string, unknown> = { ln: Math.log, logb: (b: number, x: number) => Math.log(x) / Math.log(b), [v]: 0 };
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
      try { r.f = compile(r.src, 'x'); r.err = ''; ok = true; } catch (e) { r.f = null; r.err = `${T.bad}: ${(e as Error).message}`; }
    }
    try {
      fx = compile(px.xt, 't'); fy = compile(px.yt, 't'); px.err = '';
      evalT(px.tmin); evalT(px.tmax);
      if (mode === 'param') ok = true;
    } catch (e) { fx = fy = null; px.err = `${T.bad}: ${(e as Error).message}`; }
    if (user && ok && dirty) { toolUsed(); dirty = false; }
    draw(); scheduleRoots();
  }
  function evalT(s: string): number {
    const v = math!.evaluate(preprocess(s));
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('t');
    return v;
  }

  // ---------- view ----------
  function resetView() {
    if (view) { [vx0, vx1, vy0, vy1] = view; }
    else { vx0 = -10; vx1 = 10; const h = (10 * H) / W; vy0 = -h; vy1 = h; }
    if (mode === 'param') {
      // Curves (circles, ellipses) need equal units on both axes: widen the narrower span.
      const cx = (vx0 + vx1) / 2, cy = (vy0 + vy1) / 2;
      const ux = (vx1 - vx0) / W, uy = (vy1 - vy0) / H, u = Math.max(ux, uy);
      vx0 = cx - (u * W) / 2; vx1 = cx + (u * W) / 2; vy0 = cy - (u * H) / 2; vy1 = cy + (u * H) / 2;
    }
    trace = null; draw(); scheduleRoots();
  }
  const sx = (x: number) => ((x - vx0) / (vx1 - vx0)) * W;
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

  function draw() {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const fg = css('--fg'), muted = css('--muted'), line = css('--line'), bg = css('--bg2');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const tx = niceTicks(vx0, vx1, Math.max(3, Math.floor(W / 80)));
    const ty = niceTicks(vy0, vy1, Math.max(3, Math.floor(H / 60)));
    // grid
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.beginPath();
    for (const t of tx.ticks) { const p = Math.round(sx(t)) + 0.5; ctx.moveTo(p, 0); ctx.lineTo(p, H); }
    for (const t of ty.ticks) { const p = Math.round(sy(t)) + 0.5; ctx.moveTo(0, p); ctx.lineTo(W, p); }
    ctx.stroke();
    // axes
    const ax = Math.min(Math.max(sy(0), 0), H), ay = Math.min(Math.max(sx(0), 0), W);
    ctx.strokeStyle = muted; ctx.lineWidth = 1.3; ctx.beginPath();
    ctx.moveTo(0, Math.round(ax) + 0.5); ctx.lineTo(W, Math.round(ax) + 0.5);
    ctx.moveTo(Math.round(ay) + 0.5, 0); ctx.lineTo(Math.round(ay) + 0.5, H);
    ctx.stroke();
    // labels
    ctx.fillStyle = muted; ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const ly = ax > H - 18 ? H - 16 : ax + 3;
    for (const t of tx.ticks) if (t !== 0) ctx.fillText(formatTick(t, tx.step), sx(t), ly);
    ctx.textAlign = ay > W - 40 ? 'right' : 'left'; ctx.textBaseline = 'middle';
    const lx = ay > W - 40 ? W - 4 : ay + 4;
    for (const t of ty.ticks) if (t !== 0) ctx.fillText(formatTick(t, ty.step), lx, sy(t));
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    if (sx(0) > 0 && sx(0) < W && sy(0) > 0 && sy(0) < H) ctx.fillText('0', sx(0) + 4, sy(0) + 3);
    ctx.fillStyle = fg;
    ctx.fillText('x', W - 12, ax > H - 18 ? H - 32 : ax + 16 > H - 14 ? ax - 16 : ax + 16);
    ctx.fillText('y', ay > W - 40 ? W - 24 : ay + 8, 4);

    // curves
    ctx.lineWidth = 2; ctx.lineJoin = 'round';
    const clampY = (p: number) => Math.max(-H * 4, Math.min(H * 5, p));
    const stroke = (segs: [number, number][][], color: string) => {
      ctx.strokeStyle = color; ctx.beginPath();
      for (const s of segs) s.forEach(([x, y], i) => { const X = sx(x), Y = clampY(sy(y)); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
      ctx.stroke();
    };
    if (mode === 'fn') {
      for (const r of rows) if (r.on && r.f) stroke(sample(r.f, vx0, vx1, Math.ceil(W * 1.5), vy1 - vy0), css(`--c${r.c}`));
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
        stroke(segs, css('--c0'));
      } catch { /* bad t range shown in UI */ }
    }
    // trace point
    if (trace) {
      const X = sx(trace.x), Y = sy(trace.y);
      if (X >= -5 && X <= W + 5 && Y >= -5 && Y <= H + 5) {
        ctx.fillStyle = css(`--c${trace.c}`); ctx.beginPath(); ctx.arc(X, Y, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = bg; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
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
      '+': () => zoom(0.8), '=': () => zoom(0.8), '-': () => zoom(1.25), '_': () => zoom(1.25), '0': resetView,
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
  function edited() { dirty = true; clearTimeout(editTimer); editTimer = setTimeout(() => recompile(true), 250); }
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
      <button type="button" role="radio" aria-checked={mode === 'fn'} class:on={mode === 'fn'} onclick={() => { mode = 'fn'; trace = null; recompile(); }}>y = f(x)</button>
      <button type="button" role="radio" aria-checked={mode === 'param'} class:on={mode === 'param'} onclick={() => { mode = 'param'; trace = null; recompile(); }}>{T.param}</button>
    </div>
    <span class="grow"></span>
    <button type="button" aria-label={T.zoomIn} title={T.zoomIn} onclick={() => zoom(0.8)}>+</button>
    <button type="button" aria-label={T.zoomOut} title={T.zoomOut} onclick={() => zoom(1.25)}>−</button>
    <button type="button" onclick={resetView}>{T.reset}</button>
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
  .trace { font: 14px var(--mono); margin: 0.3rem 0; min-height: 1.4em; }
  .roots { list-style: none; padding: 0; margin: 0.3rem 0; font-size: 0.9rem; }
  .roots li { margin: 0.2rem 0; font-variant-numeric: tabular-nums; }
</style>
