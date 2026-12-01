// Graph algorithms with step-by-step snapshots (BFS, DFS, Dijkstra, Bellman–Ford, Prim, Kruskal) and graph properties.
// Graphs are simple: no loops, at most one edge per (unordered, if undirected) vertex pair.
// Neighbours are always visited in increasing vertex number, as in textbook examples.

export interface Edge { u: number; v: number; w: number }
export interface Graph { vertices: number[]; edges: Edge[]; directed: boolean }
export interface Msg { uk: string; en: string }
export type VState = 'cur' | 'done' | 'front' | 'seen';

export interface Step {
  msg: Msg;
  vstate: Record<number, VState>;
  vlabel: Record<number, string>;
  tree: number[];        // highlighted edge indices
  active?: number;       // edge being examined
  rejected?: number[];   // edges rejected (Kruskal cycles)
  info: { k: Msg; v: string }[];
  row?: number;          // number of table rows visible at this step
}
export interface AlgoResult {
  steps: Step[];
  table?: { head: string[]; rows: { cells: string[]; mark?: number }[] };
  summary: Msg[];
  error?: Msg;
  dist?: Record<number, number>;
  level?: Record<number, number>;
  order?: number[];
  mstWeight?: number;
  mstEdges?: number[];
  /** Bellman–Ford: a negative cycle reachable from the start (closed walk, first vertex repeated at the end). */
  negCycle?: number[];
  /** Bellman–Ford: number of rounds performed. */
  rounds?: number;
}

const fmt = (d: number) => (d === Infinity ? '∞' : String(d));
const list = (xs: number[]) => (xs.length ? xs.join(', ') : '∅');
const M = (uk: string, en: string): Msg => ({ uk, en });

export interface Nb { to: number; w: number; e: number }
export function adjacency(g: Graph): Map<number, Nb[]> {
  const adj = new Map<number, Nb[]>(g.vertices.map((v) => [v, []]));
  g.edges.forEach((ed, e) => {
    adj.get(ed.u)?.push({ to: ed.v, w: ed.w, e });
    if (!g.directed) adj.get(ed.v)?.push({ to: ed.u, w: ed.w, e });
  });
  for (const l of adj.values()) l.sort((a, b) => a.to - b.to);
  return adj;
}

// ---------- BFS ----------
export function bfs(g: Graph, s: number): AlgoResult {
  const adj = adjacency(g);
  const level: Record<number, number> = { [s]: 0 };
  const done: number[] = [], queue: number[] = [s], order: number[] = [s], tree: number[] = [];
  const steps: Step[] = [];
  const snap = (msg: Msg, cur?: number, active?: number) => {
    const vstate: Record<number, VState> = {};
    for (const v of order) vstate[v] = 'seen';
    for (const v of queue) vstate[v] = 'front';
    for (const v of done) vstate[v] = 'done';
    if (cur !== undefined) vstate[cur] = 'cur';
    const vlabel: Record<number, string> = {};
    for (const v of order) vlabel[v] = String(level[v]);
    steps.push({ msg, vstate, vlabel, tree: tree.slice(), active, info: [
      { k: M('Черга', 'Queue'), v: queue.length ? queue.join(' ← ') : '∅' },
      { k: M('Відвідані', 'Visited'), v: list(order) },
      { k: M('Рівні', 'Levels'), v: order.map((v) => `${v}:${level[v]}`).join('  ') },
    ] });
  };
  snap(M(`Початок: вершина ${s} має рівень 0, ставимо її в чергу.`, `Start: vertex ${s} has level 0 and goes into the queue.`), s);
  while (queue.length) {
    const v = queue.shift()!;
    snap(M(`Беремо з голови черги вершину ${v} і переглядаємо її сусідів.`, `Take vertex ${v} from the head of the queue and look at its neighbours.`), v);
    for (const { to, e } of adj.get(v) ?? []) {
      if (to in level) continue;
      level[to] = level[v]! + 1;
      queue.push(to); order.push(to); tree.push(e);
      snap(M(`${to} ще не відвідана: рівень ${level[to]}, ставимо в кінець черги.`, `${to} is not visited yet: level ${level[to]}, append it to the queue.`), v, e);
    }
    done.push(v);
  }
  const miss = g.vertices.filter((v) => !(v in level));
  snap(M(`Черга порожня. Порядок обходу: ${order.join(', ')}.` + (miss.length ? ` Недосяжні: ${miss.join(', ')}.` : ''),
    `The queue is empty. Visiting order: ${order.join(', ')}.` + (miss.length ? ` Unreachable: ${miss.join(', ')}.` : '')));
  return { steps, level, order, summary: [M(`Порядок BFS: ${order.join(', ')}`, `BFS order: ${order.join(', ')}`)] };
}

