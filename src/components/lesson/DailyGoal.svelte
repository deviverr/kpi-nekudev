<!-- Today's XP vs the daily goal (ring), streak 🔥 with freeze ❄ tokens, goal picker.
     Props: lang; picker? (default true) shows the 10/20/50/100 goal choice. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { load, setGoal } from '../../lib/progress';
  import { GOALS, DEFAULT_GOAL, xpToday, currentStreak } from '../../lib/xp';
  import { pluralUk } from '../../tools/c/plural';

  let { lang, picker = true }: { lang: 'uk' | 'en'; picker?: boolean } = $props();
  const T = {
    uk: { today: 'Сьогодні', goal: 'Денна ціль', streak: 'Серія', freeze: 'Заморозка серії: рятує її, якщо пропустити день. Дається за кожні 7 днів поспіль (не більше 2).', reached: 'Ціль виконано', levels: ['Легко', 'Звично', 'Серйозно', 'Інтенсивно'], perDay: 'XP на день' },
    en: { today: 'Today', goal: 'Daily goal', streak: 'Streak', freeze: 'Streak freeze: saves the streak if you miss a day. Earned every 7 days in a row (max 2).', reached: 'Goal reached', levels: ['Casual', 'Regular', 'Serious', 'Intense'], perDay: 'XP per day' },
  }[lang];
  const days = (n: number) => (lang === 'uk' ? `${n} ${pluralUk(n, 'день', 'дні', 'днів')}` : `${n} day${n === 1 ? '' : 's'}`);

  let today = $state(0);
  let goal = $state(DEFAULT_GOAL);
  let streak = $state(0);
  let freezes = $state(0);
  const name = `goal-${Math.random().toString(36).slice(2, 8)}`;

  function refresh() {
    const p = load(), now = new Date();
    today = xpToday(p, now); goal = p.goal; streak = currentStreak(p, now); freezes = p.streak.freezes ?? 0;
  }
  onMount(() => {
    refresh();
    addEventListener('kpi:progress', refresh);
    return () => removeEventListener('kpi:progress', refresh);
  });

  const R = 26, C = 2 * Math.PI * R;
  const frac = $derived(Math.min(1, today / goal));
</script>

<div class="dg">
  <div class="ring" role="img" aria-label={`${T.today}: ${today} / ${goal} XP`}>
    <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <circle cx="32" cy="32" r={R} class="track" />
      <circle cx="32" cy="32" r={R} class="fill" class:full={frac >= 1} stroke-dasharray={C} stroke-dashoffset={C * (1 - frac)} />
    </svg>
    <span class="num">{today}<small>/{goal}</small></span>
  </div>
  <div class="info">
    <div class="line"><strong>{frac >= 1 ? `✓ ${T.reached}` : T.goal}</strong> <span class="muted">{today} / {goal} XP</span></div>
    <div class="line">
      <span class="streak" aria-label={`${T.streak}: ${days(streak)}`}>🔥 {streak}</span>
      {#if freezes}<span class="freeze" title={T.freeze} aria-label={T.freeze}>{'❄'.repeat(freezes)}</span>{/if}
      <span class="muted small">{days(streak)}</span>
    </div>
  </div>
  {#if picker}
    <fieldset class="pick">
      <legend class="muted">{T.goal}, {T.perDay}</legend>
      {#each GOALS as g, i}
        <label class:on={goal === g} title={T.levels[i]}>
          <input type="radio" {name} value={g} checked={goal === g} onchange={() => setGoal(g)} />
          <span>{g}</span><span class="lv">{T.levels[i]}</span>
        </label>
      {/each}
    </fieldset>
  {/if}
</div>

<style>
  .dg { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1rem; }
  .ring { position: relative; width: 64px; height: 64px; flex: none; }
  .ring svg { transform: rotate(-90deg); }
  .track { fill: none; stroke: var(--bg3); stroke-width: 6; }
  .fill { fill: none; stroke: var(--accent); stroke-width: 6; stroke-linecap: round; transition: stroke-dashoffset 0.5s ease; }
  .fill.full { stroke: var(--ok); }
  .num { position: absolute; inset: 0; display: grid; place-items: center; font: 700 0.9rem var(--mono); }
  .num small { display: none; }
  .info { min-width: 0; flex: 1 1 10rem; }
  .line { display: flex; gap: 0.5rem; align-items: baseline; flex-wrap: wrap; }
  .streak { font: 700 1rem var(--mono); }
  .freeze { color: var(--accent); letter-spacing: 0.1em; }
  .small { font-size: 0.85rem; }
  .pick { border: 0; padding: 0; margin: 0; display: flex; gap: 0.3rem; flex-wrap: wrap; flex: 1 1 100%; }
  .pick legend { font-size: 0.8rem; padding: 0; margin-bottom: 0.25rem; }
  .pick label { position: relative; display: flex; flex-direction: column; align-items: center; min-width: 4.2rem; min-height: 44px; padding: 0.25rem 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); cursor: pointer; font: 600 0.95rem var(--mono); }
  .pick label.on { border-color: var(--accent); color: var(--accent); }
  .pick label:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
  .pick input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
  .lv { font: 400 0.7rem var(--sans); color: var(--muted); }
  @media (prefers-reduced-motion: reduce) { .fill { transition: none; } }
</style>
