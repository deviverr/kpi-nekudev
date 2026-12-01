// Step-by-step interpreter of the program tree. Produces a full trace of snapshots (history for "back").
import { parseFragment, CError, show, type Expr, type Simple, type Msg } from './c-ast';
import { analyze, baseType, type VType } from './analyze';
import type { Func, Node, Program } from './tree';

/** Part of a node a snapshot points at: loop parts, or `case<i>` for the i-th decision of a switch. */
export type Part = 'init' | 'cond' | 'step' | `case${number}` | undefined;
/** `frame`: -1 for globals, 0 for main, 1… for nested calls; `fname` is the frame title ("main", "sq(3)"). */
export interface VarView { name: string; type: string; value: string; changed: boolean; frame: number; fname: string }
export interface Snap { node: string; part?: Part; branch?: boolean; note?: string; vars: VarView[]; out: string }
export interface Trace { snaps: Snap[]; error?: { msg: Msg; node: string }; done: boolean }

type Num = { t: 'int' | 'double'; v: number };
type Val = Num | { t: 'str'; s: string };
type Cell = { type: VType; v: number | null };
type Arr = { type: VType; arr: (number | null)[] };
type Var = Cell | Arr;

class RunErr extends Error { constructor(public msg: Msg) { super(msg.en); } }
class Stop extends Error {}
class Brk extends Error {}
class Cont extends Error {}
class Ret extends Error { constructor(public v: Val | null) { super('return'); } }
interface Frame { title: string; scopes: Map<string, Var>[]; func: Func | null }
const MAX_DEPTH = 200;
const E = (uk: string, en: string) => new RunErr({ uk, en });

const cache = new Map<string, Simple>();
function frag(s: string, w: 'simple' | 'expr' | 'opt-expr'): Simple {
  const key = w + '\u0000' + s;
  let r = cache.get(key);
  if (!r) {
    try { r = parseFragment(s, w); } catch (e) { if (e instanceof CError) throw new RunErr({ uk: `Помилка в блоці «${s}»: ${e.msg.uk}`, en: `Error in block '${s}': ${e.msg.en}` }); throw e; }
    if (cache.size > 2000) cache.clear();
    cache.set(key, r);
  }
  return r;
}

const wrap32 = (x: number) => x | 0;
const isArr = (v: Var): v is Arr => 'arr' in v;

export function fmtNum(type: VType, v: number | null): string {
  if (v === null) return '?';
  if (type === 'double') return Number.isInteger(v) && Math.abs(v) < 1e15 ? v.toFixed(1) : String(+v.toPrecision(10));
  if (type === 'char') return v >= 32 && v < 127 ? `${v} '${String.fromCharCode(v)}'` : String(v);
  return String(v);
}

/** Array cell values for the variable table: only assigned cells, at most `max` of them («[0]=3, [1]=5, … (+8)»). */
export function arrView(type: VType, arr: (number | null)[], max = 10): string {
  const set: string[] = [];
  let more = 0;
  arr.forEach((x, i) => { if (x === null) return; if (set.length < max) set.push(`[${i}]=${fmtNum(type, x)}`); else more++; });
  if (!set.length) return '?';
  return set.join(', ') + (more ? `, … (+${more})` : '');
}

export function trace(p: Program, stdin: string, maxSteps = 5000): Trace {
  const m = new Machine(p, stdin, maxSteps);
  return m.run();
}

class Machine {
  globals = new Map<string, Var>();
  frames: Frame[] = [];
  funcs = new Map<string, Func>();
  out = '';
  inPos = 0;
  snaps: Snap[] = [];
  prev = new Map<string, string>();
  cur = 'start';
  defs = new Map<string, string>();
  constructor(public p: Program, public stdin: string, public max: number) {
    for (const d of p.defines) this.defs.set(d.name, d.value);
    for (const f of p.funcs ?? []) this.funcs.set(f.name, f);
  }

