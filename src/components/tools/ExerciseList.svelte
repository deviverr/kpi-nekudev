<script lang="ts">
  import { onMount } from 'svelte';
  import { EXERCISES } from '../../data/exercises';
  import { load } from '../../lib/progress';
  let { lang, subject = '' }: { lang: 'uk' | 'en'; subject?: string } = $props();
  let solved = $state<Record<string, number>>({});
  onMount(() => { solved = load().solved; });
  const list = EXERCISES.filter((e) => !subject || e.subject === subject);
  const base = lang === 'uk' ? '' : '/en';
</script>
<ol class="list">
  {#each list as e, i}
    <li><a href={`${base}/exercises/${e.id}/`} class:done={!!solved[`ex:${e.id}`]}><span class="n">{i + 1}</span><span>{e.title[lang]}</span><span class="sub">{e.subject === 'c' ? 'C' : (lang === 'uk' ? 'АСД' : 'Algo')}</span></a></li>
  {/each}
</ol>
