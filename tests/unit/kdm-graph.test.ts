import { describe, it, expect } from 'vitest';
import {
  bfs, dfs, dijkstra, bellmanFord, prim, kruskal, floyd, adjMatrix, incMatrix, degrees, components, strongComponents,
  euler, hamilton, bipartite, parseEdgeList, edgeListText, type Graph,
} from '../../src/tools/kdm/graph';

const G = (text: string, directed = false) => parseEdgeList(text, directed).g;

function randomGraph(seed: number, n: number, p: number, directed: boolean, maxW = 9): Graph {
  let s = seed >>> 0;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const edges = [];
  for (let u = 1; u <= n; u++) for (let v = directed ? 1 : u + 1; v <= n; v++) if (u !== v && r() < p) edges.push({ u, v, w: 1 + Math.floor(r() * maxW) });
  return { vertices: Array.from({ length: n }, (_, i) => i + 1), edges, directed };
}

describe('traversals', () => {
  const g = G('1 2\n1 3\n2 4\n3 4\n4 5\n6');
  it('BFS levels and order (hand-checked)', () => {
    const r = bfs(g, 1);
    expect(r.order).toEqual([1, 2, 3, 4, 5]);
    expect(r.level).toEqual({ 1: 0, 2: 1, 3: 1, 4: 2, 5: 3 });
    expect(r.steps.at(-1)!.msg.uk).toMatch(/Недосяжні: 6/);
  });
  it('DFS order (smallest neighbour first)', () => {
    expect(dfs(g, 1).order).toEqual([1, 2, 4, 3, 5]);
    expect(dfs(G('1 2\n2 3\n3 1', true), 3).order).toEqual([3, 1, 2]);
  });
  it('BFS levels equal unit-weight shortest paths on random graphs', () => {
    for (let k = 0; k < 40; k++) {
      const rg = randomGraph(k + 1, 8, 0.3, k % 2 === 0, 1);
      const d = floyd(rg);
      const lv = bfs(rg, 1).level!;
      for (const v of rg.vertices) expect(lv[v] ?? Infinity).toBe(d.get(1)!.get(v));
    }
  });
});

describe('Dijkstra', () => {
  it('textbook example', () => {
    const g = G('1 2 7\n1 3 9\n1 6 14\n2 3 10\n2 4 15\n3 4 11\n3 6 2\n4 5 6\n5 6 9');
    const r = dijkstra(g, 1);
    expect(r.dist).toEqual({ 1: 0, 2: 7, 3: 9, 4: 20, 5: 20, 6: 11 });
    expect(r.summary.map((m) => m.en)).toContain('5: 1 → 3 → 6 → 5 (20)');
    expect(r.table!.rows.map((x) => x.cells.at(-1))).toEqual(['1', '2', '3', '6', '4', '5']);
  });
  it('equals Floyd–Warshall on random graphs', () => {
    for (let k = 0; k < 60; k++) {
      const rg = randomGraph(100 + k, 3 + (k % 7), 0.35, k % 2 === 1);
      const d = floyd(rg);
      for (const s of rg.vertices) {
        const r = dijkstra(rg, s);
        for (const v of rg.vertices) expect(r.dist![v]).toBe(d.get(s)!.get(v));
      }
    }
  });
  it('rejects negative weights', () => {
    expect(dijkstra(G('1 2 -1'), 1).error).toBeTruthy();
  });
});

