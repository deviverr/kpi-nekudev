import { describe, it, expect, beforeAll } from 'vitest';
import { runClang } from '@yowasp/clang';
import { compileC } from '../../src/tools/c/compile-core';
import { runWasm, normalize } from '../../src/tools/c/run-core';
import {
  STRUCTS, OPS, initial, apply, dump, cCode, queueItems, bstKeys, bstLayout, heapLayout, hashOf, hashCount,
  STACK_CAP, QUEUE_CAP, HEAP_CAP, type StructId, type State, type StackS, type QueueS, type ListS, type BstS, type HeapS, type HashS,
} from '../../src/tools/asd/structs';
import { realLine } from '../../src/tools/asd/ccode';

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const R = rng(2026);
const ri = (lo: number, hi: number) => lo + Math.floor(R() * (hi - lo + 1));

type Op = { op: string; x: number; y: number };
function randomOps(id: StructId, len: number): Op[] {
  const defs = OPS[id];
  return Array.from({ length: len }, () => {
    const d = defs[ri(0, defs.length - 1)]!;
    return { op: d.id, x: ri(-15, 15), y: ri(-15, 15) };
  });
}
function run(id: StructId, ops: Op[], hashM = 7) {
  let s: State = initial(id, hashM);
  const lines: string[] = [];
  const all: { op: Op; res: string; s: State; frames: ReturnType<typeof apply>['frames'] }[] = [];
  for (const o of ops) {
    const r = apply(id, s, o.op, o.x, o.y);
    s = r.state;
    lines.push(`${r.res}|${dump(id, s)}`);
    all.push({ op: o, res: r.res, s, frames: r.frames });
  }
  return { lines, all, s };
}
const SEQS: Record<StructId, Op[][]> = Object.fromEntries(STRUCTS.map((id) => [id, Array.from({ length: 25 }, () => randomOps(id, 60))])) as Record<StructId, Op[][]>;

