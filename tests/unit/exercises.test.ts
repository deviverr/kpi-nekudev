import { describe, it, expect } from 'vitest';
import { runClang } from '@yowasp/clang';
import { compileC } from '../../src/tools/c/compile-core';
import { runWasm, normalize } from '../../src/tools/c/run-core';
import { EXERCISES } from '../../src/data/exercises';

describe('exercises', () => {
  it('ids are unique', () => {
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length);
  });
  for (const ex of EXERCISES) {
    it(`${ex.id}: solution passes every test, starter compiles`, async () => {
      const sol = await compileC(runClang as never, ex.solution);
      expect(sol.diagnostics).not.toMatch(/warning|error/);
      for (const tc of ex.tests) {
        const o = await runWasm(sol.wasm!, { stdin: tc.in });
        expect(normalize(o.stdout), `input ${JSON.stringify(tc.in)}`).toBe(normalize(tc.out));
      }
      const st = await compileC(runClang as never, ex.starter);
      expect(st.ok, st.diagnostics).toBe(true);
    });
  }
});
