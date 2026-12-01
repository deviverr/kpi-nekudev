// Automatic top-down layout of a program tree into ГОСТ 19.701 / ISO 5807 shapes with orthogonal connectors.
import { parseFragment, show, type Expr } from './c-ast';
import { funcTitle, type Func, type Node, type Program } from './tree';

export type ShapeType = 'term' | 'proc' | 'pre' | 'io' | 'dec' | 'hex' | 'lim1' | 'lim2' | 'conn';
export interface Shape { key: string; node: string; part?: 'step' | `case${number}`; type: ShapeType; x: number; y: number; w: number; h: number; text: string[]; desc: string }
export interface Line { pts: [number, number][]; arrow: boolean; dashed?: boolean }
export interface Label { x: number; y: number; s: string; anchor: 'start' | 'middle' | 'end' }
export interface CommentBox { node: string; x: number; y: number; w: number; h: number; text: string[] }
export interface Layout { w: number; h: number; shapes: Shape[]; lines: Line[]; labels: Label[]; comments: CommentBox[] }

export interface Words { start: string; end: string; yes: string; no: string; input: string; output: string; ret: string; or: string; loop: string; step: string }
export const WORDS: Record<'uk' | 'en', Words> = {
  uk: { start: 'Початок', end: 'Кінець', yes: 'так', no: 'ні', input: 'Ввести', output: 'Вивести', ret: 'Повернути', or: 'або', loop: 'Цикл', step: 'крок' },
  en: { start: 'Start', end: 'End', yes: 'yes', no: 'no', input: 'Input', output: 'Output', ret: 'Return', or: 'or', loop: 'Loop', step: 'step' },
};
export interface LayoutOpts { words: Words; forStyle?: 'limit' | 'hex'; pageH?: number; inFunc?: boolean; /** loop-limit counter of one chart */ ctr?: { loop: number } }

export const FONT = 13, CH = 7.4, LH = 16;
const PADX = 12, PADY = 8, GAP = 24, MINW = 104, HG = 28, MAXCH = 26, DEC_MAXCH = 22, CMT_MAXCH = 22;

/**
 * Break points of a label line. 'words': after a space, comma or semicolon. 'args': only after a top-level comma
 * (outside brackets), i.e. between the items of «Вивести a, "b", c». Never inside a string or char literal.
 */