// ---------- DFS ----------
export function dfs(g: Graph, s: number): AlgoResult {
  const adj = adjacency(g);
  const num: Record<number, number> = { [s]: 1 };
  const stack: number[] = [s], order: number[] = [s], done: number[] = [], tree: number[] = [];
  const steps: Step[] = [];
  const snap = (msg: Msg, active?: number) => {
    const vstate: Record<number, VState> = {};
    for (const v of order) vstate[v] = 'seen';
    for (const v of stack) vstate[v] = 'front';
    for (const v of done) vstate[v] = 'done';
    if (stack.length) vstate[stack[stack.length - 1]!] = 'cur';
    const vlabel: Record<number, string> = {};
    for (const v of order) vlabel[v] = String(num[v]);
    steps.push({ msg, vstate, vlabel, tree: tree.slice(), active, info: [
      { k: M('Стек (верх праворуч)', 'Stack (top on the right)'), v: stack.length ? stack.join(' ') : '∅' },
      { k: M('Порядок відвідування', 'Visiting order'), v: list(order) },
    ] });
  };
  snap(M(`Початок: відвідуємо ${s} (номер 1) і кладемо в стек.`, `Start: visit ${s} (number 1) and push it.`));
  while (stack.length) {
    const v = stack[stack.length - 1]!;
    const nxt = (adj.get(v) ?? []).find((nb) => !(nb.to in num));
    if (nxt) {
      num[nxt.to] = order.length + 1;
      order.push(nxt.to); stack.push(nxt.to); tree.push(nxt.e);
      snap(M(`З ${v} ідемо в найменшу невідвідану сусідню вершину ${nxt.to} (номер ${num[nxt.to]}), кладемо в стек.`,
        `From ${v} go to the smallest unvisited neighbour ${nxt.to} (number ${num[nxt.to]}), push it.`), nxt.e);
    } else {
      stack.pop(); done.push(v);
      snap(M(`У ${v} невідвіданих сусідів немає: знімаємо її зі стеку (повернення).`, `${v} has no unvisited neighbours: pop it (backtrack).`));
    }
  }
  const miss = g.vertices.filter((v) => !(v in num));
  if (miss.length) steps[steps.length - 1]!.msg = M(`Стек порожній. Недосяжні з ${s}: ${miss.join(', ')}.`, `The stack is empty. Unreachable from ${s}: ${miss.join(', ')}.`);
  return { steps, order, summary: [M(`Порядок DFS: ${order.join(', ')}`, `DFS order: ${order.join(', ')}`)] };
}

