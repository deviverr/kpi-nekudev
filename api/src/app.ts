import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { bodyLimit } from 'hono/body-limit';
import { type DB, upsertUser, type User } from './db';
import { token, sha256, challenge, safeEqual, RateLimiter } from './security';
import { merge, sanitize, emptyProgress, shiftTimes } from '../../src/lib/xp';

export interface Config {
  origin: string; // https://kpi.nekudev.com (canonical, used for OAuth redirects)
  extraOrigins?: string[]; // also accepted for CSRF checks (local dev only)
  secureCookies: boolean;
  google?: { id: string; secret: string };
  github?: { id: string; secret: string };
  mock?: boolean; // test-only provider
  trustProxy?: boolean;
}

const SESSION_DAYS = 30;
/** Largest stored progress. The request limit is the same, so whatever the server returns can be sent back. */
const MAX_PROGRESS = 1024 * 1024;
/** Opaque id the browser uses to tell accounts apart; the provider's own id is never sent. */
const publicId = (u: User) => sha256(`uid:${u.provider}:${u.provider_id}:${u.created}`).slice(0, 24);
type Env = { Variables: { user: User | null } };

export function createApp(cfg: Config, db: DB, fetchImpl: typeof fetch = fetch) {
  const app = new Hono<Env>().basePath('/api');
  // A whole class can share one address, so the per-address limits are generous and writes are limited per user.
  const general = new RateLimiter(1200, 60_000);
  const auth = new RateLimiter(120, 60_000);
  const writes = new RateLimiter(40, 60_000);

  const ip = (c: Context) => (cfg.trustProxy ? c.req.header('cf-connecting-ip') ?? c.req.header('x-real-ip') : undefined) ?? 'local';
  const cookieOpts = { httpOnly: true, secure: cfg.secureCookies, sameSite: 'Lax' as const, path: '/api' };

  const sessionUser = (c: Context): User | null => {
    const sid = getCookie(c, 'sid');
    if (!sid || sid.length >= 100) return null;
    const row = db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ?`).get(sha256(sid), Date.now());
    return (row as unknown as User) ?? null;
  };

  app.use('*', async (c, next) => {
    if (!general.allow(ip(c))) return c.json({ error: 'rate_limited' }, 429);
    c.header('Cache-Control', 'no-store');
    // CSRF: state-changing requests must come from our origin with our header.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const origin = c.req.header('origin');
      if (!origin || ![cfg.origin, ...(cfg.extraOrigins ?? [])].includes(origin) || c.req.header('x-kpi') !== '1') return c.json({ error: 'csrf' }, 403);
    }
    c.set('user', sessionUser(c));
    await next();
  });
  app.use('*', bodyLimit({ maxSize: MAX_PROGRESS, onError: (c) => c.json({ error: 'too_large' }, 413) }));

  app.get('/health', (c) => {
    db.prepare('SELECT 1').get();
    return c.json({ ok: true });
  });

  function startSession(c: Context, user: User) {
    const t = token();
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)').run(sha256(t), user.id, Date.now() + SESSION_DAYS * 864e5);
    db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
    setCookie(c, 'sid', t, { ...cookieOpts, maxAge: SESSION_DAYS * 86400 });
  }

  const safeReturn = (r: string | undefined) => (r && /^\/(?!\/)[\w\-./]*$/.test(r) ? r : '/account/');

  // ---- OAuth (authorization code + PKCE) ----
  const providers = {
    google: {
      cfg: cfg.google,
      authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      scope: 'openid profile',
      async user(at: string) {
        const r = await fetchImpl('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${at}` } });
        if (!r.ok) throw new Error('userinfo');
        const u = (await r.json()) as { sub: string; name?: string; picture?: string };
        return { id: u.sub, name: u.name ?? 'Google user', avatar: u.picture ?? '' };
      },
    },
    github: {
      cfg: cfg.github,
      authorize: 'https://github.com/login/oauth/authorize',
      tokenUrl: 'https://github.com/login/oauth/access_token',
      scope: '',
      async user(at: string) {
        const r = await fetchImpl('https://api.github.com/user', { headers: { authorization: `Bearer ${at}`, 'user-agent': 'kpi-nekudev', accept: 'application/vnd.github+json' } });
        if (!r.ok) throw new Error('user');
        const u = (await r.json()) as { id: number; login: string; name?: string | null; avatar_url?: string };
        return { id: String(u.id), name: u.name || u.login, avatar: u.avatar_url ?? '' };
      },
    },
  } as const;

  for (const [name, p] of Object.entries(providers)) {
    const redirect = `${cfg.origin}/api/auth/${name}/callback`;
    app.get(`/auth/${name}`, (c) => {
      if (!p.cfg) return c.json({ error: 'disabled' }, 404);
      if (!auth.allow(ip(c))) return c.json({ error: 'rate_limited' }, 429);
      const state = token(16), verifier = token(48);
      setCookie(c, 'oauth', JSON.stringify({ state, verifier, ret: safeReturn(c.req.query('return')) }), { ...cookieOpts, maxAge: 600 });
      const q = new URLSearchParams({ client_id: p.cfg.id, redirect_uri: redirect, response_type: 'code', state, code_challenge: challenge(verifier), code_challenge_method: 'S256' });
      if (p.scope) q.set('scope', p.scope);
      if (name === 'google') q.set('prompt', 'select_account');
      return c.redirect(`${p.authorize}?${q}`);
    });
    app.get(`/auth/${name}/callback`, async (c) => {
      if (!p.cfg) return c.json({ error: 'disabled' }, 404);
      let st: { state?: unknown; verifier?: unknown; ret?: unknown } | null = null;
      try { st = JSON.parse(getCookie(c, 'oauth') ?? ''); } catch { /* expired or damaged */ }
      deleteCookie(c, 'oauth', cookieOpts);
      const ret = safeReturn(typeof st?.ret === 'string' ? st.ret : undefined);
      const failed = () => c.redirect(`${ret}?login=failed`);
      const code = c.req.query('code'), state = c.req.query('state');
      if (typeof st?.state !== 'string' || typeof st.verifier !== 'string' || !st.state || !st.verifier) return failed();
      if (!code || !state || !safeEqual(state, st.state)) return failed();
      try {
        const tr = await fetchImpl(p.tokenUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
          body: new URLSearchParams({ client_id: p.cfg.id, client_secret: p.cfg.secret, code, redirect_uri: redirect, grant_type: 'authorization_code', code_verifier: st.verifier }),
        });
        const tj = (await tr.json()) as { access_token?: string };
        if (!tj.access_token) throw new Error('token');
        const u = await p.user(tj.access_token);
        startSession(c, upsertUser(db, name, u.id, u.name, u.avatar));
        return c.redirect(`${ret}?login=1`);
      } catch {
        return failed();
      }
    });
  }

  if (cfg.mock) {
    app.post('/auth/mock', async (c) => {
      const b = (await c.req.json().catch(() => ({}))) as { id?: string; name?: string };
      startSession(c, upsertUser(db, 'mock', String(b.id ?? '1'), String(b.name ?? 'Test user'), ''));
      return c.json({ ok: true });
    });
  }

  app.get('/providers', (c) => c.json({ google: !!cfg.google, github: !!cfg.github, mock: !!cfg.mock }));

  // ---- Session-bound endpoints ----
  app.get('/me', (c) => {
    const u = c.get('user');
    if (!u) return c.json({ user: null });
    return c.json({ user: { uid: publicId(u), name: u.name, avatar: u.avatar, provider: u.provider } });
  });

  const need = (c: Context<Env>) => c.get('user');

  app.get('/progress', (c) => {
    const u = need(c);
    if (!u) return c.json({ error: 'auth' }, 401);
    const row = db.prepare('SELECT data FROM progress WHERE user_id = ?').get(u.id) as { data: string } | undefined;
    return c.json(row ? sanitize(JSON.parse(row.data)) : emptyProgress());
  });

  app.put('/progress', async (c) => {
    if (!need(c)) return c.json({ error: 'auth' }, 401);
    const body: unknown = await c.req.json().catch(() => null);
    // Looked up again: the account may have been deleted (and its row id given to a new one) while the body was arriving.
    const u = sessionUser(c);
    if (!u) return c.json({ error: 'auth' }, 401);
    if (!writes.allow(String(u.id))) return c.json({ error: 'rate_limited' }, 429);
    // The page says whose progress it sends: a tab left open by another account must not write into this one.
    const owner = c.req.header('x-kpi-owner');
    if (owner && owner !== publicId(u)) return c.json({ error: 'other_account' }, 409);
    // A device with a wrong clock sends its own time. Its timestamps are translated to our clock (or its old data would
    // look the newest) and the answer back to the device's clock, so each side compares times of one clock only.
    const now = Date.now(), theirs = Number(c.req.header('x-kpi-now'));
    const skew = theirs > 0 && theirs < 1e14 && Math.abs(theirs - now) > 60_000 ? theirs - now : 0;
    // x-kpi-skew: the clock error at the last sync. If the clock was corrected since, the stored times still have the old error.
    const last = Number(c.req.header('x-kpi-skew')) || 0;
    const error = last && Math.abs(last) < 1e14 && Math.abs(last - skew) > 60_000 ? last : skew;
    const incoming = shiftTimes(sanitize(body, now + error), -error, error === skew ? Infinity : now);
    const row = db.prepare('SELECT data FROM progress WHERE user_id = ?').get(u.id) as { data: string } | undefined;
    const merged = row ? sanitize(merge(incoming, sanitize(JSON.parse(row.data)))) : incoming;
    const data = JSON.stringify(merged);
    if (Buffer.byteLength(data) > MAX_PROGRESS) return c.json({ error: 'too_large' }, 413);
    db.prepare(`INSERT INTO progress (user_id, data, updated) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated = excluded.updated`)
      .run(u.id, data, Date.now());
    c.header('x-kpi-skew', String(skew));
    return c.json(shiftTimes(merged, skew));
  });

  app.get('/export', (c) => {
    const u = need(c);
    if (!u) return c.json({ error: 'auth' }, 401);
    const row = db.prepare('SELECT data FROM progress WHERE user_id = ?').get(u.id) as { data: string } | undefined;
    c.header('Content-Disposition', 'attachment; filename="kpi-nekudev-data.json"');
    return c.json({ account: { provider: u.provider, provider_id: u.provider_id, name: u.name, avatar: u.avatar, created: new Date(u.created).toISOString() }, progress: row ? JSON.parse(row.data) : null });
  });

  app.post('/logout', (c) => {
    const sid = getCookie(c, 'sid');
    if (sid) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(sid));
    deleteCookie(c, 'sid', cookieOpts);
    return c.json({ ok: true });
  });

  app.delete('/account', (c) => {
    const u = need(c);
    if (!u) return c.json({ error: 'auth' }, 401);
    // The page names the account it shows: a tab left open by another person must not delete this one.
    if (c.req.header('x-kpi-owner') !== publicId(u)) return c.json({ error: 'other_account' }, 409);
    db.prepare('DELETE FROM users WHERE id = ?').run(u.id);
    deleteCookie(c, 'sid', cookieOpts);
    return c.json({ ok: true });
  });

  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  app.onError((_e, c) => c.json({ error: 'server' }, 500));
  return app;
}
