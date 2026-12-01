<!-- Toasts: «+10 XP», achievements, daily goal. Place once per page: <Toasts client:idle lang={lang} />.
     Listens to `kpi:progress` (see save() in lib/progress.ts) and `kpi:toast` (lib/lesson/toast.ts). -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { toastsFromProgress, type ToastMsg } from '../../lib/lesson/toast';

  let { lang }: { lang: 'uk' | 'en' } = $props();
  interface Item extends ToastMsg { id: number }
  let items = $state<Item[]>([]);
  let seq = 0;
  const timers = new Map<number, ReturnType<typeof setTimeout>>();

  function drop(id: number) { items = items.filter((t) => t.id !== id); timers.delete(id); }
  function arm(id: number, ms: number) {
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(() => drop(id), ms));
  }
  function push(m: ToastMsg) {
    // consecutive XP gains are summed into the visible XP toast
    const xp = m.kind === 'xp' ? items.find((t) => t.kind === 'xp') : undefined;
    if (xp && m.xp) {
      xp.xp = (xp.xp ?? 0) + m.xp;
      xp.text = `+${xp.xp} XP`;
      arm(xp.id, 2500);
      return;
    }
    const id = ++seq;
    items = [...items.slice(-3), { ...m, id }];
    arm(id, m.kind === 'xp' ? 2500 : 4500);
  }

  onMount(() => {
    const onProgress = (e: Event) => { for (const m of toastsFromProgress((e as CustomEvent).detail, lang)) push(m); };
    const onToast = (e: Event) => push((e as CustomEvent).detail as ToastMsg);
    addEventListener('kpi:progress', onProgress);
    addEventListener('kpi:toast', onToast);
    return () => {
      removeEventListener('kpi:progress', onProgress);
      removeEventListener('kpi:toast', onToast);
      for (const t of timers.values()) clearTimeout(t);
    };
  });
</script>

<div class="toasts" aria-live="polite" role="status">
  {#each items as t (t.id)}
    <button type="button" class="toast {t.kind}" onclick={() => drop(t.id)}>{t.text}</button>
  {/each}
</div>

<style>
  .toasts { position: fixed; top: 0.75rem; left: 50%; transform: translateX(-50%); z-index: 60; display: flex; flex-direction: column; align-items: center; gap: 0.35rem; pointer-events: none; width: max-content; max-width: calc(100vw - 2rem); }
  .toast { pointer-events: auto; background: var(--bg2); color: var(--fg); border: 1px solid var(--line); border-left: 3px solid var(--accent); border-radius: var(--radius); padding: 0.45rem 0.8rem; font-size: 0.9rem; min-height: 0; box-shadow: 0 4px 16px rgb(0 0 0 / 0.25); animation: in 0.2s ease-out; text-align: left; }
  .toast.xp { font-family: var(--mono); border-left-color: var(--ok); }
  .toast.goal, .toast.ach { border-left-color: var(--accent); font-weight: 600; }
  @keyframes in { from { opacity: 0; transform: translateY(-0.4rem); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .toast { animation: none; } }
</style>