// ---------- Dijkstra ----------
export function dijkstra(g: Graph, s: number): AlgoResult {
  if (g.edges.some((e) => e.w < 0)) return { steps: [], summary: [], error: M('Алгоритм Дейкстри не працює з від’ємними вагами.', 'Dijkstra’s algorithm does not work with negative weights.') };
  const adj = adjacency(g);
  const V = [...g.vertices].sort((a, b) => a - b);
  const dist: Record<number, number> = {}, parent: Record<number, number> = {};
  for (const v of V) dist[v] = Infinity;
  dist[s] = 0;
  const done = new Set<number>(), tree: number[] = [], pe: Record<number, number> = {};
  const steps: Step[] = [];
  const rows: { cells: string[]; mark?: number }[] = [];
  const snap = (msg: Msg, cur?: number, active?: number) => {
    const vstate: Record<number, VState> = {}, vlabel: Record<number, string> = {};
    for (const v of V) { vlabel[v] = fmt(dist[v]!); if (done.has(v)) vstate[v] = 'done'; else if (dist[v]! < Infinity) vstate[v] = 'front'; }
    if (cur !== undefined) vstate[cur] = 'cur';
    steps.push({ msg, vstate, vlabel, tree: tree.slice(), active, row: rows.length, info: [
      { k: M('Постійні мітки', 'Permanent labels'), v: list([...done]) },
      { k: M('Відстані', 'Distances'), v: V.map((v) => `${v}:${fmt(dist[v]!)}`).join('  ') },
    ] });
  };
  snap(M(`Початок: d(${s}) = 0, решта міток ∞.`, `Start: d(${s}) = 0, all other labels are ∞.`));
  for (let it = 1; ; it++) {
    let v = -1;
    for (const u of V) if (!done.has(u) && dist[u]! < Infinity && (v < 0 || dist[u]! < dist[v]!)) v = u;
    if (v < 0) break;
    rows.push({ cells: [String(it), ...V.map((u) => (done.has(u) ? '—' : fmt(dist[u]!))), String(v)], mark: V.indexOf(v) });
    done.add(v);
    if (pe[v] !== undefined) tree.push(pe[v]!);
    snap(M(`Ітерація ${it}: найменша тимчасова мітка у вершини ${v} (${fmt(dist[v]!)}), вона стає постійною.`,
      `Iteration ${it}: vertex ${v} has the smallest temporary label (${fmt(dist[v]!)}); it becomes permanent.`), v);
    for (const { to, w, e } of adj.get(v) ?? []) {
      if (done.has(to)) continue;
      const nd = dist[v]! + w, old = dist[to]!;
      if (nd < old) {
        dist[to] = nd; parent[to] = v; pe[to] = e;
        snap(M(`d(${to}) = min(${fmt(old)}, ${dist[v]} + ${w}) = ${nd} — оновлюємо.`, `d(${to}) = min(${fmt(old)}, ${dist[v]} + ${w}) = ${nd}: update.`), v, e);
      } else {
        snap(M(`d(${to}) = min(${fmt(old)}, ${dist[v]} + ${w}) = ${fmt(old)} — без змін.`, `d(${to}) = min(${fmt(old)}, ${dist[v]} + ${w}) = ${fmt(old)}: no change.`), v, e);
      }
    }
  }
  const path = (t: number) => { const p = [t]; while (p[0] !== s) p.unshift(parent[p[0]!]!); return p.join(' → '); };
  const summary = V.filter((v) => v !== s).map((v) => dist[v] === Infinity
    ? M(`${v}: недосяжна`, `${v}: unreachable`)
    : M(`${v}: ${path(v)} (${dist[v]})`, `${v}: ${path(v)} (${dist[v]})`));
  snap(M('Усі досяжні вершини мають постійні мітки — це найкоротші відстані.', 'All reachable vertices have permanent labels: these are the shortest distances.'));
  return { steps, dist, summary, table: { head: ['#', ...V.map(String), '✓'], rows } };
}

// ---------- Bellman–Ford ----------
/**
 * Bellman–Ford from s. Each round relaxes all edges in list order (an undirected edge as u→v, then v→u).
 * Stops after a round without changes; if round V still improves something, there is a negative cycle reachable from s.
 */