describe('structures vs reference implementations', () => {
  it('stack (array, overflow/underflow)', () => {
    for (const ops of SEQS.stack) {
      const ref: number[] = [];
      for (const { op, res, s } of run('stack', ops).all) {
        const st = s as StackS;
        if (op.op === 'push') { const ok = ref.length < STACK_CAP; if (ok) ref.push(op.x); expect(res).toBe(ok ? '1' : '0'); }
        else if (op.op === 'pop') expect(res).toBe(ref.length ? String(ref.pop()) : 'E');
        else expect(res).toBe(ref.length ? String(ref[ref.length - 1]) : 'E');
        expect(st.data.slice(0, st.top + 1)).toEqual(ref);
      }
    }
  });

  it('queue (circular buffer, wraparound)', () => {
    let wrapped = false;
    for (const ops of SEQS.queue) {
      const ref: number[] = [];
      let enq = 0, deq = 0;
      for (const { op, res, s } of run('queue', ops).all) {
        const q = s as QueueS;
        if (op.op === 'enqueue') { const ok = ref.length < QUEUE_CAP; if (ok) { ref.push(op.x); enq++; } expect(res).toBe(ok ? '1' : '0'); }
        else { expect(res).toBe(ref.length ? String(ref.shift()) : 'E'); if (res !== 'E') deq++; }
        expect(queueItems(q)).toEqual(ref);
        expect(q.count).toBe(ref.length);
        expect(q.head).toBe(deq % QUEUE_CAP);
        expect(q.tail).toBe(enq % QUEUE_CAP);
        if (enq > QUEUE_CAP) wrapped = true;
      }
    }
    expect(wrapped).toBe(true);
  });

  it('queue wraparound by hand', () => {
    let s: State = initial('queue');
    for (let v = 1; v <= 6; v++) s = apply('queue', s, 'enqueue', v).state;
    expect(apply('queue', s, 'enqueue', 99).res).toBe('0');
    s = apply('queue', s, 'dequeue').state;
    s = apply('queue', s, 'dequeue').state;
    s = apply('queue', s, 'enqueue', 7).state;
    const q = s as QueueS;
    expect(q.data[0]).toBe(7);
    expect([q.head, q.tail, q.count]).toEqual([2, 1, 5]);
    expect(queueItems(q)).toEqual([3, 4, 5, 6, 7]);
  });

  it('singly linked list', () => {
    for (const ops of SEQS.list) {
      const ref: number[] = [];
      for (const { op, res, s } of run('list', ops).all) {
        if (op.op === 'front') ref.unshift(op.x);
        else if (op.op === 'back') ref.push(op.x);
        else if (op.op === 'after') { const i = ref.indexOf(op.x); if (i >= 0) ref.splice(i + 1, 0, op.y); expect(res).toBe(i >= 0 ? '1' : '0'); }
        else if (op.op === 'remove') { const i = ref.indexOf(op.x); if (i >= 0) ref.splice(i, 1); expect(res).toBe(i >= 0 ? '1' : '0'); }
        else expect(res).toBe(ref.includes(op.x) ? '1' : '0');
        const l = s as ListS;
        expect(l.nodes.map((n) => n.val)).toEqual(ref);
        expect(new Set(l.nodes.map((n) => n.id)).size).toBe(l.nodes.length);
        expect(l.pending).toBeNull();
      }
    }
  });

  const bstValid = (s: BstS) => {
    const seen = new Set<number>();
    const ok = (id: number | null, lo: number, hi: number): boolean => {
      if (id === null) return true;
      seen.add(id);
      const t = s.n[id]!;
      return t.key > lo && t.key < hi && ok(t.left, lo, t.key) && ok(t.right, t.key, hi);
    };
    return ok(s.root, -Infinity, Infinity) && seen.size === Object.keys(s.n).length;
  };
  it('BST: invariant, no orphans, keys = reference set after random insert/delete', () => {
    for (const ops of SEQS.bst) {
      const ref = new Set<number>();
      for (const { op, res, s } of run('bst', ops).all) {
        const b = s as BstS;
        if (op.op === 'insert') { expect(res).toBe(ref.has(op.x) ? '0' : '1'); ref.add(op.x); }
        else if (op.op === 'remove') { expect(res).toBe(ref.has(op.x) ? '1' : '0'); ref.delete(op.x); }
        else if (op.op === 'search') expect(res).toBe(ref.has(op.x) ? '1' : '0');
        else {
          const ord = op.op === 'inorder' ? 'in' : op.op === 'preorder' ? 'pre' : 'post';
          expect(res).toBe(bstKeys(b, ord).map((k) => `${k} `).join(''));
        }
        expect(bstValid(b)).toBe(true);
        expect(bstKeys(b)).toEqual([...ref].sort((p, q) => p - q));
      }
    }
  });

  it('BST delete: all three cases (hand-checked)', () => {
    let s: State = initial('bst');
    for (const k of [50, 30, 70, 20, 40, 60, 80]) s = apply('bst', s, 'insert', k).state;
    const pre = () => bstKeys(s as BstS, 'pre').join(' ');
    expect(pre()).toBe('50 30 20 40 70 60 80');
    expect(bstKeys(s as BstS, 'post').join(' ')).toBe('20 40 30 60 80 70 50');
    s = apply('bst', s, 'remove', 50).state;   // two children → successor 60
    expect(pre()).toBe('60 30 20 40 70 80');
    s = apply('bst', s, 'remove', 30).state;   // two children → successor 40
    expect(pre()).toBe('60 40 20 70 80');
    s = apply('bst', s, 'remove', 20).state;   // leaf
    expect(pre()).toBe('60 40 70 80');
    s = apply('bst', s, 'remove', 70).state;   // one child
    expect(pre()).toBe('60 40 80');
    expect(apply('bst', s, 'remove', 5).res).toBe('0');
  });

  it('min-heap: heap property, extract returns the minimum', () => {
    for (const ops of SEQS.heap) {
      const ref: number[] = [];
      for (const { op, res, s } of run('heap', ops).all) {
        const a = (s as HeapS).data;
        if (op.op === 'insert') { const ok = ref.length < HEAP_CAP; if (ok) ref.push(op.x); expect(res).toBe(ok ? '1' : '0'); }
        else if (!ref.length) expect(res).toBe('E');
        else { ref.sort((p, q) => p - q); expect(res).toBe(String(ref.shift())); }
        for (let i = 1; i < a.length; i++) expect(a[(i - 1) >> 1]!).toBeLessThanOrEqual(a[i]!);
        expect([...a].sort((p, q) => p - q)).toEqual([...ref].sort((p, q) => p - q));
      }
    }
  });

  it('min-heap by hand: 5 3 8 1, extract', () => {
    let s: State = initial('heap');
    for (const k of [5, 3, 8, 1]) s = apply('heap', s, 'insert', k).state;
    expect((s as HeapS).data).toEqual([1, 3, 8, 5]);
    const r = apply('heap', s, 'extract');
    expect(r.res).toBe('1');
    expect((r.state as HeapS).data).toEqual([3, 5, 8]);
  });

  it('hash table with chaining', () => {
    for (const mm of [5, 7, 11]) {
      for (const ops of SEQS.hash) {
        const ref = new Set<number>();
        for (const { op, res, s } of run('hash', ops, mm).all) {
          if (op.op === 'insert') { expect(res).toBe(ref.has(op.x) ? '0' : '1'); ref.add(op.x); }
          else if (op.op === 'remove') { expect(res).toBe(ref.has(op.x) ? '1' : '0'); ref.delete(op.x); }
          else expect(res).toBe(ref.has(op.x) ? '1' : '0');
          const h = s as HashS;
          expect(h.table.length).toBe(mm);
          h.table.forEach((c, i) => c.forEach((n) => expect(hashOf(n.key, mm)).toBe(i)));
          expect(hashCount(h)).toBe(ref.size);
          expect(h.table.flat().map((n) => n.key).sort((p, q) => p - q)).toEqual([...ref].sort((p, q) => p - q));
        }
      }
    }
  });

  it('hash by hand: m = 7, negative keys, insertion at the head', () => {
    expect(hashOf(-4, 7)).toBe(3);
    expect(hashOf(17, 7)).toBe(3);
    let s: State = initial('hash', 7);
    for (const k of [10, 3, 17, -4]) s = apply('hash', s, 'insert', k).state;
    expect((s as HashS).table[3]!.map((n) => n.key)).toEqual([-4, 17, 3, 10]);
    s = apply('hash', s, 'remove', 3).state;
    expect(dump('hash', s)).toBe('0:;1:;2:;3:-4,17,10;4:;5:;6:');
  });
});

