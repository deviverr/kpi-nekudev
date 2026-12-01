import { describe, it, expect, beforeAll } from 'vitest';
import { runClang } from '@yowasp/clang';
import { compileC } from '../../src/tools/c/compile-core';
import { runWasm, normalize } from '../../src/tools/c/run-core';
import { ALGOS, SORTS, SEARCHES, C, INFO, steps, replay, explain, cProgram, parseArray, randomArray, type AlgoId } from '../../src/tools/asd/sort';
import { realLine, tagged, highlight } from '../../src/tools/asd/ccode';

// deterministic PRNG (mulberry32)
function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const R = rng(12345);
function randCase(): number[] {
  const n = 1 + Math.floor(R() * 40);
  const kind = R();
  if (kind < 0.3) return randomArray(n, R, -5, 5);          // many duplicates, negatives
  if (kind < 0.6) return randomArray(n, R, -999, 999);
  if (kind < 0.7) return Array.from({ length: n }, (_, i) => i);            // sorted
  if (kind < 0.8) return Array.from({ length: n }, (_, i) => n - i);        // reversed
  return randomArray(n, R, 1, 99);
}
const CASES = Array.from({ length: 200 }, randCase);
const asc = (a: number[]) => [...a].sort((x, y) => x - y);
const last = <T>(a: T[]) => a[a.length - 1]!;

describe('sorting step streams', () => {
  for (const algo of SORTS) {
    it(`${algo}: replayed steps sort 200 random arrays like Array.sort`, () => {
      for (const input of CASES) {
        const fr = replay(input, steps(algo, input));
        const end = last(fr);
        expect(end.a, `${algo} on ${input.join(' ')}`).toEqual(asc(input));
        expect(end.sorted.every(Boolean)).toBe(true);
        expect(input.length).toBe(end.a.length);
      }
    });
  }

  it('does not modify the input', () => {
    const a = [3, 1, 2];
    for (const algo of SORTS) steps(algo, a);
    expect(a).toEqual([3, 1, 2]);
  });

  it('single element and empty arrays', () => {
    for (const algo of SORTS) {
      expect(last(replay([7], steps(algo, [7]))).a).toEqual([7]);
      expect(steps(algo, [])).toEqual([]);
    }
  });

  const counters = (algo: AlgoId, a: number[], x?: number) => {
    const f = last(replay(a, steps(algo, a, x)));
    return { c: f.comparisons, s: f.swaps, w: f.writes, found: f.found };
  };
  it('counters on [5, 1, 4, 2, 8] (hand-checked)', () => {
    const a = [5, 1, 4, 2, 8];
    expect(counters('bubble', a)).toMatchObject({ c: 9, s: 4, w: 0 });     // passes: 4+3+2 comparisons, early exit
    expect(counters('selection', a)).toMatchObject({ c: 10, s: 2 });       // 4+3+2+1
    expect(counters('insertion', a)).toMatchObject({ c: 7, s: 0, w: 8 });  // shifts 4 + key writes 4
    expect(counters('merge', a)).toMatchObject({ c: 8, w: 12 });           // 1+2+1+4 comparisons; 2+3+2+5 writes
    expect(counters('quick', a)).toMatchObject({ c: 8, s: 9 });            // Lomuto counts self-swaps too
    expect(counters('counting', a)).toMatchObject({ c: 8, w: 5 });         // 2(n-1) min/max comparisons
  });
  it('bubble: sorted input takes one pass, reversed takes n(n-1)/2 swaps', () => {
    expect(counters('bubble', [1, 2, 3, 4, 5])).toMatchObject({ c: 4, s: 0 });
    expect(counters('bubble', [5, 4, 3, 2, 1])).toMatchObject({ c: 10, s: 10 });
    expect(counters('insertion', [1, 2, 3, 4, 5])).toMatchObject({ c: 4, w: 4 });
  });
  it('heap sort on [3, 1, 2]', () => {
    // build: sift_down(0): cmp a1>a0? no, a2>a0? no → stop. extract: swap(0,2) → [2,1,3], sift n=2: cmp a1>a0 no.
    // extract: swap(0,1) → [1,2,3]
    expect(counters('heap', [3, 1, 2])).toMatchObject({ c: 3, s: 2 });
  });
});

