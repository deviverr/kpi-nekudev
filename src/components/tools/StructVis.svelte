<!--
  Data structures visualizer (tool id `structures-vis`).
  Props:
    lang       'uk' | 'en'
    structure  preset: 'stack' | 'queue' | 'list' | 'bst' | 'heap' | 'hash' (default 'stack')
    values     optional preset values inserted at start without animation, e.g. "50 30 70 20 40"
    m          optional hash table size: 5 | 7 | 11 | 13 (default 7)
  Keys (focus inside the tool, or nothing focused on /tools/structures-vis/): → step, ← back, Space or P play/pause
  (Space on a focused button presses that button), Home start, End to the end.
-->
<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { shortcut, isToolPage, CONTROL_SEL } from '../../tools/asd/keys';
  import { toolUsed } from '../../lib/progress';
  import CodePanel from './asd/CodePanel.svelte';
  import {
    STRUCTS, OPS, HASH_SIZES, STACK_CAP, QUEUE_CAP, initial, apply, cCode, bstLayout, heapLayout, hashCount,
    type StructId, type State, type SFrame, type Hl, type Mark, type StackS, type QueueS, type ListS, type BstS, type HeapS, type HashS,
  } from '../../tools/asd/structs';

  let { lang, structure = 'stack', values = '', m: mProp = 7 }: { lang: 'uk' | 'en'; structure?: string; values?: string; m?: number | string } = $props();

  const T = {
    uk: {
      structure: 'Структура', x: 'Значення x', k: 'Після k', m: 'Розмір m', fill: 'Заповнити', clear: 'Очистити',
      start: 'На початок', back: 'Назад', play: 'Пуск', pause: 'Пауза', step: 'Крок', end: 'В кінець', speed: 'Швидкість',
      keys: 'Клавіші: → крок, ← назад, пробіл або P — пуск/пауза, Home — на початок, End — в кінець (на кнопці пробіл натискає її)',
      names: { stack: 'Стек (масив)', queue: 'Черга (кільцевий буфер)', list: 'Однозв’язний список', bst: 'Бінарне дерево пошуку', heap: 'Бінарна купа (min)', hash: 'Хеш-таблиця (ланцюжки)' },
      inorder: 'Симетричний обхід', preorder: 'Прямий обхід', postorder: 'Зворотний обхід',
      empty: 'Структура порожня. Введіть значення й виберіть операцію.', badX: 'Введіть ціле число від −999 до 999.',
      limit: 'Досягнуто межі для наочного показу.', out: 'Вивід', ptr: 'Вказівники', load: 'Коефіцієнт заповнення', code: 'Код C', array: 'Масив',
      result: 'Результат', filled: 'Додано випадкові значення', ops: 'Операції',
    },
    en: {
      structure: 'Structure', x: 'Value x', k: 'After k', m: 'Size m', fill: 'Fill', clear: 'Clear',
      start: 'Start', back: 'Back', play: 'Play', pause: 'Pause', step: 'Step', end: 'To the end', speed: 'Speed',
      keys: 'Keys: → step, ← back, Space or P play/pause, Home start, End to the end (on a button Space presses it)',
      names: { stack: 'Stack (array)', queue: 'Queue (circular buffer)', list: 'Singly linked list', bst: 'Binary search tree', heap: 'Binary min-heap', hash: 'Hash table (chaining)' },
      inorder: 'In-order', preorder: 'Pre-order', postorder: 'Post-order',
      empty: 'The structure is empty. Enter a value and choose an operation.', badX: 'Enter an integer from −999 to 999.',
      limit: 'Visualisation limit reached.', out: 'Output', ptr: 'Pointers', load: 'Load factor', code: 'C code', array: 'Array',
      result: 'Result', filled: 'Random values added', ops: 'Operations',
    },
  }[lang];

  const OP_LABEL: Record<StructId, Record<string, string>> = {
    stack: { push: 'push(x)', pop: 'pop()', peek: 'peek()' },
    queue: { enqueue: 'enqueue(x)', dequeue: 'dequeue()' },
    list: { front: 'push_front(x)', back: 'push_back(x)', after: 'insert_after(k, x)', remove: 'remove_value(x)', search: 'search(x)' },
    bst: { insert: 'insert(x)', search: 'search(x)', remove: 'delete_node(x)', inorder: T.inorder, preorder: T.preorder, postorder: T.postorder },
    heap: { insert: 'heap_insert(x)', extract: 'extract_min()' },
    hash: { insert: 'ht_insert(x)', search: 'ht_search(x)', remove: 'ht_delete(x)' },
  };
  const LIMIT: Partial<Record<StructId, number>> = { list: 16, bst: 31, hash: 40 };

  const uid = $props.id();
  const isStruct = (s: string): s is StructId => (STRUCTS as string[]).includes(s);
  let sid = $state<StructId>(isStruct(structure) ? structure : 'stack');
  let hashM = $state<number>(HASH_SIZES.includes(Number(mProp)) ? Number(mProp) : 7);
  let xIn = $state<number | null>(null);
  let kIn = $state<number | null>(null);
  let err = $state('');
  let speed = $state(5);
  let playing = $state(false);
  let pos = $state(0);
  let cur: State = initial(sid, hashM);
  let timeline = $state<SFrame[]>([]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(timer));

  const startFrame = (s: State, msg = T.empty): SFrame => ({ s, line: 0, msg: { uk: msg, en: msg }, hl: {} });

  function reset(preset = '') {
    stop();
    cur = initial(sid, hashM);
    const vals = preset.split(/[\s,;]+/).filter((t) => /^-?\d+$/.test(t)).map(Number).filter((v) => Math.abs(v) <= 999);
    for (const v of vals) cur = apply(sid, cur, OPS[sid][0]!.id, v).state;
    timeline = [startFrame(cur, vals.length ? T.filled : T.empty)];
    pos = 0;
  }
  reset(values);

  const f = $derived(timeline[Math.min(pos, timeline.length - 1)]!);
  const last = $derived(timeline.length - 1);
  const code = $derived(cCode(sid, hashM).code);

  function size(s: State): number {
    switch (sid) {
      case 'list': return (s as ListS).nodes.length;
      case 'bst': return Object.keys((s as BstS).n).length;
      case 'hash': return hashCount(s as HashS);
      default: return 0;
    }
  }
  const valid = (v: number | null): v is number => typeof v === 'number' && Number.isInteger(v) && Math.abs(v) <= 999;

  function run(op: string, args: number) {
    err = '';
    if (args >= 1 && !valid(xIn)) { err = T.badX; return; }
    if (args === 2 && !valid(kIn)) { err = T.badX; return; }
    const grows = ['push', 'enqueue', 'front', 'back', 'after', 'insert'].includes(op);
    const lim = LIMIT[sid];
    if (grows && lim && size(cur) >= lim) { err = T.limit; return; }
    // list insert_after(k, x): logic takes (key, value)
    const r = args === 2 ? apply(sid, cur, op, kIn!, xIn!) : apply(sid, cur, op, xIn ?? 0);
    cur = r.state;
    stop();
    const from = timeline.length;
    timeline = [...timeline, ...r.frames];
    pos = from;
    toolUsed();
    play();
  }
  function fill() {
    err = '';
    const count = { stack: 4, queue: 4, list: 5, bst: 7, heap: 7, hash: 8 }[sid];
    const lim = LIMIT[sid] ?? Infinity;
    for (let i = 0; i < count && size(cur) < lim; i++) {
      const v = sid === 'bst' || sid === 'heap' ? 1 + Math.floor(Math.random() * 99) : Math.floor(Math.random() * 50);
      cur = apply(sid, cur, OPS[sid][0]!.id, v).state;
    }
    stop();
    timeline = [...timeline, startFrame(cur, T.filled)];
    pos = timeline.length - 1;
  }
  function onStruct() { err = ''; reset(); }

  function stop() { playing = false; clearTimeout(timer); }
  function tick() {
    if (pos >= last) { stop(); return; }
    pos++;
    timer = setTimeout(tick, Math.round(2400 / speed));
  }
  function play() { playing = true; clearTimeout(timer); timer = setTimeout(tick, Math.round(2400 / speed)); }
  function togglePlay() { if (playing) stop(); else { if (pos >= last) return; play(); } }
  function stepFwd() { stop(); if (pos < last) pos++; }
  function stepBack() { stop(); if (pos > 0) pos--; }
  function toStart() { stop(); pos = 0; }
  function toEnd() { stop(); pos = last; }
  // Shortcuts, same rules as the sorting visualizer: listened on the document so they also work with nothing focused on
  // the tool's own page; fields and other tools keep their keys; Space on a focused button presses that button.
  let root: HTMLDivElement;
  function onKey(e: KeyboardEvent) {
    if (e.defaultPrevented) return;
    const t = e.target instanceof Element ? e.target : null;
    const a = shortcut({
      key: e.key, mod: e.altKey || e.ctrlKey || e.metaKey,
      inRoot: !!t && !!root && root.contains(t),
      onBody: !t || t === document.body || t === document.documentElement,
      isMain: isToolPage(location.pathname, 'structures-vis'),
      inField: !!t?.closest('input, select, textarea, [contenteditable="true"]'),
      ownUse: !!t?.closest('summary'),
      onControl: !!t?.closest(CONTROL_SEL),
    });
    if (!a) return;
    e.preventDefault();
    if (a === 'next') stepFwd(); else if (a === 'prev') stepBack(); else if (a === 'start') toStart(); else if (a === 'end') toEnd(); else togglePlay();
  }
  onMount(() => { document.addEventListener('keydown', onKey); return () => document.removeEventListener('keydown', onKey); });
  function onSubmit(e: SubmitEvent) { e.preventDefault(); const d = OPS[sid].find((o) => o.args === 1); if (d) run(d.id, 1); }

  // ---- drawing helpers
  const mk = (hl: Hl, id: number): Mark | '' => (hl.mark?.[id] as Mark | undefined) ?? '';
  const ptrsAt = (hl: Hl, id: number) => Object.entries(hl.ptr ?? {}).filter(([, v]) => v === id).map(([k]) => k).join(', ');
  const ptrText = $derived(Object.entries(f.hl.ptr ?? {}).filter(([, v]) => v === null).map(([k]) => `${k} = NULL`).join(', '));

  // tree geometry (BST and heap)
  const TX = 40, TY = 54, R = 16;
  type TreeView = { nodes: { id: number; key: number; x: number; y: number }[]; edges: { x1: number; y1: number; x2: number; y2: number }[]; w: number; h: number };
  function bstView(s: BstS): TreeView {
    const pos = bstLayout(s);
    const P = (id: number) => { const p = pos.get(id)!; return { x: 26 + p.x * TX, y: 30 + p.y * TY }; };
    const nodes = [...pos.keys()].map((id) => ({ id, key: s.n[id]!.key, ...P(id) }));
    const edges: TreeView['edges'] = [];
    for (const id of pos.keys()) for (const c of [s.n[id]!.left, s.n[id]!.right]) if (c !== null && pos.has(c)) { const a = P(id), b = P(c); edges.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y }); }
    const maxX = Math.max(0, ...[...pos.values()].map((p) => p.x)), maxY = Math.max(0, ...[...pos.values()].map((p) => p.y));
    return { nodes, edges, w: 52 + maxX * TX, h: 60 + maxY * TY };
  }
  function heapView(a: number[]): TreeView {
    const pos = heapLayout(a.length);
    const P = (i: number) => { const p = pos.get(i)!; return { x: 26 + p.x * TX, y: 30 + p.y * TY }; };
    const nodes = a.map((key, id) => ({ id, key, ...P(id) }));
    const edges = a.slice(1).map((_, k) => { const i = k + 1, pa = P((i - 1) >> 1), b = P(i); return { x1: pa.x, y1: pa.y, x2: b.x, y2: b.y }; });
    const n = a.length;
    return { nodes, edges, w: Math.max(52 + (n - 1) * TX, n * 36 + 20), h: 60 + Math.max(0, Math.floor(Math.log2(n || 1))) * TY };
  }
  const tree = $derived(sid === 'bst' ? bstView(f.s as BstS) : sid === 'heap' ? heapView((f.s as HeapS).data) : null);

  // list geometry
  const LX = 84, LW = 56, LH = 30;
  const lx = (i: number) => 64 + i * LX;
  const listView = $derived.by(() => {
    if (sid !== 'list') return null;
    const s = f.s as ListS;
    const idx = new Map(s.nodes.map((n, i) => [n.id, i]));
    let pend: { x: number; val: number; id: number; nextX: number | null } | null = null;
    if (s.pending) {
      const p = s.pending;
      const x = p.after !== null && idx.has(p.after) ? lx(idx.get(p.after)!) + LX / 2 : p.where === 'front' ? 20 : lx(s.nodes.length);
      pend = { x, val: p.val, id: p.id, nextX: p.next !== null && idx.has(p.next) ? lx(idx.get(p.next)!) : null };
    }
    return { nodes: s.nodes, pend, w: lx(s.nodes.length + 1) + 30 };
  });

  // hash geometry
  const HX = 70, HW = 50, HRow = 38;
  const hashView = $derived.by(() => {
    if (sid !== 'hash') return null;
    const s = f.s as HashS;
    const maxLen = Math.max(1, ...s.table.map((c) => c.length)) + (s.pending ? 1 : 0);
    return { s, w: 90 + maxLen * HX + 40, h: s.m * HRow + 16 };
  });

  const outText = $derived(f.out !== undefined ? f.out : '');
