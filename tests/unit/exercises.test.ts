import { describe, it, expect } from 'vitest';
import { runClang } from '@yowasp/clang';
import { compileC } from '../../src/tools/c/compile-core';
import { runWasm, normalize } from '../../src/tools/c/run-core';
import { EXERCISES } from '../../src/data/exercises';
import { checkRules } from '../../src/lib/exercise-rules';
import { existsSync } from 'node:fs';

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
        expect(ex.hints[l].length, 'at least 2 graded hints').toBeGreaterThanOrEqual(2);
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

describe('exercise set', () => {
  const NEW = ['ptr-sum', 'minmax-out', 'ptr-strlen', 'second-max', 'count-occ', 'matrix-transpose', 'palindrome', 'brackets', 'circular-queue', 'list-reverse', 'bst-inorder', 'k-smallest-heap', 'counting-sort-stable', 'merge-sort', 'quick-sort', 'bfs-shortest', 'dijkstra-small', 'mst-weight', 'pair-sum', 'prefix-queries', 'hash-distinct', 'digit-sum', 'divisors', 'is-prime', 'gcd-func', 'binary-search'];
  it('new exercises exist with ≥4 tests, ≥2 hidden, both languages', () => {
    for (const id of NEW) {
      const ex = EXERCISES.find((e) => e.id === id)!;
      expect(ex, id).toBeDefined();
      expect(ex.tests.length, id).toBeGreaterThanOrEqual(4);
      expect(ex.tests.length - ex.sample, id).toBeGreaterThanOrEqual(2);
      for (const l of ['uk', 'en'] as const) expect(ex.title[l] && ex.task[l], id).toBeTruthy();
    }
  });
  it('every exercise belongs to an existing topic', () => {
    for (const ex of EXERCISES) expect(existsSync(`content/uk/${ex.subject}/${ex.topic}.mdx`), `${ex.id} → ${ex.topic}`).toBe(true);
  });
  it('expected outputs fit the runner output limit (256 KB)', () => {
    for (const ex of EXERCISES) for (const tc of ex.tests) expect(tc.out.length, ex.id).toBeLessThan(250 * 1024);
  });
  it('complexity-sensitive exercises have a large hidden test', () => {
    const big = (id: string) => Math.max(...EXERCISES.find((e) => e.id === id)!.tests.map((t) => t.in.split(/\s+/).length));
    for (const id of ['binary-search', 'hash-distinct', 'k-smallest-heap', 'counting-sort-stable', 'merge-sort', 'quick-sort', 'pair-sum', 'prefix-queries']) expect(big(id), id).toBeGreaterThan(40000);
    expect(big('bfs-shortest')).toBeGreaterThan(20000);
  });
  it('statements and hints have no raw LaTeX', () => {
    for (const ex of EXERCISES) for (const l of ['uk', 'en'] as const) for (const t of [ex.task[l], ...ex.hints[l]]) expect(t, ex.id).not.toMatch(/\$[^$]+\$/);
  });
});

