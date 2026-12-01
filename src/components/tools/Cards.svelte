<!--
  Flashcards and self-check quizzes (id `cards`).
  Props:
    lang: 'uk' | 'en'
    deck?: string   deck id from src/tools/cards/decks.ts (zszh-basics, ons-basics); without it a deck picker is shown
  Leitner boxes 1–5 are stored in localStorage under `kpi-cards`; new cards are due immediately.
  The counter shows «Нові · До повторення сьогодні · Вивчено» instead of the box numbers.
  Keys: Space / Enter flips the card; 1 = «знаю», 2 = «не знаю» after flipping.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { DECKS, deckById, type Deck } from '../../tools/cards/decks';
  import { STORAGE_KEY, sanitizeStore, emptyStore, grade, pickNext, deckStats, makeQuiz, type Store, type QuizQ } from '../../tools/cards/leitner';
  import { toolUsed } from '../../lib/progress';

  let { lang, deck }: { lang: 'uk' | 'en'; deck?: string } = $props();

  const T = {
    uk: {
      deck: 'Колода', cards: 'Картки', quiz: 'Тест', flip: 'Перевернути', know: 'Знаю', dont: 'Не знаю', source: 'Джерело',
      fresh: 'Нові', dueToday: 'До повторення сьогодні', learned: 'Вивчено', allDone: 'На сьогодні все повторено.', again: 'Повторити все одно',
      reset: 'Скинути прогрес колоди', note: 'Для самоперевірки: це тренування, а не завдання курсу.', start: 'Почати тест',
      q: 'Питання', of: 'з', next: 'Далі', ok: 'Правильно.', bad: 'Неправильно. Правильна відповідь:', result: 'Результат', more: 'Ще раз',
      hint: 'Пробіл або Enter — перевернути; 1 — знаю, 2 — не знаю.', front: 'Питання', back: 'Відповідь',
    },
    en: {
      deck: 'Deck', cards: 'Cards', quiz: 'Quiz', flip: 'Flip', know: 'I know it', dont: 'I don’t know', source: 'Source',
      fresh: 'New', dueToday: 'Due today', learned: 'Learned', allDone: 'Everything due today is reviewed.', again: 'Review anyway',
      reset: 'Reset deck progress', note: 'For self-check only: practice, not a course assignment.', start: 'Start quiz',
      q: 'Question', of: 'of', next: 'Next', ok: 'Correct.', bad: 'Wrong. The correct answer is', result: 'Score', more: 'Again',
      hint: 'Space or Enter flips; 1 = know, 2 = don’t know.', front: 'Question', back: 'Answer',
    },
  }[lang];

  let did = $state(deckById(deck ?? '') ? deck! : DECKS[0]!.id);
  const d = $derived<Deck>(deckById(did) ?? DECKS[0]!);
  const ids = $derived(d.cards.map((x) => x.id));
  let mode = $state<'cards' | 'quiz'>('cards');

  let store = $state<Store>(emptyStore());
  let now = $state(Date.now());
  let anyway = $state(false);
  // first due card right away (also in the server render), so the deck never claims «all done» while cards are due
  let curId = $state<string | null>(pickNext(deckById(did)?.cards.map((x) => x.id) ?? [], {}, Date.now()));
  let flipped = $state(false);
  let used = false;

  onMount(() => {
    const q = new URLSearchParams(location.search).get('deck');
    if (!deck && q && deckById(q)) did = q;
    try { store = sanitizeStore(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')); } catch { store = emptyStore(); }
    now = Date.now();
    curId = choose();
  });

  const st = $derived(store.decks[did] ?? {});
  const stats = $derived(deckStats(ids, st, now));
  const card = $derived(d.cards.find((x) => x.id === curId));
  // safety net: never show «all done» while new or due cards remain
  $effect(() => { if (!curId && stats.fresh + stats.due > 0) curId = choose(); });

  function choose(avoid?: string) { return pickNext(ids, store.decks[did] ?? {}, anyway ? Infinity : now, avoid); }
  function persist() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch { /* storage blocked */ } }
  function mark() { if (!used) { used = true; toolUsed(); } }

  function answerCard(known: boolean) {
    if (!curId) return;
    now = Date.now();
    const deckSt = { ...(store.decks[did] ?? {}) };
    deckSt[curId] = grade(deckSt[curId], known, now);
    store = { ...store, decks: { ...store.decks, [did]: deckSt } };
    persist(); mark();
    flipped = false;
    curId = choose(curId);
  }
  function changeDeck() { flipped = false; anyway = false; quiz = []; curId = choose(); }
  function reviewAnyway() { anyway = true; curId = choose(); }
  function resetDeck() {
    const decks = { ...store.decks }; delete decks[did];
    store = { ...store, decks }; persist(); anyway = false; flipped = false; now = Date.now(); curId = choose();
  }
  function onCardKey(e: KeyboardEvent) {
    if (mode !== 'cards' || !card) return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'SELECT' || tag === 'INPUT') return;
    if ((e.key === ' ' || e.key === 'Enter') && tag !== 'BUTTON') { e.preventDefault(); flipped = !flipped; }
    else if (flipped && e.key === '1') { e.preventDefault(); answerCard(true); }
    else if (flipped && e.key === '2') { e.preventDefault(); answerCard(false); }
  }

  // quiz
  let quiz = $state<QuizQ[]>([]);
  let qi = $state(0);
  let qPick = $state<number | null>(null);
  let qScore = $state(0);
  function startQuiz() {
    quiz = makeQuiz(d.cards.map((x) => ({ id: x.id, q: x.q[lang], a: x.a[lang], source: x.source })), 10);
    qi = 0; qPick = null; qScore = 0;
  }
  function pickQ(i: number) {
    if (qPick !== null) return;
    qPick = i;
    if (i === quiz[qi]!.answer) qScore++;
  }
  function nextQ() { qi++; qPick = null; if (qi >= quiz.length) mark(); }
  const srcOf = (id: string) => d.cards.find((x) => x.id === id)?.source ?? '';
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="cards" onkeydown={onCardKey}>
  <div class="row">
    {#if !deck || !deckById(deck)}
      <label class="lbl">{T.deck}
        <select bind:value={did} onchange={changeDeck}>
          {#each DECKS as x}<option value={x.id}>{x.title[lang]}</option>{/each}
        </select>
      </label>
    {/if}
    <div class="row seg" role="group" aria-label={T.deck}>
      <button aria-pressed={mode === 'cards'} onclick={() => (mode = 'cards')}>{T.cards}</button>
      <button aria-pressed={mode === 'quiz'} onclick={() => { mode = 'quiz'; if (!quiz.length) startQuiz(); }}>{T.quiz}</button>
    </div>
  </div>

  {#if mode === 'cards'}
    <p class="muted small">
      {T.fresh}: {stats.fresh} · {T.dueToday}: {stats.due} · {T.learned}: {stats.learned}
    </p>
    {#if card}
      <button class="card" class:flipped onclick={() => (flipped = !flipped)} aria-label={flipped ? T.back : T.front} aria-live="polite">
        <span class="side muted">{flipped ? T.back : T.front}</span>
        <span class="txt">{flipped ? card.a[lang] : card.q[lang]}</span>
      </button>
      {#if flipped}
        <p class="small src"><a href={card.source} target="_blank" rel="noopener noreferrer">{T.source}</a></p>
        <div class="row">
          <button class="primary" onclick={() => answerCard(true)}>{T.know}</button>
          <button onclick={() => answerCard(false)}>{T.dont}</button>
        </div>
      {:else}
        <div class="row"><button onclick={() => (flipped = true)}>{T.flip}</button></div>
      {/if}
      <p class="muted small">{T.hint}</p>
    {:else}
      <p aria-live="polite">{T.allDone}</p>
      <button onclick={reviewAnyway}>{T.again}</button>
    {/if}
    <p><button class="link small" onclick={resetDeck}>{T.reset}</button></p>
  {:else}
    <p class="muted small">{T.note}</p>
    {#if quiz.length && qi < quiz.length}
      {@const qq = quiz[qi]!}
      <p class="muted small">{T.q} {qi + 1} {T.of} {quiz.length}</p>
      <p class="qtext">{qq.question}</p>
      <div class="opts">
        {#each qq.options as o, i}
          <button class="opt" disabled={qPick !== null} class:right={qPick !== null && i === qq.answer} class:wrong={qPick === i && i !== qq.answer} onclick={() => pickQ(i)}>{o}</button>
        {/each}
      </div>
      <div aria-live="polite">
        {#if qPick !== null}
          <p>{#if qPick === qq.answer}<strong class="ok">{T.ok}</strong>{:else}<strong class="bad">{T.bad}</strong> {qq.options[qq.answer]}{/if}
            <a class="small" href={srcOf(qq.id)} target="_blank" rel="noopener noreferrer">{T.source}</a></p>
          <button class="primary" onclick={nextQ}>{T.next}</button>
        {/if}
      </div>
    {:else if quiz.length}
      <p class="score" aria-live="polite"><strong>{T.result}: {qScore} / {quiz.length}</strong></p>
      <button class="primary" onclick={startQuiz}>{T.more}</button>
    {:else}
      <button class="primary" onclick={startQuiz}>{T.start}</button>
    {/if}
  {/if}
</div>

<style>
  .cards { margin: 1rem 0; }
  .lbl { display: flex; gap: 0.4rem; align-items: center; }
  .lbl select { max-width: 70vw; }
  .seg { gap: 0; }
  .seg button { border-radius: 0; margin-left: -1px; }
  .seg button:first-child { border-radius: var(--radius) 0 0 var(--radius); }
  .seg button:last-child { border-radius: 0 var(--radius) var(--radius) 0; }
  .seg button[aria-pressed='true'] { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }
  .small { font-size: 0.85rem; }
  .card {
    display: flex; flex-direction: column; align-items: flex-start; gap: 0.5rem; width: 100%; min-height: 9rem;
    padding: 1rem; margin: 0.4rem 0 0.6rem; text-align: left; background: var(--bg); border: 1px solid var(--line);
  }
  .card.flipped { border-color: var(--accent); }
  .side { font-size: 0.78rem; }
  .txt { font-size: 1.1rem; line-height: 1.45; }
  .src { margin: 0 0 0.5rem; }
  .link { background: none; border: 0; padding: 0; min-height: 0; color: var(--muted); text-decoration: underline; }
  .qtext { font-size: 1.1rem; }
  .opts { display: flex; flex-direction: column; gap: 0.4rem; margin: 0.4rem 0 0.6rem; }
  .opt { justify-content: flex-start; text-align: left; width: 100%; padding: 0.5rem 0.7rem; }
  .opt:disabled { opacity: 1; cursor: default; }
  .opt.right { border-color: var(--ok); box-shadow: inset 3px 0 0 var(--ok); }
  .opt.wrong { border-color: var(--bad); box-shadow: inset 3px 0 0 var(--bad); }
  .score { font-size: 1.15rem; }
  @media (pointer: coarse) {
    button, select { min-height: 44px; min-width: 44px; }
    .link { min-height: 44px; padding: 0 0.25rem; }
  }
</style>
