/**
 * Checks the facts of four КДМ topics: resolution, predicate-logic, automata, grammars (pages in both languages, lessons).
 * Tables, proofs and grammars are read from the pages themselves where possible, then verified by brute force.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { readInput } from '../../src/tools/kdm/logic';

const LANGS = ['uk', 'en'] as const;
const page = (lang: string, slug: string) => readFileSync(`content/${lang}/kdm/${slug}.mdx`, 'utf8');
const both = (slug: string, ...parts: string[]) => {
  for (const l of LANGS) for (const p of parts) expect(page(l, slug), `${l}/${slug}: ${p}`).toContain(p);
};
interface Step { t: string; id?: string; options?: { uk: string[]; en: string[] }; answer?: number; answers?: { uk: string[]; en: string[] }; items?: { uk: string[]; en: string[] } }
const step = (slug: string, id: string): Step =>
  (JSON.parse(readFileSync(`lessons/kdm/${slug}.json`, 'utf8')) as { steps: Step[] }).steps.find((s) => s.id === id)!;
const right = (slug: string, id: string) => { const s = step(slug, id); return s.options!.en[s.answer!]!; };
const taut = (s: string) => readInput(s).vec.every((x) => x === 1);
/** All words over the alphabet up to the given length. */
const words = (abc: string, max: number): string[] => {
  const out = ['']; let last = [''];
  for (let i = 0; i < max; i++) { last = last.flatMap((w) => [...abc].map((c) => w + c)); out.push(...last); }
  return out;
};

describe('both languages share formulas', () => {
  for (const slug of ['resolution', 'predicate-logic', 'automata', 'grammars']) it(slug, () => {
    const dollar = (l: string) => [...page(l, slug).matchAll(/\$\$[\s\S]+?\$\$|\$[^$\n]+\$/g)].map((m) => m[0]).sort();
    expect(dollar('uk')).toEqual(dollar('en'));
  });
});

// ---------- resolution ----------
type Clause = string; // sorted literals joined by space, '' = empty clause
const clause = (lits: string[]): Clause => [...new Set(lits)].sort().join(' ');
const neg = (l: string) => (l[0] === '-' ? l.slice(1) : `-${l}`);
const resolvents = (a: Clause, b: Clause): Clause[] => {
  const A = a.split(' ').filter(Boolean), B = b.split(' ').filter(Boolean);
  return A.filter((l) => B.includes(neg(l))).map((l) => clause([...A.filter((x) => x !== l), ...B.filter((x) => x !== neg(l))]));
};
const saturate = (start: Clause[]) => {
  const s = new Set(start);
  for (let n = -1; n !== s.size;) { n = s.size; for (const a of [...s]) for (const b of [...s]) for (const r of resolvents(a, b)) s.add(r); }
  return s;
};
const texClause = (t: string): Clause => (t === '\\square' ? '' : clause(t.split('\\lor').map((x) => x.trim().replace('\\neg ', '-'))));
const holds = (c: Clause, v: Record<string, boolean>) => c.split(' ').filter(Boolean).some((l) => (l[0] === '-' ? !v[l.slice(1)] : v[l]));

type F = string | ['n', F] | ['i', F, F];
const parseF = (src: string): F => {
  const tk = src.match(/\\to|\\neg|[A-Z()]/g)!; let i = 0;
  const atom = (): F => { const t = tk[i++]!; if (t === '\\neg') return ['n', atom()]; if (t === '(') { const f = imp(); expect(tk[i++]).toBe(')'); return f; } return t; };
  const imp = (): F => { const l = atom(); if (tk[i] !== '\\to') return l; i++; return ['i', l, imp()]; };
  const f = imp(); expect(i).toBe(tk.length); return f;
};
const eq = (a: F, b: F) => JSON.stringify(a) === JSON.stringify(b);
const match = (p: F, f: F, env: Record<string, F>): boolean => {
  if (typeof p === 'string') { if (env[p] === undefined) { env[p] = f; return true; } return eq(env[p]!, f); }
  return typeof f !== 'string' && p[0] === f[0] && p.slice(1).every((x, k) => match(x as F, f[k + 1] as F, env));
};
const ascii = (f: F): string => (typeof f === 'string' ? f.toLowerCase() : f[0] === 'n' ? `¬${ascii(f[1])}` : `(${ascii(f[1])} → ${ascii(f[2])})`);

