<script lang="ts">
  let { lang }: { lang: 'uk' | 'en'; [k: string]: unknown } = $props();
</script>
<p class="muted">{lang === 'uk' ? 'Інструмент готується.' : 'Tool in progress.'}</p>
