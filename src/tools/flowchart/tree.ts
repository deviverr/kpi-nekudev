// Structured program tree (source of truth of the flowchart) and the C → tree parser.
import { lex, Cursor, CError, showSimple, show, parseFragment, type Msg, type Simple, type Comment } from './c-ast';

export type StmtKind = 'proc' | 'in' | 'out' | 'call';
export type Node =
  | { k: 'stmt'; id: string; kind: StmtKind; code: string; comment?: string }
  | { k: 'ret'; id: string; code: string; comment?: string }
  | { k: 'if'; id: string; cond: string; then: Node[]; else: Node[]; comment?: string }
  | { k: 'while'; id: string; cond: string; body: Node[]; comment?: string }
  | { k: 'do'; id: string; cond: string; body: Node[]; comment?: string }
  | { k: 'for'; id: string; init: string; cond: string; step: string; body: Node[]; comment?: string };
export type NodeK = Node['k'];

export interface Program {
  includes: string[];            // extra #include lines (stdio.h is always emitted)
  defines: { name: string; value: string }[];
  globals: string[];             // global declarations, executed before main
  prelude: string;               // other functions and prototypes, kept verbatim
  decls: string[];               // declarations without initializers, hoisted out of the chart ("int n", "double a[10]")
  body: Node[];
}

let seq = 0, pseq = 0;
/** Ids of blocks added in the editor. */
export const newId = () => `e${(++seq).toString(36)}`;
/** Ids of parsed blocks are deterministic (same on the server and in the browser). */
const pid = () => `p${(++pseq).toString(36)}`;

export type ParseResult = { ok: true; prog: Program } | { ok: false; line: number; msg: Msg };

const OUT_FUNCS = new Set(['printf', 'puts', 'putchar']);
const IN_FUNCS = new Set(['scanf', 'getchar']);

/** Classify an expression statement into a flowchart block kind. */
export function classify(s: Simple): StmtKind {
  if (s.k === 'expr' && s.e.k === 'call') {
    if (IN_FUNCS.has(s.e.name)) return 'in';
    if (OUT_FUNCS.has(s.e.name)) return 'out';
    return 'call';
  }
  return 'proc';
}

export function parseProgram(src: string): ParseResult {
  try { return { ok: true, prog: parse(src) }; }
  catch (e) { if (e instanceof CError) return { ok: false, line: e.line, msg: e.msg }; throw e; }
}