describe('resolution', () => {
  it.each(LANGS)('the example proof is valid (%s)', (l) => {
    const rows = [...page(l, 'resolution').matchAll(/^\| (\d) \| \$(.+?)\$ \| (.+?) \|$/gm)];
    expect(rows).toHaveLength(7);
    const proof: Clause[] = [];
    for (const [, n, tex, why] of rows) {
      const c = texClause(tex!), from = /^(\d), (\d):/.exec(why!);
      expect(+n!).toBe(proof.length + 1);
      if (from) expect(resolvents(proof[+from[1]! - 1]!, proof[+from[2]! - 1]!)).toContain(c);
      proof.push(c);
    }
    expect(proof.slice(0, 4)).toEqual([clause(['p', 'q']), clause(['-p', 'r']), clause(['-q', 'r']), '-r']);
    expect(proof[6]).toBe('');
  });
  it('tool preset is a tautology and the suggested change breaks it', () => {
    both('resolution', 'expr="(p ∨ q) ∧ (p → r) ∧ (q → r) → r"');
    expect(taut('(p ∨ q) ∧ (p → r) ∧ (q → r) → r')).toBe(true);
    expect(taut('(p ∨ q) ∧ (p → r) → r')).toBe(false);
  });
  it('inference rules and proof methods', () => {
    for (const f of ['a ∧ (a → b) → b', '(a → b) ∧ ¬b → ¬a', '(a → b) ∧ (b → c) → (a → c)', '(a ∨ b) ∧ ¬a → b', 'a ∧ b → a', 'a → a ∨ b',
      '(a → b) ↔ (¬b → ¬a)', '(a ∨ d → b) ↔ ((a → b) ∧ (d → b))', '(a ∧ ¬b → c ∧ ¬c) ↔ (a → b)', '(x ∨ a) ∧ (¬x ∨ b) → a ∨ b']) expect(taut(f), f).toBe(true);
    expect(taut('(a → b) ∧ b → a')).toBe(false);
  });
  it.each(LANGS)('axioms are tautologies and the derivation is correct (%s)', (l) => {
    const src = page(l, 'resolution');
    const ax = [...src.matchAll(/^\d\. \$([^$]+)\$$/gm)].map((m) => parseF(m[1]!));
    expect(ax).toHaveLength(3);
    for (const a of ax) expect(taut(ascii(a)), ascii(a)).toBe(true);
    const lines = [...src.matchAll(/^\d\. \$([^$]+)\$ — (.+)$/gm)].map((m) => ({ f: parseF(m[1]!), why: m[2]! }));
    expect(lines).toHaveLength(7);
    for (const { f, why } of lines) {
      const a = /(?:аксіома|axiom) (\d)/.exec(why), mp = /(\d) (?:і|and) (\d)/.exec(why);
      if (a) expect(match(ax[+a[1]! - 1]!, f, {}), why).toBe(true);
      else if (mp) expect(lines[+mp[2]! - 1]!.f, why).toEqual(['i', lines[+mp[1]! - 1]!.f, f]);
      else expect([['i', 'A', 'B'], ['i', 'B', 'C']]).toContainEqual(f);
    }
    expect(lines[6]!.f).toEqual(['i', 'A', 'C']);
  });
  it('failed proof: p does not follow from p → q and q', () => {
    const s = ['-p q', 'q', '-p'];
    expect([...saturate(s)].sort()).toEqual([...s].sort());
    expect(s.every((c) => holds(c, { p: false, q: true }))).toBe(true);
  });
  it('one pair per step', () => {
    expect(resolvents('p q', '-p -q').sort()).toEqual([clause(['q', '-q']), clause(['p', '-p'])].sort());
    expect(saturate(['p q', '-p -q'].map((c) => clause(c.split(' ')))).has('')).toBe(false);
    expect(['p q', '-p -q'].every((c) => holds(c, { p: true, q: false }))).toBe(true);
  });
  it('saturation is sound and complete on all clause sets over two variables', () => {
    const all = ['p', 'q', '-p', '-q', 'p q', '-p q', 'p -q', '-p -q'].map((c) => clause(c.split(' ')));
    for (let m = 1; m < 256; m++) {
      const set = all.filter((_, i) => (m >> i) & 1);
      const sat = [0, 1, 2, 3].some((v) => set.every((c) => holds(c, { p: !!(v & 1), q: !!(v & 2) })));
      expect(saturate(set).has('')).toBe(!sat);
    }
  });
  it('lesson answers', () => {
    expect(right('resolution', 'valid-rule')).toBe('from $A \\to B$ and $B$ follows $A$');
    expect(resolvents('p q', '-p r')).toEqual([texClause(right('resolution', 'resolvent').slice(1, -1))]);
    expect(right('resolution', 'negate')).toBe('two clauses: $\\neg p$ and $\\neg q$');
    expect(resolvents('p q', '-p -q')).toContain(texClause(right('resolution', 'two-pairs').slice(1, -1)));
    // shortest refutation of {¬q∨r, q, ¬r} has two steps
    const start = [clause(['-q', 'r']), 'q', '-r'];
    const one = start.flatMap((a) => start.flatMap((b) => resolvents(a, b)));
    expect(one).not.toContain('');
    expect(one.some((c) => start.some((b) => resolvents(c, b).includes('')))).toBe(true);
    expect(step('resolution', 'last-step').answers!.en).toContain('2');
  });
});