  run(): Trace {
    try {
      for (const g of this.p.globals) this.simple(frag(g, 'simple'));
      this.frames.push({ title: 'main', scopes: [new Map()], func: null });
      for (const d of this.p.decls) this.simple(frag(d, 'simple'));
      for (const u of analyze(this.p).undeclared) this.top().set(u.name, u.array ? { type: u.type, arr: Array(100).fill(null) } : { type: u.type, v: null });
      this.snap('start');
      try { for (const n of this.p.body) this.node(n); }
      catch (e) {
        if (e instanceof Brk || e instanceof Cont) throw E('break або continue поза циклом', 'break or continue outside a loop');
        if (!(e instanceof Stop) && !(e instanceof Ret)) throw e;
      }
      this.snap('end');
      return { snaps: this.snaps, done: true };
    } catch (e) {
      if (e instanceof RunErr) return { snaps: this.snaps, error: { msg: e.msg, node: this.cur }, done: false };
      throw e;
    }
  }

  frame() { return this.frames[this.frames.length - 1]; }
  top() { const f = this.frame(); return f ? f.scopes[f.scopes.length - 1]! : this.globals; }
  find(name: string): Var | undefined {
    const f = this.frame();
    if (f) for (let i = f.scopes.length - 1; i >= 0; i--) { const v = f.scopes[i]!.get(name); if (v) return v; }
    return this.globals.get(name);
  }

  snap(node: string, extra: Partial<Snap> = {}) {
    if (this.snaps.length >= this.max) throw E(`Перевищено ліміт у ${this.max} кроків — можливо, нескінченний цикл`, `Step limit of ${this.max} exceeded: possibly an infinite loop`);
    const view = (name: string, v: Var, frame: number, fname: string): VarView => {
      if (isArr(v)) return { name: `${name}[0..${v.arr.length - 1}]`, type: `${v.type}[${v.arr.length}]`, value: arrView(v.type, v.arr), changed: false, frame, fname };
      return { name, type: v.type, value: fmtNum(v.type, v.v), changed: false, frame, fname };
    };
    const vars: VarView[] = [];
    for (const [name, v] of this.globals) vars.push(view(name, v, -1, ''));
    this.frames.forEach((f, fi) => {
      const seen = new Map<string, VarView>();
      for (const sc of f.scopes) for (const [name, v] of sc) seen.set(name, view(name, v, fi, f.title));
      vars.push(...seen.values());
    });
    const key = (v: VarView) => `${v.frame}:${v.name}`;
    for (const vv of vars) { vv.changed = this.prev.has(key(vv)) ? this.prev.get(key(vv)) !== vv.value : this.snaps.length > 0; }
    this.prev = new Map(vars.map((v) => [key(v), v.value]));
    this.snaps.push({ node, vars, out: this.out, ...extra });
  }

  list(ns: Node[]) {
    const f = this.frame()!;
    f.scopes.push(new Map());
    try { for (const n of ns) this.node(n); } finally { f.scopes.pop(); }
  }

  /** Run a loop body; returns false when the loop must stop (break). */
  loopBody(ns: Node[]): boolean {
    try { this.list(ns); } catch (e) { if (e instanceof Brk) return false; if (!(e instanceof Cont)) throw e; }
    return true;
  }

