<!-- Multiple-choice check card. Keys 1–4 pick an option while `active`. reveal=false (exam): no colours, no «why». -->
<script lang="ts">
  import { md, mdInline } from '../../lib/lesson/md';
  import type { QuizCard } from '../../lib/lesson/quiz';
  import Feedback from './Feedback.svelte';

  type Choice = Extract<QuizCard, { t: 'choice' }>;
  let { card, lang, reveal = true, active = true, onanswer }: {
    card: Choice; lang: 'uk' | 'en'; reveal?: boolean; active?: boolean; onanswer: (ok: boolean, given: string) => void;
  } = $props();

  let picked = $state<number | null>(null);
  const opts = $derived(card.options[lang]);

  function pick(i: number) {
    if (picked !== null) return;
    picked = i;
    onanswer(i === card.answer, opts[i] ?? '');
  }
  function onkey(e: KeyboardEvent) {
    if (!active || picked !== null || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.closest('input, textarea, select, [contenteditable="true"], .cm-editor'))) return;
    const n = Number(e.key);
    if (Number.isInteger(n) && n >= 1 && n <= opts.length) { e.preventDefault(); pick(n - 1); }
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="q">{@html md(card.q[lang])}</div>
<div class="opts" role="group" aria-label={lang === 'uk' ? 'Варіанти відповіді' : 'Answer options'}>
  {#each opts as o, i}
    <button type="button" class="opt"
      class:sel={picked === i}
      class:right={reveal && picked !== null && i === card.answer}
      class:wrong={reveal && picked === i && i !== card.answer}
      aria-pressed={picked === i}
      disabled={picked !== null && picked !== i && !(reveal && i === card.answer)}
      onclick={() => pick(i)}>
      <span class="k" aria-hidden="true">{i + 1}</span><span class="t">{@html mdInline(o)}</span>
    </button>
  {/each}
</div>
{#if reveal && picked !== null}
  <Feedback {lang} ok={picked === card.answer} why={card.why[lang]} />
{/if}

<style>
  .q :global(p:first-child) { margin-top: 0; }
  .opts { display: grid; gap: 0.5rem; margin-top: 0.8rem; }
  .opt { display: flex; align-items: center; gap: 0.7rem; width: 100%; text-align: left; padding: 0.65rem 0.8rem; min-height: 48px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--bg2); color: var(--fg); font: inherit; }
  .opt:hover:not(:disabled) { border-color: var(--accent); }
  .opt:disabled { opacity: 0.55; cursor: default; }
  .k { flex: none; width: 1.6rem; height: 1.6rem; display: grid; place-items: center; border: 1px solid var(--line); border-radius: 4px; font: 0.8rem var(--mono); color: var(--muted); }
  .sel { border-color: var(--accent); }
  .right { border-color: var(--ok); background: color-mix(in srgb, var(--ok) 14%, var(--bg2)); opacity: 1 !important; }
  .wrong { border-color: var(--bad); background: color-mix(in srgb, var(--bad) 14%, var(--bg2)); }
  .t :global(code) { white-space: pre-wrap; }
</style>
