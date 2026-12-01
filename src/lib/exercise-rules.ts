import type { Exercise } from '../data/exercises';
import type { Lang } from '../data/subjects';

/** Remove comments and string/char literals so rules look only at code. */
export const stripC = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/.*$/gm, ' ').replace(/"(?:[^"\\\n]|\\.)*"/g, '""').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");

/** Returns the first violated rule message, or null when the source satisfies the exercise's structural rules. */
export function checkRules(ex: Pick<Exercise, 'must' | 'mustNot'>, src: string, lang: Lang): string | null {
  const code = stripC(src);
  for (const r of ex.must ?? []) if (!new RegExp(r.re).test(code)) return r.msg[lang];
  for (const r of ex.mustNot ?? []) if (new RegExp(r.re).test(code)) return r.msg[lang];
  return null;
}