// ---------- predicate logic ----------
type P1 = (x: number) => boolean;
type P2 = (x: number, y: number) => boolean;
const dom = (n: number) => Array.from({ length: n }, (_, i) => i);
const unary = (n: number): P1[] => dom(2 ** n).map((m) => (x) => !!((m >> x) & 1));
const binary = (n: number): P2[] => dom(2 ** (n * n)).map((m) => (x, y) => !!((m >> (x * n + y)) & 1));
const always = (f: (M: number[], F: P1, H: P1, g: boolean) => boolean) =>
  [1, 2, 3].every((n) => unary(n).every((F) => unary(n).every((H) => [true, false].every((g) => f(dom(n), F, H, g)))));

describe('predicate-logic', () => {
  it('example tables', () => {
    const M = [1, 2, 3];
    const vals = (P: P2) => [M.every((x) => M.some((y) => P(x, y))), M.some((y) => M.every((x) => P(x, y))), M.some((x) => M.some((y) => P(x, y))), M.every((x) => M.every((y) => P(x, y)))];
    expect(vals((x, y) => x !== y)).toEqual([true, false, true, false]);
    expect(M.some((x) => M.every((y) => x === y))).toBe(false);
    expect(vals((x, y) => x <= y).slice(0, 2)).toEqual([true, true]);
    for (const l of LANGS) expect([...page(l, 'predicate-logic').matchAll(/^\| \$\\(?:forall|exists) .*P\(x, y\)\$ \|.*\| ([01]) \|$/gm)].map((m) => m[1]).join('')).toBe('1010');
    expect(right('predicate-logic', 'order-le')).toContain('Yes');
  });
  it('quantifier laws on all predicates over domains of 1–3 elements', () => {
    expect(always((M, F) => !M.every(F) === M.some((x) => !F(x)) && !M.some(F) === M.every((x) => !F(x)))).toBe(true);
    expect(always((M, F, H) => (M.every(F) && M.every(H)) === M.every((x) => F(x) && H(x)))).toBe(true);
    expect(always((M, F, H) => (M.some(F) || M.some(H)) === M.some((x) => F(x) || H(x)))).toBe(true);
    expect(always((M, F, _, g) => (M.every(F) || g) === M.every((x) => F(x) || g) && (M.some(F) && g) === M.some((x) => F(x) && g)
      && (M.every(F) && g) === M.every((x) => F(x) && g) && (M.some(F) || g) === M.some((x) => F(x) || g))).toBe(true);
    expect(always((M, S, E) => !M.every((x) => !S(x) || E(x)) === M.some((x) => S(x) && !E(x)))).toBe(true);
    for (const n of [1, 2, 3]) for (const P of binary(n)) {
      const M = dom(n);
      expect(M.every((x) => M.every((y) => P(x, y)))).toBe(M.every((y) => M.every((x) => P(x, y))));
      if (M.some((y) => M.every((x) => P(x, y)))) expect(M.every((x) => M.some((y) => P(x, y)))).toBe(true);
    }
  });
  it('the two non-laws really fail', () => {
    expect(always((M, F, H) => (M.every(F) || M.every(H)) === M.every((x) => F(x) || H(x)))).toBe(false);
    expect(always((M, F, H) => (M.some(F) && M.some(H)) === M.some((x) => F(x) && H(x)))).toBe(false);
  });
  it('all prenex steps are equivalent', () => {
    both('predicate-logic', '$\\exists x\\, \\forall z\\, \\exists y\\, (\\neg P(x) \\lor \\neg Q(z) \\lor R(z, y))$');
    let swapped = true;
    for (const n of [1, 2]) for (const P of unary(n)) for (const Q of unary(n)) for (const R of binary(n)) {
      const M = dom(n);
      const imp = !M.every(P) || M.every((x) => !Q(x) || M.some((y) => R(x, y)));
      const s2 = M.some((x) => !P(x)) || M.every((x) => !Q(x) || M.some((y) => R(x, y)));
      const s4 = M.some((x) => M.every((z) => M.some((y) => !P(x) || !Q(z) || R(z, y))));
      const alt = M.every((z) => M.some((x) => M.some((y) => !P(x) || !Q(z) || R(z, y))));
      const bad = M.some((x) => M.some((y) => M.every((z) => !P(x) || !Q(z) || R(z, y))));
      expect([s2, s4, alt]).toEqual([imp, imp, imp]);
      if (bad !== imp) swapped = false;
    }
    expect(swapped).toBe(false); // ∀z∃y must keep its order
  });
  it('lesson prenex steps and rules of the calculus', () => {
    expect(always((M, P, Q) => {
      const v = !M.every(P) || M.every(Q);
      return v === (M.some((x) => !P(x)) || M.every(Q)) && v === M.some((x) => M.every((z) => !P(x) || Q(z)));
    })).toBe(true);
    expect(step('predicate-logic', 'prenex').items!.en[3]).toBe('$\\exists x\\, \\forall z\\, (\\neg P(x) \\lor Q(z))$');
    expect(always((M, F, _, g) => (!M.every((x) => !g || F(x)) || !g || M.every(F)) && (!M.every((x) => !F(x) || g) || !M.some(F) || g))).toBe(true);
    expect(right('predicate-logic', 'distribute')).toBe('$\\forall x\\, F \\lor \\forall x\\, H \\equiv \\forall x\\, (F \\lor H)$');
    expect(right('predicate-logic', 'negation')).toBe('$\\exists x\\, (S(x) \\land \\neg E(x))$');
  });
});

