/** Browser side of the sync against the real API: account mix-ups, changes made during a request, several tabs. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createApp } from '../../api/src/app';
import { openDb } from '../../api/src/db';

const ORIGIN = 'https://kpi.test';
class Store {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
}
let jar = '';
let app: ReturnType<typeof createApp>;
let beforePut: (() => void) | undefined;
let down = false;

/** A browser tab: fresh module state, shared localStorage. */
async function tab() {
  vi.resetModules();
  return { p: await import('../../src/lib/progress'), s: await import('../../src/lib/sync') };
}
async function login(id: string) {
  const r = await app.request('/api/auth/mock', { method: 'POST', headers: { origin: ORIGIN, 'x-kpi': '1' }, body: JSON.stringify({ id }) });
  jar = r.headers.getSetCookie()[0]!.split(';')[0]!;
}
const serverSide = async () => (await app.request('/api/progress', { headers: { cookie: jar } })).json() as Promise<{ code: Record<string, string>; lessons: object; read: object }>;

beforeEach(() => {
  jar = ''; beforePut = undefined; down = false;
  app = createApp({ origin: ORIGIN, secureCookies: true, mock: true }, openDb(':memory:'));
  const target = new EventTarget();
  vi.stubGlobal('localStorage', new Store());
  vi.stubGlobal('sessionStorage', new Store());
  vi.stubGlobal('window', target);
  vi.stubGlobal('addEventListener', target.addEventListener.bind(target));
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (down) throw new TypeError('offline');
    const r = await app.request(url, { ...init, headers: { ...(init.headers as Record<string, string>), origin: ORIGIN, cookie: jar } });
    if (init.method === 'PUT') beforePut?.();
    return r;
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('sync', () => {
  it('keeps progress made before the first sign-in', async () => {
    const t = await tab();
    t.p.markRead('c/loops');
    await login('a');
    expect(await t.s.syncNow()).toBe(true);
    expect((await serverSide()).read).toHaveProperty('c/loops');
  });

  it('does not mix two people who use one browser', async () => {
    const t = await tab();
    await login('a');
    await t.s.syncNow();
    t.p.saveCode('ex', 'private code of A');
    expect(await t.s.logout()).toBe('synced');
    expect(t.p.load().code).toEqual({});
    await login('b');
    await t.s.syncNow((await t.s.fetchMe())!);
    expect((await serverSide()).code).toEqual({});
    await login('a');
    await t.s.syncNow((await t.s.fetchMe())!);
    expect(t.p.load().code.ex).toBe('private code of A');
  });

  it('puts unsynced progress aside when another account signs in, and gives it back', async () => {
    const t = await tab();
    await login('a');
    await t.s.syncNow();
    t.p.saveCode('ex', 'not synced');
    // A tab of A stays open, B signs in elsewhere in the same browser: the server refuses, the tab switches to B.
    await login('b');
    expect(await t.s.syncNow()).toBe(true);
    expect((await serverSide()).code).toEqual({});
    expect(t.p.load().code).toEqual({});
    await login('a');
    expect(await t.s.syncNow()).toBe(true);
    expect((await serverSide()).code.ex).toBe('not synced');
  });

  it('keeps what was done while the request was running', async () => {
    const t = await tab();
    await login('a');
    t.p.saveCode('ex', 'v1');
    beforePut = () => { beforePut = undefined; t.p.saveCode('ex', 'v2'); t.p.finishLesson('c/loops', 90); };
    expect(await t.s.syncNow()).toBe(true);
    expect(t.p.load().code.ex).toBe('v2');
    expect(t.p.load().lessons['c/loops']!.done).toBe(true);
  });

  it('signing out sends what another tab saved during the request', async () => {
    const t = await tab();
    await login('a');
    t.p.saveCode('ex', 'v1');
    const other = await tab();
    beforePut = () => { beforePut = undefined; other.p.saveCode('ex', 'v2'); other.p.finishLesson('c/loops', 90); };
    expect(await t.s.logout()).toBe('synced');
    expect(t.p.load().code).toEqual({});
    await login('a');
    const server = await serverSide();
    expect(server.code.ex).toBe('v2');
    expect(server.lessons).toHaveProperty('c/loops');
  });

  it('signing out keeps the progress when it changes all the time', async () => {
    const t = await tab();
    await login('a');
    let n = 0;
    beforePut = () => t.p.saveCode('ex', `v${n++}`);
    expect(await t.s.logout()).toBe('kept');
    expect(t.p.load().code.ex).toBe(`v${n - 1}`);
  });

  it('does not sync with a server that does not say whose account it is', async () => {
    const t = await tab();
    await login('a');
    t.p.saveCode('ex', 'mine');
    const real = fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => (url === '/api/me' ? Response.json({ user: { name: 'Old API', avatar: '', provider: 'mock' } }) : real(url, init)));
    expect(await t.s.syncNow()).toBe(false);
    expect((await serverSide()).code).toEqual({});
  });

  it('sees what another tab saved', async () => {
    const one = await tab();
    one.p.toolUsed();
    const two = await tab();
    two.p.finishLesson('c/loops', 100);
    one.p.toolUsed();
    expect(two.p.load().lessons).toHaveProperty('c/loops');
    expect(one.p.load().lessons).toHaveProperty('c/loops');
  });

  it('an old tab cannot delete the account of the next person', async () => {
    const t = await tab();
    await login('a');
    const a = (await t.s.fetchMe())!;
    await login('b');
    expect(await t.s.deleteAccount(a.uid)).toBe(false);
    expect((await t.s.fetchMe())!.uid).not.toBe(a.uid);
  });

  it('the latest edit wins even when the devices have wrong clocks', async () => {
    const real = Date.now;
    let offset = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => real() + offset);
    const request = app.request.bind(app);
    app.request = (async (...a: Parameters<typeof request>) => { // the server keeps the right time
      const device = offset; offset = 0;
      try { return await request(...a); } finally { offset = device; }
    }) as typeof app.request;
    await login('a');
    const devices = [];
    for (const hours of [0, -5, 24 * 365]) {
      vi.stubGlobal('localStorage', new Store());
      devices.push({ hours, storage: localStorage, t: await tab() });
    }
    for (const [i, d] of [...devices, ...devices].entries()) {
      await new Promise((r) => setTimeout(r, 3)); // edits are never in the same millisecond
      vi.stubGlobal('localStorage', d.storage);
      offset = d.hours * 3600_000;
      expect(await d.t.s.syncNow()).toBe(true);
      d.t.p.saveCode('ex', `edit ${i}`);
      d.t.p.setGoal(i % 2 ? 50 : 100);
      expect(await d.t.s.syncNow()).toBe(true);
      offset = 0;
      expect(d.t.p.load().code.ex).toBe(`edit ${i}`);
      const server = await serverSide();
      expect([server.code.ex, (server as unknown as { goal: number }).goal], `device ${d.hours} h`).toEqual([`edit ${i}`, i % 2 ? 50 : 100]);
    }
    vi.restoreAllMocks();
  });

  it.each([5, 48, 24 * 30, -5, -24 * 30])('a corrected clock (%i h wrong) does not bring old data back', async (hours) => {
    const real = Date.now;
    let offset = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => real() + offset);
    const request = app.request.bind(app);
    app.request = (async (...a: Parameters<typeof request>) => {
      const device = offset; offset = 0;
      try { return await request(...a); } finally { offset = device; }
    }) as typeof app.request;
    const pause = () => new Promise((r) => setTimeout(r, 3));
    await login('a');
    const laptop = { storage: localStorage, t: await tab() };
    offset = hours * 3600_000;
    laptop.t.p.saveCode('ex', 'old from laptop');
    laptop.t.p.saveCode('mine', 'laptop 1');
    laptop.t.p.setFormula('x^2', true);
    expect(await laptop.t.s.syncNow()).toBe(true);
    offset = 0;
    await pause();
    vi.stubGlobal('localStorage', new Store());
    const phone = await tab();
    await phone.s.syncNow();
    await pause();
    phone.p.saveCode('ex', 'new from phone');
    phone.p.setFormula('x^2', false);
    expect(await phone.s.syncNow()).toBe(true);
    await pause();
    vi.stubGlobal('localStorage', laptop.storage); // the clock is right again, the page is opened anew
    const again = await tab();
    again.p.saveCode('mine', 'laptop 2');
    expect(await again.s.syncNow()).toBe(true);
    const server = (await serverSide()) as unknown as { code: Record<string, string>; formulas: string[] };
    expect(server.code).toEqual({ ex: 'new from phone', mine: 'laptop 2' });
    expect(server.formulas).toEqual([]);
    expect(again.p.load().code).toEqual(server.code);
    again.p.saveCode('ex', 'laptop 3');
    expect(await again.s.syncNow()).toBe(true);
    expect((await serverSide()).code.ex).toBe('laptop 3');
    vi.restoreAllMocks();
  });

  it('does not lose another account\'s progress when the storage is full', async () => {
    const t = await tab();
    await login('a');
    await t.s.syncNow();
    t.p.saveCode('ex', 'not synced');
    await login('b');
    const write = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (k: string, v: string) => { if (k.includes('@')) throw new Error('quota'); write(k, v); };
    expect(await t.s.syncNow()).toBe(false);
    expect(t.p.load().code.ex).toBe('not synced');
  });

  it('stays signed in when the server does not answer', async () => {
    const t = await tab();
    await login('a');
    t.s.setSignedIn(true);
    await t.s.syncNow();
    down = true;
    expect(await t.s.fetchMe()).toBeUndefined();
    expect(await t.s.syncNow()).toBe(false);
    expect(await t.s.logout()).toBe('failed');
    expect(t.s.signedIn()).toBe(true);
  });
});
