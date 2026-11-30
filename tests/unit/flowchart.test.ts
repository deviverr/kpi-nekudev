import { describe, it, expect, beforeAll } from 'vitest';
import { runClang } from '@yowasp/clang';
import { compileC } from '../../src/tools/c/compile-core';
import { runWasm, normalize } from '../../src/tools/c/run-core';
import { parseProgram, insertAfter, insertInto, remove, move, template, locate, validate, type Program, type Node } from '../../src/tools/flowchart/tree';
import { generateC } from '../../src/tools/flowchart/gen';
import { trace, formatC } from '../../src/tools/flowchart/interp';
import { layout, boxes, WORDS, labelOf } from '../../src/tools/flowchart/layout';
import { toSvg } from '../../src/tools/flowchart/svg';
import { DEFAULT_CODE } from '../../src/tools/flowchart/example';

const cc = (src: string) => compileC(runClang as never, src);
const P = (src: string): Program => { const r = parseProgram(src); if (!r.ok) throw new Error(`${r.line}: ${r.msg.en}`); return r.prog; };
const shapeOf = (n: Node) => n.k === 'stmt' ? `${n.kind}:${n.code}` : n.k;
const outOf = (p: Program, stdin = '') => { const t = trace(p, stdin); if (t.error) throw new Error(t.error.msg.en); return t.snaps[t.snaps.length - 1]!.out; };

const PROGS: Record<string, { src: string; stdin: string; out: string }> = {
  sum: { src: DEFAULT_CODE, stdin: '5', out: 'n = S = 15\n' },
  max3: {
    src: `#include <stdio.h>
int main(void) {
    int a, b, c, max;
    scanf("%d %d %d", &a, &b, &c);
    max = a;
    if (b > max) max = b;
    if (c > max) {
        max = c;
    }
    printf("max = %d\\n", max);
    return 0;
}`, stdin: '3 9 4', out: 'max = 9\n',
  },
  digits: {
    src: `#include <stdio.h>
int main(void) {
    int n, s = 0; // сума цифр
    scanf("%d", &n);
    while (n > 0) {
        s += n % 10;
        n /= 10;
    }
    printf("%d\\n", s);
}`, stdin: '9475', out: '25\n',
  },
  dowhile: {
    src: `#include <stdio.h>
#define K 3
int main(void) {
    int i = 0;
    double x = 1.0;
    do {
        x = x / 2;
        i++;
    } while (i < K);
    printf("%.3f %d\\n", x, i);
    if (x < 0.2) printf("small\\n"); else printf("big\\n");
    return 0;
}`, stdin: '', out: '0.125 3\nsmall\n',
  },
  nested: {
    src: `#include <stdio.h>
#include <math.h>
int main(void) {
    int n;
    scanf("%d", &n);
    for (int i = 2; i <= n; i++) {
        int prime = 1;
        for (int d = 2; d * d <= i; d++) {
            if (i % d == 0) {
                prime = 0;
            }
        }
        if (prime) printf("%d ", i);
        else {
            if (i % 2 == 0) printf("e");
            else printf("o");
        }
    }
    printf("\\n%.2f\\n", sqrt(2.0));
    return 0;
}`, stdin: '10', out: '2 3 e5 e7 eoe\n1.41\n',
  },
  array: {
    src: `#include <stdio.h>
int main(void) {
    int a[5] = {4, -2, 7, 0, 3};
    int sum = 0, i;
    for (i = 0; i < 5; i++) sum = sum + a[i];
    char s[] = "ok";
    printf("%d %s %c\\n", sum, s, s[1]);
    return 0;
}`, stdin: '', out: '12 ok k\n',
  },
};