// ---------- automata ----------
interface Dfa { start: string; acc: Set<string>; f: Record<string, Record<string, string>> }
interface Nfa { start: string; acc: string[]; f: Record<string, Record<string, string[]>> } // key 'e' = ε
const run = (d: Dfa, w: string) => [...w].reduce((s, c) => d.f[s]![c]!, d.start);
const accepts = (d: Dfa, w: string) => d.acc.has(run(d, w));
const closure = (n: Nfa, s: Iterable<string>) => { const r = new Set(s); for (const q of r) for (const t of n.f[q]?.e ?? []) r.add(t); return r; };
const move = (n: Nfa, s: Iterable<string>, c: string) => closure(n, [...s].flatMap((q) => n.f[q]?.[c] ?? []));
const nAccepts = (n: Nfa, w: string) => [...[...w].reduce((s, c) => move(n, s, c), closure(n, [n.start]))].some((q) => n.acc.includes(q));
const key = (s: Iterable<string>) => [...s].sort().join(',');
const determinize = (n: Nfa, abc: string): Dfa => {
  const start = key(closure(n, [n.start])), f: Dfa['f'] = {}, todo = [start];
  while (todo.length) {
    const k = todo.pop()!; if (f[k]) continue; f[k] = {};
    for (const c of abc) todo.push((f[k]![c] = key(move(n, k.split(',').filter(Boolean), c))));
  }
  return { start, f, acc: new Set(Object.keys(f).filter((k) => k.split(',').some((q) => n.acc.includes(q)))) };
};
/** Partition refinement; also used for Moore machines by passing an output label. */
const classes = (states: string[], label: (s: string) => string, f: Dfa['f'], abc: string) => {
  let cls = Object.fromEntries(states.map((s) => [s, label(s)]));
  for (let n = 0; ;) {
    const sig = Object.fromEntries(states.map((s) => [s, [cls[s], ...[...abc].map((c) => cls[f[s]![c]!])].join('|')]));
    const m = new Set(Object.values(sig)).size; cls = sig;
    if (m === n) return states.reduce<Record<string, string[]>>((g, s) => { (g[sig[s]!] ??= []).push(s); return g; }, {});
    n = m;
  }
};
const dfaClasses = (d: Dfa, abc: string) => Object.values(classes(Object.keys(d.f), (s) => (d.acc.has(s) ? '1' : '0'), d.f, abc)).map(key).sort();

