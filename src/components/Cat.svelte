<script lang="ts">
  import { onMount } from 'svelte';
  import { UI } from '../i18n/ui';
  import { load } from '../lib/progress';
  import { stageOf, stageProgress, STAGES } from '../lib/xp';

  let { lang }: { lang: 'uk' | 'en' } = $props();
  const T = UI[lang];
  const F = { idle: 0, blink: 1, tail1: 2, tail2: 3, sleep1: 4, sleep2: 5, happy: 6, sad: 7 } as const;
  type Frame = keyof typeof F;

  let hidden = $state(true);
  let xp = $state(0);
  let name = $state('cwat');
  let worn = $state<string | null>(null);
  const readCat = (p: unknown) => {
    const o = p as { catName?: string; catItems?: { worn?: string | null } };
    name = (o.catName || 'cwat').slice(0, 24);
    worn = o.catItems?.worn && /^[a-z-]+$/.test(o.catItems.worn) ? o.catItems.worn : null;
  };
  let frame = $state<Frame>('idle');
  let open = $state(false);
  let toast = $state('');
  let mood: Frame | null = null;
  let lastActive = Date.now();
  let tick = 0;
  const stage = $derived(stageOf(xp));
  const stageName = $derived(T[`cat.stage${stage}` as 'cat.stage0']);

  function night() { const h = new Date().getHours(); return h >= 23 || h < 6; }

  function react(m: Frame, ms = 1800) {
    mood = m; frame = m;
    setTimeout(() => { mood = null; }, ms);
  }

  onMount(() => {
    try { hidden = localStorage.getItem('cat-hidden') === '1'; } catch { hidden = false; }
    xp = load().xp;
    readCat(load());
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const onProgress = (e: Event) => {
      const d = (e as CustomEvent).detail as { reason: string; p: { xp: number }; levelUp?: boolean };
      xp = d.p.xp;
      readCat(d.p);
      lastActive = Date.now();
      if (d.reason === 'solved') react('happy');
      else if (d.reason === 'failed') react('sad');
      if (d.levelUp) {
        react('happy', 3000);
        toast = `${T['cat.level']} ${stageOf(xp) + 1}: ${T[`cat.stage${stageOf(xp)}` as 'cat.stage0']}`;
        setTimeout(() => (toast = ''), 4000);
      }
    };
    const onVis = (e: Event) => { hidden = (e as CustomEvent).detail; };
    const active = () => { lastActive = Date.now(); };
    addEventListener('kpi:progress', onProgress);
    addEventListener('kpi:cat', onVis);
    addEventListener('pointerdown', active, { passive: true });
    addEventListener('keydown', active, { passive: true });
    let id = 0;
    // Animate only after the first interaction: no motion during page load, nothing for idle background tabs.
    const startAnim = () => {
      removeEventListener('pointerdown', startAnim); removeEventListener('scroll', startAnim); removeEventListener('keydown', startAnim);
      if (reduce || id) return;
      id = window.setInterval(() => {
      if (mood) return;
      tick++;
      const sleepy = night() || Date.now() - lastActive > 90_000;
      if (sleepy) { frame = tick % 4 < 2 ? 'sleep1' : 'sleep2'; return; }
      const r = tick % 24;
      frame = r === 5 || r === 17 ? 'blink' : r >= 9 && r <= 12 ? (r % 2 ? 'tail1' : 'tail2') : 'idle';
      }, 500);
    };
    addEventListener('pointerdown', startAnim, { passive: true });
    addEventListener('scroll', startAnim, { passive: true });
    addEventListener('keydown', startAnim);
    return () => {
      clearInterval(id);
      removeEventListener('kpi:progress', onProgress);
      removeEventListener('kpi:cat', onVis);
      removeEventListener('pointerdown', active);
      removeEventListener('keydown', active);
    };
  });

  function hide() {
    hidden = true; open = false;
    try { localStorage.setItem('cat-hidden', '1'); } catch { /* ignore */ }
  }
  const next = $derived(stage < STAGES.length - 1 ? STAGES[stage + 1] : null);
</script>

{#if !hidden}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="cat" onkeydown={(e) => { if (e.key === 'Escape' && open) { open = false; (e.currentTarget as HTMLElement).querySelector<HTMLButtonElement>('.sprite')?.focus(); } }}>
    {#if toast}<div class="toast" role="status">{toast}</div>{/if}
    {#if open}
      <div class="pop" role="dialog" aria-label={name}>
        <strong>{name}</strong> · {T['cat.level']} {stage + 1}: {stageName}
        <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(stageProgress(xp) * 100)}><span style:width={`${stageProgress(xp) * 100}%`}></span></div>
        <div class="muted">{xp} XP{next ? ` / ${next}` : ''}</div>
        <div class="row"><a href={lang === 'uk' ? '/account/' : '/en/account/'}>{T['nav.account']}</a><button onclick={hide}>{T['cat.hide']}</button></div>
      </div>
    {/if}
    <button class="sprite" aria-label={`${lang === 'uk' ? 'Кошеня' : 'Kitten'} ${name}: ${T['cat.level']} ${stage + 1}, ${stageName}, ${xp} XP`} aria-expanded={open} onclick={() => (open = !open)}
      style:--f={F[frame]} style:--s={stage} style:--item={worn ? `url('/cat/items/${worn}.png')` : 'none'}></button>
  </div>
{/if}

<style>
  .cat { position: fixed; right: 0.6rem; bottom: 0.4rem; z-index: 40; display: flex; flex-direction: column; align-items: flex-end; gap: 0.3rem; pointer-events: none; }
  .cat > * { pointer-events: auto; }
  .sprite { --z: 64px; width: var(--z); height: var(--z); padding: 0; border: 0; background-image: var(--item, none), url('/cat/cwat.png'); background-repeat: no-repeat; background-size: calc(var(--z) * 8) calc(var(--z) * 5); background-position: calc(var(--f) * var(--z) * -1) calc(var(--s) * var(--z) * -1); image-rendering: pixelated; cursor: pointer; min-height: 0; }
  .sprite:hover { filter: brightness(1.25); }
  .pop, .toast { background: var(--bg2); border: 1px solid var(--line); border-radius: var(--radius); padding: 0.6rem 0.75rem; font-size: 0.85rem; max-width: 15rem; box-shadow: 0 4px 16px rgb(0 0 0 / 0.3); }
  .pop .row { margin-top: 0.4rem; justify-content: space-between; }
  .pop button { font-size: 0.8rem; min-height: 1.8rem; }
  .bar { height: 6px; background: var(--bg3); border-radius: 3px; margin: 0.4rem 0 0.2rem; overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--accent); }
  /* On phones the kitten sits at the end of the page instead of floating over the text. */
  @media (max-width: 700px) {
    .cat { position: static; flex-direction: row-reverse; justify-content: flex-start; padding: 0 1.1rem 1.5rem; max-width: var(--w); margin: 0 auto; }
    .sprite { --z: 48px; }
  }
  @media print { .cat { display: none; } }
</style>