describe('frames', () => {
  for (const id of STRUCTS) {
    it(`${id}: every frame line is a real line of the displayed code; snapshots are renderable`, () => {
      for (const ops of SEQS[id].slice(0, 10)) {
        const { all } = run(id, ops);
        for (const { frames } of all) {
          expect(frames.length).toBeGreaterThan(0);
          for (const f of frames) {
            const code = cCode(id, (f.s as HashS).m ?? 7).code;
            expect(realLine(code, f.line), `${id} line ${f.line}`).toBe(true);
            if (id === 'bst') {
              const b = f.s as BstS;
              for (const t of Object.values(b.n)) for (const c of [t.left, t.right]) if (c !== null) expect(b.n[c]).toBeDefined();
              if (b.root !== null) expect(b.n[b.root]).toBeDefined();
            }
          }
        }
      }
    });
  }
  it('stack overflow and underflow end on the return-0 line', () => {
    const L = cCode('stack').L;
    let s: State = initial('stack');
    expect(apply('stack', s, 'pop').frames.at(-1)!.line).toBe(L.under);
    for (let i = 0; i < STACK_CAP; i++) s = apply('stack', s, 'push', i).state;
    const r = apply('stack', s, 'push', 9);
    expect(r.res).toBe('0');
    expect(r.frames.at(-1)!.line).toBe(L.over);
    expect(r.frames.at(-1)!.ok).toBe(false);
  });
});

describe('tree layout', () => {
  it('no two nodes share a column; children are one level below', () => {
    for (const ops of SEQS.bst) {
      const b = run('bst', ops).s as BstS;
      const pos = bstLayout(b);
      expect(pos.size).toBe(Object.keys(b.n).length);
      expect(new Set([...pos.values()].map((p) => p.x)).size).toBe(pos.size);
      for (const [id, p] of pos) for (const c of [b.n[id]!.left, b.n[id]!.right]) if (c !== null) expect(pos.get(c)!.y).toBe(p.y + 1);
      for (const [id, p] of pos) { if (b.n[id]!.left !== null) expect(pos.get(b.n[id]!.left!)!.x).toBeLessThan(p.x); }
    }
    const h = heapLayout(7);
    expect([...Array(7).keys()].map((i) => h.get(i)!.x)).toEqual([3, 1, 5, 0, 2, 4, 6]);
  });
});