const nfaAA: Nfa = { start: 'q0', acc: ['q2'], f: { q0: { a: ['q0', 'q1'], b: ['q0'] }, q1: { a: ['q2'] }, q2: { a: ['q2'], b: ['q2'] } } };
const names: Record<string, string> = { A: 'q0', B: 'q0,q1', C: 'q0,q1,q2', D: 'q0,q2' };
const minAA: Dfa = { start: 'A', acc: new Set(['E']), f: { A: { a: 'B', b: 'A' }, B: { a: 'E', b: 'A' }, E: { a: 'E', b: 'E' } } };
const W = words('ab', 11);

describe('automata', () => {
  it('pages show the NFA and the minimal DFA used here', () => {
    both('automata', '| → $q_0$ | $\\{q_0, q_1\\}$ | $\\{q_0\\}$ |', '| $q_1$ | $\\{q_2\\}$ | $\\varnothing$ |', '| \\* $q_2$ | $\\{q_2\\}$ | $\\{q_2\\}$ |',
      '| → $A$ | $B$ | $A$ |', '| $B$ | $E$ | $A$ |', '| \\* $E$ | $E$ | $E$ |', 'int f[3][2] = {{1, 0}, {2, 0}, {2, 2}};');
  });
  it('determinization table equals the computed one', () => {
    const d = determinize(nfaAA, 'ab');
    expect(Object.keys(d.f).sort()).toEqual(Object.values(names).sort());
    for (const l of LANGS) {
      const rows = [...page(l, 'automata').matchAll(/^\| (→ |\\\* )?\$([A-D]) = \\\{(.+?)\\\}\$ \| \$([A-D])\$ \| \$([A-D])\$ \|$/gm)];
      expect(rows).toHaveLength(4);
      for (const [, mark, n, set, a, b] of rows) {
        const k = set!.replace(/_| /g, '');
        expect(k).toBe(names[n!]);
        expect([d.f[k]!.a, d.f[k]!.b]).toEqual([names[a!], names[b!]]);
        expect(d.acc.has(k)).toBe(mark === '\\* ');
      }
    }
  });
  it('NFA = DFA = minimal DFA = "contains aa" on all words up to length 11', () => {
    const d = determinize(nfaAA, 'ab');
    for (const w of W) { const want = w.includes('aa'); if (nAccepts(nfaAA, w) !== want || accepts(d, w) !== want || accepts(minAA, w) !== want) expect.fail(w); }
  });
  it('minimization merges exactly C and D; the result is minimal', () => {
    expect(dfaClasses(determinize(nfaAA, 'ab'), 'ab')).toEqual(['q0', 'q0,q1', key(['q0,q1,q2', 'q0,q2'])].sort());
    expect(dfaClasses(minAA, 'ab')).toEqual(['A', 'B', 'E']);
    // Myhill–Nerode: three pairwise distinguishable words
    for (const [u, v] of [['', 'a'], ['', 'aa'], ['a', 'aa']]) expect(words('ab', 2).some((z) => (u + z).includes('aa') !== (v + z).includes('aa'))).toBe(true);
  });
  it('traces', () => {
    expect([...'abaab'].map((_, i) => run(minAA, 'abaab'.slice(0, i + 1))).join('')).toBe('BABEE');
    expect(`$${run(minAA, 'abab')}$`).toBe(right('automata', 'run'));
  });
  it('Mealy and Moore change detectors agree; the Moore one is minimal', () => {
    const cell: Record<string, [string, number]> = {};
    const f: Dfa['f'] = {}, g: Record<string, string> = {};
    const src = page('uk', 'automata');
    for (const m of src.matchAll(/^\| (?:→ )?\$(s_\d)\$ \| \$(s_\d)\$ \/ (\d) \| \$(s_\d)\$ \/ (\d) \|$/gm)) { cell[`${m[1]}0`] = [m[2]!, +m[3]!]; cell[`${m[1]}1`] = [m[4]!, +m[5]!]; expect(page('en', 'automata')).toContain(m[0]); }
    for (const m of src.matchAll(/^\| (?:→ )?\$(m_\d)\$ \| \$(m_\d)\$ \| \$(m_\d)\$ \| (\d) \|$/gm)) { f[m[1]!] = { 0: m[2]!, 1: m[3]! }; g[m[1]!] = m[4]!; expect(page('en', 'automata')).toContain(m[0]); }
    expect([Object.keys(cell).length, Object.keys(f).length]).toEqual([4, 4]);
    const mealy = (w: string) => { let s = 's_0', o = ''; for (const c of w) { const [t, x] = cell[s + c]!; s = t; o += x; } return o; };
    const moore = (w: string) => { let s = 'm_0', o = ''; for (const c of w) { s = f[s]![c]!; o += g[s]; } return o; };
    for (const w of words('01', 9)) {
      const want = [...w].map((c, i) => +(c !== (w[i - 1] ?? '0'))).join('');
      if (mealy(w) !== want || moore(w) !== want) expect.fail(w);
    }
    expect(mealy('0110')).toBe('0101');
    expect(Object.keys(classes(Object.keys(f), (s) => g[s]!, f, '01'))).toHaveLength(4);
  });
  it('ε-automaton for a*b*', () => {
    const n: Nfa = { start: 'e0', acc: ['e1'], f: { e0: { a: ['e0'], e: ['e1'] }, e1: { b: ['e1'] } } };
    const d = determinize(n, 'ab');
    expect(d.f).toEqual({ 'e0,e1': { a: 'e0,e1', b: 'e1' }, e1: { a: '', b: 'e1' }, '': { a: '', b: '' } });
    expect([...d.acc].sort()).toEqual(['e0,e1', 'e1']);
    for (const w of W) if (accepts(d, w) !== /^a*b*$/.test(w) || nAccepts(n, w) !== accepts(d, w)) expect.fail(w);
    expect(dfaClasses(d, 'ab')).toHaveLength(3);
    both('automata', '| →\\* $\\{e_0, e_1\\}$ | $\\{e_0, e_1\\}$ | $\\{e_1\\}$ |', '| \\* $\\{e_1\\}$ | $\\varnothing$ | $\\{e_1\\}$ |');
  });
  it('string-matching automaton for aba', () => {
    const p = 'aba', sigma = (w: string) => { for (let k = p.length; ; k--) if (w.endsWith(p.slice(0, k))) return k; };
    const f = [0, 1, 2, 3].map((k) => [...'ab'].map((c) => sigma(p.slice(0, k) + c)));
    expect(f).toEqual([[1, 0], [1, 2], [3, 0], [1, 2]]);
    both('automata', '| → 0 | 1 | 0 |\n| 1 | 1 | 2 |\n| 2 | 3 | 0 |\n| \\* 3 | 1 | 2 |');
    for (const w of W) { let k = 0; for (const c of w) k = f[k]!['ab'.indexOf(c)]!; if ((k === 3) !== w.endsWith(p)) expect.fail(w); }
    let k = 0; expect([...'ababa'].map((c) => (k = f[k]!['ab'.indexOf(c)]!))).toEqual([1, 2, 3, 2, 3]);
  });
  it('lesson answers', () => {
    expect(right('automata', 'subset')).toBe('$\\{q_0, q_1, q_2\\}$');
    expect(right('automata', 'moore')).toBe('Moore machine');
    expect(step('automata', 'bound').answers!.uk).toContain(String(2 ** 3));
  });
  it('2^n is reached for some NFA with 3 states', () => {
    const sets: string[][] = [[], ['0'], ['1'], ['2'], ['0', '1'], ['0', '2'], ['1', '2'], ['0', '1', '2']];
    let best = 0;
    for (let i = 0; i < 512 && best < 8; i++) for (let j = 0; j < 512 && best < 8; j++) {
      const r = (m: number, q: number) => sets[(m >> (3 * q)) & 7]!;
      const n: Nfa = { start: '0', acc: ['2'], f: Object.fromEntries([0, 1, 2].map((q) => [q, { a: r(i, q), b: r(j, q) }])) };
      best = Math.max(best, Object.keys(determinize(n, 'ab').f).length);
    }
    expect(best).toBe(8);
  });
});

