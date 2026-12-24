<!--
  Steps mode of a topic: one card at a time.
  Props: lang; subject + slug (lesson key "<subject>/<slug>"); steps (lessons/<subject>/<slug>.json → data.steps);
  next?: { href, title } for «Наступний урок»; refHref? (default "#ref") for «Довідка».
  Mount: <LessonPlayer client:visible lang={lang} subject="c" slug="first-program" steps={lesson.data.steps} next={...} />
-->
<script lang="ts">
  import { onMount, tick, type Component } from 'svelte';
  import type { Card, CheckCard } from '../../lib/lesson/schema';
  import { md } from '../../lib/lesson/md';
  import { qid, lessonScore, resumeState } from '../../lib/lesson/quiz';
  import { load, answerQuestion, setLessonStep, finishLesson, noHintSolve } from '../../lib/progress';
  import { currentStreak } from '../../lib/xp';
  import { loadBank } from '../../lib/lesson/bank-client';
  import { pluralUk } from '../../tools/c/plural';
  import { TOOL_LOADERS } from './tool-map';
  import ChoiceCard from './ChoiceCard.svelte';
  import GapCard from './GapCard.svelte';
  import OrderCard from './OrderCard.svelte';

  let { lang, subject, slug, steps, next, refHref = '#ref' }: {
    lang: 'uk' | 'en'; subject: string; slug: string; steps: Card[]; next?: { href: string; title: string }; refHref?: string;
  } = $props();

  const T = {
    uk: { next: 'Далі', skip: 'Пропустити', step: 'Крок', of: 'з', done: 'Урок пройдено', score: 'Результат', xp: 'Отримано', streak: 'Серія', retry: 'Повторити помилки', again: 'Пройти ще раз', ref: 'Довідка', nextLesson: 'Наступний урок', resumed: 'Продовжуємо з місця, де ви зупинилися.', restart: 'Почати спочатку', tool: 'Спробуйте', toolLoading: 'Завантаження інструмента…', retryDone: 'Помилки виправлено', progress: 'Прогрес уроку', right: 'Правильно!', wrong: 'Не зовсім.', codeSkip: 'Задачу можна пропустити — вона не повернеться в кінці уроку.' },
    en: { next: 'Next', skip: 'Skip', step: 'Step', of: 'of', done: 'Lesson complete', score: 'Score', xp: 'Earned', streak: 'Streak', retry: 'Review mistakes', again: 'Do it again', ref: 'Reference', nextLesson: 'Next lesson', resumed: 'Picking up where you left off.', restart: 'Start over', tool: 'Try it', toolLoading: 'Loading the tool…', retryDone: 'Mistakes fixed', progress: 'Lesson progress', right: 'Correct!', wrong: 'Not quite.', codeSkip: 'You may skip this task; it will not come back at the end.' },
  }[lang];
  const days = (n: number) => (lang === 'uk' ? `${n} ${pluralUk(n, 'день', 'дні', 'днів')}` : `${n} day${n === 1 ? '' : 's'}`);

  const isCheck = (c: Card): c is CheckCard => 'id' in c;
  // svelte-ignore state_referenced_locally
  const key = `${subject}/${slug}`;
  // svelte-ignore state_referenced_locally
  const checkIds = steps.filter(isCheck).map((c) => c.id);

  // svelte-ignore state_referenced_locally
  let queue = $state<number[]>(steps.map((_, i) => i));
  let pos = $state(0);
  let round = $state(0);
  let answered = $state<null | boolean>(null);
  let codePassed = $state(false);
  let firstTry = $state<Record<string, boolean>>({});
  let finished = $state(false);
  let mode = $state<'lesson' | 'retry'>('lesson');
  let resumed = $state(false);
  let result = $state({ score: 0, xp: 0, streak: 0 });
  let furthest = 0;
  let xpStart = 0;
  let nextBtn = $state<HTMLButtonElement>();
  let cardEl = $state<HTMLElement>();
  let finishEl = $state<HTMLElement>();
  let ToolComp = $state<Component<any> | null>(null);
  let Runner = $state<Component<any> | null>(null);
  let reduce = $state(true);

  const cur = $derived(steps[queue[pos] ?? 0]!);
  const isQuiz = (c: Card): c is Extract<Card, { t: 'choice' | 'gap' | 'order' }> => c.t === 'choice' || c.t === 'gap' || c.t === 'order';
  const canNext = $derived(cur.t === 'explain' || cur.t === 'tool' || (cur.t === 'code' ? codePassed : answered !== null));
  const wrongIds = $derived(checkIds.filter((id) => firstTry[id] === false));

  onMount(() => {
    reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const p = load();
    xpStart = p.xp;
    const l = p.lessons[key];
    if (l && !l.done && l.step > 0 && l.step < steps.length) {
      pos = l.step;
      furthest = l.step;
      const st = resumeState(steps, key, l.step, p.q, p.solved);
      firstTry = st.firstTry;
      queue = [...queue, ...st.redo];
      resumed = true;
      round++;
    }
  });

  $effect(() => {
    const c = cur;
    if (finished) return;
    if (c.t === 'tool') {
      ToolComp = null;
      TOOL_LOADERS[c.tool]?.().then((m) => { if (cur === c) ToolComp = m.default; });
    } else if (c.t === 'code' && !Runner) {
      import('../tools/CodeRunner.svelte').then((m) => (Runner = m.default));
    }
  });

  /** Focus «Next» and bring the explanation into view (it is often below the screen on a phone). */
  async function focusNext() {
    await tick();
    nextBtn?.focus({ preventScroll: true });
    nextBtn?.scrollIntoView({ block: 'nearest' });
    cardEl?.querySelector('.fb')?.scrollIntoView({ block: 'nearest' });
  }

  function onAnswer(ok: boolean) {
    const c = cur;
    if (!isCheck(c) || answered !== null) return;
    answered = ok;
    if (!(c.id in firstTry)) firstTry[c.id] = ok;
    answerQuestion(qid(key, c.id), ok);
    void focusNext();
  }

  function onCodePass(info: { hints: number; fails: number }) {
    const c = cur;
    if (c.t !== 'code' || codePassed) return;
    codePassed = true;
    if (!(c.id in firstTry)) firstTry[c.id] = info.fails === 0;
    if (info.hints === 0) noHintSolve();
    void focusNext();
  }

  function skipCode() {
    const c = cur;
    if (c.t !== 'code') return;
    if (!(c.id in firstTry)) firstTry[c.id] = false;
    codePassed = true;
    go();
  }

  async function go() {
    if (!canNext) return;
    const c = cur;
    if (isQuiz(c) && answered === false) queue = [...queue, queue[pos]!];
    pos++;
    answered = null;
    codePassed = false;
    resumed = false;
    if (pos >= queue.length) { await finish(); return; }
    round++;
    const idx = queue[pos]!;
    if (mode === 'lesson' && idx > furthest) { furthest = idx; setLessonStep(key, furthest); }
    await tick();
    cardEl?.focus({ preventScroll: true });
    cardEl?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }

  async function finish() {
    finished = true;
    const score = lessonScore(firstTry, checkIds);
    if (mode === 'lesson') {
      // the catalog lets the "whole subject" achievement fire; the lesson is recorded even when the bank is unavailable
      await Promise.race([loadBank().catch(() => null), new Promise((r) => setTimeout(r, 1500))]);
      finishLesson(key, score);
    }
    const p = load();
    result = { score, xp: Math.max(0, p.xp - xpStart), streak: currentStreak(p, new Date()) };
    await tick();
    finishEl?.focus({ preventScroll: true });
  }

  function restartWith(idx: number[], m: 'lesson' | 'retry') {
    queue = idx; pos = 0; round++; answered = null; codePassed = false; finished = false; mode = m;
    void tick().then(() => cardEl?.focus({ preventScroll: true }));
  }
  function retryMistakes() {
    restartWith(steps.map((c, i) => (isCheck(c) && firstTry[c.id] === false ? i : -1)).filter((i) => i >= 0), 'retry');
  }
  function again() {
    firstTry = {}; furthest = 0; xpStart = load().xp; resumed = false;
    setLessonStep(key, 0);
    restartWith(steps.map((_, i) => i), 'lesson');
  }

  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Enter' || finished || !canNext || e.repeat) return;
    const t = e.target as HTMLElement | null;
    if (t && t.closest('input, textarea, select, button, a, [contenteditable="true"], .cm-editor')) return;
    e.preventDefault();
    void go();
  }

  const bar = $derived(finished ? queue.length : pos);
  const BURST = Array.from({ length: 14 }, (_, i) => i);
