/**
 * Every complete C program in the content must compile and run in the site's own runner.
 * - ```c blocks that contain `int main` and every <Run code={`...`}> snippet are checked.
 * - A program meant to demonstrate a compile error carries the comment `// expect: compile-error`;
 *   one meant to crash or return non-zero carries `// expect: runtime-error`.
 * - Optional `// stdin: 5 7` line supplies input; optional block comment `/* output:\n...\n*\/` is compared.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { runClang } from '@yowasp/clang';
import { compileC } from '../../src/tools/c/compile-core';
import { runWasm, normalize } from '../../src/tools/c/run-core';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.mdx') ? [p] : []; });
}

const mdxDedent = (code: string) => code.split('\n').map((l, i) => (i ? l.replace(/^ {1,2}/, '') : l)).join('\n');

interface Snip { file: string; code: string; n: number }
const snips: Snip[] = [];
for (const file of [...walk('content'), ...walk('docs')]) {
  const src = readFileSync(file, 'utf8');
  let n = 0;
  for (const m of src.matchAll(/```c\n([\s\S]*?)```/g)) if (/\bint\s+main\s*\(/.test(m[1]!)) snips.push({ file, code: m[1]!, n: ++n });
  // MDX removes up to two leading spaces from every continuation line of a JSX attribute expression, so the
  // site's runner (and the reader) gets the code that way: an `output:` line that starts with spaces loses two.
  for (const m of src.matchAll(/<Run[^>]*code=\{`([\s\S]*?)`\}/g)) snips.push({ file, code: mdxDedent(m[1]!).replace(/\\\\/g, '\\').replace(/\\`/g, '`').replace(/\\\$/g, '$'), n: ++n });
}

describe('content C programs', () => {
  it('found programs', () => expect(snips.length).toBeGreaterThan(0));
  for (const s of snips) {
    it(`${s.file} #${s.n}`, async () => {
      const expectCE = /expect:\s*compile-error/.test(s.code);
      const expectRE = /expect:\s*runtime-error/.test(s.code);
      const r = await compileC(runClang as never, s.code);
      if (expectCE) { expect(r.ok, 'should not compile').toBe(false); return; }
      expect(r.ok, r.diagnostics).toBe(true);
      const stdin = s.code.match(/\/\/\s*stdin:\s*(.*)/)?.[1]?.replace(/\\n/g, '\n') ?? '';
      const files: Record<string, string> = {};
      for (const m of s.code.matchAll(/\/\/\s*file\s+([\w.-]+):\s*(.*)/g)) files[m[1]!] = m[2]!.replace(/\\n/g, '\n');
      const o = await runWasm(r.wasm!, { stdin, files, args: (s.code.match(/\/\/\s*args:\s*(.*)/)?.[1] ?? '').split(/\s+/).filter(Boolean) });
      if (expectRE) { expect(o.exit !== 0 || !!o.trap).toBe(true); return; }
      expect(o.trap, o.trap).toBeUndefined();
      const want = s.code.match(/\/\*\s*output:\n([\s\S]*?)\*\//)?.[1];
      if (want !== undefined) expect(normalize(o.stdout)).toBe(normalize(want));
    });
  }
});
