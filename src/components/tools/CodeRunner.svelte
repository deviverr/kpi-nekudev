<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import type { EditorView } from 'codemirror';
  import { UI } from '../../i18n/ui';
  import { parseDiagnostics, explainRuntime, type Diag } from '../../tools/c/explain';
  import { normalize } from '../../tools/c/run-core';
  import type { RunResult } from '../../tools/c/run-core';
  import { load, saveCode, markSolved, markFailed, toolUsed } from '../../lib/progress';

  interface Test { in: string; out: string; files?: Record<string, string> }
  let {
    lang, code = '', stdin = '', id = '', tests = [] as Test[], files = {} as Record<string, string>,
    hint = '', solution = '', compact = false, args = [] as string[],
  }: { args?: string[]; lang: 'uk' | 'en'; code?: string; stdin?: string; id?: string; tests?: Test[]; files?: Record<string, string>; hint?: string; solution?: string; compact?: boolean } = $props();

  const T = UI[lang];
  let host: HTMLDivElement;
  let view: EditorView | null = null;
  let src = $state(code);
  let input = $state(stdin);
  let busy = $state(false);
  let status = $state('');
  let output = $state<RunResult | null>(null);
  let diags = $state<Diag[]>([]);
  let rawDiag = $state('');
  let runtimeNote = $state<string | null>(null);
  let verdict = $state<null | { pass: boolean; idx: number; input: string; expected: string; got: string; total: number }>(null);
  let showHint = $state(false);
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let api: typeof import('../../tools/c/runner') | null = null;

  onMount(async () => {
    if (id) { const saved = load().code[id]; if (saved) src = saved; }
    const { createEditor } = await import('../../lib/editor');
    view = createEditor(host, src, (s) => {
      src = s;
      if (id) { clearTimeout(saveTimer); saveTimer = setTimeout(() => saveCode(id, s), 800); }
    }, lang === 'uk' ? 'Редактор коду C. Esc, потім Tab — вийти' : 'C code editor. Esc then Tab to leave');
  });
  onDestroy(() => view?.destroy());

  async function getApi() { return (api ??= await import('../../tools/c/runner')); }

  async function build() {
    const r = await getApi();
    status = r.compilerReady ? T['runner.compiling'] : T['runner.loading'];
    const res = await r.compile(src, {}, (p) => { status = `${T['runner.loading']} ${Math.round(p * 100)}%`; });
    rawDiag = res.diagnostics;
    diags = parseDiagnostics(res.diagnostics, lang);
    return res;
  }

  async function exec(wasm: Uint8Array, stdinText: string, f: Record<string, string>) {
    const r = await getApi();
    status = T['runner.running'];
    try { return await r.run(wasm, { stdin: stdinText, files: f, args }); }
    catch (e) { if ((e as Error).message === r.TIMEOUT) { status = T['runner.timeout']; return null; } throw e; }
  }

  async function onRun() {
    if (busy) return;
    busy = true; output = null; verdict = null; runtimeNote = null; status = '';
    try {
      const res = await build();
      if (!res.ok || !res.wasm) { status = T['runner.compileError']; return; }
      const o = await exec(res.wasm, input, files);
      if (o) { output = o; runtimeNote = explainRuntime(o.exit, o.trap, lang); status = ''; toolUsed(); }
    } catch (e) { status = String(e); }
    finally { busy = false; }
  }

  async function onCheck() {
    if (busy) return;
    busy = true; output = null; verdict = null; runtimeNote = null;
    try {
      const res = await build();
      if (!res.ok || !res.wasm) { status = T['runner.compileError']; markFailed(); return; }
      for (let i = 0; i < tests.length; i++) {
        const tc = tests[i]!;
        const o = await exec(res.wasm, tc.in, { ...files, ...(tc.files ?? {}) });
        if (!o) { verdict = { pass: false, idx: i, input: tc.in, expected: tc.out, got: '', total: tests.length }; markFailed(); return; }
        if (normalize(o.stdout) !== normalize(tc.out)) {
          runtimeNote = explainRuntime(o.exit, o.trap, lang);
          verdict = { pass: false, idx: i, input: tc.in, expected: tc.out, got: o.stdout, total: tests.length };
          status = ''; markFailed(); return;
        }
      }
      verdict = { pass: true, idx: tests.length, input: '', expected: '', got: '', total: tests.length };
      status = '';
      if (id) markSolved(id);
    } catch (e) { status = String(e); }
    finally { busy = false; }
  }

  function reset() {
    view?.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: code } });
  }
  function showSolution() {
    view?.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: solution } });
  }
  function jump(line: number) {
    if (!view || line < 1 || line > view.state.doc.lines) return;
    const l = view.state.doc.line(line);
    view.dispatch({ selection: { anchor: l.from }, scrollIntoView: true });
    view.focus();
  }

  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const lines = (s: string) => s.replace(/\n$/, '').split('\n');
  function diffRows(exp: string, got: string) {
    const a = lines(normalize(exp)), b = lines(normalize(got));
    const n = Math.max(a.length, b.length);
    return Array.from({ length: n }, (_, i) => ({ e: a[i] ?? '', g: b[i] ?? '', same: (a[i] ?? '') === (b[i] ?? '') }));
  }
