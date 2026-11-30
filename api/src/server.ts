import { serve } from '@hono/node-server';
import { openDb } from './db';
import { createApp, type Config } from './app';

const env = process.env;
const pair = (id?: string, secret?: string) => (id && secret ? { id, secret } : undefined);
const cfg: Config = {
  origin: env.ORIGIN ?? 'http://localhost:4321',
  extraOrigins: env.ORIGIN ? [] : ['http://localhost:4322'],
  secureCookies: env.ORIGIN?.startsWith('https://') ?? false,
  google: pair(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET),
  github: pair(env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET),
  telegram: env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_BOT_NAME ? { botToken: env.TELEGRAM_BOT_TOKEN, botName: env.TELEGRAM_BOT_NAME } : undefined,
  mock: env.OAUTH_MOCK === '1' && !env.ORIGIN?.startsWith('https://kpi.nekudev.com'),
  trustProxy: env.TRUST_PROXY === '1',
};
const db = openDb(env.DB_PATH ?? './data/kpi.db');
const app = createApp(cfg, db);
const port = Number(env.PORT ?? 8799);
serve({ fetch: app.fetch, port, hostname: env.HOST ?? '127.0.0.1' });
console.log(`api on :${port}, providers: ${['google', 'github', 'telegram'].filter((p) => cfg[p as 'google']).join(', ') || 'none'}${cfg.mock ? ' + mock' : ''}`);
const stop = () => { db.close(); process.exit(0); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
