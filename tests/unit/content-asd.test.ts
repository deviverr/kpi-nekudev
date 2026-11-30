/**
 * Numeric claims in content/{uk,en}/asd/*.mdx, checked against independent computations
 * and the site's own logic modules (src/tools/asd/*, src/tools/kdm/graph.ts).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { steps, replay } from '../../src/tools/asd/sort';
import { initial, apply, bstKeys, hashOf, type State, type BstS, type HeapS, type HashS, type StructId } from '../../src/tools/asd/structs';
import { bfs, dfs, dijkstra, prim, kruskal, degrees, parseEdgeList } from '../../src/tools/kdm/graph';

const G = (text: string) => parseEdgeList(text, false).g;
const read = (lang: string, slug: string) => readFileSync(`content/${lang}/asd/${slug}.mdx`, 'utf8');
function build(id: StructId, values: number[], m = 7): State {
  let s = initial(id, m);
  for (const v of values) s = apply(id, s, 'insert', v).state;
  return s;
}

describe('complexity', () => {
  const pairs = (n: number) => { let c = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) c++; return c; };
  const halvings = (n: number) => { let c = 0; for (let i = 1; i < n; i *= 2) c++; return c; };
  it('pair count n(n-1)/2', () => {
    expect([10, 100, 1000].map(pairs)).toEqual([45, 4950, 499500]);
    expect(pairs(1000)).toBe((1000 * 999) / 2);
    expect([10, 100, 1000].map(halvings)).toEqual([4, 7, 10]);
  });
  it('growth table', () => {
    const lg = Math.log2;
    expect(lg(10)).toBeCloseTo(3.32, 2);
    expect(Math.round(lg(1000))).toBe(10);
    expect(Math.round(lg(1e6))).toBe(20);
    expect(Math.round(10 * lg(10))).toBe(33);
    expect(1000 * lg(1000)).toBeGreaterThan(9900); // ≈ 10^4
    expect(1000 * lg(1000)).toBeLessThan(10000);
    expect(1e6 * lg(1e6) / 1e7).toBeCloseTo(2, 1); // ≈ 2·10^7
    expect(2 ** 10).toBe(1024);
    expect(Math.floor(1000 * Math.log10(2))).toBe(301); // 2^1000 ≈ 10^301
  });
  it('linear search average (n+1)/2 ≈ n/2', () => {
    const n = 10; let total = 0;
    for (let pos = 1; pos <= n; pos++) total += pos;
    expect(total / n).toBe((n + 1) / 2);
  });
});

describe('recursion', () => {
  it('factorial, fib calls, fast power calls', () => {
    const fact = (n: number): number => (n <= 1 ? 1 : n * fact(n - 1));
    expect(fact(4)).toBe(24);
    expect(fact(10)).toBe(3628800);
    expect(fact(13)).toBeGreaterThan(2 ** 31 - 1);
    expect(fact(12)).toBeLessThan(2 ** 31 - 1);
    expect(BigInt(fact(20))).toBeLessThan(2n ** 63n - 1n);
    let f21 = 1n; for (let i = 2n; i <= 21n; i++) f21 *= i;
    expect(f21).toBeGreaterThan(2n ** 63n - 1n);
    let calls = 0;
    const fib = (n: number): number => { calls++; return n < 2 ? n : fib(n - 1) + fib(n - 2); };
    expect(fib(20)).toBe(6765); expect(calls).toBe(21891);
    calls = 0; fib(30); expect(calls).toBe(2692537);
    let pc = 0;
    const pw = (x: number, n: number): number => { pc++; if (n === 0) return 1; const h = pw(x, Math.floor(n / 2)); return n % 2 ? h * h * x : h * h; };
    expect(pw(2, 10)).toBe(1024); expect(pc).toBe(5);
  });
});

describe('array techniques', () => {
  it('prefix sums and patterns', () => {
    const a = [3, 1, 4, 1, 5];
    const p = [0]; a.forEach((x, i) => p.push(p[i]! + x));
    expect(p).toEqual([0, 3, 4, 8, 9, 14]);
    expect(p[4]! - p[1]!).toBe(6);
    const s = [1, 2, 4, 5, 7, 11]; let lo = 0, hi = 5, checks = 0;
    for (;;) { checks++; const t = s[lo]! + s[hi]!; if (t === 9) break; if (t < 9) lo++; else hi--; }
    expect([s[lo], s[hi], checks]).toEqual([2, 7, 3]);
    expect((6 * 5) / 2).toBe(15);
    const r = [17, 18, 5, 4, 6, 1]; let best = -1;
    for (let i = r.length - 1; i >= 0; i--) { const c = r[i]!; r[i] = best; best = Math.max(best, c); }
    expect(r).toEqual([18, 6, 6, 6, 1, -1]);
  });
});

describe('matrix techniques', () => {
  it('row/column sums, index conversion, spiral, snake', () => {
    const R = 3, C = 4, m = Array.from({ length: R }, (_, r) => Array.from({ length: C }, (_, c) => r * C + c + 1));
    expect(m.map((row) => row.reduce((x, y) => x + y))).toEqual([10, 26, 42]);
    expect([0, 1, 2, 3].map((c) => m.reduce((s, row) => s + row[c]!, 0))).toEqual([15, 18, 21, 24]);
    expect(m[2]![1]).toBe(10);
    expect(2 * C + 1).toBe(9);
    expect(m.flat()[9]).toBe(10);
    expect([Math.floor(9 / C), 9 % C]).toEqual([2, 1]);
    const sp: number[] = []; let top = 0, bottom = R - 1, left = 0, right = C - 1;
    while (top <= bottom && left <= right) {
      for (let c = left; c <= right; c++) sp.push(m[top]![c]!); top++;
      for (let r = top; r <= bottom; r++) sp.push(m[r]![right]!); right--;
      if (top <= bottom) { for (let c = right; c >= left; c--) sp.push(m[bottom]![c]!); bottom--; }
      if (left <= right) { for (let r = bottom; r >= top; r--) sp.push(m[r]![left]!); left++; }
    }
    expect(sp).toEqual([1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7]);
  });
});

describe('simple sorts', () => {
  it('bubble passes on 5 1 4 2 8 (with early exit)', () => {
    const a = [5, 1, 4, 2, 8]; const passes: { swaps: string[]; after: number[] }[] = [];
    for (let i = 0; i < a.length - 1; i++) {
      const sw: string[] = [];
      for (let j = 0; j < a.length - 1 - i; j++) if (a[j]! > a[j + 1]!) { sw.push(`${a[j]}${a[j + 1]}`); [a[j], a[j + 1]] = [a[j + 1]!, a[j]!]; }
      passes.push({ swaps: sw, after: [...a] });
      if (!sw.length) break;
    }
    expect(passes).toEqual([
      { swaps: ['51', '54', '52'], after: [1, 4, 2, 5, 8] },
      { swaps: ['42'], after: [1, 2, 4, 5, 8] },
      { swaps: [], after: [1, 2, 4, 5, 8] },
    ]);
  });
  it('the visualizer sorts the preset arrays', () => {
    for (const [algo, input] of [['bubble', [5, 1, 4, 2, 8]], ['quick', [5, 2, 4, 7, 1, 3, 2, 6]], ['counting', [4, 2, 2, 8, 3, 3, 1]]] as const) {
      const fr = replay([...input], steps(algo, [...input]));
      expect(fr.at(-1)!.a).toEqual([...input].sort((x, y) => x - y));
    }
  });
  it('selection sort is unstable on 2a 2b 1', () => {
    const a = [{ k: 2, t: 'a' }, { k: 2, t: 'b' }, { k: 1, t: '' }];
    for (let i = 0; i < a.length - 1; i++) {
      let mi = i; for (let j = i + 1; j < a.length; j++) if (a[j]!.k < a[mi]!.k) mi = j;
      [a[i], a[mi]] = [a[mi]!, a[i]!];
    }
    expect(a.map((x) => `${x.k}${x.t}`)).toEqual(['1', '2b', '2a']);
  });
});

describe('fast sorts', () => {
  it('merge sort levels of 5 2 4 7 1 3 2 6', () => {
    const merge = (x: number[], y: number[]) => [...x, ...y].sort((p, q) => p - q);
    expect(merge([5], [2])).toEqual([2, 5]);
    expect(merge([2, 5], [4, 7])).toEqual([2, 4, 5, 7]);
    expect(merge([1, 3], [2, 6])).toEqual([1, 2, 3, 6]);
    expect(merge([2, 4, 5, 7], [1, 2, 3, 6])).toEqual([1, 2, 2, 3, 4, 5, 6, 7]);
    expect(Math.log2(8)).toBe(3);
  });
});

describe('counting sort', () => {
  it('counts, prefix sums and stable placement', () => {
    const a = [4, 2, 2, 8, 3, 3, 1];
    const count = new Array(9).fill(0); for (const x of a) count[x]++;
    expect(count.slice(1)).toEqual([1, 2, 2, 1, 0, 0, 0, 1]);
    for (let v = 1; v <= 8; v++) count[v] += count[v - 1];
    expect(count.slice(1)).toEqual([1, 3, 5, 6, 6, 6, 6, 7]);
    const out: number[] = []; const where: number[] = [];
    for (let i = a.length - 1; i >= 0; i--) { const p = --count[a[i]!]; out[p] = a[i]!; where[i] = p; }
    expect(out).toEqual([1, 2, 2, 3, 3, 4, 8]);
    expect([where[2], where[1]]).toEqual([2, 1]);
  });
});

describe('searching', () => {
  const trace = (a: number[], x: number) => {
    let lo = 0, hi = a.length - 1; const t: number[] = [];
    while (lo <= hi) { const mid = lo + Math.floor((hi - lo) / 2); t.push(mid); if (a[mid] === x) return { t, res: mid }; if (a[mid]! < x) lo = mid + 1; else hi = mid - 1; }
    return { t, res: -1 };
  };
  const lower = (a: number[], x: number) => { let lo = 0, hi = a.length; while (lo < hi) { const m = lo + Math.floor((hi - lo) / 2); if (a[m]! < x) lo = m + 1; else hi = m; } return lo; };
  it('binary search traces', () => {
    const a = [1, 3, 5, 7, 9, 11, 13];
    expect(trace(a, 11)).toEqual({ t: [3, 5], res: 5 });
    expect(trace(a, 4)).toEqual({ t: [3, 1, 2], res: -1 });
    expect(Math.floor(Math.log2(1e6)) + 1).toBe(20);
  });
  it('worst case of binary search is floor(log2 n) + 1 comparisons', () => {
    for (const n of [1, 2, 7, 8, 100, 1000]) {
      const a = Array.from({ length: n }, (_, i) => 2 * i);
      let worst = 0; for (let x = -1; x <= 2 * n; x++) worst = Math.max(worst, trace(a, x).t.length);
      expect(worst).toBe(Math.floor(Math.log2(n)) + 1);
    }
  });
  it('lower bound', () => {
    const a = [1, 3, 3, 3, 7];
    expect([lower(a, 3), lower(a, 4), lower(a, 8)]).toEqual([1, 4, 5]);
  });
});

describe('BST', () => {
  const s = build('bst', [50, 30, 70, 20, 40, 60, 80]) as BstS;
  it('traversals', () => {
    expect(bstKeys(s, 'in')).toEqual([20, 30, 40, 50, 60, 70, 80]);
    expect(bstKeys(s, 'pre')).toEqual([50, 30, 20, 40, 70, 60, 80]);
    expect(bstKeys(s, 'post')).toEqual([20, 40, 30, 60, 80, 70, 50]);
  });
  it('heights: balanced 2, sorted chain 6', () => {
    const h = (t: BstS, id: number | null): number => (id === null ? -1 : 1 + Math.max(h(t, t.n[id]!.left), h(t, t.n[id]!.right)));
    expect(h(s, s.root)).toBe(2);
    const chain = build('bst', [1, 2, 3, 4, 5, 6, 7]) as BstS;
    expect(h(chain, chain.root)).toBe(6);
  });
});

describe('heap', () => {
  it('inserts 5 3 8 1 4 and extract_min', () => {
    const snaps: number[][] = []; let s = initial('heap');
    for (const v of [5, 3, 8, 1, 4]) { s = apply('heap', s, 'insert', v).state; snaps.push([...(s as HeapS).data]); }
    expect(snaps).toEqual([[5], [3, 5], [3, 5, 8], [1, 3, 8, 5], [1, 3, 8, 5, 4]]);
    const r = apply('heap', s, 'extract');
    expect((r.state as HeapS).data).toEqual([3, 4, 8, 5]);
    expect(r.res).toContain('1');
  });
});

describe('hash table', () => {
  it('buckets with m = 7, head insertion', () => {
    const keys = [10, 22, 31, 4, 15, 28];
    expect(keys.map((k) => hashOf(k, 7))).toEqual([3, 1, 3, 4, 1, 0]);
    const s = build('hash', keys, 7) as HashS;
    expect(s.table.map((ch) => ch.map((n) => n.key))).toEqual([[28], [15, 22], [], [31, 10], [4], [], []]);
    expect(hashOf(17, 7)).toBe(3);
    expect(hashOf(-3, 7)).toBe(4);
    expect(6 / 7).toBeCloseTo(0.86, 2);
  });
});

describe('graphs', () => {
  it('degrees of the small example and memory estimate', () => {
    const g = G('1 2\n1 3\n2 3\n3 4');
    const d = degrees(g);
    expect([1, 2, 3, 4].map((v) => d[v]!.deg)).toEqual([2, 2, 3, 1]);
    expect([1, 2, 3, 4].reduce((s, v) => s + d[v]!.deg, 0)).toBe(2 * g.edges.length);
    expect((1e4) ** 2).toBe(1e8);
    expect(((1e4) ** 2 * 4) / 1e6).toBe(400); // MB for int
    expect(1e4 + 2 * 3e4).toBe(7e4);
  });
  it('BFS and DFS on the traversal example', () => {
    const g = G('1 2\n1 3\n2 4\n2 5\n3 6\n3 7\n5 8\n6 8');
    const r = bfs(g, 1);
    expect(r.order).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((v) => r.level![v])).toEqual([0, 1, 1, 2, 2, 2, 2, 3]);
    expect(dfs(g, 1).order).toEqual([1, 2, 4, 5, 8, 6, 3, 7]);
  });
});

describe('Dijkstra worked example', () => {
  it('distances, order and path', () => {
    const g = G('1 2 7\n1 3 9\n1 6 14\n2 3 10\n2 4 15\n3 4 11\n3 6 2\n4 5 6\n5 6 9');
    const r = dijkstra(g, 1);
    expect(r.dist).toEqual({ 1: 0, 2: 7, 3: 9, 4: 20, 5: 20, 6: 11 });
    expect(r.table!.rows.map((x) => x.cells.at(-1))).toEqual(['1', '2', '3', '6', '4', '5']);
    expect(r.summary.map((m) => m.en)).toContain('5: 1 → 3 → 6 → 5 (20)');
  });
  it('the table rows in the topic', () => {
    // independent O(V^2) run that records d after each step
    const n = 6, w: number[][] = Array.from({ length: n + 1 }, () => new Array(n + 1).fill(0));
    for (const [u, v, x] of [[1, 2, 7], [1, 3, 9], [1, 6, 14], [2, 3, 10], [2, 4, 15], [3, 4, 11], [3, 6, 2], [4, 5, 6], [5, 6, 9]]) w[u!]![v!] = w[v!]![u!] = x!;
    const d = new Array(n + 1).fill(Infinity), done = new Array(n + 1).fill(false); d[1] = 0;
    const rows: string[] = [];
    for (let it = 0; it < n; it++) {
      let u = -1; for (let v = 1; v <= n; v++) if (!done[v] && d[v] !== Infinity && (u === -1 || d[v] < d[u])) u = v;
      done[u] = true;
      for (let v = 1; v <= n; v++) if (w[u]![v]! > 0 && d[u] + w[u]![v]! < d[v]) d[v] = d[u] + w[u]![v]!;
      rows.push(`${u}:${d.slice(1).map((x) => (x === Infinity ? '∞' : x)).join(',')}`);
    }
    expect(rows).toEqual([
      '1:0,7,9,∞,∞,14', '2:0,7,9,22,∞,14', '3:0,7,9,20,∞,11', '6:0,7,9,20,20,11', '4:0,7,9,20,20,11', '5:0,7,9,20,20,11',
    ]);
  });
});

describe('MST worked example', () => {
  const g = G('1 2 4\n1 3 1\n2 3 2\n2 4 5\n3 4 8\n3 5 6\n4 5 3\n4 6 7\n5 6 9');
  const name = (e: number) => `${g.edges[e]!.u}-${g.edges[e]!.v}`;
  it('Kruskal: weight 18 and edges in order', () => {
    const k = kruskal(g);
    expect(k.mstWeight).toBe(18);
    expect(k.mstEdges!.map(name)).toEqual(['1-3', '2-3', '4-5', '2-4', '4-6']);
  });
  it('Prim from 1: same weight, its own order', () => {
    const p = prim(g, 1);
    expect(p.mstWeight).toBe(18);
    expect(p.mstEdges!.map(name)).toEqual(['1-3', '2-3', '2-4', '4-5', '4-6']);
  });
});

describe('topic files', () => {
  const slugs = ['complexity', 'recursion', 'array-techniques', 'matrix-techniques', 'sorting', 'fast-sorting', 'counting-sort', 'searching', 'stack', 'queue', 'linked-list', 'bst', 'heap', 'hash-table', 'graphs', 'graph-traversal', 'shortest-paths', 'mst'];
  it('every topic exists in both languages with the same order', () => {
    slugs.forEach((s, i) => {
      for (const lang of ['uk', 'en']) expect(read(lang, s)).toMatch(new RegExp(`\\norder: ${i + 1}\\n`));
    });
  });
});
