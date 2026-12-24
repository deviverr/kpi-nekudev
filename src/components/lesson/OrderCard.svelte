<!-- Ordering check card: items arrive in the correct order and are shuffled here.
     Tap items to build the answer; reorder with ↑/↓ buttons (keyboard) or drag; ✕ returns an item. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { md, orderItem, orderList } from '../../lib/lesson/md';
  import { checkOrder, shuffleOrder, type QuizCard } from '../../lib/lesson/quiz';
  import Feedback from './Feedback.svelte';

  type Order = Extract<QuizCard, { t: 'order' }>;
  let { card, lang, reveal = true, onanswer }: {
    card: Order; lang: 'uk' | 'en'; reveal?: boolean; active?: boolean; onanswer: (ok: boolean, given: string) => void;
  } = $props();
  const T = {
    uk: { pool: 'Елементи', answer: 'Ваш порядок', empty: 'Торкніться елементів у потрібному порядку', check: 'Перевірити', up: 'Вище', down: 'Нижче', remove: 'Прибрати', reset: 'Скинути', moved: 'Позиція' },
    en: { pool: 'Items', answer: 'Your order', empty: 'Tap the items in the right order', check: 'Check', up: 'Move up', down: 'Move down', remove: 'Remove', reset: 'Reset', moved: 'Position' },
  }[lang];

  const items = $derived(card.items[lang]);
  // svelte-ignore state_referenced_locally
  let pool = $state<number[]>(shuffleOrder(card.items[lang]));
  let built = $state<number[]>([]);
  let done = $state<null | boolean>(null);
  let live = $state('');
  let drag: number | null = null;
  let listEl = $state<HTMLOListElement>();

  let poolEl = $state<HTMLElement>();
  let checkBtn = $state<HTMLButtonElement>();
  const uid = $props.id();

  // The pressed button disappears: move the focus to its neighbour, or to «Check» when nothing is left to place.
  async function focusChip(k: number) {
    await tick();
    const chips = poolEl?.querySelectorAll('button');
    (chips?.length ? chips[Math.min(k, chips.length - 1)] : checkBtn)?.focus({ preventScroll: true });
  }
  function add(i: number) {
    if (done !== null) return;
    const k = pool.indexOf(i);
    pool = pool.filter((x) => x !== i); built = [...built, i];
    live = `${T.moved} ${built.length}`;
    void focusChip(k);
  }
  function remove(k: number) {
    if (done !== null) return;
    const i = built[k]!;
    built = built.filter((_, j) => j !== k); pool = [...pool, i];
    void focusChip(pool.length - 1);
  }
  function move(k: number, d: -1 | 1, focus = true) {
    const j = k + d;
    if (done !== null || j < 0 || j >= built.length) return;
    const b = built.slice(); [b[k], b[j]] = [b[j]!, b[k]!]; built = b;
    live = `${T.moved} ${j + 1}`;
    if (focus) requestAnimationFrame(() => listEl?.querySelectorAll<HTMLButtonElement>(`li`)[j]?.querySelector<HTMLButtonElement>(d < 0 ? '.up' : '.down')?.focus());
  }
  function reset() { if (done !== null) return; pool = [...pool, ...built]; built = []; }
  function check() {
    if (done !== null || pool.length) return;
    done = checkOrder(items, built);
    onanswer(done, built.map((i) => items[i]).join('\n'));
  }
  function onDrop(k: number) {
    if (drag === null || drag === k || done !== null) return;
    const b = built.slice(); const [x] = b.splice(drag, 1); b.splice(k, 0, x!); built = b; drag = null;
  }
</script>

<div class="q">{@html md(card.q[lang])}</div>

<p class="lbl muted">{T.answer}</p>
<ol class="built" bind:this={listEl} class:right={reveal && done === true} class:wrong={reveal && done === false}>
  {#each built as i, k (i)}
    <li draggable={done === null} ondragstart={() => (drag = k)} ondragover={(e) => e.preventDefault()} ondrop={() => onDrop(k)}>
      <span class="n" aria-hidden="true">{k + 1}</span>
      <span class="t" id={`${uid}-t${i}`}>{@html orderItem(items[i]!)}</span>
      {#if done === null}
        <button type="button" class="ic up" id={`${uid}-u${i}`} aria-label={T.up} aria-labelledby={`${uid}-u${i} ${uid}-t${i}`} disabled={k === 0} onclick={() => move(k, -1)}>↑</button>
        <button type="button" class="ic down" id={`${uid}-d${i}`} aria-label={T.down} aria-labelledby={`${uid}-d${i} ${uid}-t${i}`} disabled={k === built.length - 1} onclick={() => move(k, 1)}>↓</button>
        <button type="button" class="ic" id={`${uid}-r${i}`} aria-label={T.remove} aria-labelledby={`${uid}-r${i} ${uid}-t${i}`} onclick={() => remove(k)}>✕</button>
      {/if}
    </li>
  {:else}
    <li class="empty muted">{T.empty}</li>
  {/each}
</ol>

{#if pool.length}
  <p class="lbl muted">{T.pool}</p>
  <div class="pool" role="group" aria-label={T.pool} bind:this={poolEl}>
    {#each pool as i (i)}
      <button type="button" class="chip" onclick={() => add(i)}>{@html orderItem(items[i]!)}</button>
    {/each}
  </div>
{/if}

{#if done === null}
  <div class="row bar">
    <button type="button" class="primary" bind:this={checkBtn} disabled={pool.length > 0} onclick={check}>{T.check}</button>
    {#if built.length}<button type="button" onclick={reset}>{T.reset}</button>{/if}
  </div>
{/if}
<span class="sr" aria-live="polite">{live}</span>
{#if reveal && done !== null}
  <Feedback {lang} ok={done} why={card.why[lang]} correct={orderList(items)} />
{/if}

<style>
  .q :global(p:first-child) { margin-top: 0; }
  .lbl { font-size: 0.82rem; margin: 0.8rem 0 0.3rem; }
  .built { list-style: none; padding: 0.3rem; margin: 0; border: 1px dashed var(--line); border-radius: var(--radius); min-height: 3rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.3rem; }
  .built.right { border: 1px solid var(--ok); }
  .built.wrong { border: 1px solid var(--bad); }
  .built li { display: flex; align-items: center; gap: 0.4rem; background: var(--bg2); border-radius: 4px; padding: 0.2rem 0.3rem 0.2rem 0.5rem; min-height: 44px; }
  .built li.empty { background: none; font-size: 0.9rem; justify-content: center; }
  .n { font: 0.8rem var(--mono); color: var(--muted); width: 1.2rem; flex: none; }
  .t { flex: 1; min-width: 0; overflow-x: auto; }
  .t :global(code), .chip :global(code) { white-space: pre-wrap; background: none; padding: 0; }
  .ic { min-width: 40px; min-height: 40px; padding: 0; flex: none; font: 1rem var(--mono); }
  .pool { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .chip { display: block; min-height: 44px; padding: 0.3rem 0.7rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--bg2); color: var(--fg); max-width: 100%; overflow-x: auto; text-align: left; }
  .chip:hover { border-color: var(--accent); }
  .bar { margin-top: 0.7rem; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