  node(n: Node) {
    this.cur = n.id;
    switch (n.k) {
      case 'stmt': { const note = this.simple(frag(n.code, 'simple')); this.cur = n.id; this.snap(n.id, note ? { note } : {}); return; }
      case 'ret': {
        const s = frag(n.code, 'opt-expr');
        const v = s.k === 'expr' ? this.eval(s.e) : null;
        this.cur = n.id;
        const fn = this.frame()?.func;
        if (fn) { this.snap(n.id, v ? { note: `${n.code} = ${v.t === 'str' ? v.s : fmtNum(v.t === 'double' ? 'double' : 'int', v.v)}` } : {}); throw new Ret(v); }
        this.snap(n.id); throw new Stop();
      }
      case 'jump': this.snap(n.id, { note: n.kind }); throw n.kind === 'break' ? new Brk() : new Cont();
      case 'if': {
        const b = this.truth(n.cond); this.cur = n.id; this.snap(n.id, { branch: b, note: n.cond });
        this.list(b ? n.then : n.else); return;
      }
      case 'switch': {
        const v = { t: 'int' as const, v: this.int(this.eval(this.exprOf(n.cond))) };
        let start = -1;
        for (let i = 0; i < n.cases.length && start < 0; i++) {
          const c = n.cases[i]!;
          if (c.isDefault) { start = i; break; }
          let hit = false;
          for (const val of c.vals) { const s = frag(val, 'expr'); if (s.k === 'expr' && this.num(this.eval(s.e)).v === v.v) hit = true; }
          this.cur = n.id;
          this.snap(n.id, { part: `case${i}`, branch: hit, note: `${n.cond} = ${c.vals.join(', ')}` });
          if (hit) start = i;
        }
        if (start < 0) return;
        try {
          for (let i = start; i < n.cases.length; i++) { this.list(n.cases[i]!.body); if (n.cases[i]!.brk) break; }
        } catch (e) { if (!(e instanceof Brk)) throw e; }
        return;
      }
      case 'while':
        for (;;) {
          this.cur = n.id;
          const b = this.truth(n.cond); this.cur = n.id; this.snap(n.id, { branch: b, note: n.cond });
          if (!b) return;
          if (!this.loopBody(n.body)) return;
        }
      case 'do':
        for (;;) {
          if (!this.loopBody(n.body)) return;
          this.cur = n.id;
          const b = this.truth(n.cond); this.cur = n.id; this.snap(n.id, { branch: b, note: n.cond });
          if (!b) return;
        }
      case 'for': {
        const f = this.frame()!;
        f.scopes.push(new Map());
        try {
          this.simple(frag(n.init, 'simple'));
          this.cur = n.id;
          if (n.init.trim()) this.snap(n.id, { part: 'init', note: n.init });
          for (;;) {
            this.cur = n.id;
            const b = n.cond.trim() ? this.truth(n.cond) : true;
            this.cur = n.id;
            this.snap(n.id, { part: 'cond', branch: b, note: n.cond || '1' });
            if (!b) return;
            if (!this.loopBody(n.body)) return;
            this.cur = n.id;
            const st = frag(n.step, 'opt-expr');
            if (st.k === 'expr') { this.eval(st.e); this.cur = n.id; this.snap(n.id, { part: 'step', note: n.step }); }
          }
        } finally { f.scopes.pop(); }
      }
    }
  }

  /** Call a user function: new frame with parameters, run its body, return its value. */
  callUser(f: Func, args: Expr[]): Val {
    if (args.length !== f.params.length) throw E(`${f.name} очікує ${f.params.length} аргумент(и), а передано ${args.length}`, `${f.name} expects ${f.params.length} argument(s) but got ${args.length}`);
    if (this.frames.length > MAX_DEPTH) throw E(`Занадто глибока рекурсія (понад ${MAX_DEPTH} викликів)`, `Recursion is too deep (over ${MAX_DEPTH} calls)`);
    const scope = new Map<string, Var>();
    const shown: string[] = [];
    f.params.forEach((p, i) => {
      const a = args[i]!;
      if (p.array) {
        const v = a.k === 'id' ? this.find(a.name) : undefined;
        if (!v || !isArr(v)) throw E(`Параметр ${p.name} функції ${f.name} очікує масив`, `Parameter ${p.name} of ${f.name} expects an array`);
        scope.set(p.name, v); shown.push(a.k === 'id' ? a.name : '…');
      } else {
        const t = baseType(p.type);
        const v = this.conv(t, this.num(this.eval(a)));
        scope.set(p.name, { type: t, v }); shown.push(fmtNum(t, v).split(' ')[0]!);
      }
    });
    const caller = this.cur;
    const title = `${f.name}(${shown.join(', ')})`;
    this.frames.push({ title, scopes: [scope], func: f });
    let rv: Val | null = null;
    try {
      for (const d of f.decls) this.simple(frag(d, 'simple'));
      this.cur = `fstart:${f.name}`;
      this.snap(`fstart:${f.name}`, { note: title });
      try { for (const n of f.body) this.node(n); this.cur = `fend:${f.name}`; this.snap(`fend:${f.name}`); }
      catch (e) { if (e instanceof Ret) rv = e.v; else throw e; }
    } finally { this.frames.pop(); }
    this.cur = caller;
    const rt = baseType(f.ret);
    if (/^(static\s+)?void$/.test(f.ret.trim())) return { t: 'int', v: 0 };
    if (!rv) throw E(`Функція ${f.name} завершилася без return`, `Function ${f.name} ended without return`);
    const x = this.num(rv);
    return rt === 'double' ? { t: 'double', v: x.v } : { t: 'int', v: this.conv(rt, x) };
  }

