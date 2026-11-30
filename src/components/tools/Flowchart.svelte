<!--
  Flowchart ("Алгоритм → блок-схема") per ДСТУ ISO 5807:2016 / ГОСТ 19.701-90.
  Props:
    lang       'uk' | 'en'
    code?      C source to start from (default: read n, sum 1..n with for, print)
    stdin?     input for step-by-step execution (default "5")
    forStyle?  'limit' (ISO 5807 loop limit pair, default) | 'hex' (модифікатор)
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { parseProgram, locate, template, insertAfter, insertInto, remove, move, validate, walkNodes, type Program, type Node, type NodeK, type StmtKind } from '../../tools/flowchart/tree';
  import { generateC } from '../../tools/flowchart/gen';
  import { trace as runTrace, type Trace } from '../../tools/flowchart/interp';
  import { layout, WORDS } from '../../tools/flowchart/layout';
  import { toSvg } from '../../tools/flowchart/svg';
  import { DEFAULT_CODE } from '../../tools/flowchart/example';
  import { toolUsed } from '../../lib/progress';

  let { lang, code = DEFAULT_CODE, stdin = '5', forStyle = 'limit' }: { lang: 'uk' | 'en'; code?: string; stdin?: string; forStyle?: 'limit' | 'hex' } = $props();

  const T = {
    uk: {
      code: 'Код C', toChart: 'C → блок-схема', toC: 'Блок-схема → C', line: 'рядок',
      forStyle: 'Цикл for', limit: 'межа циклу', hex: 'модифікатор', split: 'Розбити на колонки', fit: 'За шириною',
      svg: 'SVG', png: 'PNG', diagram: 'Блок-схема. Виберіть блок, щоб редагувати; Delete — видалити.',
      vars: 'Змінні без початкового значення', varsHint: 'через «;», напр. int n; double x',
      text: 'Текст блока (C)', cond: 'Умова', init: 'Ініціалізація', step: 'Зміна', ret: 'Значення return', comment: 'Коментар',
      up: '↑ Вище', down: '↓ Нижче', del: 'Видалити', add: 'Додати блок', after: 'після', inside: 'усередину', inYes: 'у гілку «так»', inNo: 'у гілку «ні»', addAtStart: 'на початок',
      kinds: { proc: 'Дія', in: 'Введення', out: 'Виведення', call: 'Виклик функції', if: 'Розгалуження if', while: 'Цикл while', do: 'Цикл do-while', for: 'Цикл for', ret: 'Кінець (return)' },
      input: 'Вхідні дані (stdin)', reset: 'Скинути', back: 'Назад', stepB: 'Крок', run: 'До кінця', stepN: 'Крок', of: 'з',
      out: 'Виведення', name: 'Змінна', type: 'Тип', value: 'Значення', yes: 'так', no: 'ні', finished: 'Програму завершено.',
      invalid: 'Помилки в блоках', fixFirst: 'Виправте помилки в блоках перед виконанням.', title: 'Блок-схема алгоритму', noSel: 'Виберіть блок на схемі, щоб змінити текст або додати новий.',
    },
    en: {
      code: 'C code', toChart: 'C → flowchart', toC: 'Flowchart → C', line: 'line',
      forStyle: 'for loop', limit: 'loop limit', hex: 'hexagon', split: 'Split into columns', fit: 'Fit width',
      svg: 'SVG', png: 'PNG', diagram: 'Flowchart. Select a block to edit it; Delete removes it.',
      vars: 'Variables without initial value', varsHint: 'separated by ";", e.g. int n; double x',
      text: 'Block text (C)', cond: 'Condition', init: 'Initialisation', step: 'Update', ret: 'Return value', comment: 'Comment',
      up: '↑ Up', down: '↓ Down', del: 'Delete', add: 'Add block', after: 'after', inside: 'inside', inYes: 'into "yes"', inNo: 'into "no"', addAtStart: 'at the start',
      kinds: { proc: 'Process', in: 'Input', out: 'Output', call: 'Function call', if: 'if branch', while: 'while loop', do: 'do-while loop', for: 'for loop', ret: 'End (return)' },
      input: 'Input (stdin)', reset: 'Reset', back: 'Back', stepB: 'Step', run: 'To the end', stepN: 'Step', of: 'of',
      out: 'Output', name: 'Variable', type: 'Type', value: 'Value', yes: 'yes', no: 'no', finished: 'The program has finished.',
      invalid: 'Errors in blocks', fixFirst: 'Fix the errors in blocks before running.', title: 'Algorithm flowchart', noSel: 'Select a block in the chart to change its text or add a new one.',
    },
  }[lang];
  const words = WORDS[lang];

  const empty = (): Program => ({ includes: [], defines: [], globals: [], prelude: '', decls: [], body: [] });
  const first = parseProgram(code);
  let src = $state(code);
  let parseErr = $state<{ line: number; msg: string } | null>(first.ok ? null : { line: first.line, msg: first.msg[lang] });
  let prog = $state.raw<Program>(first.ok ? first.prog : empty());
  let selected = $state<string | null>(null);
  let style = $state<'limit' | 'hex'>(forStyle);
  let split = $state(false);
  let fit = $state(true);
  let input = $state(stdin);
  let tr = $state.raw<Trace | null>(null);
  let pos = $state(0);
  let addKind = $state<NodeK | StmtKind>('proc');
  let used = false;
  let host: HTMLDivElement;

  const L = $derived(layout(prog, { words, forStyle: style, pageH: split ? 900 : 0 }));
  const snap = $derived(tr ? tr.snaps[pos] ?? null : null);
  const atEnd = $derived(!!tr && pos === tr.snaps.length - 1);
  const errNode = $derived(tr?.error && atEnd ? tr.error.node : null);
  const svg = $derived(toSvg(L, { interactive: true, selected, current: snap && !errNode ? { node: snap.node, step: snap.part === 'step' } : null, error: errNode }));
  const sel = $derived(selected && selected !== 'start' && selected !== 'end' ? locate(prog.body, selected) : null);
  const selNode = $derived(sel?.node ?? null);
  const selErr = $derived(selNode ? validate(selNode) : null);
  const problems = $derived.by(() => { const out: string[] = []; walkNodes(prog.body, (n) => { const e = validate(n); if (e) out.push(e[lang]); }); return out; });

  function commit(keepTrace = false) {
    prog = { ...prog };
    if (!keepTrace) { tr = null; pos = 0; }
  }

  function toChart() {
    const r = parseProgram(src);
    if (!r.ok) { parseErr = { line: r.line, msg: r.msg[lang] }; return; }
    parseErr = null; prog = r.prog; selected = null; tr = null; pos = 0;
    toolUsed();
  }
  function toC() { src = generateC(prog, lang); parseErr = null; toolUsed(); }

  async function focusSel() {
    await tick();
    const el = selected ? host?.querySelector<SVGGElement>(`[data-node="${CSS.escape(selected)}"]`) : null;
    el?.focus();
  }
  function pick(e: Event) {
    const g = (e.target as Element).closest?.('[data-node]');
    if (!g) return;
    selected = g.getAttribute('data-node');
    void focusSel();
  }
  function onKey(e: KeyboardEvent) {
    const g = (e.target as Element).closest?.('[data-node]');
    if (!g) return;
    const id = g.getAttribute('data-node')!;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selected = id; void focusSel(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && id !== 'start' && id !== 'end') { e.preventDefault(); selected = id; del(); void focusSel(); }
  }

  function setField(field: 'code' | 'cond' | 'init' | 'step' | 'comment', v: string) {
    if (!selNode) return;
    const n = selNode as Record<string, unknown>;
    if (field === 'comment') { if (v.trim()) n.comment = v; else delete n.comment; }
    else n[field] = v;
    commit();
  }
  function setDecls(v: string) {
    prog.decls = v.split(';').map((s) => s.trim()).filter(Boolean);
    commit();
  }
  function add(where: 'after' | 0 | 1) {
    const n = template(addKind, lang);
    if (where === 'after') {
      if (selected === 'start' || !selected) prog.body.unshift(n);
      else if (selected === 'end') prog.body.push(n);
      else insertAfter(prog.body, selected, n);
    } else if (selected) insertInto(prog.body, selected, where, n);
    selected = n.id;
    commit();
    void tick().then(() => host?.querySelector<HTMLInputElement>('.panel input')?.focus());
  }
  function del() { if (!selected) return; selected = remove(prog.body, selected) ?? 'start'; commit(); }
  function mv(d: -1 | 1) { if (selected && move(prog.body, selected, d)) commit(); }

  function ensure(): Trace | null {
    if (problems.length) return null;
    if (!tr) { tr = runTrace(prog, input); pos = 0; }
    if (!used) { used = true; toolUsed(); }
    return tr;
  }
  function step() { const t = ensure(); if (t && pos < t.snaps.length - 1) pos++; }
  function back() { if (tr && pos > 0) pos--; }
  function toEnd() { const t = ensure(); if (t) pos = t.snaps.length - 1; }
  function reset() { tr = null; pos = 0; used = false; }

  const noteOf = $derived.by(() => {
    if (!snap) return '';
    const n = snap.note ? snap.note.replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠') : '';
    if (snap.branch !== undefined) return `${n} → ${snap.branch ? T.yes : T.no}`;
    return n;
  });

  function download(blob: Blob, name: string) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const exportSvg = () => toSvg(L, { title: T.title });
  function saveSvg() { download(new Blob([exportSvg()], { type: 'image/svg+xml' }), 'flowchart.svg'); toolUsed(); }
  async function savePng() {
    const url = URL.createObjectURL(new Blob([exportSvg()], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; img.src = url; });
      const w = Math.ceil(L.w), h = Math.ceil(L.h);
      const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.scale(2, 2); ctx.drawImage(img, 0, 0, w, h);
      c.toBlob((b) => b && download(b, 'flowchart.png'), 'image/png');
      toolUsed();
    } finally { URL.revokeObjectURL(url); }
  }

  const kinds = Object.keys(T.kinds) as (keyof typeof T.kinds)[];
  const compound = (n: Node | null) => !!n && (n.k === 'if' || n.k === 'while' || n.k === 'do' || n.k === 'for');
