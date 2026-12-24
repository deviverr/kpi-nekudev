<script lang="ts">
  /**
   * First-visit tutorial guided by the cat: name the cat, try one sample question, choose a daily goal,
   * then start the first lesson. Skippable; «Пройти знову» on the profile page clears `kpi-tour`.
   */
  import { onMount, tick } from 'svelte';
  import { load, setCatName, setGoal } from '../lib/progress';

  let { lang, force = false }: { lang: 'uk' | 'en'; force?: boolean } = $props();
  const T = lang === 'uk'
    ? {
        hi: 'Привіт! Я кошеня, і я ростиму разом із твоїми знаннями.', name: 'Як мене назвеш?', namePh: 'cwat', next: 'Далі', skip: 'Пропустити',
        how: 'Уроки тут короткі: трохи пояснення, потім питання. Спробуй:', q: 'Скільки буде 2 + 2?', right: 'Так! За правильні відповіді ти отримуєш досвід (XP), а я росту.', wrong: 'Майже! Правильно — 4. Помилки не страшні: вони повертаються наприкінці уроку.',
        goal: 'Скільки досвіду на день — твоя ціль? Щодня виконуєш ціль — росте серія 🔥.', goals: ['10 · легко', '20 · звично', '50 · серйозно'],
        start: 'Почати перший урок', done: 'Готово! Почнімо з першої програми на C. А взагалі — обирай будь-який предмет.', title: 'Знайомство',
      }
    : {
        hi: 'Hi! I am a kitten, and I grow as you learn.', name: 'What will you call me?', namePh: 'cwat', next: 'Next', skip: 'Skip',
        how: 'Lessons here are short: a bit of explanation, then a question. Try it:', q: 'What is 2 + 2?', right: 'Yes! Correct answers give you XP, and I grow.', wrong: 'Almost! It is 4. Mistakes are fine: they come back at the end of the lesson.',
        goal: 'How much XP per day is your goal? Meet it every day to grow your streak 🔥.', goals: ['10 · easy', '20 · regular', '50 · serious'],
        start: 'Start the first lesson', done: 'Done! Let’s begin with your first C program. Or pick any subject you like.', title: 'Welcome',
      };
  const GOALS = [10, 20, 50];

  let open = $state(false);
  let step = $state(0);
  let catName = $state('');
  let answer = $state<number | null>(null);
  let goal = $state(20);
  let dlg: HTMLDialogElement;

  onMount(() => {
    let seen = false;
    try { seen = localStorage.getItem('kpi-tour') === 'done'; } catch { /* ignore */ }
    if (!seen || force) { open = true; queueMicrotask(() => dlg?.showModal()); }
    const p = load();
    catName = p.catName && p.catName !== 'cwat' ? p.catName : '';
    if (p.goal) goal = p.goal;
  });

  function persist() {
    const n = catName.trim().slice(0, 24);
    if (n) setCatName(n);
    setGoal(goal);
  }
  /** The pressed button disappears or changes: put the focus on the new text, which also reads it out. */
  function focusText() { void tick().then(() => dlg?.querySelector<HTMLElement>('.say:last-of-type')?.focus()); }
  function finish(go: boolean) {
    persist();
    try { localStorage.setItem('kpi-tour', 'done'); } catch { /* ignore */ }
    dlg?.close(); open = false;
    if (go) location.href = lang === 'uk' ? '/c/first-program/' : '/en/c/first-program/';
  }
</script>

{#if open}
  <dialog bind:this={dlg} class="tour" aria-label={T.title} onclose={() => { if (open) finish(false); }}>
    <div class="cat" style:--f={step === 1 && answer === 4 ? 6 : step === 1 && answer !== null ? 7 : 0} aria-hidden="true"></div>
    <div class="dots" aria-hidden="true">{#each [0, 1, 2, 3] as i}<span class:on={i <= step}></span>{/each}</div>

    {#if step === 0}
      <p class="say">{T.hi}</p>
      <label class="lbl">{T.name}
        <input bind:value={catName} maxlength="24" placeholder={T.namePh} autocomplete="off" />
      </label>
    {:else if step === 1}
      <p class="say" tabindex="-1">{T.how}</p>
      <p class="q">{T.q}</p>
      <div class="row opts">
        {#each [3, 4, 5] as v}
          <button class:ok={answer !== null && v === 4} class:bad={answer === v && v !== 4} disabled={answer !== null} onclick={() => { answer = v; focusText(); }}>{v}</button>
        {/each}
      </div>
      {#if answer !== null}<p class="say" tabindex="-1">{answer === 4 ? T.right : T.wrong}</p>{/if}
    {:else if step === 2}
      <p class="say" tabindex="-1">{T.goal}</p>
      <div class="row opts">
        {#each GOALS as g, i}<button class:sel={goal === g} aria-pressed={goal === g} onclick={() => (goal = g)}>{T.goals[i]}</button>{/each}
      </div>
    {:else}
      <p class="say" tabindex="-1">{T.done}</p>
    {/if}

    <div class="row foot">
      <button class="link" onclick={() => finish(false)}>{T.skip}</button>
      {#if step < 3}
        <button class="primary" disabled={step === 1 && answer === null} onclick={() => { step++; if (step === 3) persist(); focusText(); }}>{T.next}</button>
      {:else}
        <button class="primary" onclick={() => finish(true)}>{T.start}</button>
      {/if}
    </div>
  </dialog>
{/if}

<style>
  .tour { width: min(26rem, 92vw); padding: 1.2rem 1.3rem 1rem; background: var(--bg); color: var(--fg); border: 1px solid var(--line); border-radius: 14px; }
  .tour::backdrop { background: rgb(0 0 0 / 0.6); }
  .cat { width: 96px; height: 96px; margin: 0 auto 0.4rem; background: url('/cat/cwat.png') no-repeat; background-size: 768px 480px; background-position: calc(var(--f) * -96px) -192px; image-rendering: pixelated; }
  .dots { display: flex; gap: 0.3rem; justify-content: center; margin-bottom: 0.6rem; }
  .dots span { width: 1.6rem; height: 4px; border-radius: 2px; background: var(--bg3); }
  .dots span.on { background: var(--accent); }
  .say { margin: 0.5rem 0; outline: none; }
  .q { font-weight: 700; font-size: 1.1rem; margin: 0.6rem 0 0.4rem; }
  .lbl { display: block; color: var(--muted); font-size: 0.9rem; margin-top: 0.6rem; }
  .lbl input { display: block; width: 100%; margin-top: 0.3rem; font-size: 1.05rem; padding: 0.5rem 0.6rem; color: var(--fg); }
  .opts button { min-width: 4.5rem; min-height: 44px; font-weight: 700; }
  .opts button.sel, .opts button.ok { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }
  .opts button.ok { background: var(--ok); border-color: var(--ok); color: #0b1a10; }
  .opts button.bad { border-color: var(--bad); color: var(--bad); }
  .foot { justify-content: space-between; margin-top: 1rem; }
  .link { background: none; border: 0; color: var(--muted); text-decoration: underline; min-height: 44px; }
</style>