  exprOf(s: string): Expr {
    const f = frag(s, 'expr');
    if (f.k !== 'expr') throw E('Порожній вираз', 'Empty expression');
    return f.e;
  }

  truth(cond: string): boolean {
    const s = frag(cond, 'expr');
    if (s.k !== 'expr') throw E('Порожня умова', 'Empty condition');
    return this.num(this.eval(s.e)).v !== 0;
  }

  /** Execute a declaration/expression; returns an optional note. */
  simple(s: Simple): string | undefined {
    if (s.k === 'empty') return undefined;
    if (s.k === 'expr') { this.eval(s.e); return undefined; }
    const type = baseType(s.type);
    for (const it of s.items) {
      if (it.size !== undefined) {
        let n = it.size ? this.int(this.eval(it.size)) : 0;
        let initVals: (number | null)[] = [];
        if (it.init?.k === 'list') initVals = it.init.items.map((x) => this.conv(type, this.num(this.eval(x))));
        else if (it.init?.k === 'str') initVals = [...it.init.v].map((ch) => ch.charCodeAt(0)).concat(0);
        else if (it.init) throw E(`Масив ${it.name} ініціалізують списком {…}`, `Array ${it.name} is initialised with a list {…}`);
        if (!it.size) n = initVals.length;
        if (n <= 0 || n > 10000) throw E(`Недопустимий розмір масиву ${it.name}: ${n}`, `Invalid size of array ${it.name}: ${n}`);
        if (initVals.length > n) throw E(`Забагато значень для масиву ${it.name}[${n}]`, `Too many values for array ${it.name}[${n}]`);
        const arr: (number | null)[] = Array(n).fill(it.init ? 0 : null);
        initVals.forEach((v, i) => { arr[i] = v; });
        this.top().set(it.name, { type, arr });
      } else {
        const v = it.init ? this.conv(type, this.num(this.eval(it.init))) : null;
        this.top().set(it.name, { type, v });
      }
    }
    return undefined;
  }

  conv(type: VType, x: Num): number {
    if (type === 'double') return x.v;
    if (!Number.isFinite(x.v)) throw E('Нескінченність або NaN не можна перетворити на ціле', 'Infinity or NaN cannot be converted to an integer');
    const i = wrap32(Math.trunc(x.v));
    return type === 'char' ? ((i + 128) & 255) - 128 : i;
  }
  num(v: Val): Num {
    if (v.t === 'str') throw E('Рядок не можна використати як число', 'A string cannot be used as a number');
    return v;
  }
  int(v: Val): number {
    const n = this.num(v);
    if (n.t !== 'int') throw E('Тут потрібне ціле число', 'An integer is required here');
    return n.v;
  }

  lref(e: Expr): { get: () => number | null; set: (x: Num) => number; type: VType; name: string } {
    if (e.k === 'id') {
      const v = this.find(e.name);
      if (!v) throw E(`Змінну «${e.name}» не оголошено`, `Variable '${e.name}' is not declared`);
      if (isArr(v)) throw E(`«${e.name}» — масив; потрібен індекс`, `'${e.name}' is an array; an index is required`);
      return { get: () => v.v, set: (x) => (v.v = this.conv(v.type, x)), type: v.type, name: e.name };
    }
    if (e.k === 'idx' && e.a.k === 'id') {
      const v = this.find(e.a.name);
      if (!v) throw E(`Масив «${e.a.name}» не оголошено`, `Array '${e.a.name}' is not declared`);
      if (!isArr(v)) throw E(`«${e.a.name}» не є масивом`, `'${e.a.name}' is not an array`);
      const i = this.int(this.eval(e.i));
      if (i < 0 || i >= v.arr.length) throw E(`Вихід за межі масиву: ${e.a.name}[${i}], розмір ${v.arr.length}`, `Array index out of bounds: ${e.a.name}[${i}], size ${v.arr.length}`);
      return { get: () => v.arr[i]!, set: (x) => (v.arr[i] = this.conv(v.type, x)), type: v.type, name: `${e.a.name}[${i}]` };
    }
    throw E(`«${show(e)}» не є змінною`, `'${show(e)}' is not a variable`);
  }
  read(e: Expr): Num {
    const r = this.lref(e);
    const v = r.get();
    if (v === null) throw E(`Змінна «${r.name}» використовується без початкового значення`, `Variable '${r.name}' is used before it is given a value`);
    return { t: r.type === 'double' ? 'double' : 'int', v };
  }

