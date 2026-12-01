import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { bodyLimit } from 'hono/body-limit';
import { type DB, upsertUser, type User } from './db';
import { token, sha256, challenge, verifyTelegram, RateLimiter } from './security';
import { merge, sanitize, emptyProgress } from '../../src/lib/xp';

export interface Config {
  origin: string; // https://kpi.nekudev.com (canonical, used for OAuth redirects)
  extraOrigins?: string[]; // also accepted for CSRF checks (local dev only)
  secureCookies: boolean;
  google?: { id: string; secret: string };
  github?: { id: string; secret: string };
  telegram?: { botToken: string; botName: string };
  mock?: boolean; // test-only provider
  trustProxy?: boolean;
}

const SESSION_DAYS = 30;
type Env = { Variables: { user: User | null } };

export function createApp(cfg: Config, db: DB, fetchImpl: typeof fetch = fetch) {
  const app = new Hono<Env>().basePath('/api');
  const general = new RateLimiter(120, 60_000);
  const auth = new RateLimiter(20, 60_000);

  const ip = (c: Context) => (cfg.trustProxy ? c.req.header('cf-connecting-ip') ?? c.req.header('x-real-ip') : undefined) ?? 'local';
  const cookieOpts = { httpOnly: true, secure: cfg.secureCookies, sameSite: 'Lax' as const, path: '/api' };

  app.use('*', async (c, next) => {
    if (!general.allow(ip(c))) return c.json({ error: 'rate_limited' }, 429);
    c.header('Cache-Control', 'no-store');
    // CSRF: state-changing requests must come from our origin with our header.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const origin = c.req.header('origin');
      if (!origin || ![cfg.origin, ...(cfg.extraOrigins ?? [])].includes(origin) || c.req.header('x-kpi') !== '1') return c.json({ error: 'csrf' }, 403);
    }
    const sid = getCookie(c, 'sid');
    let user: User | null = null;
    if (sid && sid.length < 100) {
      const row = db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ?`).get(sha256(sid), Date.now());
      user = (row as unknown as User) ?? null;
    }
    c.set('user', user);
    await next();
  });
  app.use('*', bodyLimit({ maxSize: 512 * 1024, onError: (c) => c.json({ error: 'too_large' }, 413) }));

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
      let st: { state: string; verifier: string; ret: string };
      try { st = JSON.parse(getCookie(c, 'oauth') ?? ''); } catch { return c.text('Login expired. Try again.', 400); }
      deleteCookie(c, 'oauth', cookieOpts);
      const code = c.req.query('code');
      if (!code || c.req.query('state') !== st.state) return c.text('Login failed (state). Try again.', 400);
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
        return c.redirect(`${st.ret}${st.ret.includes('?') ? '&' : '?'}login=1`);
      } catch {
        return c.text('Login failed. Try again.', 502);
      }
    });
  }

  // ---- Telegram Login Widget ----
  // Redirect flow (data-auth-url): Telegram sends the signed fields as query parameters.
  // No query string of our own in data-auth-url: Telegram appends its fields after "?".
  app.get('/auth/telegram/callback/:lang?', (c) => {
    const back = c.req.param('lang') === 'en' ? '/en/account/' : '/account/';
    if (!cfg.telegram) return c.json({ error: 'disabled' }, 404);
    if (!auth.allow(ip(c))) return c.json({ error: 'rate_limited' }, 429);
    const q = c.req.query();
    const data: Record<string, string> = {};
    for (const k of ['id', 'first_name', 'last_name', 'username', 'photo_url', 'auth_date', 'hash']) if (q[k]) data[k] = q[k]!;
    if (!verifyTelegram(data, cfg.telegram.botToken)) return c.redirect(`${back}?login=failed`);
    const name = [data.first_name, data.last_name].filter(Boolean).join(' ') || data.username || 'Telegram user';
    startSession(c, upsertUser(db, 'telegram', data.id!, name, data.photo_url ?? ''));
    return c.redirect(`${back}?login=1`);
  });

  app.post('/auth/telegram', async (c) => {
    if (!cfg.telegram) return c.json({ error: 'disabled' }, 404);
    if (!auth.allow(ip(c))) return c.json({ error: 'rate_limited' }, 429);
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return c.json({ error: 'bad_request' }, 400);
    const data: Record<string, string> = {};
    for (const [k, v] of Object.entries(body)) if (['id', 'first_name', 'last_name', 'username', 'photo_url', 'auth_date', 'hash'].includes(k) && v != null) data[k] = String(v);
    if (!verifyTelegram(data, cfg.telegram.botToken)) return c.json({ error: 'invalid' }, 401);
    const name = [data.first_name, data.last_name].filter(Boolean).join(' ') || data.username || 'Telegram user';
    startSession(c, upsertUser(db, 'telegram', data.id!, name, data.photo_url ?? ''));
    return c.json({ ok: true });
  });

  if (cfg.mock) {
    app.post('/auth/mock', async (c) => {
      const b = (await c.req.json().catch(() => ({}))) as { id?: string; name?: string };
      startSession(c, upsertUser(db, 'mock', String(b.id ?? '1'), String(b.name ?? 'Test user'), ''));
      return c.json({ ok: true });
    });
  }

  app.get('/providers', (c) => c.json({ google: !!cfg.google, github: !!cfg.github, telegram: cfg.telegram ? cfg.telegram.botName : null, mock: !!cfg.mock }));

  // ---- Session-bound endpoints ----
  app.get('/me', (c) => {
    const u = c.get('user');
    if (!u) return c.json({ user: null });
    return c.json({ user: { name: u.name, avatar: u.avatar, provider: u.provider } });
  });

  const need = (c: Context<Env>) => c.get('user');

  app.get('/progress', (c) => {
    const u = need(c);
    if (!u) return c.json({ error: 'auth' }, 401);
    const row = db.prepare('SELECT data FROM progress WHERE user_id = ?').get(u.id) as { data: string } | undefined;
    return c.json(row ? sanitize(JSON.parse(row.data)) : emptyProgress());
  });

  app.put('/progress', async (c) => {
    const u = need(c);
    if (!u) return c.json({ error: 'auth' }, 401);
    const incoming = sanitize(await c.req.json().catch(() => null));
    const row = db.prepare('SELECT data FROM progress WHERE user_id = ?').get(u.id) as { data: string } | undefined;
    const merged = row ? merge(incoming, sanitize(JSON.parse(row.data))) : incoming;
    db.prepare(`INSERT INTO progress (user_id, data, updated) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated = excluded.updated`)
      .run(u.id, JSON.stringify(merged), Date.now());
    return c.json(merged);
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
    db.prepare('DELETE FROM users WHERE id = ?').run(u.id);
    deleteCookie(c, 'sid', cookieOpts);
    return c.json({ ok: true });
  });

  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  app.onError((_e, c) => c.json({ error: 'server' }, 500));
  return app;
}
