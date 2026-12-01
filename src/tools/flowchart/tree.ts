// Structured program tree (source of truth of the flowchart) and the C → tree parser.
import { lex, Cursor, CError, showSimple, show, parseFragment, walk, type Msg, type Simple, type Comment, type Tok, type DeclItem } from './c-ast';

export type StmtKind = 'proc' | 'in' | 'out' | 'call';
export type Node =
  | { k: 'stmt'; id: string; kind: StmtKind; code: string; comment?: string }
  | { k: 'ret'; id: string; code: string; comment?: string }
  | { k: 'if'; id: string; cond: string; then: Node[]; else: Node[]; comment?: string }
  | { k: 'while'; id: string; cond: string; body: Node[]; comment?: string }
  | { k: 'do'; id: string; cond: string; body: Node[]; comment?: string }
  | { k: 'for'; id: string; init: string; cond: string; step: string; body: Node[]; comment?: string }
  | { k: 'switch'; id: string; cond: string; cases: Case[]; comment?: string }
  | { k: 'jump'; id: string; kind: 'break' | 'continue'; comment?: string };
export type NodeK = Node['k'];
/** One group of `case` labels of a switch. `brk`: the group ends with `break` (otherwise control falls through). */
export interface Case { vals: string[]; isDefault: boolean; body: Node[]; brk: boolean }
export interface Param { type: string; name: string; array: boolean }
/** A user function other than main, drawn as its own flowchart. */
export interface Func { name: string; ret: string; params: Param[]; decls: string[]; body: Node[] }

export interface Program {
  includes: string[];            // extra #include lines (stdio.h is always emitted)
  defines: { name: string; value: string }[];
  globals: string[];             // global declarations, executed before main
  prelude: string;               // prototypes, typedefs and functions that could not be charted, kept verbatim
  decls: string[];               // declarations without initializers, hoisted out of the chart ("int n", "double a[10]")
  body: Node[];
  funcs?: Func[];                // user functions, each gets its own flowchart
  skipped?: { name: string; line: number; msg: Msg }[]; // functions kept verbatim because they use unsupported syntax
}

let seq = 0, pseq = 0;
/** Ids of blocks added in the editor. */
export const newId = () => `e${(++seq).toString(36)}`;
/** Ids of parsed blocks are deterministic (same on the server and in the browser). */
const pid = () => `p${(++pseq).toString(36)}`;

export type ParseResult = { ok: true; prog: Program } | { ok: false; line: number; msg: Msg };

const OUT_FUNCS = new Set(['printf', 'puts', 'putchar']);
const IN_FUNCS = new Set(['scanf', 'getchar']);

/** Classify a statement into a flowchart block kind. A statement that calls a user function is a predefined process. */
export function classify(s: Simple, user: Set<string> = new Set()): StmtKind {
  if (s.k === 'expr' && s.e.k === 'call') {
    if (IN_FUNCS.has(s.e.name)) return 'in';
    if (OUT_FUNCS.has(s.e.name)) return 'out';
    return 'call';
  }
  let calls = false;
  const exprs = s.k === 'expr' ? [s.e] : s.k === 'decl' ? s.items.map((i) => i.init) : [];
  for (const e of exprs) walk(e, (x) => { if (x.k === 'call' && user.has(x.name)) calls = true; });
  return calls ? 'call' : 'proc';
}

/** Parameter list text as written in C ("int x, double a[]"). */
export const paramsC = (f: Func) => f.params.length ? f.params.map((p) => `${p.type} ${p.name}${p.array ? '[]' : ''}`).join(', ') : 'void';
/** Header shown in the start terminal of a function chart ("sq(x)"). */
export const funcTitle = (f: Func) => `${f.name}(${f.params.map((p) => p.name).join(', ')})`;

export function parseProgram(src: string): ParseResult {
  try { return { ok: true, prog: parse(src) }; }
  catch (e) { if (e instanceof CError) return { ok: false, line: e.line, msg: e.msg }; throw e; }
}

interface Ctx { decls: string[]; user: Set<string>; trailing: Map<number, string>; loop: number; sw: number }

