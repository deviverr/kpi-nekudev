// Automatic top-down layout of a program tree into ГОСТ 19.701 / ISO 5807 shapes with orthogonal connectors.
import { parseFragment, show } from './c-ast';
import type { Node, Program } from './tree';

export type ShapeType = 'term' | 'proc' | 'pre' | 'io' | 'dec' | 'hex' | 'lim1' | 'lim2' | 'conn';
export interface Shape { key: string; node: string; part?: 'step'; type: ShapeType; x: number; y: number; w: number; h: number; text: string[]; desc: string }
export interface Line { pts: [number, number][]; arrow: boolean; dashed?: boolean }
export interface Label { x: number; y: number; s: string; anchor: 'start' | 'middle' | 'end' }
export interface CommentBox { node: string; x: number; y: number; w: number; h: number; text: string[] }
export interface Layout { w: number; h: number; shapes: Shape[]; lines: Line[]; labels: Label[]; comments: CommentBox[] }

export interface Words { start: string; end: string; yes: string; no: string; input: string; output: string }
export const WORDS: Record<'uk' | 'en', Words> = {
  uk: { start: 'Початок', end: 'Кінець', yes: 'так', no: 'ні', input: 'Ввести', output: 'Вивести' },
  en: { start: 'Start', end: 'End', yes: 'yes', no: 'no', input: 'Input', output: 'Output' },
};
export interface LayoutOpts { words: Words; forStyle?: 'limit' | 'hex'; pageH?: number }

export const FONT = 13, CH = 7.4, LH = 16;
const PADX = 12, PADY = 8, GAP = 24, MINW = 104, HG = 28, MAXCH = 26, DEC_MAXCH = 22, CMT_MAXCH = 22;

export function wrapText(s: string, max: number): string[] {
  const out: string[] = [];
  for (const para of s.split('\n')) {
    let line = '';
    for (const word of para.split(/(?<=[ ,;])/)) {
      if ((line + word).trimEnd().length <= max) { line += word; continue; }
      if (line.trim()) out.push(line.trimEnd());
      let w = word;
      while (w.length > max) { out.push(w.slice(0, max)); w = w.slice(max); }
      line = w;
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
            if (c.name === 'printf') {
              const rest = c.args.slice(1).map(srcOf);
              const fmt = c.args[0]?.k === 'str' ? c.args[0].v.replace(/%[-+ 0#]*\d*(\.\d+)?[hlLz]*[a-zA-Z%]/g, '').replace(/\s+/g, ' ').trim() : '';
              return `${w.output} ${rest.length ? rest.join(', ') : `"${fmt}"`}`;
            }
            if (c.name === 'puts') return `${w.output} ${c.args[0] ? srcOf(c.args[0]) : ''}`;
            if (c.name === 'putchar') return `${w.output} ${c.args[0] ? srcOf(c.args[0]) : ''}`;
          }
        } catch { /* fall through */ }
      }
      return pretty(strip(n.code));
    }
    case 'ret': return w.end;
    case 'if': case 'while': case 'do': return pretty(n.cond);
    case 'for':
      if (part === 'step') return pretty(n.step);
      return pretty([strip(n.init), n.cond].filter((s) => s.trim()).join('; '));
  }
}
const srcOf = (e: Parameters<typeof show>[0]) => show(e, 2);