</script>

<svelte:window onkeydown={onKey} />

<section class="player" aria-label={lang === 'uk' ? 'Урок кроками' : 'Lesson steps'}>
  <div class="top">
    <div class="bar" role="progressbar" aria-label={T.progress} aria-valuemin="0" aria-valuemax={queue.length} aria-valuenow={bar}>
      <span class="fill" style:width={`${queue.length ? (bar / queue.length) * 100 : 0}%`}></span>
    </div>
    {#if !finished}<span class="muted cnt">{Math.min(pos + 1, queue.length)}/{queue.length}</span>{/if}
  </div>

  {#if finished}
    <div class="finish" tabindex="-1" bind:this={finishEl} aria-live="polite">
      {#if !reduce}
        <div class="burst" aria-hidden="true">{#each BURST as i}<span style:--i={i}>▰</span>{/each}</div>
      {/if}
      <h2>{mode === 'retry' ? T.retryDone : T.done}</h2>
      <dl class="stats">
        <div><dt>{T.score}</dt><dd>{result.score}%</dd></div>
        <div><dt>{T.xp}</dt><dd>+{result.xp} XP</dd></div>
        <div><dt>{T.streak}</dt><dd>🔥 {days(result.streak)}</dd></div>
      </dl>
      <div class="row actions">
        {#if next}<a class="btn primary-link" href={next.href}>{T.nextLesson}: {next.title} →</a>{/if}
        {#if wrongIds.length && mode === 'lesson'}<button type="button" onclick={retryMistakes}>{T.retry} ({wrongIds.length})</button>{/if}
        <button type="button" onclick={again}>{T.again}</button>
        <a class="btn" href={refHref}>{T.ref}</a>
      </div>
    </div>
  {:else}
    {#if resumed}<p class="muted note">{T.resumed} <button type="button" class="link" onclick={again}>{T.restart}</button></p>{/if}
    {#key round}
      <article class="card" tabindex="-1" bind:this={cardEl} aria-roledescription={lang === 'uk' ? 'картка' : 'card'}>
        {#if cur.t === 'explain'}
          <div class="text">{@html md(cur.text[lang])}</div>
        {:else if cur.t === 'choice'}
          <ChoiceCard card={cur} {lang} onanswer={onAnswer} />
        {:else if cur.t === 'gap'}
          <GapCard card={cur} {lang} onanswer={onAnswer} />
        {:else if cur.t === 'order'}
          <OrderCard card={cur} {lang} onanswer={onAnswer} />
        {:else if cur.t === 'code'}
          <div class="text">{@html md(cur.q[lang])}</div>
          {#if Runner}
            <Runner {lang} compact id={qid(key, cur.id)} code={cur.starter} tests={cur.tests} hints={cur.hints?.[lang] ?? []}
              solution={cur.solution} must={cur.must ?? []} mustNot={cur.mustNot ?? []} onpass={onCodePass} />
          {:else}
            <p class="muted">…</p>
          {/if}
          {#if !codePassed}<p class="muted small">{T.codeSkip}</p>{/if}
        {:else if cur.t === 'tool'}
          <p class="kicker muted">{T.tool}</p>
          <div class="text">{@html md(cur.task[lang])}</div>
          <div class="tool">
            {#if ToolComp}<ToolComp {lang} {...cur.props} />{:else}<p class="muted">{T.toolLoading}</p>{/if}
          </div>
        {/if}
      </article>
    {/key}
    <p class="sr" role="status">{answered === null ? '' : answered ? T.right : T.wrong}</p>
    <div class="row nav">
      {#if cur.t === 'code' && !codePassed}<button type="button" onclick={skipCode}>{T.skip}</button>{/if}
      <button type="button" class="primary" bind:this={nextBtn} disabled={!canNext} aria-describedby={answered === null ? undefined : 'answer-why'} onclick={go}>{T.next} →</button>
    </div>
  {/if}
</section>

<style>
  .player { margin: 1rem 0 1.5rem; }
  .top { display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.8rem; }
  .bar { flex: 1; min-width: 0; height: 10px; border-radius: 5px; background: var(--bg3); overflow: hidden; }
  .bar .fill { display: block; height: 100%; background: var(--ok); border-radius: 5px; transition: width 0.3s ease; }
  @media (prefers-reduced-motion: reduce) { .bar .fill { transition: none; } }
  .cnt { font: 0.8rem var(--mono); flex: none; }
  .card { border: 1px solid var(--line); border-radius: var(--radius); padding: 1rem; background: var(--bg); outline: none; animation: enter 0.2s ease-out; }
  .card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .text :global(p:first-child) { margin-top: 0; }
  .text :global(p:last-child) { margin-bottom: 0; }
  .text :global(pre), .card :global(pre) { overflow-x: auto; }
  .kicker { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.06em; margin: 0 0 0.3rem; }
  .tool { margin-top: 0.8rem; }
  .nav { justify-content: flex-end; margin-top: 0.8rem; }
  .nav .primary { min-width: 8rem; min-height: 44px; }
  .note { font-size: 0.88rem; margin: 0 0 0.5rem; }
  .small { font-size: 0.82rem; }
  .sr { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .link { background: none; border: 0; padding: 0; min-height: 0; color: var(--accent); text-decoration: underline; font: inherit; }
  .finish { position: relative; text-align: center; padding: 1.5rem 1rem; border: 1px solid var(--line); border-radius: var(--radius); outline: none; overflow: hidden; }
  .finish h2 { margin: 0 0 0.8rem; }
  .stats { display: flex; justify-content: center; gap: 1.5rem; flex-wrap: wrap; margin: 0 0 1rem; }
  .stats div { min-width: 5.5rem; }
  .stats dt { color: var(--muted); font-size: 0.8rem; }
  .stats dd { margin: 0.1rem 0 0; font: 700 1.3rem var(--mono); }
  .actions { justify-content: center; }
  .primary-link { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); font-weight: 600; }
  .burst { position: absolute; left: 50%; top: 2.2rem; width: 0; height: 0; pointer-events: none; }
  .burst span { position: absolute; color: var(--accent); font-size: 0.9rem; opacity: 0; animation: fly 0.9s ease-out forwards; animation-delay: calc(var(--i) * 15ms); --a: calc(var(--i) * 25.7deg); }
  @keyframes fly {
    0% { opacity: 1; transform: rotate(var(--a)) translateY(0); }
    100% { opacity: 0; transform: rotate(var(--a)) translateY(-5.5rem); }
  }
  @keyframes enter { from { opacity: 0; transform: translateY(0.4rem); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .card { animation: none; } .burst { display: none; } }
</style>
