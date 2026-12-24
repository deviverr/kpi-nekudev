<!--
  Flashcards and self-check quizzes (id `cards`).
  Props:
    lang: 'uk' | 'en'
    deck?: string   deck id from src/tools/cards/decks.ts (zszh-basics, asd-basics, ukr-language, ukr-integrity); without it a deck picker is shown
  Leitner boxes 1–5 are stored in localStorage under `kpi-cards`; new cards are due immediately.
  The counter shows «Нові · До повторення сьогодні · Вивчено» instead of the box numbers.
  Keys (focus inside the tool, or nothing focused on /tools/cards/): Space / Enter flip the card
  (on a focused button they press that button); after flipping 1 = «Не знаю», 2 = «Знаю».
  Screen readers: the card button's name is its visible text (side + question/answer); a separate live region
  announces the answer on flip and the next question after grading.
-->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { cardKey } from '../../tools/cards/keys';
  import { CONTROL_SEL, isToolPage } from '../../tools/asd/keys';
  import { DECKS, deckById, type Deck } from '../../tools/cards/decks';
  import { STORAGE_KEY, sanitizeStore, emptyStore, grade, pickNext, deckStats, makeQuiz, type Store, type QuizQ } from '../../tools/cards/leitner';
  import { toolUsed } from '../../lib/progress';

  let { lang, deck }: { lang: 'uk' | 'en'; deck?: string } = $props();

  const T = {
    uk: {
      deck: 'Колода', cards: 'Картки', quiz: 'Тест', flip: 'Перевернути', know: 'Знаю', dont: 'Не знаю', source: 'Джерело',
      fresh: 'Нові', dueToday: 'До повторення сьогодні', learned: 'Вивчено', allDone: 'На сьогодні все повторено.', again: 'Повторити все одно',
      reset: 'Скинути прогрес колоди', resetAsk: 'Скинути прогрес цієї колоди? Усі картки знову стануть новими.', note: 'Для самоперевірки: це тренування, а не завдання курсу.', start: 'Почати тест',
      q: 'Питання', of: 'з', next: 'Далі', ok: 'Правильно.', bad: 'Неправильно. Правильна відповідь:', result: 'Результат', more: 'Ще раз',
      hint: 'Пробіл або Enter — перевернути картку; після цього 1 — «Не знаю», 2 — «Знаю».', front: 'Питання', back: 'Відповідь', nextQ: 'Наступне питання',
    },
    en: {
      deck: 'Deck', cards: 'Cards', quiz: 'Quiz', flip: 'Flip', know: 'I know it', dont: 'I don’t know', source: 'Source',
      fresh: 'New', dueToday: 'Due today', learned: 'Learned', allDone: 'Everything due today is reviewed.', again: 'Review anyway',
      reset: 'Reset deck progress', resetAsk: 'Reset the progress of this deck? All cards become new again.', note: 'For self-check only: practice, not a course assignment.', start: 'Start quiz',
      q: 'Question', of: 'of', next: 'Next', ok: 'Correct.', bad: 'Wrong. The correct answer is', result: 'Score', more: 'Again',
      hint: 'Space or Enter flips the card; then 1 = “I don’t know”, 2 = “I know it”.', front: 'Question', back: 'Answer', nextQ: 'Next question',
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
  let live = $state('');
  let root: HTMLDivElement;
  let cardEl = $state<HTMLButtonElement | null>(null);
  // the Flip / Know buttons disappear after use: keep keyboard focus on the card instead of losing it to <body>
  async function keepFocus() {
    if (!root?.contains(document.activeElement)) return;
    await tick();
    if (!root.contains(document.activeElement) || document.activeElement === document.body) cardEl?.focus();
  }
  const uid = $props.id();

  onMount(() => {
    document.addEventListener('keydown', onDocKey);
    const q = new URLSearchParams(location.search).get('deck');
    if (!deck && q && deckById(q)) did = q;
    try { store = sanitizeStore(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')); } catch { store = emptyStore(); }
    now = Date.now();
    curId = choose();
    return () => document.removeEventListener('keydown', onDocKey);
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
    void keepFocus();
    now = Date.now();
    const deckSt = { ...(store.decks[did] ?? {}) };
    deckSt[curId] = grade(deckSt[curId], known, now);
    store = { ...store, decks: { ...store.decks, [did]: deckSt } };
    persist(); mark();
    flipped = false;
    curId = choose(curId);
    const nc = d.cards.find((x) => x.id === curId);
    live = nc ? `${T.nextQ}: ${nc.q[lang]}` : T.allDone;
  }
  function flip() {
    void keepFocus();
    flipped = !flipped;
    live = flipped && card ? `${T.back}: ${card.a[lang]}` : card ? `${T.front}: ${card.q[lang]}` : '';
  }
  function changeDeck() { flipped = false; anyway = false; quiz = []; curId = choose(); }
  function reviewAnyway() { anyway = true; curId = choose(); }
  function resetDeck() {
    if (!confirm(T.resetAsk)) return;
    const decks = { ...store.decks }; delete decks[did];
    store = { ...store, decks }; persist(); anyway = false; flipped = false; now = Date.now(); curId = choose();
  }
  // listened on the document so the keys also work with nothing focused on the tool's own page
  function onDocKey(e: KeyboardEvent) {
    if (e.defaultPrevented) return;
    const t = e.target instanceof Element ? e.target : null;
    const a = cardKey({
      key: e.key, mod: e.altKey || e.ctrlKey || e.metaKey,
      inRoot: !!t && !!root && root.contains(t),
      onBody: !t || t === document.body || t === document.documentElement,
      isMain: isToolPage(location.pathname, 'cards'),
      inField: !!t?.closest('input, select, textarea, [contenteditable="true"]'),
      onControl: !!t?.closest(CONTROL_SEL),
      flipped, active: mode === 'cards' && !!card,
    });
    if (!a) return;
    e.preventDefault();
    if (a === 'flip') flip(); else answerCard(a === 'know');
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
    void tick().then(() => root.querySelector<HTMLElement>('.quiz-next')?.focus({ preventScroll: true }));
  }
  function nextQ() { qi++; qPick = null; if (qi >= quiz.length) mark(); void tick().then(() => root.querySelector<HTMLElement>('.qtext, .score')?.focus({ preventScroll: true })); }
  const srcOf = (id: string) => d.cards.find((x) => x.id === id)?.source ?? '';
</script>

<div class="cards" bind:this={root}>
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
      <button class="card" bind:this={cardEl} class:flipped onclick={flip} aria-describedby="{uid}-hint" aria-keyshortcuts="Space Enter">
        <span class="side muted">{flipped ? T.back : T.front}:</span>
        <span class="txt">{flipped ? card.a[lang] : card.q[lang]}</span>
      </button>
      {#if flipped}
        <p class="small src"><a href={card.source} target="_blank" rel="noopener noreferrer">{T.source}</a></p>
        <div class="row">
          <button onclick={() => answerCard(false)} aria-keyshortcuts="1"><kbd aria-hidden="true">1</kbd> {T.dont}</button>
          <button class="primary" onclick={() => answerCard(true)} aria-keyshortcuts="2"><kbd aria-hidden="true">2</kbd> {T.know}</button>
        </div>
      {:else}
        <div class="row"><button onclick={flip}>{T.flip}</button></div>
      {/if}
      <p class="muted small" id="{uid}-hint">{T.hint}</p>
    {:else}
      <p aria-live="polite">{T.allDone}</p>
      <button onclick={reviewAnyway}>{T.again}</button>
    {/if}
    <p class="sr-only" aria-live="polite" aria-atomic="true">{live}</p>
    <p><button class="link small" onclick={resetDeck}>{T.reset}</button></p>
  {:else}
    <p class="muted small">{T.note}</p>
    {#if quiz.length && qi < quiz.length}
      {@const qq = quiz[qi]!}
      <p class="muted small">{T.q} {qi + 1} {T.of} {quiz.length}</p>
      <p class="qtext" tabindex="-1">{qq.question}</p>
      <div class="opts">
        {#each qq.options as o, i}
          <button class="opt" disabled={qPick !== null} class:right={qPick !== null && i === qq.answer} class:wrong={qPick === i && i !== qq.answer} onclick={() => pickQ(i)}>{o}</button>
        {/each}
      </div>
      <div aria-live="polite">
        {#if qPick !== null}
          <p>{#if qPick === qq.answer}<strong class="ok">{T.ok}</strong>{:else}<strong class="bad">{T.bad}</strong> {qq.options[qq.answer]}{/if}
            <a class="small" href={srcOf(qq.id)} target="_blank" rel="noopener noreferrer">{T.source}</a></p>
          <button class="primary quiz-next" onclick={nextQ}>{T.next}</button>
        {/if}
      </div>
    {:else if quiz.length}
      <p class="score" tabindex="-1"><strong>{T.result}: {qScore} / {quiz.length}</strong></p>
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
  kbd { font: 0.75rem var(--mono); padding: 0 0.3rem; border: 1px solid currentColor; border-radius: 3px; opacity: 0.75; }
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