export function bellmanFord(g: Graph, s: number): AlgoResult {
  const V = [...g.vertices].sort((a, b) => a - b);
  const arcs: { u: number; v: number; w: number; e: number }[] = [];
  g.edges.forEach((ed, e) => { arcs.push({ u: ed.u, v: ed.v, w: ed.w, e }); if (!g.directed) arcs.push({ u: ed.v, v: ed.u, w: ed.w, e }); });
  const dist: Record<number, number> = {}, parent: Record<number, number> = {}, pe: Record<number, number> = {};
  for (const v of V) dist[v] = Infinity;
  dist[s] = 0;
  const arrow = g.directed ? '→' : '–';
  const name = (a: { u: number; v: number }) => `${a.u}→${a.v}`;
  const wfmt = (w: number) => (w < 0 ? `(${w})` : String(w));
  const steps: Step[] = [];
  const rows: { cells: string[]; mark?: number }[] = [];
  let round = 0;
  const tree = () => V.filter((v) => pe[v] !== undefined).map((v) => pe[v]!);
  const snap = (msg: Msg, cur?: number, active?: number) => {
    const vstate: Record<number, VState> = {}, vlabel: Record<number, string> = {};
    for (const v of V) { vlabel[v] = fmt(dist[v]!); if (dist[v]! < Infinity) vstate[v] = 'seen'; }
    if (cur !== undefined) vstate[cur] = 'cur';
    steps.push({ msg, vstate, vlabel, tree: tree(), active, row: rows.length, info: [
      { k: M('Раунд', 'Round'), v: round ? `${round} / ${V.length}` : '—' },
      { k: M('Відстані', 'Distances'), v: V.map((v) => `${v}:${fmt(dist[v]!)}`).join('  ') },
      { k: M('Порядок ребер', 'Edge order'), v: g.edges.map((e) => `${e.u}${arrow}${e.v}(${e.w})`).join(' ') || '∅' },
    ] });
  };
  snap(M(`Початок: d(${s}) = 0, решта ∞. У кожному раунді релаксуємо всі ребра в тому самому порядку.`,
    `Start: d(${s}) = 0, all others ∞. Every round relaxes all edges in the same order.`), s);
  let lastChanged: number | null = null, neg = false;
  for (round = 1; round <= V.length; round++) {
    let changed = false;
    for (const a of arcs) {
      const du = dist[a.u]!;
      if (du === Infinity) {
        snap(M(`Раунд ${round}, ребро ${name(a)}: d(${a.u}) = ∞, пропускаємо.`, `Round ${round}, edge ${name(a)}: d(${a.u}) = ∞, skip.`), a.u, a.e);
        continue;
      }
      const nd = du + a.w, old = dist[a.v]!;
      if (nd < old) {
        dist[a.v] = nd; parent[a.v] = a.u; pe[a.v] = a.e; changed = true; lastChanged = a.v;
        snap(M(`Раунд ${round}, ребро ${name(a)}: d(${a.u}) + w = ${du} + ${wfmt(a.w)} = ${nd} < ${fmt(old)} — оновлюємо d(${a.v}) = ${nd}.`,
          `Round ${round}, edge ${name(a)}: d(${a.u}) + w = ${du} + ${wfmt(a.w)} = ${nd} < ${fmt(old)}: update d(${a.v}) = ${nd}.`), a.v, a.e);
      } else {
        snap(M(`Раунд ${round}, ребро ${name(a)}: ${du} + ${wfmt(a.w)} = ${nd} ≥ ${fmt(old)} — без змін.`,
          `Round ${round}, edge ${name(a)}: ${du} + ${wfmt(a.w)} = ${nd} ≥ ${fmt(old)}: no change.`), a.v, a.e);
      }
    }
    rows.push({ cells: [String(round), ...V.map((v) => fmt(dist[v]!)), changed ? '+' : '—'] });
    if (!changed) {
      snap(M(`Раунд ${round} нічого не змінив — відстані остаточні, від’ємного циклу немає.`,
        `Round ${round} changed nothing: the distances are final and there is no negative cycle.`));
      break;
    }
    if (round === V.length) {
      neg = true;
      snap(M(`Раунд ${round} = V ще покращує відстані — є від’ємний цикл, досяжний з ${s}.`,
        `Round ${round} = V still improves distances: there is a negative cycle reachable from ${s}.`), lastChanged ?? undefined);
      break;
    }
    snap(M(`Кінець раунду ${round}: щось змінилося, потрібен ще один раунд.`, `End of round ${round}: something changed, one more round is needed.`));
  }
  const rounds = Math.min(round, V.length);
  const table = { head: ['#', ...V.map(String), 'Δ'], rows };
  if (neg) {
    // walk back V times from the last improved vertex to land on the cycle, then trace it
    let x = lastChanged!;
    for (let i = 0; i < V.length; i++) x = parent[x]!;
    const cyc = [x];
    for (let y = parent[x]!; y !== x; y = parent[y]!) cyc.push(y);
    cyc.reverse(); cyc.push(cyc[0]!);
    const wsum = cyc.slice(1).reduce((acc, v, i) => acc + edgeW(g, cyc[i]!, v), 0);
    const c = cyc.join(' → ');
    const lastStep = steps[steps.length - 1]!;
    lastStep.tree = cyc.slice(1).map((v, i) => g.edges.findIndex((e) => (e.u === cyc[i] && e.v === v) || (!g.directed && e.u === v && e.v === cyc[i])));
    lastStep.vstate = Object.fromEntries(cyc.map((v) => [v, 'cur' as VState]));
    lastStep.msg = M(`Раунд ${rounds} = V ще покращує відстані — від’ємний цикл ${c} (вага ${wsum}). Найкоротших шляхів не існує.`,
      `Round ${rounds} = V still improves distances: negative cycle ${c} (weight ${wsum}). Shortest paths do not exist.`);
    return { steps, dist, rounds, negCycle: cyc, table,
      summary: [M(`Від’ємний цикл: ${c} (вага ${wsum})`, `Negative cycle: ${c} (weight ${wsum})`)] };
  }
  const path = (t: number) => { const p = [t]; while (p[0] !== s) p.unshift(parent[p[0]!]!); return p.join(' → '); };
  const summary = V.filter((v) => v !== s).map((v) => dist[v] === Infinity
    ? M(`${v}: недосяжна`, `${v}: unreachable`)
    : M(`${v}: ${path(v)} (${dist[v]})`, `${v}: ${path(v)} (${dist[v]})`));
  summary.push(M(`Раундів: ${rounds}`, `Rounds: ${rounds}`));
  return { steps, dist, rounds, table, summary };
}
/** Weight of edge u→v (or u–v when undirected); the smallest if several. */
function edgeW(g: Graph, u: number, v: number): number {
  let w = Infinity;
  for (const e of g.edges) if ((e.u === u && e.v === v) || (!g.directed && e.u === v && e.v === u)) w = Math.min(w, e.w);
  return w;
}