describe('flowchart: C parser', () => {
  it('parses the default example into the expected tree', () => {
    const p = P(DEFAULT_CODE);
    expect(p.decls).toEqual(['int n']);
    expect(p.body.map(shapeOf)).toEqual(['out:printf("n = ")', 'in:scanf("%d", &n)', 'proc:int s = 0', 'for', 'out:printf("S = %d\\n", s)']);
    const f = p.body[3]!;
    expect(f.k === 'for' && [f.init, f.cond, f.step]).toEqual(['int i = 1', 'i <= n', 'i++']);
    expect(f.k === 'for' && f.body.map(shapeOf)).toEqual(['proc:s += i']);
  });
  it('parses if/else, nested blocks, while, do-while, comments and defines', () => {
    const p = P(PROGS.max3!.src);
    expect(p.body.map(shapeOf)).toEqual(['in:scanf("%d %d %d", &a, &b, &c)', 'proc:max = a', 'if', 'if', 'out:printf("max = %d\\n", max)']);
    const i1 = p.body[2]!;
    expect(i1.k === 'if' && [i1.cond, i1.then.length, i1.else.length]).toEqual(['b > max', 1, 0]);
    const d = P(PROGS.digits!.src);
    expect(d.body[0]).toMatchObject({ k: 'stmt', code: 'int n, s = 0', comment: 'сума цифр' });
    expect(d.decls).toEqual([]); // `int n, s = 0` has an initializer, stays a block
    expect(d.body[2]).toMatchObject({ k: 'while', cond: 'n > 0' });
    const w = P(PROGS.dowhile!.src);
    expect(w.defines).toEqual([{ name: 'K', value: '3' }]);
    expect(w.body.map((n) => n.k)).toEqual(['stmt', 'stmt', 'do', 'stmt', 'if']);
    const dw = w.body[2]!;
    expect(dw.k === 'do' && dw.body.length).toBe(2);
  });
  it('keeps other functions verbatim and classifies calls as predefined processes', () => {
    const p = P(`#include <stdio.h>
int sq(int x) { return x * x; }
int main(void) { int y = sq(3); show(y); return 0; }`);
    expect(p.prelude).toBe('int sq(int x) { return x * x; }');
    expect(p.body.map(shapeOf)).toEqual(['proc:int y = sq(3)', 'call:show(y)']);
  });
  it('reports unsupported syntax with the line number', () => {
    const bad = (src: string) => { const r = parseProgram(src); return r.ok ? null : [r.line, r.msg.uk]; };
    expect(bad('int main(void) {\n  int x = 1;\n  switch (x) { }\n}')).toEqual([3, expect.stringContaining('switch')]);
    expect(bad('int main(void) {\n  while (1) {\n    break;\n  }\n}')?.[0]).toBe(3);
    expect(bad('int main(void) {\n  int *p;\n}')?.[0]).toBe(2);
    expect(bad('int main(void) {\n  int x = 1\n  x++;\n}')?.[0]).toBe(3);
    expect(bad('int f(void) { return 1; }')?.[1]).toMatch(/main/);
    expect(bad('int main(void) {\n  x = 5 @ 2;\n}')).toEqual([2, expect.stringContaining('@')]);
  });
});

describe('flowchart: interpreter', () => {
  for (const [name, t] of Object.entries(PROGS)) {
    it(`${name}: output matches hand-checked value`, () => { expect(outOf(P(t.src), t.stdin)).toBe(t.out); });
  }
  it('records snapshots with branch results and loop parts', () => {
    const t = trace(P(DEFAULT_CODE), '2');
    const seq = t.snaps.map((s) => s.node === 'start' || s.node === 'end' ? s.node : `${s.part ?? ''}${s.branch === undefined ? '' : s.branch ? '+' : '-'}`);
    // start, printf, scanf, s=0, init, cond+, body, step, cond+, body, step, cond-, printf, end
    expect(seq).toEqual(['start', '', '', '', 'init', 'cond+', '', 'step', 'cond+', '', 'step', 'cond-', '', 'end']);
    const last = t.snaps[t.snaps.length - 1]!;
    expect(last.vars.find((v) => v.name === 's')?.value).toBe('3');
    expect(last.out).toBe('n = S = 3\n');
  });
  it('integer vs double arithmetic, casts, % and logic', () => {
    const p = P(`int main(void){ int a = 7, b = 2; double x = a / b, y = (double)a / b; int m = -7 % 3; int t = !(a > b) || (b && 0);
      printf("%.1f %.1f %d %d %5.2f|%-3d|%03d %c %e %g\\n", x, y, m, t, y, b, b, 'A' + 2, 1234.5, 0.0001); return 0; }`);
    expect(outOf(p)).toBe('3.0 3.5 -1 0  3.50|2  |002 C 1.234500e+03 0.0001\n');
  });
  it('guards against infinite loops and runtime errors', () => {
    const t = trace(P('int main(void){ int i = 0; while (i < 10) { i = i; } }'), '', 500);
    expect(t.done).toBe(false);
    expect(t.error?.msg.uk).toMatch(/ліміт/);
    expect(t.snaps.length).toBe(500);
    expect(trace(P('int main(void){ int a = 0; int b = 5 / a; }'), '').error?.msg.en).toMatch(/Division by zero/);
    expect(trace(P('int main(void){ int a; a = a + 1; }'), '').error?.msg.en).toMatch(/before it is given a value/);
    expect(trace(P('int main(void){ int a[3]; a[3] = 1; }'), '').error?.msg.en).toMatch(/out of bounds/);
    expect(trace(P('int main(void){ double x; scanf("%d", &x); }'), '1').error?.msg.en).toMatch(/%lf/);
  });
  it('scanf returns EOF when the input is exhausted', () => {
    expect(outOf(P('int main(void){ int n = 7, r; r = scanf("%d", &n); printf("%d %d", r, n); }'), '')).toBe('-1 7');
  });
  it('printf formatting', () => {
    expect(formatC('%d|%5d|%-5d|%+d|%x|%%|%.2f|%8.3f|%s', [{ t: 'int', v: 42 }, { t: 'int', v: -3 }, { t: 'int', v: 7 }, { t: 'int', v: 5 }, { t: 'int', v: 255 }, { t: 'double', v: 2.005 }, { t: 'double', v: Math.PI }, { t: 'str', s: 'hi' }]))
      .toBe('42|   -3|7    |+5|ff|%|2.00|   3.142|hi');
  });
});