describe('searching', () => {
  it('linear search finds the first occurrence', () => {
    expect(counters('linear', [5, 1, 4, 2, 8], 2)).toMatchObject({ c: 4, found: 3 });
    expect(counters('linear', [5, 1, 4, 2, 8], 7)).toMatchObject({ c: 5, found: -1 });
    expect(counters('linear', [2, 2], 2)).toMatchObject({ c: 1, found: 0 });
  });
  it('binary search (two comparisons per miss)', () => {
    expect(counters('binary', [1, 2, 4, 5, 8], 5)).toMatchObject({ c: 3, found: 3 });
    expect(counters('binary', [1, 2, 4, 5, 8], 3)).toMatchObject({ c: 6, found: -1 });
    expect(counters('binary', [1, 2, 4, 5, 8], 4)).toMatchObject({ c: 1, found: 2 });
  });
  it('agree with indexOf on random sorted arrays', () => {
    for (const input of CASES) {
      const s = asc(input);
      for (const x of [s[0]!, last(s), s[Math.floor(s.length / 2)]!, 1000, -1000]) {
        const fl = last(replay(input, steps('linear', input, x))).found;
        expect(fl).toBe(input.indexOf(x));
        const fb = last(replay(s, steps('binary', s, x))).found!;
        if (s.includes(x)) expect(s[fb]).toBe(x); else expect(fb).toBe(-1);
      }
    }
  });
  function counters(algo: AlgoId, a: number[], x: number) {
    const f = last(replay(a, steps(algo, a, x)));
    return { c: f.comparisons, found: f.found };
  }
});

describe('highlighted lines', () => {
  for (const algo of ALGOS) {
    it(`${algo}: every step line is a real line of the displayed code`, () => {
      const code = C[algo].code;
      expect(code).not.toMatch(/\/\/@/);
      const used = new Set<number>();
      for (const input of CASES.slice(0, 40)) {
        const arr = algo === 'binary' ? asc(input) : input;
        for (const s of steps(algo, arr, arr[0])) {
          if ('line' in s && s.line !== undefined) {
            expect(Number.isInteger(s.line), `${algo} ${s.t}`).toBe(true);
            expect(realLine(code, s.line), `${algo} line ${s.line}`).toBe(true);
            used.add(s.line);
          }
        }
      }
      for (const [tag, n] of Object.entries(C[algo].L)) expect(realLine(code, n), `${algo}:${tag}`).toBe(true);
    });
  }
  it('tags point at the intended statements', () => {
    const at = (a: AlgoId, tag: string) => C[a].code.split('\n')[C[a].L[tag]! - 1]!.trim();
    expect(at('bubble', 'cmp')).toBe('if (a[j] > a[j + 1]) {');
    expect(at('bubble', 'swap')).toBe('swap(&a[j], &a[j + 1]);');
    expect(at('insertion', 'shift')).toBe('a[j + 1] = a[j];');
    expect(at('quick', 'pivot')).toBe('int pivot = a[hi];');
    expect(at('merge', 'copy')).toBe('a[l + k] = tmp[k];');
    expect(at('heap', 'extract')).toBe('swap(&a[0], &a[i]);');
    expect(at('counting', 'prefix')).toBe('count[v] += count[v - 1];');
    expect(at('counting', 'place')).toBe('out[--count[a[i] - min]] = a[i];');
    expect(at('counting', 'copy')).toBe('a[i] = out[i];');
    expect(at('binary', 'mid')).toBe('int mid = lo + (hi - lo) / 2;');
  });
  it('tagged() strips markers and rejects duplicates', () => {
    const t = tagged('int a;\nint b; //@x,y\nint c;');
    expect(t.code).toBe('int a;\nint b;\nint c;');
    expect(t.L).toEqual({ x: 2, y: 2 });
    expect(() => tagged('a //@x\nb //@x')).toThrow();
  });
  it('highlight() keeps the text intact', () => {
    for (const algo of ALGOS) for (const line of C[algo].code.split('\n')) expect(highlight(line).map((t) => t.s).join('')).toBe(line);
    expect(highlight('    if (a[j] > 0)').filter((t) => t.t === 'kw').map((t) => t.s)).toEqual(['if']);
  });
});