// ---------- Prim ----------
export function prim(g: Graph, s: number): AlgoResult {
  if (g.directed) return { steps: [], summary: [], error: M('Алгоритм Прима — для неорієнтованих графів.', 'Prim’s algorithm needs an undirected graph.') };
  const adj = adjacency(g);
  const inT = new Set([s]), tree: number[] = [];
  let weight = 0;
  const steps: Step[] = [];
  const snap = (msg: Msg, cur?: number, active?: number) => {
    const vstate: Record<number, VState> = {};
    for (const v of inT) vstate[v] = 'done';
    if (cur !== undefined) vstate[cur] = 'cur';
    steps.push({ msg, vstate, vlabel: {}, tree: tree.slice(), active, info: [
      { k: M('Вершини дерева', 'Tree vertices'), v: list([...inT]) },
      { k: M('Ребра дерева', 'Tree edges'), v: tree.map((e) => `(${g.edges[e]!.u},${g.edges[e]!.v})`).join(' ') || '∅' },
      { k: M('Вага', 'Weight'), v: String(weight) },
    ] });
  };
  snap(M(`Початок: дерево містить лише вершину ${s}.`, `Start: the tree contains only vertex ${s}.`), s);
  for (;;) {
    let best: { e: number; w: number; to: number; from: number } | null = null;
    for (const v of [...inT].sort((a, b) => a - b)) for (const { to, w, e } of adj.get(v) ?? []) {
      if (inT.has(to)) continue;
      if (!best || w < best.w || (w === best.w && e < best.e)) best = { e, w, to, from: v };
    }
    if (!best) break;
    inT.add(best.to); tree.push(best.e); weight += best.w;
    snap(M(`Найлегше ребро між деревом і рештою: (${best.from},${best.to}) вагою ${best.w}. Додаємо вершину ${best.to}.`,
      `Lightest edge leaving the tree: (${best.from},${best.to}) of weight ${best.w}. Add vertex ${best.to}.`), best.to, best.e);
  }
  const forest = inT.size < g.vertices.length;
  snap(forest
    ? M(`Граф незв’язний: побудовано остовне дерево компоненти вершини ${s}, вага ${weight}.`, `The graph is disconnected: spanning tree of the component of ${s}, weight ${weight}.`)
    : M(`Мінімальне остовне дерево побудовано, вага ${weight}.`, `Minimum spanning tree found, weight ${weight}.`));
  return { steps, mstWeight: weight, mstEdges: tree, summary: [M(`Вага МОД: ${weight}`, `MST weight: ${weight}`)] };
}