// ---------- grammars ----------
type Rules = Record<string, string[][]>; // nonterminal → right sides as symbol lists
const isNt = (s: string) => /^[A-Z]/.test(s);
const parseG = (src: string): Rules => {
  const g: Rules = {};
  for (const m of src.matchAll(/([A-Z](?:_0|')?) \\to ([^$]+?)(?=\$|$)/g)) (g[m[1]!] ??= []).push(...m[2]!.split('\\mid').map((r) => r.trim().match(/[A-Z](?:_0|')?|[a-z]/g)!));
  return g;
};
/** Words of length ≤ max with the set of leftmost derivation lengths (grammar without ε and unit rules). */
const derive = (g: Rules, start: string, max: number) => {
  const out = new Map<string, number[]>();
  let level: string[][] = [[start]];
  for (let n = 1; level.length; n++) {
    const next: string[][] = [];
    for (const f of level) {
      const i = f.findIndex(isNt);
      for (const r of g[f[i]!]!) {
        const t = [...f.slice(0, i), ...r, ...f.slice(i + 1)];
        if (t.length > max) continue;
        if (t.some(isNt)) next.push(t); else out.set(t.join(''), [...(out.get(t.join('')) ?? []), n]);
      }
    }
    level = next;
  }
  return out;
};
const inG = (w: string) => /^[ab]*c[ab]*$/.test(w) && w === [...w].reverse().join('');
const cyk = (g: Rules, w: string) => {
  const D: Record<string, Set<string>> = {};
  for (let len = 1; len <= w.length; len++) for (let i = 1; i + len - 1 <= w.length; i++) {
    const j = i + len - 1, s = (D[`${i}${j}`] = new Set<string>());
    for (const [A, rs] of Object.entries(g)) for (const r of rs) {
      if (len === 1 && r.length === 1 && r[0] === w[i - 1]) s.add(A);
      if (r.length === 2) for (let k = i; k < j; k++) if (D[`${i}${k}`]!.has(r[0]!) && D[`${k + 1}${j}`]!.has(r[1]!)) s.add(A);
    }
  }
  return D;
};
const line = (lang: string, has: string) => page(lang, 'grammars').split('\n').find((x) => x.includes(has))!;
const CNF = "S_0 \\to AX \\mid BY \\mid c", GNF = 'S \\to aSA \\mid bSB \\mid c';

