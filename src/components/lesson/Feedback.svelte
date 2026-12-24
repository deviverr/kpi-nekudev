<!-- Answer feedback block shared by the check cards. -->
<script lang="ts">
  import { md } from '../../lib/lesson/md';
  let { lang, ok, why, correct = '' }: { lang: 'uk' | 'en'; ok: boolean; why: string; correct?: string } = $props();
  const T = { uk: { ok: 'Правильно!', bad: 'Не зовсім.', answer: 'Правильна відповідь' }, en: { ok: 'Correct!', bad: 'Not quite.', answer: 'Correct answer' } }[lang];
</script>

<div class="fb" class:good={ok} class:wrong={!ok}>
  <p class="head">{ok ? '✓' : '✗'} {ok ? T.ok : T.bad}</p>
  <!-- «Next» gets the focus after an answer and is described by this block, so a screen reader reads it out. -->
  <div id="answer-why">
    {#if !ok && correct}<div class="corr"><span class="muted">{T.answer}:</span> {@html correct}</div>{/if}
    <div class="why">{@html md(why)}</div>
  </div>
</div>

<style>
  .fb { border-left: 3px solid; padding: 0.5rem 0.8rem; margin-top: 0.9rem; border-radius: 0 var(--radius) var(--radius) 0; background: var(--bg2); animation: pop 0.18s ease-out; scroll-margin: 0.8rem; }
  .good { border-color: var(--ok); }
  .wrong { border-color: var(--bad); }
  .head { font-weight: 700; margin: 0 0 0.3rem; }
  .good .head { color: var(--ok); }
  .wrong .head { color: var(--bad); }
  .corr { margin-bottom: 0.3rem; }
  .corr :global(.order) { margin: 0.3rem 0; padding-left: 1.6rem; }
  .corr :global(.order code) { white-space: pre-wrap; }
  .why :global(p) { margin: 0.25rem 0; }
  @keyframes pop { from { opacity: 0; transform: translateY(0.3rem); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .fb { animation: none; } }
</style>
