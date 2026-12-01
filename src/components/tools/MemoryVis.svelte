<!--
  Memory and pointers visualizer: stack frames, heap blocks, pointers as arrows, step by step.
  Props:
    lang       'uk' | 'en'
    scenario?  'vars' | 'array' | 'swap' | 'heap' | 'string' | 'struct'   (default 'vars')
-->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { SCENARIOS, scenarioById } from '../../tools/memory/scenarios';
  import { hex, type Cell } from '../../tools/memory/model';
  import { toolUsed } from '../../lib/progress';

  let { lang, scenario = 'vars' }: { lang: 'uk' | 'en'; scenario?: string } = $props();

  const T = {
    uk: { scenario: 'Приклад', reset: 'Спочатку', back: 'Назад', step: 'Крок', stepN: 'Крок', of: 'з', stack: 'Стек', heap: 'Купа', empty: 'порожньо', freed: 'звільнено', dangling: 'висячий вказівник', out: 'Виведення', code: 'Код', addr: 'адреса', uninit: 'не ініціалізовано', points: 'вказує на' },
    en: { scenario: 'Example', reset: 'Restart', back: 'Back', step: 'Step', stepN: 'Step', of: 'of', stack: 'Stack', heap: 'Heap', empty: 'empty', freed: 'freed', dangling: 'dangling pointer', out: 'Output', code: 'Code', addr: 'address', uninit: 'uninitialised', points: 'points to' },
  }[lang];

  let sid = $state(scenarioById(scenario) ? scenario : 'vars');
  let pos = $state(0);
  let used = false;
  const sc = $derived(scenarioById(sid) ?? SCENARIOS[0]!);
  const snap = $derived(sc.steps[Math.min(pos, sc.steps.length - 1)]!);
  const codeLines = $derived(sc.code.split('\n'));
  const labelOf = $derived(new Map([...snap.stack.flatMap((f) => f.vars.flatMap((v) => v.cells.map((c) => [c.id, v.cells.length > 1 ? v.name + c.label : v.name] as const))), ...snap.heap.flatMap((b) => b.cells.map((c) => [c.id, `${hex(b.addr)}${c.label}`] as const))]));

  let mem: HTMLDivElement;
  let arrows = $state<{ d: string; sx: number; sy: number; dangling: boolean; key: string }[]>([]);
  let box = $state({ w: 0, h: 0 });

  function draw() {
    if (!mem) return;
    const base = mem.getBoundingClientRect();
    box = { w: base.width, h: base.height };
    const out: typeof arrows = [];
    for (const el of mem.querySelectorAll<HTMLElement>('[data-ptr]')) {
      const row = mem.querySelector<HTMLElement>(`[data-cell="${CSS.escape(el.dataset.ptr!)}"]`);
      const tgt = row?.querySelector<HTMLElement>('.v');
      if (!row || !tgt) continue;
      const a = el.getBoundingClientRect(), b = tgt.getBoundingClientRect(), r = row.getBoundingClientRect();
      const sx = a.right - base.left, sy = a.top + a.height / 2 - base.top;
      let d: string;
      if (r.left - base.left > sx + 24) {
        const tx = r.left - base.left - 3, ty = b.top + b.height / 2 - base.top;
        const mx = (sx + tx) / 2;
        d = `M${sx} ${sy} C${mx} ${sy} ${mx} ${ty} ${tx} ${ty}`;
      } else {
        const tx = b.right - base.left + 2, ty = b.top + b.height / 2 - base.top;
        const bulge = Math.min(base.width - 4, Math.max(sx, tx) + 18 + Math.min(40, Math.abs(ty - sy) / 6));
        d = `M${sx} ${sy} C${bulge} ${sy} ${bulge} ${ty} ${tx} ${ty}`;
      }
      // key must be unique per source cell (the value span itself has no data-cell; its row does)
      const key = el.closest<HTMLElement>('[data-cell]')?.dataset.cell ?? el.dataset.ptr! + out.length;
      out.push({ d, sx, sy, dangling: el.dataset.dangling === '1', key });
    }
    arrows = out;
  }

  $effect(() => { void snap; void tick().then(draw); });
  onMount(() => {
    let raf = 0;
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
    const ro = new ResizeObserver(later);
    ro.observe(mem);
    window.addEventListener('resize', later);
    window.addEventListener('orientationchange', later);
    void document.fonts?.ready.then(later);
    return () => { ro.disconnect(); cancelAnimationFrame(raf); window.removeEventListener('resize', later); window.removeEventListener('orientationchange', later); };
  });

  function go(d: number) {
    pos = Math.max(0, Math.min(sc.steps.length - 1, pos + d));
    if (d > 0 && !used) { used = true; toolUsed(); }
  }
  function pick(id: string) { sid = id; pos = 0; used = false; }
  function onKey(e: KeyboardEvent) {
    if (e.target instanceof HTMLSelectElement) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  }
  const short = (n: number) => hex(n);
  const desc = (c: Cell, name: string) => `${name} = ${c.value}${c.ptr ? `, ${T.points} ${labelOf.get(c.ptr) ?? ''}` : ''}${c.dangling ? `, ${T.dangling}` : ''}`;
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="mv" onkeydown={onKey}>
  <div class="row bar">
    <label class="sel">{T.scenario}
      <select value={sid} onchange={(e) => pick(e.currentTarget.value)}>
        {#each SCENARIOS as s}<option value={s.id}>{s.title[lang]}</option>{/each}
      </select>
    </label>
  </div>

  <pre class="code" aria-label={T.code}>{#each codeLines as l, i}<span class="ln" class:cur={snap.line === i + 1} aria-current={snap.line === i + 1 ? 'step' : undefined}><span class="no" aria-hidden="true">{i + 1}</span>{l || ' '}</span>{/each}</pre>

  <div class="row bar">
    <button onclick={() => { pos = 0; }} disabled={pos === 0}>⏮ {T.reset}</button>
    <button onclick={() => go(-1)} disabled={pos === 0}>◀ {T.back}</button>
    <button class="primary" onclick={() => go(1)} disabled={pos === sc.steps.length - 1}>{T.step} ▶</button>
    <span class="muted small">{T.stepN} {pos + 1} {T.of} {sc.steps.length}</span>
  </div>
  <p class="expl" class:bad={snap.dangling} role="status" aria-live="polite">{#if snap.dangling}<span class="sr-only">{T.dangling}: </span>{/if}{snap.text[lang]}</p>

  <div class="mem" bind:this={mem}>
    <section class="col">
      <h4>{T.stack}</h4>
      {#if !snap.stack.length}<p class="muted small">{T.empty}</p>{/if}
      {#each snap.stack as f (f.id)}
        <div class="frame">
          <div class="fname">{f.name}</div>
          {#each f.vars as v (v.id)}
            {#if v.cells.length > 1}<div class="vtype">{v.type}</div>{/if}
            {#each v.cells as c (c.id)}
              {@const name = v.cells.length > 1 ? v.name + c.label : v.name}
              <div class="cell" class:changed={c.changed} data-cell={c.id} title={`${T.addr} ${short(c.addr)}`}>
                <span class="addr">{short(c.addr)}</span>
                <span class="nm">{v.cells.length > 1 ? c.label : v.type}</span>
                <span class="v" class:uninit={c.uninit} class:dang={c.dangling} data-ptr={c.ptr} data-dangling={c.dangling ? '1' : '0'} aria-label={desc(c, name)}>{c.value}</span>
              </div>
            {/each}
          {/each}
        </div>
      {/each}
    </section>
    <section class="col">
      <h4>{T.heap}</h4>
      {#if !snap.heap.length}<p class="muted small">{T.empty}</p>{/if}
      {#each snap.heap as b (b.id)}
        <div class="frame heapb" class:freed={b.freed}>
          <div class="fname">{b.type} · {b.size} B{#if b.freed} · <span class="bad">{T.freed}</span>{/if}</div>
          {#each b.cells as c (c.id)}
            <div class="cell" class:changed={c.changed} data-cell={c.id}>
              <span class="addr">{short(c.addr)}</span>
              <span class="nm">{c.label}</span>
              <span class="v" class:uninit={c.uninit} aria-label={`${c.label} = ${c.uninit ? T.uninit : c.value}`}>{c.value}</span>
            </div>
          {/each}
        </div>
      {/each}
    </section>
    <svg class="arrows" width={box.w} height={box.h} aria-hidden="true">
      <defs>
        <marker id="mv-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="ahp" /></marker>
        <marker id="mv-ahd" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="ahd" /></marker>
      </defs>
      {#each arrows as a (a.key)}
        <path d={a.d} class="arr" class:dang={a.dangling} marker-end={a.dangling ? 'url(#mv-ahd)' : 'url(#mv-ah)'} />
        <circle cx={a.sx} cy={a.sy} r="3" class:dang={a.dangling} />
      {/each}
    </svg>
  </div>
  {#if snap.out}<div class="muted small">{T.out}</div><pre class="outp">{snap.out}</pre>{/if}
</div>

<style>
  .mv { margin: 1rem 0; }
  .bar { margin: 0.5rem 0; }
  .sel { display: inline-flex; gap: 0.4rem; align-items: center; font-size: 0.9rem; }
  .small { font-size: 0.82rem; }
  .code { margin: 0.4rem 0; padding: 0.5rem 0; font-size: 13px; line-height: 1.45; }
  .ln { display: block; padding: 0 0.8rem 0 0; white-space: pre; }
  .ln.cur { background: color-mix(in srgb, var(--accent) 22%, transparent); box-shadow: inset 3px 0 0 var(--accent); }
  .no { display: inline-block; width: 2.2rem; padding-right: 0.6rem; text-align: right; color: var(--muted); user-select: none; }
  .expl { min-height: 2.6em; margin: 0.4rem 0; }
  .mem { position: relative; display: grid; grid-template-columns: 1fr; gap: 0.8rem; padding-right: 2.4rem; }
  @media (min-width: 560px) { .mem { grid-template-columns: 1fr 1fr; gap: 3.2rem; } }
  .col h4 { margin: 0 0 0.3rem; font-size: 0.9rem; color: var(--muted); font-weight: 600; }
  .frame { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.3rem 0.4rem; margin-bottom: 0.5rem; background: var(--bg2); }
  .fname { font: 600 0.82rem var(--mono); margin-bottom: 0.2rem; }
  .vtype { font: 0.75rem var(--mono); color: var(--muted); margin-top: 0.25rem; }
  .cell { display: grid; grid-template-columns: auto 1fr auto; gap: 0.4rem; align-items: center; font: 0.8rem var(--mono); padding: 1px 0; }
  .addr { color: var(--muted); font-size: 0.62rem; opacity: 0.8; letter-spacing: -0.02em; }
  @media (max-width: 420px) { .addr { font-size: 0.58rem; } }
  .nm { text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .v { min-width: 4.2rem; padding: 0.15rem 0.4rem; border: 1px solid var(--line); border-radius: 4px; background: var(--bg); text-align: center; transition: background 0.3s; }
  .v.uninit { color: var(--muted); }
  .v.dang { border-color: var(--bad); color: var(--bad); }
  .cell.changed .v { background: color-mix(in srgb, var(--accent) 30%, var(--bg)); border-color: var(--accent); }
  .heapb.freed { opacity: 0.65; border-style: dashed; border-color: var(--bad); }
  .arrows { position: absolute; left: 0; top: 0; pointer-events: none; overflow: visible; }
  .arrows .arr { fill: none; stroke: var(--accent); stroke-width: 1.8; }
  .arrows .arr.dang { stroke: var(--bad); stroke-dasharray: 5 4; }
  .arrows circle { fill: var(--accent); }
  .arrows circle.dang { fill: var(--bad); }
  .ahp { fill: var(--accent); }
  .ahd { fill: var(--bad); }
  .outp { margin-top: 0.2rem; white-space: pre-wrap; }
  @media (pointer: coarse) { button, select { min-height: 44px; } }
  @media (prefers-reduced-motion: reduce) { .v { transition: none; } }
</style>
