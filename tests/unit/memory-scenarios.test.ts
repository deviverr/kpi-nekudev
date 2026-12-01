import { describe, it, expect } from 'vitest';
import { SCENARIOS, scenarioById } from '../../src/tools/memory/scenarios';
import { allCells, hex, type Snapshot } from '../../src/tools/memory/model';

const cellsOf = (s: Snapshot) => allCells(s.stack, s.heap);
const freedCells = (s: Snapshot) => new Set(s.heap.filter((b) => b.freed).flatMap((b) => b.cells.map((c) => c.id)));

describe('memory scenarios', () => {
  it('has the six required scenarios with unique ids', () => {
    expect(SCENARIOS.map((s) => s.id)).toEqual(['vars', 'array', 'swap', 'heap', 'string', 'struct']);
  });

  for (const sc of SCENARIOS) {
    describe(sc.id, () => {
      const lines = sc.code.split('\n').length;
      it('every step points at a real code line and has UA/EN text', () => {
        expect(sc.steps.length).toBeGreaterThan(3);
        for (const s of sc.steps) {
          expect(s.line).toBeGreaterThanOrEqual(1);
          expect(s.line).toBeLessThanOrEqual(lines);
          expect(sc.code.split('\n')[s.line - 1]!.trim()).not.toBe('');
          expect(s.text.uk.length).toBeGreaterThan(3);
          expect(s.text.en.length).toBeGreaterThan(3);
        }
      });
      it('addresses are unique and do not overlap within each step', () => {
        for (const s of sc.steps) {
          const cs = cellsOf(s).slice().sort((a, b) => a.addr - b.addr);
          expect(new Set(cs.map((c) => c.id)).size).toBe(cs.length);
          for (let i = 1; i < cs.length; i++) expect(cs[i]!.addr, `${cs[i - 1]!.id} / ${cs[i]!.id}`).toBeGreaterThanOrEqual(cs[i - 1]!.addr + cs[i - 1]!.size);
        }
      });
      it('a cell keeps its address across steps; arrays are contiguous', () => {
        const seen = new Map<string, number>();
        for (const s of sc.steps) {
          for (const c of cellsOf(s)) {
            if (seen.has(c.id)) expect(c.addr, c.id).toBe(seen.get(c.id));
            else seen.set(c.id, c.addr);
          }
          for (const v of s.stack.flatMap((f) => f.vars)) for (let i = 1; i < v.cells.length; i++) expect(v.cells[i]!.addr).toBe(v.cells[i - 1]!.addr + v.cells[i - 1]!.size);
          for (const b of s.heap) b.cells.forEach((c, i) => expect(c.addr).toBe(b.addr + i * c.size));
        }
      });
      it('stack addresses look like 0x7ffc…, heap like 0x55…; stack frames grow down', () => {
        for (const s of sc.steps) {
          for (const f of s.stack) for (const v of f.vars) for (const c of v.cells) expect(hex(c.addr)).toMatch(/^0x7ffc[0-9a-f]{8}$/);
          for (const b of s.heap) expect(hex(b.addr)).toMatch(/^0x55[0-9a-f]{10}$/);
          for (let i = 1; i < s.stack.length; i++) {
            const lo = Math.min(...s.stack[i - 1]!.vars.flatMap((v) => v.cells.map((c) => c.addr)));
            const hi = Math.max(...s.stack[i]!.vars.flatMap((v) => v.cells.map((c) => c.addr)));
            if (Number.isFinite(lo) && Number.isFinite(hi)) expect(hi).toBeLessThan(lo);
          }
        }
      });
      it('every pointer target exists, its value is the target address, freed memory only in marked dangling steps', () => {
        for (const [i, s] of sc.steps.entries()) {
          const byId = new Map(cellsOf(s).map((c) => [c.id, c]));
          const freed = freedCells(s);
          for (const c of cellsOf(s)) {
            if (!c.ptr) { expect(c.dangling, c.id).toBeFalsy(); continue; }
            const t = byId.get(c.ptr);
            expect(t, `step ${i + 1}: ${c.id} → ${c.ptr}`).toBeDefined();
            expect(c.value).toBe(hex(t!.addr));
            if (freed.has(c.ptr)) {
              expect(s.dangling, `step ${i + 1} must be marked dangling`).toBe(true);
              expect(c.dangling).toBe(true);
            } else expect(c.dangling, `${c.id} marked dangling but target is live`).toBeFalsy();
          }
          if (s.dangling) expect(cellsOf(s).some((c) => c.dangling && c.ptr && freed.has(c.ptr))).toBe(true);
        }
      });
    });
  }

  it('hand-checked values', () => {
    const last = (id: string) => scenarioById(id)!.steps;
    const v = last('vars');
    const x = (s: Snapshot) => cellsOf(s).find((c) => c.id === 'main.x')!;
    expect(x(v[1]!).value).toBe('10');
    expect(x(v[3]!).value).toBe('20');
    expect(v[3]!.stack[0]!.vars[1]!.cells[0]!.value).toBe(hex(x(v[3]!).addr));
    const a = last('array');
    const p4 = cellsOf(a[3]!).find((c) => c.id === 'main.p')!;
    const a0 = cellsOf(a[3]!).find((c) => c.id === 'main.a[0]')!;
    expect(parseInt(p4.value, 16) - a0.addr).toBe(4); // p++ moves by sizeof(int)
    const p6 = cellsOf(a[5]!).find((c) => c.id === 'main.p')!;
    expect(parseInt(p6.value, 16) - a0.addr).toBe(12);
    expect(cellsOf(a[6]!).filter((c) => c.id.startsWith('main.a[')).map((c) => c.value)).toEqual(['1', '20', '3', '40']);
    const sw = last('swap');
    const end = sw[sw.length - 2]!;
    expect(end.out).toBe('7 3\n');
    expect(cellsOf(end).filter((c) => c.id === 'main.x' || c.id === 'main.y').map((c) => c.value)).toEqual(['7', '3']);
    const h = last('heap');
    expect(h.filter((s) => s.dangling).length).toBe(2);
    const st = last('string');
    expect(cellsOf(st[1]!).map((c) => c.value)).toEqual(["'h'", "'i'", "'\\0'"]);
    expect(st[st.length - 2]!.out).toBe('3\nHi 2\n');
    const sp = cellsOf(st[st.length - 3]!).find((c) => c.id === 'main.p')!;
    expect(parseInt(sp.value, 16) - cellsOf(st[1]!)[0]!.addr).toBe(2); // char* steps by 1 byte
    const s = last('struct');
    const q = s.find((x) => x.line === 11)!;
    expect(cellsOf(q).find((c) => c.id.endsWith('.x') && c.id.startsWith('heap'))!.value).toBe('11');
  });

  it('swap: a and b in the swap frame point across frames to x and y in main (one arrow per source cell)', () => {
    const sw = scenarioById('swap')!.steps;
    const st = sw.find((x) => x.stack.length === 2)!;
    const ptrs = cellsOf(st).filter((c) => c.ptr);
    expect(ptrs.map((c) => [c.id, c.ptr])).toEqual([['swap.a', 'main.x'], ['swap.b', 'main.y']]);
    for (const sc of SCENARIOS) for (const s of sc.steps) {
      const src = cellsOf(s).filter((c) => c.ptr).map((c) => c.id);
      expect(new Set(src).size).toBe(src.length);
      const ids = new Set(cellsOf(s).map((c) => c.id));
      for (const c of cellsOf(s)) if (c.ptr) expect(ids.has(c.ptr), `${sc.id}: ${c.id} -> ${c.ptr}`).toBe(true);
    }
    expect(scenarioById('heap')!.steps.some((s) => cellsOf(s).some((c) => c.ptr?.startsWith('heap') && c.id.startsWith('main')))).toBe(true);
  });
});