describe('flowchart: generator round-trip', () => {
  beforeAll(async () => { await cc('int main(void){return 0;}'); });
  for (const [name, t] of Object.entries(PROGS)) {
    it(`${name}: C → tree → C compiles cleanly and behaves the same`, async () => {
      const src = generateC(P(t.src));
      const r = await cc(src);
      expect(r.ok, r.diagnostics + '\n' + src).toBe(true);
      expect(r.diagnostics, src).not.toMatch(/warning|error/);
      const o = await runWasm(r.wasm!, { stdin: t.stdin });
      expect(normalize(o.stdout)).toBe(normalize(t.out));
      // and the generated code parses back to the same tree shape
      const again = P(src);
      expect(JSON.stringify(strip(again.body))).toBe(JSON.stringify(strip(P(t.src).body)));
    });
  }
  it('infers declarations for a chart built by hand', async () => {
    const p: Program = { includes: [], defines: [], globals: [], prelude: '', decls: [], body: [] };
    const nodes: Node[] = [
      { k: 'stmt', id: 'x1', kind: 'in', code: 'scanf("%lf", &r)' },
      { k: 'stmt', id: 'x2', kind: 'proc', code: 's = 3.14159 * r * r' },
      { k: 'stmt', id: 'x3', kind: 'proc', code: 'k = 0' },
      { k: 'while', id: 'x4', cond: 'k < 3', body: [{ k: 'stmt', id: 'x5', kind: 'proc', code: 'k++' }] },
      { k: 'stmt', id: 'x6', kind: 'out', code: 'printf("%.2f %d\\n", s, k)' },
    ];
    for (const n of nodes) insertAfter(p.body, p.body[p.body.length - 1]?.id ?? null, n);
    const src = generateC(p);
    expect(src).toMatch(/double r, s;/);
    expect(src).toMatch(/int k;/);
    const r = await cc(src);
    expect(r.ok, r.diagnostics).toBe(true);
    const o = await runWasm(r.wasm!, { stdin: '2' });
    expect(o.stdout).toBe('12.57 3\n');
    expect(outOf(p, '2')).toBe('12.57 3\n');
  });
});

function strip(list: Node[]): unknown[] {
  return list.map((n) => {
    const { id: _id, ...rest } = n as Node & Record<string, unknown>;
    for (const k of ['then', 'else', 'body'] as const) if (k in rest) (rest as Record<string, unknown>)[k] = strip((rest as Record<string, Node[]>)[k]!);
    return rest;
  });
}

