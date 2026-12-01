<!--
  Matrix calculator with full step-by-step solutions (exact fractions, KaTeX).
  Props:
    lang   'uk' | 'en'
    op     'add' | 'sub' | 'scale' | 'mul' | 'transpose' | 'det' | 'inv' | 'rank' | 'eigen' | 'cramer' | 'matrix' | 'gauss'  (default 'det')
    a, b   preset matrices: "1 2; 3 4" or [[1,2],[3,4]]  (for systems b is the column of constants, e.g. "5; 6")
    method det: 'formula' (2×2) | 'sarrus' | 'triangle' (3×3) | 'cofactor' | 'gauss'  (an unsuitable method falls back to the first one for the size);
           inv: 'adj' | 'gj'
    k      scalar for kA (e.g. "2" or "-1/3")
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { F, type Fraction } from '../../tools/linalg/fraction';
  import {
    parseMatrix, opAdd, opScale, opMul, opTranspose, opDet, opInverseAdj, opInverseGJ, opRank, opCramer, opMatrixMethod, opGauss, opEigen,
    MatrixParseError, type Mat, type Out, type DetMethod,
  } from '../../tools/linalg/linalg';
  import { solutionMathMl } from '../../tools/calculus/mathml';
  import { richHtml, wrapTex } from '../../tools/calculus/rich';
  import { toolUsed } from '../../lib/progress';

  type Op = 'add' | 'sub' | 'scale' | 'mul' | 'transpose' | 'det' | 'inv' | 'rank' | 'eigen' | 'cramer' | 'matrix' | 'gauss';
  type Preset = string | (number | string)[][];
  let { lang, op: op0 = 'det', a = '2 1 -1; -3 -1 2; -2 1 2', b = '', method = '', k = '2' }:
    { lang: 'uk' | 'en'; op?: Op; a?: Preset; b?: Preset; method?: string; k?: string } = $props();

  const T = {
    uk: {
      op: 'Операція', compute: 'Обчислити', stale: 'Дані змінено — натисніть «Обчислити».', rows: 'Рядки', cols: 'Стовпці', paste: 'Вставити з тексту', apply: 'Застосувати',
      pasteHint: 'Рядки через «;» або новий рядок, елементи через пробіл: 1 2; 3 4. Дроби: 1/2.',
      method: 'Спосіб', row: 'Рядок', k: 'Число k', copyAns: 'Копіювати відповідь (LaTeX)', copyAll: 'Копіювати розв’язок (LaTeX)',
      copyWord: 'Копіювати розв’язок для Word (MathML)', copiedWord: 'Скопійовано. У Word вставте Ctrl+V — з’явиться рівняння.',
      copied: 'Скопійовано', clear: 'Очистити', rand: 'Випадкова', bad: 'Не вдалося прочитати число', cell: 'елемент', formula: 'Формула',
      constants: 'Стовпець вільних членів B',
      pasteCell: (r: number, c: number, t: string) => `Не вдалося прочитати елемент у рядку ${r}, стовпці ${c}: «${t}». Матрицю не змінено.`,
      pasteRagged: (r: number, n: number, w: string) => `Рядок ${r} має іншу кількість елементів (${n}), ніж перший (${w}). Матрицю не змінено.`,
      pasteEmpty: 'Введіть хоча б один рядок чисел.', pasteSize: 'Розмір до 6×6. Матрицю не змінено.',
      ops: { add: 'A + B', sub: 'A − B', scale: 'k · A', mul: 'A · B', transpose: 'Aᵀ — транспонування', det: 'det A — визначник', inv: 'A⁻¹ — обернена матриця', rank: 'rang A — ранг', eigen: 'Власні числа й вектори', cramer: 'Система: метод Крамера', matrix: 'Система: матричний метод', gauss: 'Система: метод Гаусса' },
      det: { formula: 'Формула 2×2', sarrus: 'Саррюса', triangle: 'Трикутників', cofactor: 'Розклад за рядком', gauss: 'Гаусс' },
      inv: { adj: 'Алгебраїчні доповнення', gj: 'Гаусса — Жордана (A | E)' },
      dec: 'Зменшити', inc: 'Збільшити',
    },
    en: {
      op: 'Operation', compute: 'Compute', stale: 'The input has changed — press Compute.', rows: 'Rows', cols: 'Columns', paste: 'Paste from text', apply: 'Apply',
      pasteHint: 'Rows separated by “;” or newline, entries by spaces: 1 2; 3 4. Fractions: 1/2.',
      method: 'Method', row: 'Row', k: 'Number k', copyAns: 'Copy answer (LaTeX)', copyAll: 'Copy solution (LaTeX)',
      copyWord: 'Copy solution for Word (MathML)', copiedWord: 'Copied. Paste into Word with Ctrl+V to get an equation.',
      copied: 'Copied', clear: 'Clear', rand: 'Random', bad: 'Cannot read a number', cell: 'entry', formula: 'Formula',
      constants: 'Column of constants B',
      pasteCell: (r: number, c: number, t: string) => `Cannot read the entry in row ${r}, column ${c}: “${t}”. The matrix was not changed.`,
      pasteRagged: (r: number, n: number, w: string) => `Row ${r} has a different number of entries (${n}) than the first row (${w}). The matrix was not changed.`,
      pasteEmpty: 'Type at least one row of numbers.', pasteSize: 'Size up to 6×6. The matrix was not changed.',
      ops: { add: 'A + B', sub: 'A − B', scale: 'k · A', mul: 'A · B', transpose: 'Aᵀ, transpose', det: 'det A, determinant', inv: 'A⁻¹, inverse', rank: 'rank A', eigen: 'Eigenvalues and eigenvectors', cramer: 'System: Cramer’s rule', matrix: 'System: matrix method', gauss: 'System: Gaussian elimination' },
      det: { formula: '2×2 formula', sarrus: 'Sarrus', triangle: 'Triangles', cofactor: 'Row expansion', gauss: 'Gauss' },
      inv: { adj: 'Cofactors (adjugate)', gj: 'Gauss–Jordan (A | E)' },
      dec: 'Decrease', inc: 'Increase',
    },
  }[lang];

  const MAX = 6;
  const toGrid = (p: Preset, fallback: string): string[][] => {
    try {
      if (Array.isArray(p)) return p.map((r) => r.map(String));
      const src = (p || fallback).trim();
      return parseMatrix(src).map((r) => r.map((x) => x.toString()));
    } catch { return [['0']]; }
  };

  let op = $state<Op>(op0);
  let A = $state<string[][]>(toGrid(a, '1 2; 3 4'));
  let B = $state<string[][]>(toGrid(b, op0 === 'cramer' || op0 === 'matrix' || op0 === 'gauss' ? '8; -11; -3' : '1 0 0; 0 1 0; 0 0 1'));
  const isSys = $derived(op === 'cramer' || op === 'matrix' || op === 'gauss');
  const needsB = $derived(op === 'add' || op === 'sub' || op === 'mul' || isSys);
  /** Methods that make sense for the size: 2×2 formula; Sarrus and the triangle rule only for 3×3. */
  const detMethods = (n: number): DetMethod[] => (n <= 1 ? [] : n === 2 ? ['formula', 'gauss'] : n === 3 ? ['sarrus', 'triangle', 'cofactor', 'gauss'] : ['cofactor', 'gauss']);
  let detM = $state<DetMethod>((['formula', 'sarrus', 'triangle', 'cofactor', 'gauss'].includes(method) ? method : 'formula') as DetMethod);
  const methods = $derived(detMethods(A.length === A[0]!.length ? A.length : 0));
  $effect(() => {
    // 'formula' from older presets means Sarrus for 3×3; anything unsuitable falls back to the first method
    if (methods.length && !methods.includes(detM)) detM = detM === 'formula' && methods.includes('sarrus') ? 'sarrus' : methods[0]!;
  });
  let pasteErr = $state('');
  let invM = $state<'adj' | 'gj'>(method === 'gj' ? 'gj' : 'adj');
  let detRow = $state(1);
  let kStr = $state(k);
  let out = $state<Out | null>(null);
  let err = $state('');
  let msg = $state('');
  let pasteOpen = $state<'' | 'A' | 'B'>('');
  let pasteText = $state('');
  let katex: typeof import('katex').default | null = null;
  let rendered = $state<{ text?: string; html?: string }[]>([]);
  /** Everything the result depends on; a result computed for other inputs is never shown or copied. */
  const inputKey = $derived(JSON.stringify([op, A, needsB ? B : null, op === 'det' ? [detM, detRow] : null, op === 'inv' ? invM : null, op === 'scale' ? kStr : null]));
  let computedKey = $state('');
  const stale = $derived(computedKey !== '' && computedKey !== inputKey);

  onMount(async () => {
    katex = (await import('katex')).default;
    compute(false);
  });

  // keep B a column with A's row count for systems
  $effect(() => {
    if (!isSys) return;
    const n = A.length;
    if (B.length !== n || B.some((r) => r.length !== 1)) B = Array.from({ length: n }, (_, i) => [B[i]?.[0] ?? '0']);
  });

  function resize(M: string[][], rows: number, cols: number): string[][] {
    rows = Math.max(1, Math.min(MAX, rows)); cols = Math.max(1, Math.min(MAX, cols));
    return Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => M[i]?.[j] ?? '0'));
  }

  function toMat(G: string[][], name: string): Mat {
    return G.map((r, i) => r.map((x, j) => {
      try { return F(x.trim() === '' ? '0' : x); } catch { throw new Error(`${T.bad}: ${name}${i + 1}${j + 1} = «${x}»`); }
    }));
  }

  function compute(user = true) {
    // a pending paste is applied first; if it is wrong, nothing is recomputed with the old matrix
    if (pasteOpen && pasteText.trim() !== gridText(pasteOpen === 'A' ? A : B) && !applyPaste()) return;
    err = ''; msg = '';
    computedKey = inputKey;
    try {
      const MA = toMat(A, 'a'), MB = needsB ? toMat(B, 'b') : MA;
      let r: Out;
      switch (op) {
        case 'add': r = opAdd(MA, MB, lang); break;
        case 'sub': r = opAdd(MA, MB, lang, true); break;
        case 'scale': {
          let kk: Fraction;
          try { kk = F(kStr); } catch { throw new Error(`${T.bad}: k = «${kStr}»`); }
          r = opScale(MA, kk, lang); break;
        }
        case 'mul': r = opMul(MA, MB, lang); break;
        case 'transpose': r = opTranspose(MA, lang); break;
        case 'det': r = opDet(MA, lang, detM, Math.min(detRow, MA.length) - 1); break;
        case 'inv': r = invM === 'gj' ? opInverseGJ(MA, lang) : opInverseAdj(MA, lang); break;
        case 'rank': r = opRank(MA, lang); break;
        case 'eigen': r = opEigen(MA, lang); break;
        case 'cramer': r = opCramer(MA, MB, lang); break;
        case 'matrix': r = opMatrixMethod(MA, MB, lang); break;
        case 'gauss': r = opGauss(MA, MB, lang); break;
      }
      out = r;
      if (r.error) { err = r.error; rendered = []; return; }
      rendered = r.steps.map((s) => (s.tex ? { html: tex(s.tex) } : { text: richHtml(s.text ?? '', (m) => katex ? katex.renderToString(m, { throwOnError: false, strict: 'ignore' }) : m) }));
      if (user) toolUsed();
    } catch (e) { err = (e as Error).message; out = null; rendered = []; }
  }

  /** Inline mode with \displaystyle: long lines wrap after = and + instead of being cut off. */
  function tex(s: string) {
    if (!katex) return '';
    return katex.renderToString(wrapTex(s), { displayMode: false, throwOnError: false, strict: 'ignore' });
  }

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); msg = T.copied; } catch { msg = ''; }
  }
  /** The whole worked solution (all steps, words as <mtext>) as one Word equation. */
  async function copyWord() {
    if (!katex || !out) return;
    const k = katex;
    const mml = solutionMathMl(out.steps, (t, display) => k.renderToString(t, { output: 'mathml', displayMode: display, throwOnError: false, strict: 'ignore' }));
    try {
      if ('ClipboardItem' in window) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([mml], { type: 'text/plain' }), 'text/html': new Blob([mml], { type: 'text/html' }) })]);
      else await navigator.clipboard.writeText(mml);
      msg = T.copiedWord;
    } catch { try { await navigator.clipboard.writeText(mml); msg = T.copiedWord; } catch { msg = ''; } }
  }
  const gridText = (G: string[][]) => G.map((r) => r.join(' ')).join('; ');

  /** Focusable (with a label) only when the formula really overflows; the edge fade shows there is more. */
  function scrollable(node: HTMLElement, label: string) {
    const check = () => {
      const over = node.scrollWidth > node.clientWidth + 1;
      node.classList.toggle('ovf', over);
      if (over) { node.tabIndex = 0; node.setAttribute('role', 'group'); node.setAttribute('aria-label', label); }
      else { node.removeAttribute('tabindex'); node.removeAttribute('role'); node.removeAttribute('aria-label'); }
    };
    const ro = new ResizeObserver(check);
    ro.observe(node);
    queueMicrotask(check);
    return { destroy: () => ro.disconnect() };
  }
  const allTex = () => (out?.steps ?? []).map((s) => (s.tex ? `\\[ ${s.tex} \\]` : `% ${s.text}`)).join('\n');

  /** Apply the pasted text; on error show where it is, keep the box open and keep the old matrix. */
  function applyPaste(): boolean {
    pasteErr = '';
    try {
      const M = parseMatrix(pasteText).map((r) => r.map((x) => x.toString()));
      if (M.length > MAX || M[0]!.length > MAX) { pasteErr = T.pasteSize; return false; }
      if (pasteOpen === 'A') A = M; else B = M;
      pasteOpen = ''; pasteText = ''; err = '';
      out = null; rendered = [];
      return true;
    } catch (e) {
      const x = e as MatrixParseError;
      pasteErr = x.code === 'cell' ? T.pasteCell(x.row, x.col, x.token) : x.code === 'ragged' ? T.pasteRagged(x.row, x.col, x.token) : T.pasteEmpty;
      out = null; rendered = [];
      return false;
    }
  }

  function randomize(which: 'A' | 'B') {
    const G = which === 'A' ? A : B;
    const R = G.map((r) => r.map(() => String(Math.floor(Math.random() * 11) - 5)));
    if (which === 'A') A = R; else B = R;
  }

  function cellKey(e: KeyboardEvent, which: string, i: number, j: number) {
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], Enter: [1, 0] };
    const m = moves[e.key];
    if (!m) return;
    if (e.key === 'Enter') { e.preventDefault(); compute(); return; }
    const el = document.getElementById(`${uid}-${which}-${i + m[0]}-${j + m[1]}`) as HTMLInputElement | null;
    if (el) { e.preventDefault(); el.focus(); el.select(); }
  }
  const uid = `mx${Math.random().toString(36).slice(2, 7)}`;
