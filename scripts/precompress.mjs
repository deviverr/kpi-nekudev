// Writes .br and .gz next to compressible files in dist/ so Caddy serves them without on-the-fly compression.
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';

const exts = /\.(html|js|mjs|css|json|svg|wasm|tar|xml|txt|webmanifest|ico)$/;
let n = 0, before = 0, after = 0;
const walk = (d) => readdirSync(d).forEach((f) => {
  const p = join(d, f);
  if (statSync(p).isDirectory()) return walk(p);
  if (!exts.test(p) || statSync(p).size < 1024) return;
  const buf = readFileSync(p);
  const big = buf.length > 5e6;
  const br = brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: big ? 9 : 11, [constants.BROTLI_PARAM_SIZE_HINT]: buf.length } });
  writeFileSync(p + '.br', br);
  writeFileSync(p + '.gz', gzipSync(buf, { level: 9 }));
  n++; before += buf.length; after += br.length;
});
walk(process.argv[2] ?? 'dist');
console.log(`precompressed ${n} files: ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB (br)`);