// ---------------------------------------------------------------- C

const HEAD = '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n\n';
const DRIVER: Record<StructId, string> = {
  stack: `int main(void) {
    Stack s;
    init(&s);
    char op[16];
    int x;
    while (scanf("%15s", op) == 1) {
        if (strcmp(op, "push") == 0) { if (scanf("%d", &x) != 1) return 1; printf("%d", push(&s, x)); }
        else if (strcmp(op, "pop") == 0) { if (pop(&s, &x)) printf("%d", x); else printf("E"); }
        else { if (peek(&s, &x)) printf("%d", x); else printf("E"); }
        printf("|");
        for (int i = 0; i <= s.top; i++) printf(i ? " %d" : "%d", s.data[i]);
        printf("\\n");
    }
    return 0;
}`,
  queue: `int main(void) {
    Queue q;
    init(&q);
    char op[16];
    int x;
    while (scanf("%15s", op) == 1) {
        if (strcmp(op, "enqueue") == 0) { if (scanf("%d", &x) != 1) return 1; printf("%d", enqueue(&q, x)); }
        else { if (dequeue(&q, &x)) printf("%d", x); else printf("E"); }
        printf("|");
        for (int i = 0; i < q.count; i++) printf(i ? " %d" : "%d", q.data[(q.head + i) % CAP]);
        printf("\\n");
    }
    return 0;
}`,
  list: `int main(void) {
    Node *head = NULL;
    char op[16];
    int x, y;
    while (scanf("%15s %d %d", op, &x, &y) == 3) {
        if (strcmp(op, "front") == 0) push_front(&head, x);
        else if (strcmp(op, "back") == 0) push_back(&head, x);
        else if (strcmp(op, "after") == 0) printf("%d", insert_after(head, x, y));
        else if (strcmp(op, "remove") == 0) printf("%d", remove_value(&head, x));
        else printf("%d", search(head, x) != NULL);
        printf("|");
        for (Node *c = head; c != NULL; c = c->next) printf(c == head ? "%d" : " %d", c->val);
        printf("\\n");
    }
    return 0;
}`,
  bst: `int main(void) {
    TNode *root = NULL;
    char op[16];
    int x;
    while (scanf("%15s %d", op, &x) == 2) {
        int had = search(root, x) != NULL;
        if (strcmp(op, "insert") == 0) { root = insert(root, x); printf("%d", !had); }
        else if (strcmp(op, "remove") == 0) { root = delete_node(root, x); printf("%d", had); }
        else if (strcmp(op, "search") == 0) printf("%d", had);
        else if (strcmp(op, "inorder") == 0) inorder(root);
        else if (strcmp(op, "preorder") == 0) preorder(root);
        else postorder(root);
        printf("|");
        preorder(root);
        printf("\\n");
    }
    return 0;
}`,
  heap: `int main(void) {
    Heap h;
    h.size = 0;
    char op[16];
    int x;
    while (scanf("%15s %d", op, &x) == 2) {
        if (strcmp(op, "insert") == 0) printf("%d", heap_insert(&h, x));
        else { if (heap_extract_min(&h, &x)) printf("%d", x); else printf("E"); }
        printf("|");
        for (int i = 0; i < h.size; i++) printf(i ? " %d" : "%d", h.data[i]);
        printf("\\n");
    }
    return 0;
}`,
  hash: `int main(void) {
    char op[16];
    int x;
    while (scanf("%15s %d", op, &x) == 2) {
        if (strcmp(op, "insert") == 0) printf("%d", ht_insert(x));
        else if (strcmp(op, "remove") == 0) printf("%d", ht_delete(x));
        else printf("%d", ht_search(x) != NULL);
        printf("|");
        for (int i = 0; i < M; i++) {
            printf(i ? ";%d:" : "%d:", i);
            for (HNode *c = table[i]; c != NULL; c = c->next) printf(c == table[i] ? "%d" : ",%d", c->key);
        }
        printf("\\n");
    }
    return 0;
}`,
};
const stdinOf = (id: StructId, ops: Op[]) => ops.map((o) => {
  if (id === 'list') return `${o.op} ${o.x} ${o.y}`;
  if (id === 'stack' || id === 'queue') return OPS[id].find((d) => d.id === o.op)!.args ? `${o.op} ${o.x}` : o.op;
  return `${o.op} ${o.x}`;
}).join('\n') + '\n';

