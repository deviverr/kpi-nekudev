import { describe, it, expect, beforeAll } from 'vitest';
import { runClang } from '@yowasp/clang';
import { compileC } from '../../src/tools/c/compile-core';
import { runWasm, normalize } from '../../src/tools/c/run-core';
import { parseProgram, insertAfter, insertInto, remove, move, template, locate, validate, type Program, type Node } from '../../src/tools/flowchart/tree';
import { generateC } from '../../src/tools/flowchart/gen';
import { trace, formatC, arrView } from '../../src/tools/flowchart/interp';
import { layout, layoutFunc, layoutAll, combine, boxes, WORDS, labelOf, loopRange, wrapText, type Layout } from '../../src/tools/flowchart/layout';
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
  switch: {
    src: `#include <stdio.h>
int main(void) {
    int x, r = 0;
    scanf("%d", &x);
    switch (x) {
        case 1: r = 10; break;
        case 2:
        case 3: r = 20;
        case 4: r += 1; break;
        default: r = -1;
    }
    printf("%d\\n", r);
    return 0;
}`, stdin: '3', out: '21\n',
  },
  jumps: {
    src: `#include <stdio.h>
int main(void) {
    int s = 0;
    for (int i = 1; i <= 10; i++) {
        if (i % 2 == 0) continue;
        if (i > 7) break;
        s += i;
    }
    printf("%d\\n", s);
    int k = 0;
    while (1) {
        k++;
        if (k == 5) break;
    }
    printf("%d\\n", k);
    int j = 0, c = 0;
    do {
        j++;
        if (j == 2) continue;
        c += j;
    } while (j < 4);
    printf("%d\\n", c);
    int t = 0;
    for (int m = 0; m < 5; m++) {
        switch (m) {
            case 1: continue;
            case 3: break;
            default: t += m;
        }
        t += 100;
    }
    printf("%d\\n", t);
    return 0;
}`, stdin: '', out: '16\n5\n8\n406\n',
  },
  funcs: {
    src: `#include <stdio.h>
int square(int x) {
    return x * x;
}
void show(int v) {
    printf("v=%d\\n", v);
}
int fact(int n) {
    if (n <= 1) return 1;
    return n * fact(n - 1);
}
int sum(int a[], int n) {
    int s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    return s;
}
int main(void) {
    int x;
    scanf("%d", &x);
    int y = square(x);
    show(y);
    int a[3] = {1, 2, 3};
    printf("%d %d\\n", fact(5), sum(a, 3));
    return 0;
}`, stdin: '4', out: 'v=16\n120 6\n',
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
    // `int n, s = 0`: n goes to the variable list of «Початок», `s = 0` stays a process block (with the comment)
    expect(d.body[0]).toMatchObject({ k: 'stmt', code: 'int s = 0', comment: 'сума цифр' });
    expect(d.decls).toEqual(['int n']);
    expect(d.body[2]).toMatchObject({ k: 'while', cond: 'n > 0' });
    const w = P(PROGS.dowhile!.src);
    expect(w.defines).toEqual([{ name: 'K', value: '3' }]);
    expect(w.body.map((n) => n.k)).toEqual(['stmt', 'stmt', 'do', 'stmt', 'if']);
    const dw = w.body[2]!;
    expect(dw.k === 'do' && dw.body.length).toBe(2);
  });
  it('parses user functions into their own trees; calls to them are predefined processes', () => {
    const p = P(PROGS.funcs!.src);
    expect(p.prelude).toBe('');
    expect(p.funcs!.map((f) => [f.ret, f.name, f.params.map((q) => `${q.type} ${q.name}${q.array ? '[]' : ''}`).join(', ')])).toEqual([
      ['int', 'square', 'int x'], ['void', 'show', 'int v'], ['int', 'fact', 'int n'], ['int', 'sum', 'int a[], int n']]);
    expect(p.body.map(shapeOf)).toEqual(['in:scanf("%d", &x)', 'call:int y = square(x)', 'call:show(y)', 'proc:int a[3] = {1, 2, 3}', 'out:printf("%d %d\\n", fact(5), sum(a, 3))']);
    expect(p.funcs![0]!.body).toMatchObject([{ k: 'ret', code: 'x * x' }]);
    expect(p.funcs![2]!.body.map((n) => n.k)).toEqual(['if', 'ret']);
    expect(p.funcs![3]!.body.map(shapeOf)).toEqual(['proc:int s = 0', 'for', 'ret']);
    // a function the tool cannot chart is kept verbatim and reported
    const q = P(`void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }
int main(void) { int y = 1; return 0; }`);
    expect(q.funcs).toEqual([]);
    expect(q.prelude).toMatch(/^void swap/);
    expect(q.skipped).toMatchObject([{ name: 'swap', line: 1 }]);
  });
  it('parses switch into case groups with break and fall-through', () => {
    const sw = P(PROGS.switch!.src).body[2]!;
    expect(sw.k).toBe('switch');
    if (sw.k !== 'switch') return;
    expect(sw.cond).toBe('x');
    expect(sw.cases.map((c) => [c.vals, c.isDefault, c.brk, c.body.map(shapeOf)])).toEqual([
      [['1'], false, true, ['proc:r = 10']],
      [['2', '3'], false, false, ['proc:r = 20']],
      [['4'], false, true, ['proc:r += 1']],
      [[], true, false, ['proc:r = -1']],
    ]);
  });
  it('parses break and continue as jumps', () => {
    const p = P(PROGS.jumps!.src);
    const f = p.body[1]!;
    expect(f.k === 'for' && f.body.map((n) => n.k === 'if' ? `if:${n.then.map((t) => t.k === 'jump' ? t.kind : t.k).join()}` : shapeOf(n))).toEqual(['if:continue', 'if:break', 'proc:s += i']);
  });
  it('reports unsupported syntax with the line number', () => {
    const bad = (src: string) => { const r = parseProgram(src); return r.ok ? null : [r.line, r.msg.uk]; };
    expect(bad('int main(void) {\n  int x = 1;\n  break;\n}')).toEqual([3, expect.stringContaining('break')]);
    expect(bad('int main(void) {\n  int x = 1;\n  switch (x) { case 1: x++; }\n  continue;\n}')).toEqual([4, expect.stringContaining('continue')]);
    expect(bad('int main(void) {\n  int x = 1;\n  switch (x) {\n  default: x = 0;\n  case 1: x++;\n  }\n}')).toEqual([5, expect.stringContaining('default')]);
    expect(bad('int main(void) {\n  int *p;\n}')?.[0]).toBe(2);
    // a missing ';' is reported on the line where it is missing, not where the next statement starts
    expect(bad('int main(void) {\n  int x = 1\n  x++;\n}')).toEqual([2, 'Бракує «;» після «1»']);
    expect(bad('#include <stdio.h>\nint main(void) {\n  int n = 0\n  if (n) n++;\n}')?.[0]).toBe(3);
    expect(bad('int main(void) {\n  int x = 1 x++;\n}')).toEqual([2, expect.stringContaining('Очікувалося «;»')]);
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
  it('switch: every branch, fall-through and default (hand-checked)', () => {
    const p = P(PROGS.switch!.src);
    expect(['1', '2', '3', '4', '7'].map((x) => outOf(p, x))).toEqual(['10\n', '21\n', '21\n', '1\n', '-1\n']);
    const t = trace(p, '3');
    const sw = p.body[2]!;
    expect(t.snaps.filter((s) => s.node === sw.id).map((s) => `${s.part}${s.branch ? '+' : '-'}`)).toEqual(['case0-', 'case1+']);
  });
  it('steps into user functions with a call stack (frames in the variable table)', () => {
    const p = P(PROGS.funcs!.src);
    const t = trace(p, '4');
    expect(t.done).toBe(true);
    const enter = t.snaps.find((s) => s.node === 'fstart:square')!;
    expect(enter.note).toBe('square(4)');
    expect(enter.vars.filter((v) => v.name === 'x').map((v) => [v.frame, v.fname, v.value])).toEqual([[0, 'main', '4'], [1, 'square(4)', '4']]);
    const ret = t.snaps[t.snaps.indexOf(enter) + 1]!;
    expect(ret.node).toBe(p.funcs![0]!.body[0]!.id);
    expect(ret.note).toBe('x * x = 16');
    // after the return the caller's block is the current one and the frame is gone
    const back = t.snaps[t.snaps.indexOf(enter) + 2]!;
    expect(back.node).toBe(p.body[1]!.id);
    expect(back.vars.some((v) => v.frame === 1)).toBe(false);
    expect(back.vars.find((v) => v.name === 'y')?.value).toBe('16');
    // void function falls off its end
    expect(t.snaps.some((s) => s.node === 'fend:show')).toBe(true);
    // recursion: fact(5) → fact(1) is five frames deep
    expect(Math.max(...t.snaps.map((s) => Math.max(...s.vars.map((v) => v.frame))))).toBe(5);
    const deep = t.snaps.find((s) => s.vars.some((v) => v.frame === 5))!;
    expect(deep.vars.filter((v) => v.name === 'n').map((v) => v.value)).toEqual(['5', '4', '3', '2', '1']);
    expect(trace(P('int f(int n) { return f(n + 1); }\nint main(void) { int y = f(0); return 0; }'), '').error?.msg.en).toMatch(/Recursion is too deep/);
    expect(trace(P('int f(int n) { if (n) return 1; }\nint main(void) { int y = f(0); return 0; }'), '').error?.msg.en).toMatch(/without return/);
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
      expect(JSON.stringify((again.funcs ?? []).map((f) => ({ ...f, body: strip(f.body) })))).toBe(JSON.stringify((P(t.src).funcs ?? []).map((f) => ({ ...f, body: strip(f.body) }))));
    });
  }
  it('infers declarations for a chart built by hand', async () => {
    const p: Program = { includes: [], defines: [], globals: [], prelude: '', decls: [], body: [], funcs: [] };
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
    if (n.k === 'switch') (rest as Record<string, unknown>).cases = n.cases.map((c) => ({ ...c, body: strip(c.body) }));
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
    expect(labelOf(p.body[4]!, 'main', w)).toBe('Вивести "S =", s');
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
  const overlapsL = (L: Layout) => {
    const b = boxes(L);
    const bad: string[] = [];
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
      const p = b[i]!, q = b[j]!;
      if (p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h) bad.push(`${p.key}×${q.key}`);
    }
    for (const s of b) if (s.x < 0 || s.y < 0 || s.x + s.w > L.w + 1 || s.y + s.h > L.h + 1) bad.push(`${s.key} outside`);
    for (const l of L.lines) for (const [x, y] of l.pts) if (x < 0 || y < 0 || x > L.w + 1 || y > L.h + 1) bad.push(`line outside at ${x},${y}`);
    return bad;
  };
  for (const style of ['limit', 'hex'] as const) {
    it(`no overlapping boxes for nested if/loops (${style})`, () => {
      for (const src of [deep, ...Object.values(PROGS).map((p) => p.src)]) expect(overlaps(src, style).bad).toEqual([]);
    });
    it(`no overlaps in function charts and around switch/break/continue (${style})`, () => {
      for (const src of [PROGS.funcs!.src, PROGS.jumps!.src, PROGS.switch!.src])
        for (const c of layoutAll(P(src), { words: WORDS.uk, forStyle: style })) expect(overlapsL(c.L), c.key).toEqual([]);
    });
  }
  it('switch is a chain of decisions «x = 1?» with так to the case and ні to the next decision', () => {
    const p = P(PROGS.switch!.src);
    const sw = p.body[2]!;
    const L = layout(p, { words: WORDS.uk });
    const decs = L.shapes.filter((s) => s.node === sw.id);
    expect(decs.map((s) => [s.type, s.part, s.text.join(' ')])).toEqual([['dec', 'case0', 'x = 1?'], ['dec', 'case1', 'x = 2 або 3?'], ['dec', 'case2', 'x = 4?']]);
    // decisions are stacked in one column
    expect(new Set(decs.map((d) => d.x + d.w / 2)).size).toBe(1);
    expect(L.labels.filter((l) => l.s === 'так').length).toBe(3);
    expect(L.labels.filter((l) => l.s === 'ні').length).toBe(3);
    // the current decision is highlighted by its part
    const svg = toSvg(L, { current: { node: sw.id, part: 'case1' } });
    expect((svg.match(/class="shape cur"/g) ?? []).length).toBe(1);
    expect(svg.indexOf('class="shape cur"')).toBeLessThan(svg.indexOf('x = 2 або 3?'));
    expect(svg.indexOf('x = 1?')).toBeLessThan(svg.indexOf('class="shape cur"'));
  });
  it('break joins the loop exit line; continue goes to the update step of a for loop', () => {
    const W = layout(P('int main(void){ int k = 0; while (1) { k++; if (k == 5) break; } return 0; }'), { words: WORDS.uk });
    const dec = W.shapes.find((s) => s.text[0] === '1')!;
    const exit = W.lines.find((l) => l.arrow && l.pts[0]![0] === dec.x + dec.w && l.pts[0]![1] === dec.y + dec.h / 2)!;
    const xr = exit.pts[1]![0];
    const brk = W.lines.filter((l) => l.arrow && l.pts.length === 2 && l.pts[1]![0] === xr);
    expect(brk.length).toBe(1);
    expect(brk[0]!.pts[0]![1]).toBeGreaterThan(dec.y + dec.h); // leaves from inside the body
    const F = layout(P('int main(void){ int s = 0; for (int i = 0; i < 9; i++) { if (i == 3) continue; s++; } return 0; }'), { words: WORDS.uk });
    const lim2 = F.shapes.find((s) => s.type === 'lim2')!;
    const cx = lim2.x + lim2.w / 2;
    const cont = F.lines.filter((l) => l.arrow && l.pts.length === 4 && l.pts[3]![0] === cx);
    expect(cont.length).toBe(1);
    expect(cont[0]!.pts[3]![1]).toBeLessThan(lim2.y);
    expect(cont[0]!.pts[3]![1]).toBeGreaterThan(F.shapes.find((s) => s.text[0] === 's++')!.y);
  });
  it('every user function gets its own chart; calls are predefined processes', () => {
    const p = P(PROGS.funcs!.src);
    const all = layoutAll(p, { words: WORDS.uk });
    expect(all.map((c) => c.title)).toEqual(['main', 'square(x)', 'show(v)', 'fact(n)', 'sum(a, n)']);
    const term = (L: Layout) => L.shapes.filter((s) => s.type === 'term').map((s) => s.text.join(' '));
    expect(term(all[0]!.L)).toEqual(['Початок', 'Кінець']);
    expect(term(all[1]!.L)).toEqual(['square(x)', 'Повернути x * x']);
    expect(term(all[2]!.L)).toEqual(['show(v)', 'Кінець']);
    expect(term(all[3]!.L)).toEqual(['fact(n)', 'Повернути 1', 'Повернути n * fact(n - 1)']);
    expect(all[0]!.L.shapes.filter((s) => s.type === 'pre').map((s) => s.text.join(' '))).toEqual(['y = square(x)', 'show(y)']);
    expect(layoutFunc(p.funcs![1]!, { words: WORDS.en }).shapes.map((s) => s.text.join(' '))).toEqual(['show(v)', 'Output "v=", v', 'End']);
    const C = combine(all.map((c) => c.L));
    expect(C.w).toBe(all.reduce((a, c) => a + c.L.w, 0) + 40 * 4);
    expect(C.shapes.length).toBe(all.reduce((a, c) => a + c.L.shapes.length, 0));
    expect(toSvg(C, { title: 't' })).toContain('<rect class="bg" width="' + Math.ceil(C.w) + '" height="' + Math.ceil(C.h) + '" fill="#fff"/>');
  });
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

describe('flowchart: review 2 fixes', () => {
  const forOf = (h: string) => { const p = P(`int main(void){ int n = 5, s = 0; for (${h}) s++; return 0; }`); return p.body.find((x) => x.k === 'for') as Extract<Node, { k: 'for' }>; };
  it('loop ranges of counting for loops', () => {
    const r = (h: string) => loopRange(forOf(h), WORDS.uk);
    expect(r('int i = 0; i < n; i++')).toBe('i = 0..n − 1');
    expect(r('int i = 1; i <= n; i++')).toBe('i = 1..n');
    expect(r('int i = 0; i < 10; i += 2')).toBe('i = 0..9, крок 2');
    expect(r('int i = n - 1; i >= 0; i--')).toBe('i = n - 1..0, крок −1');
    expect(r('int i = 10; i > 0; --i')).toBe('i = 10..1, крок −1');
    expect(r('int i = 0; n > i; i = i + 1')).toBe('i = 0..n − 1');
    expect(r('int i = 0; i < n + 1; i++')).toBe('i = 0..n');
    expect(r('int i = 0; i < n - 1; i++')).toBe('i = 0..n − 2');
    expect(r('int i = 1; i * i <= n; i++')).toBeNull();
    expect(r('int i = 0; i < n; i--')).toBeNull();
    expect(loopRange(forOf('int i = 0; i < n; i++'), WORDS.en)).toBe('i = 0..n − 1');
    expect(loopRange(forOf('int i = 0; i < 10; i += 3'), WORDS.en)).toBe('i = 0..9, step 3');
  });
  it('both loop-limit blocks carry the same name; loops are numbered per chart', () => {
    const src = `int sq(int x) { int r = 0; for (int k = 0; k < x; k++) r += x; return r; }
      int main(void) { int n = 3, s = 0;
        for (int i = 0; i < n; i++) for (int j = 1; j * j <= i; j++) s++;
        for (int i = n; i > 0; i--) s += sq(i);
        printf("%d\\n", s); return 0; }`;
    const charts = layoutAll(P(src), { words: WORDS.uk });
    const lims = (L: Layout) => L.shapes.filter((x) => x.type === 'lim1' || x.type === 'lim2').map((x) => `${x.type}:${x.text.join(' ')}`);
    expect(lims(charts[0]!.L)).toEqual([
      'lim1:Цикл 1: i = 0..n − 1', 'lim1:Цикл 2: j = 1; j * j ≤ i; j++', 'lim2:Цикл 2', 'lim2:Цикл 1',
      'lim1:Цикл 3: i = n..1, крок −1', 'lim2:Цикл 3',
    ]);
    expect(lims(charts[1]!.L)).toEqual(['lim1:Цикл 1: k = 0..x − 1', 'lim2:Цикл 1']);
    expect(lims(layout(P(src), { words: WORDS.en }))[0]).toBe('lim1:Loop 1: i = 0..n − 1');
    // the 'hex' (модифікатор) style is unchanged: one hexagon with the full header, no loop names
    const H = layout(P(src), { words: WORDS.uk, forStyle: 'hex' });
    expect(H.shapes.filter((x) => x.type === 'hex').map((x) => x.text.join(' '))).toEqual(['i = 0; i < n; i++', 'j = 1; j * j ≤ i; j++', 'i = n; i > 0; i--']);
    expect(H.shapes.some((x) => x.type === 'lim1' || x.type === 'lim2')).toBe(false);
  });
  it('printf keeps its literal text, without format specifiers', () => {
    const p = P(`int main(void){ int a[3] = {1, 2, 3}, i = 0, sum = 6, cnt = 3;
      printf("skip %d\\n", a[i]); printf("avg = %.2f\\n", (double)sum / cnt); printf("%d %d\\n", i, sum);
      printf("a=%d, b=%5.1lf;\\n", i, 1.5); printf("100%%\\n"); printf("done\\n"); return 0; }`);
    expect(p.body.slice(1).map((n) => labelOf(n, 'main', WORDS.uk))).toEqual([
      'Вивести "skip", a[i]', 'Вивести "avg =", (double)sum / cnt', 'Вивести i, sum', 'Вивести "a=", i, ", b=", 1.5, ";"', 'Вивести "100%"', 'Вивести "done"',
    ]);
  });
  it('splits declarations: no initializer → «Початок» list, with initializer → process «n = 0, cnt = 0»', () => {
    const p = P('int main(void){\n  int n, a[100], cnt = 0, s = 0;\n  double x;\n  int k = 2, b[k];\n  scanf("%d", &n);\n  return 0;\n}');
    expect(p.decls).toEqual(['int n, a[100]', 'double x']);
    expect(p.body.map(shapeOf)).toEqual(['proc:int cnt = 0, s = 0', 'proc:int k = 2, b[k]', 'in:scanf("%d", &n)']);
    expect(labelOf(p.body[0]!, 'main', WORDS.uk)).toBe('cnt = 0, s = 0');
    // the regenerated C still declares everything before use
    expect(generateC(p)).toContain('    int n, a[100];\n    double x;\n');
  });
  it('arrays in the variable table: index range and only the assigned cells (at most 10)', () => {
    expect(arrView('int', [null, null, null])).toBe('?');
    expect(arrView('int', [3, null, 5, null])).toBe('[0]=3, [2]=5');
    expect(arrView('int', Array.from({ length: 13 }, (_, i) => i))).toBe('[0]=0, [1]=1, [2]=2, [3]=3, [4]=4, [5]=5, [6]=6, [7]=7, [8]=8, [9]=9, … (+3)');
    const t = trace(P('int main(void){ int n, a[100]; scanf("%d", &n); for (int i = 0; i < n; i++) a[i] = i * i; return 0; }'), '4');
    const v = t.snaps[t.snaps.length - 1]!.vars.find((x) => x.name.startsWith('a'))!;
    expect([v.name, v.type, v.value]).toEqual(['a[0..99]', 'int[100]', '[0]=0, [1]=1, [2]=4, [3]=9']);
  });
  it('branches of an if join without two arrowheads meeting head to head', () => {
    const L = layout(P('int main(void){ int x = 1; if (x > 0) x = 2; else x = 3; x++; return 0; }'), { words: WORDS.uk });
    const ends = L.lines.filter((l) => l.arrow).map((l) => l.pts[l.pts.length - 1]!.join(','));
    expect(new Set(ends).size).toBe(ends.length);
    // exactly one arrow (from the right branch) into the join point
    const dec = L.shapes.find((s) => s.type === 'dec')!;
    const cx = dec.x + dec.w / 2;
    const into = L.lines.filter((l) => { const q = l.pts[l.pts.length - 1]!; return q[0] === cx && q[1] > dec.y + dec.h && l.pts.length === 3; });
    expect(into.length).toBe(2);
    expect(into.filter((l) => l.arrow).length).toBe(1);
    expect(into.find((l) => l.arrow)!.pts[0]![0]).toBeGreaterThan(cx);
  });
});

describe('flowchart: output labels keep literals whole', () => {
  const src = '#include <stdio.h>\nint main(void) {\n    int max = 1, cnt = 2;\n    printf("max = %d, neg = %d\\n", max, cnt);\n    return 0;\n}\n';
  const literalsOf = (lines: string[]) => {
    const j = lines.join('\n');
    let q = false;
    for (const ch of j) { if (ch === '"') q = !q; if (q && ch === '\n') return false; }
    return !q;
  };
  it('printf label keeps the space inside the literal', () => {
    const io = layout(P(src), { words: WORDS.uk }).shapes.find((s) => s.type === 'io')!;
    expect(io.text.join(' ')).toBe('Вивести "max =", max, ", neg =", cnt');
    expect(io.text).toEqual(['Вивести "max =", max,', '", neg =", cnt']);
    expect(literalsOf(io.text)).toBe(true);
    const en = layout(P(src), { words: WORDS.en }).shapes.find((s) => s.type === 'io')!;
    expect(en.text.join(' ')).toBe('Output "max =", max, ", neg =", cnt');
  });
  it('the SVG used for the screen and the PNG/SVG export has the same whole lines', () => {
    const L = layout(P(src), { words: WORDS.uk });
    for (const svg of [toSvg(L), toSvg(L, { interactive: true })]) {
      expect(svg).toContain('>Вивести &quot;max =&quot;, max,</tspan>');
      expect(svg).toContain('>&quot;, neg =&quot;, cnt</tspan>');
    }
  });
  it('wrapText: output blocks break only between items, never inside a literal', () => {
    expect(wrapText('Вивести "a b c d e f g h i j k l", x', 12, 'args')).toEqual(['Вивести', '"a b c d e f g h i j k l",', 'x']); // too long: the literal gets a line of its own
    expect(wrapText('Вивести a, "x, y", b', 14, 'args')).toEqual(['Вивести a,', '"x, y", b']);
    expect(wrapText('Вивести f(a, b), c', 16, 'args')).toEqual(['Вивести f(a, b),', 'c']);
    expect(wrapText('Вивести "q\\"r s", t', 12, 'args')).toEqual(['Вивести', '"q\\"r s", t']); // escaped quote does not end the literal
    // ordinary blocks: words, and literals stay whole there too
    expect(wrapText('s = s + a[i] * b[i] - c', 10)).toEqual(['s = s +', 'a[i] *', 'b[i] - c']);
    expect(wrapText('puts("hello, world")', 8).some((l) => l.includes('"hello, world")'))).toBe(true);
    expect(wrapText('short', 26)).toEqual(['short']);
    expect(wrapText('abcdefghij', 4)).toEqual(['abcd', 'efgh', 'ij']);
  });
  it('random printf calls: every literal of the label stays on one line', () => {
    let seed = 7;
    const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const words = ['max', 'neg', 'sum', 'avg', 'x', 'result', 'count'];
    for (let k = 0; k < 60; k++) {
      const n = 1 + Math.floor(r() * 4);
      const fmt = Array.from({ length: n }, (_, i) => `${i ? ', ' : ''}${words[Math.floor(r() * words.length)]} = %d`).join('');
      const args = Array.from({ length: n }, () => words[Math.floor(r() * words.length)]).join(', ');
      const prog = `#include <stdio.h>\nint main(void) {\n    int max = 0, neg = 0, sum = 0, avg = 0, x = 0, result = 0, count = 0;\n    printf("${fmt}\\n", ${args});\n    return 0;\n}\n`;
      const io = layout(P(prog), { words: WORDS.uk }).shapes.find((s) => s.type === 'io')!;
      expect(literalsOf(io.text), io.text.join(' | ')).toBe(true);
      for (const l of io.text) expect(l).not.toMatch(/^\s|\s$/);
    }
  });
});
