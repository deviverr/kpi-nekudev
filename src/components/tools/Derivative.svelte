<!--
  Step-by-step derivatives (rules named, final «Спрощено» line) and limits (substitution, L'Hôpital,
  remarkable limits, bounded × infinitesimal, one-sided limits, numeric check).
  Props:
    lang   'uk' | 'en'
    expr   preset expression, e.g. 'x^2 sin(x)' or 'sin(x)/x'  (tg, ctg, arctg, arcctg, ln, lg, log_2(x), e^x, sqrt(x), |x| work)
    mode   'derivative' | 'limit'  (default 'derivative')
    point  limit point: '0', '1', 'pi/2', 'inf', '+inf', '-inf'  (default '0'); 'inf' / '∞' is unsigned: |x| → ∞, both +∞ and −∞ are computed
    side   limit side: 'both' | 'left' | 'right'  (default 'both'); at infinity: 'both' = ∞, 'right' = +∞, 'left' = −∞
    order  derivative order 1…6 (default 1)
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import type { E } from '../../tools/calculus/ast';
  import type { DResult } from '../../tools/calculus/diff';
  import type { LimitResult, Side } from '../../tools/calculus/limit';
  import { solutionMathMl, solutionTex } from '../../tools/calculus/mathml';
  import { richHtml, wrapTex } from '../../tools/calculus/rich';
  import { toolUsed } from '../../lib/progress';

  let { lang, expr = '', mode: mode0 = 'derivative', point = '0', side: side0 = 'both', order = 1 }:
    { lang: 'uk' | 'en'; expr?: string; mode?: 'derivative' | 'limit'; point?: string; side?: 'both' | 'left' | 'right'; order?: number } = $props();

  const T = {
    uk: {
      der: 'Похідна', lim: 'Границя', order: 'Порядок', point: 'x прямує до', side: 'Напрямок', go: 'Обчислити',
      copy: 'Копіювати LaTeX', copyWord: 'Копіювати для Word (MathML)', copied: 'Скопійовано', copiedWord: 'Скопійовано. У Word вставте Ctrl+V — з’явиться рівняння.',
      loading: 'Завантаження…', badPoint: 'Не вдалося прочитати точку. Приклади: 0, 1, pi/2, inf, -inf.', preview: 'Ви ввели:', answer: 'Відповідь:',
      help: 'Як вводити і приклади',
      syntax: 'Множення — * або пропуск (2x, x sin x), степінь — ^, модуль — |x| або abs(x). Функції: sin, cos, tg, ctg, arcsin, arccos, arctg, arcctg, ln, lg, log_2(x), sqrt(x), cbrt(x) (кубічний корінь), root(x, n), e^x. Нескінченність: inf або ∞ (тобто |x| → ∞), +inf, -inf.',
      order_n: (n: number) => `Похідна ${n}-го порядку`, simplified: 'Спрощено:', numCheck: 'Числова перевірка', x: 'x', fx: 'f(x)',
      notExist: 'значення не наближаються до одного числа', examples: 'Приклади', both: 'двостороння', left: 'зліва (x → a − 0)', right: 'справа (x → a + 0)', infBoth: '∞ (|x| → ∞)', infRight: '+∞', infLeft: '−∞',
      failTitle: 'Не вдалося знайти границю символьно.', estimate: 'Числова оцінка (не доведено):', dne: 'Границя не існує:', formula: 'Формула',
    },
    en: {
      der: 'Derivative', lim: 'Limit', order: 'Order', point: 'x tends to', side: 'Side', go: 'Compute',
      copy: 'Copy LaTeX', copyWord: 'Copy for Word (MathML)', copied: 'Copied', copiedWord: 'Copied. Paste into Word with Ctrl+V to get an equation.',
      loading: 'Loading…', badPoint: 'Cannot read the point. Examples: 0, 1, pi/2, inf, -inf.', preview: 'You typed:', answer: 'Answer:',
      help: 'How to type and examples',
      syntax: 'Multiply with * or a space (2x, x sin x), power ^, absolute value |x| or abs(x). Functions: sin, cos, tan/tg, cot/ctg, arcsin, arccos, arctan/arctg, arcctg, ln, lg, log_2(x), sqrt(x), cbrt(x) (cube root), root(x, n), e^x. Infinity: inf or ∞ (meaning |x| → ∞), +inf, -inf.',
      order_n: (n: number) => `Derivative of order ${n}`, simplified: 'Simplified:', numCheck: 'Numeric check', x: 'x', fx: 'f(x)',
      notExist: 'the values do not approach one number', examples: 'Examples', both: 'two-sided', left: 'from the left (x → a − 0)', right: 'from the right (x → a + 0)', infBoth: '∞ (|x| → ∞)', infRight: '+∞', infLeft: '−∞',
      failTitle: 'Could not find the limit symbolically.', estimate: 'Numeric estimate (not proved):', dne: 'The limit does not exist:', formula: 'Formula',
    },
  }[lang];

  const EX = { derivative: ['x^2 sin(x)', 'x/(x^2+1)^3', 'e^(2x) cos(3x)', 'x^x', 'arctg(1/x)', 'ln(sin x)'], limit: ['sin(x)/x', '(1+1/x)^x', '(x^2-1)/(x-1)', '(1-cos(x))/x^2', 'x ln(x)', '1/x'] };
  const EXP: Record<string, string> = { '(1+1/x)^x': 'inf', '(x^2-1)/(x-1)': '1' };

  let mode = $state<'derivative' | 'limit'>(mode0);
  let src = $state(expr || (mode0 === 'limit' ? 'sin(x)/x' : 'x^2 sin(x)'));
  let pt = $state(point);
  let side = $state<'both' | 'left' | 'right'>(side0);
  let n = $state(Math.min(6, Math.max(1, Math.floor(order) || 1)));
  let err = $state('');
  let msg = $state('');
  let ready = $state(false);
  let previewHtml = $state('');
  let dres = $state<{ results: DResult[]; fTex: string; e: E } | null>(null);
  let lres = $state<LimitResult | null>(null);
  const infPoint = $derived(/inf|∞/i.test(pt));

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
    onPoint();
    updatePreview();
    run(false);
  });

  const render = (s: string, display: boolean) => (M ? M.katex.renderToString(s, { displayMode: display, throwOnError: false, strict: 'ignore' }) : '');
  /** Block formula that wraps at = and + (inline mode with \displaystyle) instead of being cut off. */
  const tex = (s: string) => render(wrapTex(s), false);
  const rich = (s: string) => richHtml(s, (m) => render(m, false));

  function parseE(s: string): E { return M!.ast.parseExpr(s, M!.parse as never); }

  let pvTimer: ReturnType<typeof setTimeout> | undefined;
  function updatePreview() {
    if (!M) return;
    try { previewHtml = render(M.ast.toTex(parseE(src)), false); } catch { previewHtml = ''; }
  }
  function onInput() { clearTimeout(pvTimer); pvTimer = setTimeout(updatePreview, 150); }

  function run(user = true) {
    if (!M) return;
    err = ''; msg = ''; dres = null; lres = null;
    if (!src.trim() && !user) return;
    let e: E;
    try { e = parseE(src); } catch (x) { err = M.ast.friendlyError(x, src, lang); return; }
    // only x is the variable here (e and pi are constants); a constant zero denominator is an error
    const bad = M.ast.checkInput(e, lang, mode);
    if (bad) { err = bad; return; }
    if (mode === 'derivative') {
      const results = M.diff.nthDerivative(e, n);
      dres = { results, fTex: M.ast.toTex(e), e };
    } else {
      let a: number;
      try { a = M.limit.parsePoint(pt, (s) => M!.ast.evaluate(parseE(s), 0)); } catch { err = T.badPoint; return; }
      const sd: Side = side === 'left' ? -1 : side === 'right' ? 1 : 0;
      if (!Number.isFinite(a) && M.limit.isUnsignedInf(pt)) {
        // x → ∞ means |x| → ∞; the side selector picks +∞ or −∞ explicitly
        lres = sd === 0 ? M.limit.limitInf(e, lang) : M.limit.limit(e, sd > 0 ? Infinity : -Infinity, lang);
      } else lres = M.limit.limit(e, a, lang, sd);
    }
    if (user) toolUsed();
  }

  /** The whole worked solution (steps and answer), as shown on the page. */
  function solution(): { text?: string; tex?: string }[] {
    if (dres && M) return M.diff.derivativeSolution(dres.e, dres.results, lang);
    if (!lres) return [];
    const tail = lres.dne ? [{ text: T.dne, tex: lres.answerTex }] : lres.answerTex ? [{ text: T.answer, tex: lres.answerTex }] : lres.estimateTex ? [{ text: T.estimate, tex: lres.estimateTex }] : [];
    return [...lres.steps.map((s) => ({ text: s.text, tex: s.tex })), ...tail];
  }
  async function copy() { try { await navigator.clipboard.writeText(solutionTex(solution())); msg = T.copied; } catch { msg = ''; } }
  async function copyWord() {
    if (!M) return;
    const k = M.katex;
    const mml = solutionMathMl(solution(), (t, display) => k.renderToString(t, { output: 'mathml', displayMode: display, throwOnError: false, strict: 'ignore' }));
    try {
      if ('ClipboardItem' in window) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([mml], { type: 'text/plain' }), 'text/html': new Blob([mml], { type: 'text/html' }) })]);
      else await navigator.clipboard.writeText(mml);
      msg = T.copiedWord;
    } catch { try { await navigator.clipboard.writeText(mml); msg = T.copiedWord; } catch { msg = ''; } }
  }

  /** Keep the point and the side selector in sync at infinity: '-inf' ↔ −∞, '+inf' ↔ +∞, 'inf' ↔ ∞. */
  function onPoint() {
    const t = pt.trim().replace(/\s+/g, '').replace(/−/g, '-').toLowerCase();
    if (/^-(inf|infinity|∞)$/.test(t)) side = 'left';
    else if (/^\+(inf|infinity|∞)$/.test(t)) side = 'right';
    else if (/^(inf|infinity|∞)$/.test(t)) side = 'both';
  }
  function onSide() { if (infPoint) pt = side === 'left' ? '-inf' : side === 'right' ? '+inf' : 'inf'; }

  function pick(ex: string) {
    src = ex;
    if (mode === 'limit') { pt = EXP[ex] ?? '0'; side = 'both'; }
    updatePreview(); run();
  }

  /** Focusable (with a label) only when the formula really overflows; the right-edge fade shows there is more. */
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

  const fmtNum = (v: number) => (M ? M.limit.fmtNum(v) : String(v));
  const LS = $derived(M?.limit.LIMIT_STRINGS[lang]);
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
      <input type="text" bind:value={src} oninput={onInput} autocomplete="off" spellcheck="false" autocapitalize="off" aria-describedby="{uid}-syntax" aria-invalid={!!err} />
    </label>
    <div class="row">
      {#if mode === 'derivative'}
        <label class="sm">{T.order}
          <select bind:value={n}>{#each [1, 2, 3, 4, 5, 6] as k}<option value={k}>{k}</option>{/each}</select>
        </label>
      {:else}
        <label class="sm">{T.point}
          <input class="pt" type="text" bind:value={pt} oninput={onPoint} autocomplete="off" spellcheck="false" />
        </label>
        <label class="sm">{T.side}
          <select bind:value={side} onchange={onSide}>
            <option value="both">{infPoint ? T.infBoth : T.both}</option>
            <option value="left">{infPoint ? T.infLeft : T.left}</option>
            <option value="right">{infPoint ? T.infRight : T.right}</option>
          </select>
        </label>
      {/if}
      <button class="primary" type="submit" disabled={!ready}>{ready ? T.go : T.loading}</button>
    </div>
  </form>
  <details class="help">
    <summary>{T.help}</summary>
    <p class="muted small" id="{uid}-syntax">{T.syntax}</p>
    <p class="small ex">{T.examples}: {#each EX[mode] as ex, i}<button type="button" class="link" onclick={() => pick(ex)}>{ex}</button>{i < EX[mode].length - 1 ? ' · ' : ''}{/each}</p>
  </details>
  {#if previewHtml}<p class="pv"><span class="muted">{T.preview}</span> {@html previewHtml}</p>{/if}

  <div class="res" aria-live="polite">
    {#if err}<p class="bad" role="alert">{err}</p>{/if}

    {#if dres && M}
      {#each dres.results as r, k}
        {@const resT = M.ast.toTex(r.result)}
        {@const simT = M.ast.toTex(r.simplified)}
        {#if dres.results.length > 1}<h4>{T.order_n(k + 1)}</h4>{/if}
        <div class="eq" use:scrollable={T.formula}>{@html tex(`${M.diff.primeTex(k + 1)} = \\left(${k === 0 ? dres.fTex : M.ast.toTex(dres.results[k - 1]!.simplified)}\\right)'`)}</div>
        <ol class="steps">
          {#each r.steps as s}
            <li>
              <p class="rule">{s.rules.map((x) => M!.diff.RULES[x][lang]).join(' + ')}{#if s.formula}<span class="fm">{@html render(s.formula, false)}</span>{/if}</p>
              <div class="eq" use:scrollable={T.formula}>{@html tex(s.tex)}</div>
            </li>
          {/each}
        </ol>
        {#if simT !== resT}
          <p class="lbl">{T.simplified}</p>
        {/if}
        <div class="eq ans" use:scrollable={T.formula}>{@html tex(`${M.diff.primeTex(k + 1)} = ${simT}`)}</div>
      {/each}
    {/if}

    {#if lres && LS}
      <ol class="steps">
        {#each lres.steps as s}
          <li>
            {#if s.text}<p class="rule">{@html rich(s.text)}</p>{/if}
            {#if s.tex}<div class="eq" use:scrollable={T.formula}>{@html tex(s.tex)}</div>{/if}
          </li>
        {/each}
      </ol>
      {#if lres.dne}
        <p class="lbl">{T.dne}</p><div class="eq ans" use:scrollable={T.formula}>{@html tex(lres.answerTex)}</div>
      {:else if lres.answerTex}
        <p class="lbl">{T.answer}</p><div class="eq ans" use:scrollable={T.formula}>{@html tex(lres.answerTex)}</div>
      {:else if lres.estimateTex}
        <p class="lbl">{T.estimate}</p><div class="eq est" use:scrollable={T.formula}>{@html tex(lres.estimateTex)}</div>
      {/if}
      <details class="num">
        <summary>{T.numCheck}: {#if lres.numeric.kind === 'fin'}≈ {Math.abs(lres.numeric.v!) < 1e-6 ? 0 : fmtNum(lres.numeric.v!)}{:else if lres.numeric.kind === 'inf'}{lres.numeric.s! > 0 ? '+∞' : lres.numeric.s! < 0 ? '−∞' : '∞'}{:else}{T.notExist}{/if}</summary>
        <div class="tbl">
          <table>
            <thead><tr><th>{T.x}</th><th>{T.fx}</th></tr></thead>
            <tbody>{#each lres.numeric.rows as [x, y]}<tr><td>{fmtNum(x)}</td><td>{fmtNum(y)}</td></tr>{/each}</tbody>
          </table>
        </div>
      </details>
      {#if lres.value && lres.agree === true}<p class="ok small">✓ {LS.agree}</p>{/if}
      {#if lres.value && lres.agree === false}<p class="bad small">{LS.disagree}</p>{/if}
      {#if !lres.value && !lres.dne && lres.numeric.kind === 'none' && lres.numeric.left !== undefined && lres.numeric.right !== undefined && Number.isFinite(lres.numeric.left) && Number.isFinite(lres.numeric.right)}
        <p class="muted small">{LS.numSides(fmtNum(lres.numeric.left), fmtNum(lres.numeric.right))}</p>
      {:else if !lres.value && !lres.dne && lres.numeric.kind === 'none'}
        <p class="muted small">{LS.numNone}</p>
      {/if}
    {/if}

    {#if (dres || lres?.answerTex) && !err}
      <div class="row bar">
        <button type="button" onclick={copy}>{T.copy}</button>
        <button type="button" onclick={copyWord}>{T.copyWord}</button>
        <span class="muted st" role="status" aria-live="polite">{msg}</span>
      </div>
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
  .sm select, .sm input { color: var(--fg); min-height: 2.2rem; max-width: 100%; }
  .pt { width: 6rem; font-family: var(--mono); }
  .st { font-size: 0.85rem; }
  .help { margin-top: 0.4rem; font-size: 0.85rem; }
  .help summary { cursor: pointer; color: var(--muted); }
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
  /* formulas wrap at = and +; horizontal scroll only as a last resort, with a fade at the edge that has more */
  .eq { margin: 0.3rem 0; line-height: 2; overflow-x: auto; overflow-y: hidden; }
  .eq:global(.ovf) {
    background:
      linear-gradient(to right, var(--bg), var(--bg)) left / 1.2rem 100% no-repeat local,
      linear-gradient(to left, var(--bg), var(--bg)) right / 1.2rem 100% no-repeat local,
      linear-gradient(to right, color-mix(in srgb, var(--fg) 22%, transparent), transparent) left / 0.9rem 100% no-repeat scroll,
      linear-gradient(to left, color-mix(in srgb, var(--fg) 22%, transparent), transparent) right / 0.9rem 100% no-repeat scroll;
  }
  .eq:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .eq :global(.katex) { font-size: 1.12em; }
  .ans, .est { border-left: 3px solid var(--accent); padding-left: 0.7rem; }
  .est { border-left-color: var(--muted); }
  .lbl { margin: 0.8rem 0 0; font-weight: 600; }
  .bar { margin-top: 0.7rem; }
  .num { margin-top: 0.8rem; }
  .num summary { cursor: pointer; }
  .tbl { overflow-x: auto; }
  .tbl table { display: table; font: 13px var(--mono); }
  .tbl td, .tbl th { text-align: right; padding: 0.15rem 0.6rem; }
</style>