function parse(src: string): Program {
  pseq = 0;
  const { toks, comments, pre } = lex(src);
  const prog: Program = { includes: [], defines: [], globals: [], prelude: '', decls: [], body: [] };
  for (const p of pre) {
    let m: RegExpMatchArray | null;
    if ((m = p.text.match(/^#\s*include\s*([<"][^>"]+[>"])/))) { if (m[1] !== '<stdio.h>' && !prog.includes.includes(m[1]!)) prog.includes.push(m[1]!); }
    else if ((m = p.text.match(/^#\s*define\s+([A-Za-z_]\w*)(\(?)\s*(.*)$/))) {
      if (m[2]) throw new CError(p.line, { uk: 'Макроси з параметрами (#define F(x)) не підтримуються', en: 'Function-like macros (#define F(x)) are not supported' });
      prog.defines.push({ name: m[1]!, value: m[3]!.trim() });
    } else if (!/^#\s*(pragma|ifndef|ifdef|endif|if|else|undef)\b/.test(p.text) && p.text !== '#')
      throw new CError(p.line, { uk: `Директива ${p.text.split(/\s/)[0]} не підтримується`, en: `Directive ${p.text.split(/\s/)[0]} is not supported` });
  }
  const trailing = new Map<number, string>();
  for (const c of comments as Comment[]) if (c.trailing && c.text) trailing.set(c.line, c.text);

  const c = new Cursor(toks);
  const prelude: string[] = [];
  let found = false;
  while (!c.atEof()) {
    const start = c.cur;
    if (c.is('typedef') || c.is('struct') || c.is('enum') || c.is('union')) {
      // keep verbatim up to the matching ';' at depth 0
      let depth = 0;
      while (!c.atEof()) { const t = c.next(); if (t.v === '{') depth++; else if (t.v === '}') depth--; else if (t.v === ';' && depth === 0) break; }
      prelude.push(src.slice(start.pos, c.toks[c.i - 1]!.end));
      continue;
    }
    const type = c.typeName();
    let ptr = false; while (c.eat('*')) ptr = true;
    const nameTok = c.cur;
    if (nameTok.t !== 'id') c.fail('Очікувалося ім’я функції або змінної', 'Expected a function or variable name');
    if (c.peek().v === '(' && c.peek().t === 'op') {
      c.next(); c.next();
      let depth = 1;
      while (depth && !c.atEof()) { const t = c.next(); if (t.v === '(') depth++; else if (t.v === ')') depth--; }
      if (c.eat(';')) { prelude.push(src.slice(start.pos, c.toks[c.i - 1]!.end)); continue; }
      if (!c.is('{')) c.fail('Очікувалося тіло функції { … }', 'Expected a function body { … }');
      if (nameTok.v === 'main') {
        if (found) c.fail('Функцію main оголошено двічі', 'main is defined twice', nameTok);
        found = true;
        c.next();
        prog.body = block(c, prog, trailing, '}', true);
        c.expect('}');
      } else {
        let d = 0; const b0 = c.cur;
        do { const t = c.next(); if (t.v === '{') d++; else if (t.v === '}') d--; if (t.t === 'eof') c.fail('Незакрита функція', 'Unclosed function', b0); } while (d);
        prelude.push(src.slice(start.pos, c.toks[c.i - 1]!.end));
      }
      continue;
    }
    if (ptr) c.fail('Глобальні вказівники не підтримуються', 'Global pointers are not supported', nameTok);
    const items = c.declItems();
    c.expect(';');
    prog.globals.push(showSimple({ k: 'decl', type, items }));
  }
  if (!found) throw new CError(toks[toks.length - 1]!.line, { uk: 'Не знайдено функцію main', en: 'Function main was not found' });
  prog.prelude = prelude.join('\n\n');
  // the final `return 0;` of main is the "End" terminator
  const last = prog.body[prog.body.length - 1];
  if (last && last.k === 'ret' && !last.comment) prog.body.pop();
  return prog;
}

function block(c: Cursor, prog: Program, trailing: Map<number, string>, close: string, top: boolean): Node[] {
  const out: Node[] = [];
  while (!c.is(close) && !c.atEof()) stmt(c, prog, trailing, out, top);
  if (c.atEof()) c.fail('Не вистачає «}»', "Missing '}'");
  return out;
}

function withComment<T extends Node>(n: T, trailing: Map<number, string>, line: number): T {
  const t = trailing.get(line);
  if (t) { n.comment = t; trailing.delete(line); }
  return n;
}

/** Parse one statement into `out` (blocks are flattened). */
function stmt(c: Cursor, prog: Program, trailing: Map<number, string>, out: Node[], top: boolean) {
  const t = c.cur;
  const body = (): Node[] => {
    if (c.is('{')) { c.next(); const b = block(c, prog, trailing, '}', false); c.expect('}'); return b; }
    const b: Node[] = []; stmt(c, prog, trailing, b, false); return b;
  };
  const cond = (): string => { c.expect('('); const e = c.expr(); c.expect(')'); return show(e); };
  if (t.t === 'op' && t.v === ';') { c.next(); return; }
  if (t.t === 'op' && t.v === '{') { c.next(); out.push(...block(c, prog, trailing, '}', false)); c.expect('}'); return; }
  if (t.t === 'kw') {
    switch (t.v) {
      case 'if': {
        c.next(); const cnd = cond(); const hl = c.line(c.toks[c.i - 1]);
        const n: Node = { k: 'if', id: pid(), cond: cnd, then: [], else: [] };
        withComment(n, trailing, hl);
        n.then = body();
        if (c.eat('else')) n.else = body();
        out.push(n); return;
      }
      case 'while': {
        c.next(); const cnd = cond(); const hl = c.line(c.toks[c.i - 1]);
        const n: Node = withComment({ k: 'while', id: pid(), cond: cnd, body: [] }, trailing, hl);
        n.body = body(); out.push(n); return;
      }
      case 'do': {
        c.next(); const b = body(); c.expect('while'); const cnd = cond(); c.expect(';');
        out.push(withComment({ k: 'do', id: pid(), cond: cnd, body: b }, trailing, c.line(c.toks[c.i - 1]))); return;
      }
      case 'for': {
        c.next(); c.expect('(');
        const init = showSimple(c.simple()); c.expect(';');
        const cnd = c.is(';') ? '' : show(c.expr()); c.expect(';');
        const step = c.is(')') ? '' : show(c.expr()); c.expect(')');
        const n: Node = withComment({ k: 'for', id: pid(), init, cond: cnd, step, body: [] }, trailing, c.line(c.toks[c.i - 1]));
        n.body = body(); out.push(n); return;
      }
      case 'return': {
        c.next(); const code = c.is(';') ? '' : show(c.expr()); c.expect(';');
        out.push(withComment({ k: 'ret', id: pid(), code }, trailing, c.line(c.toks[c.i - 1]))); return;
      }
      case 'break': case 'continue':
        return c.fail(`${t.v} не можна показати структурованою блок-схемою; перепишіть умову циклу`, `${t.v} cannot be shown in a structured flowchart; rewrite the loop condition`);
      case 'switch': case 'case': case 'default':
        return c.fail('switch не підтримується; використайте if / else if', 'switch is not supported; use if / else if');
      case 'goto': return c.fail('goto не підтримується', 'goto is not supported');
      case 'else': return c.fail('else без відповідного if', 'else without a matching if');
      case 'typedef': case 'struct': case 'union': case 'enum':
        return c.fail('Структури й typedef усередині main не підтримуються', 'Structs and typedef inside main are not supported');
      default: break;
    }
  }
  const s = c.simple();
  c.expect(';');
  const line = c.line(c.toks[c.i - 1]);
  if (s.k === 'empty') return;
  if (s.k === 'decl' && s.items.every((it) => !it.init)) {
    const names = s.items.map((it) => it.name);
    const hoisted = new Set(prog.decls.flatMap(declNames));
    if (names.every((nm) => !hoisted.has(nm)) && !trailing.has(line)) { prog.decls.push(showSimple(s)); return; }
  }
  void top;
  out.push(withComment({ k: 'stmt', id: pid(), kind: classify(s), code: showSimple(s) }, trailing, line));
}

/** Names declared by a declaration string ("int a, b[3]" → [a, b]). */
export function declNames(code: string): string[] {
  try { const s = parseFragment(code, 'simple'); return s.k === 'decl' ? s.items.map((i) => i.name) : []; }
  catch { return []; }
}

// ---------- editing helpers ----------
export function children(n: Node): Node[][] {
  if (n.k === 'if') return [n.then, n.else];
  if (n.k === 'while' || n.k === 'do' || n.k === 'for') return [n.body];
  return [];
}

export function locate(list: Node[], id: string): { list: Node[]; index: number; node: Node } | null {
  for (let i = 0; i < list.length; i++) {
    const n = list[i]!;
    if (n.id === id) return { list, index: i, node: n };
    for (const ch of children(n)) { const r = locate(ch, id); if (r) return r; }
  }
  return null;
}

export function template(k: NodeK | StmtKind, lang: 'uk' | 'en'): Node {
  const id = newId();
  void lang;
  switch (k) {
    case 'in': return { k: 'stmt', id, kind: 'in', code: 'scanf("%d", &x)' };
    case 'out': return { k: 'stmt', id, kind: 'out', code: 'printf("%d\\n", x)' };
    case 'call': return { k: 'stmt', id, kind: 'call', code: 'f(x)' };
    case 'if': return { k: 'if', id, cond: 'x > 0', then: [], else: [] };
    case 'while': return { k: 'while', id, cond: 'x > 0', body: [] };
    case 'do': return { k: 'do', id, cond: 'x > 0', body: [] };
    case 'for': return { k: 'for', id, init: 'int i = 0', cond: 'i < n', step: 'i++', body: [] };
    case 'ret': return { k: 'ret', id, code: '0' };
    default: return { k: 'stmt', id, kind: 'proc', code: 'x = 0' };
  }
}

export function insertAfter(body: Node[], id: string | null, n: Node) {
  if (!id) { body.push(n); return; }
  const r = locate(body, id);
  if (r) r.list.splice(r.index + 1, 0, n); else body.push(n);
}
export function insertInto(body: Node[], id: string, slot: 0 | 1, n: Node): boolean {
  const r = locate(body, id);
  if (!r) return false;
  const ch = children(r.node)[slot];
  if (!ch) return false;
  ch.unshift(n);
  return true;
}
export function remove(body: Node[], id: string): string | null {
  const r = locate(body, id);
  if (!r) return null;
  r.list.splice(r.index, 1);
  const nb = r.list[r.index] ?? r.list[r.index - 1];
  return nb ? nb.id : null;
}
export function move(body: Node[], id: string, d: -1 | 1): boolean {
  const r = locate(body, id);
  if (!r) return false;
  const j = r.index + d;
  if (j < 0 || j >= r.list.length) return false;
  [r.list[r.index], r.list[j]] = [r.list[j]!, r.list[r.index]!];
  return true;
}

/** Validate the text of a node; returns an error message or null. */
export function validate(n: Node): Msg | null {
  const chk = (s: string, w: 'simple' | 'expr' | 'opt-expr') => { parseFragment(s, w); };
  try {
    switch (n.k) {
      case 'stmt': if (!n.code.trim()) return { uk: 'Порожній блок', en: 'Empty block' }; chk(n.code, 'simple'); break;
      case 'ret': chk(n.code, 'opt-expr'); break;
      case 'if': case 'while': case 'do': chk(n.cond, 'expr'); break;
      case 'for': chk(n.init, 'simple'); chk(n.cond, 'opt-expr'); chk(n.step, 'opt-expr'); break;
    }
    return null;
  } catch (e) { if (e instanceof CError) return e.msg; throw e; }
}

export function walkNodes(list: Node[], f: (n: Node) => void) {
  for (const n of list) { f(n); for (const ch of children(n)) walkNodes(ch, f); }
}