// ---------- Kruskal ----------
export function kruskal(g: Graph): AlgoResult {
  if (g.directed) return { steps: [], summary: [], error: M('Алгоритм Крускала — для неорієнтованих графів.', 'Kruskal’s algorithm needs an undirected graph.') };
  const parent: Record<number, number> = {}, rank: Record<number, number> = {};
  for (const v of g.vertices) { parent[v] = v; rank[v] = 0; }
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
  const order = g.edges.map((_, i) => i).sort((a, b) => g.edges[a]!.w - g.edges[b]!.w || a - b);
  const tree: number[] = [], rejected: number[] = [];
  let weight = 0;
  const steps: Step[] = [];
  const V = [...g.vertices].sort((a, b) => a - b);
  const snap = (msg: Msg, active?: number) => {
    const vstate: Record<number, VState> = {};
    for (const e of tree) { vstate[g.edges[e]!.u] = 'done'; vstate[g.edges[e]!.v] = 'done'; }
    const vlabel: Record<number, string> = {};
    for (const v of V) vlabel[v] = `{${find(v)}}`;
    steps.push({ msg, vstate, vlabel, tree: tree.slice(), active, rejected: rejected.slice(), info: [
      { k: M('Ребра за вагою', 'Edges by weight'), v: order.map((e) => `(${g.edges[e]!.u},${g.edges[e]!.v}):${g.edges[e]!.w}`).join(' ') },
      { k: M('Представники (DSU)', 'Representatives (DSU)'), v: V.map((v) => `${v}→${find(v)}`).join('  ') },
      { k: M('Вага', 'Weight'), v: String(weight) },
    ] });
  };
  snap(M('Сортуємо ребра за неспаданням ваги; кожна вершина — окрема множина.', 'Sort edges by non-decreasing weight; every vertex is its own set.'));
  for (const e of order) {
    if (tree.length === V.length - 1) break;
    const { u, v, w } = g.edges[e]!;
    const a = find(u), b = find(v);
    if (a !== b) {
      if (rank[a]! < rank[b]!) parent[a] = b; else if (rank[a]! > rank[b]!) parent[b] = a; else { parent[b] = a; rank[a]!++; }
      tree.push(e); weight += w;
      snap(M(`(${u},${v}) вагою ${w}: find(${u}) = ${a}, find(${v}) = ${b} — різні множини, додаємо ребро й об’єднуємо.`,
        `(${u},${v}) of weight ${w}: find(${u}) = ${a}, find(${v}) = ${b}: different sets, take the edge and union.`), e);
    } else {
      rejected.push(e);
      snap(M(`(${u},${v}) вагою ${w}: обидві вершини в множині ${a} — утворився б цикл, пропускаємо.`,
        `(${u},${v}) of weight ${w}: both ends are in set ${a}; it would form a cycle, skip.`), e);
    }
  }
  snap(tree.length === V.length - 1 || V.length === 0
    ? M(`Мінімальне остовне дерево: ${tree.length} ребер, вага ${weight}.`, `Minimum spanning tree: ${tree.length} edges, weight ${weight}.`)
    : M(`Граф незв’язний: остовний ліс, вага ${weight}.`, `The graph is disconnected: spanning forest, weight ${weight}.`));
  return { steps, mstWeight: weight, mstEdges: tree, summary: [M(`Вага МОД: ${weight}`, `MST weight: ${weight}`)] };
}

// ---------- matrices and properties ----------
export function adjMatrix(g: Graph): number[][] {
  const V = [...g.vertices].sort((a, b) => a - b), idx = new Map(V.map((v, i) => [v, i]));
  const m = V.map(() => V.map(() => 0));
  for (const { u, v } of g.edges) { m[idx.get(u)!]![idx.get(v)!] = 1; if (!g.directed) m[idx.get(v)!]![idx.get(u)!] = 1; }
  return m;
}
/** Weight matrix: null where there is no edge. */
export function weightMatrix(g: Graph): (number | null)[][] {
  const V = [...g.vertices].sort((a, b) => a - b), idx = new Map(V.map((v, i) => [v, i]));
  const m: (number | null)[][] = V.map(() => V.map(() => null));
  for (const { u, v, w } of g.edges) { m[idx.get(u)!]![idx.get(v)!] = w; if (!g.directed) m[idx.get(v)!]![idx.get(u)!] = w; }
  return m;
}
/** Incidence matrix (rows: vertices, columns: edges). Directed: 1 = edge leaves the vertex, −1 = enters. */
export function incMatrix(g: Graph): number[][] {
  const V = [...g.vertices].sort((a, b) => a - b);
  return V.map((x) => g.edges.map(({ u, v }) => (x === u ? 1 : x === v ? (g.directed ? -1 : 1) : 0)));
}
export function degrees(g: Graph): Record<number, { deg: number; in: number; out: number }> {
  const d: Record<number, { deg: number; in: number; out: number }> = {};
  for (const v of g.vertices) d[v] = { deg: 0, in: 0, out: 0 };
  for (const { u, v } of g.edges) { d[u]!.deg++; d[v]!.deg++; d[u]!.out++; d[v]!.in++; }
  return d;
}
/** Connected components (weak components for directed graphs). */
export function components(g: Graph): number[][] {
  const adj = adjacency({ ...g, directed: false });
  const seen = new Set<number>(), out: number[][] = [];
  for (const s of [...g.vertices].sort((a, b) => a - b)) {
    if (seen.has(s)) continue;
    const comp: number[] = [], st = [s];
    seen.add(s);
    while (st.length) { const v = st.pop()!; comp.push(v); for (const { to } of adj.get(v) ?? []) if (!seen.has(to)) { seen.add(to); st.push(to); } }
    out.push(comp.sort((a, b) => a - b));
  }
  return out;
}
/** Strongly connected components (Kosaraju). */
export function strongComponents(g: Graph): number[][] {
  const adj = adjacency(g);
  const radj = adjacency({ ...g, edges: g.edges.map((e) => ({ u: e.v, v: e.u, w: e.w })) });
  const seen = new Set<number>(), fin: number[] = [];
  const dfs1 = (v: number) => { seen.add(v); for (const { to } of adj.get(v) ?? []) if (!seen.has(to)) dfs1(to); fin.push(v); };
  for (const v of [...g.vertices].sort((a, b) => a - b)) if (!seen.has(v)) dfs1(v);
  const comp = new Set<number>(), out: number[][] = [];
  for (const s of fin.reverse()) {
    if (comp.has(s)) continue;
    const c: number[] = [], st = [s];
    comp.add(s);
    while (st.length) { const v = st.pop()!; c.push(v); for (const { to } of radj.get(v) ?? []) if (!comp.has(to)) { comp.add(to); st.push(to); } }
    out.push(c.sort((a, b) => a - b));
  }
  return out.sort((a, b) => a[0]! - b[0]!);
}

