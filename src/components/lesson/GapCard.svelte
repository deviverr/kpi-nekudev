<!-- Fill-the-gap check card: q contains one "___"; any of `answers` is accepted (trim, case-insensitive, apostrophes unified). -->
<script lang="ts">
  import { md, esc } from '../../lib/lesson/md';
  import { checkGap, type QuizCard } from '../../lib/lesson/quiz';
  import Feedback from './Feedback.svelte';

  type Gap = Extract<QuizCard, { t: 'gap' }>;
  let { card, lang, reveal = true, onanswer }: {
    card: Gap; lang: 'uk' | 'en'; reveal?: boolean; active?: boolean; onanswer: (ok: boolean, given: string) => void;
  } = $props();
  const T = { uk: { label: 'Ваша відповідь', check: 'Перевірити' }, en: { label: 'Your answer', check: 'Check' } }[lang];
  const uid = `gap-${Math.random().toString(36).slice(2, 8)}`;

  let value = $state('');
  let done = $state<null | boolean>(null);
  function submit(e?: Event) {
    e?.preventDefault();
    if (done !== null || !value.trim()) return;
    done = checkGap(card.answers[lang], value);
    onanswer(done, value.trim());
  }
</script>

<div class="q">{@html md(card.q[lang].replace('___', '______'))}</div>
<form class="row" onsubmit={submit}>
  <label class="sr" for={uid}>{T.label}</label>
  <input id={uid} type="text" autocomplete="off" autocapitalize="off" spellcheck="false" bind:value disabled={done !== null}
    class:right={reveal && done === true} class:wrong={reveal && done === false} placeholder={T.label} />
  <button type="submit" class="primary" disabled={done !== null || !value.trim()}>{T.check}</button>
</form>
{#if reveal && done !== null}
  <Feedback {lang} ok={done} why={card.why[lang]} correct={`<code>${esc(card.answers[lang][0] ?? '')}</code>`} />
{/if}

<style>
  .q :global(p:first-child) { margin-top: 0; }
  form { margin-top: 0.8rem; flex-wrap: nowrap; }
  input { flex: 1; min-width: 0; min-height: 44px; font: 1rem var(--mono); padding: 0.4rem 0.6rem; }
  .right { border-color: var(--ok); }
  .wrong { border-color: var(--bad); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
