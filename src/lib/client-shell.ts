import { markRead, load } from './progress';

// Theme
const root = document.documentElement;
const themeBtn = document.getElementById('theme-toggle');
const syncThemeBtn = () => themeBtn?.setAttribute('aria-pressed', String(root.dataset.theme === 'light'));
syncThemeBtn();
themeBtn?.addEventListener('click', () => {
  const next = root.dataset.theme === 'light' ? 'dark' : 'light';
  root.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* ignore */ }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'light' ? '#fbfaf7' : '#121316');
  syncThemeBtn();
});

// Search (Pagefind, loaded on first open)
const dlg = document.getElementById('search') as HTMLDialogElement | null;
const input = document.getElementById('search-input') as HTMLInputElement | null;
const results = document.getElementById('search-results');
type PF = { search: (q: string) => Promise<{ results: { data: () => Promise<{ url: string; meta: { title?: string }; excerpt: string }> }[] }>; init?: () => Promise<void> };
let pf: PF | null = null;
let seq = 0;

async function pagefind(): Promise<PF | null> {
  if (pf) return pf;
  try {
    const url = '/pagefind/pagefind.js';
    pf = (await import(/* @vite-ignore */ url)) as PF;
    await pf.init?.();
  } catch { pf = null; }
  return pf;
}

function openSearch() {
  if (!dlg || dlg.open) return;
  dlg.showModal();
  input?.focus();
  input?.select();
  void pagefind();
}

document.getElementById('search-open')?.addEventListener('click', openSearch);
document.addEventListener('keydown', (e) => {
  // composedPath sees inputs inside shadow DOM (MathLive's math-field) too.
  const typing = e.composedPath().some((n) => n instanceof HTMLElement && (n.isContentEditable || /^(INPUT|TEXTAREA|SELECT|MATH-FIELD)$/.test(n.tagName) || n.classList?.contains('cm-editor')));
  if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
    e.preventDefault();
    openSearch();
  }
});
dlg?.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
input?.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); dlg?.close(); } });
const countEl = document.getElementById('search-count');

input?.addEventListener('input', async () => {
  const q = input.value.trim();
  const my = ++seq;
  if (!results) return;
  if (!q) { results.innerHTML = ''; if (countEl) countEl.textContent = ''; return; }
  const p = await pagefind();
  if (my !== seq) return;
  if (!p) {
    results.innerHTML = '';
    const li = document.createElement('li');
    li.className = 'muted'; li.style.padding = '0.7rem 0.2rem';
    li.textContent = root.lang === 'uk' ? 'Пошук недоступний офлайн.' : 'Search is unavailable offline.';
    results.append(li);
    return;
  }
  const r = await p.search(q);
  const here = location.pathname.replace(/^\/en/, '').split('/')[1] ?? '';
  const ranked = await Promise.all(r.results.slice(0, 20).map((x) => x.data()));
  // Results from the subject you are in come first (stable order otherwise).
  const top = ranked.map((d, i) => ({ d, i, same: here && d.url.replace(/^\/en/, '').split('/')[1] === here ? 0 : 1 }))
    .sort((a, b) => a.same - b.same || a.i - b.i).slice(0, 10).map((x) => x.d);
  if (my !== seq) return;
  results.innerHTML = '';
  const n = r.results.length, uk = document.documentElement.lang === 'uk';
  const word = uk ? (n % 10 === 1 && n % 100 !== 11 ? 'результат' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'результати' : 'результатів') : n === 1 ? 'result' : 'results';
  if (countEl) countEl.textContent = top.length ? `${n} ${word}` : (dlg?.dataset.empty ?? '');
  if (!top.length) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.style.padding = '0.7rem 0.2rem';
    li.textContent = dlg?.dataset.empty ?? '';
    results.append(li);
    return;
  }
  for (const d of top) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = d.url;
    a.style.display = 'block';
    const title = document.createElement('strong');
    title.textContent = d.meta.title ?? d.url;
    const ex = document.createElement('span');
    ex.className = 'ex';
    ex.innerHTML = d.excerpt; // Pagefind escapes content; only <mark> is added.
    a.append(title, ex);
    li.append(a);
    results.append(li);
  }
});
input?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const first = results?.querySelector('a');
    if (first) { e.preventDefault(); location.href = first.href; }
  }
  if (e.key === 'ArrowDown') { (results?.querySelector('a') as HTMLElement | null)?.focus(); e.preventDefault(); }
});
results?.addEventListener('keydown', (e) => {
  const a = document.activeElement?.closest('li');
  if (e.key === 'ArrowDown') { (a?.nextElementSibling?.querySelector('a') as HTMLElement | null)?.focus(); e.preventDefault(); }
  if (e.key === 'ArrowUp') { const prev = a?.previousElementSibling?.querySelector('a') as HTMLElement | null; (prev ?? input)?.focus(); e.preventDefault(); }
});

