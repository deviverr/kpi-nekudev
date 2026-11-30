<!--
  Step-by-step derivatives (rules named) and limits (substitution, L'Hôpital, remarkable limits, numeric check).
  Props:
    lang   'uk' | 'en'
    expr   preset expression, e.g. 'x^2 sin(x)' or 'sin(x)/x'  (tg, ctg, arctg, arcctg, ln, lg, log_2(x), e^x, sqrt(x) work)
    mode   'derivative' | 'limit'  (default 'derivative')
    point  limit point: '0', '1', 'pi/2', 'inf', '-inf'  (default '0')
    order  derivative order 1…6 (default 1)
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import type { E } from '../../tools/calculus/ast';
  import type { DResult } from '../../tools/calculus/diff';
  import type { LimitResult } from '../../tools/calculus/limit';
  import { toolUsed } from '../../lib/progress';

  let { lang, expr = '', mode: mode0 = 'derivative', point = '0', order = 1 }:
    { lang: 'uk' | 'en'; expr?: string; mode?: 'derivative' | 'limit'; point?: string; order?: number } = $props();

  const T = {
    uk: {
      der: 'Похідна', lim: 'Границя', f: 'Функція', order: 'Порядок', point: 'x прямує до', go: 'Обчислити', copy: 'Копіювати відповідь (LaTeX)', copied: 'Скопійовано',
      loading: 'Завантаження…', bad: 'Не вдалося прочитати вираз', preview: 'Ви ввели:', answer: 'Відповідь:', rule: 'Правило',
      syntax: 'Множення — * або пропуск (2x, x sin x), степінь — ^, функції: sin, cos, tg, ctg, arcsin, arccos, arctg, arcctg, ln, lg, log_2(x), sqrt, e^x. Нескінченність: inf.',
      order_n: (n: number) => `Похідна ${n}-го порядку`, numCheck: 'Числова перевірка', x: 'x', fx: 'f(x)', estimate: 'Оцінка',
      notExist: 'не існує', badPoint: 'Не вдалося прочитати точку', examples: 'Приклади',
    },
    en: {
      der: 'Derivative', lim: 'Limit', f: 'Function', order: 'Order', point: 'x tends to', go: 'Compute', copy: 'Copy answer (LaTeX)', copied: 'Copied',
      loading: 'Loading…', bad: 'Cannot read the expression', preview: 'You typed:', answer: 'Answer:', rule: 'Rule',
      syntax: 'Multiply with * or a space (2x, x sin x), power ^, functions: sin, cos, tan/tg, cot/ctg, arcsin, arccos, arctan/arctg, arcctg, ln, lg, log_2(x), sqrt, e^x. Infinity: inf.',
      order_n: (n: number) => `Derivative of order ${n}`, numCheck: 'Numeric check', x: 'x', fx: 'f(x)', estimate: 'Estimate',
      notExist: 'does not exist', badPoint: 'Cannot read the point', examples: 'Examples',
    },
  }[lang];

  const EX = { derivative: ['x^2 sin(x)', '(x^2+1)/(x-1)', 'tg(x^2)', 'x^x', 'arctg(1/x)', 'ln(sin x)'], limit: ['sin(x)/x', '(1+1/x)^x', '(x^2-1)/(x-1)', '(1-cos(x))/x^2', 'x ln(x)', '(3x^2+2x)/(5x^2-1)'] };
  const EXP: Record<string, string> = { '(1+1/x)^x': 'inf', '(x^2-1)/(x-1)': '1', '(3x^2+2x)/(5x^2-1)': 'inf' };

  let mode = $state<'derivative' | 'limit'>(mode0);
  let src = $state(expr || (mode0 === 'limit' ? 'sin(x)/x' : 'x^2 sin(x)'));
  let pt = $state(point);
  let n = $state(Math.min(6, Math.max(1, Math.floor(order) || 1)));
  let err = $state('');
  let msg = $state('');
  let ready = $state(false);
  let previewHtml = $state('');
  let dres = $state<{ results: DResult[]; fTex: string } | null>(null);
  let lres = $state<LimitResult | null>(null);

  type Mods = {
    katex: typeof import('katex').default;
    parse: (s: string) => unknown;
    ast: typeof import('../../tools/calculus/ast');
    diff: typeof import('../../tools/calculus/diff');
    limit: typeof import('../../tools/calculus/limit');
  };
  let M = $state.raw<Mods | null>(null);
  const uid = `dv${Math.random().toString(36).slice(2, 7)}`;

  onMount(async () => {
    const [katex, mathjs, ast, diff, limit] = await Promise.all([
      import('katex'), import('mathjs'), import('../../tools/calculus/ast'), import('../../tools/calculus/diff'), import('../../tools/calculus/limit'),
    ]);
    M = { katex: katex.default, parse: mathjs.parse as (s: string) => unknown, ast, diff, limit };
    ready = true;
    updatePreview();
    run(false);
  });

  const tex = (s: string, display = true) => (M ? M.katex.renderToString(s, { displayMode: display, throwOnError: false, strict: 'ignore' }) : '');

  function parseE(s: string): E { return M!.ast.parseExpr(s, M!.parse as never); }

  let pvTimer: ReturnType<typeof setTimeout> | undefined;
  function updatePreview() {
    if (!M) return;
    try { previewHtml = tex(M.ast.toTex(parseE(src)), false); } catch { previewHtml = ''; }
  }
  function onInput() { clearTimeout(pvTimer); pvTimer = setTimeout(updatePreview, 150); }

  function run(user = true) {
    if (!M) return;
    err = ''; msg = ''; dres = null; lres = null;
    let e: E;
    try { e = parseE(src); } catch (x) { err = `${T.bad}: ${(x as Error).message}`; return; }
    if (mode === 'derivative') {
      const results = M.diff.nthDerivative(e, n);
      dres = { results, fTex: M.ast.toTex(e) };
    } else {
      let a: number;
      try { a = M.limit.parsePoint(pt, (s) => M!.ast.evaluate(parseE(s), 0)); } catch { err = T.badPoint; return; }
      lres = M.limit.limit(e, a, lang);
    }
    if (user) toolUsed();
  }

  function answerTex(): string {
    if (dres && M) { const k = dres.results.length; return `${M.diff.primeTex(k)} = ${M.ast.toTex(dres.results[k - 1]!.result)}`; }
    return lres?.answerTex ?? '';
  }
  async function copy() { try { await navigator.clipboard.writeText(answerTex()); msg = T.copied; } catch { msg = ''; } }

  function pick(ex: string) {
    src = ex;
    if (mode === 'limit') pt = EXP[ex] ?? '0';
    updatePreview(); run();
  }
  const fmtNum = (v: number) => (Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : Math.abs(v) >= 1e6 || (Math.abs(v) < 1e-4 && v !== 0) ? v.toExponential(4) : String(+v.toPrecision(8))).replace('-', '−');
</script>

<div class="dv">
  <div class="row top">
    <div class="seg" role="radiogroup" aria-label="{T.der} / {T.lim}">
      <button type="button" role="radio" aria-checked={mode === 'derivative'} class:on={mode === 'derivative'} onclick={() => { mode = 'derivative'; run(false); }}>{T.der}</button>
      <button type="button" role="radio" aria-checked={mode === 'limit'} class:on={mode === 'limit'} onclick={() => { mode = 'limit'; run(false); }}>{T.lim}</button>
    </div>
  </div>

  <form class="inp" onsubmit={(e) => { e.preventDefault(); run(); }}>
    <label class="lf">{mode === 'derivative' ? 'y =' : 'f(x) ='}
      <input type="text" bind:value={src} oninput={onInput} autocomplete="off" spellcheck="false" autocapitalize="off" aria-describedby="{uid}-syntax" />
    </label>
    <div class="row">
      {#if mode === 'derivative'}
        <label class="sm">{T.order}
          <select bind:value={n}>{#each [1, 2, 3, 4, 5, 6] as k}<option value={k}>{k}</option>{/each}</select>
        </label>
      {:else}
        <label class="sm">{T.point}
          <input class="pt" type="text" bind:value={pt} autocomplete="off" spellcheck="false" />
        </label>
      {/if}
      <button class="primary" type="submit" disabled={!ready}>{ready ? T.go : T.loading}</button>
      {#if (dres || lres?.answerTex) && !err}<button type="button" onclick={copy}>{T.copy}</button>{/if}
      <span class="muted st" role="status" aria-live="polite">{msg}</span>
    </div>
  </form>
  <p class="muted small" id="{uid}-syntax">{T.syntax}</p>
  <p class="small ex">{T.examples}: {#each EX[mode] as ex, i}<button type="button" class="link" onclick={() => pick(ex)}>{ex}</button>{i < EX[mode].length - 1 ? ' · ' : ''}{/each}</p>
  {#if previewHtml}<p class="pv"><span class="muted">{T.preview}</span> {@html previewHtml}</p>{/if}

  <div class="res" aria-live="polite">
    {#if err}<p class="bad">{err}</p>{/if}

    {#if dres && M}
      {#each dres.results as r, k}
        {#if dres.results.length > 1}<h4>{T.order_n(k + 1)}</h4>{/if}
        <div class="eq" tabindex="0" role="region" aria-label="formula">{@html tex(`${M.diff.primeTex(k + 1)} = \\left(${k === 0 ? dres.fTex : M.ast.toTex(dres.results[k - 1]!.result)}\\right)'`)}</div>
        <ol class="steps">
          {#each r.steps as s}
            <li>
              <p class="rule">{s.rules.map((x) => M!.diff.RULES[x][lang]).join(' + ')}{#if s.formula}<span class="fm">{@html tex(s.formula, false)}</span>{/if}</p>
              <div class="eq" tabindex="0" role="region" aria-label="formula">{@html tex(s.tex)}</div>
            </li>
          {/each}
        </ol>
        <div class="eq ans">{@html tex(`${M.diff.primeTex(k + 1)} = ${M.ast.toTex(r.result)}`)}</div>
      {/each}
    {/if}

    {#if lres}
      <ol class="steps">
        {#each lres.steps as s}
          <li>
            {#if s.text}<p class="rule">{s.text}</p>{/if}
            {#if s.tex}<div class="eq" tabindex="0" role="region" aria-label="formula">{@html tex(s.tex)}</div>{/if}
          </li>
        {/each}
      </ol>
      {#if lres.answerTex}<p class="lbl">{T.answer}</p><div class="eq ans">{@html tex(lres.answerTex)}</div>{/if}
      <details class="num" open={!lres.value || lres.agree === false}>
        <summary>{T.numCheck}: {#if lres.numeric.kind === 'fin'}{T.estimate} ≈ {fmtNum(lres.numeric.v!)}{:else if lres.numeric.kind === 'inf'}{lres.numeric.s! > 0 ? '+∞' : lres.numeric.s! < 0 ? '−∞' : '∞'}{:else}{T.notExist}{/if}</summary>
        <div class="tbl">
          <table>
            <thead><tr><th>{T.x}</th><th>{T.fx}</th></tr></thead>
            <tbody>{#each lres.numeric.rows as [x, y]}<tr><td>{fmtNum(x)}</td><td>{fmtNum(y)}</td></tr>{/each}</tbody>
          </table>
        </div>
      </details>
      {#if lres.value && lres.agree === true}<p class="ok small">✓ {M?.limit.LIMIT_STRINGS[lang].agree}</p>{/if}
      {#if lres.value && lres.agree === false}<p class="bad small">{M?.limit.LIMIT_STRINGS[lang].disagree}</p>{/if}
      {#if !lres.value && lres.numeric.kind === 'none' && lres.numeric.left !== undefined && lres.numeric.right !== undefined && Number.isFinite(lres.numeric.left) && Number.isFinite(lres.numeric.right)}
        <p class="muted small">{M?.limit.LIMIT_STRINGS[lang].numSides(fmtNum(lres.numeric.left), fmtNum(lres.numeric.right))}</p>
      {:else if !lres.value && lres.numeric.kind === 'none'}
        <p class="muted small">{M?.limit.LIMIT_STRINGS[lang].numNone}</p>
      {/if}
    {/if}
  </div>
</div>

<style>
  .dv { margin: 0.5rem 0; }
  .seg { display: inline-flex; border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; }
  .seg button { border: 0; border-radius: 0; background: var(--bg2); }
  .seg button.on { background: var(--accent); color: var(--accent-fg); font-weight: 600; }
  .inp { margin-top: 0.6rem; display: grid; gap: 0.5rem; }
  .lf { display: flex; align-items: center; gap: 0.5rem; font: 15px var(--mono); color: var(--muted); }
  .lf input { flex: 1; min-width: 0; font: 16px var(--mono); color: var(--fg); }
  .sm { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.88rem; color: var(--muted); }
  .sm select, .sm input { color: var(--fg); min-height: 2.2rem; }
  .pt { width: 6rem; font-family: var(--mono); }
  .st { font-size: 0.85rem; }
  .small { font-size: 0.82rem; margin: 0.35rem 0; }
  .ex { color: var(--muted); }
  .link { background: none; border: 0; padding: 0; min-height: 0; color: var(--accent); font: 0.82rem var(--mono); text-decoration: underline; cursor: pointer; }
  .pv { margin: 0.4rem 0; overflow-x: auto; }
  .res { margin-top: 0.6rem; }
  h4 { margin: 1.2rem 0 0.3rem; font-size: 1rem; }
  .steps { padding-left: 1.3rem; margin: 0.4rem 0; }
  .steps li { margin: 0.5rem 0; }
  .rule { margin: 0; font-size: 0.9rem; color: var(--muted); }
  .fm { margin-left: 0.6rem; color: var(--fg); }
  .eq { overflow-x: auto; overflow-y: hidden; }
  .eq :global(.katex-display) { margin: 0.25rem 0; text-align: left; }
  .eq :global(.katex-display > .katex) { text-align: left; }
  .ans { border-left: 3px solid var(--accent); padding-left: 0.7rem; }
  .lbl { margin: 0.8rem 0 0; font-weight: 600; }
  .num { margin-top: 0.8rem; }
  .num summary { cursor: pointer; }
  .tbl { overflow-x: auto; }
  .tbl table { display: table; font: 13px var(--mono); }
  .tbl td, .tbl th { text-align: right; padding: 0.15rem 0.6rem; }
</style>
