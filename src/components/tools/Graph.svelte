<!--
  Graph editor and algorithms (id `graph`).
  Props:
    lang: 'uk' | 'en'
    preset?: 'dijkstra' | 'mst' | 'bfs' | 'euler' | 'bipartite' | 'directed' | 'negative'   built-in example (default 'dijkstra')
    edges?: string        edge list "u v w" per line (overrides preset), a lone number = isolated vertex
    directed?: boolean    with `edges`
    algo?: 'bfs' | 'dfs' | 'dijkstra' | 'bellman' | 'prim' | 'kruskal'   ('bellman' = Bellman–Ford, works with negative weights)
    start?: number        start vertex
  Editing: click empty space = new vertex; click two vertices = edge; click an edge = edit weight;
  drag = move; keyboard: Tab to a vertex, Enter selects, arrows move, Delete removes. The text list is the accessible editor.
  Simple graphs only (no loops or multiple edges).
-->
<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { shortcut, isToolPage, CONTROL_SEL } from '../../tools/asd/keys';
  import {
    bfs, dfs, dijkstra, bellmanFord, prim, kruskal, adjMatrix, weightMatrix, incMatrix, degrees, components, strongComponents,
    euler, hamilton, bipartite, parseEdgeList, edgeListText, HAM_LIMIT, type AlgoResult, type Graph as G, type Msg,
  } from '../../tools/kdm/graph';
  import { toolUsed } from '../../lib/progress';

  type Algo = 'bfs' | 'dfs' | 'dijkstra' | 'bellman' | 'prim' | 'kruskal';
  let { lang, preset = 'dijkstra', edges: edges0 = '', directed: dir0 = false, algo: algo0 = 'dijkstra', start: start0 = 1 }:
    { lang: 'uk' | 'en'; preset?: string; edges?: string; directed?: boolean; algo?: Algo; start?: number } = $props();

  const T = {
    uk: {
      directed: 'Орієнтований', example: 'Приклад', list: 'Список ребер: «u v вага» в рядку', apply: 'Застосувати', clear: 'Очистити',
      hint: 'Клік по порожньому місцю — нова вершина; клік по двох вершинах — ребро; клік по ребру — вага; вершини можна перетягувати.',
      selV: 'Вершина', selE: 'Ребро', weight: 'Вага', del: 'Видалити', reverse: 'Змінити напрям', pick2: 'Оберіть другу вершину, щоб провести ребро.',
      algo: 'Алгоритм', start: 'Початкова вершина', run: 'Запустити', first: 'На початок', back: 'Назад', step: 'Крок', play: 'Відтворити', pause: 'Пауза', last: 'В кінець',
      stepN: 'Крок', of: 'з', line: 'рядок', table: 'Таблиця Дейкстри', bfTable: 'Відстані після кожного раунду (Δ: чи були зміни)', iter: 'ітерація', analysis: 'Матриці та властивості',
      adj: 'Матриця суміжності', wm: 'Матриця ваг', inc: 'Матриця інцидентності', deg: 'Степені вершин', comps: 'Компоненти зв’язності',
      weak: 'Компоненти слабкої зв’язності', strong: 'Компоненти сильної зв’язності', eul: 'Ейлерів граф', ham: 'Гамільтонів граф', bip: 'Дводольний граф',
      eCycle: 'є ейлерів цикл', ePath: 'є ейлерів ланцюг (але не цикл)', eNone: 'немає ейлерового циклу чи ланцюга',
      hCycle: 'гамільтонів цикл', hPath: 'гамільтонів ланцюг', hNone: 'немає', tooBig: `перевіряється лише для ≤ ${HAM_LIMIT} вершин`,
      bipYes: 'так, частини', bipNo: 'ні: непарний цикл через ребро', incNote: 'Для орграфа: 1 — ребро виходить з вершини, −1 — входить.',
      vertex: 'Вершина', edge: 'Ребро', graph: 'Граф', in: 'вх', out: 'вих', canvas: 'Полотно графа',
      names: { bfs: 'Пошук у ширину (BFS)', dfs: 'Пошук у глибину (DFS)', dijkstra: 'Алгоритм Дейкстри', bellman: 'Алгоритм Беллмана — Форда', prim: 'Алгоритм Прима', kruskal: 'Алгоритм Крускала' },
      presets: { dijkstra: 'Дейкстра', mst: 'Остовне дерево', bfs: 'Обхід', euler: 'Конверт (Ейлер)', bipartite: 'Дводольний', directed: 'Орграф', negative: 'Від’ємні ваги' },
      keys: 'Клавіші: → крок, ← назад, пробіл або P — відтворення/пауза, Home — на початок, End — в кінець (на кнопці пробіл натискає її).', legend: 'поточна · опрацьована · у черзі/стеку', yes: 'так', no: 'ні',
    },
    en: {
      directed: 'Directed', example: 'Example', list: 'Edge list: "u v weight" per line', apply: 'Apply', clear: 'Clear',
      hint: 'Click empty space for a new vertex; click two vertices for an edge; click an edge to edit its weight; drag vertices to move them.',
      selV: 'Vertex', selE: 'Edge', weight: 'Weight', del: 'Delete', reverse: 'Reverse', pick2: 'Pick a second vertex to draw an edge.',
      algo: 'Algorithm', start: 'Start vertex', run: 'Run', first: 'First', back: 'Back', step: 'Step', play: 'Play', pause: 'Pause', last: 'Last',
      stepN: 'Step', of: 'of', line: 'line', table: 'Dijkstra table', bfTable: 'Distances after each round (Δ: whether anything changed)', iter: 'iteration', analysis: 'Matrices and properties',
      adj: 'Adjacency matrix', wm: 'Weight matrix', inc: 'Incidence matrix', deg: 'Vertex degrees', comps: 'Connected components',
      weak: 'Weakly connected components', strong: 'Strongly connected components', eul: 'Eulerian', ham: 'Hamiltonian', bip: 'Bipartite',
      eCycle: 'has an Euler circuit', ePath: 'has an Euler trail (not a circuit)', eNone: 'no Euler circuit or trail',
      hCycle: 'Hamiltonian cycle', hPath: 'Hamiltonian path', hNone: 'none', tooBig: `checked only for ≤ ${HAM_LIMIT} vertices`,
      bipYes: 'yes, parts', bipNo: 'no: odd cycle through edge', incNote: 'Directed: 1 means the edge leaves the vertex, −1 means it enters.',
      vertex: 'Vertex', edge: 'Edge', graph: 'Graph', in: 'in', out: 'out', canvas: 'Graph canvas',
      names: { bfs: 'Breadth-first search (BFS)', dfs: 'Depth-first search (DFS)', dijkstra: 'Dijkstra’s algorithm', bellman: 'Bellman–Ford algorithm', prim: 'Prim’s algorithm', kruskal: 'Kruskal’s algorithm' },
      presets: { dijkstra: 'Dijkstra', mst: 'Spanning tree', bfs: 'Traversal', euler: 'Envelope (Euler)', bipartite: 'Bipartite', directed: 'Digraph', negative: 'Negative weights' },
      keys: 'Keys: → step, ← back, Space or P play/pause, Home first, End last (on a button Space presses it).', legend: 'current · processed · in queue/stack', yes: 'yes', no: 'no',
    },
  }[lang];
  const tr = (m: Msg) => m[lang];

  interface V { id: number; x: number; y: number }
  const PRESETS: Record<string, { directed: boolean; edges: string; pos: [number, number][] }> = {
    dijkstra: { directed: false, edges: '1 2 7\n1 3 9\n1 6 14\n2 3 10\n2 4 15\n3 4 11\n3 6 2\n4 5 6\n5 6 9', pos: [[70, 210], [190, 340], [250, 200], [420, 330], [530, 170], [300, 60]] },
    mst: { directed: false, edges: '1 2 4\n1 3 1\n2 3 2\n2 4 5\n3 4 8\n3 5 6\n4 5 3\n4 6 7\n5 6 9', pos: [[70, 200], [200, 70], [210, 320], [360, 160], [380, 330], [530, 220]] },
    bfs: { directed: false, edges: '1 2\n1 3\n2 4\n2 5\n3 6\n3 7\n5 8\n6 8', pos: [[300, 50], [170, 150], [430, 150], [90, 270], [240, 270], [360, 270], [510, 270], [300, 360]] },
    euler: { directed: false, edges: '1 2\n2 3\n3 4\n4 1\n1 3\n2 4\n3 5\n4 5', pos: [[200, 340], [400, 340], [400, 170], [200, 170], [300, 50]] },
    bipartite: { directed: false, edges: '1 4\n1 5\n2 4\n2 6\n3 5\n3 6\n3 4', pos: [[120, 80], [120, 200], [120, 320], [450, 80], [450, 200], [450, 320]] },
    directed: { directed: true, edges: '1 2 3\n1 3 8\n2 4 1\n3 2 2\n4 3 4\n4 5 2\n5 1 7', pos: [[90, 200], [250, 70], [250, 330], [430, 200], [560, 330]] },
    negative: { directed: true, edges: '1 2 2\n1 3 5\n3 2 -4\n2 4 3', pos: [[90, 200], [300, 90], [300, 320], [510, 200]] },
  };

  const W = 600, H = 400, RAD = 18;
  const circlePos = (i: number, n: number): [number, number] => [W / 2 + 150 * Math.cos((2 * Math.PI * i) / Math.max(n, 1) - Math.PI / 2), H / 2 + 150 * Math.sin((2 * Math.PI * i) / Math.max(n, 1) - Math.PI / 2)];

  let directed = $state(false);
  let verts = $state<V[]>([]);
  let edgeList = $state<{ u: number; v: number; w: number }[]>([]);
  let text = $state('');
  let textErr = $state<string[]>([]);
  let sel = $state<{ k: 'v'; id: number } | { k: 'e'; i: number } | null>(null);
  let algo = $state<Algo>(algo0);
  let startV = $state(start0);
  let result = $state<AlgoResult | null>(null);
  let si = $state(0);
  let playing = $state(false);
  let presetName = $state(edges0 ? '' : preset in PRESETS ? preset : 'dijkstra');
  let analysisOpen = $state(false);
  let svgEl: SVGSVGElement;

  function load(edgesText: string, isDirected: boolean, pos?: [number, number][]) {
    const { g, errors } = parseEdgeList(edgesText, isDirected);
    const old = new Map(verts.map((v) => [v.id, v]));
    directed = isDirected;
    verts = g.vertices.map((id, i) => {
      const p = pos?.[id - 1] ?? (old.get(id) ? [old.get(id)!.x, old.get(id)!.y] as [number, number] : circlePos(i, g.vertices.length));
      return { id, x: p[0], y: p[1] };
    });
    edgeList = g.edges;
    textErr = errors.map((e) => `${T.line} ${e.line}: ${tr(e.msg)}`);
    if (!verts.some((v) => v.id === startV)) startV = verts[0]?.id ?? 1;
    sel = null; stop(); result = null;
    if (!errors.length) text = edgeListText(graph());
  }
  function loadPreset(name: string) {
    const p = PRESETS[name];
    if (!p) return;
    verts = [];
    load(p.edges, p.directed, p.pos);
  }
  const graph = (): G => ({ vertices: verts.map((v) => v.id).sort((a, b) => a - b), edges: edgeList, directed });
  const g = $derived<G>({ vertices: verts.map((v) => v.id).sort((a, b) => a - b), edges: edgeList, directed });
  const pos = $derived(new Map(verts.map((v) => [v.id, v])));
  const weighted = $derived(edgeList.some((e) => e.w !== 1));

  function changed() { text = edgeListText(graph()); textErr = []; stop(); result = null; presetName = ''; }

  // ---------- editing ----------
  function svgPoint(e: PointerEvent | MouseEvent) {
    const pt = svgEl.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svgEl.getScreenCTM()!.inverse());
    return { x: Math.max(RAD, Math.min(W - RAD, p.x)), y: Math.max(RAD, Math.min(H - RAD, p.y)) };
  }
  function addVertex(x: number, y: number) {
    let id = 1;
    const used = new Set(verts.map((v) => v.id));
    while (used.has(id)) id++;
    if (id > 99) return;
    verts.push({ id, x, y });
    changed();
  }
  function addEdge(u: number, v: number) {
    const i = edgeList.findIndex((e) => (e.u === u && e.v === v) || (!directed && e.u === v && e.v === u));
    if (i >= 0) { sel = { k: 'e', i }; return; }
    edgeList.push({ u, v, w: 1 });
    sel = { k: 'e', i: edgeList.length - 1 };
    changed();
  }
  function clickVertex(id: number) {
    if (sel?.k === 'v' && sel.id !== id) addEdge(sel.id, id);
    else if (sel?.k === 'v' && sel.id === id) sel = null;
    else sel = { k: 'v', id };
  }
  function deleteSel() {
    if (!sel) return;
    if (sel.k === 'v') { const id = sel.id; verts = verts.filter((v) => v.id !== id); edgeList = edgeList.filter((e) => e.u !== id && e.v !== id); }
    else { const i = sel.i; edgeList = edgeList.filter((_, j) => j !== i); }
    sel = null;
    changed();
  }
  function reverseSel() {
    if (sel?.k !== 'e') return;
    const e = edgeList[sel.i]!;
    if (edgeList.some((x) => x.u === e.v && x.v === e.u)) return;
    edgeList[sel.i] = { u: e.v, v: e.u, w: e.w };
    changed();
  }
  function setWeight(val: string) {
    if (sel?.k !== 'e') return;
    const w = Number(val);
    if (!Number.isFinite(w)) return;
    edgeList[sel.i]!.w = w;
    changed();
  }
  function setDirected(d: boolean) {
    if (!d) {
      // drop reverse duplicates when turning a digraph into a graph
      const seen = new Set<string>();
      edgeList = edgeList.filter((e) => { const k = `${Math.min(e.u, e.v)}-${Math.max(e.u, e.v)}`; if (seen.has(k)) return false; seen.add(k); return true; });
    }
    directed = d;
    changed();
  }

  let drag: { id: number; x0: number; y0: number; moved: boolean } | null = null;
  let bgDown: { x: number; y: number } | null = null;
  function vDown(e: PointerEvent, id: number) {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    drag = { id, x0: e.clientX, y0: e.clientY, moved: false };
  }
  function vMove(e: PointerEvent) {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return;
    drag.moved = true;
    const p = svgPoint(e), v = verts.find((x) => x.id === drag!.id);
    if (v) { v.x = p.x; v.y = p.y; }
  }
  function vUp(e: PointerEvent) {
    if (!drag) return;
    e.stopPropagation();
    const d = drag;
    drag = null;
    if (!d.moved) clickVertex(d.id);
  }
  function bgPointerDown(e: PointerEvent) { bgDown = { x: e.clientX, y: e.clientY }; }
  function bgPointerUp(e: PointerEvent) {
    if (!bgDown) return;
    const moved = Math.hypot(e.clientX - bgDown.x, e.clientY - bgDown.y) > 5;
    bgDown = null;
    if (moved) return;
    if (sel) { sel = null; return; }
    const p = svgPoint(e);
    addVertex(p.x, p.y);
  }
  function vKey(e: KeyboardEvent, id: number) {
    const v = verts.find((x) => x.id === id)!;
    const d = e.shiftKey ? 2 : 10;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); clickVertex(id); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); sel = { k: 'v', id }; deleteSel(); }
    else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      if (e.key === 'ArrowLeft') v.x = Math.max(RAD, v.x - d);
      if (e.key === 'ArrowRight') v.x = Math.min(W - RAD, v.x + d);
      if (e.key === 'ArrowUp') v.y = Math.max(RAD, v.y - d);
      if (e.key === 'ArrowDown') v.y = Math.min(H - RAD, v.y + d);
    } else if (e.key === 'Escape') sel = null;
  }
  function eKey(e: KeyboardEvent, i: number) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sel = { k: 'e', i }; }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); sel = { k: 'e', i }; deleteSel(); }
    else if (e.key === 'Escape') sel = null;
  }

  // ---------- geometry ----------
  function edgeGeom(i: number) {
    const e = edgeList[i]!, a = pos.get(e.u), b = pos.get(e.v);
    if (!a || !b) return null;
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    const curved = directed && edgeList.some((x) => x.u === e.v && x.v === e.u);
    const off = curved ? 22 : 0, nx = -uy, ny = ux;
    const mx = (a.x + b.x) / 2 + nx * off, my = (a.y + b.y) / 2 + ny * off;
    const sx = a.x + ux * RAD + nx * off * 0.3, sy = a.y + uy * RAD + ny * off * 0.3;
    const ex = b.x - ux * (RAD + (directed ? 3 : 0)) + nx * off * 0.3, ey = b.y - uy * (RAD + (directed ? 3 : 0)) + ny * off * 0.3;
    const d = curved ? `M${sx},${sy} Q${2 * mx - (sx + ex) / 2},${2 * my - (sy + ey) / 2} ${ex},${ey}` : `M${sx},${sy} L${ex},${ey}`;
    const lx = mx + nx * 12, ly = my + ny * 12;
    return { d, lx, ly };
  }

  // ---------- algorithms ----------
  function run() {
    stop();
    const s = verts.some((v) => v.id === startV) ? startV : (verts[0]?.id ?? 1);
    const G0 = graph();
    result = algo === 'bfs' ? bfs(G0, s) : algo === 'dfs' ? dfs(G0, s) : algo === 'dijkstra' ? dijkstra(G0, s) : algo === 'bellman' ? bellmanFord(G0, s) : algo === 'prim' ? prim(G0, s) : kruskal(G0);
    si = 0;
    sel = null;
    toolUsed();
  }
  const step = $derived(result && result.steps.length ? result.steps[Math.min(si, result.steps.length - 1)]! : null);
  let timer: ReturnType<typeof setInterval> | undefined;
  function stop() { playing = false; clearInterval(timer); }
  function play() {
    if (!result) return;
    if (playing) { stop(); return; }
    if (si >= result.steps.length - 1) si = 0;
    playing = true;
    timer = setInterval(() => {
      if (!result || si >= result.steps.length - 1) { stop(); return; }
      si++;
    }, 900);
  }
  onDestroy(stop);
  const stepFwd = () => { if (result) { stop(); si = Math.min(result.steps.length - 1, si + 1); } };
  const stepBack = () => { if (result) { stop(); si = Math.max(0, si - 1); } };
  const toFirst = () => { stop(); si = 0; };
  const toLast = () => { if (result) { stop(); si = Math.max(0, result.steps.length - 1); } };
  // Shortcuts while focus is inside the tool, or with nothing focused on the tool's own page (listened on the document).
  // Fields, vertices/edges (arrows move them) and other tools keep their keys; Space on a button presses it, «P» plays.
  let root: HTMLDivElement;
  function toolKey(e: KeyboardEvent) {
    if (!result || !step || e.defaultPrevented) return;
    const t = e.target instanceof Element ? e.target : null;
    const a = shortcut({
      key: e.key, mod: e.altKey || e.ctrlKey || e.metaKey,
      inRoot: !!t && !!root && root.contains(t),
      onBody: !t || t === document.body || t === document.documentElement,
      isMain: isToolPage(location.pathname, 'graph'),
      inField: !!t?.closest('input, textarea, select, [contenteditable="true"]'),
      ownUse: !!t?.closest('.vx, .edge, summary'),
      onControl: !!t?.closest(CONTROL_SEL),
    });
    if (!a) return;
    e.preventDefault();
    if (a === 'next') stepFwd(); else if (a === 'prev') stepBack(); else if (a === 'start') toFirst(); else if (a === 'end') toLast(); else play();
  }
  onMount(() => { document.addEventListener('keydown', toolKey); return () => document.removeEventListener('keydown', toolKey); });

  const vClass = (id: number) => {
    const s = step?.vstate[id];
    return s ? `st-${s}` : '';
  };
  const eClass = (i: number) => {
    if (!step) return '';
    if (step.active === i) return 'e-active';
    if (step.tree.includes(i)) return 'e-tree';
    if (step.rejected?.includes(i)) return 'e-rej';
    return '';
  };

  // ---------- analysis ----------
  const an = $derived.by(() => {
    if (!analysisOpen) return null;
    return {
      adj: adjMatrix(g), wm: weightMatrix(g), inc: incMatrix(g), deg: degrees(g), comps: components(g),
      strong: directed ? strongComponents(g) : null, eul: euler(g), ham: hamilton(g), bip: bipartite(g),
    };
  });
  if (edges0) load(edges0, dir0); else loadPreset(presetName);
  const V = $derived(g.vertices);
  const uid = Math.random().toString(36).slice(2, 8);
