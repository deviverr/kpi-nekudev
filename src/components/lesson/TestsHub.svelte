<!--
  Tests page island: topic quiz, subject exam (timer, review at the end), daily review (Leitner), mistakes practice.
  Props: lang. Loads /lesson-bank.json lazily (see src/pages/lesson-bank.json.ts).
-->
<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import { md, mdInline, esc, orderList } from '../../lib/lesson/md';
  import {
    topicQuiz, subjectExam, dueQuestions, dueCount, mistakeQuestions, score, EXAM_SECONDS_PER_Q,
    type Bank, type BankQ,
  } from '../../lib/lesson/quiz';
  import { loadBank } from '../../lib/lesson/bank-client';
  import { load, answerQuestion, recordExam } from '../../lib/progress';
  import { SUBJECTS } from '../../data/subjects';
  import ChoiceCard from './ChoiceCard.svelte';
  import GapCard from './GapCard.svelte';
  import OrderCard from './OrderCard.svelte';

  let { lang }: { lang: 'uk' | 'en' } = $props();
  type Mode = 'topic' | 'exam' | 'review' | 'mistakes';

  const T = {
    uk: {
      loading: 'Завантаження запитань…', error: 'Не вдалося завантажити запитання. Перевірте з’єднання й оновіть сторінку.',
      empty: 'Запитань поки немає.',
      topic: 'Тест за темою', topicD: '5–10 запитань з однієї теми з поясненнями.',
      exam: 'Іспит з предмета', examD: '20–30 випадкових запитань, 30 секунд на кожне. Відповіді й пояснення — наприкінці.',
      review: 'Щоденне повторення', reviewD: 'До 15 запитань, які час повторити. Зараховується до денної цілі.',
      mistakes: 'Робота над помилками', mistakesD: 'Запитання, де ви помилилися, — доки не відповісте правильно двічі.',
      subject: 'Предмет', lesson: 'Тема', start: 'Почати', due: 'до повторення', wrong: 'з помилками',
      noReview: 'Спершу пройдіть кілька уроків — тоді тут з’являться запитання для повторення.',
      nothingDue: 'На сьогодні все повторено. Повертайтеся завтра.',
      noMistakes: 'Помилок для роботи немає. Так тримати!',
      ok: 'Правильно!', bad: 'Не зовсім.', next: 'Далі', skip: 'Пропустити', finish: 'Завершити', time: 'Залишилось часу', q: 'Запитання',
      result: 'Результат', right: 'правильно', again: 'Ще раз', back: 'До вибору режиму', yours: 'Ваша відповідь', correct: 'Правильна відповідь',
      noAnswer: '(без відповіді)', reviewTitle: 'Розбір', allRight: 'Усі відповіді правильні.', timeUp: 'Час вийшов.', questions: 'запитань',
      progress: 'Прогрес тесту', abort: 'Перервати',
    },
    en: {
      loading: 'Loading questions…', error: 'Could not load the questions. Check your connection and reload the page.',
      empty: 'No questions yet.',
      topic: 'Topic quiz', topicD: '5–10 questions on one topic, with explanations.',
      exam: 'Subject exam', examD: '20–30 random questions, 30 seconds each. Answers and explanations at the end.',
      review: 'Daily review', reviewD: 'Up to 15 questions that are due. Counts toward your daily goal.',
      mistakes: 'Mistakes practice', mistakesD: 'Questions you got wrong, until you answer each right twice.',
      subject: 'Subject', lesson: 'Topic', start: 'Start', due: 'due', wrong: 'to fix',
      noReview: 'Do a few lessons first; questions for review will appear here.',
      nothingDue: 'All caught up for today. Come back tomorrow.',
      noMistakes: 'No mistakes to work on. Keep it up!',
      ok: 'Correct!', bad: 'Not quite.', next: 'Next', skip: 'Skip', finish: 'Finish', time: 'Time left', q: 'Question',
      result: 'Result', right: 'correct', again: 'Again', back: 'Back to modes', yours: 'Your answer', correct: 'Correct answer',
      noAnswer: '(no answer)', reviewTitle: 'Review', allRight: 'All answers are correct.', timeUp: 'Time is up.', questions: 'questions',
      progress: 'Test progress', abort: 'Stop',
    },
  }[lang];

  let bank = $state<Bank | null>(null);
  let failed = $state(false);
  let view = $state<'menu' | 'run' | 'done'>('menu');
  let mode = $state<Mode>('topic');
  let subject = $state('');
  let lessonKey = $state('');
  let stats = $state(load().q);
  const now = () => Date.now();

  interface Res { q: BankQ; ok: boolean; given: string }
  let list = $state<BankQ[]>([]);
  let idx = $state(0);
  let round = $state(0);
  let answered = $state<null | { ok: boolean; given: string }>(null);
  let results = $state<Res[]>([]);
  let requeued = new Set<string>();
  let timeLeft = $state(0);
  let timeUp = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  let nextBtn = $state<HTMLButtonElement>();
  let cardEl = $state<HTMLElement>();
  let doneEl = $state<HTMLElement>();
  let menuEl = $state<HTMLElement>();

  const subjects = $derived(bank ? SUBJECTS.filter((s) => bank!.questions.some((q) => q.subject === s.id)) : []);
  const lessonsOf = $derived(bank && subject ? bank.lessons.filter((l) => l.subject === subject && bank!.questions.some((q) => q.lesson === l.key)) : []);
  const seen = $derived(bank ? bank.questions.filter((q) => stats[q.id]).length : 0);
  const due = $derived(bank ? dueCount(bank.questions, stats, now()) : 0);
  const mistakes = $derived(bank ? mistakeQuestions(bank.questions, stats, 1000).length : 0);
  const cur = $derived(list[idx]);
  const firstResults = $derived(results.filter((r, i) => results.findIndex((x) => x.q.id === r.q.id) === i));
  const total = $derived(mode === 'exam' ? list.length : firstResults.length);
  const rightN = $derived(firstResults.filter((r) => r.ok).length);
  const finalScore = $derived(score(rightN, total));

  onMount(() => {
    loadBank().then((b) => {
      bank = b;
      subject = subjects[0]?.id ?? '';
    }).catch(() => (failed = true));
    const onP = () => (stats = load().q);
    addEventListener('kpi:progress', onP);
    return () => removeEventListener('kpi:progress', onP);
  });
  onDestroy(() => clearInterval(timer));

  $effect(() => {
    // keep the topic choice valid for the chosen subject
    if (lessonsOf.length && !lessonsOf.some((l) => l.key === lessonKey)) lessonKey = lessonsOf[0]!.key;
  });

  function start(m: Mode) {
    if (!bank) return;
    mode = m;
    const qs = bank.questions;
    list = m === 'topic' ? topicQuiz(qs, lessonKey) : m === 'exam' ? subjectExam(qs, subject) : m === 'review' ? dueQuestions(qs, stats, now()) : mistakeQuestions(qs, stats);
    if (!list.length) return;
    idx = 0; round++; answered = null; results = []; requeued = new Set(); timeUp = false;
    view = 'run';
    clearInterval(timer);
    if (m === 'exam') {
      const end = Date.now() + list.length * EXAM_SECONDS_PER_Q * 1000;
      timeLeft = list.length * EXAM_SECONDS_PER_Q;
      timer = setInterval(() => {
        timeLeft = Math.max(0, Math.round((end - Date.now()) / 1000));
        if (timeLeft === 0) { timeUp = true; void end_(); }
      }, 1000);
    }
    void tick().then(() => cardEl?.focus({ preventScroll: true }));
  }

  function onAnswer(ok: boolean, given: string) {
    if (!cur || answered) return;
    answered = { ok, given };
    results = [...results, { q: cur, ok, given }];
    answerQuestion(cur.id, ok, { review: mode === 'review', silent: mode === 'exam' });
    void tick().then(() => {
      nextBtn?.focus({ preventScroll: true });
      nextBtn?.scrollIntoView({ block: 'nearest' });
      cardEl?.querySelector('.fb')?.scrollIntoView({ block: 'nearest' });
    });
  }

  function skip() {
    if (!cur || answered) return;
    onAnswer(false, '');
  }

  async function next() {
    if (!answered || !cur) return;
    // mistakes practice: a wrong answer comes back once at the end
    if (mode === 'mistakes' && !answered.ok && !requeued.has(cur.id)) { requeued.add(cur.id); list = [...list, cur]; }
    idx++;
    answered = null;
    if (idx >= list.length) { await end_(); return; }
    round++;
    await tick();
    cardEl?.focus({ preventScroll: true });
  }

  async function end_() {
    if (view !== 'run') return;
    clearInterval(timer);
    if (mode === 'exam') recordExam(score(results.filter((r) => r.ok).length, list.length));
    view = 'done';
    stats = load().q;
    await tick();
    doneEl?.focus({ preventScroll: true });
  }

  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  function correctHtml(q: BankQ) {
    const c = q.card;
    if (c.t === 'choice') return mdInline(c.options[lang][c.answer] ?? '');
    if (c.t === 'gap') return `<code>${esc(c.answers[lang][0] ?? '')}</code>`;
    return orderList(c.items[lang]);
  }
  const givenHtml = (q: BankQ, g: string) => (!g ? `<span class="muted">${esc(T.noAnswer)}</span>` : q.card.t === 'order' ? orderList(g.split('\n')) : q.card.t === 'choice' ? mdInline(g) : `<code>${esc(g)}</code>`);
  const lessonTitle = (key: string) => bank?.lessons.find((l) => l.key === key)?.title[lang] ?? key;
  const reviewRows = $derived(mode === 'exam'
    ? list.map((q) => ({ q, r: results.find((x) => x.q.id === q.id) }))
    : firstResults.filter((r) => !r.ok).map((r) => ({ q: r.q, r })));
  function onKey(e: KeyboardEvent) {
    if (view !== 'run' || e.key !== 'Enter' || !answered || e.repeat) return;
    const t = e.target as HTMLElement | null;
    if (t && t.closest('input, textarea, select, button, a')) return;
    e.preventDefault();
    void next();
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="hub">
  {#if failed}
    <p class="bad">{T.error}</p>
  {:else if !bank}
    <p class="muted" role="status">{T.loading}</p>
  {:else if !bank.questions.length}
    <p class="muted">{T.empty}</p>
  {:else if view === 'menu'}
    <div class="modes" tabindex="-1" bind:this={menuEl}>
      <section class="mode">
        <h2>{T.topic}</h2>
        <p class="muted">{T.topicD}</p>
        <div class="row sel">
          <label>{T.subject}
            <select bind:value={subject}>{#each subjects as s}<option value={s.id}>{s.short[lang]}</option>{/each}</select>
          </label>
          <label>{T.lesson}
            <select bind:value={lessonKey}>{#each lessonsOf as l}<option value={l.key}>{l.title[lang]}</option>{/each}</select>
          </label>
        </div>
        <button type="button" class="primary" disabled={!lessonKey} onclick={() => start('topic')}>{T.start}</button>
      </section>

      <section class="mode">
        <h2>{T.exam}</h2>
        <p class="muted">{T.examD}</p>
        <div class="row sel">
          <label>{T.subject}
            <select bind:value={subject}>{#each subjects as s}<option value={s.id}>{s.short[lang]}</option>{/each}</select>
          </label>
        </div>
        <button type="button" class="primary" disabled={!subject} onclick={() => start('exam')}>{T.start}</button>
      </section>

      <section class="mode">
        <h2>{T.review} {#if due}<span class="badge">{due} {T.due}</span>{/if}</h2>
        <p class="muted">{T.reviewD}</p>
        {#if !seen}<p class="empty">{T.noReview}</p>
        {:else if !due}<p class="empty">{T.nothingDue}</p>
        {:else}<button type="button" class="primary" onclick={() => start('review')}>{T.start}</button>{/if}
      </section>

      <section class="mode">
        <h2>{T.mistakes} {#if mistakes}<span class="badge">{mistakes} {T.wrong}</span>{/if}</h2>
        <p class="muted">{T.mistakesD}</p>
        {#if !mistakes}<p class="empty">{seen ? T.noMistakes : T.noReview}</p>
        {:else}<button type="button" class="primary" onclick={() => start('mistakes')}>{T.start}</button>{/if}
      </section>
    </div>
  {:else if view === 'run' && cur}
    <div class="top">
      <span class="bar" role="progressbar" aria-label={T.progress} aria-valuemin="0" aria-valuemax={list.length} aria-valuenow={idx}>
        <span aria-hidden="true">{'▰'.repeat(idx)}{'▱'.repeat(list.length - idx)}</span>
      </span>
      <span class="muted cnt">{idx + 1}/{list.length}</span>
      {#if mode === 'exam'}<span class="timer" class:low={timeLeft <= 30} aria-label={`${T.time}: ${mmss(timeLeft)}`}>⏱ {mmss(timeLeft)}</span>{/if}
    </div>
    {#key round}
      <article class="card" tabindex="-1" bind:this={cardEl}>
        <p class="src muted">{lessonTitle(cur.lesson)}</p>
        {#if cur.card.t === 'choice'}
          <ChoiceCard card={cur.card} {lang} reveal={mode !== 'exam'} onanswer={onAnswer} />
        {:else if cur.card.t === 'gap'}
          <GapCard card={cur.card} {lang} reveal={mode !== 'exam'} onanswer={onAnswer} />
        {:else}
          <OrderCard card={cur.card} {lang} reveal={mode !== 'exam'} onanswer={onAnswer} />
        {/if}
      </article>
    {/key}
    <p class="sr" role="status">{!answered || mode === 'exam' ? '' : answered.ok ? T.ok : T.bad}</p>
    <div class="row nav">
      <button type="button" class="ghost" onclick={end_}>{T.abort}</button>
      <span class="sp"></span>
      {#if !answered && mode === 'exam'}<button type="button" onclick={skip}>{T.skip}</button>{/if}
      <button type="button" class="primary" bind:this={nextBtn} disabled={!answered} aria-describedby={answered && mode !== 'exam' ? 'answer-why' : undefined} onclick={next}>{idx + 1 >= list.length ? T.finish : T.next} →</button>
    </div>
  {:else if view === 'done'}
    <div class="done" tabindex="-1" bind:this={doneEl} aria-live="polite">
      {#if timeUp}<p class="bad">{T.timeUp}</p>{/if}
      <h2>{T.result}: {finalScore}%</h2>
      <p class="muted">{rightN} / {total} {T.right}</p>
      <div class="row">
        <button type="button" class="primary" onclick={() => start(mode)}>{T.again}</button>
        <button type="button" onclick={() => { view = 'menu'; void tick().then(() => menuEl?.focus()); }}>{T.back}</button>
      </div>
      {#if total}
        <h3>{T.reviewTitle}</h3>
        {#if !reviewRows.length}<p>{T.allRight}</p>{/if}
        <ol class="review">
          {#each reviewRows as row}
            <li class:ok-row={row.r?.ok} class:bad-row={!row.r?.ok}>
              <div class="mark" aria-hidden="true">{row.r?.ok ? '✓' : '✗'}</div>
              <div class="body">
                <div class="qq">{@html md(row.q.card.q[lang])}</div>
                {#if !row.r?.ok}
                  <div><span class="muted">{T.yours}:</span> {@html givenHtml(row.q, row.r?.given ?? '')}</div>
                  <div><span class="muted">{T.correct}:</span> {@html correctHtml(row.q)}</div>
                {/if}
                <div class="why">{@html md(row.q.card.why[lang])}</div>
              </div>
            </li>
          {/each}
        </ol>
      {/if}
    </div>
  {/if}
</div>

<style>
  .hub { margin: 1rem 0 2rem; }
  .modes { display: grid; gap: 1rem; outline: none; }
  .sr { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (min-width: 720px) { .modes { grid-template-columns: 1fr 1fr; } }
  .mode { border: 1px solid var(--line); border-radius: var(--radius); padding: 1rem; display: flex; flex-direction: column; align-items: flex-start; gap: 0.4rem; }
  .mode h2 { font-size: 1.05rem; margin: 0; display: flex; gap: 0.5rem; align-items: baseline; flex-wrap: wrap; }
  .mode p { margin: 0; font-size: 0.92rem; }
  .mode .primary { margin-top: auto; min-height: 44px; }
  .sel { margin: 0.3rem 0 0.5rem; width: 100%; }
  .sel label { display: flex; flex-direction: column; font-size: 0.82rem; color: var(--muted); gap: 0.2rem; flex: 1 1 10rem; min-width: 0; }
  .sel select { min-height: 44px; color: var(--fg); background: var(--bg2); border: 1px solid var(--line); border-radius: var(--radius); padding: 0 0.4rem; width: 100%; }
  .badge { font: 0.75rem var(--mono); color: var(--accent); border: 1px solid var(--accent); border-radius: 999px; padding: 0 0.45rem; }
  .empty { color: var(--muted); font-style: italic; }
  .top { display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.8rem; }
  .bar { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; font-family: var(--mono); color: var(--accent); }
  .cnt { font: 0.8rem var(--mono); }
  .timer { font: 600 0.9rem var(--mono); }
  .timer.low { color: var(--bad); }
  .card { border: 1px solid var(--line); border-radius: var(--radius); padding: 1rem; outline: none; }
  .card:focus-visible, .done:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .src { font-size: 0.78rem; margin: 0 0 0.4rem; }
  .nav { margin-top: 0.8rem; }
  .nav .sp { flex: 1; }
  .nav .primary { min-width: 8rem; min-height: 44px; }
  .ghost { background: none; border-color: transparent; color: var(--muted); }
  .done { outline: none; }
  .done h2 { margin: 0.3rem 0; }
  .review { list-style: none; padding: 0; margin: 0.5rem 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
  .review li { display: flex; gap: 0.6rem; border-left: 3px solid var(--line); padding: 0.4rem 0.7rem; background: var(--bg2); border-radius: 0 var(--radius) var(--radius) 0; }
  .review li.ok-row { border-left-color: var(--ok); }
  .review li.bad-row { border-left-color: var(--bad); }
  .mark { font-weight: 700; }
  .ok-row .mark { color: var(--ok); }
  .bad-row .mark { color: var(--bad); }
  .body { min-width: 0; flex: 1; }
  .body :global(p) { margin: 0.2rem 0; }
  .body :global(pre) { overflow-x: auto; margin: 0.2rem 0; }
  .body :global(.order) { margin: 0.2rem 0; padding-left: 1.6rem; }
  .body :global(.order code) { white-space: pre-wrap; }
  .why { color: var(--muted); font-size: 0.9rem; }
</style>
