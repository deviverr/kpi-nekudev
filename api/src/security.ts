import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const token = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** PKCE S256 challenge. */
export const challenge = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

/**
 * Verify Telegram Login Widget data: https://core.telegram.org/widgets/login#checking-authorization
 * secret = SHA256(bot_token); hash = HMAC_SHA256(data_check_string, secret).
 */
export function verifyTelegram(data: Record<string, string>, botToken: string, nowSec = Math.floor(Date.now() / 1000), maxAgeSec = 86400): boolean {
  const { hash, ...rest } = data;
  if (!hash || !/^[0-9a-f]{64}$/.test(hash) || !rest.id || !rest.auth_date) return false;
  const check = Object.keys(rest).sort().map((k) => `${k}=${rest[k]}`).join('\n');
  const secret = createHash('sha256').update(botToken).digest();
  const expected = createHmac('sha256', secret).update(check).digest('hex');
  if (!safeEqual(expected, hash)) return false;
  const age = nowSec - Number(rest.auth_date);
  return Number.isFinite(age) && age >= -60 && age <= maxAgeSec;
}

/** Fixed-window rate limiter keyed by string. */
export class RateLimiter {
  private hits = new Map<string, { n: number; reset: number }>();
  constructor(private limit: number, private windowMs: number) {}
  allow(key: string, now = Date.now()): boolean {
    const h = this.hits.get(key);
    if (!h || h.reset <= now) {
      this.hits.set(key, { n: 1, reset: now + this.windowMs });
      if (this.hits.size > 50000) for (const [k, v] of this.hits) if (v.reset <= now) this.hits.delete(k);
      return true;
    }
    h.n++;
    return h.n <= this.limit;
  }
}