describe('C snippets compile and behave like the visualizer', () => {
  const cc = (src: string) => compileC(runClang as never, src);
  beforeAll(async () => { await cc('int main(void){return 0;}'); });
  for (const id of STRUCTS) {
    it(`${id}: compiles without warnings, random operation sequences match`, async () => {
      for (const mm of id === 'hash' ? [5, 7, 13] : [7]) {
        const r = await cc(HEAD + cCode(id, mm).code + '\n\n' + DRIVER[id] + '\n');
        expect(r.ok, r.diagnostics).toBe(true);
        expect(r.diagnostics).not.toMatch(/warning|error/);
        for (const ops of SEQS[id].slice(0, 8)) {
          const o = await runWasm(r.wasm!, { stdin: stdinOf(id, ops) });
          expect(normalize(o.stdout)).toBe(normalize(run(id, ops, mm).lines.join('\n')));
        }
      }
    });
  }
});

describe('final messages say the result in plain words', () => {
  const build = (keys: number[]) => { let s: State = initial('bst'); for (const k of keys) s = apply('bst', s, 'insert', k).state; return s; };
  const lastMsg = (id: StructId, s: State, op: string, x: number) => { const fr = apply(id, s, op, x).frames; return fr[fr.length - 1]!; };
  const t = build([50, 30, 70, 20, 40, 60, 80, 35, 45]);
  it('BST delete / search', () => {
    const d = lastMsg('bst', t, 'remove', 30);
    expect(d.msg.uk).toBe('Готово: 30 видалено, на його місці 35');
    expect(d.msg.en).toBe('Done: 30 deleted, 35 took its place');
    expect(d.ok).toBe(true);
    expect(lastMsg('bst', t, 'remove', 20).msg.uk).toBe('Готово: 20 видалено');
    const n = lastMsg('bst', t, 'remove', 99);
    expect(n.msg.uk).toBe('99 не знайдено, дерево не змінилося');
    expect(n.ok).toBe(false);
    expect(lastMsg('bst', t, 'search', 99).msg.uk).toBe('99 не знайдено: такого ключа в дереві немає');
    expect(lastMsg('bst', t, 'search', 45).msg.uk).toBe('Готово: 45 знайдено');
    for (const x of [30, 99]) for (const op of ['remove', 'search']) {
      const f = lastMsg('bst', t, op, x);
      expect(f.msg.uk).not.toMatch(/free|NULL/);
      expect(f.hl.ptr?.root).toBeUndefined();
    }
  });
  it('list and hash', () => {
    let l: State = initial('list');
    for (const v of [1, 2, 3]) l = apply('list', l, 'back', v).state;
    expect(lastMsg('list', l, 'remove', 2).msg.uk).toBe('Готово: 2 видалено');
    expect(lastMsg('list', l, 'search', 9).msg.uk).toBe('9 не знайдено: у списку його немає');
    let h: State = initial('hash', 7);
    for (const v of [3, 10]) h = apply('hash', h, 'insert', v).state;
    expect(lastMsg('hash', h, 'search', 10).msg.uk).toBe('Готово: 10 знайдено в ланцюжку 3');
    expect(lastMsg('hash', h, 'remove', 4).msg.uk).toBe('4 не знайдено, таблиця не змінилася');
  });
  it('a chain of 15 sorted keys lays out with distinct x for every node', () => {
    const c = build(Array.from({ length: 15 }, (_, i) => i + 1)) as BstS;
    const pos = bstLayout(c);
    expect(pos.size).toBe(15);
    expect(new Set([...pos.values()].map((p) => p.x)).size).toBe(15);
    expect(Math.max(...[...pos.values()].map((p) => p.y))).toBe(14);
  });
});