function parse(src: string): Program {
  pseq = 0;
  const { toks, comments, pre } = lex(src);
  const prog: Program = { includes: [], defines: [], globals: [], prelude: '', decls: [], body: [], funcs: [], skipped: [] };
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
  // first pass: top-level items; function bodies are only located here and parsed once all user function names are known
  type Def = { type: string; ptr: boolean; name: Tok; params: number; body: number; srcStart: number; srcEnd: number; slot: number };
  const prelude: (string | null)[] = [];
  const defs: Def[] = [];
  let mainDef: Def | null = null;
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
      c.next(); const params = c.i; c.next();
      let depth = 1;
      while (depth && !c.atEof()) { const t = c.next(); if (t.v === '(') depth++; else if (t.v === ')') depth--; }
      if (c.eat(';')) { prelude.push(src.slice(start.pos, c.toks[c.i - 1]!.end)); continue; }
      if (!c.is('{')) c.fail('Очікувалося тіло функції { … }', 'Expected a function body { … }');
      const body = c.i;
      let d = 0; const b0 = c.cur;
      do { const t = c.next(); if (t.v === '{') d++; else if (t.v === '}') d--; if (t.t === 'eof') c.fail(nameTok.v === 'main' ? 'Не вистачає «}»' : 'Незакрита функція', nameTok.v === 'main' ? "Missing '}'" : 'Unclosed function', b0); } while (d);
      const def: Def = { type, ptr, name: nameTok, params, body, srcStart: start.pos, srcEnd: c.toks[c.i - 1]!.end, slot: prelude.length };
      if (nameTok.v === 'main') {
        if (mainDef) c.fail('Функцію main оголошено двічі', 'main is defined twice', nameTok);
        mainDef = def;
      } else { defs.push(def); prelude.push(null); }
      continue;
    }
    if (ptr) c.fail('Глобальні вказівники не підтримуються', 'Global pointers are not supported', nameTok);
    const items = c.declItems();
    c.expect(';');
    prog.globals.push(showSimple({ k: 'decl', type, items }));
  }
  if (!mainDef) throw new CError(toks[toks.length - 1]!.line, { uk: 'Не знайдено функцію main', en: 'Function main was not found' });
  const user = new Set(defs.map((d) => d.name.v));
  const ctx = (decls: string[]): Ctx => ({ decls, user, trailing, loop: 0, sw: 0 });

  c.i = mainDef.body + 1;
  prog.body = block(c, ctx(prog.decls), '}');
  // the final `return 0;` of main is the "End" terminator
  const last = prog.body[prog.body.length - 1];
  if (last && last.k === 'ret' && !last.comment) prog.body.pop();

  for (const d of defs) {
    const f: Func = { name: d.name.v, ret: d.type, params: [], decls: [], body: [] };
    const save = pseq;
    try {
      if (d.ptr) c.fail('Функції, що повертають вказівник, не підтримуються', 'Functions returning a pointer are not supported', d.name);
      c.i = d.params + 1;
      f.params = params(c);
      c.i = d.body + 1;
      f.body = block(c, ctx(f.decls), '}');
      const l = f.body[f.body.length - 1];
      if (l && l.k === 'ret' && !l.code && !l.comment) f.body.pop();
      prog.funcs!.push(f);
    } catch (e) {
      if (!(e instanceof CError)) throw e;
      pseq = save;
      prelude[d.slot] = src.slice(d.srcStart, d.srcEnd);
      prog.skipped!.push({ name: d.name.v, line: e.line, msg: e.msg });
    }
  }
  prog.prelude = prelude.filter((x): x is string => x !== null).join('\n\n');
  return prog;
}

/** Parameter list after '(' up to and including ')'. */
function params(c: Cursor): Param[] {
  const out: Param[] = [];
  if (c.is('void') && c.is(')', 1)) { c.next(); c.next(); return out; }
  if (c.eat(')')) return out;
  do {
    const type = c.typeName();
    if (c.is('*')) c.fail('Параметри-вказівники не підтримуються в блок-схемах цього інструмента', 'Pointer parameters are not supported by this flowchart tool');
    const t = c.cur;
    if (t.t !== 'id') c.fail('Очікувалося ім’я параметра', 'Expected a parameter name');
    c.next();
    let array = false;
    if (c.eat('[')) { while (!c.is(']') && !c.atEof()) c.next(); c.expect(']'); array = true; if (c.is('[')) c.fail('Багатовимірні масиви не підтримуються', 'Multidimensional arrays are not supported'); }
    out.push({ type, name: t.v, array });
  } while (c.eat(','));
  c.expect(')');
  return out;
}