export interface EulerInfo { kind: 'cycle' | 'path' | 'none'; walk: number[]; reason: Msg }
export function euler(g: Graph): EulerInfo {
  const d = degrees(g);
  const active = g.vertices.filter((v) => d[v]!.deg > 0);
  if (!g.edges.length) return { kind: 'none', walk: [], reason: M('Немає ребер.', 'No edges.') };
  const comps = components(g).filter((c) => c.some((v) => d[v]!.deg > 0));
  if (comps.length > 1) return { kind: 'none', walk: [], reason: M('Ребра лежать у різних компонентах зв’язності.', 'Edges lie in different connected components.') };
  let start = Math.min(...active), kind: 'cycle' | 'path';
  if (!g.directed) {
    const odd = active.filter((v) => d[v]!.deg % 2);
    if (odd.length === 0) kind = 'cycle';
    else if (odd.length === 2) { kind = 'path'; start = Math.min(...odd); }
    else return { kind: 'none', walk: [], reason: M(`Вершин непарного степеня: ${odd.length} (${odd.join(', ')}).`, `Vertices of odd degree: ${odd.length} (${odd.join(', ')}).`) };
  } else {
    const plus = active.filter((v) => d[v]!.out - d[v]!.in === 1), minus = active.filter((v) => d[v]!.in - d[v]!.out === 1);
    const bad = active.filter((v) => Math.abs(d[v]!.out - d[v]!.in) > 1);
    if (!bad.length && !plus.length && !minus.length) kind = 'cycle';
    else if (!bad.length && plus.length === 1 && minus.length === 1) { kind = 'path'; start = plus[0]!; }
    else return { kind: 'none', walk: [], reason: M('Напівстепені входу й виходу не збалансовані.', 'In- and out-degrees are not balanced.') };
  }
  // Hierholzer
  const adj = adjacency(g), used = new Set<number>(), ptr = new Map<number, number>();
  const st = [start], walk: number[] = [];
  while (st.length) {
    const v = st[st.length - 1]!, l = adj.get(v) ?? [];
    let i = ptr.get(v) ?? 0;
    while (i < l.length && used.has(l[i]!.e)) i++;
    ptr.set(v, i);
    if (i < l.length) { used.add(l[i]!.e); st.push(l[i]!.to); } else walk.push(st.pop()!);
  }
  walk.reverse();
  return { kind, walk, reason: kind === 'cycle'
    ? M(g.directed ? 'Зв’язний, у кожної вершини напівстепінь входу = виходу.' : 'Зв’язний, усі степені парні.', g.directed ? 'Connected, in-degree = out-degree everywhere.' : 'Connected, all degrees are even.')
    : M(g.directed ? 'Рівно одна вершина з виходом на 1 більшим і одна з входом на 1 більшим.' : 'Рівно дві вершини непарного степеня.', g.directed ? 'Exactly one vertex with out − in = 1 and one with in − out = 1.' : 'Exactly two vertices of odd degree.') };
}

