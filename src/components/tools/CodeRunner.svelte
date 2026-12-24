<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import type { EditorView } from 'codemirror';
  import { UI } from '../../i18n/ui';
  import { parseDiagnostics, explainRuntime, type Diag } from '../../tools/c/explain';
  import { normalize } from '../../tools/c/run-core';
  import type { RunResult } from '../../tools/c/run-core';
  import { load, saveCode, markSolved, markFailed, toolUsed } from '../../lib/progress';
  import { checkRules } from '../../lib/exercise-rules';
  import { inline } from '../../lib/inline';
  import type { Rule } from '../../data/exercises';

  interface Test { in: string; out: string; files?: Record<string, string> }
  let {
    lang, code = '', stdin = '', id = '', tests = [] as Test[], sample = 0, files = {} as Record<string, string>,
    hints = [] as string[], solution = '', compact = false, args = [] as string[], must = [] as Rule[], mustNot = [] as Rule[],
    testsUrl = '', onpass,
  }: {
    testsUrl?: string;
    /** called after all tests pass (used by the lesson player) */
    onpass?: (info: { hints: number; fails: number }) => void;
    lang: 'uk' | 'en'; code?: string; stdin?: string; id?: string; tests?: Test[]; sample?: number; files?: Record<string, string>;
    hints?: string[]; solution?: string; compact?: boolean; args?: string[]; must?: Rule[]; mustNot?: Rule[];
  } = $props();

  const T = UI[lang];
  const NL = '\n';
  const L = lang === 'uk'
    ? { line: 'рядок', firstRun: 'Перший запуск завантажить компілятор (≈17 МБ). Далі він працює з кешу, навіть офлайн.', hidden: 'прихований тест', diffLine: 'Вивід відрізняється в рядку', rule: 'Перевірка коду', more: 'Ще підказка', solutionAfter: 'Розв’язок стане доступним після двох невдалих спроб зі зміненим кодом і всіх підказок.', truncated: 'Вивід обрізано: показано перші 200 рядків.', shown: 'Підказка', crashed: 'Програма аварійно зупинилась на цьому тесті (див. пояснення нижче). Перевірте великі значення: чи вміщується результат у тип (int до 2 147 483 647)?', input: 'Вхідні дані' }
    : { line: 'line', firstRun: 'The first run downloads the compiler (≈17 MB). After that it runs from cache, even offline.', hidden: 'hidden test', diffLine: 'Output differs at line', rule: 'Code check', more: 'Next hint', solutionAfter: 'The solution unlocks after two failed attempts with changed code and all hints.', truncated: 'Output truncated: first 200 lines shown.', shown: 'Hint', crashed: 'The program crashed on this test (see the note below). Check large values: does the result fit the type (int up to 2,147,483,647)?', input: 'Input' };

  let host: HTMLDivElement;
  let view: EditorView | null = null;
  let src = $state(code);
  let input = $state(stdin || tests[0]?.in || '');
  let busy = $state(false);
  let status = $state('');
  let output = $state<RunResult | null>(null);
  let diags = $state<Diag[]>([]);
  let rawDiag = $state('');
  let runtimeNote = $state<string | null>(null);
  let ruleMsg = $state<string | null>(null);
  let verdict = $state<null | { pass: boolean; idx: number; hidden: boolean; input: string; expected: string; got: string; total: number; diffAt: number; crashed?: boolean }>(null);
  let hintsShown = $state(0);
  let fails = $state(0);
  let firstRun = $state(false);
  let ready = $state(false);
  let tooLong = $state(false);
  let showStdin = $state(false);
  let lastFailedSrc = '';
  let resultEl: HTMLDivElement;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let api: typeof import('../../tools/c/runner') | null = null;
  let setErrLines: ((lines: number[]) => void) | null = null;
  const canSolve = $derived(!!solution && fails >= 2 && hintsShown >= hints.length);

  onMount(async () => {
    if (id) { const saved = load().code[id]; if (saved) src = saved; }
    try { firstRun = localStorage.getItem('cc-loaded') !== '1'; } catch { firstRun = true; }
    const { createEditor, errorLines } = await import('../../lib/editor');
    const el = errorLines();
    view = createEditor(host, src, (s) => {
      src = s;
      setErrLines?.([]);
      if (id) { clearTimeout(saveTimer); saveTimer = setTimeout(() => { tooLong = !saveCode(id, s); }, 800); }
    }, lang === 'uk' ? 'Редактор коду C. Esc, потім Tab — вийти' : 'C code editor. Esc then Tab to leave', [el.extension]);
    setErrLines = (lines) => view && el.set(view, lines);
    ready = true;
  });
  onDestroy(() => view?.destroy());

  async function getApi() { return (api ??= await import('../../tools/c/runner')); }

  async function build() {
    const r = await getApi();
    status = r.compilerReady ? T['runner.compiling'] : T['runner.loading'];
    const t0 = Date.now();
    let pct = '';
    const tick = r.compilerReady ? 0 : window.setInterval(() => { status = `${T['runner.loading']} ${pct} ${Math.round((Date.now() - t0) / 1000)} с`; }, 1000);
    const res = await r.compile(src, {}, (done, total) => {
      pct = total ? `${Math.min(99, Math.round((done / total) * 100))}%` : '';
    }).finally(() => clearInterval(tick));
    firstRun = false;
    rawDiag = res.diagnostics;
    diags = parseDiagnostics(res.diagnostics, lang);
    setErrLines?.(diags.filter((d) => d.kind === 'error' && d.line).map((d) => d.line));
    return res;
  }

  async function exec(wasm: Uint8Array, stdinText: string, f: Record<string, string>) {
    const r = await getApi();
    status = T['runner.running'];
    try { return await r.run(wasm, { stdin: stdinText, files: f, args }); }
    catch (e) { if ((e as Error).message === r.TIMEOUT) { status = T['runner.timeout']; return null; } throw e; }
  }

  function reveal() { requestAnimationFrame(() => resultEl?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })); }
  function countFail() { if (src !== lastFailedSrc && src.trim() !== code.trim()) fails++; lastFailedSrc = src; markFailed(); }
  function reset_() { output = null; verdict = null; runtimeNote = null; ruleMsg = null; status = ''; diags = []; rawDiag = ''; }

  async function onRun() {
    if (busy) return;
    busy = true; reset_();
    try {
      const res = await build();
      if (!res.ok || !res.wasm) { status = T['runner.compileError']; return; }
      const o = await exec(res.wasm, input, files);
      if (o) { output = o; runtimeNote = explainRuntime(o.exit, o.trap, lang); status = ''; toolUsed(); }
    } catch (e) { status = String(e); }
    finally { busy = false; reveal(); }
  }

  async function onCheck() {
    if (busy) return;
    busy = true; reset_();
    try {
      const rule = checkRules({ must, mustNot }, src, lang);
      if (rule) { ruleMsg = rule; countFail(); return; }
      const res = await build();
      if (!res.ok || !res.wasm) { status = T['runner.compileError']; countFail(); return; }
      let all: Test[] = tests;
      if (testsUrl) all = await fetch(testsUrl).then((r) => r.json());
      for (let i = 0; i < all.length; i++) {
        const tc = all[i]!;
        const hidden = i >= sample;
        const o = await exec(res.wasm, tc.in, { ...files, ...(tc.files ?? {}) });
        let crashed = false;
        const fail = (got: string) => {
          const a = normalize(tc.out).split('\n'), b = normalize(got).split('\n');
          let k = 0; while (k < Math.max(a.length, b.length) && a[k] === b[k]) k++;
          verdict = { pass: false, idx: i, hidden, input: tc.in, expected: tc.out, got, total: all.length, diffAt: k + 1, crashed };
          countFail();
        };
        if (!o) { fail(''); if (verdict) verdict.crashed = true; runtimeNote = T['runner.timeout']; return; }
        if (normalize(o.stdout) !== normalize(tc.out)) {
          crashed = !!o.trap;
          runtimeNote = o.trap || o.exit ? explainRuntime(o.exit, o.trap, lang) : null;
          status = ''; fail(o.stdout); return;
        }
      }
      verdict = { pass: true, idx: all.length, hidden: false, input: '', expected: '', got: '', total: all.length, diffAt: 0 };
      status = '';
      if (id) markSolved(id);
      onpass?.({ hints: hintsShown, fails });
    } catch (e) { status = String(e); }
    finally { busy = false; reveal(); }
  }

  function insertKey(k: string) {
    if (!view) return;
    const text = k === 'Tab' ? '    ' : k === '\\n' ? '\\n' : k;
    const r = view.state.selection.main;
    view.dispatch({ changes: { from: r.from, to: r.to, insert: text }, selection: { anchor: r.from + text.length } });
    view.focus();
  }
  function setDoc(text: string) { view?.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }); }
  function jump(line: number) {
    if (!view || line < 1 || line > view.state.doc.lines) return;
    const l = view.state.doc.line(line);
    view.dispatch({ selection: { anchor: l.from }, scrollIntoView: true });
    view.focus();
  }
  const lines = (s: string) => s.replace(/\n$/, '').split('\n');
  function diffRows(exp: string, got: string) {
    const a = lines(normalize(exp)), b = lines(normalize(got));
    return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => ({ e: a[i] ?? '', g: b[i] ?? '', same: (a[i] ?? '') === (b[i] ?? '') }));
  }
  const capped = (s: string) => { const ls = s.split('\n'); return ls.length > 200 ? { text: ls.slice(0, 200).join('\n'), cut: true } : { text: s, cut: false }; };