function block(c: Cursor, x: Ctx, close: string): Node[] {
  const out: Node[] = [];
  while (!c.is(close) && !c.atEof()) stmt(c, x, out);
  if (c.atEof()) c.fail('Не вистачає «}»', "Missing '}'");
  return out;
}

function withComment<T extends Node>(n: T, trailing: Map<number, string>, line: number): T {
  const t = trailing.get(line);
  if (t) { n.comment = t; trailing.delete(line); }
  return n;
}

/** Parse one statement into `out` (blocks are flattened). */
function stmt(c: Cursor, x: Ctx, out: Node[]) {
  const t = c.cur;
  const trailing = x.trailing;
  const body = (inner: Ctx = x): Node[] => {
    if (c.is('{')) { c.next(); const b = block(c, inner, '}'); c.expect('}'); return b; }
    const b: Node[] = []; stmt(c, inner, b); return b;
  };
  const loopCtx = (): Ctx => ({ ...x, loop: x.loop + 1 });
  const cond = (): string => { c.expect('('); const e = c.expr(); c.expect(')'); return show(e); };
  if (t.t === 'op' && t.v === ';') { c.next(); return; }
  if (t.t === 'op' && t.v === '{') { c.next(); out.push(...block(c, x, '}')); c.expect('}'); return; }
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
        n.body = body(loopCtx()); out.push(n); return;
      }
      case 'do': {
        c.next(); const id = pid(); const b = body(loopCtx()); c.expect('while'); const cnd = cond(); c.expect(';');
        out.push(withComment({ k: 'do', id, cond: cnd, body: b }, trailing, c.line(c.toks[c.i - 1]))); return;
      }
      case 'for': {
        c.next(); c.expect('(');
        const init = showSimple(c.simple()); c.expect(';');
        const cnd = c.is(';') ? '' : show(c.expr()); c.expect(';');
        const step = c.is(')') ? '' : show(c.expr()); c.expect(')');
        const n: Node = withComment({ k: 'for', id: pid(), init, cond: cnd, step, body: [] }, trailing, c.line(c.toks[c.i - 1]));
        n.body = body(loopCtx()); out.push(n); return;
      }
      case 'switch': {
        c.next(); const cnd = cond(); const hl = c.line(c.toks[c.i - 1]);
        const n: Extract<Node, { k: 'switch' }> = withComment({ k: 'switch', id: pid(), cond: cnd, cases: [] }, trailing, hl);
        c.expect('{');
        const inner: Ctx = { ...x, sw: x.sw + 1 };
        let cur: Case | null = null;
        while (!c.is('}') && !c.atEof()) {
          if (c.is('case') || c.is('default')) {
            const lt = c.next();
            if (!cur || cur.body.length || cur.brk) { cur = { vals: [], isDefault: false, body: [], brk: false }; n.cases.push(cur); }
            else if (cur.isDefault) c.fail('Мітка default має бути останньою в switch', 'default must be the last label in a switch', lt);
            if (lt.v === 'case') cur.vals.push(show(c.ternary())); else cur.isDefault = true;
            c.expect(':');
            continue;
          }
          if (!cur) c.fail('Перед першим оператором у switch потрібна мітка case', 'A case label is needed before the first statement in a switch');
          if (n.cases.some((k) => k.isDefault) && !cur.isDefault) c.fail('Мітка default має бути останньою в switch', 'default must be the last label in a switch');
          stmt(c, inner, cur.body);
        }
        c.expect('}');
        n.cases.forEach((k, i) => {
          if (k.isDefault && i !== n.cases.length - 1) c.fail('Мітка default має бути останньою в switch', 'default must be the last label in a switch', t);
          const l = k.body[k.body.length - 1];
          if (l && l.k === 'jump' && l.kind === 'break' && !l.comment) { k.body.pop(); k.brk = true; }
        });
        if (!n.cases.length) c.fail('switch без жодної мітки case', 'switch without any case label', t);
        out.push(n); return;
      }
      case 'break': case 'continue': {
        c.next(); c.expect(';');
        if (t.v === 'break' && !x.loop && !x.sw) c.fail('break поза циклом або switch', 'break outside a loop or switch', t);
        if (t.v === 'continue' && !x.loop) c.fail('continue поза циклом', 'continue outside a loop', t);
        out.push(withComment({ k: 'jump', id: pid(), kind: t.v }, trailing, c.line(c.toks[c.i - 1]))); return;
      }
      case 'return': {
        c.next(); const code = c.is(';') ? '' : show(c.expr()); c.expect(';');
        out.push(withComment({ k: 'ret', id: pid(), code }, trailing, c.line(c.toks[c.i - 1]))); return;
      }
      case 'case': case 'default':
        return c.fail(`${t.v} поза switch`, `${t.v} outside a switch`);
      case 'goto': return c.fail('goto не підтримується', 'goto is not supported');
      case 'else': return c.fail('else без відповідного if', 'else without a matching if');
      case 'typedef': case 'struct': case 'union': case 'enum':
        return c.fail('Структури й typedef усередині функцій не підтримуються', 'Structs and typedef inside functions are not supported');
      default: break;
    }
  }
  const s = c.simple();
  c.expect(';');
  const line = c.line(c.toks[c.i - 1]);
  if (s.k === 'empty') return;
  if (s.k === 'decl') {
    const hoisted = new Set(x.decls.flatMap(declNames));
    const names = new Set(s.items.map((it) => it.name));
    // items without an initializer go to the variable list of «Початок» (unless the name is already there, i.e. shadowed,
    // or an array size refers to a variable declared in the same statement)
    const sizeOk = (it: DeclItem) => { let ok = true; walk(it.size, (e) => { if (e.k === 'id' && names.has(e.name)) ok = false; }); return ok; };
    const bare = s.items.filter((it) => !it.init);
    const canHoist = s.items.every((it) => !hoisted.has(it.name)) && bare.every(sizeOk);
    if (canHoist && bare.length === s.items.length && !trailing.has(line)) { x.decls.push(showSimple(s)); return; }
    if (canHoist && bare.length && bare.length < s.items.length) {
      // «int n, a[100], cnt = 0;» → n, a[100] in the list; «cnt = 0» stays a process block
      x.decls.push(showSimple({ k: 'decl', type: s.type, items: bare }));
      const rest: Simple = { k: 'decl', type: s.type, items: s.items.filter((it) => it.init) };
      out.push(withComment({ k: 'stmt', id: pid(), kind: classify(rest, x.user), code: showSimple(rest) }, trailing, line));
      return;
    }
  }
  out.push(withComment({ k: 'stmt', id: pid(), kind: classify(s, x.user), code: showSimple(s) }, trailing, line));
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
  if (n.k === 'switch') return n.cases.map((c) => c.body);
  return [];
}

