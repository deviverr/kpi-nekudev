import { describe, it, expect } from 'vitest';
import { createHash, createHmac } from 'node:crypto';
import { createApp } from '../../api/src/app';
import { openDb } from '../../api/src/db';
import { verifyTelegram, RateLimiter } from '../../api/src/security';

const ORIGIN = 'https://kpi.test';
const H = { origin: ORIGIN, 'x-kpi': '1', 'content-type': 'application/json' };

function tgSign(data: Record<string, string>, bot: string) {
  const check = Object.keys(data).sort().map((k) => `${k}=${data[k]}`).join('\n');
  const secret = createHash('sha256').update(bot).digest();
  return { ...data, hash: createHmac('sha256', secret).update(check).digest('hex') };
}

function setup(fetchImpl?: typeof fetch) {
  const db = openDb(':memory:');
  const app = createApp({ origin: ORIGIN, secureCookies: true, mock: true, telegram: { botToken: '123:ABC', botName: 'kpi_bot' }, google: { id: 'gid', secret: 'gsec' } }, db, fetchImpl);
  return { app, db };
}
const cookieOf = (r: Response) => { const all = r.headers.getSetCookie(); return (all.find((c) => c.startsWith('sid=') && !c.startsWith('sid=;')) ?? all[0] ?? '').split(';')[0]!; };

describe('telegram verification', () => {
  const now = 1_800_000_000;
  const base = { id: '42', first_name: 'Ada', auth_date: String(now - 10) };
  it('accepts a valid signature', () => expect(verifyTelegram(tgSign(base, '123:ABC'), '123:ABC', now)).toBe(true));
  it('rejects tampered data', () => expect(verifyTelegram({ ...tgSign(base, '123:ABC'), first_name: 'Eve' }, '123:ABC', now)).toBe(false));
  it('rejects wrong bot token', () => expect(verifyTelegram(tgSign(base, 'other'), '123:ABC', now)).toBe(false));
  it('rejects stale auth_date', () => expect(verifyTelegram(tgSign({ ...base, auth_date: String(now - 90000) }, '123:ABC'), '123:ABC', now)).toBe(false));
});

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

    const del = await app.request('/api/account', { method: 'DELETE', headers: { ...H, cookie: sid } });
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

  it('telegram login endpoint', async () => {
    const { app } = setup();
    const body = tgSign({ id: '99', first_name: 'Tg', auth_date: String(Math.floor(Date.now() / 1000)) }, '123:ABC');
    const ok = await app.request('/api/auth/telegram', { method: 'POST', headers: H, body: JSON.stringify(body) });
    expect(ok.status).toBe(200);
    const bad = await app.request('/api/auth/telegram', { method: 'POST', headers: H, body: JSON.stringify({ ...body, id: '100' }) });
    expect(bad.status).toBe(401);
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
    expect(bad.status).toBe(400);
    const cb = await app.request(`/api/auth/google/callback?code=C0DE&state=${state}`, { headers: { cookie: oauthCookie } });
    expect(cb.status).toBe(302);
    expect(cb.headers.get('location')).toBe('/en/account/?login=1');
    const me = await (await app.request('/api/me', { headers: { cookie: cookieOf(cb) } })).json();
    expect(me.user).toEqual({ name: 'Gina', avatar: 'https://x/y.png', provider: 'google' });
  });

  it('rejects open redirects', async () => {
    const { app } = setup();
    const start = await app.request('/api/auth/google?return=//evil.test/');
    const c = decodeURIComponent(start.headers.get('set-cookie') ?? '');
    expect(c).toContain('"ret":"/account/"');
  });
});

describe('telegram redirect flow', () => {
  it('verifies query params and redirects', async () => {
    const { app } = setup();
    const body = tgSign({ id: '77', first_name: 'Ra', auth_date: String(Math.floor(Date.now() / 1000)) }, '123:ABC');
    const q = new URLSearchParams({ ...body, return: '/en/account/' });
    const ok = await app.request(`/api/auth/telegram/callback?${q}`);
    expect(ok.status).toBe(302);
    expect(ok.headers.get('location')).toBe('/en/account/?login=1');
    const bad = await app.request(`/api/auth/telegram/callback?${new URLSearchParams({ ...body, id: '78' })}`);
    expect(bad.status).toBe(401);
  });
});