</script>

<div class="fc">
  <label class="lbl">{T.code}
    <textarea rows="8" bind:value={src} spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
  </label>
  <div class="row bar">
    <button class="primary" onclick={toChart}>{T.toChart}</button>
    <button onclick={toC}>{T.toC}</button>
  </div>
  <p class="bad msg" role="alert">{#if parseErr}{T.line} {parseErr.line}: {parseErr.msg}{/if}</p>

  <div class="row opts">
    <label>{T.forStyle}
      <select bind:value={style}><option value="limit">{T.limit}</option><option value="hex">{T.hex}</option></select>
    </label>
    <label class="chk"><input type="checkbox" bind:checked={split} /> {T.split}</label>
    <label class="chk"><input type="checkbox" bind:checked={fit} /> {T.fit}</label>
    <span class="grow"></span>
    <button onclick={saveSvg}>{T.svg}</button>
    <button onclick={savePng}>{T.png}</button>
  </div>

  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div class="diagram" class:fit bind:this={host} onclick={pick} onkeydown={onKey} role="group" aria-label={T.diagram}>
    {@html svg}
  </div>

  <div class="panel" aria-live="polite">
    {#if selected === 'start' || selected === 'end' || selNode}
      {#if selected === 'start'}
        <label class="lbl">{T.vars} <span class="muted">({T.varsHint})</span>
          <input value={prog.decls.join('; ')} onchange={(e) => setDecls(e.currentTarget.value)} spellcheck="false" />
        </label>
      {:else if selNode}
        {#if selNode.k === 'stmt'}
          <label class="lbl">{T.text}<input value={selNode.code} oninput={(e) => setField('code', e.currentTarget.value)} spellcheck="false" /></label>
        {:else if selNode.k === 'ret'}
          <label class="lbl">{T.ret}<input value={selNode.code} oninput={(e) => setField('code', e.currentTarget.value)} spellcheck="false" /></label>
        {:else if selNode.k === 'for'}
          <div class="three">
            <label class="lbl">{T.init}<input value={selNode.init} oninput={(e) => setField('init', e.currentTarget.value)} spellcheck="false" /></label>
            <label class="lbl">{T.cond}<input value={selNode.cond} oninput={(e) => setField('cond', e.currentTarget.value)} spellcheck="false" /></label>
            <label class="lbl">{T.step}<input value={selNode.step} oninput={(e) => setField('step', e.currentTarget.value)} spellcheck="false" /></label>
          </div>
        {:else}
          <label class="lbl">{T.cond}<input value={selNode.cond} oninput={(e) => setField('cond', e.currentTarget.value)} spellcheck="false" /></label>
        {/if}
        <label class="lbl">{T.comment}<input value={selNode.comment ?? ''} oninput={(e) => setField('comment', e.currentTarget.value)} /></label>
        {#if selErr}<p class="bad msg">{selErr[lang]}</p>{/if}
        <div class="row bar">
          <button onclick={() => mv(-1)} disabled={!sel || sel.index === 0}>{T.up}</button>
          <button onclick={() => mv(1)} disabled={!sel || sel.index === sel.list.length - 1}>{T.down}</button>
          <button onclick={del}>{T.del}</button>
        </div>
      {/if}
      <div class="row bar">
        <label>{T.add}
          <select bind:value={addKind}>{#each kinds as k}<option value={k}>{T.kinds[k]}</option>{/each}</select>
        </label>
        {#if selected !== 'end'}<button onclick={() => add('after')}>{selected === 'start' ? T.addAtStart : T.after}</button>{/if}
        {#if selNode && compound(selNode)}
          {#if selNode.k === 'if'}
            <button onclick={() => add(0)}>{T.inYes}</button>
            <button onclick={() => add(1)}>{T.inNo}</button>
          {:else}
            <button onclick={() => add(0)}>{T.inside}</button>
          {/if}
        {/if}
      </div>
    {:else}
      <p class="muted small">{T.noSel}</p>
    {/if}
  </div>

  <label class="lbl">{T.input}
    <textarea rows="2" bind:value={input} oninput={reset} spellcheck="false"></textarea>
  </label>
  <div class="row bar">
    <button onclick={reset} disabled={!tr}>⏮ {T.reset}</button>
    <button onclick={back} disabled={!tr || pos === 0}>◀ {T.back}</button>
    <button class="primary" onclick={step} disabled={atEnd}>{T.stepB} ▶</button>
    <button onclick={toEnd} disabled={atEnd}>{T.run} ⏭</button>
  </div>
  <div class="status" role="status" aria-live="polite">
    {#if problems.length}
      <p class="bad msg">{T.fixFirst} {problems[0]}</p>
    {:else if tr}
      <p class="msg">{T.stepN} {pos + 1} {T.of} {tr.snaps.length}{#if noteOf}: <code>{noteOf}</code>{/if}</p>
      {#if errNode && tr.error}<p class="bad msg">{tr.error.msg[lang]}</p>{:else if atEnd && tr.done}<p class="ok msg">{T.finished}</p>{/if}
    {/if}
  </div>
  {#if snap}
    {#if snap.vars.length}
      <table class="vars">
        <thead><tr><th>{T.name}</th><th>{T.type}</th><th>{T.value}</th></tr></thead>
        <tbody>
          {#each snap.vars as v (v.name)}
            <tr class:changed={v.changed}><td><code>{v.name}</code></td><td class="muted">{v.type}</td><td><code>{v.value}</code></td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
    {#if snap.out}<div class="muted small">{T.out}</div><pre class="out">{snap.out}</pre>{/if}
  {/if}
</div>

<style>
  .fc { margin: 1rem 0; }
  .lbl { display: block; margin-top: 0.5rem; font-size: 0.85rem; color: var(--muted); }
  .lbl textarea, .lbl input { display: block; width: 100%; margin-top: 0.2rem; color: var(--fg); font-family: var(--mono); font-size: 14px; }
  .bar { margin-top: 0.5rem; }
  .opts { margin-top: 0.4rem; font-size: 0.9rem; }
  .opts label { display: inline-flex; align-items: center; gap: 0.35rem; }
  .grow { flex: 1; }
  .msg { margin: 0.3rem 0; font-size: 0.9rem; min-height: 0; }
  .msg:empty { display: none; }
  .small { font-size: 0.82rem; margin: 0.4rem 0 0; }
  .three { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 0 0.5rem; }
  .panel { border-top: 1px solid var(--line); margin-top: 0.6rem; padding-top: 0.2rem; }
  .diagram { margin-top: 0.6rem; overflow: auto; border: 1px solid var(--line); border-radius: var(--radius); background: var(--bg); max-height: 75vh; -webkit-overflow-scrolling: touch; }
  .diagram.fit { max-height: none; }
  .diagram :global(svg) { display: block; margin: 0 auto; }
  .diagram.fit :global(svg) { max-width: 100%; height: auto; }
  .diagram :global(.bg) { fill: transparent; }
  .diagram :global(.outline) { fill: var(--bg); stroke: var(--fg); }
  .diagram :global(.lines) { stroke: var(--fg); }
  .diagram :global(.heads) { fill: var(--fg); }
  .diagram :global(.t) { fill: var(--fg); }
  .diagram :global(.br) { stroke: var(--muted); }
  .diagram :global(.lbl) { fill: var(--muted); }
  .diagram :global(g.shape[data-node]) { cursor: pointer; outline: none; }
  .diagram :global(g.shape:focus-visible .outline) { stroke: var(--accent); stroke-width: 3; }
  .diagram :global(.sel .outline) { stroke: var(--accent); stroke-width: 2.6; stroke-dasharray: 6 3; }
  .diagram :global(.cur .outline) { fill: color-mix(in srgb, var(--accent) 28%, var(--bg)); stroke: var(--accent); stroke-width: 2.6; }
  .diagram :global(.err .outline) { fill: color-mix(in srgb, var(--bad) 22%, var(--bg)); stroke: var(--bad); stroke-width: 2.6; }
  .status { min-height: 1.4rem; }
  .vars { font-size: 0.88rem; margin: 0.4rem 0; }
  .vars tr.changed td { background: color-mix(in srgb, var(--accent) 16%, transparent); }
  .out { margin-top: 0.2rem; white-space: pre-wrap; }
</style>