</script>

<div class="runner" class:compact>
  <div class="ed" bind:this={host} style:min-height={ready ? null : `${Math.min(32, code.split('\n').length) * 21 + 14}px`}></div>
  {#if ready}
    <div class="keys" aria-label={lang === 'uk' ? 'Символи' : 'Symbols'}>
      {#each [';', '{', '}', '(', ')', '[', ']', '*', '&', '%', '"', '<', '>', '=', '\\n', 'Tab'] as k}
        <button type="button" tabindex="-1" onmousedown={(e) => e.preventDefault()} onclick={() => insertKey(k)}>{k === '\\n' ? '\\n' : k}</button>
      {/each}
    </div>
  {/if}
  {#if !compact || showStdin || /scanf|getchar|fgets|getline|stdin/.test(src)}
    <label class="lbl">{T['runner.stdin']}{#if tests.length || testsUrl}&nbsp;<span class="muted">({lang === 'uk' ? 'для «Запустити»' : 'for “Run”'})</span>{/if}
      <textarea rows="2" bind:value={input} spellcheck="false"></textarea>
    </label>
  {:else}
    <button class="link small stdin-toggle" onclick={() => (showStdin = true)}>+ {T['runner.stdin']}</button>
  {/if}
  <div class="row bar">
    {#if tests.length || testsUrl}
      <button class="primary" onclick={onCheck} disabled={!ready} aria-busy={busy}>{T['runner.check']}</button>
      <button onclick={onRun} disabled={!ready} aria-busy={busy}>{T['runner.run']}</button>
    {:else}
      <button class="primary" onclick={onRun} disabled={!ready} aria-busy={busy}>▶ {T['runner.run']}</button>
    {/if}
    <button onclick={() => setDoc(code)} disabled={!ready}>{T['runner.reset']}</button>
    {#if hintsShown < hints.length}<button onclick={() => hintsShown++}>{hintsShown ? L.more : T['runner.hint']} ({hintsShown + 1}/{hints.length})</button>{/if}
    {#if canSolve}<button onclick={() => setDoc(solution)}>{T['runner.solution']}</button>{/if}
    <span class="status" role="status">{status}</span>
  </div>
  {#if tooLong}<p class="note" role="status">{lang === 'uk' ? 'Програма завелика, щоб її зберегти (понад 20 000 символів). Запускати можна, але після перезавантаження сторінки зміни зникнуть.' : 'The program is too long to be saved (over 20,000 characters). You can run it, but changes are lost when the page is reloaded.'}</p>{/if}
  {#if firstRun && !busy}<p class="note">{L.firstRun}</p>{/if}
  {#each hints.slice(0, hintsShown) as h, i}<p class="hint"><span class="muted">{L.shown} {i + 1}.</span> {@html inline(h)}</p>{/each}
  {#if solution && !canSolve && (fails > 0 || lastFailedSrc)}<p class="note">{L.solutionAfter}</p>{/if}

  <div aria-live="polite" bind:this={resultEl}>
    {#if ruleMsg}<p class="bad verdict">✗ {L.rule}: {@html inline(ruleMsg)}</p>{/if}

    {#if diags.length}
      <ul class="diags">
        {#each diags.filter((d, i, a) => a.findIndex((x) => x.msg === d.msg && x.kind === d.kind) === i) as d}
          <li class={d.kind}>
            <button class="link" onclick={() => jump(d.line)} disabled={!d.line}>{d.line ? `${L.line} ${d.line}:${d.col}` : 'ld'}</button>
            <code>{d.kind}: {d.msg}</code>
            {#if d.line && src.split('\n')[d.line - 1] !== undefined}<pre class="caret">{src.split('\n')[d.line - 1] + NL}{' '.repeat(Math.max(0, d.col - 1))}^</pre>{/if}
            {#if d.explain}<p>{@html inline(d.explain)}</p>{/if}
          </li>
        {/each}
      </ul>
    {:else if rawDiag && status === T['runner.compileError']}
      <pre>{rawDiag}</pre>
    {/if}

    {#if verdict}
      {#if verdict.pass}
        <p class="ok verdict">✓ {T['runner.passed']} ({verdict.total}/{verdict.total})</p>
      {:else if verdict.hidden}
        <p class="bad verdict">✗ {T['runner.failed']}: {T['runner.test']} {verdict.idx + 1}/{verdict.total} ({L.hidden})</p>
        <p class="muted small">{verdict.crashed ? L.crashed : `${L.diffLine} ${verdict.diffAt}.`}</p>
      {:else}
        <p class="bad verdict">✗ {T['runner.failed']}: {T['runner.test']} {verdict.idx + 1}/{verdict.total}</p>
        {#if verdict.input}<p class="muted small">{T['runner.input']}:</p><pre>{verdict.input}</pre>{/if}
        <table class="diff">
          <thead><tr><th>{T['runner.expected']}</th><th>{T['runner.got']}</th></tr></thead>
          <tbody>
            {#each diffRows(verdict.expected, verdict.got) as r}
              <tr class:mismatch={!r.same}><td>{#if r.e}<code>{r.e}</code>{:else}<span class="muted">—</span>{/if}</td><td>{#if r.g}<code>{r.g}</code>{:else}<span class="muted">{lang === 'uk' ? '(порожньо)' : '(empty)'}</span>{/if}</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
    {/if}

    {#if output}
      {@const c = capped(output.stdout)}
      <div class="out">
        <div class="muted small">{T['runner.stdout']} · {T['runner.exit']} {output.exit}</div>
        <pre>{c.text}</pre>
        {#if c.cut || output.truncated}<p class="muted small">{L.truncated}</p>{/if}
        {#if output.stderr}<pre class="bad">{capped(output.stderr).text}</pre>{/if}
      </div>
    {/if}
    {#if runtimeNote}<p class="bad">{runtimeNote}</p>{/if}
  </div>
</div>

<style>
  .runner { margin: 1rem 0; }
  .ed :global(.cm-editor) { max-height: 32rem; }
  .ed :global(.cm-scroller) { min-height: 6rem; }
  .compact .ed :global(.cm-scroller) { min-height: 3rem; }
  .keys { display: none; gap: 0.25rem; overflow-x: auto; padding: 0.3rem 0; }
  .keys button { min-width: 44px; min-height: 40px; font: 1rem var(--mono); padding: 0 0.4rem; flex: none; }
  @media (pointer: coarse) { .keys { display: flex; } }
  .stdin-toggle { min-height: 44px; padding: 0.3rem 0; }
  .caret { margin: 0.3rem 0 0; padding: 0.3rem 0.5rem; font-size: 0.8rem; }
  .lbl { display: block; margin-top: 0.5rem; font-size: 0.85rem; color: var(--muted); }
  .lbl textarea { display: block; width: 100%; margin-top: 0.2rem; color: var(--fg); }
  .bar { margin-top: 0.5rem; }
  .status { font-size: 0.88rem; color: var(--muted); }
  .note { font-size: 0.85rem; color: var(--muted); margin: 0.4rem 0; }
  .hint { border-left: 3px solid var(--accent); padding-left: 0.8rem; }
  .diags { list-style: none; padding: 0; margin: 0.6rem 0; font-size: 0.9rem; }
  .diags li { border-left: 3px solid var(--bad); padding: 0.3rem 0.6rem; margin: 0.3rem 0; background: var(--bg2); }
  .diags li.warning { border-color: var(--accent); }
  .diags li.note { border-color: var(--line); opacity: 0.8; }
  .diags p { margin: 0.3rem 0 0; }
  .link { background: none; border: 0; color: var(--accent); padding: 0 0.4rem 0 0; min-height: 0; font: 0.85rem var(--mono); text-decoration: underline; }
  .verdict { font-weight: 600; margin: 0.7rem 0 0.3rem; }
  .small { font-size: 0.82rem; margin: 0.3rem 0 0; }
  .out pre { margin-top: 0.2rem; white-space: pre-wrap; max-height: 24rem; overflow: auto; }
  .diff { width: 100%; display: table; font-size: 0.85rem; }
  .diff td { width: 50%; white-space: pre-wrap; }
  .diff tr.mismatch td { background: color-mix(in srgb, var(--bad) 14%, transparent); }
</style>
