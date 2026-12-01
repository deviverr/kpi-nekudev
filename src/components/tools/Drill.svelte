<!--
  Spelling drills (id `drill`) per «Український правопис» (2019).
  Props:
    lang: 'uk' | 'en'
    topic?: TopicId | 'all'   preselected topic: apostrophe, soft, simplify, double, prefix, alternation,
                              capital, hyphen, foreign, vocative, punct, business (default 'all')
  A round of 10 questions starts as soon as the tool loads (and again when the topic changes);
  a wrong answer is asked again at the end of the round (up to 2 times).
  On English pages the instruction and the explanation are in English; tested Ukrainian words stay Ukrainian.
  Keys: 1–4 choose an option, Enter goes to the next question.
-->
<script lang="ts">
  import { TOPICS, drillsFor, isCorrect, type DrillItem, type TopicId } from '../../tools/ukr/drills';
  import { newRound, answer, current, done, score, isRepeat, shuffle, type Round } from '../../tools/ukr/round';
  import { toolUsed } from '../../lib/progress';
  import { onMount } from 'svelte';

  let { lang, topic = 'all' }: { lang: 'uk' | 'en'; topic?: TopicId | 'all' } = $props();

  const T = {
    uk: {
      topic: 'Тема', all: 'Усі теми', start: 'Новий раунд', q: 'Питання', of: 'з', repeat: 'повтор: помилкові питання повертаються в кінці раунду',
      check: 'Перевірити', type: 'Впишіть відповідь', orPick: 'або оберіть:', ok: 'Правильно.', bad: 'Неправильно. Правильна відповідь:',
      next: 'Далі', result: 'Результат', firstTry: 'з першої спроби', again: 'Ще раунд', mistakes: 'Помилки цього раунду',
      perfect: 'Без жодної помилки.', hint: 'Клавіші 1–4 — вибір варіанта, Enter — далі.',
    },
    en: {
      topic: 'Topic', all: 'All topics', start: 'New round', q: 'Question', of: 'of', repeat: 'repeat: missed questions come back at the end of the round',
      check: 'Check', type: 'Type the answer', orPick: 'or pick:', ok: 'Correct.', bad: 'Wrong. The correct answer is',
      next: 'Next', result: 'Score', firstTry: 'on the first try', again: 'Another round', mistakes: 'Mistakes in this round',
      perfect: 'No mistakes at all.', hint: 'Keys 1–4 pick an option, Enter goes on.',
    },
  }[lang];

  const ROUND = 10;
  const validTopic = (t: string): TopicId | 'all' => (t === 'all' || TOPICS.some((x) => x.id === t) ? (t as TopicId | 'all') : 'all');
  let sel = $state<TopicId | 'all'>(validTopic(topic));
  let pool = $derived(drillsFor(sel));
  let byId = $derived(new Map(pool.map((d) => [d.id, d])));

  let round = $state<Round | null>(null);
  let opts = $state<string[]>([]);
  let typed = $state('');
  let picked = $state<string | null>(null);
  let wasRight = $state(false);
  let nextBtn = $state<HTMLButtonElement | null>(null);
  let firstBtn = $state<HTMLButtonElement | null>(null);

  const item = $derived<DrillItem | undefined>(round ? byId.get(current(round) ?? '') : undefined);

  function start(focus = true) {
    round = newRound(pool.map((d) => d.id), ROUND);
    prepare(focus);
  }
  function prepare(focus = true) {
    picked = null; typed = '';
    const it = round ? byId.get(current(round) ?? '') : undefined;
    opts = it ? shuffle(it.options) : [];
    if (focus) queueMicrotask(() => firstBtn?.focus({ preventScroll: true }));
  }
  function choose(choice: string) {
    if (!item || picked !== null || !choice.trim()) return;
    picked = choice;
    wasRight = isCorrect(item, choice);
    queueMicrotask(() => nextBtn?.focus({ preventScroll: true }));
  }
  function next() {
    if (!round || picked === null) return;
    round = answer(round, wasRight);
    if (done(round)) toolUsed();
    else prepare();
  }
  function onKey(e: KeyboardEvent) {
    if (!item) return;
    const inField = (e.target as HTMLElement).tagName === 'INPUT';
    if (picked === null && !inField && /^[1-4]$/.test(e.key)) {
      const o = opts[Number(e.key) - 1];
      if (o) { e.preventDefault(); choose(o); }
    } else if (picked !== null && e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') {
      e.preventDefault(); next();
    }
  }
  function changeTopic() { queueMicrotask(() => start(false)); }
  // start a round right away, without moving focus into the tool on page load
  onMount(() => start(false));

  const parts = (q: string) => q.split('___');
  const mistakes = $derived(round && done(round) ? Object.entries(round.first).filter(([, v]) => !v).map(([id]) => byId.get(id)).filter((x): x is DrillItem => !!x) : []);
  const answeredCount = $derived(round ? Object.keys(round.first).length + (isRepeat(round) ? 0 : 1) : 0);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="drill" onkeydown={onKey}>
  <div class="row">
    <label class="lbl">{T.topic}
      <select bind:value={sel} onchange={changeTopic}>
        <option value="all">{T.all}</option>
        {#each TOPICS as t}<option value={t.id}>{lang === 'uk' ? t.uk : t.en}</option>{/each}
      </select>
    </label>
    <button class={round ? '' : 'primary'} onclick={() => start()}>{T.start}</button>
  </div>

  {#if round && item}
    <p class="meta muted">
      {T.q} {Math.min(answeredCount, round.total)} {T.of} {round.total}{#if isRepeat(round)}&nbsp;·&nbsp;<span class="rep">{T.repeat}</span>{/if}
    </p>
    {#if lang === 'en' && item.kind === 'gap'}<p class="instr">{item.qEn}</p>{/if}
    <p class="q" lang={lang === 'en' && item.kind === 'choose' ? 'en' : 'uk'}>
      {#if item.kind === 'gap'}
        {#each parts(item.q) as p, i}{p}{#if i < parts(item.q).length - 1}<span class="gap" class:filled={picked !== null}>{picked !== null ? item.options[item.answer] : '…'}</span>{/if}{/each}
      {:else}{lang === 'en' ? item.qEn : item.q}{/if}
    </p>

    {#if item.kind === 'gap' && picked === null}
      <form class="row" onsubmit={(e) => { e.preventDefault(); choose(typed); }}>
        <label class="sr-only" for="drill-in">{T.type}</label>
        <input id="drill-in" class="typed" bind:value={typed} placeholder={T.type} autocomplete="off" spellcheck="false" lang="uk" />
        <button type="submit" disabled={!typed.trim()}>{T.check}</button>
      </form>
      <p class="muted small">{T.orPick}</p>
    {/if}

    <div class="opts" role="group" aria-label={T.q}>
      {#each opts as o, i}
        {#if i === 0}
          <button bind:this={firstBtn} class="opt" lang="uk" disabled={picked !== null}
            class:right={picked !== null && o === item.options[item.answer]}
            class:wrong={picked === o && !wasRight}
            onclick={() => choose(o)}><span class="k">{i + 1}</span>{o}</button>
        {:else}
          <button class="opt" lang="uk" disabled={picked !== null}
            class:right={picked !== null && o === item.options[item.answer]}
            class:wrong={picked === o && !wasRight}
            onclick={() => choose(o)}><span class="k">{i + 1}</span>{o}</button>
        {/if}
      {/each}
    </div>

    <div aria-live="polite">
      {#if picked !== null}
        <div class="fb" class:okb={wasRight} class:badb={!wasRight}>
          <p>{#if wasRight}<strong class="ok">{T.ok}</strong>{:else}<strong class="bad">{T.bad}</strong> <span lang="uk">{item.options[item.answer]}</span>{/if}</p>
          {#if lang === 'en'}
            <p>{item.exEn}</p>
            <p class="muted small" lang="uk">{item.ex}</p>
          {:else}
            <p lang="uk">{item.ex}</p>
          {/if}
        </div>
        <button class="primary" bind:this={nextBtn} onclick={next}>{T.next}</button>
      {/if}
    </div>
    <p class="muted small hint">{T.hint}</p>
  {:else if round && done(round)}
    <div aria-live="polite">
      <p class="score"><strong>{T.result}: {score(round)} / {round.total}</strong> <span class="muted">{T.firstTry}</span></p>
      {#if mistakes.length}
        <p class="muted">{T.mistakes}:</p>
        <ul class="mist">
          {#each mistakes as m}
            <li><span lang="uk">{m.kind === 'gap' ? m.q.replace('___', m.options[m.answer]!) : m.options[m.answer]}</span><br />{#if lang === 'en'}<span class="muted small">{m.exEn}</span>{:else}<span class="muted small" lang="uk">{m.ex}</span>{/if}</li>
          {/each}
        </ul>
      {:else}<p class="ok">{T.perfect}</p>{/if}
      <button class="primary" onclick={() => start()}>{T.again}</button>
    </div>
  {/if}
</div>

<style>
  .drill { margin: 1rem 0; }
  .lbl { display: flex; gap: 0.4rem; align-items: center; font-size: 0.95rem; }
  .lbl select { max-width: 70vw; }
  .meta { font-size: 0.85rem; margin: 0.8rem 0 0.2rem; }
  .rep { color: var(--accent); }
  .instr { font-size: 0.95rem; margin: 0.3rem 0 0; }
  .q { font-size: 1.15rem; margin: 0.3rem 0 0.7rem; }
  .gap { display: inline-block; min-width: 2.5em; border-bottom: 2px solid var(--muted); text-align: center; padding: 0 0.2em; }
  .gap.filled { border-color: var(--accent); color: var(--accent); }
  .typed { flex: 1 1 10rem; min-width: 0; }
  .small { font-size: 0.85rem; }
  .opts { display: flex; flex-direction: column; gap: 0.4rem; margin: 0.4rem 0 0.6rem; }
  .opt { justify-content: flex-start; text-align: left; width: 100%; padding: 0.5rem 0.7rem; }
  .opt:disabled { opacity: 1; cursor: default; }
  .opt .k { font: 0.75rem var(--mono); color: var(--muted); min-width: 1rem; }
  .opt.right { border-color: var(--ok); box-shadow: inset 3px 0 0 var(--ok); }
  .opt.wrong { border-color: var(--bad); box-shadow: inset 3px 0 0 var(--bad); }
  .fb { border-left: 3px solid var(--line); padding: 0.1rem 0 0.1rem 0.8rem; margin: 0.4rem 0 0.7rem; }
  .fb p { margin: 0.25rem 0; }
  .okb { border-color: var(--ok); }
  .badb { border-color: var(--bad); }
  .hint { margin-top: 0.8rem; }
  .score { font-size: 1.15rem; margin: 1rem 0 0.4rem; }
  .mist { padding-left: 1.1rem; }
  .mist li { margin: 0.4rem 0; }
</style>