describe('explanations', () => {
  it('every step of every algorithm has a non-empty explanation in both languages', () => {
    const inputs = [[4, 10, 3, 5, 1, 8, 7, 2], [5, 1, 4, 2, 8], [7], [2, 2, 1], [3, -2, 3, -2, 0], ...CASES.slice(0, 30)];
    for (const algo of ALGOS) for (const a0 of inputs) {
      const a = algo === 'binary' ? asc(a0) : a0;
      for (const x of [a[0]!, 12345]) {
        for (const f of replay(a, steps(algo, a, x))) for (const lang of ['uk', 'en'] as const) {
          const t = explain(algo, f, lang);
          expect(t.trim().length, `${algo} ${f.kind} line ${f.line}`).toBeGreaterThan(3);
          expect(t).not.toMatch(/undefined|NaN/);
        }
      }
    }
  });
  it('hand-checked wording', () => {
    const fr = replay([5, 1], steps('bubble', [5, 1]));
    expect(explain('bubble', fr[1]!, 'uk')).toBe('Порівнюємо a[0] = 5 і a[1] = 1');
    expect(explain('bubble', fr[2]!, 'uk')).toBe('Більший праворуч: обмін a[0] ↔ a[1]');
    expect(explain('bubble', last(fr), 'uk')).toBe('Готово: масив відсортовано');
    const m = replay([4, 10, 3, 5], steps('merge', [4, 10, 3, 5]));
    expect(explain('merge', m[1]!, 'uk')).toBe('Ділимо a[0..3] навпіл: m = 1');
  });
});

describe('counting sort is the stable variant', () => {
  it('prefix sums and right-to-left placement on 4 2 2 8 3 3 1 (hand-checked)', () => {
    const a = [4, 2, 2, 8, 3, 3, 1];
    const fr = replay(a, steps('counting', a));
    const pre = fr.filter((f) => f.kind === 'aux' && f.line === C.counting.L.prefix).at(-1)!;
    expect(pre.aux).toEqual([1, 3, 5, 6, 6, 6, 6, 7]);
    const outs = fr.filter((f) => f.kind === 'out');
    expect(outs.map((f) => f.outHit)).toEqual([0, 4, 3, 6, 2, 1, 5]); // i = 6..0
    expect(outs.at(-1)!.out).toEqual([1, 2, 2, 3, 3, 4, 8]);
    expect(last(fr).a).toEqual([1, 2, 2, 3, 3, 4, 8]);
    expect(INFO.counting.stable).toBe(true);
  });
  it('equal keys keep their order (positions of equal values in out)', () => {
    const a = [2, 1, 2, 1, 2];
    const outs = replay(a, steps('counting', a)).filter((f) => f.kind === 'out');
    // a[4] (last 2) lands right of a[2], which lands right of a[0]
    const pos = (i: number) => outs.find((f) => f.cmp![0] === i)!.outHit;
    expect(pos(0) < pos(2) && pos(2) < pos(4)).toBe(true);
    expect(pos(1) < pos(3)).toBe(true);
  });
});

describe('parseArray', () => {
  it('parses and validates', () => {
    expect(parseArray('5 1 4 2 8')).toEqual([5, 1, 4, 2, 8]);
    expect(parseArray(' -3, 0;7 ')).toEqual([-3, 0, 7]);
    expect(parseArray('1 x 2')).toBeNull();
    expect(parseArray('')).toBeNull();
    expect(parseArray('1000')).toBeNull();
    expect(parseArray('7')).toEqual([7]);
    expect(parseArray(Array(41).fill('1').join(' '))).toBeNull();
  });
});

describe('C implementations compile and work', () => {
  const cc = (src: string) => compileC(runClang as never, src);
  beforeAll(async () => { await cc('int main(void){return 0;}'); });
  const inputs = CASES.slice(0, 12).concat([[5, 1, 4, 2, 8], [0], [-1, -1, -1], [3, -2, 3, -2, 0]]);

  for (const algo of SORTS) {
    it(`${algo}: full program sorts like Array.sort`, async () => {
      const r = await cc(cProgram(algo));
      expect(r.ok, r.diagnostics).toBe(true);
      expect(r.diagnostics).not.toMatch(/warning|error/);
      for (const a of inputs) {
        const o = await runWasm(r.wasm!, { stdin: `${a.length}\n${a.join(' ')}\n` });
        expect(normalize(o.stdout), a.join(' ')).toBe(asc(a).join(' '));
      }
    });
  }
  for (const algo of SEARCHES) {
    it(`${algo}: full program returns the same index as the visualizer`, async () => {
      const r = await cc(cProgram(algo));
      expect(r.ok, r.diagnostics).toBe(true);
      expect(r.diagnostics).not.toMatch(/warning|error/);
      for (const a0 of inputs) {
        const a = algo === 'binary' ? asc(a0) : a0;
        for (const x of [a[0]!, last(a), 12345]) {
          const o = await runWasm(r.wasm!, { stdin: `${a.length}\n${a.join(' ')}\n${x}\n` });
          const js = last(replay(a, steps(algo, a, x))).found;
          expect(normalize(o.stdout)).toBe(String(js));
        }
      }
    });
  }
});