</script>

{#snippet grid(name: 'A' | 'B', G: string[][], set: (g: string[][]) => void, fixedCols: boolean, lockRows: boolean)}
  <fieldset class="mat">
    <legend>{name === 'B' && isSys ? T.constants : name}</legend>
    <div class="row sizes">
      {#if !lockRows}
        <span class="sz">{T.rows}
          <button type="button" aria-label="{T.dec}: {T.rows} {name}" onclick={() => set(resize(G, G.length - 1, G[0]!.length))} disabled={G.length <= 1}>−</button>
          <output aria-live="polite">{G.length}</output>
          <button type="button" aria-label="{T.inc}: {T.rows} {name}" onclick={() => set(resize(G, G.length + 1, G[0]!.length))} disabled={G.length >= MAX}>+</button>
        </span>
      {/if}
      {#if !fixedCols}
        <span class="sz">{T.cols}
          <button type="button" aria-label="{T.dec}: {T.cols} {name}" onclick={() => set(resize(G, G.length, G[0]!.length - 1))} disabled={G[0]!.length <= 1}>−</button>
          <output aria-live="polite">{G[0]!.length}</output>
          <button type="button" aria-label="{T.inc}: {T.cols} {name}" onclick={() => set(resize(G, G.length, G[0]!.length + 1))} disabled={G[0]!.length >= MAX}>+</button>
        </span>
      {/if}
      <button type="button" class="small" onclick={() => { pasteOpen = pasteOpen === name ? '' : name; pasteText = gridText(G); pasteErr = ''; }} aria-expanded={pasteOpen === name}>{T.paste}</button>
      <button type="button" class="small" onclick={() => randomize(name)}>{T.rand}</button>
      <button type="button" class="small" onclick={() => set(G.map((r) => r.map(() => '0')))}>{T.clear}</button>
    </div>
    {#if pasteOpen === name}
      <div class="paste">
        <label>{T.pasteHint}<textarea rows="3" bind:value={pasteText} spellcheck="false" aria-invalid={!!pasteErr} aria-describedby={pasteErr ? `${uid}-perr` : undefined} oninput={() => (pasteErr = '')}></textarea></label>
        <button type="button" onclick={() => { if (applyPaste()) compute(); }}>{T.apply}</button>
        {#if pasteErr}<p class="bad perr" id="{uid}-perr" role="alert">{pasteErr}</p>{/if}
      </div>
    {/if}
    <div class="cells" style="grid-template-columns: repeat({G[0]!.length}, minmax(2.6rem, 4.2rem))">
      {#each G as r, i}
        {#each r as _, j}
          <input id="{uid}-{name}-{i}-{j}" type="text" inputmode="text" autocomplete="off" spellcheck="false"
            aria-label="{T.cell} {name.toLowerCase()}{i + 1}{j + 1}"
            value={G[i]![j]}
            oninput={(e) => { const g = G.map((x) => x.slice()); g[i]![j] = (e.currentTarget as HTMLInputElement).value; set(g); }}
            onkeydown={(e) => cellKey(e, name, i, j)}
            onfocus={(e) => (e.currentTarget as HTMLInputElement).select()} />
        {/each}
      {/each}
    </div>
  </fieldset>
{/snippet}

<div class="mx">
  <div class="row ctl">
    <label>{T.op}
      <select bind:value={op} onchange={() => { out = null; rendered = []; err = ''; if (isSys && B.length !== A.length) B = A.map(() => ['0']); }}>
        {#each Object.entries(T.ops) as [v, l]}<option value={v}>{l}</option>{/each}
      </select>
    </label>
    {#if op === 'det'}
      <label>{T.method}
        <select bind:value={detM}>
          {#each methods as v}<option value={v}>{T.det[v]}</option>{/each}
        </select>
      </label>
      {#if detM === 'cofactor'}
        <label>{T.row}
          <select bind:value={detRow}>
            {#each A as _, i}<option value={i + 1}>{i + 1}</option>{/each}
          </select>
        </label>
      {/if}
    {:else if op === 'inv'}
      <label>{T.method}
        <select bind:value={invM}>
          {#each Object.entries(T.inv) as [v, l]}<option value={v}>{l}</option>{/each}
        </select>
      </label>
    {:else if op === 'scale'}
      <label>{T.k} <input class="k" type="text" bind:value={kStr} autocomplete="off" spellcheck="false" /></label>
    {/if}
  </div>

  <div class="mats">
    {@render grid('A', A, (g) => (A = g), false, false)}
    {#if needsB}
      {@render grid('B', B, (g) => (B = g), isSys, isSys)}
    {/if}
  </div>

  <div class="row bar">
    <button type="button" class="primary" onclick={() => compute()}>{T.compute}</button>
    {#if out && !err && !stale}
      <button type="button" onclick={() => copy(out!.answer)}>{T.copyAns}</button>
      <button type="button" onclick={() => copy(allTex())}>{T.copyAll}</button>
      <button type="button" onclick={copyWord}>{T.copyWord}</button>
    {/if}
    <span class="muted status" role="status" aria-live="polite">{msg}</span>
  </div>

  <div class="res" aria-live="polite">
    {#if stale}
      <p class="stale">{T.stale}</p>
    {:else}
      {#if err}<p class="bad">{err}</p>{/if}
      {#each rendered as s}
        {#if s.html}<div class="eq" use:scrollable={T.formula}>{@html s.html}</div>{:else}<p class="txt">{@html s.text}</p>{/if}
      {/each}
    {/if}
  </div>
</div>

<style>
  .stale { margin: 0.6rem 0; padding: 0.5rem 0.7rem; border: 1px solid var(--line); border-left: 3px solid var(--accent); border-radius: var(--radius); }
  .mx { margin: 0.5rem 0; }
  .ctl { min-width: 0; max-width: 100%; }
  .ctl label { display: inline-flex; flex-direction: column; font-size: 0.85rem; color: var(--muted); gap: 0.15rem; min-width: 0; max-width: 100%; }
  /* long option texts must not push the page wider than a 320 px phone */
  .ctl select, .ctl input { color: var(--fg); min-height: 2.2rem; min-width: 0; max-width: 100%; text-overflow: ellipsis; }
  .k { width: 6rem; }
  .mats { display: flex; flex-wrap: wrap; gap: 0.8rem; margin-top: 0.6rem; }
  .mat { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.4rem 0.6rem 0.6rem; margin: 0; min-width: 0; max-width: 100%; }
  .mat legend { font-weight: 600; padding: 0 0.3rem; font-size: 0.95rem; }
  .sizes { font-size: 0.85rem; color: var(--muted); margin-bottom: 0.4rem; gap: 0.4rem 0.7rem; }
  .sz { display: inline-flex; align-items: center; gap: 0.25rem; }
  .sz button { min-width: 2.2rem; justify-content: center; padding: 0.2rem 0.5rem; }
  .sz output { min-width: 1.2rem; text-align: center; color: var(--fg); font-variant-numeric: tabular-nums; }
  button.small { font-size: 0.82rem; padding: 0.2rem 0.55rem; min-height: 2rem; }
  .paste { margin-bottom: 0.5rem; }
  .paste label { display: block; font-size: 0.82rem; color: var(--muted); }
  .paste textarea { display: block; width: 100%; margin: 0.2rem 0 0.3rem; color: var(--fg); }
  .cells { display: grid; gap: 0.3rem; overflow-x: auto; max-width: 100%; }
  .cells input { width: 100%; min-width: 0; text-align: center; font: 15px var(--mono); padding: 0.35rem 0.2rem; min-height: 2.3rem; }
  .bar { margin-top: 0.7rem; }
  .status { font-size: 0.85rem; }
  .res { margin-top: 0.6rem; }
  .perr { margin: 0.3rem 0 0; font-size: 0.85rem; }
  /* formulas wrap at = and +; horizontal scroll only as a last resort, with a fade at the edge that has more */
  .eq { margin: 0.35rem 0; line-height: 2.2; overflow-x: auto; overflow-y: hidden; }
  .eq:global(.ovf) {
    background:
      linear-gradient(to right, var(--bg), var(--bg)) left / 1.2rem 100% no-repeat local,
      linear-gradient(to left, var(--bg), var(--bg)) right / 1.2rem 100% no-repeat local,
      linear-gradient(to right, color-mix(in srgb, var(--fg) 22%, transparent), transparent) left / 0.9rem 100% no-repeat scroll,
      linear-gradient(to left, color-mix(in srgb, var(--fg) 22%, transparent), transparent) right / 0.9rem 100% no-repeat scroll;
  }
  .eq:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .eq :global(.katex) { font-size: 1.12em; }
  .txt { margin: 0.7rem 0 0.2rem; }
</style>
