import { load, replace, mergeIn } from './progress';
import { sanitize, emptyProgress, merge } from './xp';

const H = { 'x-kpi': '1', 'content-type': 'application/json' };
/** Account whose progress is in this browser (opaque id from /api/me); absent while nobody has signed in here. */
const OWNER = 'kpi-owner';
/** Progress of an account that could not be synced before another account signed in here; restored when it returns. */
const stashKey = (uid: string) => `kpi-progress@${uid}`;
let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<boolean> | null = null;

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* ignore */ } };

export const signedIn = () => get('kpi-auth') === '1';
export const setSignedIn = (v: boolean) => set('kpi-auth', v ? '1' : null);

export type Me = { uid: string; name: string; avatar: string; provider: string };

/** The signed-in user, null when signed out, undefined when the server gave no answer (offline, busy). */
export async function fetchMe(): Promise<Me | null | undefined> {
  try {
    const r = await api('/me');
    return r.ok ? ((await r.json()) as { user: Me | null }).user : undefined;
  } catch { return undefined; }
}

/** Make the local progress belong to `uid`: progress made before the first sign-in is kept, another account's is put aside. */
function adopt(uid: string) {
  const owner = get(OWNER);
  if (owner === uid) return;
  if (owner) {
    set(stashKey(owner), JSON.stringify(load()));
    replace(emptyProgress());
  }
  const back = get(stashKey(uid));
  if (back) {
    try { replace(merge(load(), sanitize(JSON.parse(back)))); } catch { /* damaged copy */ }
    set(stashKey(uid), null);
  }
  set(OWNER, uid);
}

/** Push local progress, receive the merged account progress, add it to the local one. One request at a time. */
export function syncNow(me?: Me): Promise<boolean> {
  if (running) return running.then(() => syncNow(me));
  running = push(me).finally(() => { running = null; });
  return running;
}

async function push(me?: Me): Promise<boolean> {
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      let uid = me?.uid ?? get(OWNER);
      if (!uid || attempt > 0) {
        const m = await fetchMe();
        if (m === null) setSignedIn(false);
        if (!m) return false;
        uid = m.uid;
      }
      adopt(uid);
      const r = await fetch('/api/progress', { method: 'PUT', headers: { ...H, 'x-kpi-owner': uid }, body: JSON.stringify(load()), credentials: 'same-origin' });
      if (r.status === 401) { setSignedIn(false); return false; }
      if (r.status === 409) { me = undefined; continue; } // another account signed in from a different tab
      if (!r.ok) return false;
      const server = sanitize(await r.json());
      if (get(OWNER) !== uid) return false;
      mergeIn(server);
      return true;
    }
    return false;
  } catch { return false; }
}

/** Sign out. Progress that is safely in the account is removed from this browser, so the next person starts clean. */
export async function logout(): Promise<boolean> {
  clearTimeout(timer);
  const synced = await syncNow();
  try { if (!(await api('/logout', 'POST')).ok) return false; } catch { return false; }
  setSignedIn(false);
  if (synced) { replace(emptyProgress()); set(OWNER, null); }
  return true;
}

/** Delete the account on the server; the progress stays in this browser and belongs to nobody. */
export async function deleteAccount(): Promise<boolean> {
  clearTimeout(timer);
  try { if (!(await api('/account', 'DELETE')).ok) return false; } catch { return false; }
  setSignedIn(false);
  set(OWNER, null);
  return true;
}

/** Debounced background sync after progress changes (only when signed in). */
export function watch() {
  if (!signedIn()) return;
  addEventListener('kpi:progress', (e) => {
    if ((e as CustomEvent).detail.reason === 'sync' || !signedIn()) return;
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), 3000);
  });
  if (!sessionStorage.getItem('kpi-synced')) { sessionStorage.setItem('kpi-synced', '1'); void syncNow(); }
}

export async function api(path: string, method = 'GET') {
  return fetch(`/api${path}`, { method, headers: method === 'GET' ? {} : H, credentials: 'same-origin' });
}