  arith(op: string, a: Num, b: Num): Num {
    const dbl = a.t === 'double' || b.t === 'double';
    if (['==', '!=', '<', '>', '<=', '>='].includes(op)) {
      const r = op === '==' ? a.v === b.v : op === '!=' ? a.v !== b.v : op === '<' ? a.v < b.v : op === '>' ? a.v > b.v : op === '<=' ? a.v <= b.v : a.v >= b.v;
      return { t: 'int', v: r ? 1 : 0 };
    }
    if (dbl) {
      switch (op) {
        case '+': return { t: 'double', v: a.v + b.v };
        case '-': return { t: 'double', v: a.v - b.v };
        case '*': return { t: 'double', v: a.v * b.v };
        case '/': return { t: 'double', v: a.v / b.v };
        default: throw E(`Операція ${op} визначена лише для цілих чисел`, `Operator ${op} is defined for integers only`);
      }
    }
    switch (op) {
      case '+': return { t: 'int', v: wrap32(a.v + b.v) };
      case '-': return { t: 'int', v: wrap32(a.v - b.v) };
      case '*': return { t: 'int', v: Math.imul(a.v, b.v) };
      case '/': if (b.v === 0) throw E('Ділення на нуль', 'Division by zero'); return { t: 'int', v: wrap32(Math.trunc(a.v / b.v)) };
      case '%': if (b.v === 0) throw E('Остача від ділення на нуль', 'Remainder by zero'); return { t: 'int', v: wrap32(a.v % b.v) };
      case '&': return { t: 'int', v: a.v & b.v };
      case '|': return { t: 'int', v: a.v | b.v };
      case '^': return { t: 'int', v: a.v ^ b.v };
      case '<<': return { t: 'int', v: a.v << b.v };
      case '>>': return { t: 'int', v: a.v >> b.v };
    }
    throw E(`Невідома операція ${op}`, `Unknown operator ${op}`);
  }

  eval(e: Expr): Val {
    switch (e.k) {
      case 'num': return { t: e.f ? 'double' : 'int', v: e.v };
      case 'chr': return { t: 'int', v: e.v };
      case 'str': return { t: 'str', s: e.v };
      case 'id': {
        if (!this.find(e.name) && this.defs.has(e.name)) {
          const s = frag(this.defs.get(e.name)!, 'expr');
          return s.k === 'expr' ? this.eval(s.e) : { t: 'int', v: 0 };
        }
        return this.read(e);
      }
      case 'idx': return this.read(e);
      case 'list': throw E('Список {…} можна використати лише для ініціалізації масиву', 'A list {…} can only initialise an array');
      case 'comma': this.eval(e.l); return this.eval(e.r);
      case 'cond': return this.num(this.eval(e.c)).v !== 0 ? this.eval(e.a) : this.eval(e.b);
      case 'cast': { const x = this.num(this.eval(e.e)); const t = baseType(e.type); return t === 'double' ? { t: 'double', v: x.v } : { t: 'int', v: this.conv(t, x) }; }
      case 'un': {
        if (e.op === '&') throw E('Оператор & використовується лише в scanf', 'The & operator is only used in scanf');
        if (e.op === '++' || e.op === '--') {
          const r = this.lref(e.e); const old = this.read(e.e);
          const nv = r.set(this.arith(e.op[0]!, old, { t: 'int', v: 1 }));
          return { t: old.t, v: nv };
        }
        const x = this.num(this.eval(e.e));
        if (e.op === '-') return x.t === 'int' ? { t: 'int', v: wrap32(-x.v) } : { t: 'double', v: -x.v };
        if (e.op === '+') return x;
        if (e.op === '!') return { t: 'int', v: x.v === 0 ? 1 : 0 };
        if (x.t !== 'int') throw E('Оператор ~ визначений лише для цілих', 'Operator ~ is defined for integers only');
        return { t: 'int', v: ~x.v };
      }
      case 'post': {
        const r = this.lref(e.e); const old = this.read(e.e);
        r.set(this.arith(e.op[0]!, old, { t: 'int', v: 1 }));
        return old;
      }
      case 'bin': {
        if (e.op === '&&') return { t: 'int', v: this.num(this.eval(e.l)).v !== 0 && this.num(this.eval(e.r)).v !== 0 ? 1 : 0 };
        if (e.op === '||') return { t: 'int', v: this.num(this.eval(e.l)).v !== 0 || this.num(this.eval(e.r)).v !== 0 ? 1 : 0 };
        return this.arith(e.op, this.num(this.eval(e.l)), this.num(this.eval(e.r)));
      }
      case 'asg': {
        const r = this.lref(e.l);
        let v = this.num(this.eval(e.r));
        if (e.op !== '=') v = this.arith(e.op.slice(0, -1), this.read(e.l), v);
        const nv = r.set(v);
        return { t: r.type === 'double' ? 'double' : 'int', v: nv };
      }
      case 'call': return this.call(e.name, e.args);
    }
  }

