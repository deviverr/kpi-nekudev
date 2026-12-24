/** Every lessons/<subject>/<slug>.json is valid, matches a topic, and its code cards compile and pass. */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'astro/zod';
import { runClang } from '@yowasp/clang';
import { compileC } from '../../src/tools/c/compile-core';
import { runWasm, normalize } from '../../src/tools/c/run-core';
import { checkRules } from '../../src/lib/exercise-rules';

// Mirror of src/lib/lesson/schema.ts, kept standalone so this test has no Astro virtual modules.
const L = z.object({ uk: z.string().min(1), en: z.string().min(1) });
const LA = z.object({ uk: z.array(z.string().min(1)).min(1), en: z.array(z.string().min(1)).min(1) });
const id = z.string().regex(/^[a-z0-9-]{1,40}$/);
const rule = z.object({ re: z.string(), msg: L });
const card = z.discriminatedUnion('t', [
  z.object({ t: z.literal('explain'), text: L }),
  z.object({ t: z.literal('choice'), id, q: L, options: LA, answer: z.number().int().min(0), why: L }),
  z.object({ t: z.literal('gap'), id, q: L, answers: LA, why: L }),
  z.object({ t: z.literal('order'), id, q: L, items: LA, why: L }),
  z.object({ t: z.literal('code'), id, q: L, starter: z.string(), solution: z.string(), tests: z.array(z.object({ in: z.string(), out: z.string() })).min(1), hints: LA.optional(), must: z.array(rule).optional(), mustNot: z.array(rule).optional() }),
  z.object({ t: z.literal('tool'), tool: z.string(), props: z.record(z.string(), z.unknown()).optional(), task: L }),
]);
const lesson = z.object({ v: z.literal(1), steps: z.array(card).min(4).max(14) });

const files: string[] = existsSync('lessons') ? readdirSync('lessons').flatMap((s) => readdirSync(join('lessons', s)).filter((f) => f.endsWith('.json')).map((f) => join('lessons', s, f))) : [];
const TOOLS = readFileSync('src/data/tools.ts', 'utf8');

describe('lesson files', () => {
  for (const f of files) {
    it(f, async () => {
      const [, subject, file] = f.split(/[\\/]/);
      const slug = file!.replace(/\.json$/, '');
      expect(existsSync(`content/uk/${subject}/${slug}.mdx`), 'topic exists').toBe(true);
      const data = lesson.parse(JSON.parse(readFileSync(f, 'utf8')));
      const checks = data.steps.filter((c) => 'id' in c);
      expect(checks.length, '≥ 3 checks').toBeGreaterThanOrEqual(3);
      const ids = checks.map((c) => (c as { id: string }).id);
      expect(new Set(ids).size, 'unique ids').toBe(ids.length);
      for (const c of data.steps) {
        if (c.t === 'choice') {
          expect(c.options.uk.length).toBe(c.options.en.length);
          expect(c.answer).toBeLessThan(c.options.uk.length);
          expect(new Set(c.options.uk).size, `${c.id} distinct options`).toBe(c.options.uk.length);
        }
        if (c.t === 'gap') for (const l of ['uk', 'en'] as const) expect(c.q[l].split('___').length - 1, `${c.id} one gap (${l})`).toBe(1);
        if (c.t === 'order') { expect(c.items.uk.length).toBe(c.items.en.length); expect(c.items.uk.length).toBeGreaterThanOrEqual(3); }
        if (c.t === 'tool') expect(TOOLS.includes(`id: '${c.tool}'`), `tool ${c.tool} exists`).toBe(true);
        if (c.t === 'code') {
          expect(checkRules(c, c.solution, 'uk'), `${c.id} rules`).toBeNull();
          const sol = await compileC(runClang as never, c.solution);
          expect(sol.ok, sol.diagnostics).toBe(true);
          for (const tc of c.tests) {
            const o = await runWasm(sol.wasm!, { stdin: tc.in });
            expect(normalize(o.stdout), `${c.id} input ${JSON.stringify(tc.in)}`).toBe(normalize(tc.out));
          }
          const st = await compileC(runClang as never, c.starter);
          expect(st.ok, `${c.id} starter: ${st.diagnostics}`).toBe(true);
        }
      }
    });
  }
});
