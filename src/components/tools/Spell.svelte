<!--
  Word check (id `spell`): spelling and stress of frequently mistaken words, plus common errors in business Ukrainian.
  Props:
    lang: 'uk' | 'en'
    q?: string   initial query
  On English pages words and error-map entries show a short English meaning (`MEANING_EN`, `en`), and every
  explanation note is shown in English (`noteEn`, `ERROR_NOTE_EN`).
  Fuzzy search: edit distance ≤ 2 (≤ 1 for words up to 4 letters), stress marks and apostrophe variants ignored.
-->
<script lang="ts">
  import { search, type Hit } from '../../tools/ukr/search';
  import { withAcute, WORDS, ERRORS, MEANING_EN, ERROR_NOTE_EN, noteEn } from '../../tools/ukr/words';
  import { toolUsed } from '../../lib/progress';

  let { lang, q = '' }: { lang: 'uk' | 'en'; q?: string } = $props();

  const plural = (n: number, one: string, few: string, many: string) => {
    const a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
  };
  const T = {
    uk: {
      label: 'Слово або вислів', ph: 'напр. каталог, проект, приймати участь', none: 'У нашому списку цього слова немає. Перевірте у словнику:', dict: 'Горох (СУМ і словозміна)',
      stress: 'наголос', youTyped: 'ви ввели', wrongForm: 'помилкове написання', correct: 'Правильно', instead: 'замість',
      typo: 'схоже', count: (w: number, e: number) => `У словнику ${w} ${plural(w, 'слово', 'слова', 'слів')} і ${e} ${plural(e, 'типова помилка', 'типові помилки', 'типових помилок')}.`,
    },
    en: {
      label: 'Word or phrase', ph: 'e.g. каталог, проект, приймати участь', none: 'Not in our list. Look it up in a dictionary:', dict: 'Goroh (Ukrainian dictionaries)',
      stress: 'stress', youTyped: 'you typed', wrongForm: 'misspelling', correct: 'Correct', instead: 'instead of',
      typo: 'close match', count: (w: number, e: number) => `The list has ${w} words and ${e} common errors.`,
    },
  }[lang];

  let query = $state(q);
  const hits = $derived<Hit[]>(search(query));
  let used = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    const has = hits.length > 0;
    clearTimeout(timer);
    if (has && !used) timer = setTimeout(() => { used = true; toolUsed(); }, 1200);
    return () => clearTimeout(timer);
  });

  function stressed(w: string) {
    // highlight the stressed vowel
    const i = [...w].findIndex((c) => 'АЕЄИІЇОУЮЯ'.includes(c));
    const chars = [...w.toLowerCase()];
    return { pre: chars.slice(0, i).join(''), v: chars[i] ?? '', post: chars.slice(i + 1).join('') };
  }
</script>

<div class="spell">
  <label class="lbl" for="spell-q">{T.label}</label>
  <input id="spell-q" class="in" type="search" bind:value={query} placeholder={T.ph} autocomplete="off" spellcheck="false" lang="uk" />
  <p class="muted small">{T.count(WORDS.length, ERRORS.length)}</p>

  <div aria-live="polite">
    {#if query.trim() && !hits.length}
      <p class="muted">{T.none} <a href={`https://goroh.pp.ua/Тлумачення/${encodeURIComponent(query.trim())}`} target="_blank" rel="noopener noreferrer">{T.dict}</a></p>
    {/if}
    {#if hits.length}
      <ul class="hits">
        {#each hits as h}
          <li>
            {#if h.kind === 'word'}
              {@const s = stressed(h.word.w)}
              <span class="w" lang="uk">{s.pre}<b class="sv">{s.v}</b>{s.post}</span>
              <span class="acute muted" lang="uk" aria-label={T.stress}>{withAcute(h.word.w)}</span>
              {#if h.viaWrong}<span class="tag bad">{T.instead} «{h.via}»</span>{:else if h.dist > 0}<span class="tag muted">{T.typo}</span>{/if}
              {#if lang === 'en' && MEANING_EN[h.word.w]}<div class="gloss">{MEANING_EN[h.word.w]}</div>{/if}
              {#if h.word.note}
                {@const ne = lang === 'en' ? noteEn(h.word.note) : undefined}
                {#if ne}<div class="note">{ne}</div>{:else}<div class="note" lang="uk">{h.word.note}</div>{/if}
              {/if}
            {:else}
              <span class="w" lang="uk"><s class="bad">{h.entry.wrong}</s> → <b class="ok">{h.entry.right}</b></span>
              {#if h.dist > 0}<span class="tag muted">{T.typo}</span>{/if}
              {#if lang === 'en' && h.entry.en}<div class="gloss">{h.entry.en}</div>{/if}
              {#if h.entry.note}
                {#if lang === 'en' && ERROR_NOTE_EN[h.entry.wrong]}<div class="note">{ERROR_NOTE_EN[h.entry.wrong]}</div>{:else}<div class="note" lang="uk">{h.entry.note}</div>{/if}
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</div>

<style>
  .spell { margin: 1rem 0; }
  .lbl { display: block; font-size: 0.85rem; color: var(--muted); margin-bottom: 0.2rem; }
  .in { width: 100%; font-size: 1.1rem; }
  .small { font-size: 0.82rem; margin: 0.3rem 0; }
  .hits { list-style: none; padding: 0; margin: 0.6rem 0; }
  .hits li { border-bottom: 1px solid var(--line); padding: 0.55rem 0.1rem; }
  .w { font-size: 1.2rem; margin-right: 0.5rem; }
  .sv { color: var(--accent); text-decoration: underline; text-underline-offset: 0.15em; }
  .acute { margin-right: 0.5rem; }
  .tag { font-size: 0.8rem; border: 1px solid var(--line); border-radius: 99px; padding: 0 0.5rem; white-space: nowrap; }
  .gloss { font-size: 0.95rem; margin-top: 0.15rem; }
  .note { font-size: 0.9rem; color: var(--muted); margin-top: 0.15rem; }
  s { text-decoration-thickness: 1px; }
</style>
