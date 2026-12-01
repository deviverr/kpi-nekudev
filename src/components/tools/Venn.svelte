<!--
  Venn diagrams (id `venn`) for 2 or 3 sets.
  Props:
    lang: 'uk' | 'en'
    expr?: string      e.g. "(A ∪ B)' " or ASCII "(A u B)'"
    compare?: string   second expression to compare by regions, e.g. "A' n B'"
    sets?: 2 | 3       force the number of sets (otherwise 3 if C is used, else 2)
  Precedence: complement > ∩ > ∪ \ Δ (left to right). ASCII: u n \ - ^ d ' !
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { parseSet, regionsMask, regionList, regionLabel, setsUsed, showSet, parseList, evalElements, SetParseError, type SNode } from '../../tools/kdm/sets';
  import { toolUsed } from '../../lib/progress';

  let { lang, expr = "(A ∪ B)' ∩ C", compare = '', sets }: { lang: 'uk' | 'en'; expr?: string; compare?: string; sets?: 2 | 3 } = $props();

  const T = {
    uk: {
      expr: 'Вираз над множинами', cmp: 'Порівняти з виразом (необов’язково)', sets: 'Множин', regions: 'Області результату',
      none: 'порожня множина', eq: 'Вирази рівні: збігаються всі області.', neq: 'Вирази не рівні. Відрізняються області:',
      prec: 'Пріоритет: доповнення, потім ∩, потім ∪, \\ і Δ зліва направо. ASCII: u n \\ - ^ d \' !',
      elems: 'Режим елементів', U: 'Універсум U (якщо порожньо — A ∪ B ∪ C)', result: 'Результат', err: 'Помилка в позиції',
      only1: 'є лише в першому', only2: 'є лише в другому', diagram: 'Діаграма Венна', insert: 'Вставити символ',
    },
    en: {
      expr: 'Set expression', cmp: 'Compare with expression (optional)', sets: 'Sets', regions: 'Regions of the result',
      none: 'empty set', eq: 'The expressions are equal: all regions coincide.', neq: 'The expressions differ. Different regions:',
      prec: 'Precedence: complement, then ∩, then ∪, \\ and Δ left to right. ASCII: u n \\ - ^ d \' !',
      elems: 'Elements mode', U: 'Universe U (empty means A ∪ B ∪ C)', result: 'Result', err: 'Error at position',
      only1: 'only in the first', only2: 'only in the second', diagram: 'Venn diagram', insert: 'Insert symbol',
    },
  }[lang];

  const SYMS = [['∪', ' ∪ '], ['∩', ' ∩ '], ['\\', ' \\ '], ['Δ', ' Δ '], ["'", "'"], ['(', '('], [')', ')'], ['A', 'A'], ['B', 'B'], ['C', 'C']] as const;

  let src = $state(expr), src2 = $state(compare);
  let forced = $state<2 | 3 | null>(sets ?? null);
  let elA = $state('1 2 3 4'), elB = $state('3 4 5 6'), elC = $state('2 4 6 7'), elU = $state('');
  let inputEl: HTMLInputElement;

  type P = { ok: true; node: SNode } | { ok: false; msg: string; pos: number } | null;
  const tryParse = (s: string): P => {
    if (!s.trim()) return null;
    try { return { ok: true, node: parseSet(s) }; }
    catch (e) { return { ok: false, msg: (e as Error).message, pos: e instanceof SetParseError ? e.pos : 0 }; }
  };
  const p1 = $derived(tryParse(src));
  const p2 = $derived(tryParse(src2));
  const k = $derived.by((): 2 | 3 => {
    if (forced) return forced;
    const used = new Set<string>();
    for (const p of [p1, p2]) if (p?.ok) setsUsed(p.node, used);
    return used.has('C') ? 3 : 2;
  });
  const m1 = $derived(p1?.ok ? regionsMask(p1.node, k) : 0);
  const m2 = $derived(p2?.ok ? regionsMask(p2.node, k) : 0);
  const elems = $derived(p1?.ok ? evalElements(p1.node, parseList(elA), parseList(elB), parseList(elC), parseList(elU)) : []);

  let usedTimer: ReturnType<typeof setTimeout> | undefined;
  let first = true;
  $effect(() => {
    void src; void src2;
    if (first) { first = false; return; }
    clearTimeout(usedTimer);
    if (p1?.ok) usedTimer = setTimeout(() => toolUsed(), 1500);
  });
  onDestroy(() => clearTimeout(usedTimer));

  function insert(s: string) {
    const a = inputEl.selectionStart ?? src.length, b = inputEl.selectionEnd ?? src.length;
    src = src.slice(0, a) + s + src.slice(b);
    const p = a + s.length;
    requestAnimationFrame(() => { inputEl.focus(); inputEl.setSelectionRange(p, p); });
  }

  const C3 = [{ x: 140, y: 125 }, { x: 220, y: 125 }, { x: 180, y: 195 }], R3 = 80;
  const C2 = [{ x: 135, y: 160 }, { x: 225, y: 160 }], R2 = 88;
  const POS3: Record<number, [number, number]> = { 4: [102, 105], 2: [258, 105], 1: [180, 250], 6: [180, 98], 5: [133, 188], 3: [227, 188], 7: [180, 150], 0: [32, 298] };
  const POS2: Record<number, [number, number]> = { 2: [95, 160], 1: [265, 160], 3: [180, 160], 0: [32, 298] };
  const LBL3: [number, number][] = [[62, 62], [298, 62], [180, 300]];
  const LBL2: [number, number][] = [[50, 80], [310, 80]];
  const uid = Math.random().toString(36).slice(2, 8);
  // region numbering for display: 1-based in order of the region index