  call(name: string, args: Expr[]): Val {
    const uf = this.funcs.get(name);
    if (uf) return this.callUser(uf, args);
    const d = (i: number) => this.num(this.eval(args[i] ?? { k: 'num', v: 0, f: false, raw: '0' })).v;
    const need = (n: number) => { if (args.length !== n) throw E(`${name} очікує ${n} аргумент(и)`, `${name} expects ${n} argument(s)`); };
    const dbl = (v: number): Num => ({ t: 'double', v });
    switch (name) {
      case 'printf': {
        const f = args[0] ? this.eval(args[0]) : null;
        if (!f || f.t !== 'str') throw E('Першим аргументом printf має бути рядок формату', 'The first argument of printf must be a format string');
        const s = formatC(f.s, args.slice(1).map((a) => this.strOrVal(a)));
        this.write(s); return { t: 'int', v: s.length };
      }
      case 'puts': { const f = args[0] ? this.strOrVal(args[0]) : null; if (!f || f.t !== 'str') throw E('puts приймає рядок', 'puts takes a string'); this.write(f.s + '\n'); return { t: 'int', v: 1 }; }
      case 'putchar': { need(1); const c = this.conv('int', this.num(this.eval(args[0]!))); this.write(String.fromCharCode(c & 255)); return { t: 'int', v: c }; }
      case 'getchar': { need(0); if (this.inPos >= this.stdin.length) return { t: 'int', v: -1 }; return { t: 'int', v: this.stdin.charCodeAt(this.inPos++) }; }
      case 'scanf': return this.scanf(args);
      case 'abs': case 'labs': { need(1); const x = this.num(this.eval(args[0]!)); return { t: 'int', v: wrap32(Math.abs(this.conv('int', x))) }; }
      case 'sqrt': need(1); return dbl(Math.sqrt(d(0)));
      case 'pow': need(2); return dbl(Math.pow(d(0), d(1)));
      case 'fabs': need(1); return dbl(Math.abs(d(0)));
      case 'sin': case 'cos': case 'tan': case 'asin': case 'acos': case 'atan': case 'exp': case 'log': case 'log10': case 'log2': case 'floor': case 'ceil': case 'round': case 'trunc': case 'cbrt':
        need(1); return dbl((Math as unknown as Record<string, (x: number) => number>)[name]!(d(0)));
      case 'atan2': need(2); return dbl(Math.atan2(d(0), d(1)));
      case 'hypot': need(2); return dbl(Math.hypot(d(0), d(1)));
      case 'fmod': need(2); return dbl(d(0) % d(1));
    }
    throw E(`Функцію ${name}() не можна виконати покроково (підтримуються printf, scanf, puts, putchar, getchar і функції math.h)`, `Function ${name}() cannot be stepped through (printf, scanf, puts, putchar, getchar and math.h functions are supported)`);
  }