/** Bodies of main and of every user function. */
export function bodies(p: Program): Node[][] { return [p.body, ...(p.funcs ?? []).map((f) => f.body)]; }
/** The body (main or function) that contains the node `id`. */
export function bodyOf(p: Program, id: string): Node[] | null {
  for (const b of bodies(p)) if (locate(b, id)) return b;
  return null;
}
/** Locate a node in main or in any function. */
export function locateIn(p: Program, id: string) {
  for (const b of bodies(p)) { const r = locate(b, id); if (r) return r; }
  return null;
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
    case 'switch': return { k: 'switch', id, cond: 'x', cases: [{ vals: ['1'], isDefault: false, body: [], brk: true }, { vals: [], isDefault: true, body: [], brk: true }] };
    case 'jump': return { k: 'jump', id, kind: 'break' };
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
      case 'switch': chk(n.cond, 'expr'); n.cases.forEach((c) => c.vals.forEach((v) => chk(v, 'expr'))); break;
      case 'jump': break;
      case 'for': chk(n.init, 'simple'); chk(n.cond, 'opt-expr'); chk(n.step, 'opt-expr'); break;
    }
    return null;
  } catch (e) { if (e instanceof CError) return e.msg; throw e; }
}

export function walkNodes(list: Node[], f: (n: Node) => void) {
  for (const n of list) { f(n); for (const ch of children(n)) walkNodes(ch, f); }
}
