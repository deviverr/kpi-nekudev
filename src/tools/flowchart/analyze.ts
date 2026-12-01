// Static facts about a program tree: declared variables, undeclared ones with an inferred type, math.h use.
import { parseFragment, walk, type Expr, type Simple } from './c-ast';
import { walkNodes, type Node, type Program } from './tree';

export const MATH = new Set(['sqrt', 'pow', 'fabs', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'exp', 'log', 'log10', 'log2', 'floor', 'ceil', 'round', 'fmod', 'trunc', 'hypot', 'cbrt']);
export const LIB = new Set([...MATH, 'abs', 'labs', 'printf', 'scanf', 'puts', 'putchar', 'getchar']);

export type VType = 'int' | 'double' | 'char';
export interface Inferred { name: string; type: VType; array: boolean }

export function baseType(t: string): VType {
  if (/\b(double|float)\b/.test(t)) return 'double';
  if (/^(const |unsigned |signed |static )*char$/.test(t)) return 'char';
  return 'int';
}

const tryParse = (s: string, w: 'simple' | 'expr' | 'opt-expr'): Simple | null => { try { return parseFragment(s, w); } catch { return null; } };

/** All fragments of a program in execution-ish order. */
export function fragments(p: Program): Simple[] {
  return bodyFragments(p.body, [...p.globals, ...p.decls]);
}
/** Fragments of one body (main or a function) preceded by declarations. */
export function bodyFragments(body: Node[], decls: string[] = []): Simple[] {
  const out: Simple[] = [];
  const add = (s: string, w: 'simple' | 'expr' | 'opt-expr') => { const r = tryParse(s, w); if (r) out.push(r); };
  decls.forEach((g) => add(g, 'simple'));
  walkNodes(body, (n) => {
    if (n.k === 'stmt') add(n.code, 'simple');
    else if (n.k === 'ret') add(n.code, 'opt-expr');
    else if (n.k === 'for') { add(n.init, 'simple'); add(n.cond, 'opt-expr'); add(n.step, 'opt-expr'); }
    else if (n.k === 'switch') { add(n.cond, 'expr'); n.cases.forEach((c) => c.vals.forEach((v) => add(v, 'expr'))); }
    else if (n.k !== 'jump') add(n.cond, 'expr');
  });
  return out;
}

const exprsOf = (s: Simple): Expr[] => s.k === 'expr' ? [s.e] : s.k === 'decl' ? s.items.flatMap((i) => [i.size, i.init].filter((x): x is Expr => !!x)) : [];

export function analyze(p: Program) {
  const frs = fragments(p);
  const declared = new Map<string, VType>();
  for (const s of frs) if (s.k === 'decl') for (const it of s.items) if (!declared.has(it.name)) declared.set(it.name, baseType(s.type));
  const defines = new Set(p.defines.map((d) => d.name));
  const used = new Map<string, { array: boolean; dbl: boolean; chr: boolean }>();
  let usesMath = false;
  const calls = new Set<string>();
  const note = (name: string) => { let u = used.get(name); if (!u) used.set(name, (u = { array: false, dbl: false, chr: false })); return u; };
  const assigns: [string, Expr][] = [];
  for (const s of frs) for (const e of exprsOf(s)) walk(e, (x) => {
    if (x.k === 'call') { calls.add(x.name); if (MATH.has(x.name)) usesMath = true; }
    if (x.k === 'id' && !declared.has(x.name) && !defines.has(x.name)) note(x.name);
    if (x.k === 'idx' && x.a.k === 'id' && !declared.has(x.a.name)) note(x.a.name).array = true;
    if (x.k === 'asg') { const t = x.l.k === 'id' ? x.l.name : x.l.k === 'idx' && x.l.a.k === 'id' ? x.l.a.name : ''; if (t) assigns.push([t, x.r]); }
    if (x.k === 'call' && x.name === 'scanf' && x.args[0]?.k === 'str') {
      const specs = [...x.args[0].v.matchAll(/%[*]?\d*(l?[a-zA-Z])/g)].filter((m) => !m[0].includes('*')).map((m) => m[1]!);
      x.args.slice(1).forEach((a, i) => {
        const tgt = a.k === 'un' && a.op === '&' ? a.e : a;
        const nm = tgt.k === 'id' ? tgt.name : tgt.k === 'idx' && tgt.a.k === 'id' ? tgt.a.name : '';
        if (!nm || declared.has(nm)) return;
        const sp = specs[i] ?? '';
        if (/^l?[feg]$/i.test(sp)) note(nm).dbl = true;
        if (sp === 'c') note(nm).chr = true;
      });
    }
  });
  // a variable is double if it is assigned something double-typed (fixpoint)
  const isDbl = (e: Expr): boolean => {
    let d = false;
    walk(e, (x) => {
      if (x.k === 'num' && x.f) d = true;
      if (x.k === 'call' && MATH.has(x.name)) d = true;
      if (x.k === 'cast' && baseType(x.type) === 'double') d = true;
      if (x.k === 'id' && (declared.get(x.name) === 'double' || used.get(x.name)?.dbl)) d = true;
    });
    return d;
  };
  for (let changed = true; changed;) {
    changed = false;
    for (const [nm, e] of assigns) { const u = used.get(nm); if (u && !u.dbl && isDbl(e)) { u.dbl = true; changed = true; } }
  }
  for (const f of p.funcs ?? []) for (const s of bodyFragments(f.body, f.decls)) for (const e of exprsOf(s)) walk(e, (x) => { if (x.k === 'call' && MATH.has(x.name)) usesMath = true; });
  const funcs = calls;
  const undeclared: Inferred[] = [...used].filter(([nm]) => !funcs.has(nm) || used.get(nm)!.array)
    .map(([name, u]) => ({ name, type: u.dbl ? 'double' : u.chr ? 'char' : 'int', array: u.array }));
  return { declared, undeclared, usesMath, calls };
}