  /** A char array passed by name becomes a string (for %s and puts). */
  strOrVal(a: Expr): Val {
    if (a.k === 'id') {
      const v = this.find(a.name);
      if (v && isArr(v)) {
        let s = '';
        for (const c of v.arr) { if (c === null) throw E(`Рядок «${a.name}» не завершено символом '\\0'`, `String '${a.name}' is not terminated by '\\0'`); if (c === 0) return { t: 'str', s }; s += String.fromCharCode(c & 255); }
        throw E(`Рядок «${a.name}» не завершено символом '\\0'`, `String '${a.name}' is not terminated by '\\0'`);
      }
    }
    return this.eval(a);
  }

  write(s: string) {
    this.out += s;
    if (this.out.length > 100000) throw E('Забагато виведення', 'Too much output');
  }

  scanf(args: Expr[]): Val {
    const f = args[0] ? this.eval(args[0]) : null;
    if (!f || f.t !== 'str') throw E('Першим аргументом scanf має бути рядок формату', 'The first argument of scanf must be a format string');
    const fmt = f.s, inp = this.stdin;
    let ai = 1, count = 0, i = 0;
    const skipWs = () => { while (this.inPos < inp.length && /\s/.test(inp[this.inPos]!)) this.inPos++; };
    while (i < fmt.length) {
      const ch = fmt[i]!;
      if (/\s/.test(ch)) { skipWs(); i++; continue; }
      if (ch !== '%') { if (inp[this.inPos] === ch) { this.inPos++; i++; continue; } break; }
      const m = fmt.slice(i).match(/^%(\*?)(\d*)(hh|h|ll|l|L)?([dicfeEgGu%])/);
      if (!m) throw E(`Специфікатор ${fmt.slice(i, i + 3)} у scanf не підтримується`, `Specifier ${fmt.slice(i, i + 3)} in scanf is not supported`);
      i += m[0].length;
      const conv = m[4]!;
      if (conv === '%') { skipWs(); if (inp[this.inPos] === '%') { this.inPos++; continue; } break; }
      if (conv !== 'c') skipWs();
      if (this.inPos >= inp.length) { if (count === 0) return { t: 'int', v: -1 }; break; }
      const rest = inp.slice(this.inPos, m[2] ? this.inPos + Number(m[2]) : undefined);
      let val: Num | null = null, len = 0;
      if (conv === 'c') { val = { t: 'int', v: inp.charCodeAt(this.inPos) }; len = 1; }
      else if ('dui'.includes(conv)) { const mm = rest.match(/^[+-]?\d+/); if (mm) { val = { t: 'int', v: wrap32(parseInt(mm[0], 10)) }; len = mm[0].length; } }
      else { const mm = rest.match(/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?|^[+-]?(inf|nan)/i); if (mm) { val = { t: 'double', v: parseFloat(mm[0]) }; len = mm[0].length; } }
      if (!val) break;
      this.inPos += len;
      if (m[1]) continue;
      const a = args[ai++];
      if (!a) throw E('У scanf замало аргументів для формату', 'scanf has fewer arguments than the format needs');
      if (!(a.k === 'un' && a.op === '&')) throw E(`У scanf перед «${show(a)}» потрібен & (адреса змінної)`, `scanf needs & (the variable's address) before '${show(a)}'`);
      const r = this.lref(a.e);
      const isD = 'feEgG'.includes(conv);
      if (isD && r.type !== 'double') throw E(`Формат %${m[3] ?? ''}${conv} читає дробове число, а «${r.name}» має тип ${r.type}`, `Format %${m[3] ?? ''}${conv} reads a real number but '${r.name}' is ${r.type}`);
      if (isD && m[3] !== 'l' && m[3] !== 'L') throw E(`Для double у scanf потрібен %l${conv}, а не %${conv}`, `scanf needs %l${conv} for double, not %${conv}`);
      if (!isD && r.type === 'double') throw E(`Формат %${conv} читає ціле, а «${r.name}» має тип double (потрібен %lf)`, `Format %${conv} reads an integer but '${r.name}' is double (use %lf)`);
      r.set(val);
      count++;
    }
    return { t: 'int', v: count };
  }
}

