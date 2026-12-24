import { describe, it, expect } from 'vitest';
import { createApp } from '../../api/src/app';
import { openDb } from '../../api/src/db';
import { RateLimiter } from '../../api/src/security';

const ORIGIN = 'https://kpi.test';
const H = { origin: ORIGIN, 'x-kpi': '1', 'content-type': 'application/json' };

function setup(fetchImpl?: typeof fetch) {
  const db = openDb(':memory:');
  const app = createApp({ origin: ORIGIN, secureCookies: true, mock: true, google: { id: 'gid', secret: 'gsec' } }, db, fetchImpl);
  return { app, db };
}
const cookieOf = (r: Response) => { const all = r.headers.getSetCookie(); return (all.find((c) => c.startsWith('sid=') && !c.startsWith('sid=;')) ?? all[0] ?? '').split(';')[0]!; };


describe('rate limiter', () => {
  it('limits per window', () => {
    const r = new RateLimiter(2, 1000);
    expect([r.allow('a', 0), r.allow('a', 1), r.allow('a', 2), r.allow('a', 1001)]).toEqual([true, true, false, true]);
  });
});

describe('api', () => {
  it('blocks cross-site writes (CSRF)', async () => {
    const { app } = setup();
    const r1 = await app.request('/api/auth/mock', { method: 'POST', headers: { origin: 'https://evil.test', 'x-kpi': '1' } });
    const r2 = await app.request('/api/auth/mock', { method: 'POST', headers: { origin: ORIGIN } });
    expect([r1.status, r2.status]).toEqual([403, 403]);
  });

  it('login, merge progress, export, logout, delete', async () => {
    const { app } = setup();
    const login = await app.request('/api/auth/mock', { method: 'POST', headers: H, body: JSON.stringify({ id: '7', name: 'Ada' }) });
    const sid = cookieOf(login);
    expect(sid).toMatch(/^sid=/);
    expect(login.headers.get('set-cookie')).toMatch(/HttpOnly/i);
    expect(login.headers.get('set-cookie')).toMatch(/Secure/i);
    const me = await (await app.request('/api/me', { headers: { cookie: sid } })).json();
    expect(me.user.name).toBe('Ada');
    expect(JSON.stringify(me)).not.toMatch(/provider_id|"id"/);

    const put = (p: object) => app.request('/api/progress', { method: 'PUT', headers: { ...H, cookie: sid }, body: JSON.stringify(p) });
    await put({ read: { 'c/a': 1 }, solved: { 'ex:x': 2 }, updated: 5 });
    const merged = await (await put({ read: { 'c/b': 3 }, updated: 6 })).json();
    expect(Object.keys(merged.read).sort()).toEqual(['c/a', 'c/b']);
    expect(merged.xp).toBe(2 * 10 + 30);

    const exp = await app.request('/api/export', { headers: { cookie: sid } });
    expect((await exp.json()).progress.read['c/b']).toBe(3);

    const wrong = await app.request('/api/account', { method: 'DELETE', headers: { ...H, cookie: sid, 'x-kpi-owner': 'other' } });
    expect(wrong.status).toBe(409);
    const del = await app.request('/api/account', { method: 'DELETE', headers: { ...H, cookie: sid, 'x-kpi-owner': me.user.uid } });
    expect(del.status).toBe(200);
    const after = await (await app.request('/api/me', { headers: { cookie: sid } })).json();
    expect(after.user).toBeNull();
  });

  it('never leaks another user\'s progress', async () => {
    const { app } = setup();
    const a = cookieOf(await app.request('/api/auth/mock', { method: 'POST', headers: H, body: JSON.stringify({ id: 'a' }) }));
    const b = cookieOf(await app.request('/api/auth/mock', { method: 'POST', headers: H, body: JSON.stringify({ id: 'b' }) }));
    await app.request('/api/progress', { method: 'PUT', headers: { ...H, cookie: a }, body: JSON.stringify({ read: { secret: 1 } }) });
    const pb = await (await app.request('/api/progress', { headers: { cookie: b } })).json();
    expect(pb.read).toEqual({});
    expect((await app.request('/api/progress')).status).toBe(401);
  });



  it('google oauth: state + PKCE + code exchange', async () => {
    const calls: string[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push(url);
      if (url.includes('oauth2.googleapis.com/token')) {
        const body = new URLSearchParams(String(init?.body));
        expect(body.get('code')).toBe('C0DE');
        expect(body.get('code_verifier')).toBeTruthy();
        return new Response(JSON.stringify({ access_token: 'AT' }));
      }
      return new Response(JSON.stringify({ sub: 'g1', name: 'Gina', picture: 'https://x/y.png' }));
    }) as typeof fetch;
    const { app } = setup(fake);
    const start = await app.request('/api/auth/google?return=/en/account/');
    expect(start.status).toBe(302);
    const loc = new URL(start.headers.get('location')!);
    expect(loc.searchParams.get('scope')).toBe('openid profile');
    expect(loc.searchParams.get('code_challenge_method')).toBe('S256');
    const state = loc.searchParams.get('state')!;
    const oauthCookie = cookieOf(start);
    const bad = await app.request(`/api/auth/google/callback?code=C0DE&state=wrong`, { headers: { cookie: oauthCookie } });
    expect([bad.status, bad.headers.get('location')]).toEqual([302, '/en/account/?login=failed']);
    expect(bad.headers.getSetCookie().some((c) => c.startsWith('sid='))).toBe(false);
    const cb = await app.request(`/api/auth/google/callback?code=C0DE&state=${state}`, { headers: { cookie: oauthCookie } });
    expect(cb.status).toBe(302);
    expect(cb.headers.get('location')).toBe('/en/account/?login=1');
    const me = await (await app.request('/api/me', { headers: { cookie: cookieOf(cb) } })).json();
    expect(me.user).toEqual({ uid: expect.stringMatching(/^[0-9a-f]{24}$/), name: 'Gina', avatar: 'https://x/y.png', provider: 'google' });
  });

  it('oauth callback needs a real state and never leaves the site', async () => {
    const { app } = setup((async () => { throw new Error('must not be called'); }) as unknown as typeof fetch);
    for (const cookie of ['oauth=null', 'oauth=%7B%22ret%22%3A%22%2F%2Fevil.test%22%7D', 'oauth=%7B%22state%22%3A%22%22%2C%22verifier%22%3A%22v%22%7D', 'oauth=broken', '']) {
      const r = await app.request('/api/auth/google/callback?code=x&state=', { headers: { cookie } });
      expect([r.status, r.headers.get('location')], cookie).toEqual([302, '/account/?login=failed']);
    }
  });

  it('refuses progress that belongs to another account and limits its size', async () => {
    const { app } = setup();
    const sid = cookieOf(await app.request('/api/auth/mock', { method: 'POST', headers: H, body: JSON.stringify({ id: 'a' }) }));
    const { user } = await (await app.request('/api/me', { headers: { cookie: sid } })).json();
    const put = (p: object, owner: string) => app.request('/api/progress', { method: 'PUT', headers: { ...H, cookie: sid, 'x-kpi-owner': owner }, body: JSON.stringify(p) });
    expect((await put({}, 'someone-else')).status).toBe(409);
    expect((await put({}, user.uid)).status).toBe(200);
    let last = '';
    for (let i = 0; i < 30; i++) {
      const code = Object.fromEntries(Array.from({ length: 20 }, (_, k) => [`t${i}-${k}`, 'x'.repeat(15000)]));
      const r = await put({ code, updated: i }, user.uid);
      expect(r.status).toBe(200);
      last = await r.text();
    }
    expect(last.length).toBeLessThan(300_000);
  });

  it('rejects open redirects', async () => {
    const { app } = setup();
    const start = await app.request('/api/auth/google?return=//evil.test/');
    const c = decodeURIComponent(start.headers.get('set-cookie') ?? '');
    expect(c).toContain('"ret":"/account/"');
  });
});