export const HAM_LIMIT = 12;
/** Hamiltonian cycle / path by backtracking (null when the graph is too large). */
export function hamilton(g: Graph): { cycle: number[] | null; path: number[] | null } | null {
  const V = [...g.vertices].sort((a, b) => a - b), n = V.length;
  if (n > HAM_LIMIT) return null;
  if (n === 0) return { cycle: null, path: null };
  const adj = adjacency(g);
  const has = (a: number, b: number) => (adj.get(a) ?? []).some((x) => x.to === b);
  const search = (cycle: boolean): number[] | null => {
    for (const s of cycle ? [V[0]!] : V) {
      const path = [s], used = new Set([s]);
      const go = (): boolean => {
        if (path.length === n) return !cycle || (n > 2 && has(path[n - 1]!, s)) || (n === 1);
        for (const { to } of adj.get(path[path.length - 1]!) ?? []) {
          if (used.has(to)) continue;
          used.add(to); path.push(to);
          if (go()) return true;
          used.delete(to); path.pop();
        }
        return false;
      };
      if (go()) return cycle ? [...path, s] : path;
    }
    return null;
  };
  return { cycle: n >= 3 ? search(true) : null, path: search(false) };
}

/** Bipartite check by BFS 2-colouring (edge directions ignored). */
export function bipartite(g: Graph): { ok: boolean; parts: [number[], number[]]; conflict?: [number, number] } {
  const adj = adjacency({ ...g, directed: false });
  const col: Record<number, number> = {};
  for (const s of [...g.vertices].sort((a, b) => a - b)) {
    if (s in col) continue;
    col[s] = 0;
    const q = [s];
    while (q.length) {
      const v = q.shift()!;
      for (const { to } of adj.get(v) ?? []) {
        if (!(to in col)) { col[to] = 1 - col[v]!; q.push(to); }
        else if (col[to] === col[v]) return { ok: false, parts: [[], []], conflict: [v, to] };
      }
    }
  }
  const V = [...g.vertices].sort((a, b) => a - b);
  return { ok: true, parts: [V.filter((v) => col[v] === 0), V.filter((v) => col[v] === 1)] };
}

/** Floyd–Warshall all-pairs distances (reference for tests). */
export function floyd(g: Graph): Map<number, Map<number, number>> {
  const V = g.vertices;
  const d = new Map(V.map((a) => [a, new Map(V.map((b) => [b, a === b ? 0 : Infinity]))]));
  for (const { u, v, w } of g.edges) {
    d.get(u)!.set(v, Math.min(d.get(u)!.get(v)!, w));
    if (!g.directed) d.get(v)!.set(u, Math.min(d.get(v)!.get(u)!, w));
  }
  for (const k of V) for (const i of V) for (const j of V) {
    const x = d.get(i)!.get(k)! + d.get(k)!.get(j)!;
    if (x < d.get(i)!.get(j)!) d.get(i)!.set(j, x);
  }
  return d;
}

// ---------- text edge list ----------
/** Parse "u v [w]" per line; a single number declares an isolated vertex. */
export function parseEdgeList(text: string, directed: boolean): { g: Graph; errors: { line: number; msg: Msg }[] } {
  const vs = new Set<number>(), edges: Edge[] = [], errors: { line: number; msg: Msg }[] = [];
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) return;
    const parts = line.split(/[\s,;]+/).map(Number);
    if (parts.some((x) => !Number.isFinite(x)) || parts.length > 3 || !Number.isInteger(parts[0]) || (parts.length > 1 && !Number.isInteger(parts[1]))) {
      errors.push({ line: i + 1, msg: M('очікується «u v вага»', 'expected "u v weight"') }); return;
    }
    const [u, v, w = 1] = parts as [number, number?, number?];
    if (u < 1 || (v !== undefined && v < 1) || u > 99 || (v !== undefined && v > 99)) { errors.push({ line: i + 1, msg: M('номери вершин 1…99', 'vertex numbers 1…99') }); return; }
    vs.add(u);
    if (v === undefined) return;
    if (u === v) { errors.push({ line: i + 1, msg: M('петлі не підтримуються', 'loops are not supported') }); return; }
    vs.add(v);
    const dup = edges.findIndex((e) => (e.u === u && e.v === v) || (!directed && e.u === v && e.v === u));
    if (dup >= 0) { errors.push({ line: i + 1, msg: M('кратне ребро', 'duplicate edge') }); return; }
    edges.push({ u, v, w });
  });
  return { g: { vertices: [...vs].sort((a, b) => a - b), edges, directed }, errors };
}
export const edgeListText = (g: Graph) => {
  const iso = g.vertices.filter((v) => !g.edges.some((e) => e.u === v || e.v === v));
  return [...g.edges.map((e) => `${e.u} ${e.v} ${e.w}`), ...iso.map(String)].join('\n');
};