describe('minimum spanning tree', () => {
  it('hand-checked example', () => {
    const g = G('1 2 4\n1 3 1\n2 3 2\n2 4 5\n3 4 8\n4 5 3');
    expect(prim(g, 1).mstWeight).toBe(11);
    expect(kruskal(g).mstWeight).toBe(11);
    expect(kruskal(g).mstEdges!.map((e) => g.edges[e]).map((e) => `${e!.u}${e!.v}`)).toEqual(['13', '23', '45', '24']);
  });
  it('Prim and Kruskal give the same weight on random connected graphs', () => {
    let tested = 0;
    for (let k = 0; tested < 60; k++) {
      const rg = randomGraph(500 + k, 4 + (k % 8), 0.45, false);
      if (components(rg).length !== 1) continue;
      tested++;
      const kw = kruskal(rg).mstWeight;
      expect(kruskal(rg).mstEdges).toHaveLength(rg.vertices.length - 1);
      for (const s of rg.vertices) expect(prim(rg, s).mstWeight).toBe(kw);
    }
  });
  it('refuses directed graphs', () => {
    expect(prim(G('1 2', true), 1).error).toBeTruthy();
    expect(kruskal(G('1 2', true)).error).toBeTruthy();
  });
});

describe('matrices and properties', () => {
  it('adjacency, incidence, degrees', () => {
    const g = G('1 2\n2 3', true);
    expect(adjMatrix(g)).toEqual([[0, 1, 0], [0, 0, 1], [0, 0, 0]]);
    expect(incMatrix(g)).toEqual([[1, 0], [-1, 1], [0, -1]]);
    expect(incMatrix({ ...g, directed: false })).toEqual([[1, 0], [1, 1], [0, 1]]);
    expect(degrees(g)[2]).toEqual({ deg: 2, in: 1, out: 1 });
  });
  it('components', () => {
    expect(components(G('1 2\n3 4\n5'))).toEqual([[1, 2], [3, 4], [5]]);
    expect(strongComponents(G('1 2\n2 3\n3 1\n3 4', true))).toEqual([[1, 2, 3], [4]]);
  });
  it('Euler', () => {
    expect(euler(G('1 2\n2 3\n3 1')).kind).toBe('cycle');
    const p = euler(G('1 2\n2 3\n3 4\n4 2'));
    expect(p.kind).toBe('path');
    expect(p.walk).toHaveLength(5);
    expect([p.walk[0], p.walk.at(-1)].sort()).toEqual([1, 2]);
    expect(euler(G('1 2\n1 3\n1 4')).kind).toBe('none');
    expect(euler(G('1 2\n2 3\n3 1', true)).kind).toBe('cycle');
    expect(euler(G('1 2\n2 3', true)).walk).toEqual([1, 2, 3]);
  });
  it('Hamilton', () => {
    expect(hamilton(G('1 2\n2 3\n3 4\n4 1'))!.cycle).toEqual([1, 2, 3, 4, 1]);
    const star = hamilton(G('1 2\n1 3\n1 4'))!;
    expect(star.cycle).toBeNull();
    expect(star.path).toBeNull();
    expect(hamilton(G('1 2\n2 3'))!.path).toEqual([1, 2, 3]);
  });
  it('bipartite', () => {
    expect(bipartite(G('1 2\n2 3\n3 4\n4 1'))).toMatchObject({ ok: true, parts: [[1, 3], [2, 4]] });
    expect(bipartite(G('1 2\n2 3\n3 1')).ok).toBe(false);
  });
  it('edge list parsing', () => {
    const { g, errors } = parseEdgeList('1 2 5\n2 3\n# comment\n7\n3 3\n2 1\nx y', false);
    expect(g.vertices).toEqual([1, 2, 3, 7]);
    expect(g.edges).toEqual([{ u: 1, v: 2, w: 5 }, { u: 2, v: 3, w: 1 }]);
    expect(errors.map((e) => e.line)).toEqual([5, 6, 7]);
    expect(edgeListText(g)).toBe('1 2 5\n2 3 1\n7');
  });
});

