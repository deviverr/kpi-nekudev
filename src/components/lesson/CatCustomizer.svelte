<!-- Rename the cat and choose the worn item among owned ones. Props: lang.
     Preview: /cat/cwat.png (8 frames × 5 stages) frame 0 of the current stage, plus /cat/items/<id>.png (same layout) if it loads. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { load, setCatName, wearItem } from '../../lib/progress';
  import { cleanCatName, stageOf, DEFAULT_CAT } from '../../lib/xp';
  import { CAT_ITEMS, type CatItem } from '../../lib/lesson/cat-items';
  import { achievementById } from '../../lib/lesson/achievements';

  let { lang }: { lang: 'uk' | 'en' } = $props();
  const T = {
    uk: { name: 'Ім’я кошеняти', save: 'Зберегти', saved: 'Збережено', bad: 'Ім’я має містити від 1 до 24 символів.', items: 'Речі', none: 'Без речей', locked: 'Відкривається', ach: 'досягнення', xp: 'від', preview: 'Кошеня' },
    en: { name: 'Kitten’s name', save: 'Save', saved: 'Saved', bad: 'The name must be 1 to 24 characters long.', items: 'Items', none: 'No item', locked: 'Unlocks with', ach: 'achievement', xp: 'at', preview: 'Kitten' },
  }[lang];

  let name = $state(DEFAULT_CAT);
  let saved = $state(DEFAULT_CAT);
  let msg = $state('');
  let owned = $state<string[]>([]);
  let worn = $state<string | null>(null);
  let stage = $state(0);
  let loaded = $state<Record<string, boolean>>({});
  const uid = `cat-${Math.random().toString(36).slice(2, 8)}`;

  function refresh() {
    const p = load();
    saved = p.catName; owned = [...p.catItems.owned]; worn = p.catItems.worn; stage = stageOf(p.xp);
  }
  onMount(() => {
    refresh();
    name = saved;
    for (const it of CAT_ITEMS) {
      const img = new Image();
      img.onload = () => (loaded = { ...loaded, [it.id]: true });
      img.src = `/cat/items/${it.id}.png`;
    }
    addEventListener('kpi:progress', refresh);
    return () => removeEventListener('kpi:progress', refresh);
  });

  const valid = $derived(cleanCatName(name) !== null);
  function submit(e: Event) {
    e.preventDefault();
    if (!valid) { msg = T.bad; return; }
    msg = setCatName(name) ? T.saved : T.bad;
    name = load().catName;
    document.getElementById(uid)?.focus(); // the button is disabled now
  }
  const unlockText = (it: CatItem) => ('ach' in it.unlock ? `${T.locked}: «${achievementById(it.unlock.ach)?.name[lang] ?? it.unlock.ach}»` : `${T.locked} ${T.xp} ${it.unlock.xp} XP`);
</script>

<div class="cc">
  <div class="preview" role="img" aria-label={`${T.preview} ${saved}${worn ? `, ${CAT_ITEMS.find((i) => i.id === worn)?.name[lang]}` : ''}`} style:--s={stage}>
    <span class="layer" style:background-image="url('/cat/cwat.png')"></span>
    {#if worn && loaded[worn]}<span class="layer" style:background-image={`url('/cat/items/${worn}.png')`}></span>{/if}
  </div>

  <div class="side">
    <form class="name" onsubmit={submit} novalidate>
      <label for={uid}>{T.name}</label>
      <div class="row">
        <input id={uid} type="text" maxlength="24" bind:value={name} aria-invalid={!valid} aria-describedby={`${uid}-m`} autocomplete="off" />
        <button type="submit" class="primary" disabled={!valid || cleanCatName(name) === saved}>{T.save}</button>
      </div>
      <p id={`${uid}-m`} class="msg" class:bad={!valid || msg === T.bad} aria-live="polite">{!valid && name.length ? T.bad : msg}</p>
    </form>

    <fieldset class="items">
      <legend>{T.items}</legend>
      <label class:on={worn === null}><input type="radio" name={`${uid}-w`} checked={worn === null} onchange={() => wearItem(null)} />{T.none}</label>
      {#each CAT_ITEMS as it}
        {@const has = owned.includes(it.id)}
        <label class:on={worn === it.id} class:locked={!has} title={has ? '' : unlockText(it)}>
          <input type="radio" name={`${uid}-w`} disabled={!has} checked={worn === it.id} onchange={() => wearItem(it.id)} />
          <span>{it.name[lang]}</span>
          {#if !has}<span class="lk">🔒 {unlockText(it)}</span>{/if}
        </label>
      {/each}
    </fieldset>
  </div>
</div>

<style>
  .cc { display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-start; }
  .preview { --z: 96px; position: relative; width: var(--z); height: var(--z); flex: none; border: 1px solid var(--line); border-radius: var(--radius); background: var(--bg2); }
  .layer { position: absolute; inset: 0; background-repeat: no-repeat; background-size: calc(var(--z) * 8) calc(var(--z) * 5); background-position: 0 calc(var(--s) * var(--z) * -1); image-rendering: pixelated; }
  .side { flex: 1 1 16rem; min-width: 0; }
  .name label { font-size: 0.85rem; color: var(--muted); }
  .name .row { flex-wrap: nowrap; margin-top: 0.2rem; }
  .name input { flex: 1; min-width: 0; min-height: 44px; padding: 0 0.6rem; }
  .name input[aria-invalid='true'] { border-color: var(--bad); }
  .msg { min-height: 1.2em; font-size: 0.85rem; margin: 0.3rem 0 0.6rem; color: var(--muted); }
  .msg.bad { color: var(--bad); }
  .items { border: 0; padding: 0; margin: 0; display: grid; gap: 0.35rem; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); }
  .items legend { font-size: 0.85rem; color: var(--muted); margin-bottom: 0.3rem; padding: 0; }
  .items label { display: grid; grid-template-columns: auto 1fr; align-items: center; column-gap: 0.5rem; row-gap: 0.1rem; min-height: 44px; padding: 0.3rem 0.6rem; border: 1px solid var(--line); border-radius: var(--radius); cursor: pointer; }
  .items label.on { border-color: var(--accent); }
  .items label :global(.lk), .items label .lk { grid-column: 2; font-size: 0.78rem; }
  .items label.locked { color: var(--muted); cursor: not-allowed; }
  .items label:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
  .lk { flex-basis: 100%; font-size: 0.75rem; }
</style>
