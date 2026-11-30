<!-- Read-only C code with line numbers and the current line highlighted (shared by SortVis and StructVis). -->
<script lang="ts">
  const NL = '\n';
  import { highlight } from '../../../tools/asd/ccode';

  let { code, line = 0, label }: { code: string; line?: number; label: string } = $props();
  let box: HTMLPreElement;
  const rows = $derived(code.split('\n').map((l) => highlight(l)));

  $effect(() => {
    const n = line;
    if (!box || !n) return;
    const el = box.querySelector<HTMLElement>(`[data-ln="${n}"]`);
    if (!el) return;
    const top = el.offsetTop, h = el.offsetHeight;
    if (top < box.scrollTop + h || top + h > box.scrollTop + box.clientHeight - h) box.scrollTop = Math.max(0, top - box.clientHeight / 3);
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<pre class="code" bind:this={box} aria-label={label} tabindex="0"><code>{#each rows as toks, i}<span class="ln" class:cur={i + 1 === line} data-ln={i + 1} aria-current={i + 1 === line ? 'step' : undefined}><span class="no" aria-hidden="true">{i + 1}</span>{#each toks as t}{#if t.t === 'p'}{t.s}{:else}<span class={t.t}>{t.s}</span>{/if}{/each}{NL}</span>{/each}</code></pre>

<style>
  .code { position: relative; margin: 0; max-height: 26rem; overflow: auto; padding: 0.5rem 0; font-size: 13px; line-height: 1.45; }
  .ln { display: block; padding: 0 0.8rem 0 0; white-space: pre; border-left: 3px solid transparent; }
  .ln.cur { background: color-mix(in srgb, var(--accent) 20%, transparent); border-left-color: var(--accent); }
  .no { display: inline-block; width: 2.4em; padding-right: 0.8em; text-align: right; color: var(--muted); user-select: none; }
  .kw { color: var(--hl-kw, #c792ea); }
  .type { color: var(--hl-type, #82aaff); }
  .num { color: var(--hl-num, #f78c6c); }
  .str { color: var(--hl-str, #c3e88d); }
  .pre { color: var(--hl-pre, #89ddff); }
  .fn { color: var(--hl-fn, #ffcb6b); }
  .com { color: var(--muted); font-style: italic; }
</style>
