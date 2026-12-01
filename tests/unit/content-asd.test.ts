/**
 * Numeric claims in content/{uk,en}/asd/*.mdx, checked against independent computations
 * and the site's own logic modules (src/tools/asd/*, src/tools/kdm/graph.ts).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { EXERCISES } from '../../src/data/exercises';
import { deckById } from '../../src/tools/cards/decks';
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
  const slugs = ['complexity', 'recursion', 'array-techniques', 'matrix-techniques', 'sorting', 'fast-sorting', 'counting-sort', 'searching', 'stack', 'queue', 'linked-list', 'bst', 'heap', 'hash-table', 'graphs', 'graph-traversal', 'shortest-paths', 'mst', 'topological-sort', 'bellman-ford-floyd', 'balanced-trees', 'open-addressing', 'greedy-dp', 'string-search', 'recurrences'];
  it('every topic exists in both languages with the same order', () => {
    slugs.forEach((s, i) => {
      for (const lang of ['uk', 'en']) expect(read(lang, s)).toMatch(new RegExp(`\\norder: ${i + 1}\\n`));
    });
  });
});

describe('practice links', () => {
  it('every <Practice> id in ASD topics exists, both languages link the same ids', () => {
    const slugs = ['stack', 'queue', 'linked-list', 'bst', 'heap', 'counting-sort', 'fast-sorting', 'graph-traversal', 'shortest-paths', 'mst', 'array-techniques', 'searching', 'sorting', 'hash-table'];
    for (const slug of slugs) {
      const ids = (lang: string) => [...read(lang, slug).matchAll(/<Practice ids=\{\[([^\]]*)\]\}/g)].flatMap((m) => m[1]!.split(',').map((x) => x.trim().replace(/'/g, '')));
      expect(ids('uk').length, slug).toBeGreaterThan(0);
      expect(ids('en'), slug).toEqual(ids('uk'));
      for (const id of ids('uk')) expect(EXERCISES.some((e) => e.id === id), `${slug}: ${id}`).toBe(true);
    }
  });
});

describe('topological sort', () => {
  const n = 6, edges = [[1, 2], [1, 3], [2, 4], [3, 4], [4, 5], [6, 3]];
  const kahn = (es: number[][]) => {
    const indeg = new Array(n + 1).fill(0); for (const [, v] of es) indeg[v!]++;
    const deg = [...indeg], q: number[] = [], order: number[] = [], trace: string[] = [];
    for (let v = 1; v <= n; v++) if (deg[v] === 0) q.push(v);
    while (q.length) {
      trace.push(q.join(','));
      const u = q.shift()!; order.push(u);
      for (let v = 1; v <= n; v++) if (es.some(([a, b]) => a === u && b === v) && --deg[v] === 0) q.push(v);
    }
    return { indeg, order, trace };
  };
  it('Kahn table, DFS order, cycle', () => {
    const k = kahn(edges);
    expect(k.indeg.slice(1)).toEqual([0, 1, 2, 2, 1, 0]);
    expect(k.order).toEqual([1, 6, 2, 3, 4, 5]);
    expect(k.trace).toEqual(['1,6', '6,2', '2,3', '3', '4', '5']);
    const seen = new Set<number>(), post: number[] = [];
    const dfs = (u: number) => { seen.add(u); for (let v = 1; v <= n; v++) if (edges.some(([a, b]) => a === u && b === v) && !seen.has(v)) dfs(v); post.push(u); };
    for (let v = 1; v <= n; v++) if (!seen.has(v)) dfs(v);
    expect(post).toEqual([5, 4, 2, 3, 1, 6]);
    const topo = [...post].reverse();
    expect(topo).toEqual([6, 1, 3, 2, 4, 5]);
    for (const [u, v] of edges) expect(topo.indexOf(u!)).toBeLessThan(topo.indexOf(v!));
    expect(kahn([...edges, [5, 1]]).order.length).toBe(1);
  });
});

describe('Bellman–Ford and Floyd–Warshall', () => {
  const E = [[1, 2, 2], [1, 3, 5], [3, 2, -4], [2, 4, 3]];
  const bf = (es: number[][], n: number) => {
    const d = new Array(n + 1).fill(Infinity); d[1] = 0; let rounds = 0;
    for (let r = 1; r <= n; r++) {
      let ch = false;
      for (const [u, v, w] of es) if (d[u!] !== Infinity && d[u!] + w! < d[v!]) { d[v!] = d[u!] + w!; ch = true; }
      rounds = r;
      if (!ch) return { d: d.slice(1), neg: false, rounds };
    }
    return { d: d.slice(1), neg: true, rounds };
  };
  it('rounds, distances, negative cycle', () => {
    expect(bf(E, 4)).toEqual({ d: [0, 1, 5, 4], neg: false, rounds: 2 });
    expect(bf([...E, [4, 3, -2]], 4).neg).toBe(true);
    expect(-4 + 3 - 2).toBe(-3);
  });
  it('Dijkstra gives the wrong d(4) = 5 here', () => {
    // directed graph: simulate the O(V^2) Dijkstra from the shortest-paths topic
    const d = [Infinity, 0, Infinity, Infinity, Infinity], done = [false, false, false, false, false];
    for (let it = 0; it < 4; it++) {
      let u = -1; for (let v = 1; v <= 4; v++) if (!done[v] && d[v]! !== Infinity && (u === -1 || d[v]! < d[u]!)) u = v;
      if (u === -1) break; done[u] = true;
      for (const [a, b, w] of E) if (a === u && !done[b!] && d[u]! + w! < d[b!]!) d[b!] = d[u]! + w!;
    }
    expect(d[4]).toBe(5);
  });
  it('Floyd matrix', () => {
    const f = Array.from({ length: 5 }, (_, i) => Array.from({ length: 5 }, (_, j) => (i === j ? 0 : Infinity)));
    for (const [u, v, w] of E) f[u!]![v!] = w!;
    for (let k = 1; k <= 4; k++) for (let i = 1; i <= 4; i++) for (let j = 1; j <= 4; j++) if (f[i]![k]! + f[k]![j]! < f[i]![j]!) f[i]![j] = f[i]![k]! + f[k]![j]!;
    expect(f.slice(1).map((r) => r.slice(1))).toEqual([[0, 1, 5, 4], [Infinity, 0, Infinity, 3], [Infinity, -4, 0, -1], [Infinity, Infinity, Infinity, 0]]);
    expect(1e4 ** 3).toBe(1e12);
  });
});

describe('balanced trees', () => {
  it('minimal AVL sizes, bounds and the AVL run (height in edges: empty −1, one node 0)', () => {
    const N = [1, 2]; for (let h = 2; h <= 5; h++) N.push(N[h - 1]! + N[h - 2]! + 1);
    expect(N).toEqual([1, 2, 4, 7, 12, 20]);
    const F = [0, 1, 1]; for (let i = 3; i < 12; i++) F.push(F[i - 1]! + F[i - 2]!);
    for (let h = 0; h <= 5; h++) expect(N[h]).toBe(F[h + 3]! - 1);
    // minimal AVL trees are the worst case for the bound h < 1.44·log2(n + 2) − 1
    const M = [1, 2]; for (let h = 2; h <= 150; h++) M.push(M[h - 1]! + M[h - 2]! + 1);
    M.forEach((n, h) => expect(h).toBeLessThan(1.44 * Math.log2(n + 2) - 1));
    type T = { k: number; h: number; l: T | null; r: T | null } | null;
    const H = (t: T) => (t ? t.h : -1), up = (t: NonNullable<T>) => { t.h = 1 + Math.max(H(t.l), H(t.r)); };
    const rr = (y: NonNullable<T>) => { const x = y.l!; y.l = x.r; x.r = y; up(y); up(x); return x; };
    const rl = (x: NonNullable<T>) => { const y = x.r!; x.r = y.l; y.l = x; up(x); up(y); return y; };
    const ins = (t: T, k: number): NonNullable<T> => {
      if (!t) return { k, h: 0, l: null, r: null };
      if (k < t.k) t.l = ins(t.l, k); else t.r = ins(t.r, k);
      up(t); const b = H(t.l) - H(t.r);
      if (b > 1) { if (k > t.l!.k) t.l = rl(t.l!); return rr(t); }
      if (b < -1) { if (k < t.r!.k) t.r = rr(t.r!); return rl(t); }
      return t;
    };
    let root: T = null;
    root = ins(ins(null, 1), 2); expect(H(root.l) - H(root.r)).toBe(-1 - 0);
    root = null; for (let k = 1; k <= 7; k++) root = ins(root, k);
    const pre = (t: T): number[] => (t ? [t.k, ...pre(t.l), ...pre(t.r)] : []);
    expect(pre(root)).toEqual([4, 2, 1, 3, 6, 5, 7]);
    expect(H(root)).toBe(2);
    for (let k = 8; k <= 1000; k++) root = ins(root, k);
    expect(H(root)).toBe(9);
    expect([2 ** 9 - 1, 2 ** 10 - 1]).toEqual([511, 1023]);
    expect(H(root)).toBeLessThan(1.44 * Math.log2(1002) - 1);
    expect(Math.floor(Math.log2(1000))).toBe(9);
  });
  it('heap height is floor(log2 n) edges', () => {
    for (const n of [1, 2, 3, 7, 8, 1000]) { let h = 0; while (2 ** (h + 1) <= n) h++; expect(h).toBe(Math.floor(Math.log2(n))); }
  });
});

describe('open addressing', () => {
  const place = (keys: number[], step: (k: number) => number, m = 7) => {
    const t: (number | null)[] = new Array(m).fill(null);
    for (const k of keys) for (let i = 0; i < m; i++) { const j = (k % m + i * step(k)) % m; if (t[j] === null) { t[j] = k; break; } }
    return t;
  };
  const keys = [10, 22, 31, 4, 15, 28];
  it('linear probing and double hashing tables', () => {
    expect(keys.map((k) => k % 7)).toEqual([3, 1, 3, 4, 1, 0]);
    expect(place(keys, () => 1)).toEqual([28, 22, 15, 10, 31, 4, null]);
    expect(place(keys, (k) => 1 + (k % 5))).toEqual([28, 22, 15, 10, 4, 31, null]);
    expect([1 + (31 % 5), 1 + (15 % 5)]).toEqual([2, 1]);
    expect(17 % 7).toBe(3);
  });
  it('Knuth probe estimates', () => {
    const succ = (a: number) => 0.5 * (1 + 1 / (1 - a)), fail = (a: number) => 0.5 * (1 + 1 / (1 - a) ** 2);
    expect(succ(0.5)).toBeCloseTo(1.5, 10); expect(fail(0.5)).toBeCloseTo(2.5, 10);
    expect(succ(0.9)).toBeCloseTo(5.5, 10); expect(fail(0.9)).toBeCloseTo(50.5, 10);
  });
});

describe('greedy and DP', () => {
  const greedy = (c: number[], x: number) => { let n = 0; for (const v of [...c].sort((a, b) => b - a)) while (x >= v) { x -= v; n++; } return n; };
  const dp = (c: number[], x: number) => { const b = [0]; for (let s = 1; s <= x; s++) b[s] = 1 + Math.min(...c.filter((v) => v <= s).map((v) => b[s - v]!)); return b; };
  it('coins and LIS', () => {
    expect(greedy([1, 5, 10, 25], 63)).toBe(6); expect(dp([1, 5, 10, 25], 63)[63]).toBe(6);
    expect(25 + 25 + 10 + 1 + 1 + 1).toBe(63);
    expect(greedy([1, 3, 4], 6)).toBe(3);
    expect(dp([1, 3, 4], 6)).toEqual([0, 1, 2, 1, 1, 2, 2]);
    const a = [3, 1, 4, 1, 5, 9, 2, 6], len: number[] = [];
    a.forEach((x, i) => { len[i] = 1; for (let j = 0; j < i; j++) if (a[j]! < x) len[i] = Math.max(len[i]!, len[j]! + 1); });
    expect(len).toEqual([1, 1, 2, 1, 3, 4, 2, 4]);
    expect(Math.max(...len)).toBe(4);
  });
});

describe('string search', () => {
  const pf = (p: string) => { const pi = [0]; for (let i = 1, k = 0; i < p.length; i++) { while (k > 0 && p[i] !== p[k]) k = pi[k - 1]!; if (p[i] === p[k]) k++; pi[i] = k; } return pi; };
  it('prefix function, occurrence, mismatch step, comparison counts', () => {
    expect(pf('ABABCABAB')).toEqual([0, 0, 1, 2, 0, 1, 2, 3, 4]);
    const t = 'ABABDABACDABABCABAB', p = 'ABABCABAB';
    expect([t.length, p.length]).toEqual([19, 9]);
    expect(t.indexOf(p)).toBe(10); expect(t.indexOf(p, 11)).toBe(-1);
    expect(t.slice(0, 4)).toBe('ABAB'); expect(t[4]).toBe('D'); expect(pf(p)[3]).toBe(2);
    // the same counting as the C program
    const text = 'a'.repeat(1000), pat = 'aaaaaaaaab';
    let naive = 0;
    for (let i = 0; i + pat.length <= text.length; i++) { let j = 0; while (j < pat.length && (naive++, text[i + j] === pat[j])) j++; }
    expect(naive).toBe(9910); expect(991 * 10).toBe(9910);
    const pi = pf(pat); let kmp = 0;
    for (let i = 0, k = 0; i < text.length; i++) {
      while (k > 0 && (kmp++, text[i] !== pat[k])) k = pi[k - 1]!;
      if ((kmp++, text[i] === pat[k])) k++;
      if (k === pat.length) k = pi[k - 1]!;
    }
    expect(kmp).toBe(2990);
    expect([...'aaa'.matchAll(/(?=aa)/g)].length).toBe(2);
  });
});

describe('recurrences', () => {
  const T = (n: number): number => (n <= 1 ? 0 : 2 * T(n / 2) + n);
  const lf = (n: number) => { let s = 0; for (let i = 2; i <= n; i++) s += Math.log2(i); return s; };
  it('merge sort recurrence, master theorem exponents, lower bounds', () => {
    for (let n = 2; n <= 1024; n *= 2) expect(T(n)).toBe(n * Math.log2(n));
    expect(T(8)).toBe(24);
    expect([2, 4, 8, 16, 32, 64, 128, 256, 512, 1024].map((n) => Math.ceil(lf(n) - 1e-9))).toEqual([1, 5, 16, 45, 118, 296, 717, 1684, 3876, 8770]);
    expect(Math.log2(6)).toBeCloseTo(2.58, 2);
    expect(Math.log2(3)).toBeCloseTo(1.585, 3);
    for (const n of [4, 8, 16, 100, 1000]) expect(lf(n)).toBeGreaterThanOrEqual((n / 2) * Math.log2(n / 2));
  });
  it('merge sort needs ≥ ceil(log2 8!) = 16 comparisons in the worst case on 8 items', () => {
    let cnt = 0;
    const ms = (a: number[]): number[] => { if (a.length < 2) return a; const m = a.length >> 1, l = ms(a.slice(0, m)), r = ms(a.slice(m)), o: number[] = []; let i = 0, j = 0; while (i < l.length && j < r.length) { cnt++; o.push(r[j]! < l[i]! ? r[j++]! : l[i++]!); } return [...o, ...l.slice(i), ...r.slice(j)]; };
    const perms = (xs: number[]): number[][] => (xs.length <= 1 ? [xs] : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p])));
    let worst = 0; for (const p of perms([1, 2, 3, 4, 5, 6, 7, 8])) { cnt = 0; ms(p); worst = Math.max(worst, cnt); }
    expect(worst).toBe(17);
    expect(worst).toBeGreaterThanOrEqual(16);
  });
});

describe('asd-basics flashcards', () => {
  it('30+ cards, plain text (the card view does not render LaTeX), distinct answers', () => {
    const d = deckById('asd-basics')!;
    expect(d.cards.length).toBeGreaterThanOrEqual(30);
    for (const c of d.cards) for (const t of [c.q.uk, c.q.en, c.a.uk, c.a.en]) expect(t, c.id).not.toMatch(/[$\\]/);
    expect(new Set(d.cards.map((c) => c.a.uk)).size).toBe(d.cards.length);
    expect(new Set(d.cards.map((c) => c.a.en)).size).toBe(d.cards.length);
  });
});