</script>

{#snippet diagram(mask: number, id: string, title: string)}
  {@const C = k === 3 ? C3 : C2}
  {@const R = k === 3 ? R3 : R2}
  {@const POS = k === 3 ? POS3 : POS2}
  {@const LBL = k === 3 ? LBL3 : LBL2}
  <svg class="venn" viewBox="0 0 360 320" role="img" aria-label="{T.diagram}: {title}">
    <defs>
      {#each C as c, j}
        <mask id="in{j}-{id}" maskUnits="userSpaceOnUse" x="0" y="0" width="360" height="320"><rect width="360" height="320" fill="black" /><circle cx={c.x} cy={c.y} r={R} fill="white" /></mask>
        <mask id="out{j}-{id}" maskUnits="userSpaceOnUse" x="0" y="0" width="360" height="320"><rect width="360" height="320" fill="white" /><circle cx={c.x} cy={c.y} r={R} fill="black" /></mask>
      {/each}
    </defs>
    {#each regionList(mask, k) as r}
      {@const ms = C.map((_, j) => `${(r >> (k - 1 - j)) & 1 ? 'in' : 'out'}${j}-${id}`)}
      <g mask="url(#{ms[0]})"><g mask="url(#{ms[1]})">
        {#if k === 3}<g mask="url(#{ms[2]})"><rect x="10" y="10" width="340" height="300" class="shade" /></g>
        {:else}<rect x="10" y="10" width="340" height="300" class="shade" />{/if}
      </g></g>
    {/each}
    <rect x="10" y="10" width="340" height="300" rx="6" class="line" />
    <text x="335" y="32" class="setl" text-anchor="end">U</text>
    {#each C as c, j}
      <circle cx={c.x} cy={c.y} r={R} class="line" />
      <text x={LBL[j]![0]} y={LBL[j]![1]} class="setl" text-anchor="middle">{'ABC'[j]}</text>
    {/each}
    {#each Object.entries(POS) as [r, [x, y]]}
      <text {x} {y} class="rn" text-anchor="middle" dominant-baseline="middle">{Number(r) + 1}</text>
    {/each}
  </svg>
{/snippet}

<div class="vn">
  <label class="lbl" for="vn-in-{uid}">{T.expr}</label>
  <input id="vn-in-{uid}" class="in" bind:this={inputEl} bind:value={src} spellcheck="false" autocomplete="off" />
  <div class="row syms" role="group" aria-label={T.insert}>
    {#each SYMS as [l, ins]}<button type="button" onclick={() => insert(ins)}>{l}</button>{/each}
  </div>
  <p class="muted note">{T.prec}</p>
  <label class="lbl" for="vn-cmp-{uid}">{T.cmp}</label>
  <input id="vn-cmp-{uid}" class="in" bind:value={src2} spellcheck="false" autocomplete="off" placeholder="A' ∩ B'" />
  <div class="row setsel">
    <span class="muted note" id="vn-k-{uid}">{T.sets}</span>
    <div class="row seg" role="group" aria-labelledby="vn-k-{uid}">
      <button type="button" aria-pressed={k === 2} onclick={() => (forced = 2)}>2</button>
      <button type="button" aria-pressed={k === 3} onclick={() => (forced = 3)}>3</button>
    </div>
  </div>

  <div aria-live="polite">
    {#if p1 && !p1.ok}<p class="bad">{T.err} {p1.pos + 1}: {p1.msg}</p>{/if}
    {#if p2 && !p2.ok}<p class="bad">{T.err} {p2.pos + 1}: {p2.msg}</p>{/if}
    {#if p1?.ok}
      <div class="pics">
        <figure>
          {@render diagram(m1, `a${uid}`, showSet(p1.node))}
          <figcaption>{showSet(p1.node)}</figcaption>
        </figure>
        {#if p2?.ok}
          <figure>
            {@render diagram(m2, `b${uid}`, showSet(p2.node))}
            <figcaption>{showSet(p2.node)}</figcaption>
          </figure>
        {/if}
      </div>

      {#if p2?.ok}
        {#if m1 === m2}<p class="ok"><strong>{T.eq}</strong></p>
        {:else}
          <p class="bad"><strong>{T.neq}</strong></p>
          <ul class="regs">
            {#each regionList(m1 ^ m2, k) as r}<li><span class="num">{r + 1}</span> {@html regionLabel(r, k, 'html')} — {(m1 >> r) & 1 ? T.only1 : T.only2}</li>{/each}
          </ul>
        {/if}
      {/if}

      <h2 class="sub">{T.regions}</h2>
      {#if m1 === 0}<p class="muted">∅ — {T.none}</p>{:else}
        <ul class="regs">
          {#each regionList(m1, k) as r}<li><span class="num">{r + 1}</span> {@html regionLabel(r, k, 'html')}</li>{/each}
        </ul>
      {/if}
    {/if}
  </div>

  <details>
    <summary>{T.elems}</summary>
    <div class="els">
      <label>A<input bind:value={elA} spellcheck="false" /></label>
      <label>B<input bind:value={elB} spellcheck="false" /></label>
      {#if k === 3}<label>C<input bind:value={elC} spellcheck="false" /></label>{/if}
      <label>{T.U}<input bind:value={elU} spellcheck="false" /></label>
    </div>
    {#if p1?.ok}<p aria-live="polite"><strong>{T.result}:</strong> <span class="mono">{showSet(p1.node)} = {elems.length ? `{${elems.join(', ')}}` : '∅'}</span></p>{/if}
  </details>
</div>

<style>
  .vn { margin: 1rem 0; }
  .lbl { display: block; font-size: 0.85rem; color: var(--muted); margin: 0.4rem 0 0.2rem; }
  .in { width: 100%; font: 1.05rem var(--mono); }
  .syms { margin: 0.4rem 0; gap: 0.3rem; }
  .syms button { min-width: 2.4rem; justify-content: center; font-family: var(--mono); padding: 0.2rem 0.5rem; }
  .note { font-size: 0.85rem; margin: 0.2rem 0; }
  .setsel { margin-top: 0.5rem; }
  .seg { gap: 0; }
  .seg button { border-radius: 0; margin-left: -1px; }
  .seg button:first-child { border-radius: var(--radius) 0 0 var(--radius); }
  .seg button:last-child { border-radius: 0 var(--radius) var(--radius) 0; }
  .seg button[aria-pressed='true'] { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }
  .pics { display: flex; flex-wrap: wrap; gap: 0.8rem; margin-top: 0.6rem; }
  figure { margin: 0; flex: 1 1 15rem; max-width: 24rem; }
  figcaption { text-align: center; font-family: var(--mono); font-size: 0.9rem; color: var(--muted); }
  .venn { width: 100%; height: auto; display: block; color: var(--fg); }
  .venn .line { fill: none; stroke: currentColor; stroke-width: 1.5; }
  .venn .shade { fill: var(--accent); fill-opacity: 0.45; }
  .venn .setl { fill: currentColor; font: 600 18px var(--sans); }
  .venn .rn { fill: var(--muted); font: 12px var(--mono); }
  h2.sub { font-size: 0.95rem; margin: 0.8rem 0 0.2rem; }
  .regs { list-style: none; padding: 0; margin: 0.2rem 0; }
  .regs li { margin: 0.15rem 0; }
  .num { display: inline-block; min-width: 1.4rem; font: 0.8rem var(--mono); color: var(--muted); }
  .mono { font-family: var(--mono); overflow-wrap: anywhere; }
  .els { display: grid; gap: 0.4rem; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); }
  .els label { display: flex; flex-direction: column; font-size: 0.82rem; color: var(--muted); }
  .els input { color: var(--fg); font-family: var(--mono); }
  details summary { cursor: pointer; margin: 0.8rem 0 0.4rem; }
  @media (pointer: coarse) {
    .vn button { min-height: 44px; min-width: 44px; }
  }
  /* one bar per negated letter (ā b̄, never one bar over «ab», which would read as NAND) */
  .vn :global(.ov) { display: inline-block; text-decoration: none; border-top: 1px solid currentColor; line-height: 1.1; padding-top: 0.05em; margin: 0 0.1em; }
</style>
