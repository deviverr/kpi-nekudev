// Tiny C subset: lexer, expression/declaration parser and printer. No dependencies, no DOM.

export interface Msg { uk: string; en: string }
export class CError extends Error {
  constructor(public line: number, public msg: Msg) { super(msg.en); }
}

export type TokT = 'id' | 'kw' | 'num' | 'str' | 'chr' | 'op' | 'eof';
export interface Tok { t: TokT; v: string; line: number; pos: number; end: number; num?: number; isFloat?: boolean; str?: string }
export interface Comment { line: number; text: string; trailing: boolean }
export interface Pre { line: number; text: string }

const KW = new Set(['int', 'double', 'float', 'char', 'long', 'short', 'unsigned', 'signed', 'void', 'const', 'static',
  'if', 'else', 'while', 'do', 'for', 'return', 'break', 'continue', 'switch', 'case', 'default', 'struct', 'union', 'enum',
  'sizeof', 'typedef', 'goto', 'extern', 'register', 'volatile', 'bool', '_Bool']);
export const TYPE_KW = new Set(['int', 'double', 'float', 'char', 'long', 'short', 'unsigned', 'signed', 'void', 'const', 'static', 'bool', '_Bool']);
const OPS = ['<<=', '>>=', '...', '->', '++', '--', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=',
  '+', '-', '*', '/', '%', '<', '>', '=', '!', '&', '|', '^', '~', '?', ':', ';', ',', '.', '(', ')', '{', '}', '[', ']'];
const ESC: Record<string, string> = { n: '\n', t: '\t', r: '\r', '0': '\0', '\\': '\\', "'": "'", '"': '"', a: '\x07', b: '\b', f: '\f', v: '\v', '?': '?' };

