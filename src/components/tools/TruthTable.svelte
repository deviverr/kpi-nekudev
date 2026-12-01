<!--
  Truth tables (id `truth-table`).
  Props:
    lang: 'uk' | 'en'
    expr?: string   initial formula or vector of values, e.g. "a -> b & c" or "01101001"
  Precedence: ¬ > ∧ (|) > ∨ ⊕ (↓) > → (right-assoc) > ↔. ASCII `|` is ∨; Sheffer stroke is ↑ or NAND.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    readInput, subformulas, vectorOf, show, varStr, bits, ParseError,
    sdnf, sknf, sdnfNumbers, sknfNumbers, zhegalkin, zhegalkinTriangle, monomial, properties,
  } from '../../tools/kdm/logic';
  import { toolUsed } from '../../lib/progress';

  let { lang, expr = '(a → b) ∧ (b → c) → (a → c)' }: { lang: 'uk' | 'en'; expr?: string } = $props();

  const T = {
    uk: {
      input: 'Формула або вектор значень', steps: 'Проміжні стовпці', table: 'Таблиця істинності',
      sdnf: 'ДДНФ', sknf: 'ДКНФ', zh: 'Поліном Жегалкіна', tri: 'Трикутник (метод Паскаля)', post: 'Класи Поста',
      taut: 'тавтологія', contra: 'суперечність', sat: 'виконувана, але не тавтологія',
      noSdnf: 'ДДНФ не існує (f ≡ 0)', noSknf: 'ДКНФ не існує (f ≡ 1)',
      complete: 'f не належить жодному класу Поста — сама утворює функціонально повну систему (теорема Поста).',
      notComplete: 'Функціонально повна система має містити функцію поза кожним із класів.',
      copyLatex: 'Копіювати LaTeX', copyText: 'Копіювати текст', copied: 'Скопійовано',
      prec: 'Пріоритет: ¬, потім ∧ і |, потім ∨, ⊕ і ↓, потім →, потім ↔. Можна вводити ASCII: ! & | ^ -> <-> NAND NOR, x1…x6. Вектор: 2ⁿ нулів та одиниць.',
      triNote: 'Перший рядок — вектор значень f; кожен наступний — суми за модулем 2 сусідніх чисел попереднього. Ліві числа рядків (лівий стовпець, виділено рамкою) — коефіцієнти при одночленах наборів; одиниці зафарбовано.',
      mono: 'одночлен', triCap: 'Трикутник Паскаля: рядок k відповідає набору k, лівий стовпець — коефіцієнти полінома Жегалкіна',
      cls: { T0: 'зберігає 0', T1: 'зберігає 1', S: 'самодвоїста', M: 'монотонна', L: 'лінійна' },
      vars: 'змінні', set: 'набір', yes: 'так', no: 'ні', err: 'Помилка в позиції',
    },
    en: {
      input: 'Formula or vector of values', steps: 'Intermediate columns', table: 'Truth table',
      sdnf: 'Canonical DNF', sknf: 'Canonical CNF', zh: 'Zhegalkin polynomial', tri: 'Triangle (Pascal method)', post: 'Post classes',
      taut: 'tautology', contra: 'contradiction', sat: 'satisfiable, not a tautology',
      noSdnf: 'no canonical DNF (f ≡ 0)', noSknf: 'no canonical CNF (f ≡ 1)',
      complete: 'f lies in none of the Post classes, so on its own it is functionally complete (Post’s theorem).',
      notComplete: 'A functionally complete set needs a function outside each class.',
      copyLatex: 'Copy LaTeX', copyText: 'Copy text', copied: 'Copied',
      prec: 'Precedence: ¬, then ∧ and |, then ∨, ⊕ and ↓, then →, then ↔. ASCII works: ! & | ^ -> <-> NAND NOR, x1…x6. Vector: 2ⁿ zeros and ones.',
      triNote: 'The first row is the value vector of f; each next row is the XOR of neighbouring numbers of the previous one. The leftmost numbers of the rows (left column, framed) are the coefficients of the monomials of the assignments; ones are filled.',
      mono: 'monomial', triCap: 'Pascal triangle: row k belongs to assignment k, the left column holds the Zhegalkin coefficients',
      cls: { T0: 'preserves 0', T1: 'preserves 1', S: 'self-dual', M: 'monotone', L: 'linear' },
      vars: 'variables', set: 'assignment', yes: 'yes', no: 'no', err: 'Error at position',
    },
  }[lang];

  const SYMS = [['¬', '¬'], ['∧', ' ∧ '], ['∨', ' ∨ '], ['⊕', ' ⊕ '], ['→', ' → '], ['↔', ' ↔ '], ['|', ' ↑ '], ['↓', ' ↓ '], ['(', '('], [')', ')']] as const;

  let src = $state(expr);
  let withSteps = $state(true);
  let inputEl: HTMLInputElement;
  let copied = $state('');

  const res = $derived.by(() => {
    try {
      const f = readInput(src);
      const subs = f.ast ? subformulas(f.ast) : [];
      return { ok: true as const, f, subs };
    } catch (e) {
      const pos = e instanceof ParseError ? e.pos : 0;
      return { ok: false as const, msg: (e as Error).message, pos };
    }
  });
  const f = $derived(res.ok ? res.f : null);
  const pp = $derived(f ? properties(f.vec) : null);
  const cols = $derived(res.ok && withSteps ? res.subs.slice(0, -1) : []);
  const colVals = $derived(f ? cols.map((c) => vectorOf(c, f.vars)) : []);
  const tri = $derived(f ? zhegalkinTriangle(f.vec) : []);

  let usedTimer: ReturnType<typeof setTimeout> | undefined;
  let first = true;
  $effect(() => {
    void src;
    if (first) { first = false; return; }
    clearTimeout(usedTimer);
    if (res.ok) usedTimer = setTimeout(() => toolUsed(), 1500);
  });
  onDestroy(() => clearTimeout(usedTimer));

  function insert(s: string) {
    const a = inputEl.selectionStart ?? src.length, b = inputEl.selectionEnd ?? src.length;
    src = src.slice(0, a) + s + src.slice(b);
    const p = a + s.length;
    requestAnimationFrame(() => { inputEl.focus(); inputEl.setSelectionRange(p, p); });
  }

  const head = (style: 'plain' | 'latex') => f ? [...f.vars.map((v) => varStr(v, style)), ...cols.map((c) => show(c, style)), 'f'] : [];
  const rowCells = (i: number) => f ? [...bits(i, f.vars.length).split(''), ...colVals.map((v) => String(v[i])), String(f.vec[i])] : [];

  function latex(): string {
    if (!f) return '';
    const h = head('latex');
    const rows = f.vec.map((_, i) => rowCells(i).join(' & ') + ' \\\\');
    return [
      `\\begin{array}{${'c'.repeat(f.vars.length)}|${'c'.repeat(cols.length)}${cols.length ? '|' : ''}c}`,
      h.join(' & ') + ' \\\\ \\hline', ...rows, '\\end{array}', '',
      `f = ${sdnf(f.vec, f.vars, 'latex')}`, '', `f = ${sknf(f.vec, f.vars, 'latex')}`, '', `f = ${zhegalkin(f.vec, f.vars, 'latex')}`,
    ].join('\n');
  }
  function plain(): string {
    if (!f) return '';
    return [
      head('plain').join('\t'), ...f.vec.map((_, i) => rowCells(i).join('\t')), '',
      `${T.sdnf}: ${sdnf(f.vec, f.vars)} = ${sdnfNumbers(f.vec)}`,
      `${T.sknf}: ${sknf(f.vec, f.vars)} = ${sknfNumbers(f.vec)}`,
      `${T.zh}: ${zhegalkin(f.vec, f.vars)}`,
    ].join('\n');
  }
  async function copy(kind: 'latex' | 'text') {
    try { await navigator.clipboard.writeText(kind === 'latex' ? latex() : plain()); copied = T.copied; }
    catch { copied = '—'; }
    setTimeout(() => (copied = ''), 1500);
  }
