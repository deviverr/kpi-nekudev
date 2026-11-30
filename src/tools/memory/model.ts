// Memory snapshots for the pointer visualizer. Scenarios are written by hand with a tiny builder (not a C interpreter).

export interface Msg { uk: string; en: string }
export interface Cell { id: string; label: string; addr: number; size: number; value: string; ptr?: string; dangling?: boolean; uninit?: boolean; changed?: boolean }
export interface Var { id: string; name: string; type: string; cells: Cell[] }
export interface Frame { id: string; name: string; vars: Var[] }
export interface Block { id: string; addr: number; type: string; size: number; cells: Cell[]; freed: boolean }
export interface Snapshot { line: number; text: Msg; stack: Frame[]; heap: Block[]; out: string; dangling: boolean }
export interface Scenario { id: string; title: Msg; code: string; steps: Snapshot[] }

export const STACK_TOP = 0x7ffcd8e4a6d0;
export const HEAP_BASE = 0x5581a4c022a0;
export const hex = (n: number) => '0x' + n.toString(16);
export const SIZE: Record<string, number> = { char: 1, int: 4, double: 8, ptr: 8 };

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export interface Field { name: string; type: 'int' | 'char' | 'double' | 'ptr' }

/** Mutable memory used while writing a scenario; `snap()` freezes a copy. */
export class Mem {
  stack: Frame[] = [];
  heap: Block[] = [];
  out = '';
  steps: Snapshot[] = [];
  private sp = STACK_TOP;
  private spSaved: number[] = [];
  private hp = HEAP_BASE;
  private heapN = 0;

  frame(id: string, name: string) { this.spSaved.push(this.sp); this.sp -= 16; this.stack.push({ id, name, vars: [] }); }
  ret() { this.stack.pop(); this.sp = this.spSaved.pop() ?? STACK_TOP; }
  private top(): Frame { const f = this.stack[this.stack.length - 1]; if (!f) throw new Error('no frame'); return f; }

  /** Allocate a variable in the current frame. `values` has one entry per cell (null = uninitialised). */
  local(name: string, type: string, fields: Field[], values: (string | null)[], labels?: string[]) {
    const f = this.top();
    const sizes = fields.map((x) => SIZE[x.type]!);
    const total = sizes.reduce((a, b) => a + b, 0);
    const align = Math.max(...sizes);
    this.sp = Math.floor((this.sp - total) / align) * align;
    let a = this.sp;
    const cells: Cell[] = fields.map((fl, i) => {
      const c: Cell = { id: `${f.id}.${name}${labels ? labels[i] : ''}`, label: labels ? labels[i]! : name, addr: a, size: sizes[i]!, value: values[i] ?? '?' };
      if (values[i] === null || values[i] === undefined) c.uninit = true;
      a += sizes[i]!;
      void fl;
      return c;
    });
    f.vars.push({ id: `${f.id}.${name}`, name, type, cells });
    return cells;
  }
  scalar(name: string, type: 'int' | 'char' | 'double' | 'ptr', ctype: string, value: string | null) {
    return this.local(name, ctype, [{ name, type }], [value])[0]!;
  }
  array(name: string, elem: 'int' | 'char' | 'double', n: number, values: (string | null)[], ctype = `${elem} ${name}[${n}]`) {
    return this.local(name, ctype, Array.from({ length: n }, () => ({ name, type: elem })), values, Array.from({ length: n }, (_, i) => `[${i}]`));
  }
  drop(name: string) { const f = this.top(); f.vars = f.vars.filter((v) => v.name !== name); }

  malloc(type: string, elem: 'int' | 'char' | 'double', labels: string[]): Block {
    const sz = SIZE[elem]!;
    const id = `heap${++this.heapN}`;
    const addr = this.hp;
    this.hp += Math.ceil((labels.length * sz + 16) / 16) * 16;
    const b: Block = { id, addr, type, size: labels.length * sz, freed: false, cells: labels.map((l, i) => ({ id: `${id}${l}`, label: l, addr: addr + i * sz, size: sz, value: '?', uninit: true })) };
    this.heap.push(b);
    return b;
  }
  free(id: string) { const b = this.heap.find((x) => x.id === id); if (b) b.freed = true; }
  forget(id: string) { this.heap = this.heap.filter((x) => x.id !== id); }

  cell(id: string): Cell {
    for (const f of this.stack) for (const v of f.vars) for (const c of v.cells) if (c.id === id) return c;
    for (const b of this.heap) for (const c of b.cells) if (c.id === id) return c;
    throw new Error(`no cell ${id}`);
  }
  set(id: string, value: string) { const c = this.cell(id); c.value = value; delete c.uninit; }
  point(id: string, target: string | null, dangling = false) {
    const c = this.cell(id);
    delete c.uninit;
    if (target === null) { c.value = 'NULL'; delete c.ptr; delete c.dangling; return; }
    c.ptr = target; c.value = hex(this.cell(target).addr);
    if (dangling) c.dangling = true; else delete c.dangling;
  }
  /** Mark an existing pointer as dangling (its block was freed); the value stays the same. */
  dangle(id: string) { this.cell(id).dangling = true; }
  print(s: string) { this.out += s; }

  /** Freeze a step. `dangling` must be passed explicitly for a step that shows a pointer into freed memory. */
  snap(line: number, uk: string, en: string, dangling = false) {
    const s: Snapshot = { line, text: { uk, en }, stack: clone(this.stack), heap: clone(this.heap), out: this.out, dangling };
    const prev = this.steps[this.steps.length - 1];
    const before = new Map(prev ? allCells(prev.stack, prev.heap).map((c) => [c.id, c.value]) : []);
    for (const c of allCells(s.stack, s.heap)) if (prev && before.get(c.id) !== c.value) c.changed = true;
    this.steps.push(s);
  }
}

export function allCells(stack: Frame[], heap: Block[]): Cell[] {
  return [...stack.flatMap((f) => f.vars.flatMap((v) => v.cells)), ...heap.flatMap((b) => b.cells)];
}