export function lex(src: string): { toks: Tok[]; comments: Comment[]; pre: Pre[] } {
  const toks: Tok[] = [], comments: Comment[] = [], pre: Pre[] = [];
  let i = 0, line = 1, lineHasTok = false;
  const n = src.length;
  const unesc = (s: string, ln: number) => s.replace(/\\(x[0-9a-fA-F]+|[0-7]{1,3}|.)/g, (_, c: string) => {
    if (c[0] === 'x') return String.fromCharCode(parseInt(c.slice(1), 16));
    if (/^[0-7]+$/.test(c)) return String.fromCharCode(parseInt(c, 8));
    const r = ESC[c];
    if (r === undefined) throw new CError(ln, { uk: `Невідома escape-послідовність \\${c}`, en: `Unknown escape sequence \\${c}` });
    return r;
  });
  while (i < n) {
    const c = src[i]!;
    if (c === '\n') { line++; i++; lineHasTok = false; continue; }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v') { i++; continue; }
    if (c === '/' && src[i + 1] === '/') {
      let j = i + 2; while (j < n && src[j] !== '\n') j++;
      comments.push({ line, text: src.slice(i + 2, j).trim(), trailing: lineHasTok });
      i = j; continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      const j = src.indexOf('*/', i + 2);
      if (j < 0) throw new CError(line, { uk: 'Незакритий коментар /*', en: 'Unterminated comment /*' });
      const body = src.slice(i + 2, j);
      if (!body.includes('\n')) comments.push({ line, text: body.replace(/^\*+|\*+$/g, '').trim(), trailing: lineHasTok });
      line += body.split('\n').length - 1;
      i = j + 2; continue;
    }
    if (c === '#' && !lineHasTok) {
      let j = i, text = '';
      const start = line;
      for (;;) {
        let k = j; while (k < n && src[k] !== '\n') k++;
        const part = src.slice(j, k);
        if (part.endsWith('\\') && k < n) { text += part.slice(0, -1) + ' '; j = k + 1; line++; continue; }
        text += part; j = k; break;
      }
      pre.push({ line: start, text: text.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '').trim() });
      i = j; continue;
    }
    lineHasTok = true;
    const rest = src.slice(i, i + 64);
    let m: RegExpMatchArray | null;
    if ((m = rest.match(/^[A-Za-z_]\w*/))) {
      const v = m[0];
      toks.push({ t: KW.has(v) ? 'kw' : 'id', v, line, pos: i, end: i + v.length });
      i += v.length; continue;
    }
    if ((m = src.slice(i).match(/^(0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([uUlLfF]*)/))) {
      const raw = m[0], body = m[1]!, suf = m[2]!.toLowerCase();
      const hex = /^0x/i.test(body);
      const isFloat = !hex && (/[.eE]/.test(body) || suf.includes('f'));
      const num = hex ? parseInt(body, 16) : isFloat ? parseFloat(body) : /^0\d/.test(body) ? parseInt(body, 8) : parseInt(body, 10);
      toks.push({ t: 'num', v: raw, line, pos: i, end: i + raw.length, num, isFloat });
      i += raw.length; continue;
    }
    if (c === '"') {
      let j = i + 1;
      while (j < n && src[j] !== '"' && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      if (src[j] !== '"') throw new CError(line, { uk: 'Незакритий рядок "…"', en: 'Unterminated string "…"' });
      const raw = src.slice(i, j + 1);
      const prev = toks[toks.length - 1];
      const s = unesc(raw.slice(1, -1), line);
      if (prev && prev.t === 'str') { prev.v = prev.v.slice(0, -1) + raw.slice(1); prev.str += s; prev.end = j + 1; }
      else toks.push({ t: 'str', v: raw, line, pos: i, end: j + 1, str: s });
      i = j + 1; continue;
    }
    if (c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== "'" && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      if (src[j] !== "'") throw new CError(line, { uk: "Незакритий символ '…'", en: "Unterminated character '…'" });
      const raw = src.slice(i, j + 1);
      const s = unesc(raw.slice(1, -1), line);
      if (s.length !== 1) throw new CError(line, { uk: `Символьна константа ${raw} має містити один символ`, en: `Character constant ${raw} must hold one character` });
      toks.push({ t: 'chr', v: raw, line, pos: i, end: j + 1, num: s.charCodeAt(0) });
      i = j + 1; continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new CError(line, { uk: `Незрозумілий символ «${c}»`, en: `Unexpected character '${c}'` });
    toks.push({ t: 'op', v: op, line, pos: i, end: i + op.length });
    i += op.length;
  }
  toks.push({ t: 'eof', v: '', line, pos: n, end: n });
  return { toks, comments, pre };
}

// ---------- AST ----------
export type Expr =
  | { k: 'num'; v: number; f: boolean; raw: string }
  | { k: 'chr'; v: number; raw: string }
  | { k: 'str'; v: string; raw: string }
  | { k: 'id'; name: string }
  | { k: 'un'; op: string; e: Expr }
  | { k: 'post'; op: string; e: Expr }
  | { k: 'bin'; op: string; l: Expr; r: Expr }
  | { k: 'asg'; op: string; l: Expr; r: Expr }
  | { k: 'cond'; c: Expr; a: Expr; b: Expr }
  | { k: 'call'; name: string; args: Expr[] }
  | { k: 'idx'; a: Expr; i: Expr }
  | { k: 'cast'; type: string; e: Expr }
  | { k: 'comma'; l: Expr; r: Expr }
  | { k: 'list'; items: Expr[] };

export interface DeclItem { name: string; size?: Expr | null; init?: Expr }
export type Simple = { k: 'decl'; type: string; items: DeclItem[] } | { k: 'expr'; e: Expr } | { k: 'empty' };

const BIN: Record<string, number> = { '||': 4, '&&': 5, '|': 6, '^': 7, '&': 8, '==': 9, '!=': 9, '<': 10, '>': 10, '<=': 10, '>=': 10, '<<': 11, '>>': 11, '+': 12, '-': 12, '*': 13, '/': 13, '%': 13 };
const ASG = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=']);
export const BASE_TYPES = new Set(['int', 'double', 'float', 'char', 'long', 'short', 'unsigned', 'signed', 'bool', '_Bool']);

/** Token cursor with the parsing helpers shared by the file parser and fragment parser. */
export class Cursor {
  i = 0;
  constructor(public toks: Tok[], public lineOffset = 0) {}
  get cur(): Tok { return this.toks[this.i]!; }
  atEof(): boolean { return this.cur.t === 'eof'; }
  peek(k = 1): Tok { return this.toks[Math.min(this.i + k, this.toks.length - 1)]!; }
  line(t: Tok = this.cur) { return t.line + this.lineOffset; }
  is(v: string, k = 0) { const t = this.peek(k); return (t.t === 'op' || t.t === 'kw') && t.v === v; }
  eat(v: string) { if (this.is(v)) { this.i++; return true; } return false; }
  next() { const t = this.cur; if (t.t !== 'eof') this.i++; return t; }
  fail(uk: string, en: string, t: Tok = this.cur): never { throw new CError(this.line(t), { uk, en }); }
  expect(v: string): Tok {
    if (this.is(v)) return this.next();
    // a missing ';' belongs to the end of the previous token's line, not to the line where the next statement starts
    const prev = this.i > 0 ? this.toks[this.i - 1] : undefined;
    if (v === ';' && prev && (this.cur.t === 'eof' || prev.line < this.cur.line))
      return this.fail(`Бракує «;» після «${prev.v}»`, `Missing ';' after '${prev.v}'`, prev);
    const got = this.cur.t === 'eof' ? 'кінець рядка' : this.cur.v;
    return this.fail(`Очікувалося «${v}», а знайдено «${got}»`, `Expected '${v}' but found '${this.cur.t === 'eof' ? 'end' : this.cur.v}'`);
  }
  isType(k = 0) { const t = this.peek(k); return t.t === 'kw' && TYPE_KW.has(t.v); }

  /** Type specifiers: `const unsigned long int` → "unsigned long int" (const dropped from the canonical name but kept in text). */
  typeName(): string {
    const parts: string[] = [];
    while (this.isType()) parts.push(this.next().v);
    if (this.is('struct') || this.is('union') || this.is('enum')) this.fail('Структури, об’єднання й переліки тут не підтримуються', 'Structs, unions and enums are not supported here');
    if (!parts.length) this.fail('Очікувався тип', 'Expected a type');
    return parts.join(' ');
  }

  expr(): Expr {
    let e = this.assign();
    while (this.is(',')) { this.next(); e = { k: 'comma', l: e, r: this.assign() }; }
    return e;
  }
  assign(): Expr {
    const l = this.ternary();
    if (this.cur.t === 'op' && ASG.has(this.cur.v)) {
      const t = this.next();
      if (l.k !== 'id' && l.k !== 'idx') this.fail('Ліворуч від присвоєння має бути змінна', 'The left side of an assignment must be a variable', t);
      return { k: 'asg', op: t.v, l, r: this.assign() };
    }
    return l;
  }
  ternary(): Expr {
    const c = this.binary(4);
    if (this.eat('?')) { const a = this.expr(); this.expect(':'); const b = this.ternary(); return { k: 'cond', c, a, b }; }
    return c;
  }
  binary(min: number): Expr {
    let l = this.unary();
    for (;;) {
      const t = this.cur;
      const p = t.t === 'op' ? BIN[t.v] : undefined;
      if (p === undefined || p < min) return l;
      this.next();
      l = { k: 'bin', op: t.v, l, r: this.binary(p + 1) };
    }
  }
  unary(): Expr {
    const t = this.cur;
    if (t.t === 'op' && ['-', '+', '!', '~', '&', '++', '--'].includes(t.v)) {
      this.next();
      const e = this.unary();
      if ((t.v === '++' || t.v === '--') && e.k !== 'id' && e.k !== 'idx') this.fail(`${t.v} застосовується лише до змінної`, `${t.v} needs a variable`, t);
      return { k: 'un', op: t.v, e };
    }
    if (t.t === 'op' && t.v === '*') this.fail('Вказівники (*p) не підтримуються в блок-схемах цього інструмента', 'Pointers (*p) are not supported by this flowchart tool');
    if (t.t === 'kw' && t.v === 'sizeof') this.fail('sizeof не підтримується', 'sizeof is not supported');
    if (this.is('(') && this.isType(1)) {
      this.next(); const type = this.typeName(); this.expect(')');
      return { k: 'cast', type, e: this.unary() };
    }
    return this.postfix();
  }
  postfix(): Expr {
    let e = this.primary();
    for (;;) {
      if (this.is('[')) { this.next(); const i = this.expr(); this.expect(']'); e = { k: 'idx', a: e, i }; continue; }
      if (this.is('++') || this.is('--')) {
        const t = this.next();
        if (e.k !== 'id' && e.k !== 'idx') this.fail(`${t.v} застосовується лише до змінної`, `${t.v} needs a variable`, t);
        e = { k: 'post', op: t.v, e }; continue;
      }
      if (this.is('.') || this.is('->')) this.fail('Структури (. та ->) не підтримуються', 'Structs (. and ->) are not supported');
      return e;
    }
  }
  primary(): Expr {
    const t = this.cur;
    if (t.t === 'num') { this.next(); return { k: 'num', v: t.num!, f: !!t.isFloat, raw: t.v }; }
    if (t.t === 'chr') { this.next(); return { k: 'chr', v: t.num!, raw: t.v }; }
    if (t.t === 'str') { this.next(); return { k: 'str', v: t.str!, raw: t.v }; }
    if (t.t === 'id') {
      this.next();
      if (this.is('(')) {
        this.next();
        const args: Expr[] = [];
        if (!this.is(')')) { do args.push(this.assign()); while (this.eat(',')); }
        this.expect(')');
        return { k: 'call', name: t.v, args };
      }
      return { k: 'id', name: t.v };
    }
    if (this.is('(')) { this.next(); const e = this.expr(); this.expect(')'); return e; }
    if (t.t === 'eof') this.fail('Вираз обірвався', 'The expression ends too early');
    return this.fail(`Неочікуване «${t.v}» у виразі`, `Unexpected '${t.v}' in an expression`);
  }

  /** Declaration after the type: `a = 1, b[10], c[] = {1, 2}`. */
  declItems(): DeclItem[] {
    const items: DeclItem[] = [];
    do {
      if (this.is('*')) this.fail('Вказівники не підтримуються в блок-схемах цього інструмента', 'Pointers are not supported by this flowchart tool');
      const nt = this.cur;
      if (nt.t !== 'id') this.fail('Очікувалося ім’я змінної', 'Expected a variable name');
      this.next();
      const it: DeclItem = { name: nt.v };
      if (this.eat('[')) {
        it.size = this.is(']') ? null : this.assign();
        this.expect(']');
        if (this.is('[')) this.fail('Багатовимірні масиви не підтримуються', 'Multidimensional arrays are not supported');
      }
      if (this.eat('=')) {
        if (this.is('{')) {
          this.next();
          const list: Expr[] = [];
          if (!this.is('}')) { do { if (this.is('}')) break; list.push(this.assign()); } while (this.eat(',')); }
          this.expect('}');
          it.init = { k: 'list', items: list };
        } else it.init = this.assign();
        if (it.init.k === 'str' && it.size === undefined) this.fail('Рядки (char*) не підтримуються; використайте масив char s[]', 'Strings (char*) are not supported; use a char s[] array');
      }
      if (it.size === null && !it.init) this.fail(`Для масиву ${it.name}[] потрібен розмір або ініціалізатор`, `Array ${it.name}[] needs a size or an initializer`);
      items.push(it);
    } while (this.eat(','));
    return items;
  }

  /** Declaration or expression (no trailing semicolon). */
  simple(): Simple {
    if (this.cur.t === 'eof' || this.is(';') || this.is(')')) return { k: 'empty' };
    if (this.isType()) { const type = this.typeName(); return { k: 'decl', type, items: this.declItems() }; }
    return { k: 'expr', e: this.expr() };
  }
}

/** Parse a fragment (block text typed by the user, or a condition). Throws CError with line 0 for the fragment. */
export function parseFragment(text: string, what: 'simple' | 'expr' | 'opt-expr'): Simple {
  const { toks } = lex(text);
  const c = new Cursor(toks, -1);
  let r: Simple;
  if (what === 'expr' || (what === 'opt-expr' && toks.length > 1)) r = { k: 'expr', e: c.expr() };
  else if (what === 'opt-expr') r = { k: 'empty' };
  else r = c.simple();
  c.eat(';');
  if (c.cur.t !== 'eof') c.fail(`Зайве «${c.cur.v}» в кінці`, `Extra '${c.cur.v}' at the end`);
  return r;
}

// ---------- printer ----------
const PREC_UN = 14, PREC_POST = 15;
export function show(e: Expr, ctx = 0): string {
  const wrap = (s: string, p: number) => (p < ctx ? `(${s})` : s);
  switch (e.k) {
    case 'num': case 'chr': case 'str': return e.raw;
    case 'id': return e.name;
    case 'un': {
      const inner = show(e.e, PREC_UN);
      const sep = (e.op === '-' || e.op === '+') && inner.startsWith(e.op) ? ' ' : '';
      return wrap(e.op + sep + inner, PREC_UN);
    }
    case 'post': return wrap(show(e.e, PREC_POST) + e.op, PREC_POST);
    case 'bin': { const p = BIN[e.op]!; return wrap(`${show(e.l, p)} ${e.op} ${show(e.r, p + 1)}`, p); }
    case 'asg': return wrap(`${show(e.l, 3)} ${e.op} ${show(e.r, 2)}`, 2);
    case 'cond': return wrap(`${show(e.c, 4)} ? ${show(e.a, 1)} : ${show(e.b, 3)}`, 3);
    case 'call': return `${e.name}(${e.args.map((a) => show(a, 2)).join(', ')})`;
    case 'idx': return `${show(e.a, PREC_POST)}[${show(e.i)}]`;
    case 'cast': return wrap(`(${e.type})${show(e.e, PREC_UN)}`, PREC_UN);
    case 'comma': return wrap(`${show(e.l, 1)}, ${show(e.r, 2)}`, 1);
    case 'list': return `{${e.items.map((x) => show(x, 2)).join(', ')}}`;
  }
}
export function showSimple(s: Simple): string {
  if (s.k === 'empty') return '';
  if (s.k === 'expr') return show(s.e);
  return `${s.type} ${s.items.map((it) => it.name + (it.size !== undefined ? `[${it.size ? show(it.size) : ''}]` : '') + (it.init ? ` = ${show(it.init, 2)}` : '')).join(', ')}`;
}

/** Visit every sub-expression. */
export function walk(e: Expr | undefined | null, f: (e: Expr) => void) {
  if (!e) return;
  f(e);
  switch (e.k) {
    case 'un': case 'post': case 'cast': walk(e.e, f); break;
    case 'bin': case 'asg': case 'comma': walk(e.l, f); walk(e.r, f); break;
    case 'cond': walk(e.c, f); walk(e.a, f); walk(e.b, f); break;
    case 'call': e.args.forEach((a) => walk(a, f)); break;
    case 'idx': walk(e.a, f); walk(e.i, f); break;
    case 'list': e.items.forEach((a) => walk(a, f)); break;
    default: break;
  }
}