describe('rules reject the shortcut each exercise forbids', () => {
  const rule = (id: string, src: string) => checkRules(EXERCISES.find((e) => e.id === id)!, src, 'en');
  it('function exercises keep their function', () => {
    expect(rule('is-prime', 'int main(void){ int n; scanf("%d", &n); puts("yes"); }')).toMatch(/is_prime/);
    expect(rule('gcd-func', 'int main(void){ int a, b; scanf("%d %d", &a, &b); }')).toMatch(/gcd/);
  });
  it('binary search: statement asks for the first occurrence and a duplicate test exists', () => {
    const ex = EXERCISES.find((e) => e.id === 'binary-search')!;
    expect(ex.task.uk).toMatch(/першої/);
    expect(ex.task.en).toMatch(/first/);
    expect(ex.tests.some((t) => t.in.startsWith('7\n1 2 2 2 2 2 3'))).toBe(true);
  });
  it('pointer exercises', () => {
    expect(rule('ptr-sum', 'long long sum(const int *a, int n) {\n long long s = 0; for (int i = 0; i < n; i++) s += a[i]; return s; }')).toMatch(/\[\]/);
    expect(rule('ptr-sum', 'long long sum(const int *a, int n) { long long s = 0; while (n--) s += *a++; return s; }')).toBeNull();
    expect(rule('ptr-strlen', 'size_t my_strlen(const char *s) { return strlen(s); }')).toMatch(/strlen/);
    expect(rule('ptr-strlen', 'size_t my_strlen(const char *s) { size_t n = 0; while (s[n]) n++; return n; }')).toMatch(/\[\]/);
    expect(rule('minmax-out', 'int main(void){ int a[3]; int lo = a[0]; printf("%d", lo); }')).toMatch(/minmax/);
  });
  it('sorting exercises', () => {
    for (const id of ['merge-sort', 'quick-sort', 'k-smallest-heap', 'counting-sort-stable']) expect(rule(id, 'qsort(a, n, sizeof a[0], cmp);'), id).not.toBeNull();
    expect(rule('merge-sort', 'void merge(int*a){}\nvoid merge_sort(int *a, int l, int r) { for (int i = l; i < r; i++) for (int j = i; j < r; j++) ; merge(a); }\nint main(void){ merge_sort(a, 0, n); }')).toMatch(/[Rr]ecursion/);
    expect(rule('counting-sort-stable', 'for (int i = 1; i < n; i++) for (int j = i; j > 0 && k[j - 1] > k[j]; j--) swap(j);')).toMatch(/cnt/);
  });
  it('structure and graph exercises', () => {
    expect(rule('list-reverse', 'struct Node { int v; struct Node *next; };\nstruct Node *reverse(struct Node *h) { return h; }\nint main(void){ int a[100]; malloc(1); free(0); }')).toMatch(/arrays/);
    expect(rule('brackets', 'int main(void){ int open = 0, c; while ((c = getchar()) != EOF) if (c == 40) open++; else if (c == 41) open = open - 1; }')).toMatch(/stack/);
    expect(rule('bfs-shortest', 'static int g[1001][1001]; int q[10]; int main(void){ q[t++] = s; u = q[h++]; }')).toMatch(/two-dimensional/);
    expect(rule('dijkstra-small', 'int done[9]; int main(void){ if (!done[v] && d[v] < d[u]) u = v; for (k = 1; k <= n; k++) for (i = 1; i <= n; i++) for (j = 1; j <= n; j++) d[i][j] = 0; }')).toMatch(/Floyd/);
    expect(rule('dijkstra-small', 'int done[101]; int main(void){ for (int p = 0; p < 2; p++) for (int u = 1; u <= n; u++) { if (!done[u] && d[u] < INF) for (int v = 1; v <= n; v++) if (w[u][v] && d[u] + w[u][v] < d[v]) d[v] = d[u] + w[u][v]; } }')).toMatch(/smallest distance/);
    expect(rule('dijkstra-small', 'int used[101]; int main(void){ for (int i = 1; i <= n; i++) if (!used[i] && (v == -1 || dist[i] < dist[v])) v = i; }')).toBeNull();
    expect(rule('dijkstra-small', 'int vis[101]; int main(void){ for (int i = 1; i <= n; i++) if (d[i] < best && !vis[i]) { best = d[i]; u = i; } }')).toBeNull();
    expect(rule('prefix-queries', 'int main(void){ long long s = 0; for (int i = l; i <= r; i++) s += a[i]; }')).toMatch(/prefix/);
    expect(rule('pair-sum', 'int main(void){ for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) if (a[i] + a[j] == x) c++; }')).toMatch(/two pointers/);
    expect(rule('hash-distinct', 'int main(void){ for (int i = 0; i < n; i++) { int seen = a[i] % 1; for (int j = 0; j < i; j++) if (a[j] == a[i]) seen = 1; d += !seen; } }')).toMatch(/hash table/);
    expect(rule('circular-queue', 'int main(void){ for (int i = 0; i + 1 < size; i++) buf[i] = buf[i + 1]; }')).toMatch(/wrap/);
  });
});
