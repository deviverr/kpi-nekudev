<!--
  Karnaugh maps (id `karnaugh`), 2–4 variables, minimisation to МДНФ / МКНФ.
  Props:
    lang: 'uk' | 'en'
    n?: 2 | 3 | 4          number of variables (default 4)
    minterms?: string      e.g. "0 2 5 7 8 10 13 15" (ones)
    dc?: string            don't-care minterms, e.g. "1 9"
    expr?: string          formula or vector (overrides minterms), e.g. "a b ∨ ¬c"
    form?: 'dnf' | 'cnf'   initial mode
  Rows: first variable(s), columns: the rest, both in Gray code 00 01 11 10. Minterm number = row bits, then column bits.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { readInput, varStr, bits } from '../../tools/kdm/logic';
  import { minimize, kmapLayout, cellMinterm, cubeRects, cubeCells, cubeKey, cubeLiterals, termDnf, termCnf, formDnf, formCnf, type Cube } from '../../tools/kdm/minimize';
  import { toolUsed } from '../../lib/progress';

  let { lang, n: n0 = 4, minterms = '0 2 5 7 8 10 13 15', dc = '', expr = '', form = 'dnf' }:
    { lang: 'uk' | 'en'; n?: 2 | 3 | 4; minterms?: string; dc?: string; expr?: string; form?: 'dnf' | 'cnf' } = $props();

  const T = {
    uk: {
      vars: 'Кількість змінних', dnf: 'МДНФ', cnf: 'МКНФ', ones: 'Одиниці (номери наборів)', dcs: 'Байдужі «×»',
      formula: 'Формула або вектор', apply: 'Застосувати', clear: 'Очистити', hint: 'Натискання на клітинку змінює значення: 0 → 1 → × → 0. Стрілки — перехід між клітинками, пробіл або Enter — зміна.',
      groups: 'Групи (контури на карті)', primes: 'Прості імпліканти', ess: 'ядрова', lits: 'літералів', cells: 'клітинки',
      map: 'Карта Карно', cell: 'Набір', value: 'значення', err: 'Помилка', need: 'Потрібно 2–4 змінні.',
      cnfNote: 'Для МКНФ групуємо нулі; кожна група дає диз’юнкцію з інвертованими змінними.',
      dnfNote: 'Групи прямокутні, розміром 1, 2, 4 або 8 клітинок; карта згортається по краях (кути — сусідні).',
      primesCnf: 'Прості імпліценти (групи нулів)',
    },
    en: {
      vars: 'Number of variables', dnf: 'Minimal DNF', cnf: 'Minimal CNF', ones: 'Ones (minterm numbers)', dcs: 'Don’t-cares «×»',
      formula: 'Formula or vector', apply: 'Apply', clear: 'Clear', hint: 'Clicking a cell cycles 0 → 1 → × → 0. Arrow keys move between cells, Space or Enter toggles.',
      groups: 'Groups (outlines on the map)', primes: 'Prime implicants', ess: 'essential', lits: 'literals', cells: 'cells',
      map: 'Karnaugh map', cell: 'Set', value: 'value', err: 'Error', need: 'Use 2–4 variables.',
      cnfNote: 'For the minimal CNF we group zeros; each group gives a disjunction of inverted variables.',
      dnfNote: 'Groups are rectangles of 1, 2, 4 or 8 cells; the map wraps around its edges (corners are adjacent).',
      primesCnf: 'Prime implicates (groups of zeros)',
    },
  }[lang];

  const nums = (s: string) => [...new Set(s.replace(/[∨∧()]/g, ' ').split(/[\s,;]+/).filter(Boolean).map(Number).filter((x) => Number.isInteger(x) && x >= 0))];
  const defVars = (k: number) => Array.from({ length: k }, (_, i) => `x${i + 1}`);

  let n = $state<2 | 3 | 4>(n0);
  let vars = $state<string[]>(defVars(n0));
  let cells = $state<number[]>(Array(1 << n0).fill(0));
  let mode = $state<'dnf' | 'cnf'>(form);
  let onesTxt = $state(minterms), dcTxt = $state(dc), exprTxt = $state(expr), err = $state('');

  function setFromLists(mark = true) {
    const N = 1 << n, c = Array(N).fill(0);
    for (const m of nums(onesTxt)) if (m < N) c[m] = 1;
    for (const m of nums(dcTxt)) if (m < N) c[m] = 2;
    cells = c; err = '';
    if (mark) bump();
  }
  function setFromExpr(mark = true) {
    try {
      const f = readInput(exprTxt, 4);
      if (f.vars.length < 2) { err = T.need; return; }
      n = f.vars.length as 2 | 3 | 4; vars = f.vars; cells = f.vec.slice(); err = '';
      syncText();
      if (mark) bump();
    } catch (e) { err = `${T.err}: ${(e as Error).message}`; }
  }
  function syncText() {
    onesTxt = cells.flatMap((v, i) => (v === 1 ? [i] : [])).join(' ');
    dcTxt = cells.flatMap((v, i) => (v === 2 ? [i] : [])).join(' ');
  }
  function setN(k: 2 | 3 | 4) {
    if (k === n) return;
    n = k; vars = defVars(k); cells = Array(1 << k).fill(0); syncText();
  }
  function toggle(m: number) { cells[m] = (cells[m]! + 1) % 3; syncText(); bump(); }
  function clear() { cells = Array(1 << n).fill(0); syncText(); }

  if (expr) setFromExpr(false); else setFromLists(false);

  let usedTimer: ReturnType<typeof setTimeout> | undefined;
  function bump() { clearTimeout(usedTimer); usedTimer = setTimeout(() => toolUsed(), 1200); }
  onDestroy(() => clearTimeout(usedTimer));

  const L = $derived(kmapLayout(n));
  const ones = $derived(cells.flatMap((v, i) => (v === 1 ? [i] : [])));
  const zeros = $derived(cells.flatMap((v, i) => (v === 0 ? [i] : [])));
  const dcs = $derived(cells.flatMap((v, i) => (v === 2 ? [i] : [])));
  const res = $derived(mode === 'dnf' ? minimize(n, ones, dcs) : minimize(n, zeros, dcs));
  const term = (c: Cube, style: 'plain' | 'html') => (mode === 'dnf' ? termDnf(c, vars, style) : termCnf(c, vars, style));
  const essKeys = $derived(new Set(res.essential.map(cubeKey)));

  const CELL = 48, PAD = 0.4 * CELL;
  function rectsOf(c: Cube, i: number) {
    const inset = 4 + (i % 4) * 4;
    const W = L.colCodes.length * CELL, H = L.rowCodes.length * CELL;
    return cubeRects(c, L).map(({ r, c: cc }) => {
      let x0 = cc.a * CELL + inset, x1 = (cc.b + 1) * CELL - inset, y0 = r.a * CELL + inset, y1 = (r.b + 1) * CELL - inset;
      if (cc.openLo) x0 = -PAD; if (cc.openHi) x1 = W + PAD;
      if (r.openLo) y0 = -PAD; if (r.openHi) y1 = H + PAD;
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    });
  }
  const label = (vs: string[]) => vs.map((v) => varStr(v, 'html')).join('');
  const show = (v: number) => (v === 2 ? '×' : String(v));
  const uid = Math.random().toString(36).slice(2, 8);

  // Roving tabindex: one Tab stop for the whole map, arrows move between cells.
  let fr = $state(0), fc = $state(0);
  let gridEl: HTMLDivElement | undefined = $state();
  $effect(() => { if (fr >= L.rowCodes.length) fr = 0; if (fc >= L.colCodes.length) fc = 0; });
  function gridKey(e: KeyboardEvent, r: number, c: number) {
    const R = L.rowCodes.length, C = L.colCodes.length;
    let nr = r, nc = c;
    switch (e.key) {
      case 'ArrowRight': nc = Math.min(C - 1, c + 1); break;
      case 'ArrowLeft': nc = Math.max(0, c - 1); break;
      case 'ArrowDown': nr = Math.min(R - 1, r + 1); break;
      case 'ArrowUp': nr = Math.max(0, r - 1); break;
      case 'Home': nc = 0; if (e.ctrlKey) nr = 0; break;
      case 'End': nc = C - 1; if (e.ctrlKey) nr = R - 1; break;
      default: return;
    }
    e.preventDefault();
    fr = nr; fc = nc;
    gridEl?.querySelector<HTMLButtonElement>(`[data-rc="${nr}-${nc}"]`)?.focus();
  }