</script>

<div class="tt">
  <label class="lbl" for="tt-in">{T.input}</label>
  <input id="tt-in" class="in" bind:this={inputEl} bind:value={src} spellcheck="false" autocomplete="off" aria-describedby="tt-prec" />
  <div class="row syms" role="group" aria-label={lang === 'uk' ? 'Вставити символ' : 'Insert symbol'}>
    {#each SYMS as [label, ins]}<button type="button" onclick={() => insert(ins)} aria-label={label}>{label}</button>{/each}
  </div>
  <p id="tt-prec" class="muted note">{T.prec}</p>
  <label class="chk"><input type="checkbox" bind:checked={withSteps} /> {T.steps}</label>

  <div aria-live="polite">
    {#if !res.ok}
      <p class="bad">{T.err} {res.pos + 1}: {res.msg}</p>
    {:else if f && pp}
      <p class="sum">
        <strong>{pp.taut ? T.taut : pp.contra ? T.contra : T.sat}</strong>
        <span class="muted"> · {f.vars.length} {T.vars} · f = ({f.vec.join('')})</span>
      </p>

      <table class="truth">
        <caption class="sr-only">{T.table}</caption>
        <thead><tr>
          {#each f.vars as v}<th scope="col">{@html varStr(v, 'html')}</th>{/each}
          {#each cols as c}<th scope="col" class="sub">{@html show(c, 'html')}</th>{/each}
          <th scope="col" class="res">{#if f.ast}{@html show(f.ast, 'html')}{:else}f{/if}</th>
        </tr></thead>
        <tbody>
          {#each f.vec as val, i}
            <tr class:one={val === 1}>
              {#each bits(i, f.vars.length).split('') as b}<td>{b}</td>{/each}
              {#each colVals as cv}<td class="sub">{cv[i]}</td>{/each}
              <td class="res">{val}</td>
            </tr>
          {/each}
        </tbody>
      </table>

      <h2 class="sub">{T.sdnf}</h2>
      {#if pp.contra}<p class="muted">{T.noSdnf}</p>
      {:else}<p class="form">f = {@html sdnf(f.vec, f.vars, 'html')}</p><p class="muted mono">f = {sdnfNumbers(f.vec)}</p>{/if}

      <h2 class="sub">{T.sknf}</h2>
      {#if pp.taut}<p class="muted">{T.noSknf}</p>
      {:else}<p class="form">f = {@html sknf(f.vec, f.vars, 'html')}</p><p class="muted mono">f = {sknfNumbers(f.vec)}</p>{/if}

      <h2 class="sub">{T.zh}</h2>
      <p class="form">f = {@html zhegalkin(f.vec, f.vars, 'html')}</p>
      <details open={f.vars.length <= 3}>
        <summary>{T.tri}</summary>
        <p class="muted note">{T.triNote}</p>
        <table class="tri">
          <caption class="sr-only">{T.triCap}</caption>
          <thead><tr><th scope="col">{T.set}</th><th scope="col" colspan={tri.length} class="tri-h">{T.tri}</th><th scope="col">{T.mono}</th></tr></thead>
          <tbody>
            {#each tri as r, k}
              <tr>
                <th scope="row" class="mono">{bits(k, f.vars.length) || '—'}</th>
                {#each f.vec as _, j}<td class:left={j === 0} class:coef={j === 0 && r[0] === 1}>{j < r.length ? r[j] : ''}</td>{/each}
                <td class="mono-c" class:off={r[0] !== 1}>{@html monomial(k, f.vars, 'html')}</td>
              </tr>
            {/each}
        </table>
      </details>

      <h2 class="sub">{T.post}</h2>
      <table class="post">
        <thead><tr>{#each ['T0', 'T1', 'S', 'M', 'L'] as const as k}<th scope="col" title={T.cls[k]}>{k[0]}{#if k[1]}<sub>{k[1]}</sub>{/if}</th>{/each}</tr></thead>
        <tbody><tr>{#each ['T0', 'T1', 'S', 'M', 'L'] as const as k}<td class={pp[k] ? 'ok' : 'bad'}>{pp[k] ? '+' : '−'}<span class="sr-only"> {T.cls[k]}: {pp[k] ? T.yes : T.no}</span></td>{/each}</tr></tbody>
      </table>
      <p class="muted note">T₀ — {T.cls.T0}, T₁ — {T.cls.T1}, S — {T.cls.S}, M — {T.cls.M}, L — {T.cls.L}.</p>
      <p class="note">{pp.complete ? T.complete : T.notComplete}</p>

      <div class="row">
        <button type="button" onclick={() => copy('latex')}>{T.copyLatex}</button>
        <button type="button" onclick={() => copy('text')}>{T.copyText}</button>
        <span class="muted" role="status">{copied}</span>
      </div>
    {/if}
  </div>
</div>

<style>
  .tt { margin: 1rem 0; }
  .lbl { display: block; font-size: 0.85rem; color: var(--muted); margin-bottom: 0.2rem; }
  .in { width: 100%; font: 1.05rem var(--mono); }
  .syms { margin: 0.4rem 0; gap: 0.3rem; }
  .syms button { min-width: 2.4rem; justify-content: center; font-family: var(--mono); padding: 0.2rem 0.5rem; }
  .note { font-size: 0.85rem; margin: 0.3rem 0; }
  .chk { display: inline-flex; gap: 0.4rem; align-items: center; font-size: 0.92rem; margin: 0.2rem 0 0.4rem; }
  .sum { margin: 0.6rem 0 0.2rem; }
  h2.sub { font-size: 0.95rem; margin: 1rem 0 0.2rem; }
  .tt :global(.sr-neg) { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
  @media (pointer: coarse) {
    .tt button { min-height: 44px; min-width: 44px; }
    .chk { min-height: 44px; }
    .chk input { width: 24px; height: 24px; }
  }
  .form { font-size: 1.05rem; overflow-wrap: anywhere; margin: 0.2rem 0; }
  .mono { font-family: var(--mono); font-size: 0.88rem; }
  table { font-variant-numeric: tabular-nums; max-width: 100%; }
  .truth td, .truth th, .tri td, .tri th { text-align: center; padding: 0.15rem 0.5rem; }
  .truth th { white-space: nowrap; font-weight: 500; }
  .truth .sub { color: var(--muted); }
  .truth .res { font-weight: 700; }
  .truth tr.one .res { color: var(--accent); }
  .tri td { min-width: 1.6rem; }
  .tri td.left { border-left: 2px solid var(--fg); border-right: 2px solid var(--fg); }
  .tri tr:first-child td.left { border-top: 2px solid var(--fg); }
  .tri tr:last-child td.left { border-bottom: 2px solid var(--fg); }
  .tri .tri-h { font-weight: 500; }
  .tri td.mono-c { text-align: left; padding-left: 0.8rem; }
  .tri td.mono-c.off { color: var(--muted); }
  .tri td.coef { color: var(--accent-fg); background: var(--accent); font-weight: 700; }
  .post td { text-align: center; font-weight: 700; min-width: 2.4rem; }
  /* one bar per negated letter (ā b̄, never one bar over «ab», which would read as NAND) */
  .tt :global(.ov) { display: inline-block; text-decoration: none; border-top: 1px solid currentColor; line-height: 1.1; padding-top: 0.05em; margin: 0 0.1em; }
  .tt :global(sub) { font-size: 0.7em; }
  details summary { cursor: pointer; margin: 0.3rem 0; }
</style>