</script>

<div class="runner" class:compact>
  <div class="ed" bind:this={host}></div>
  {#if !tests.length && (!compact || /scanf|getchar|fgets|getline|stdin/.test(src))}
    <label class="lbl">{T['runner.stdin']}
      <textarea rows="2" bind:value={input} spellcheck="false"></textarea>
    </label>
  {/if}
  <div class="row bar">
    {#if tests.length}
      <button class="primary" onclick={onCheck} disabled={busy}>{T['runner.check']}</button>
      <button onclick={onRun} disabled={busy}>{T['runner.run']}</button>
    {:else}
      <button class="primary" onclick={onRun} disabled={busy}>▶ {T['runner.run']}</button>
    {/if}
    <button onclick={reset} disabled={busy}>{T['runner.reset']}</button>
    {#if hint}<button onclick={() => (showHint = !showHint)} aria-expanded={showHint}>{T['runner.hint']}</button>{/if}
    {#if solution && verdict && !verdict.pass}<button onclick={showSolution}>{T['runner.solution']}</button>{/if}
    <span class="status" role="status" aria-live="polite">{status}</span>
  </div>
  {#if showHint}<p class="hint">{hint}</p>{/if}

  {#if diags.length}
    <ul class="diags">
      {#each diags as d}
        <li class={d.kind}>
          <button class="link" onclick={() => jump(d.line)} disabled={!d.line}>{d.line ? `${d.line}:${d.col}` : 'ld'}</button>
          <code>{d.kind}: {d.msg}</code>
          {#if d.explain}<p>{@html esc(d.explain).replace(/`([^`]+)`/g, '<code>$1</code>')}</p>{/if}
        </li>
      {/each}
    </ul>
  {:else if rawDiag && status === T['runner.compileError']}
    <pre>{rawDiag}</pre>
  {/if}

  {#if verdict}
    {#if verdict.pass}
      <p class="ok verdict">✓ {T['runner.passed']} ({verdict.total}/{verdict.total})</p>
    {:else}
      <div class="bad verdict">✗ {T['runner.failed']}: {T['runner.test']} {verdict.idx + 1}/{verdict.total}</div>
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
    <div class="out">
      <div class="muted small">{T['runner.stdout']} · {T['runner.exit']} {output.exit}</div>
      <pre>{output.stdout}{output.truncated ? '\n…' : ''}</pre>
      {#if output.stderr}<pre class="bad">{output.stderr}</pre>{/if}
    </div>
  {/if}
  {#if runtimeNote}<p class="bad">{runtimeNote}</p>{/if}
</div>

<style>
  .runner { margin: 1rem 0; }
  .ed :global(.cm-editor) { max-height: 32rem; }
  .ed :global(.cm-scroller) { min-height: 6rem; }
  .compact .ed :global(.cm-scroller) { min-height: 3rem; }
  .lbl { display: block; margin-top: 0.5rem; font-size: 0.85rem; color: var(--muted); }
  .lbl textarea { display: block; width: 100%; margin-top: 0.2rem; color: var(--fg); }
  .bar { margin-top: 0.5rem; }
  .status { font-size: 0.88rem; color: var(--muted); }
  .hint { border-left: 3px solid var(--accent); padding-left: 0.8rem; }
  .diags { list-style: none; padding: 0; margin: 0.6rem 0; font-size: 0.9rem; }
  .diags li { border-left: 3px solid var(--bad); padding: 0.3rem 0.6rem; margin: 0.3rem 0; background: var(--bg2); }
  .diags li.warning { border-color: var(--accent); }
  .diags li.note { border-color: var(--line); }
  .diags p { margin: 0.3rem 0 0; }
  .link { background: none; border: 0; color: var(--accent); padding: 0 0.3rem 0 0; min-height: 0; font: 0.85rem var(--mono); text-decoration: underline; }
  .verdict { font-weight: 600; margin: 0.7rem 0 0.3rem; }
  .small { font-size: 0.82rem; margin: 0.3rem 0 0; }
  .out pre { margin-top: 0.2rem; white-space: pre-wrap; }
  .diff { width: 100%; display: table; font-size: 0.85rem; }
  .diff td { width: 50%; white-space: pre-wrap; }
  .diff tr.mismatch td { background: color-mix(in srgb, var(--bad) 14%, transparent); }
</style>
