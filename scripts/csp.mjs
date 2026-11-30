// Prints a Caddy snippet with a Content-Security-Policy that allows exactly the inline scripts present in the build.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const root = process.argv[2] ?? 'dist';
const hashes = new Set();
const walk = (d) => readdirSync(d).forEach((f) => {
  const p = join(d, f);
  if (statSync(p).isDirectory()) walk(p);
  else if (p.endsWith('.html')) {
    for (const m of readFileSync(p, 'utf8').matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
      if (m[1].trim()) hashes.add(`'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
    }
  }
});
walk(root);

export const policy = (h) => [
  "default-src 'self'",
  `script-src 'self' 'wasm-unsafe-eval' https://telegram.org ${[...h].join(' ')}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.googleusercontent.com https://avatars.githubusercontent.com https://t.me https://*.telegram.org",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-src https://oauth.telegram.org",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
].join('; ');

process.stdout.write(`header Content-Security-Policy "${policy(hashes)}"\n`);
console.error(`csp: ${hashes.size} inline script hashes`);