</script>

<div class="gr" bind:this={root}>
  <div class="row top">
    <label class="inl">{T.example}
      <select bind:value={presetName} onchange={() => { loadPreset(presetName); if (presetName === 'negative' && algo === 'dijkstra') algo = 'bellman'; }}>
        <option value="" disabled>—</option>
        {#each Object.keys(PRESETS) as p}<option value={p}>{T.presets[p as keyof typeof T.presets]}</option>{/each}
      </select>
    </label>
    <label class="inl chk"><input type="checkbox" checked={directed} onchange={(e) => setDirected(e.currentTarget.checked)} /> {T.directed}</label>
  </div>

  <div class="work">
  <div class="left">
  <svg bind:this={svgEl} class="canvas" viewBox="0 0 {W} {H}" role="application" aria-label={T.canvas}
    onpointermove={vMove} onpointerup={vUp}>
    <defs>
      <marker id="arr-{uid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="arrow" /></marker>
      <marker id="arrh-{uid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="arrowh" /></marker>
    </defs>
    <rect class="bg" x="0" y="0" width={W} height={H} onpointerdown={bgPointerDown} onpointerup={bgPointerUp} role="presentation" />
    {#each edgeList as e, i (i + ':' + e.u + '-' + e.v)}
      {@const geo = edgeGeom(i)}
      {#if geo}
        <g class="edge {eClass(i)}" class:sel={sel?.k === 'e' && sel.i === i} role="button" tabindex="0"
          aria-label="{T.edge} {e.u}{directed ? '→' : '–'}{e.v}, {T.weight} {e.w}"
          onpointerdown={(ev) => ev.stopPropagation()} onpointerup={(ev) => { ev.stopPropagation(); sel = { k: 'e', i }; }} onkeydown={(ev) => eKey(ev, i)}>
          <path d={geo.d} class="hit" />
          <path d={geo.d} class="ln" marker-end={directed ? `url(#${eClass(i) === 'e-tree' || eClass(i) === 'e-active' ? 'arrh' : 'arr'}-${uid})` : undefined} />
          {#if weighted || (sel?.k === 'e' && sel.i === i)}
            <text x={geo.lx} y={geo.ly} class="wt" text-anchor="middle" dominant-baseline="middle">{e.w}</text>
          {/if}
        </g>
      {/if}
    {/each}
    {#each verts as v (v.id)}
      <g class="vx {vClass(v.id)}" class:sel={sel?.k === 'v' && sel.id === v.id} transform="translate({v.x},{v.y})" role="button" tabindex="0"
        aria-label="{T.vertex} {v.id}{step?.vlabel[v.id] ? ', ' + step.vlabel[v.id] : ''}"
        onpointerdown={(e) => vDown(e, v.id)} onpointermove={vMove} onpointerup={vUp} onkeydown={(e) => vKey(e, v.id)}>
        <circle r={RAD} />
        <text class="id" text-anchor="middle" dominant-baseline="central">{v.id}</text>
        {#if step?.vlabel[v.id]}<text class="lab" y={-RAD - 7} text-anchor="middle">{step.vlabel[v.id]}</text>{/if}
      </g>
    {/each}
  </svg>
  <p class="muted note">{T.hint}</p>

  {#if sel}
    <div class="row selbar" role="group" aria-label={sel.k === 'v' ? T.selV : T.selE}>
      {#if sel.k === 'v'}
        <span>{T.selV} {sel.id}. <span class="muted">{T.pick2}</span></span>
      {:else if edgeList[sel.i]}
        {@const e = edgeList[sel.i]!}
        <span>{T.selE} {e.u}{directed ? '→' : '–'}{e.v}</span>
        <label class="inl">{T.weight} <input type="number" class="num" value={e.w} oninput={(ev) => setWeight(ev.currentTarget.value)} /></label>
        {#if directed}<button type="button" onclick={reverseSel}>{T.reverse}</button>{/if}
      {/if}
      <button type="button" onclick={deleteSel}>{T.del}</button>
    </div>
  {/if}

  <details class="txt">
    <summary>{T.list}</summary>
    <textarea rows="6" bind:value={text} spellcheck="false" aria-label={T.list}></textarea>
    <div class="row">
      <button type="button" onclick={() => load(text, directed)}>{T.apply}</button>
      <button type="button" onclick={() => { text = ''; load('', directed); }}>{T.clear}</button>
    </div>
    {#if textErr.length}<ul class="bad errs" role="alert">{#each textErr as m}<li>{m}</li>{/each}</ul>{/if}
  </details>

  </div>
  <div class="right">
  <div class="row algo">
    <label class="inl">{T.algo}
      <select bind:value={algo} onchange={() => { stop(); result = null; }}>
        {#each Object.entries(T.names) as [k, name]}<option value={k}>{name}</option>{/each}
      </select>
    </label>
    {#if algo !== 'kruskal'}
      <label class="inl">{T.start}
        <select bind:value={startV} onchange={() => { stop(); result = null; }}>{#each V as v}<option value={v}>{v}</option>{/each}</select>
      </label>
    {/if}
    <button type="button" class="primary" onclick={run} disabled={!verts.length}>{T.run}</button>
  </div>

  {#if result}
    {#if result.error}
      <p class="bad" role="alert">{tr(result.error)}</p>
    {:else if step}
      <div class="row ctl" role="group" aria-label={T.names[algo]}>
        <button type="button" onclick={toFirst} disabled={si === 0} aria-label={T.first} aria-keyshortcuts="Home">⏮</button>
        <button type="button" onclick={stepBack} disabled={si === 0} aria-keyshortcuts="ArrowLeft">◀ {T.back}</button>
        <button type="button" class="primary" onclick={stepFwd} disabled={si >= result.steps.length - 1} aria-keyshortcuts="ArrowRight">{T.step} ▶</button>
        <button type="button" onclick={play} aria-pressed={playing} aria-keyshortcuts="Space P">{playing ? `⏸ ${T.pause}` : `▶ ${T.play}`}</button>
        <button type="button" onclick={toLast} disabled={si >= result.steps.length - 1} aria-label={T.last} aria-keyshortcuts="End">⏭</button>
        <span class="muted note">{T.stepN} {si + 1} {T.of} {result.steps.length}</span>
      </div>
      <p class="msg" aria-live="polite">{tr(step.msg)}</p>
      <dl class="info">
        {#each step.info as row}<dt>{tr(row.k)}</dt><dd>{row.v}</dd>{/each}
      </dl>
      <p class="muted note legend"><span class="sw st-cur"></span><span class="sw st-done"></span><span class="sw st-front"></span> {T.legend}</p>
      {#if result.table && (step.row ?? 0) > 0}
        <table class="dtab">
          <caption>{algo === 'bellman' ? T.bfTable : T.table}</caption>
          <thead><tr>{#each result.table.head as h}<th scope="col">{h}</th>{/each}</tr></thead>
          <tbody>
            {#each result.table.rows.slice(0, step.row) as r}
              <tr>{#each r.cells as c, j}<td class:mark={r.mark !== undefined && j === r.mark + 1}>{c}</td>{/each}</tr>
            {/each}
          </tbody>
        </table>
      {/if}
      {#if si === result.steps.length - 1}
        <ul class="sum">{#each result.summary as s}<li>{tr(s)}</li>{/each}</ul>
      {/if}
      <p class="muted note">{T.keys}</p>
    {/if}
  {/if}
  </div>
  </div>

  <details class="an" bind:open={analysisOpen}>
    <summary>{T.analysis}</summary>
    {#if an}
      <h3 class="sub">{T.adj}</h3>
      <table class="mx"><thead><tr><th></th>{#each V as v}<th scope="col">{v}</th>{/each}</tr></thead>
        <tbody>{#each an.adj as row, i}<tr><th scope="row">{V[i]}</th>{#each row as x}<td>{x}</td>{/each}</tr>{/each}</tbody></table>
      {#if weighted}
        <h3 class="sub">{T.wm}</h3>
        <table class="mx"><thead><tr><th></th>{#each V as v}<th scope="col">{v}</th>{/each}</tr></thead>
          <tbody>{#each an.wm as row, i}<tr><th scope="row">{V[i]}</th>{#each row as x, j}<td>{x === null ? (i === j ? '0' : '∞') : x}</td>{/each}</tr>{/each}</tbody></table>
      {/if}
      {#if edgeList.length}
        <h3 class="sub">{T.inc}</h3>
        <table class="mx"><thead><tr><th></th>{#each edgeList as e, j}<th scope="col" title="{e.u}{directed ? '→' : '–'}{e.v}">e<sub>{j + 1}</sub></th>{/each}</tr></thead>
          <tbody>{#each an.inc as row, i}<tr><th scope="row">{V[i]}</th>{#each row as x}<td>{x === -1 ? '−1' : x}</td>{/each}</tr>{/each}</tbody></table>
        <p class="muted note">{edgeList.map((e, j) => `e${j + 1} = (${e.u},${e.v})`).join(', ')}. {directed ? T.incNote : ''}</p>
      {/if}
      <h3 class="sub">{T.deg}</h3>
      <p class="mono">{V.map((v) => directed ? `${v}: ${T.in} ${an.deg[v]!.in}, ${T.out} ${an.deg[v]!.out}` : `deg(${v}) = ${an.deg[v]!.deg}`).join('; ')}</p>
      <h3 class="sub">{directed ? T.weak : T.comps} ({an.comps.length})</h3>
      <p class="mono">{an.comps.map((c) => `{${c.join(', ')}}`).join(' ')}</p>
      {#if an.strong}<h3 class="sub">{T.strong} ({an.strong.length})</h3><p class="mono">{an.strong.map((c) => `{${c.join(', ')}}`).join(' ')}</p>{/if}
      <h3 class="sub">{T.eul}</h3>
      <p>{an.eul.kind === 'cycle' ? T.eCycle : an.eul.kind === 'path' ? T.ePath : T.eNone}. <span class="muted">{tr(an.eul.reason)}</span>
        {#if an.eul.walk.length}<br /><span class="mono">{an.eul.walk.join(' → ')}</span>{/if}</p>
      <h3 class="sub">{T.ham}</h3>
      {#if an.ham}
        <p>{T.hCycle}: <span class="mono">{an.ham.cycle ? an.ham.cycle.join(' → ') : T.hNone}</span><br />
          {T.hPath}: <span class="mono">{an.ham.path ? an.ham.path.join(' → ') : T.hNone}</span></p>
      {:else}<p class="muted">{T.tooBig}</p>{/if}
      <h3 class="sub">{T.bip}</h3>
      <p>{#if an.bip.ok}{T.bipYes}: <span class="mono">{`{${an.bip.parts[0].join(', ')}}`}, {`{${an.bip.parts[1].join(', ')}}`}</span>
        {:else}{T.bipNo} <span class="mono">({an.bip.conflict?.[0]}, {an.bip.conflict?.[1]})</span>{/if}</p>
    {/if}
  </details>
</div>

<style>
  .gr { margin: 1rem 0; container-type: inline-size; }
  .work { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0 1.2rem; align-items: start; }
  .left, .right { min-width: 0; }
  @container (min-width: 900px) {
    .work { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); }
    .right .algo { margin-top: 0; }
  }
  @media (pointer: coarse) {
    .gr button, .gr select { min-height: 44px; min-width: 44px; }
    .chk { min-height: 44px; }
    .chk input { width: 24px; height: 24px; }
    details summary { min-height: 44px; display: flex; align-items: center; }
  }
  .top, .algo { margin: 0.4rem 0; }
  .inl { display: inline-flex; gap: 0.4rem; align-items: center; font-size: 0.92rem; flex-wrap: wrap; }
  .chk { cursor: pointer; }
  .note { font-size: 0.85rem; margin: 0.3rem 0; }
  .canvas { width: 100%; height: auto; display: block; border: 1px solid var(--line); border-radius: var(--radius); background: var(--bg); touch-action: none; user-select: none; color: var(--fg); max-height: 60vh; }
  .bg { fill: transparent; cursor: crosshair; }
  .edge { cursor: pointer; outline: none; }
  .edge .hit { stroke: transparent; stroke-width: 16; fill: none; }
  .edge .ln { stroke: var(--muted); stroke-width: 2; fill: none; }
  .edge .wt { fill: var(--fg); font: 600 14px var(--mono); paint-order: stroke; stroke: var(--bg); stroke-width: 4px; stroke-linejoin: round; }
  .edge.sel .ln, .edge:focus-visible .ln { stroke: var(--fg); stroke-width: 3; stroke-dasharray: 5 3; }
  .edge.e-tree .ln { stroke: var(--accent); stroke-width: 4.5; }
  .edge.e-active .ln { stroke: var(--accent); stroke-width: 3.5; stroke-dasharray: 7 4; }
  .edge.e-rej .ln { stroke: var(--bad); stroke-dasharray: 3 4; opacity: 0.8; }
  .arrow { fill: var(--muted); }
  .arrowh { fill: var(--accent); }
  .vx { cursor: grab; outline: none; }
  .vx circle { fill: var(--bg2); stroke: var(--fg); stroke-width: 2; }
  .vx .id { fill: var(--fg); font: 600 15px var(--sans); pointer-events: none; }
  .vx .lab { fill: var(--accent); font: 600 13px var(--mono); pointer-events: none; paint-order: stroke; stroke: var(--bg); stroke-width: 4px; }
  .vx.sel circle, .vx:focus-visible circle { stroke: var(--accent); stroke-width: 4; }
  .vx.st-cur circle { fill: var(--accent); stroke: var(--accent); }
  .vx.st-cur .id { fill: var(--accent-fg); }
  .vx.st-done circle { fill: color-mix(in srgb, var(--ok) 35%, var(--bg2)); stroke: var(--ok); }
  .vx.st-front circle { stroke: var(--accent); stroke-dasharray: 4 3; stroke-width: 3; }
  .vx.st-seen circle { stroke: var(--accent); }
  .selbar { margin: 0.4rem 0; padding: 0.4rem 0.6rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--bg2); font-size: 0.92rem; }
  .num { width: 5.5rem; }
  .txt textarea { width: 100%; display: block; margin: 0.3rem 0; color: var(--fg); }
  .errs { font-size: 0.88rem; margin: 0.3rem 0; padding-left: 1.2rem; }
  details summary { cursor: pointer; margin: 0.5rem 0; }
  .ctl { margin: 0.6rem 0 0.3rem; gap: 0.35rem; }
  .msg { border-left: 3px solid var(--accent); padding-left: 0.7rem; margin: 0.4rem 0; min-height: 1.6em; }
  .info { display: grid; grid-template-columns: max-content 1fr; gap: 0.15rem 0.8rem; font-size: 0.9rem; margin: 0.4rem 0; }
  .info dt { color: var(--muted); }
  .info dd { margin: 0; font-family: var(--mono); overflow-wrap: anywhere; }
  .legend { display: flex; align-items: center; gap: 0.3rem; }
  .sw { display: inline-block; width: 0.9rem; height: 0.9rem; border-radius: 50%; border: 2px solid var(--fg); }
  .sw.st-cur { background: var(--accent); border-color: var(--accent); }
  .sw.st-done { background: color-mix(in srgb, var(--ok) 35%, var(--bg2)); border-color: var(--ok); }
  .sw.st-front { border: 2px dashed var(--accent); }
  .dtab, .mx { font-variant-numeric: tabular-nums; font-size: 0.88rem; }
  .dtab td, .dtab th, .mx td, .mx th { text-align: center; padding: 0.15rem 0.45rem; }
  .dtab caption { text-align: left; color: var(--muted); font-size: 0.85rem; }
  .dtab td.mark { background: var(--accent); color: var(--accent-fg); font-weight: 700; }
  .sum { margin: 0.4rem 0; padding-left: 1.2rem; font-family: var(--mono); font-size: 0.9rem; }
  h3.sub { font-size: 0.95rem; margin: 0.8rem 0 0.2rem; }
  .mono { font-family: var(--mono); font-size: 0.9rem; overflow-wrap: anywhere; }
  @media (max-width: 480px) { .info { grid-template-columns: 1fr; } }
</style>