describe('grammars', () => {
  const G = parseG('$S \\to aSa \\mid bSb \\mid c$');
  const want = words('abc', 7).filter(inG);
  for (const l of LANGS) {
    it(`G, its CNF and GNF generate the same words up to length 7, with the stated step counts (${l})`, () => {
      const cnfLine = line(l, CNF), cnf = parseG(cnfLine.slice(cnfLine.indexOf('$S_0')));
      const gnfLine = line(l, GNF), from = gnfLine.indexOf(`$${GNF}`), gnf = parseG(gnfLine.slice(from, gnfLine.indexOf('$B \\to b$') + 9));
      expect(Object.keys(cnf)).toEqual(['S_0', 'S', 'X', 'Y', 'A', 'B']);
      for (const r of Object.values(cnf).flat()) expect((r.length === 2 && r.every((s) => isNt(s) && s !== 'S_0')) || (r.length === 1 && !isNt(r[0]!))).toBe(true);
      expect(Object.keys(gnf)).toEqual(['S', 'A', 'B']);
      for (const r of Object.values(gnf).flat()) expect(!isNt(r[0]!) && r.slice(1).every(isNt)).toBe(true);
      const a = derive(G, 'S', 7), b = derive(cnf, 'S_0', 7), c = derive(gnf, 'S', 7);
      for (const m of [a, b, c]) { expect([...m.keys()].sort()).toEqual([...want].sort()); for (const v of m.values()) expect(v).toHaveLength(1); } // unambiguous
      for (const [w, n] of b) expect(n[0]).toBe(2 * w.length - 1);
      for (const [w, n] of c) expect(n[0]).toBe(w.length);
      for (const w of words('abc', 7).slice(1)) if (cyk(cnf, w)[`1${w.length}`]!.has('S_0') !== inG(w)) expect.fail(w);
      const D = cyk(cnf, 'aca');
      expect(Object.fromEntries(Object.entries(D).map(([k, v]) => [k, key(v)]))).toEqual({ 11: 'A', 22: 'S,S_0', 33: 'A', 12: '', 23: 'X', 13: 'S,S_0' });
      both('grammars', '| 1 | $\\{A\\}$ | $\\{S_0, S\\}$ | $\\{A\\}$ |', '| 2 | $\\varnothing$ | $\\{X\\}$ | |', '| 3 | $\\{S_0, S\\}$ | | |');
    });
    it(`regular grammar, expression and automaton agree (${l})`, () => {
      const reg = parseG(line(l, 'A \\to aB \\mid bA')), got = derive(reg, 'A', 9);
      expect(Object.keys(reg)).toEqual(['A', 'B', 'E']);
      for (const r of Object.values(reg).flat()) expect(r.length <= 2 && !isNt(r[0]!) && (r.length === 1 || isNt(r[1]!))).toBe(true);
      for (const w of words('ab', 9)) if (got.has(w) !== accepts(minAA, w) || got.has(w) !== /^[ab]*aa[ab]*$/.test(w)) expect.fail(w);
    });
    it(`the derivation is valid (${l})`, () => {
      const forms = /S \\Rightarrow.+/.exec(page(l, 'grammars'))![0].split(' \\Rightarrow ');
      expect(forms).toEqual(['S', 'aSa', 'abSba', 'abcba']);
      for (let i = 1; i < forms.length; i++) expect(['aSa', 'bSb', 'c'].map((r) => forms[i - 1]!.replace('S', r))).toContain(forms[i]);
    });
  }
  it('left recursion removal: S → Sa | b becomes S → b | bT, T → a | aT', () => {
    const got = derive({ S: [['b'], ['b', 'T']], T: [['a'], ['a', 'T']] }, 'S', 8);
    expect([...got.keys()].sort()).toEqual([...derive({ S: [['S', 'a'], ['b']] }, 'S', 8).keys()].sort());
  });
  it('pumping argument: no split of a^n c a^n survives y²', () => {
    for (let n = 1; n <= 6; n++) {
      const w = 'a'.repeat(n) + 'c' + 'a'.repeat(n);
      for (let j = 1; j <= n; j++) for (let i = 0; i < j; i++) expect(inG(w.slice(0, i) + w.slice(i, j).repeat(2) + w.slice(j))).toBe(false);
    }
  });
  it('pushdown automaton recognises L(G)', () => {
    const pda = (w: string) => {
      const st: string[] = []; let mid = false;
      for (const c of w) { if (!mid) { if (c === 'c') mid = true; else st.push(c); } else if (!st.length || st.pop() !== c) return false; }
      return mid && !st.length;
    };
    for (const w of words('abc', 7)) if (pda(w) !== inG(w)) expect.fail(w);
  });
  it('lesson answers', () => {
    const inner = (s: string) => s.slice(1, -1);
    expect(step('grammars', 'in-language').options!.uk.map(inner).filter(inG)).toEqual([inner(right('grammars', 'in-language'))]);
    expect(step('grammars', 'regex').options!.en.map((s) => inner(s).replace('\\varepsilon', '')).filter((w) => !/^a*b*$/.test(w))).toEqual([inner(right('grammars', 'regex'))]);
    expect(right('grammars', 'normal-form')).toBe('$S \\to aSA$');
    expect(step('grammars', 'steps').answers!.en).toContain(String(2 * 5 - 1));
  });
});
