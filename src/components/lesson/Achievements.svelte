<!-- Grid of achievement badges (locked / unlocked). Props: lang. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { load } from '../../lib/progress';
  import { ACHIEVEMENTS } from '../../lib/lesson/achievements';

  let { lang }: { lang: 'uk' | 'en' } = $props();
  const T = { uk: { of: 'з', got: 'Отримано', locked: 'Ще не отримано' }, en: { of: 'of', got: 'Earned', locked: 'Not earned yet' } }[lang];
  let ach = $state<Record<string, number>>({});
  const fmt = new Intl.DateTimeFormat(lang === 'uk' ? 'uk-UA' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  function refresh() { ach = { ...load().ach }; }
  onMount(() => {
    refresh();
    addEventListener('kpi:progress', refresh);
    return () => removeEventListener('kpi:progress', refresh);
  });
  const count = $derived(ACHIEVEMENTS.filter((a) => ach[a.id]).length);
</script>

<p class="muted sum">{count} {T.of} {ACHIEVEMENTS.length}</p>
<ul class="grid">
  {#each ACHIEVEMENTS as a}
    {@const at = ach[a.id]}
    <li class:on={!!at}>
      <span class="glyph" aria-hidden="true">{a.glyph}</span>
      <span class="txt">
        <strong>{a.name[lang]}</strong>
        <span class="d">{a.desc[lang]}</span>
        <span class="st">{at ? `${T.got} ${fmt.format(at)}` : T.locked}</span>
      </span>
    </li>
  {/each}
</ul>

<style>
  .sum { margin: 0 0 0.5rem; font-size: 0.88rem; }
  .grid { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.5rem; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); }
  li { display: flex; gap: 0.6rem; align-items: flex-start; border: 1px solid var(--line); border-radius: var(--radius); padding: 0.6rem; color: var(--muted); }
  li.on { color: var(--fg); border-color: var(--accent); }
  .glyph { flex: none; width: 2.4rem; height: 2.4rem; border-radius: 50%; display: grid; place-items: center; font: 700 0.95rem var(--mono); border: 2px dashed var(--line); }
  li.on .glyph { border: 2px solid var(--accent); color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); }
  .txt { display: flex; flex-direction: column; min-width: 0; }
  .d { font-size: 0.85rem; }
  .st { font-size: 0.75rem; margin-top: 0.15rem; color: var(--muted); }
</style>