function tokens(para: string, mode: 'words' | 'args'): string[] {
  const out: string[] = [];
  let cur = '', q = '', depth = 0;
  for (let i = 0; i < para.length; i++) {
    const ch = para[i]!;
    cur += ch;
    if (q) {
      if (ch === '\\' && i + 1 < para.length) { cur += para[++i]; continue; }
      if (ch === q) q = '';
      continue;
    }
    if (ch === '"' || ch === "'") { q = ch; continue; }
    if (ch === '(' || ch === '[') depth++;
    else if ((ch === ')' || ch === ']') && depth > 0) depth--;
    const cut = mode === 'words' ? ch === ' ' || ch === ',' || ch === ';' : ch === ',' && depth === 0;
    if (cut) {
      if (mode === 'args') while (para[i + 1] === ' ') cur += para[++i];
      out.push(cur); cur = '';
    }
  }
  if (cur) out.push(cur);
  return out;
}
const hasLiteral = (t: string) => /["']/.test(t);

/**
 * Wrap a label to lines of at most `max` characters. String literals are never broken (a line may then be longer).
 * mode 'args' (input/output blocks) breaks only between the items; an item that alone is too long is wrapped by words.
 */
export function wrapText(s: string, max: number, mode: 'words' | 'args' = 'words'): string[] {
  const out: string[] = [];
  for (const para of s.split('\n')) {
    let line = '';
    const push = () => { if (line.trim()) out.push(line.trimEnd()); line = ''; };
    for (const tok of tokens(para, mode)) {
      if ((line + tok).trimEnd().length <= max) { line += tok; continue; }
      push();
      const w = tok.trimStart();
      if (w.trimEnd().length <= max) { line = w; continue; }
      if (mode === 'args') {
        const sub = wrapText(w, max, 'words');
        out.push(...sub.slice(0, -1));
        line = sub[sub.length - 1]! + (/\s$/.test(w) ? ' ' : '');
        continue;
      }
      if (hasLiteral(w)) { line = w; continue; }
      let r = w;
      while (r.trimEnd().length > max) { out.push(r.slice(0, max)); r = r.slice(max); }
      line = r;
    }
    if (line.trim() || !out.length) out.push(line.trimEnd());
  }
  return out;
}
const textW = (lines: string[]) => Math.max(0, ...lines.map((l) => l.length)) * CH;

/** Readable label for a block: types stripped from declarations, scanf/printf as «Ввести n» / «Вивести s», ≤ ≥ ≠. */
export function labelOf(n: Node, part: 'main' | 'step', w: Words): string {
  const pretty = (s: string) => s.replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠');
  const strip = (s: string) => {
    try { const f = parseFragment(s, 'simple'); if (f.k === 'decl') return s.replace(/^\s*((const|unsigned|signed|static|long|short|int|double|float|char|bool|_Bool)\s+)+/, ''); } catch { /* raw */ }
    return s;
  };
  switch (n.k) {
    case 'stmt': {
      if (n.kind === 'in' || n.kind === 'out') {
        try {
          const f = parseFragment(n.code, 'simple');
          if (f.k === 'expr' && f.e.k === 'call') {
            const c = f.e;
            if (c.name === 'scanf') return `${w.input} ${c.args.slice(1).map((a) => (a.k === 'un' && a.op === '&' ? srcOf(a.e) : srcOf(a))).join(', ')}`;
            if (c.name === 'getchar') return `${w.input} ${w === WORDS.uk ? 'символ' : 'char'}`;
            if (c.name === 'printf') return `${w.output} ${printfItems(c.args).join(', ')}`;
            if (c.name === 'puts') return `${w.output} ${c.args[0] ? srcOf(c.args[0]) : ''}`;
            if (c.name === 'putchar') return `${w.output} ${c.args[0] ? srcOf(c.args[0]) : ''}`;
          }
        } catch { /* fall through */ }
      }
      return pretty(strip(n.code));
    }
    case 'ret': return w.end;
    case 'jump': return n.kind;
    case 'if': case 'while': case 'do': case 'switch': return pretty(n.cond);
    case 'for':
      if (part === 'step') return pretty(n.step);
      return pretty([strip(n.init), n.cond].filter((s) => s.trim()).join('; '));
  }
}
const srcOf = (e: Parameters<typeof show>[0]) => show(e, 2);

/**
 * Items of an output block for printf: literal text of the format (specifiers removed, whitespace collapsed) interleaved
 * with the arguments, e.g. printf("avg = %.2f\\n", s / c) → ['"avg ="', 's / c'].
 */
export function printfItems(args: Parameters<typeof show>[0][]): string[] {
  const f = args[0];
  if (!f || f.k !== 'str') return args.map(srcOf);
  const rest = args.slice(1).map(srcOf);
  const out: string[] = [];
  const parts = f.v.split(/%[-+ 0#]*(?:\d+|\*)?(?:\.(?:\d+|\*))?(?:hh|h|ll|l|L|z|j|t)?[diouxXfFeEgGaAcsp]/);
  parts.forEach((p, i) => {
    const t = p.replace(/%%/g, '%').replace(/\s+/g, ' ').trim();
    if (t) out.push(`"${t}"`);
    if (i < parts.length - 1 && rest[i] !== undefined) out.push(rest[i]!);
  });
  out.push(...rest.slice(parts.length - 1));
  return out.length ? out : ['""'];
}

/** Bound of a counting for loop written as «i < n» etc.: the last value i takes. */
function lastValue(op: string, b: Expr): string | null {
  const minus = (e: Expr, k: number): string => {
    if (e.k === 'num' && !e.f) return String(e.v - k);
    if (e.k === 'bin' && (e.op === '+' || e.op === '-') && e.r.k === 'num' && !e.r.f) {
      const r = (e.op === '+' ? e.r.v : -e.r.v) - k;
      return r === 0 ? show(e.l, 12) : `${show(e.l, 12)} ${r > 0 ? '+' : '−'} ${Math.abs(r)}`;
    }
    return `${show(e, 13)} ${k > 0 ? '−' : '+'} ${Math.abs(k)}`;
  };
  if (op === '<') return minus(b, 1);
  if (op === '>') return minus(b, -1);
  if (op === '<=' || op === '>=') return show(b, 12);
  return null;
}

/**
 * Range of a counting for loop: «i = 0..n − 1», «i = 10..1, крок −1», «i = 0..8, крок 2». null when the loop is not
 * of the form «v = a; v <op> b; v++ / v-- / v += k / v -= k».
 */
export function loopRange(n: Extract<Node, { k: 'for' }>, w: Words): string | null {
  try {
    const init = parseFragment(n.init, 'simple');
    let v = '', a: Expr | undefined;
    if (init.k === 'decl' && init.items.length === 1 && init.items[0]!.init && init.items[0]!.size === undefined) { v = init.items[0]!.name; a = init.items[0]!.init; }
    else if (init.k === 'expr' && init.e.k === 'asg' && init.e.op === '=' && init.e.l.k === 'id') { v = init.e.l.name; a = init.e.r; }
    if (!v || !a) return null;
    const c = parseFragment(n.cond, 'expr'), st = parseFragment(n.step, 'expr');
    if (c.k !== 'expr' || st.k !== 'expr') return null;
    const flip: Record<string, string> = { '<': '>', '>': '<', '<=': '>=', '>=': '<=' };
    let op = '', b: Expr | undefined;
    const e = c.e;
    if (e.k === 'bin' && flip[e.op]) {
      if (e.l.k === 'id' && e.l.name === v) { op = e.op; b = e.r; }
      else if (e.r.k === 'id' && e.r.name === v) { op = flip[e.op]!; b = e.l; }
    }
    if (!b) return null;
    const s = st.e;
    let d = 0;
    if ((s.k === 'post' || s.k === 'un') && s.e.k === 'id' && s.e.name === v && (s.op === '++' || s.op === '--')) d = s.op === '++' ? 1 : -1;
    else if (s.k === 'asg' && s.l.k === 'id' && s.l.name === v && s.r.k === 'num' && !s.r.f && (s.op === '+=' || s.op === '-=')) d = s.op === '+=' ? s.r.v : -s.r.v;
    else if (s.k === 'asg' && s.op === '=' && s.l.k === 'id' && s.l.name === v && s.r.k === 'bin' && (s.r.op === '+' || s.r.op === '-') && s.r.l.k === 'id' && s.r.l.name === v && s.r.r.k === 'num' && !s.r.r.f) d = s.r.op === '+' ? s.r.r.v : -s.r.r.v;
    if (!d || (d > 0) !== (op === '<' || op === '<=')) return null;
    const last = lastValue(op, b);
    if (last === null) return null;
    const pretty = (x: string) => x.replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠');
    return pretty(`${v} = ${show(a, 2)}..${last}`) + (d === 1 ? '' : `, ${w.step} ${d < 0 ? '−' : ''}${Math.abs(d)}`);
  } catch { return null; }
}

/** Texts of the ISO 5807 loop-limit pair: both carry the loop name, the opening one also the range (or the header). */
export function loopLimitText(n: Extract<Node, { k: 'for' }>, k: number, w: Words): { top: string; bottom: string } {
  const name = `${w.loop} ${k}`;
  const range = loopRange(n, w);
  const header = range ?? [labelOf(n, 'main', w), n.step.trim() ? labelOf(n, 'step', w) : ''].filter(Boolean).join('; ');
  return { top: header ? `${name}: ${header}` : name, bottom: name };
}

/** A break/continue leaving a block at (x, y); the enclosing loop or switch draws the line to its target. */
interface Jump { kind: 'break' | 'continue'; x: number; y: number }
interface Lay { l: number; r: number; h: number; term: boolean; shapes: Shape[]; lines: Line[]; labels: Label[]; comments: CommentBox[]; jumps: Jump[] }
const empty = (): Lay => ({ l: 0, r: 0, h: 0, term: false, shapes: [], lines: [], labels: [], comments: [], jumps: [] });
function shift(L: Lay, dx: number, dy: number): Lay {
  for (const s of L.shapes) { s.x += dx; s.y += dy; }
  for (const j of L.jumps) { j.x += dx; j.y += dy; }
  for (const c of L.comments) { c.x += dx; c.y += dy; }
  for (const l of L.lines) l.pts = l.pts.map(([x, y]) => [x + dx, y + dy]);
  for (const t of L.labels) { t.x += dx; t.y += dy; }
  L.l += dx; L.r += dx;
  return L;
}
function merge(into: Lay, ...from: Lay[]) {
  for (const f of from) { into.shapes.push(...f.shapes); into.lines.push(...f.lines); into.labels.push(...f.labels); into.comments.push(...f.comments); into.jumps.push(...f.jumps); }
}
/** Remove and return the pending jumps of one kind. */
function take(L: Lay, kind: Jump['kind']): Jump[] {
  const out = L.jumps.filter((j) => j.kind === kind);
  L.jumps = L.jumps.filter((j) => j.kind !== kind);
  return out;
}
/** True when a horizontal segment at y between x1 and x2 crosses no shape or comment of L. */
function clearH(L: Lay, y: number, x1: number, x2: number): boolean {
  const a = Math.min(x1, x2) + 1, b = Math.max(x1, x2) - 1;
  const hit = (x: number, yy: number, w: number, h: number) => yy - 3 < y && y < yy + h + 3 && x < b && a < x + w;
  return !L.shapes.some((s) => hit(s.x, s.y, s.w, s.h)) && !L.comments.some((c) => hit(c.x, c.y, c.w + 8, c.h));
}

function shapeSize(type: ShapeType, text: string[]): { w: number; h: number } {
  const tw = textW(text), th = text.length * LH;
  switch (type) {
    case 'term': return { w: Math.max(MINW, tw + 2 * PADX + 16), h: Math.max(34, th + 12) };
    case 'dec': { const H = Math.max(50, th + 32); return { w: Math.max(MINW + 16, tw / (1 - th / H) + 28), h: H }; }
    case 'io': return { w: Math.max(MINW, tw + 2 * PADX + 24), h: Math.max(36, th + 2 * PADY) };
    case 'pre': return { w: Math.max(MINW, tw + 2 * PADX + 20), h: Math.max(36, th + 2 * PADY) };
    case 'hex': return { w: Math.max(MINW, tw + 2 * PADX + 28), h: Math.max(38, th + 2 * PADY) };
    case 'lim1': case 'lim2': return { w: Math.max(MINW, tw + 2 * PADX + 12), h: Math.max(38, th + 2 * PADY + 4) };
    case 'conn': return { w: 26, h: 26 };
    default: return { w: Math.max(MINW, tw + 2 * PADX), h: Math.max(36, th + 2 * PADY) };
  }
}

function mkShape(key: string, node: string, type: ShapeType, label: string, desc: string, part?: Shape['part']): Shape {
  const text = type === 'conn' ? [label] : wrapText(label, type === 'dec' ? DEC_MAXCH : MAXCH, type === 'io' ? 'args' : 'words');
  const { w, h } = shapeSize(type, text);
  return { key, node, type, x: -w / 2, y: 0, w, h, text, desc, ...(part ? { part } : {}) };
}

function commentFor(node: string, text: string): CommentBox {
  const t = wrapText(text, CMT_MAXCH);
  return { node, x: 0, y: 0, w: textW(t) + 10, h: t.length * LH + 8, text: t };
}

/** Comment to the right of a shape: dashed connector + bracket. Returns the extra right extent. */
function commentRight(L: Lay, s: Shape, text: string | undefined) {
  if (!text) return;
  const c = commentFor(s.node, text);
  const sy = s.y + s.h / 2;
  const sx = s.type === 'io' ? s.x + s.w - 6 : s.x + s.w;
  c.x = s.x + s.w + 20; c.y = sy - c.h / 2;
  L.lines.push({ pts: [[sx, sy], [c.x, sy]], arrow: false, dashed: true });
  L.comments.push(c);
  L.r = Math.max(L.r, c.x + c.w);
}

function simple(key: string, node: string, type: ShapeType, label: string, comment: string | undefined, term = false): Lay {
  const L = empty();
  const s = mkShape(key, node, type, label, label);
  L.shapes.push(s);
  L.l = s.x; L.r = s.x + s.w;
  if (comment) {
    const c = commentFor(node, comment);
    if (c.h > s.h) { const off = (c.h - s.h) / 2; s.y = off; L.lines.push({ pts: [[0, 0], [0, off]], arrow: false }); }
  }
  commentRight(L, s, comment);
  L.h = Math.max(s.y + s.h, ...L.comments.map((c) => c.y + c.h));
  if (L.h > s.y + s.h) L.lines.push({ pts: [[0, s.y + s.h], [0, L.h]], arrow: false });
  L.term = term;
  return L;
}

/** Comment above a compound shape (its side vertices are busy). Returns the vertical space used. */
function commentAbove(L: Lay, text: string | undefined): { space: number; attach: (s: Shape) => void } {
  if (!text) return { space: 0, attach: () => {} };
  const c = commentFor('', text);
  return {
    space: c.h + 10,
    attach: (s) => {
      c.node = s.node;
      const ex = s.w / 4, ey = s.y + s.h / 4;
      c.x = ex + 18; c.y = 0;
      L.lines.push({ pts: [[ex, ey], [ex + 10, c.h / 2], [c.x, c.h / 2]], arrow: false, dashed: true });
      L.comments.push(c);
      L.r = Math.max(L.r, c.x + c.w);
    },
  };
}

function seq(list: Node[], o: LayoutOpts): Lay {
  const L = empty();
  let y = 0, prevTerm = false, first = true;
  for (const n of list) {
    const c = node(n, o);
    if (!first) { if (!prevTerm) L.lines.push({ pts: [[0, y], [0, y + GAP]], arrow: false }); y += GAP; }
    shift(c, 0, y);
    merge(L, c);
    L.l = Math.min(L.l, c.l); L.r = Math.max(L.r, c.r);
    y += c.h; prevTerm = c.term; first = false;
  }
  L.h = y; L.term = prevTerm;
  return L;
}

function node(n: Node, o: LayoutOpts): Lay {
  const w = o.words;
  switch (n.k) {
    case 'stmt': {
      const type: ShapeType = n.kind === 'in' || n.kind === 'out' ? 'io' : n.kind === 'call' ? 'pre' : 'proc';
      return simple(n.id, n.id, type, labelOf(n, 'main', w), n.comment);
    }
    case 'ret':
      if (o.inFunc) return simple(n.id, n.id, 'term', n.code ? `${w.ret} ${labelOf({ k: 'stmt', id: '', kind: 'proc', code: n.code }, 'main', w)}` : w.end, n.comment, true);
      return simple(n.id, n.id, 'term', w.end + (n.code && n.code !== '0' ? ` (${n.code})` : ''), n.comment, true);
    case 'jump': {
      const L = empty();
      L.lines.push({ pts: [[0, 0], [0, 10]], arrow: false });
      L.h = 10; L.term = true; L.jumps.push({ kind: n.kind, x: 0, y: 10 });
      return L;
    }
    case 'switch': return switchLay(n, o);
    case 'if': return ifLay(n, o);
    case 'while': return whileLay(n, o, 'dec');
    case 'for': return o.forStyle === 'hex' ? whileLay(n, o, 'hex') : forLimit(n, o);
    case 'do': return doLay(n, o);
  }
}

function ifLay(n: Extract<Node, { k: 'if' }>, o: LayoutOpts): Lay {
  const L = empty();
  const ca = commentAbove(L, n.comment);
  const y0 = ca.space;
  const D = mkShape(n.id, n.id, 'dec', labelOf(n, 'main', o.words), n.cond); D.y = y0;
  L.shapes.push(D);
  if (y0) L.lines.push({ pts: [[0, 0], [0, y0]], arrow: false });
  ca.attach(D);
  const T = seq(n.then, o), Ee = seq(n.else, o);
  const dw = D.w, dh = D.h, my = y0 + dh / 2;
  const xt = Math.min(-dw / 2, -HG / 2 - T.r), xe = Math.max(dw / 2, HG / 2 - Ee.l);
  const yb = y0 + dh + 12;
  L.lines.push({ pts: [[-dw / 2, my], [xt, my], [xt, yb]], arrow: false });
  L.lines.push({ pts: [[dw / 2, my], [xe, my], [xe, yb]], arrow: false });
  L.labels.push({ x: -dw / 2 - 4, y: my - 5, s: o.words.yes, anchor: 'end' }, { x: dw / 2 + 4, y: my - 5, s: o.words.no, anchor: 'start' });
  shift(T, xt, yb); shift(Ee, xe, yb);
  merge(L, T, Ee);
  const yj = yb + Math.max(T.h, Ee.h) + GAP * 0.75;
  // join: the left branch runs into the join point left to right (no arrow needed, ISO 5807 9.2), the right branch
  // runs right to left and gets the only arrow, so two arrowheads never meet head to head
  if (!T.term) L.lines.push({ pts: [[xt, yb + T.h], [xt, yj], [0, yj]], arrow: false });
  if (!Ee.term) L.lines.push({ pts: [[xe, yb + Ee.h], [xe, yj], [0, yj]], arrow: true });
  L.l = Math.min(-dw / 2, T.l, xt); L.r = Math.max(L.r, dw / 2, Ee.r, xe);
  L.h = yj; L.term = T.term && Ee.term;
  return L;
}

/**
 * Route breaks/continues of a loop body. `side` picks the rail: right first when the horizontal is free of shapes, else left.
 * to(j, x) returns the polyline from the rail x to the target.
 */
function routeJumps(L: Lay, js: Jump[], railR: number, railL: number, to: (rail: number) => [number, number][]) {
  // cost of a horizontal run: crossing a shape is much worse than crossing a line
  const cost = (y: number, x1: number, x2: number) => {
    const a = Math.min(x1, x2) + 0.5, b = Math.max(x1, x2) - 0.5;
    let n = clearH(L, y, x1, x2) ? 0 : 100;
    for (const l of L.lines) for (let i = 1; i < l.pts.length; i++) {
      const [px, py] = l.pts[i - 1]!, [qx, qy] = l.pts[i]!;
      if (px === qx && px > a && px < b && Math.min(py, qy) < y && y < Math.max(py, qy)) n++;
    }
    return n;
  };
  for (const j of js) {
    const right = cost(j.y, j.x, railR) <= cost(j.y, j.x, railL);
    const x = right ? railR : railL;
    L.lines.push({ pts: [[j.x, j.y], [x, j.y], ...to(x)], arrow: true });
    if (!right) L.l = Math.min(L.l, railL);
    else L.r = Math.max(L.r, railR);
  }
}

function whileLay(n: Extract<Node, { k: 'while' | 'for' }>, o: LayoutOpts, type: 'dec' | 'hex'): Lay {
  const L = empty();
  const ca = commentAbove(L, n.comment);
  const merge0 = type === 'dec' ? 18 : 0;
  const y0 = ca.space + merge0;
  const label = n.k === 'for' ? [n.init.replace(/^\s*((const|unsigned|signed|long|short|int|double|float|char)\s+)+/, ''), n.cond, n.step].filter((s) => s.trim()).join('; ').replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠') : labelOf(n, 'main', o.words);
  const D = mkShape(n.id, n.id, type, label, label); D.y = y0;
  L.shapes.push(D);
  if (y0) L.lines.push({ pts: [[0, 0], [0, y0]], arrow: false });
  ca.attach(D);
  const B = seq(n.body, o);
  const dw = D.w, dh = D.h;
  const yb = y0 + dh + GAP;
  L.lines.push({ pts: [[0, y0 + dh], [0, yb]], arrow: false });
  if (type === 'dec') L.labels.push({ x: 6, y: y0 + dh + 13, s: o.words.yes, anchor: 'start' }, { x: dw / 2 + 4, y: y0 + dh / 2 - 5, s: o.words.no, anchor: 'start' });
  shift(B, 0, yb); merge(L, B);
  const brks = take(L, 'break'), conts = take(L, 'continue');
  const yl = yb + B.h + GAP / 2;
  const xl = Math.min(-dw / 2, B.l) - HG / 2;
  const xr = Math.max(dw / 2, B.r, ...L.comments.map((c) => c.x + c.w)) + HG / 2;
  // continue joins the back line (left rail) that returns to the condition
  const back: [number, number][] = [];
  if (!B.term) back.push([0, yb + B.h], [0, yl], [xl, yl]);
  else if (conts.length) back.push([xl, Math.max(...conts.map((j) => j.y))]);
  if (back.length) {
    if (type === 'dec') back.push([xl, y0 - merge0 / 2], [0, y0 - merge0 / 2]);
    else back.push([xl, y0 + dh / 2], [-dw / 2, y0 + dh / 2]);
    L.lines.push({ pts: back, arrow: true });
  }
  for (const j of conts) L.lines.push({ pts: [[j.x, j.y], [xl, j.y]], arrow: true });
  const ye = yl + GAP * 0.75;
  L.lines.push({ pts: [[dw / 2, y0 + dh / 2], [xr, y0 + dh / 2], [xr, ye], [0, ye]], arrow: true });
  L.l = xl; L.r = Math.max(L.r, xr);
  // break joins the exit line (right rail), or goes round the left side to the exit point
  routeJumps(L, brks, xr, xl - 12, (x) => (x === xr ? [] : [[x, ye], [0, ye]]));
  L.h = ye;
  return L;
}

function forLimit(n: Extract<Node, { k: 'for' }>, o: LayoutOpts): Lay {
  const L = empty();
  const ctr = (o.ctr ??= { loop: 0 });
  const names = loopLimitText(n, ++ctr.loop, o.words);
  const top = mkShape(n.id, n.id, 'lim1', names.top, names.top);
  L.shapes.push(top);
  L.l = top.x; L.r = top.x + top.w;
  commentRight(L, top, n.comment);
  const topH = Math.max(top.h, ...L.comments.map((c) => c.y + c.h));
  if (topH > top.h) L.lines.push({ pts: [[0, top.h], [0, topH]], arrow: false });
  const B = seq(n.body, o);
  let y = topH + GAP;
  L.lines.push({ pts: [[0, topH], [0, y]], arrow: false });
  shift(B, 0, y); merge(L, B);
  const brks = take(L, 'break'), conts = take(L, 'continue');
  y += B.h;
  const bot = mkShape(`${n.id}:end`, n.id, 'lim2', names.bottom, `${names.bottom}${n.step.trim() ? ` (${labelOf(n, 'step', o.words)})` : ''}`, 'step');
  if (!B.term || !n.body.length) L.lines.push({ pts: [[0, y], [0, y + (n.body.length ? GAP : 0)]], arrow: false });
  if (n.body.length) y += GAP;
  bot.y = y;
  L.shapes.push(bot);
  L.l = Math.min(L.l, B.l, bot.x); L.r = Math.max(L.r, B.r, bot.x + bot.w);
  L.h = y + bot.h;
  const xl = L.l - HG / 2, xr = L.r + HG / 2;
  // continue goes to the loop-limit end (the update step)
  if (conts.length) {
    const yc = bot.y - GAP / 2;
    if (B.term) L.lines.push({ pts: [[0, yc], [0, bot.y]], arrow: false });
    routeJumps(L, conts, xr, xl, (x) => [[x, yc], [0, yc]]);
  }
  // break leaves the loop below the loop-limit end
  if (brks.length) {
    const yx = L.h + GAP / 2;
    L.lines.push({ pts: [[0, L.h], [0, yx + 8]], arrow: false });
    routeJumps(L, brks, xr + (conts.length ? 12 : 0), xl - (conts.length ? 12 : 0), (x) => [[x, yx], [0, yx]]);
    L.h = yx + 8;
  }
  return L;
}

function doLay(n: Extract<Node, { k: 'do' }>, o: LayoutOpts): Lay {
  const L = empty();
  const y0 = 18;
  L.lines.push({ pts: [[0, 0], [0, y0]], arrow: false });
  const B = seq(n.body, o);
  shift(B, 0, y0); merge(L, B);
  const brks = take(L, 'break'), conts = take(L, 'continue');
  const yd = y0 + B.h + (n.body.length ? GAP : 0);
  if (n.body.length && !B.term) L.lines.push({ pts: [[0, y0 + B.h], [0, yd]], arrow: false });
  const D = mkShape(n.id, n.id, 'dec', labelOf(n, 'main', o.words), n.cond); D.y = yd;
  L.shapes.push(D);
  L.l = Math.min(B.l, D.x); L.r = Math.max(B.r, D.x + D.w);
  commentRight(L, D, n.comment);
  const dw = D.w, dh = D.h;
  const xl = Math.min(-dw / 2, B.l) - HG / 2;
  L.lines.push({ pts: [[-dw / 2, yd + dh / 2], [xl, yd + dh / 2], [xl, y0 / 2], [0, y0 / 2]], arrow: true });
  L.labels.push({ x: -dw / 2 - 4, y: yd + dh / 2 - 5, s: o.words.yes, anchor: 'end' }, { x: 6, y: yd + dh + 13, s: o.words.no, anchor: 'start' });
  L.l = xl;
  const bottom = Math.max(yd + dh, ...L.comments.map((c) => c.y + c.h));
  L.lines.push({ pts: [[0, yd + dh], [0, bottom + 10]], arrow: false });
  L.h = bottom + 10;
  const xr = L.r + HG / 2;
  // continue goes to the condition
  if (conts.length) {
    const yc = yd - GAP / 2;
    if (B.term) L.lines.push({ pts: [[0, yc], [0, yd]], arrow: false });
    routeJumps(L, conts, xr, xl - 12, (x) => [[x, yc], [0, yc]]);
  }
  if (brks.length) {
    const yx = L.h;
    L.lines.push({ pts: [[0, yx], [0, yx + 8]], arrow: false });
    routeJumps(L, brks, xr + (conts.length ? 12 : 0), xl - (conts.length ? 24 : 12), (x) => [[x, yx], [0, yx]]);
    L.h = yx + 8;
  }
  return L;
}

/** switch as a chain of decisions «x = 1?» (так → case body on the right, ні → next decision below). */
function switchLay(n: Extract<Node, { k: 'switch' }>, o: LayoutOpts): Lay {
  const L = empty();
  const w = o.words;
  const ca = commentAbove(L, n.comment);
  const y0 = ca.space;
  if (y0) L.lines.push({ pts: [[0, 0], [0, y0]], arrow: false });
  const cond = labelOf(n, 'main', w);
  const decs = n.cases.map((c, i) => {
    if (c.isDefault) return null;
    const lbl = `${cond} = ${c.vals.map((v) => v.replace(/!=/g, '≠')).join(` ${w.or} `)}?`;
    return mkShape(`${n.id}:c${i}`, n.id, 'dec', lbl, lbl, `case${i}`);
  });
  const Bs = n.cases.map((c) => seq(c.body, o));
  const hw = Math.max(...decs.map((d) => (d ? d.w / 2 : 0)));
  const xB = hw + 30 + Math.max(0, ...Bs.map((b) => -b.l));
  let prevD: Shape | null = null;
  let prevBottom = -Infinity, fall: number | null = null;
  const exits: number[] = [];
  let lastBottom = y0;
  n.cases.forEach((c, i) => {
    const B = Bs[i]!;
    let entry: number;
    const D = decs[i];
    if (D) {
      D.y = prevD ? Math.max(prevD.y + prevD.h + GAP * 0.75, prevBottom + 24 - D.h / 2) : y0;
      if (!prevD) ca.attach(D);
      L.shapes.push(D);
      if (prevD) {
        L.lines.push({ pts: [[0, prevD.y + prevD.h], [0, D.y]], arrow: false });
        L.labels.push({ x: 6, y: prevD.y + prevD.h + 13, s: w.no, anchor: 'start' });
      }
      entry = D.y + D.h / 2;
      L.lines.push({ pts: [[D.w / 2, entry], [xB, entry], [xB, entry + 14]], arrow: false });
      L.labels.push({ x: D.w / 2 + 4, y: entry - 5, s: w.yes, anchor: 'start' });
      prevD = D;
    } else {
      // default: the last «ні» goes down and right into the default body
      const pd = prevD as Shape | null;
      const from = pd ? pd.y + pd.h : y0;
      entry = Math.max(from + 18, prevBottom + 24);
      L.lines.push({ pts: [[0, from], [0, entry], [xB, entry], [xB, entry + 14]], arrow: false });
      if (pd) L.labels.push({ x: 6, y: from + 13, s: w.no, anchor: 'start' });
    }
    if (fall !== null) L.lines.push({ pts: [[xB, fall], [xB, entry]], arrow: false });
    const top = entry + 14;
    shift(B, xB, top); merge(L, B);
    const bottom = top + B.h;
    fall = null;
    if (!B.term) { if (c.brk || i === n.cases.length - 1) exits.push(bottom); else fall = bottom; }
    prevBottom = bottom;
    lastBottom = Math.max(lastBottom, bottom);
  });
  const hasDefault = n.cases.some((c) => c.isDefault);
  const pd = prevD as Shape | null;
  const yEnd = Math.max(lastBottom, pd ? pd.y + pd.h : 0) + GAP * 0.75;
  if (!hasDefault && pd) {
    L.lines.push({ pts: [[0, pd.y + pd.h], [0, yEnd]], arrow: false });
    L.labels.push({ x: 6, y: pd.y + pd.h + 13, s: w.no, anchor: 'start' });
  }
  const brks = take(L, 'break');
  const xE = Math.max(L.r, xB, ...Bs.map((b) => b.r), ...L.comments.map((c) => c.x + c.w)) + HG / 2;
  let useRail = brks.length > 0;
  for (const b of exits) {
    if (b === prevBottom) L.lines.push({ pts: [[xB, b], [xB, yEnd], [0, yEnd]], arrow: true });
    else { L.lines.push({ pts: [[xB, b], [xB, b + 8], [xE, b + 8]], arrow: false }); useRail = true; }
  }
  if (useRail) {
    const ys = [...brks.map((j) => j.y), ...exits.filter((b) => b !== prevBottom).map((b) => b + 8)];
    L.lines.push({ pts: [[xE, Math.min(...ys)], [xE, yEnd], [0, yEnd]], arrow: true });
    for (const j of brks) L.lines.push({ pts: [[j.x, j.y], [xE, j.y]], arrow: true });
    L.r = Math.max(L.r, xE);
  }
  L.l = Math.min(L.l, -hw);
  L.r = Math.max(L.r, xB, ...Bs.map((b) => b.r));
  L.term = hasDefault && !exits.length && !brks.length;
  L.h = L.term ? lastBottom : yEnd;
  return L;
}

const M = 20;

/** Stack items top-down; optionally split into columns joined by numbered connectors. */
function columns(items: Lay[], o: LayoutOpts): Layout {
  const cols: Lay[][] = [[]];
  let hAcc = 0;
  const pageH = o.pageH && o.pageH > 200 ? o.pageH : Infinity;
  for (const it of items) {
    const col = cols[cols.length - 1]!;
    if (col.length && hAcc + GAP + it.h + 60 > pageH) { cols.push([it]); hAcc = it.h + 60; }
    else { col.push(it); hAcc += (col.length > 1 ? GAP : 0) + it.h; }
  }
  const out: Layout & { jumps?: Jump[] } = { w: 0, h: 0, shapes: [], lines: [], labels: [], comments: [], jumps: [] };
  let x = M;
  cols.forEach((col, ci) => {
    const C = empty();
    let y = 0;
    if (ci > 0) {
      const c = mkShape(`conn-in-${ci}`, 'conn', 'conn', String(ci), String(ci)); c.y = 0;
      C.shapes.push(c); C.l = Math.min(C.l, c.x); C.r = Math.max(C.r, c.x + c.w);
      C.lines.push({ pts: [[0, c.h], [0, c.h + GAP]], arrow: false });
      y = c.h + GAP;
    }
    col.forEach((it, i) => {
      if (i > 0) { if (!col[i - 1]!.term) C.lines.push({ pts: [[0, y], [0, y + GAP]], arrow: false }); y += GAP; }
      shift(it, 0, y); merge(C, it);
      C.l = Math.min(C.l, it.l); C.r = Math.max(C.r, it.r);
      y += it.h;
    });
    if (ci < cols.length - 1) {
      C.lines.push({ pts: [[0, y], [0, y + GAP]], arrow: false });
      const c = mkShape(`conn-out-${ci + 1}`, 'conn', 'conn', String(ci + 1), String(ci + 1)); c.y = y + GAP;
      C.shapes.push(c); y += GAP + c.h;
    }
    shift(C, x - C.l, M);
    merge(out as unknown as Lay, C);
    x += C.r - C.l + 48;
    out.h = Math.max(out.h, y + 2 * M);
  });
  out.w = x - 48 + M;
  // label measurements: keep labels inside
  for (const t of out.labels) out.w = Math.max(out.w, t.x + 30);
  delete out.jumps;
  return out;
}

/** Lay out main: Start, body, End. */
export function layout(p: Program, o: LayoutOpts): Layout {
  const mo = { ...o, inFunc: false, ctr: { loop: 0 } };
  const items: Lay[] = [simple('start', 'start', 'term', o.words.start, undefined)];
  for (const n of p.body) items.push(node(n, mo));
  const last = p.body[p.body.length - 1];
  if (!last || last.k !== 'ret') items.push(simple('end', 'end', 'term', o.words.end, undefined, true));
  return columns(items, mo);
}

/** Lay out a user function: «name(params)», body, End / «Return …». */
export function layoutFunc(f: Func, o: LayoutOpts): Layout {
  const fo = { ...o, inFunc: true, ctr: { loop: 0 } };
  const items: Lay[] = [simple(`fstart:${f.name}`, `fstart:${f.name}`, 'term', funcTitle(f), undefined)];
  for (const n of f.body) items.push(node(n, fo));
  const last = f.body[f.body.length - 1];
  if (!last || last.k !== 'ret') items.push(simple(`fend:${f.name}`, `fend:${f.name}`, 'term', o.words.end, undefined, true));
  return columns(items, fo);
}

/** main first, then one chart per user function. */
export function layoutAll(p: Program, o: LayoutOpts): { key: string; title: string; L: Layout }[] {
  return [{ key: 'main', title: 'main', L: layout(p, o) }, ...(p.funcs ?? []).map((f) => ({ key: f.name, title: funcTitle(f), L: layoutFunc(f, o) }))];
}

/** Place several charts side by side (for export). */
export function combine(ls: Layout[], gap = 40): Layout {
  const out: Layout = { w: 0, h: 0, shapes: [], lines: [], labels: [], comments: [] };
  let x = 0;
  for (const L of ls) {
    out.shapes.push(...L.shapes.map((s) => ({ ...s, x: s.x + x })));
    out.lines.push(...L.lines.map((l) => ({ ...l, pts: l.pts.map(([a, b]) => [a + x, b] as [number, number]) })));
    out.labels.push(...L.labels.map((t) => ({ ...t, x: t.x + x })));
    out.comments.push(...L.comments.map((c) => ({ ...c, x: c.x + x })));
    out.h = Math.max(out.h, L.h);
    x += L.w + gap;
  }
  out.w = Math.max(0, x - gap);
  return out;
}

/** Axis-aligned boxes of every shape and comment, for overlap checks. */
export function boxes(L: Layout) {
  return [...L.shapes.map((s) => ({ key: s.key, x: s.x, y: s.y, w: s.w, h: s.h })), ...L.comments.map((c, i) => ({ key: `comment${i}`, x: c.x, y: c.y, w: c.w + 8, h: c.h }))];
}
