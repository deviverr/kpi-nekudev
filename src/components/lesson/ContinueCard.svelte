<!-- «Continue» card: the most recently touched unfinished lesson, else the first unfinished lesson in course order.
     Props: lang; lessons: { key: "<subject>/<slug>", href, title, subject }[] in course order; allDoneHref? (default tests page). -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { load } from '../../lib/progress';

  interface L { key: string; href: string; title: string; subject: string }
  let { lang, lessons, allDoneHref }: { lang: 'uk' | 'en'; lessons: L[]; allDoneHref?: string } = $props();
  const T = {
    uk: { cont: 'Продовжити', start: 'Почати', next: 'Наступний урок', resume: 'Продовжити урок', step: 'крок', done: 'Усі уроки пройдено', tests: 'Перевірте себе в тестах' },
    en: { cont: 'Continue', start: 'Start', next: 'Next lesson', resume: 'Continue the lesson', step: 'step', done: 'All lessons completed', tests: 'Test yourself' },
  }[lang];

  // resume (most recent unfinished) > first lesson not done > null (all done)
  let pick = $state<{ l: L; kind: 'resume' | 'next'; step: number } | null>(null);
  let allDone = $state(false);
  // svelte-ignore state_referenced_locally
  if (lessons[0]) pick = { l: lessons[0], kind: 'next', step: 0 };

  onMount(() => {
    const p = load();
    const started = lessons.filter((l) => { const s = p.lessons[l.key]; return s && !s.done && s.step > 0; })
      .sort((a, b) => (p.lessons[b.key]!.at ?? 0) - (p.lessons[a.key]!.at ?? 0));
    if (started[0]) { pick = { l: started[0], kind: 'resume', step: p.lessons[started[0].key]!.step }; return; }
    const nx = lessons.find((l) => !p.lessons[l.key]?.done);
    if (nx) { pick = { l: nx, kind: 'next', step: 0 }; return; }
    pick = null; allDone = lessons.length > 0;
  });
</script>

{#if pick}
  <a class="cc" href={pick.l.href}>
    <span class="k muted">{pick.kind === 'resume' ? T.resume : T.next}</span>
    <strong class="t">{pick.l.title}</strong>
    <span class="go">{pick.kind === 'resume' ? T.cont : T.start} →</span>
  </a>
{:else if allDone}
  <a class="cc" href={allDoneHref ?? (lang === 'uk' ? '/tests/' : '/en/tests/')}>
    <span class="k muted">{T.done}</span>
    <strong class="t">{T.tests}</strong>
    <span class="go">→</span>
  </a>
{/if}

<style>
  .cc { display: grid; grid-template-columns: 1fr auto; grid-template-areas: 'k go' 't go'; align-items: center; gap: 0.1rem 1rem; padding: 0.8rem 1rem; border: 1px solid var(--accent); border-radius: var(--radius); text-decoration: none; color: var(--fg); background: color-mix(in srgb, var(--accent) 8%, var(--bg)); }
  .cc:hover { background: color-mix(in srgb, var(--accent) 14%, var(--bg)); }
  .cc:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .k { grid-area: k; font-size: 0.8rem; }
  .t { grid-area: t; min-width: 0; }
  .go { grid-area: go; font-weight: 600; color: var(--accent); white-space: nowrap; }
</style>