describe('flowchart: editing', () => {
  it('insert, insert into, move, delete', () => {
    const p = P(DEFAULT_CODE);
    const loop = p.body[3]!;
    insertInto(p.body, loop.id, 0, template('out', 'uk'));
    expect(loop.k === 'for' && loop.body.length).toBe(2);
    const n = template('if', 'uk');
    insertAfter(p.body, p.body[0]!.id, n);
    expect(p.body[1]!.id).toBe(n.id);
    expect(move(p.body, n.id, -1)).toBe(true);
    expect(p.body[0]!.id).toBe(n.id);
    expect(move(p.body, n.id, -1)).toBe(false);
    remove(p.body, n.id);
    expect(locate(p.body, n.id)).toBeNull();
    expect(validate({ k: 'stmt', id: 'q', kind: 'proc', code: 'x = (1 +' })).not.toBeNull();
    expect(validate({ k: 'for', id: 'q', init: 'int i = 0', cond: 'i < n', step: 'i += 2', body: [] })).toBeNull();
  });
  it('labels follow the Ukrainian convention', () => {
    const p = P(DEFAULT_CODE);
    const w = WORDS.uk;
    expect(labelOf(p.body[1]!, 'main', w)).toBe('Ввести n');
    expect(labelOf(p.body[2]!, 'main', w)).toBe('s = 0');
    expect(labelOf(p.body[3]!, 'main', w)).toBe('i = 1; i ≤ n');
    expect(labelOf(p.body[3]!, 'step', w)).toBe('i++');
    expect(labelOf(p.body[4]!, 'main', w)).toBe('Вивести s');
    expect(labelOf(p.body[0]!, 'main', WORDS.en)).toBe('Output "n ="');
  });
});

describe('flowchart: layout', () => {
  const overlaps = (src: string, forStyle: 'limit' | 'hex', pageH = 0) => {
    const L = layout(P(src), { words: WORDS.uk, forStyle, pageH });
    const b = boxes(L);
    const bad: string[] = [];
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
      const p = b[i]!, q = b[j]!;
      if (p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h) bad.push(`${p.key}×${q.key}`);
    }
    for (const s of b) if (s.x < 0 || s.y < 0 || s.x + s.w > L.w + 1 || s.y + s.h > L.h + 1) bad.push(`${s.key} outside`);
    return { bad, L };
  };
  const deep = `int main(void){ int n = 3, s = 0; // початкові значення
    while (n > 0) { // поки є що рахувати
      if (n % 2 == 0) { for (int i = 0; i < n; i++) { if (i > 1) s++; else { do { s += 2; } while (s < 3); } } }
      else { if (s > 100) { printf("big"); } n--; }
      n--;
    }
    do { if (s) s--; } while (s > 0); // кінець
    for (int k = 0; k < 2; k++) {}
    if (n) {} else {}
    printf("%d", s); return 0; }`;
  for (const style of ['limit', 'hex'] as const) {
    it(`no overlapping boxes for nested if/loops (${style})`, () => {
      for (const src of [deep, ...Object.values(PROGS).map((p) => p.src)]) expect(overlaps(src, style).bad).toEqual([]);
    });
  }
  it('splits into columns joined by numbered connectors', () => {
    const { bad, L } = overlaps(deep, 'limit', 400);
    expect(bad).toEqual([]);
    const conns = L.shapes.filter((s) => s.type === 'conn');
    expect(conns.length).toBeGreaterThanOrEqual(2);
    expect(conns.length % 2).toBe(0);
  });
  it('uses the right shapes and arrows only where flow is not top-down', () => {
    const L = layout(P(DEFAULT_CODE), { words: WORDS.uk, forStyle: 'limit' });
    expect(L.shapes.map((s) => s.type)).toEqual(['term', 'io', 'io', 'proc', 'lim1', 'proc', 'lim2', 'io', 'term']);
    expect(L.lines.filter((l) => l.arrow)).toEqual([]); // a straight sequence needs no arrows
    const W = layout(P(PROGS.digits!.src), { words: WORDS.uk });
    expect(W.lines.filter((l) => l.arrow).length).toBe(2); // loop back + exit
    expect(W.labels.map((l) => l.s).sort()).toEqual(['ні', 'так']);
    const svg = toSvg(W, { interactive: true, current: { node: 'start' } });
    expect(svg).toMatch(/^<svg[^>]+xmlns/);
    expect(svg).toContain('Початок');
    expect(svg).toContain('class="shape cur"');
    expect((svg.match(/<polygon class="ah"/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
});
