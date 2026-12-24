<script lang="ts">
  import { onMount } from 'svelte';
  import { UI } from '../i18n/ui';
  import { load } from '../lib/progress';
  import { api, syncNow, setSignedIn, fetchMe, logout, deleteAccount, type Me } from '../lib/sync';
  import { stageOf } from '../lib/xp';

  let { lang }: { lang: 'uk' | 'en' } = $props();
  const T = UI[lang];
  let me = $state<Me | null>(null);
  let providers = $state<{ google: boolean; github: boolean; mock: boolean } | null>(null);
  let offline = $state(false);
  let status = $state('');
  let stats = $state({ xp: 0, solved: 0, read: 0, streak: 0, cat: 'cwat' });
  let catHidden = $state(false);
  let failed = $state(false);
  let note = $state('');
  const ret = lang === 'uk' ? '/account/' : '/en/account/';

  function refresh() {
    const p = load();
    stats = { xp: p.xp, solved: Object.keys(p.solved).length, read: Object.keys(p.read).length, streak: p.streak.days, cat: p.catName || 'cwat' };
  }

  onMount(async () => {
    refresh();
    failed = new URLSearchParams(location.search).get('login') === 'failed';
    try { catHidden = localStorage.getItem('cat-hidden') === '1'; } catch { /* ignore */ }
    addEventListener('kpi:progress', refresh);
    try {
      const out = sessionStorage.getItem('kpi-note');
      note = out === 'synced' ? T['acct.loggedOut'] : out === 'kept' ? T['acct.loggedOutKept'] : out === 'deleted' ? T['acct.deleted'] : '';
      sessionStorage.removeItem('kpi-note');
    } catch { /* ignore */ }
    try {
      const [m, p] = await Promise.all([fetchMe(), api('/providers')]);
      if (m === undefined || !p.ok) { offline = true; return; } // no answer is not «signed out»
      me = m; providers = await p.json();
      setSignedIn(!!me);
      if (me) await sync();
    } catch { offline = true; }
    return () => removeEventListener('kpi:progress', refresh);
  });

  async function sync() {
    status = '…';
    status = (await syncNow(me ?? undefined)) ? T['acct.synced'] : T['acct.syncFailed'];
    refresh();
  }
  async function signOut() {
    status = '…';
    const out = await logout();
    if (out === 'failed') { status = T['acct.syncFailed']; return; }
    try { sessionStorage.setItem('kpi-note', out); } catch { /* ignore */ }
    location.reload();
  }
  async function del() {
    if (!confirm(T['acct.deleteConfirm'])) return;
    if (me && (await deleteAccount(me.uid))) {
      try { sessionStorage.setItem('kpi-note', 'deleted'); } catch { /* ignore */ }
      location.reload();
    } else status = T['acct.syncFailed'];
  }
  function toggleCat() {
    catHidden = !catHidden;
    try { if (catHidden) localStorage.setItem('cat-hidden', '1'); else localStorage.removeItem('cat-hidden'); } catch { /* ignore */ }
    dispatchEvent(new CustomEvent('kpi:cat', { detail: catHidden }));
  }
  function exportLocal() {
    const blob = new Blob([JSON.stringify(load(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'kpi-progress.json';
    a.click();
    URL.revokeObjectURL(a.href);
  }
  const stageName = $derived(T[`cat.stage${stageOf(stats.xp)}` as 'cat.stage0']);
</script>

<dl class="stats">
  <div><dt>{T['acct.xp']}</dt><dd>{stats.xp}</dd></div>
  <div><dt>{(lang === 'uk' ? 'Кошеня ' : 'Kitten ') + stats.cat}</dt><dd>{stageOf(stats.xp) + 1} · {stageName}</dd></div>
  <div><dt>{T['acct.solved']}</dt><dd>{stats.solved}</dd></div>
  <div><dt>{T['acct.readCount']}</dt><dd>{stats.read}</dd></div>
</dl>

{#if me}
  <div class="who">
    {#if me.avatar}<img src={me.avatar} alt="" width="40" height="40" referrerpolicy="no-referrer" />{/if}
    <div><strong>{me.name}</strong><div class="muted small">{me.provider} · <span role="status">{status}</span></div></div>
  </div>
  <div class="row">
    <button onclick={sync}>{lang === 'uk' ? 'Синхронізувати' : 'Sync now'}</button>
    <a class="btn" href="/api/export" download>{T['acct.export']}</a>
    <button onclick={signOut}>{T['acct.logout']}</button>
    <button class="danger" onclick={del}>{T['acct.delete']}</button>
  </div>
{:else}
  {#if note}<p role="status">{note}</p>{/if}
  <p class="muted">{T['acct.local']}</p>
  {#if failed}<p class="bad" role="alert">{lang === 'uk' ? 'Вхід не вдався. Спробуйте ще раз.' : 'Sign-in failed. Please try again.'}</p>{/if}
  {#if offline}
    <p class="muted small">{lang === 'uk' ? 'Сервер входу зараз недоступний.' : 'Sign-in server is unavailable right now.'}</p>
  {:else if providers}
    <div class="row">
      {#if providers.google}<a class="btn" href={`/api/auth/google?return=${ret}`}>{T['acct.login']} Google</a>{/if}
      {#if providers.github}<a class="btn" href={`/api/auth/github?return=${ret}`}>{T['acct.login']} GitHub</a>{/if}
      {#if providers.mock}<button onclick={async () => { await fetch('/api/auth/mock', { method: 'POST', headers: { 'x-kpi': '1', 'content-type': 'application/json' }, body: '{"id":"e2e","name":"Test"}' }); location.reload(); }}>Mock login</button>{/if}
    </div>
  {/if}
  <div class="row"><button onclick={exportLocal}>{T['acct.export']}</button></div>
{/if}

<p class="row"><button onclick={toggleCat}>{catHidden ? T['cat.show'] : T['cat.hide']}</button>
  <a href={lang === 'uk' ? '/privacy/' : '/en/privacy/'}>{T['acct.privacy']}</a></p>

<style>
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 0.5rem; margin: 1rem 0; }
  .stats div { background: var(--bg2); border: 1px solid var(--line); border-radius: var(--radius); padding: 0.5rem 0.7rem; }
  dt { font-size: 0.8rem; color: var(--muted); }
  dd { margin: 0; font-size: 1.15rem; font-weight: 600; }
  .who { display: flex; gap: 0.7rem; align-items: center; margin: 1rem 0; }
  .who img { border-radius: 50%; }
  .small { font-size: 0.85rem; }
  .row { margin: 0.8rem 0; }
  .danger { color: var(--bad); }
</style>
