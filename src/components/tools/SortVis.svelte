<!--
  Sorting / searching visualizer (tool id `sort-vis`).
  Props:
    lang   'uk' | 'en'
    algo   preset algorithm: 'bubble' | 'selection' | 'insertion' | 'merge' | 'quick' | 'counting' | 'heap' | 'linear' | 'binary' (default 'bubble')
    input  preset array, e.g. "5 1 4 2 8" (integers −999…999, up to 40 values); default "5 1 4 2 8".
           The 'Your array' field always shows the array that is drawn; «New array» fills it with the random values.
    target preset value to search for (linear / binary search)
-->
<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { shortcut, isToolPage, CONTROL_SEL } from '../../tools/asd/keys';
  import { toolUsed } from '../../lib/progress';
  import CodePanel from './asd/CodePanel.svelte';
  import { ALGOS, SEARCHES, C, INFO, steps, replay, explain, parseArray, randomArray, cProgram, type AlgoId, type Frame } from '../../tools/asd/sort';

  let { lang, algo: algoProp = 'bubble', input: inputProp = '', target }: { lang: 'uk' | 'en'; algo?: string; input?: string; target?: number | string } = $props();

  const T = {
    uk: {
      algo: 'Алгоритм', n: 'Кількість елементів', random: 'Новий масив', custom: 'Свій масив', apply: 'Застосувати', x: 'Шукане x',
      start: 'На початок', back: 'Назад', play: 'Пуск', pause: 'Пауза', step: 'Крок', end: 'В кінець', speed: 'Швидкість', perSec: 'кроків/с',
      keys: 'Клавіші: → крок, ← назад, пробіл або P — пуск/пауза, Home — на початок, End — в кінець (на кнопці пробіл натискає її)', out: 'Масив out',
      cmp: 'Порівняння', swaps: 'Обміни', writes: 'Присвоєння', stepN: 'Крок', bad: 'Введіть від 1 до 40 цілих чисел від −999 до 999 через пробіл.',
      best: 'Найкращий', avg: 'Середній', worst: 'Найгірший', mem: 'Додаткова пам’ять', stable: 'Стійке', inPlace: 'На місці', yes: 'так', no: 'ні',
      kNote: 'k = max − min + 1 (діапазон значень)', sortedNote: 'Для бінарного пошуку масив спершу відсортовано.', code: 'Код C', copy: 'Копіювати програму', copied: 'Скопійовано',
      names: { bubble: 'Бульбашкою', selection: 'Вибором', insertion: 'Вставками', merge: 'Злиттям', quick: 'Швидке (Ломуто)', counting: 'Підрахунком', heap: 'Пірамідальне', linear: 'Лінійний пошук', binary: 'Бінарний пошук' },
      groupSort: 'Сортування', groupSearch: 'Пошук',
      ready: 'Початковий стан', compare: (a: string, b: string) => `Порівнюємо ${a} і ${b}`,
      swap: 'Обмін', set: 'Запис', sorted: 'На своєму місці', found: (i: number) => `Знайдено: індекс ${i}`, notFound: 'Не знайдено: повертаємо −1', done: 'Відсортовано',
      count: 'count', aux: 'Масив count', bars: 'Стовпчики масиву',
    },
    en: {
      algo: 'Algorithm', n: 'Number of elements', random: 'New array', custom: 'Your array', apply: 'Apply', x: 'Search for x',
      start: 'Start', back: 'Back', play: 'Play', pause: 'Pause', step: 'Step', end: 'To the end', speed: 'Speed', perSec: 'steps/s',
      keys: 'Keys: → step, ← back, Space or P play/pause, Home start, End to the end (on a button Space presses it)', out: 'Array out',
      cmp: 'Comparisons', swaps: 'Swaps', writes: 'Assignments', stepN: 'Step', bad: 'Enter 1 to 40 integers from −999 to 999 separated by spaces.',
      best: 'Best', avg: 'Average', worst: 'Worst', mem: 'Extra memory', stable: 'Stable', inPlace: 'In place', yes: 'yes', no: 'no',
      kNote: 'k = max − min + 1 (value range)', sortedNote: 'Binary search needs a sorted array, so it was sorted first.', code: 'C code', copy: 'Copy program', copied: 'Copied',
      names: { bubble: 'Bubble sort', selection: 'Selection sort', insertion: 'Insertion sort', merge: 'Merge sort', quick: 'Quicksort (Lomuto)', counting: 'Counting sort', heap: 'Heap sort', linear: 'Linear search', binary: 'Binary search' },
      groupSort: 'Sorting', groupSearch: 'Searching',
      ready: 'Initial state', compare: (a: string, b: string) => `Compare ${a} and ${b}`,
      swap: 'Swap', set: 'Write', sorted: 'In its final place', found: (i: number) => `Found at index ${i}`, notFound: 'Not found: return −1', done: 'Sorted',
      count: 'count', aux: 'Array count', bars: 'Array bars',
    },
  }[lang];

  const isAlgo = (s: string): s is AlgoId => (ALGOS as string[]).includes(s);
  let algo = $state<AlgoId>(isAlgo(algoProp) ? algoProp : 'bubble');
  const DEFAULT = '5 1 4 2 8';
  const preset = parseArray(inputProp || DEFAULT) ?? parseArray(DEFAULT)!;
  let n = $state(preset.length);
  let arr = $state<number[]>(preset);
  let custom = $state(preset.join(' '));
  let customErr = $state(false);
  let x = $state<number>(target !== undefined && Number.isFinite(Number(target)) ? Number(target) : arr[Math.floor(arr.length / 2)]!);
  let speed = $state(6);
  let pos = $state(0);
  let playing = $state(false);
  let copied = $state(false);
  let usedKey = '';
  const uid = Math.random().toString(36).slice(2, 8);

  const search = $derived(SEARCHES.includes(algo));
  const base = $derived(algo === 'binary' ? [...arr].sort((p, q) => p - q) : arr);
  const xv = $derived(typeof x === 'number' && Number.isFinite(x) ? Math.trunc(x) : 0);
  const frames = $derived<Frame[]>(replay(base, steps(algo, base, xv)));
  const f = $derived(frames[Math.min(pos, frames.length - 1)]!);
  const last = $derived(frames.length - 1);
  const info = $derived(INFO[algo]);
  const code = $derived(C[algo].code);

  // reset playback whenever the inputs change
  $effect(() => { void frames; pos = 0; stop(); });
  onDestroy(() => { if (typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(raf); });

  function used() {
    const key = `${algo}|${arr.join(',')}|${xv}`;
    if (key !== usedKey) { usedKey = key; toolUsed(); }
  }
  // speed slider 1…20 → 1.5…200 steps per second (exponential); fast speeds skip frames visually
  const rate = $derived(Math.round(1.5 * Math.pow(200 / 1.5, (speed - 1) / 19) * 10) / 10);
  let raf = 0, lastT = 0, acc = 0;
  function stop() { playing = false; if (typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(raf); }
  function loop(t: number) {
    if (!playing) return;
    if (!lastT) lastT = t;
    acc += ((t - lastT) / 1000) * rate;
    lastT = t;
    const k = Math.floor(acc);
    if (k > 0) { acc -= k; pos = Math.min(last, pos + k); }
    if (pos >= last) { stop(); return; }
    raf = requestAnimationFrame(loop);
  }
  function togglePlay() {
    if (playing) { stop(); return; }
    used();
    if (pos >= last) pos = 0;
    playing = true;
    lastT = 0; acc = 1; // first step right away
    raf = requestAnimationFrame(loop);
  }
  function stepFwd() { stop(); used(); if (pos < last) pos++; }
  function stepBack() { stop(); if (pos > 0) pos--; }
  function toStart() { stop(); pos = 0; }
  function toEnd() { stop(); used(); pos = last; }
  // Shortcuts: listened on the document so they also work with nothing focused on the tool's own page;
  // fields and other tools keep their keys. Space on a focused button presses that button; «P» toggles play anywhere.
  let root: HTMLDivElement;
  function onKey(e: KeyboardEvent) {
    if (e.defaultPrevented) return;
    const t = e.target instanceof Element ? e.target : null;
    const a = shortcut({
      key: e.key, mod: e.altKey || e.ctrlKey || e.metaKey,
      inRoot: !!t && !!root && root.contains(t),
      onBody: !t || t === document.body || t === document.documentElement,
      isMain: isToolPage(location.pathname, 'sort-vis'),
      inField: !!t?.closest('input, select, textarea, [contenteditable="true"]'),
      ownUse: !!t?.closest('summary'),
      onControl: !!t?.closest(CONTROL_SEL),
    });
    if (!a) return;
    e.preventDefault();
    if (a === 'next') stepFwd(); else if (a === 'prev') stepBack(); else if (a === 'start') toStart(); else if (a === 'end') toEnd(); else togglePlay();
  }
  onMount(() => { document.addEventListener('keydown', onKey); return () => document.removeEventListener('keydown', onKey); });

  function newRandom() {
    arr = randomArray(n);
    custom = arr.join(' ');
    customErr = false;
    if (search) x = arr[Math.floor(Math.random() * arr.length)]!;
  }
  function onN() { newRandom(); }
  function applyCustom(e: SubmitEvent) {
    e.preventDefault();
    const a = parseArray(custom);
    customErr = !a;
    if (a) { arr = a; n = a.length; }
  }
  function onAlgo() { if (search && !arr.includes(x)) x = arr[Math.floor(arr.length / 2)]!; }
  async function copyProgram() {
    try { await navigator.clipboard.writeText(cProgram(algo)); copied = true; setTimeout(() => (copied = false), 1500); } catch { /* clipboard blocked */ }
  }

  // ---- drawing
  let cw = $state(0);
  const H = 176, TOP = 18, BOT = 16;
  const W = $derived(cw || 640);
  const bw = $derived(W / base.length);
  const lo = $derived(Math.min(0, ...base));
  const hi = $derived(Math.max(1, ...base));
  const hOf = (v: number) => Math.max(3, ((v - lo) / (hi - lo || 1)) * (H - TOP - BOT));
  const labels = $derived(base.length <= 20);
  function cls(i: number, fr: Frame): string {
    if (fr.found !== null && fr.found === i) return 'ok';
    if (fr.swap && (fr.swap[0] === i || fr.swap[1] === i)) return 'swap';
    if (fr.set === i) return 'swap';
    if (fr.cmp && (fr.cmp[0] === i || fr.cmp[1] === i)) return 'cmp';
    if (fr.sorted[i]) return 'ok';
    return '';
  }
  const dim = (i: number, fr: Frame) => !!fr.range && (i < fr.range[0] || i > fr.range[1]);

  const describe = $derived(explain(algo, f, lang));
  const varsText = $derived(Object.entries(f.vars).map(([k, v]) => `${k} = ${v}`).join(', '));
  const auxMin = $derived(algo === 'counting' ? Math.min(...base) : 0);
</script>

<div class="sv" bind:this={root}>
  <div class="row ctl">
    <label>{T.algo}
      <select bind:value={algo} onchange={onAlgo}>
        <optgroup label={T.groupSort}>{#each ALGOS.filter((a) => !SEARCHES.includes(a)) as a}<option value={a}>{T.names[a]}</option>{/each}</optgroup>
        <optgroup label={T.groupSearch}>{#each SEARCHES as a}<option value={a}>{T.names[a]}</option>{/each}</optgroup>
      </select>
    </label>
    <div class="n lab">
      <label for="sv-n-{uid}">{T.n}: <span aria-hidden="true">{n}</span></label>
      <input id="sv-n-{uid}" type="range" min="1" max="40" bind:value={n} onchange={onN} aria-valuetext={String(n)} />
    </div>
    <button onclick={newRandom}>{T.random}</button>
  </div>
  <form class="row ctl" onsubmit={applyCustom}>
    <label class="grow">{T.custom}
      <input type="text" bind:value={custom} placeholder="5 1 4 2 8" inputmode="text" spellcheck="false" aria-invalid={customErr} aria-describedby={customErr ? 'sv-err' : undefined} />
    </label>
    <button type="submit">{T.apply}</button>
    {#if search}
      <label class="xin">{T.x}
        <input type="number" bind:value={x} min="-999" max="999" step="1" />
      </label>
    {/if}
  </form>
  {#if customErr}<p class="bad small" id="sv-err">{T.bad}</p>{/if}

  <div class="row ctl play">
    <button onclick={toStart} disabled={pos === 0}>{T.start}</button>
    <button onclick={stepBack} disabled={pos === 0}>{T.back}</button>
    <button class="primary" onclick={togglePlay} aria-pressed={playing}>{playing ? T.pause : T.play}</button>
    <button onclick={stepFwd} disabled={pos >= last}>{T.step}</button>
    <button onclick={toEnd} disabled={pos >= last}>{T.end}</button>
    <div class="speed lab">
      <label for="sv-sp-{uid}">{T.speed}: <span aria-hidden="true">{rate} {T.perSec}</span></label>
      <input id="sv-sp-{uid}" type="range" min="1" max="20" bind:value={speed} aria-valuetext="{rate} {T.perSec}" />
    </div>
  </div>

  <div class="grid">
    <div class="vis">
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="plot" bind:clientWidth={cw} tabindex="0" aria-describedby="sv-keys-{uid}">
      <svg viewBox="0 0 {W} {H}" width={W} height={H} role="img" aria-label="{T.bars}: {f.a.join(', ')}">
        {#each f.a as v, i}
          {@const h = hOf(v)}
          <g class="bar {cls(i, f)}" class:dim={dim(i, f)} class:mark={f.mark === i}>
            <rect x={i * bw + bw * 0.1} y={H - BOT - h} width={bw * 0.8} height={h} rx="2" />
            {#if labels}
              <text x={i * bw + bw / 2} y={H - BOT - h - 4} text-anchor="middle" class="val" style:font-size="{Math.min(11, bw / (String(v).length * 0.62))}px">{v}</text>
              <text x={i * bw + bw / 2} y={H - 3} text-anchor="middle" class="idx">{i}</text>
            {/if}
          </g>
        {/each}
      </svg>
      </div>
      {#if f.aux && f.aux.length <= 40}
        <div class="aux" aria-label={T.aux}>
          {#each f.aux as c, i}
            <span class="cell" class:hit={f.auxHit === i}><small>{i + auxMin}</small>{c}</span>
          {/each}
        </div>
      {/if}
      {#if f.out}
        <div class="aux" aria-label={T.out}>
          {#each f.out as c, i}
            <span class="cell" class:hit={f.outHit === i}><small>{i}</small>{c ?? '·'}</span>
          {/each}
        </div>
      {/if}
      <p class="msg" aria-live={playing ? 'off' : 'polite'}>{describe}</p>
      {#if varsText}<p class="vars"><code>{varsText}</code></p>{/if}
      <p class="counters">
        <span>{T.cmp}: <b>{f.comparisons}</b></span>
        {#if !search}<span>{T.swaps}: <b>{f.swaps}</b></span><span>{T.writes}: <b>{f.writes}</b></span>{/if}
        <span class="muted">{T.stepN} {pos} / {last}</span>
      </p>
      {#if algo === 'binary'}<p class="muted small">{T.sortedNote}</p>{/if}
      <table class="cx">
        <tbody>
          <tr><th scope="row">{T.best}</th><td>{info.best}</td><th scope="row">{T.avg}</th><td>{info.avg}</td></tr>
          <tr><th scope="row">{T.worst}</th><td>{info.worst}</td><th scope="row">{T.mem}</th><td>{info.memory}</td></tr>
          {#if !search}
            <tr><th scope="row">{T.stable}</th><td>{info.stable === null ? '—' : info.stable ? T.yes : T.no}</td><th scope="row">{T.inPlace}</th><td>{info.inPlace ? T.yes : T.no}</td></tr>
          {/if}
        </tbody>
      </table>
      {#if algo === 'counting'}<p class="muted small">{T.kNote}</p>{/if}
      <p class="muted small" id="sv-keys-{uid}">{T.keys}</p>
    </div>
    <div class="src">
      <CodePanel {code} line={f.line} label="{T.code}: {T.names[algo]}" />
      <button class="copy" onclick={copyProgram}>{copied ? T.copied : T.copy}</button>
    </div>
  </div>
</div>

<style>
  .sv { container-type: inline-size; }
  .ctl { margin-bottom: 0.5rem; }
  .ctl label, .ctl .lab { display: flex; flex-direction: column; font-size: 0.82rem; color: var(--muted); gap: 0.15rem; }
  .ctl label > :global(input), .ctl label > select, .lab input { color: var(--fg); }
  .lab label { font-size: inherit; }
  .grow { flex: 1 1 12rem; }
  .grow input { width: 100%; font-family: var(--mono); }
  .xin input { width: 6rem; }
  .n input, .speed input { width: 9rem; padding: 0; }
  .play { align-items: flex-end; }
  .grid { display: grid; gap: 0.8rem; grid-template-columns: minmax(0, 1fr); }
  @container (min-width: 760px) { .grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
  .plot { background: var(--bg); border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; }
  svg { display: block; }
  .bar rect { fill: var(--muted); transition: fill 0.15s; }
  .bar.cmp rect { fill: var(--accent); }
  .bar.swap rect { fill: var(--bad); }
  .bar.ok rect { fill: var(--ok); }
  .bar.mark rect { stroke: var(--fg); stroke-width: 2; stroke-dasharray: 4 2; }
  .bar.dim { opacity: 0.3; }
  text { font-family: var(--mono); font-size: 11px; }
  .val { fill: var(--fg); }
  .idx { fill: var(--muted); font-size: 9px; }
  .aux { display: flex; flex-wrap: wrap; gap: 2px; margin-top: 0.4rem; font: 12px var(--mono); }
  .cell { display: inline-flex; flex-direction: column; align-items: center; min-width: 1.8rem; padding: 1px 2px; border: 1px solid var(--line); border-radius: 3px; }
  .cell small { color: var(--muted); font-size: 9px; }
  .cell.hit { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 20%, transparent); }
  .msg { min-height: 1.6em; margin: 0.4rem 0 0.1rem; font-weight: 600; }
  .vars { margin: 0; font-size: 0.85rem; }
  .counters { display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; font-size: 0.9rem; margin: 0.4rem 0; font-variant-numeric: tabular-nums; }
  .cx { font-size: 0.8rem; margin: 0.4rem 0; }
  .cx th, .cx td { padding: 0.2rem 0.4rem; }
  .cx th { font-weight: 400; color: var(--muted); background: none; }
  .cx td { font-family: var(--mono); }
  .small { font-size: 0.82rem; margin: 0.2rem 0; }
  .copy { margin-top: 0.4rem; font-size: 0.85rem; }
  .plot:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  @media (pointer: coarse) { button, select, .ctl input[type='text'], .ctl input[type='number'] { min-height: 44px; } input[type='range'] { min-height: 44px; } }
  @media (prefers-reduced-motion: reduce) { .bar rect { transition: none; } }
</style>