/** printf-style formatting for %d %i %u %c %s %f %e %g %x %o %% with flags, width and precision. */
export function formatC(fmt: string, args: Val[]): string {
  let ai = 0;
  return fmt.replace(/%([-+ 0#]*)(\d+|\*)?(?:\.(\d+|\*))?(hh|h|ll|l|L|z)?([diufFeEgGcsxXo%])/g, (all, flags: string, w: string | undefined, p: string | undefined, _len, conv: string) => {
    if (conv === '%') return '%';
    const take = (): Val => { const v = args[ai++]; if (!v) throw E(`printf: для ${all} немає аргументу`, `printf: no argument for ${all}`); return v; };
    let width = w === '*' ? (take() as Num).v : w ? Number(w) : 0;
    const prec = p === '*' ? (take() as Num).v : p !== undefined ? Number(p) : undefined;
    const a = take();
    let s: string;
    const numArg = (): Num => { if (a.t === 'str') throw E(`printf: ${all} очікує число, а отримано рядок`, `printf: ${all} expects a number, got a string`); return a; };
    switch (conv) {
      case 'd': case 'i': case 'u': {
        const n = numArg();
        if (n.t === 'double') throw E(`printf: ${all} очікує ціле, а отримано double (використайте %f)`, `printf: ${all} expects an integer but got a double (use %f)`);
        let v = n.v; if (conv === 'u') v = v >>> 0;
        s = Math.abs(v).toString(); if (prec !== undefined) s = s.padStart(prec, '0');
        s = (v < 0 ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '') + s;
        break;
      }
      case 'x': case 'X': case 'o': { const n = numArg(); s = (n.v >>> 0).toString(conv === 'o' ? 8 : 16); if (conv === 'X') s = s.toUpperCase(); break; }
      case 'c': { const n = numArg(); s = String.fromCharCode(n.v & 255); break; }
      case 's': if (a.t !== 'str') throw E('printf: %s очікує рядок', 'printf: %s expects a string'); s = prec !== undefined ? a.s.slice(0, prec) : a.s; break;
      default: {
        const n = numArg();
        if (n.t === 'int') throw E(`printf: ${all} очікує double, а отримано ціле (використайте %d або (double))`, `printf: ${all} expects a double but got an integer (use %d or (double))`);
        const v = n.v, pr = prec ?? 6;
        if (!Number.isFinite(v)) s = Number.isNaN(v) ? 'nan' : v > 0 ? 'inf' : '-inf';
        else if (conv === 'f' || conv === 'F') s = v.toFixed(pr);
        else if (conv === 'e' || conv === 'E') s = expo(v, pr);
        else {
          const P = pr === 0 ? 1 : pr;
          const ex = v === 0 ? 0 : Math.floor(Math.log10(Math.abs(Number(v.toPrecision(P)))));
          s = ex < -4 || ex >= P ? expo(v, P - 1) : v.toFixed(Math.max(0, P - 1 - ex));
          if (!flags.includes('#')) s = s.replace(/(\.\d*?)0+(e|$)/, '$1$2').replace(/\.(e|$)/, '$1');
        }
        if (conv === 'E' || conv === 'G') s = s.toUpperCase();
        if (v >= 0 && flags.includes('+')) s = '+' + s; else if (v >= 0 && flags.includes(' ')) s = ' ' + s;
      }
    }
    if (width < 0) { flags += '-'; width = -width; }
    if (s.length < width) {
      if (flags.includes('-')) s = s.padEnd(width);
      else if (flags.includes('0') && conv !== 's' && conv !== 'c') { const sign = /^[-+ ]/.test(s) ? s[0]! : ''; s = sign + s.slice(sign.length).padStart(width - sign.length, '0'); }
      else s = s.padStart(width);
    }
    return s;
  });
}

function expo(v: number, pr: number): string {
  const [m, e] = v.toExponential(pr).split('e');
  const ev = Number(e);
  return `${m}e${ev < 0 ? '-' : '+'}${String(Math.abs(ev)).padStart(2, '0')}`;
}