// Read tracking: a topic counts as read when its sources list scrolls into view.
const article = document.querySelector<HTMLElement>('[data-topic]');
const end = document.querySelector('#sources');
if (article && end && 'IntersectionObserver' in window) {
  const key = article.dataset.topic!;
  if (!load().read[key]) {
    const started = Date.now();
    const io = new IntersectionObserver((es) => {
      if (es.some((x) => x.isIntersecting) && Date.now() - started > 8000) { markRead(key); io.disconnect(); }
    });
    setTimeout(() => io.observe(end), 8000);
  }
}

// Wide formulas and tables scroll horizontally: make them keyboard-focusable. Checked again when the hidden tab is opened
// or the window changes, because hidden elements have no width. Tables keep their role, so they get no label.
const markWide = () => document.querySelectorAll<HTMLElement>('.katex-display, .tool table, main table').forEach((el) => {
  if (el.scrollWidth <= el.clientWidth + 1 || el.tabIndex === 0) return;
  el.tabIndex = 0;
  if (el.tagName !== 'TABLE') { el.setAttribute('role', 'region'); el.setAttribute('aria-label', document.documentElement.lang === 'uk' ? 'Прокручувана область' : 'Scrollable area'); }
});
markWide();
const pane = document.getElementById('pane-ref');
if (pane && 'ResizeObserver' in window) new ResizeObserver(markWide).observe(pane);

// The other language opens on the same tab (#ref).
document.querySelectorAll<HTMLAnchorElement>('[data-lang-switch]').forEach((a) => a.addEventListener('click', () => { a.hash = location.hash === '#ref' ? '#ref' : ''; }));

// Ticks on topic lists
const p = load();
document.querySelectorAll<HTMLElement>('[data-topic-link]').forEach((el) => {
  if (p.read[el.dataset.topicLink!]) el.classList.add('done');
});
document.querySelectorAll<HTMLElement>('[data-ex]').forEach((el) => {
  if (p.solved[el.dataset.ex!]) el.classList.add('done');
});

// Service worker
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// Account sync (no-op when not signed in)
import('./sync').then((m) => m.watch());

// One-time hint for English-language browsers on Ukrainian pages.
try {
  const langs = navigator.languages ?? [navigator.language];
  if (root.lang === 'uk' && !localStorage.getItem('lang-hint') && langs.length && !langs.some((l) => /^(uk|ru|be|pl)/i.test(l)) && /^en/i.test(langs[0] ?? '')) {
    const sw = document.querySelector<HTMLAnchorElement>('[data-lang-switch]');
    const bar = document.createElement('p');
    bar.className = 'lang-hint';
    bar.innerHTML = `<a href="${sw?.getAttribute('href') ?? '/en/'}${location.hash === '#ref' ? '#ref' : ''}" lang="en">English version of this page →</a> <button type="button" aria-label="Close">×</button>`;
    bar.querySelector('button')!.addEventListener('click', () => bar.remove());
    document.querySelector('main')?.prepend(bar);
    localStorage.setItem('lang-hint', '1');
  }
} catch { /* ignore */ }
