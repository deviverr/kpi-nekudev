import { describe, it, expect } from 'vitest';
import { runClang } from '@yowasp/clang';
import { compileC } from '../../src/tools/c/compile-core';
import { runWasm, normalize } from '../../src/tools/c/run-core';
import { EXERCISES } from '../../src/data/exercises';
import { checkRules } from '../../src/lib/exercise-rules';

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
      expect(checkRules(ex, ex.solution, 'uk'), 'solution satisfies rules').toBeNull();
      for (const l of ['uk', 'en'] as const) {
        expect(ex.hints[l].length).toBeGreaterThan(0);
        for (const h of ex.hints[l]) expect(ex.solution.replace(/\s+/g, '')).not.toContain(h.replace(/[`\s]+/g, '').slice(0, 40).length > 30 ? h.replace(/[`\s]+/g, '') : '\u0000');
      }
      const st = await compileC(runClang as never, ex.starter);
      expect(st.ok, st.diagnostics).toBe(true);
    });
  }
});

describe('exercise rules', () => {
  it('swap without pointers is rejected, bubble with qsort is rejected', () => {
    const swap = EXERCISES.find((e) => e.id === 'swap')!;
    expect(checkRules(swap, 'int main(void){int x,y;scanf("%d %d",&x,&y);printf("%d %d",y,x);}', 'uk')).toMatch(/swap/);
    const bubble = EXERCISES.find((e) => e.id === 'bubble-sort')!;
    expect(checkRules(bubble, 'qsort(a, n, sizeof a[0], cmp);', 'en')).toMatch(/qsort/);
    expect(checkRules(bubble, '// qsort( in a comment is fine\nint main(void){}', 'en')).toBeNull();
  });
});