</script>

<div class="km">
  <div class="row">
    <span class="muted small" id="km-n-{uid}">{T.vars}</span>
    <div class="row seg" role="group" aria-labelledby="km-n-{uid}">
      {#each [2, 3, 4] as const as k}<button type="button" aria-pressed={n === k} onclick={() => setN(k)}>{k}</button>{/each}
    </div>
    <div class="row seg" role="group" aria-label="МДНФ / МКНФ">
      <button type="button" aria-pressed={mode === 'dnf'} onclick={() => (mode = 'dnf')}>{T.dnf}</button>
      <button type="button" aria-pressed={mode === 'cnf'} onclick={() => (mode = 'cnf')}>{T.cnf}</button>
    </div>
  </div>

  <div class="inputs">
    <label>{T.ones}<input bind:value={onesTxt} spellcheck="false" onkeydown={(e) => e.key === 'Enter' && setFromLists()} /></label>
    <label>{T.dcs}<input bind:value={dcTxt} spellcheck="false" onkeydown={(e) => e.key === 'Enter' && setFromLists()} /></label>
    <button type="button" onclick={() => setFromLists()}>{T.apply}</button>
  </div>
  <div class="inputs">
    <label>{T.formula}<input bind:value={exprTxt} spellcheck="false" placeholder="a b ∨ ¬c d" onkeydown={(e) => e.key === 'Enter' && setFromExpr()} /></label>
    <button type="button" onclick={() => setFromExpr()}>{T.apply}</button>
    <button type="button" onclick={clear}>{T.clear}</button>
  </div>
  {#if err}<p class="bad" role="alert">{err}</p>{/if}
  <p class="muted small">{T.hint}</p>

  <div class="mapwrap" style="--cell:{CELL}px">
    <div class="corner small">{@html label(vars.slice(0, L.rowBits))}<span class="muted"> \ </span>{@html label(vars.slice(L.rowBits))}</div>
    <div class="colhead" style="grid-template-columns: repeat({L.colCodes.length}, var(--cell))">
      {#each L.colCodes as code}<span>{bits(code, L.colBits)}</span>{/each}
    </div>
    <div class="rowhead">
      {#each L.rowCodes as code}<span>{bits(code, L.rowBits)}</span>{/each}
    </div>
    <div class="grid" role="grid" aria-label={T.map} bind:this={gridEl} style="grid-template-columns: repeat({L.colCodes.length}, var(--cell))">
      {#each L.rowCodes as _, r}
        <div role="row" class="r">
          {#each L.colCodes as _, c}
            {@const m = cellMinterm(L, r, c)}
            <button type="button" role="gridcell" class="cell v{cells[m]}" data-rc="{r}-{c}"
              tabindex={r === fr && c === fc ? 0 : -1}
              onclick={() => { fr = r; fc = c; toggle(m); }} onkeydown={(e) => gridKey(e, r, c)}
              aria-label="{T.cell} {m} ({bits(m, n)}): {T.value} {show(cells[m]!)}">
              <span class="mn">{m}</span>{show(cells[m]!)}
            </button>
          {/each}
        </div>
      {/each}
      <svg class="over" viewBox="0 0 {L.colCodes.length * CELL} {L.rowCodes.length * CELL}" aria-hidden="true">
        <defs><clipPath id="km-clip-{uid}"><rect x="0" y="0" width={L.colCodes.length * CELL} height={L.rowCodes.length * CELL} /></clipPath></defs>
        <g clip-path="url(#km-clip-{uid})">
          {#each res.cover as cube, i (cubeKey(cube) + mode)}
            {#each rectsOf(cube, i) as q}
              <rect x={q.x} y={q.y} width={q.w} height={q.h} rx="10" class="grp g{i % 6}" stroke-dasharray={i % 2 ? '6 3' : undefined} />
            {/each}
          {/each}
        </g>
      </svg>
    </div>
  </div>

  <div aria-live="polite">
    <p class="form">
      <strong>{mode === 'dnf' ? T.dnf : T.cnf}:</strong>
      f = {@html mode === 'dnf' ? formDnf(res.cover, vars, 'html') : formCnf(res.cover, vars, 'html')}
      <span class="muted small">({res.literals} {T.lits})</span>
    </p>
    <p class="muted small">{mode === 'dnf' ? T.dnfNote : T.cnfNote}</p>
    {#if res.cover.length}
      <h2 class="sub">{T.groups}</h2>
      <ol class="groups">
        {#each res.cover as cube, i}
          <li>
            <svg width="28" height="14" aria-hidden="true"><rect x="2" y="2" width="24" height="10" rx="4" class="grp g{i % 6}" stroke-dasharray={i % 2 ? '6 3' : undefined} /></svg>
            <span class="t">{@html term(cube, 'html')}</span>
            <span class="muted small">{T.cells} {cubeCells(cube, n).join(', ')}</span>
          </li>
        {/each}
      </ol>
      <details>
        <summary>{mode === 'dnf' ? T.primes : T.primesCnf} ({res.primes.length})</summary>
        <ul class="primes">
          {#each res.primes as p}
            <li><span class="t">{@html term(p, 'html')}</span> <span class="muted small">— {cubeLiterals(p)} {T.lits}; {cubeCells(p, n).join(', ')}{essKeys.has(cubeKey(p)) ? `; ${T.ess}` : ''}</span></li>
          {/each}
        </ul>
      </details>
    {/if}
  </div>
</div>

<style>
  .km {
    margin: 1rem 0;
    --g0: #f0b54a; --g1: #6fcf87; --g2: #7cb7ff; --g3: #ff8a80; --g4: #d29bff; --g5: #5ed6d0;
  }
  :global(:root[data-theme='light']) .km { --g0: #8a5300; --g1: #1d7a3a; --g2: #1f5fa8; --g3: #b3261e; --g4: #7a3e9d; --g5: #00737a; }
  .small { font-size: 0.85rem; }
  .seg { gap: 0; }
  .seg button { border-radius: 0; margin-left: -1px; }
  .seg button:first-child { border-radius: var(--radius) 0 0 var(--radius); }
  .seg button:last-child { border-radius: 0 var(--radius) var(--radius) 0; }
  .seg button[aria-pressed='true'] { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }
  .inputs { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: flex-end; margin-top: 0.5rem; }
  .inputs label { display: flex; flex-direction: column; font-size: 0.82rem; color: var(--muted); flex: 1 1 9rem; }
  .inputs input { color: var(--fg); font-family: var(--mono); }
  .mapwrap { display: grid; grid-template-columns: auto auto; grid-template-rows: auto auto; width: max-content; margin: 0.8rem 0; gap: 0.2rem 0.4rem; max-width: 100%; }
  .corner { grid-column: 1; grid-row: 1; align-self: end; white-space: nowrap; }
  .colhead { grid-column: 2; grid-row: 1; display: grid; font: 0.8rem var(--mono); color: var(--muted); text-align: center; align-self: end; }
  .rowhead { grid-column: 1; grid-row: 2; display: grid; grid-auto-rows: var(--cell); font: 0.8rem var(--mono); color: var(--muted); align-items: center; justify-items: end; }
  .grid { grid-column: 2; grid-row: 2; display: grid; position: relative; border: 1px solid var(--line); }
  .r { display: contents; }
  .cell { width: var(--cell); height: var(--cell); border-radius: 0; border: 1px solid var(--line); margin: 0; padding: 0; justify-content: center; font: 1.05rem var(--mono); position: relative; background: var(--bg); min-height: 0; }
  .cell.v1 { font-weight: 700; color: var(--fg); }
  .cell.v0 { color: var(--muted); }
  .cell.v2 { color: var(--muted); font-style: italic; }
  .mn { position: absolute; top: 1px; left: 3px; font-size: 0.6rem; color: var(--muted); font-weight: 400; }
  .cell:focus-visible { outline-offset: -3px; z-index: 2; }
  .over { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
  .grp { fill: none; stroke-width: 2.5; }
  .g0 { stroke: var(--g0); } .g1 { stroke: var(--g1); } .g2 { stroke: var(--g2); } .g3 { stroke: var(--g3); } .g4 { stroke: var(--g4); } .g5 { stroke: var(--g5); }
  .form { font-size: 1.05rem; overflow-wrap: anywhere; margin: 0.4rem 0 0.2rem; }
  h2.sub { font-size: 0.95rem; margin: 0.8rem 0 0.2rem; }
  .km :global(.sr-neg) { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
  @media (pointer: coarse) {
    .seg button, .inputs button { min-height: 44px; min-width: 44px; }
  }
  .groups { padding-left: 1.4rem; margin: 0.2rem 0; }
  .groups li { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
  .primes { padding-left: 1.2rem; margin: 0.2rem 0; }
  .t { font-size: 1.02rem; }
  /* one bar per negated letter (ā b̄, never one bar over «ab», which would read as NAND) */
  .km :global(.ov) { display: inline-block; text-decoration: none; border-top: 1px solid currentColor; line-height: 1.1; padding-top: 0.05em; margin: 0 0.1em; }
  .km :global(sub) { font-size: 0.7em; }
  details summary { cursor: pointer; margin: 0.4rem 0; }
</style>
