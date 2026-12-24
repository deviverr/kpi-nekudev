import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { runClang } from '@yowasp/clang';
import { lessonSchema, isCheck, type Card } from '../../src/lib/lesson/schema';
import { compileC } from '../../src/tools/c/compile-core';
import { runWasm, normalize } from '../../src/tools/c/run-core';
import { checkRules } from '../../src/lib/exercise-rules';

const ROOT = 'lessons';
const files = readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory())
  .flatMap((d) => readdirSync(join(ROOT, d.name)).filter((f) => f.endsWith('.json')).map((f) => join(ROOT, d.name, f)));

describe('lesson files', () => {
  it('exist', () => expect(files.length).toBeGreaterThan(0));
  for (const file of files) {
    describe(file, () => {
      const raw = JSON.parse(readFileSync(file, 'utf8'));
      const parsed = lessonSchema.safeParse(raw);
      it('matches lessonSchema', () => expect(parsed.success, parsed.success ? '' : JSON.stringify(parsed.error.issues, null, 1)).toBe(true));
      if (!parsed.success) return;
      const steps: Card[] = parsed.data.steps;
      const [, subject, name] = file.split(/[\\/]/);
      it('has a topic page', () => expect(existsSync(`content/uk/${subject}/${name!.replace(/\.json$/, '.mdx')}`)).toBe(true));
      it('4–14 steps, ≥ 3 checks, unique ids', () => {
        expect(steps.length).toBeGreaterThanOrEqual(4);
        expect(steps.length).toBeLessThanOrEqual(14);
        const ids = steps.filter(isCheck).map((c) => c.id);
        expect(ids.length).toBeGreaterThanOrEqual(3);
        expect(new Set(ids).size).toBe(ids.length);
      });
      it('cards are consistent in both languages', () => {
        for (const c of steps) {
          const tag = 'id' in c ? c.id : c.t;
          if (c.t === 'choice') {
            expect(c.options.uk.length, tag).toBe(c.options.en.length);
            expect(c.answer, tag).toBeLessThan(c.options.uk.length);
            expect(c.answer, tag).toBeLessThan(c.options.en.length);
            expect(c.options.uk.length, `${tag}: keys 1–4`).toBeLessThanOrEqual(4);
            expect(new Set(c.options.uk).size, `${tag}: distinct options`).toBe(c.options.uk.length);
          }
          if (c.t === 'gap') {
            for (const l of ['uk', 'en'] as const) expect(c.answers[l].length, tag).toBeGreaterThanOrEqual(1);
            for (const l of ['uk', 'en'] as const) expect(c.q[l].split('___').length - 1, `${tag} ${l}`).toBe(1);
          }
          if (c.t === 'order') {
            expect(c.items.uk.length, tag).toBe(c.items.en.length);
            expect(c.items.uk.length, tag).toBeGreaterThanOrEqual(2);
          }
          if (c.t === 'code' && c.hints) expect(c.hints.uk.length, tag).toBe(c.hints.en.length);
        }
      });
      for (const c of steps) {
        if (c.t !== 'code') continue;
        it(`code ${c.id}: solution passes the tests, starter compiles, rules hold`, async () => {
          const sol = await compileC(runClang as never, c.solution);
          expect(sol.ok, sol.diagnostics).toBe(true);
          expect(sol.diagnostics).not.toMatch(/warning|error/);
          for (const tc of c.tests) {
            const o = await runWasm(sol.wasm!, { stdin: tc.in });
            expect(normalize(o.stdout), `input ${JSON.stringify(tc.in)}`).toBe(normalize(tc.out));
          }
          expect(checkRules({ must: c.must, mustNot: c.mustNot }, c.solution, 'uk')).toBeNull();
          const st = await compileC(runClang as never, c.starter);
          expect(st.ok, st.diagnostics).toBe(true);
        });
      }
    });
  }
});
