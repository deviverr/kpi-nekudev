<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { UI } from '../i18n/ui';
  import { load } from '../lib/progress';
  import { api, syncNow, setSignedIn } from '../lib/sync';
  import { stageOf } from '../lib/xp';

  let { lang }: { lang: 'uk' | 'en' } = $props();
  const T = UI[lang];
  type Me = { name: string; avatar: string; provider: string } | null;
  let me = $state<Me>(null);
  let providers = $state<{ google: boolean; github: boolean; telegram: string | null; mock: boolean } | null>(null);
  let offline = $state(false);
  let status = $state('');
  let stats = $state({ xp: 0, solved: 0, read: 0, streak: 0 });
  let catHidden = $state(false);
  let failed = $state(false);
  let tg: HTMLDivElement;
  const ret = lang === 'uk' ? '/account/' : '/en/account/';

  function refresh() {
    const p = load();
    stats = { xp: p.xp, solved: Object.keys(p.solved).length, read: Object.keys(p.read).length, streak: p.streak.days };
  }

  onMount(async () => {
    refresh();
    failed = new URLSearchParams(location.search).get('login') === 'failed';
    // Telegram's widget returns to this page with #tgAuthResult=<base64 JSON>; the server verifies the signature.
    const m = location.hash.match(/tgAuthResult=([A-Za-z0-9_\-+/=]+)/);
    if (m) {
      history.replaceState(null, '', location.pathname + location.search);
      try {
        const b64 = m[1]!.replace(/-/g, '+').replace(/_/g, '/');
        const user = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (ch) => ch.charCodeAt(0))));
        const r = await fetch('/api/auth/telegram', { method: 'POST', headers: { 'x-kpi': '1', 'content-type': 'application/json' }, body: JSON.stringify(user), credentials: 'same-origin' });
        if (r.ok) { location.replace(location.pathname + '?login=1'); return; }
        failed = true;
      } catch { failed = true; }
    }
    try { catHidden = localStorage.getItem('cat-hidden') === '1'; } catch { /* ignore */ }
    addEventListener('kpi:progress', refresh);
    try {
      const [m, p] = await Promise.all([api('/me').then((r) => r.json()), api('/providers').then((r) => r.json())]);
      me = m.user; providers = p;
      setSignedIn(!!me);
      if (me) { status = (await syncNow()) ? T['acct.synced'] : ''; refresh(); }
      else if (p.telegram) { await tick(); mountTelegram(p.telegram); }
    } catch { offline = true; }
    return () => removeEventListener('kpi:progress', refresh);
  });

  function mountTelegram(bot: string) {
    // Redirect mode: no inline callback, so the strict CSP (no eval) is kept.
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://telegram.org/js/telegram-widget.js?22';
    s.dataset.telegramLogin = bot;
    s.dataset.size = 'medium';
    s.dataset.radius = '6';
    s.dataset.authUrl = `${location.origin}/api/auth/telegram/callback/${lang}`;
    s.dataset.requestAccess = '';
    s.dataset.lang = lang === 'uk' ? 'uk' : 'en';
    // eslint-disable-next-line svelte/no-dom-manipulating -- the Telegram widget script must be injected
    tg?.append(s);
  }

  async function logout() { await api('/logout', 'POST'); setSignedIn(false); me = null; location.reload(); }
  async function del() {
    if (!confirm(T['acct.deleteConfirm'])) return;
    const r = await api('/account', 'DELETE');
    if (r.ok) { setSignedIn(false); me = null; location.reload(); }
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
  <div><dt>{lang === 'uk' ? 'Кошеня cwat' : 'Kitten cwat'}</dt><dd>{stageOf(stats.xp) + 1} · {stageName}</dd></div>
  <div><dt>{T['acct.solved']}</dt><dd>{stats.solved}</dd></div>
  <div><dt>{T['acct.readCount']}</dt><dd>{stats.read}</dd></div>
</dl>

{#if me}
  <div class="who">
    {#if me.avatar}<img src={me.avatar} alt="" width="40" height="40" referrerpolicy="no-referrer" />{/if}
    <div><strong>{me.name}</strong><div class="muted small">{me.provider} · <span role="status">{status}</span></div></div>
  </div>
  <div class="row">
    <button onclick={async () => { status = (await syncNow()) ? T['acct.synced'] : '…'; refresh(); }}>{lang === 'uk' ? 'Синхронізувати' : 'Sync now'}</button>
    <a class="btn" href="/api/export" download>{T['acct.export']}</a>
    <button onclick={logout}>{T['acct.logout']}</button>
    <button class="danger" onclick={del}>{T['acct.delete']}</button>
  </div>
{:else}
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
    <div class="tg" bind:this={tg}></div>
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
  .tg { margin: 0.6rem 0; min-height: 0; }
</style>
