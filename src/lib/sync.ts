import { load, replace } from './progress';
import { sanitize } from './xp';

const H = { 'x-kpi': '1', 'content-type': 'application/json' };
let timer: ReturnType<typeof setTimeout> | undefined;
let busy = false;

export const signedIn = () => { try { return localStorage.getItem('kpi-auth') === '1'; } catch { return false; } };
export const setSignedIn = (v: boolean) => { try { if (v) localStorage.setItem('kpi-auth', '1'); else localStorage.removeItem('kpi-auth'); } catch { /* ignore */ } };

/** Push local progress, receive the merged account progress, store it locally. */
export async function syncNow(): Promise<boolean> {
  if (busy) return false;
  busy = true;
  try {
    const r = await fetch('/api/progress', { method: 'PUT', headers: H, body: JSON.stringify(load()), credentials: 'same-origin' });
    if (r.status === 401) { setSignedIn(false); return false; }
    if (!r.ok) return false;
    replace(sanitize(await r.json()));
    return true;
  } catch { return false; } finally { busy = false; }
}

/** Debounced background sync after progress changes (only when signed in). */
export function watch() {
  if (!signedIn()) return;
  addEventListener('kpi:progress', (e) => {
    if ((e as CustomEvent).detail.reason === 'sync') return;
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), 3000);
  });
  if (!sessionStorage.getItem('kpi-synced')) { sessionStorage.setItem('kpi-synced', '1'); void syncNow(); }
}

export async function api(path: string, method = 'GET') {
  return fetch(`/api${path}`, { method, headers: method === 'GET' ? {} : H, credentials: 'same-origin' });
}