</script>

<div class="stv" bind:this={root}>
  <div class="row ctl">
    <label>{T.structure}
      <select bind:value={sid} onchange={onStruct}>
        {#each STRUCTS as s}<option value={s}>{T.names[s]}</option>{/each}
      </select>
    </label>
    {#if sid === 'hash'}
      <label>{T.m}
        <select bind:value={hashM} onchange={onStruct}>{#each HASH_SIZES as v}<option value={v}>{v}</option>{/each}</select>
      </label>
    {/if}
  </div>
  <form class="row ctl" onsubmit={onSubmit}>
    {#if sid === 'list'}
      <label class="num">{T.k}<input type="number" bind:value={kIn} min="-999" max="999" step="1" /></label>
    {/if}
    {#if OPS[sid].some((o) => o.args > 0)}
      <label class="num">{T.x}<input type="number" bind:value={xIn} min="-999" max="999" step="1" aria-invalid={!!err} aria-describedby={err ? `${uid}-err` : undefined} /></label>
    {/if}
    <div class="row ops" role="group" aria-label={T.ops}>
      {#each OPS[sid] as o}
        <button type="button" class:code-btn={o.args > 0 || sid !== 'bst'} onclick={() => run(o.id, o.args)}>{OP_LABEL[sid][o.id]}</button>
      {/each}
    </div>
  </form>
  <div class="row ctl">
    <button type="button" onclick={fill}>{T.fill}</button>
    <button type="button" onclick={() => reset()}>{T.clear}</button>
  </div>
  {#if err}<p class="bad small" id="{uid}-err" role="alert">{err}</p>{/if}

  <div class="row ctl play">
    <button onclick={toStart} disabled={pos === 0} aria-keyshortcuts="Home">{T.start}</button>
    <button onclick={stepBack} disabled={pos === 0} aria-keyshortcuts="ArrowLeft">{T.back}</button>
    <button class="primary" onclick={togglePlay} aria-pressed={playing} disabled={!playing && pos >= last} aria-keyshortcuts="Space P">{playing ? T.pause : T.play}</button>
    <button onclick={stepFwd} disabled={pos >= last} aria-keyshortcuts="ArrowRight">{T.step}</button>
    <button onclick={toEnd} disabled={pos >= last} aria-keyshortcuts="End">{T.end}</button>
    <label class="speed">{T.speed}<input type="range" min="1" max="10" bind:value={speed} /></label>
  </div>

  <div class="grid">
    <div class="vis">
      <p class="msg" class:ok={f.ok === true} class:bad={f.ok === false} aria-live={playing ? 'off' : 'polite'}>{f.msg[lang]}</p>
      <div class="canvas">
        {#if sid === 'stack'}
          {@const s = f.s as StackS}
          <svg width="230" height={STACK_CAP * 30 + 34} role="img" aria-label="{T.names.stack}: {s.data.slice(0, s.top + 1).join(', ')}">
            {#each s.data as v, i}
              {@const y = 10 + (STACK_CAP - 1 - i) * 30}
              <text x="42" y={y + 19} text-anchor="end" class="idx">{i}</text>
              <rect x="50" y={y} width="74" height="28" class="cell {mk(f.hl, i)}" class:stale={i > s.top} />
              {#if v !== null}<text x="87" y={y + 19} text-anchor="middle" class="v" class:stale={i > s.top}>{v}</text>{/if}
              {#if i === s.top}<text x="132" y={y + 19} class="ptr">← top = {s.top}</text>{/if}
            {/each}
            {#if s.top === -1}<text x="50" y={STACK_CAP * 30 + 28} class="ptr">top = −1</text>{/if}
          </svg>
        {:else if sid === 'queue'}
          {@const q = f.s as QueueS}
          {@const live = (i: number) => (i - q.head + QUEUE_CAP) % QUEUE_CAP < q.count}
          <svg width={QUEUE_CAP * 46 + 24} height="108" role="img" aria-label="{T.names.queue}">
            {#each q.data as v, i}
              {@const x = 12 + i * 46}
              <rect x={x} y="38" width="44" height="34" class="cell {mk(f.hl, i)}" class:stale={!live(i)} />
              {#if v !== null}<text x={x + 22} y="60" text-anchor="middle" class="v" class:stale={!live(i)}>{v}</text>{/if}
              <text x={x + 22} y="88" text-anchor="middle" class="idx">{i}</text>
              {#if i === q.head || i === q.tail}
                <text x={x + 22} y="28" text-anchor="middle" class="ptr">{[i === q.head ? 'head' : '', i === q.tail ? 'tail' : ''].filter(Boolean).join(',')}</text>
                <text x={x + 22} y="36" text-anchor="middle" class="ptr" aria-hidden="true">↓</text>
              {/if}
            {/each}
            <text x="12" y="104" class="idx">count = {q.count}</text>
          </svg>
        {:else if sid === 'list' && listView}
          {@const L = listView}
          <svg width={L.w} height={L.pend ? 150 : 90} role="img" aria-label="{T.names.list}: {L.nodes.map((n) => n.val).join(' → ')}">
            <defs><marker id="{uid}-ar" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L8 4 L0 8 z" fill="var(--muted)" /></marker></defs>
            <text x="4" y="55" class="ptr">head</text>
            <line x1="38" y1="51" x2={lx(0) - 2} y2="51" class="edge" marker-end="url(#{uid}-ar)" />
            {#each L.nodes as nd, i}
              {@const x = lx(i)}
              {@const p = ptrsAt(f.hl, nd.id)}
              <rect x={x} y="36" width={LW} height={LH} class="cell {mk(f.hl, nd.id)}" />
              <line x1={x + 36} y1="36" x2={x + 36} y2={36 + LH} class="sep" />
              <text x={x + 18} y="56" text-anchor="middle" class="v">{nd.val}</text>
              <circle cx={x + 46} cy="51" r="2.5" class="dot" />
              <line x1={x + 46} y1="51" x2={x + LX - 2} y2="51" class="edge" marker-end="url(#{uid}-ar)" />
              {#if p}<text x={x + LW / 2} y="26" text-anchor="middle" class="ptr">{p}</text>{/if}
            {/each}
            <text x={lx(L.nodes.length) + 2} y="56" class="idx">NULL</text>
            {#if L.pend}
              {@const pd = L.pend}
              {@const p = ptrsAt(f.hl, pd.id)}
              <rect x={pd.x} y="104" width={LW} height={LH} class="cell new pend" />
              <line x1={pd.x + 36} y1="104" x2={pd.x + 36} y2={104 + LH} class="sep" />
              <text x={pd.x + 18} y="124" text-anchor="middle" class="v">{pd.val}</text>
              {#if pd.nextX !== null}
                <line x1={pd.x + 46} y1="104" x2={pd.nextX + 20} y2={36 + LH + 2} class="edge" marker-end="url(#{uid}-ar)" />
              {:else}
                <text x={pd.x + LW + 4} y="124" class="idx">NULL</text>
              {/if}
              {#if p}<text x={pd.x + LW / 2} y="146" text-anchor="middle" class="ptr">{p}</text>{/if}
            {/if}
          </svg>
        {:else if tree}
          {@const tv = tree}
          {#if tv.nodes.length}
            <!-- scales down to the canvas width (viewBox); below 55 % it stops shrinking and the canvas scrolls instead -->
            <svg class="fit" viewBox="0 0 {tv.w} {tv.h}" width={tv.w} height={tv.h} style:min-width="{Math.min(tv.w, Math.round(tv.w * 0.55))}px" role="img" aria-label="{T.names[sid]}: {tv.nodes.map((n) => n.key).join(', ')}">
              {#each tv.edges as e}<line x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} class="edge" />{/each}
              {#each tv.nodes as nd (nd.id)}
                {@const p = ptrsAt(f.hl, nd.id)}
                <circle cx={nd.x} cy={nd.y} r={R} class="node {mk(f.hl, nd.id)}" />
                <text x={nd.x} y={nd.y + 4} text-anchor="middle" class="v" style:font-size="{String(nd.key).length > 3 ? 9 : 12}px">{nd.key}</text>
                {#if p}<text x={nd.x} y={nd.y - R - 4} text-anchor="middle" class="ptr">{p}</text>{/if}
              {/each}
            </svg>
          {:else}
            <p class="muted small">NULL</p>
          {/if}
          {#if sid === 'heap'}
            {@const a = (f.s as HeapS).data}
            <svg width={Math.max(60, a.length * 36 + 20)} height="56" role="img" aria-label="{T.array}: {a.join(', ')}">
              {#each a as v, i}
                <rect x={10 + i * 36} y="4" width="34" height="28" class="cell {mk(f.hl, i)}" />
                <text x={27 + i * 36} y="23" text-anchor="middle" class="v" style:font-size="{String(v).length > 3 ? 9 : 12}px">{v}</text>
                <text x={27 + i * 36} y="48" text-anchor="middle" class="idx">{i}</text>
              {/each}
              {#if !a.length}<text x="10" y="23" class="idx">size = 0</text>{/if}
            </svg>
          {/if}
        {:else if hashView}
          {@const H = hashView}
          <svg width={H.w} height={H.h} role="img" aria-label={T.names.hash}>
            <defs><marker id="{uid}-ar2" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L8 4 L0 8 z" fill="var(--muted)" /></marker></defs>
            {#each H.s.table as chain, b}
              {@const y = 12 + b * HRow}
              {@const off = H.s.pending && H.s.pending.bucket === b ? 1 : 0}
              <rect x="6" y={y} width="44" height="28" class="cell" class:hot={f.hl.bucket === b} />
              <text x="28" y={y + 19} text-anchor="middle" class="idx">[{b}]</text>
              {#if chain.length && off}
                <path d="M50 {y + 10} C 80 {y - 14}, {86 + HX - 40} {y - 14}, {86 + HX - 2} {y + 8}" class="edge" marker-end="url(#{uid}-ar2)" />
              {:else if chain.length}
                <line x1="50" y1={y + 14} x2={84} y2={y + 14} class="edge" marker-end="url(#{uid}-ar2)" />
              {:else}
                <text x="58" y={y + 19} class="idx">NULL</text>
              {/if}
              {#if off && H.s.pending}
                <rect x="86" y={y} width={HW} height="28" class="cell new pend" />
                <text x={86 + HW / 2} y={y + 19} text-anchor="middle" class="v">{H.s.pending.key}</text>
                {#if H.s.pending.linked && chain.length}<line x1={86 + HW} y1={y + 14} x2={86 + HX - 2} y2={y + 14} class="edge" marker-end="url(#{uid}-ar2)" />{/if}
                {#if !chain.length}<text x={86 + HW + 4} y={y + 19} class="idx">{H.s.pending.linked ? 'NULL' : ''}</text>{/if}
              {/if}
              {#each chain as nd, i}
                {@const x = 86 + (i + off) * HX}
                {@const p = ptrsAt(f.hl, nd.id)}
                <rect x={x} y={y} width={HW} height="28" class="cell {mk(f.hl, nd.id)}" />
                <text x={x + HW / 2} y={y + 19} text-anchor="middle" class="v">{nd.key}</text>
                {#if i < chain.length - 1}<line x1={x + HW} y1={y + 14} x2={x + HX - 2} y2={y + 14} class="edge" marker-end="url(#{uid}-ar2)" />{/if}
                {#if p}<text x={x + HW + 3} y={y + 10} class="ptr">{p}</text>{/if}
              {/each}
            {/each}
          </svg>
        {/if}
      </div>
      {#if ptrText}<p class="small"><code>{ptrText}</code></p>{/if}
      {#if outText}<p class="small">{#if sid === 'bst'}{T.out}: {/if}<code>{sid === 'bst' ? outText : `*x = ${outText}`}</code></p>{/if}
      {#if sid === 'hash' && hashView}
        {@const n = hashCount(hashView.s)}
        <p class="small">{T.load}: α = n / m = {n} / {hashView.s.m} = {(n / hashView.s.m).toFixed(2)}</p>
      {/if}
      <p class="muted small">{pos} / {last}</p>
      <p class="muted small">{T.keys}</p>
    </div>
    <div class="src">
      <CodePanel {code} line={f.line} label="{T.code}: {T.names[sid]}" />
    </div>
  </div>
</div>

<style>
  .stv { container-type: inline-size; }
  .ctl { margin-bottom: 0.5rem; align-items: flex-end; }
  .ctl label { display: flex; flex-direction: column; font-size: 0.82rem; color: var(--muted); gap: 0.15rem; }
  .ctl label > input, .ctl label > select { color: var(--fg); }
  .num input { width: 6.5rem; }
  .speed input { width: 8rem; padding: 0; }
  .ops { gap: 0.4rem; }
  .code-btn { font-family: var(--mono); font-size: 0.85rem; }
  .grid { display: grid; gap: 0.8rem; grid-template-columns: minmax(0, 1fr); }
  @container (min-width: 760px) { .grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
  .canvas { overflow-x: auto; background: var(--bg); border: 1px solid var(--line); border-radius: var(--radius); padding: 0.4rem; min-height: 4rem; }
  svg { display: block; }
  svg.fit { max-width: 100%; height: auto; }
  .msg { min-height: 1.6em; margin: 0 0 0.4rem; font-weight: 600; }
  .small { font-size: 0.85rem; margin: 0.3rem 0; }
  text { font-family: var(--mono); }
  .v { fill: var(--fg); font-size: 12px; }
  .idx { fill: var(--muted); font-size: 11px; }
  .ptr { fill: var(--accent); font-size: 11px; font-weight: 600; }
  .cell, .node { fill: var(--bg2); stroke: var(--muted); stroke-width: 1.2; transition: fill 0.15s, stroke 0.15s; }
  .stale { opacity: 0.4; }
  .sep { stroke: var(--muted); stroke-width: 1; }
  .dot { fill: var(--muted); }
  .edge { stroke: var(--muted); stroke-width: 1.3; fill: none; }
  .hot { fill: color-mix(in srgb, var(--accent) 22%, var(--bg2)); stroke: var(--accent); stroke-width: 2; }
  .ok:is(rect, circle) { fill: color-mix(in srgb, var(--ok) 22%, var(--bg2)); stroke: var(--ok); stroke-width: 2; }
  .bad:is(rect, circle) { fill: color-mix(in srgb, var(--bad) 22%, var(--bg2)); stroke: var(--bad); stroke-width: 2; }
  .new { stroke: var(--accent); stroke-width: 2; stroke-dasharray: 4 3; }
  .pend { fill: var(--bg2); }
  @media (pointer: coarse) { button, select, .ctl input { min-height: 44px; } }
  @media (prefers-reduced-motion: reduce) { .cell, .node { transition: none; } }
</style>
