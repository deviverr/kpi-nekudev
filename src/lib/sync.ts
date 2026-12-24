import { load, replace, mergeIn, snapshot, clockSkew, setClockSkew } from './progress';
import { sanitize, emptyProgress, merge } from './xp';

const H = { 'x-kpi': '1', 'content-type': 'application/json' };
/** Account whose progress is in this browser (opaque id from /api/me); absent while nobody has signed in here. */
const OWNER = 'kpi-owner';
/** Progress of an account that could not be synced before another account signed in here; restored when it returns. */
const stashKey = (uid: string) => `kpi-progress@${uid}`;
let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<boolean> | null = null;
/** Local progress after the last sync, when the account has all of it; null when something changed during the request. */
let settled: string | null = null;

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
/** False when the browser refused to store the value (storage full or blocked). */
const set = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch { return false; } };

export const signedIn = () => get('kpi-auth') === '1';
export const setSignedIn = (v: boolean) => { set('kpi-auth', v ? '1' : null); };

export type Me = { uid: string; name: string; avatar: string; provider: string };

/** The signed-in user, null when signed out, undefined when the server gave no answer (offline, busy). */
export async function fetchMe(): Promise<Me | null | undefined> {
  try {
    const r = await api('/me');
    if (!r.ok) return undefined;
    const { user } = (await r.json()) as { user: Me | null };
    return user && typeof user.uid !== 'string' ? undefined : user; // without an id two accounts could be mixed up
  } catch { return undefined; }
}

/** False when it could not be done safely. Make the local progress belong to `uid`: progress made before the first sign-in is kept, another account's is put aside. */
function adopt(uid: string): boolean {
  const owner = get(OWNER);
  if (owner === uid) return true;
  if (owner) {
    if (!set(stashKey(owner), JSON.stringify(load()))) return false;
    replace(emptyProgress());
    setClockSkew(null);
  }
  const back = get(stashKey(uid));
  if (back) {
    const before = snapshot();
    try { replace(merge(load(), sanitize(JSON.parse(back)))); } catch { /* damaged copy */ }
    if (snapshot() !== before) set(stashKey(uid), null);
  }
  return set(OWNER, uid);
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
      if (!adopt(uid)) return false;
      const sent = snapshot(), skew = clockSkew();
      settled = null;
      const r = await fetch('/api/progress', { method: 'PUT', headers: { ...H, 'x-kpi-owner': uid, 'x-kpi-now': String(Date.now()), ...(skew ? { 'x-kpi-skew': String(skew) } : {}) }, body: JSON.stringify(load()), credentials: 'same-origin' });
      if (r.status === 401) { setSignedIn(false); return false; }
      if (r.status === 409) { me = undefined; continue; } // another account signed in from a different tab
      if (!r.ok) return false;
      const server = sanitize(await r.json());
      if (get(OWNER) !== uid) return false;
      const clean = snapshot() === sent;
      const nowSkew = Number(r.headers.get('x-kpi-skew')) || 0;
      mergeIn(server, skew && Math.abs(nowSkew - skew) > 60_000 ? nowSkew - skew : 0);
      setClockSkew(nowSkew);
      if (clean) settled = snapshot();
      return true;
    }
    return false;
  } catch { return false; }
}

/**
 * Sign out. Progress that is safely in the account is removed from this browser, so the next person starts clean ('synced').
 * Anything the account does not have yet stays here, still marked as that account's ('kept').
 */
export async function logout(): Promise<'synced' | 'kept' | 'failed'> {
  clearTimeout(timer);
  // Another tab may save during the request: then send again, so that nothing is removed that the account does not have.
  let synced = false;
  for (let i = 0; i < 3 && !synced; i++) {
    if (!(await syncNow())) break;
    synced = settled !== null;
  }
  const sent = settled;
  try { if (!(await api('/logout', 'POST')).ok) return 'failed'; } catch { return 'failed'; }
  setSignedIn(false);
  if (!synced || snapshot() !== sent) return 'kept';
  replace(emptyProgress());
  setClockSkew(null);
  set(OWNER, null);
  return 'synced';
}

/** Delete the account `uid` (the one shown on the page) on the server; the progress stays in this browser and belongs to nobody. */
export async function deleteAccount(uid: string): Promise<boolean> {
  clearTimeout(timer);
  try {
    const r = await fetch('/api/account', { method: 'DELETE', headers: { ...H, 'x-kpi-owner': uid }, credentials: 'same-origin' });
    if (!r.ok) return false;
  } catch { return false; }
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