describe('Bellman–Ford', () => {
  const E = '1 2 2\n1 3 5\n3 2 -4\n2 4 3';
  it('topic example (hand-checked): one improving round, then a round without changes', () => {
    const r = bellmanFord(G(E, true), 1);
    expect(r.error).toBeUndefined();
    expect(r.negCycle).toBeUndefined();
    expect(r.dist).toEqual({ 1: 0, 2: 1, 3: 5, 4: 4 });
    expect(r.rounds).toBe(2);
    expect(r.table!.rows.map((x) => x.cells)).toEqual([['1', '0', '1', '5', '4', '+'], ['2', '0', '1', '5', '4', '—']]);
    expect(r.summary.map((m) => m.en)).toContain('4: 1 → 3 → 2 → 4 (4)');
    expect(r.steps.some((st) => st.msg.uk.includes('5 + (-4) = 1 < 2'))).toBe(true);
    expect(r.steps.at(-1)!.msg.en).toMatch(/no negative cycle/);
  });
  it('detects the negative cycle 3 → 2 → 4 → 3 (weight −3)', () => {
    const r = bellmanFord(G(E + '\n4 3 -2', true), 1);
    expect(r.rounds).toBe(4);
    const c = r.negCycle!;
    expect(c[0]).toBe(c.at(-1));
    expect(new Set(c)).toEqual(new Set([2, 3, 4]));
    expect(c.length).toBe(4);
    expect(r.summary[0]!.en).toMatch(/weight -3/);
    expect(r.steps.at(-1)!.msg.uk).toMatch(/від’ємний цикл/);
  });
  it('an undirected negative edge is a negative cycle', () => {
    const r = bellmanFord(G('1 2 3\n2 3 -1'), 1);
    expect(r.negCycle).toBeTruthy();
    expect(new Set(r.negCycle)).toEqual(new Set([2, 3]));
  });
  it('a negative cycle unreachable from s is not reported', () => {
    const r = bellmanFord(G('1 2 1\n3 4 1\n4 3 -5', true), 1);
    expect(r.negCycle).toBeUndefined();
    expect(r.dist).toEqual({ 1: 0, 2: 1, 3: Infinity, 4: Infinity });
  });
  it('equals Floyd–Warshall on random digraphs with negative edges and no negative cycles', () => {
    let negSeen = 0;
    for (let k = 0; k < 80; k++) {
      const rg = randomGraph(500 + k, 3 + (k % 7), 0.4, true);
      // potentials p(v) make some weights negative while keeping every cycle weight ≥ 0
      let s = (k * 7919 + 13) >>> 0;
      const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
      const p: Record<number, number> = {};
      for (const v of rg.vertices) p[v] = Math.floor(r() * 12);
      rg.edges = rg.edges.map((e) => ({ ...e, w: e.w + p[e.u]! - p[e.v]! }));
      if (rg.edges.some((e) => e.w < 0)) negSeen++;
      const d = floyd(rg);
      for (const v of rg.vertices) expect(d.get(v)!.get(v)).toBe(0);
      for (const src of rg.vertices) {
        const res = bellmanFord(rg, src);
        expect(res.negCycle).toBeUndefined();
        expect(res.rounds!).toBeLessThanOrEqual(rg.vertices.length);
        for (const v of rg.vertices) expect(res.dist![v]).toBe(d.get(src)!.get(v));
      }
    }
    expect(negSeen).toBeGreaterThan(50);
  });
  it('finds a negative cycle whenever Floyd–Warshall shows one reachable from s', () => {
    for (let k = 0; k < 60; k++) {
      const rg = randomGraph(900 + k, 3 + (k % 5), 0.45, true);
      rg.edges = rg.edges.map((e, i) => (i % 3 === 0 ? { ...e, w: -e.w } : e));
      const d = floyd(rg);
      for (const src of rg.vertices) {
        const reachNeg = rg.vertices.some((v) => d.get(src)!.get(v)! < Infinity && d.get(v)!.get(v)! < 0);
        const res = bellmanFord(rg, src);
        expect(!!res.negCycle).toBe(reachNeg);
        if (res.negCycle) {
          const c = res.negCycle;
          let w = 0;
          for (let i = 0; i + 1 < c.length; i++) w += rg.edges.find((e) => e.u === c[i] && e.v === c[i + 1])!.w;
          expect(w).toBeLessThan(0);
        }
      }
    }
  });
});