interface Lay { l: number; r: number; h: number; term: boolean; shapes: Shape[]; lines: Line[]; labels: Label[]; comments: CommentBox[] }
const empty = (): Lay => ({ l: 0, r: 0, h: 0, term: false, shapes: [], lines: [], labels: [], comments: [] });
function shift(L: Lay, dx: number, dy: number): Lay {
  for (const s of L.shapes) { s.x += dx; s.y += dy; }
  for (const c of L.comments) { c.x += dx; c.y += dy; }
  for (const l of L.lines) l.pts = l.pts.map(([x, y]) => [x + dx, y + dy]);
  for (const t of L.labels) { t.x += dx; t.y += dy; }
  L.l += dx; L.r += dx;
  return L;
}
function merge(into: Lay, ...from: Lay[]) {
  for (const f of from) { into.shapes.push(...f.shapes); into.lines.push(...f.lines); into.labels.push(...f.labels); into.comments.push(...f.comments); }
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

function mkShape(key: string, node: string, type: ShapeType, label: string, desc: string, part?: 'step'): Shape {
  const text = type === 'conn' ? [label] : wrapText(label, type === 'dec' ? DEC_MAXCH : MAXCH);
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
    case 'ret': return simple(n.id, n.id, 'term', w.end + (n.code && n.code !== '0' ? ` (${n.code})` : ''), n.comment, true);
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
  if (!T.term) L.lines.push({ pts: [[xt, yb + T.h], [xt, yj], [0, yj]], arrow: true });
  if (!Ee.term) L.lines.push({ pts: [[xe, yb + Ee.h], [xe, yj], [0, yj]], arrow: true });
  L.l = Math.min(-dw / 2, T.l, xt); L.r = Math.max(L.r, dw / 2, Ee.r, xe);
  L.h = yj; L.term = T.term && Ee.term;
  return L;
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
  const yl = yb + B.h + GAP / 2;
  const xl = Math.min(-dw / 2, B.l) - HG / 2;
  const xr = Math.max(dw / 2, B.r, ...L.comments.map((c) => c.x + c.w)) + HG / 2;
  if (!B.term) {
    const back: [number, number][] = [[0, yb + B.h], [0, yl], [xl, yl]];
    if (type === 'dec') back.push([xl, y0 - merge0 / 2], [0, y0 - merge0 / 2]);
    else back.push([xl, y0 + dh / 2], [-dw / 2, y0 + dh / 2]);
    L.lines.push({ pts: back, arrow: true });
  }
  const ye = yl + GAP * 0.75;
  L.lines.push({ pts: [[dw / 2, y0 + dh / 2], [xr, y0 + dh / 2], [xr, ye], [0, ye]], arrow: true });
  L.l = xl; L.r = Math.max(L.r, xr); L.h = ye;
  return L;
}

function forLimit(n: Extract<Node, { k: 'for' }>, o: LayoutOpts): Lay {
  const L = empty();
  const top = mkShape(n.id, n.id, 'lim1', labelOf(n, 'main', o.words), labelOf(n, 'main', o.words));
  L.shapes.push(top);
  L.l = top.x; L.r = top.x + top.w;
  commentRight(L, top, n.comment);
  const topH = Math.max(top.h, ...L.comments.map((c) => c.y + c.h));
  if (topH > top.h) L.lines.push({ pts: [[0, top.h], [0, topH]], arrow: false });
  const B = seq(n.body, o);
  let y = topH + GAP;
  L.lines.push({ pts: [[0, topH], [0, y]], arrow: false });
  shift(B, 0, y); merge(L, B);
  y += B.h;
  const stepLabel = labelOf(n, 'step', o.words) || ' ';
  const bot = mkShape(`${n.id}:end`, n.id, 'lim2', stepLabel, stepLabel, 'step');
  if (!B.term || !n.body.length) L.lines.push({ pts: [[0, y], [0, y + (n.body.length ? GAP : 0)]], arrow: false });
  if (n.body.length) y += GAP;
  bot.y = y;
  L.shapes.push(bot);
  L.l = Math.min(L.l, B.l, bot.x); L.r = Math.max(L.r, B.r, bot.x + bot.w);
  L.h = y + bot.h;
  return L;
}

function doLay(n: Extract<Node, { k: 'do' }>, o: LayoutOpts): Lay {
  const L = empty();
  const y0 = 18;
  L.lines.push({ pts: [[0, 0], [0, y0]], arrow: false });
  const B = seq(n.body, o);
  shift(B, 0, y0); merge(L, B);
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
  return L;
}

const M = 20;

/** Lay out the whole program: Start, body, End; optionally split into columns joined by connectors. */
export function layout(p: Program, o: LayoutOpts): Layout {
  const items: Lay[] = [simple('start', 'start', 'term', o.words.start, undefined)];
  for (const n of p.body) items.push(node(n, o));
  const last = p.body[p.body.length - 1];
  if (!last || last.k !== 'ret') items.push(simple('end', 'end', 'term', o.words.end, undefined, true));
  // split into columns
  const cols: Lay[][] = [[]];
  let hAcc = 0;
  const pageH = o.pageH && o.pageH > 200 ? o.pageH : Infinity;
  for (const it of items) {
    const col = cols[cols.length - 1]!;
    if (col.length && hAcc + GAP + it.h + 60 > pageH) { cols.push([it]); hAcc = it.h + 60; }
    else { col.push(it); hAcc += (col.length > 1 ? GAP : 0) + it.h; }
  }
  const out: Layout = { w: 0, h: 0, shapes: [], lines: [], labels: [], comments: [] };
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
  return out;
}

/** Axis-aligned boxes of every shape and comment, for overlap checks. */
export function boxes(L: Layout) {
  return [...L.shapes.map((s) => ({ key: s.key, x: s.x, y: s.y, w: s.w, h: s.h })), ...L.comments.map((c, i) => ({ key: `comment${i}`, x: c.x, y: c.y, w: c.w + 8, h: c.h }))];
}
