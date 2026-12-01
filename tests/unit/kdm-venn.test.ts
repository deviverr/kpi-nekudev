import { describe, it, expect } from 'vitest';
import { parseSet, regionsMask, member, regionList, regionLabel, showSet, evalElements, parseList, setsUsed, type SNode } from '../../src/tools/kdm/sets';

const R = (s: string, k: 2 | 3 = 3) => regionList(regionsMask(parseSet(s), k), k);

describe('set parser', () => {
  it('ASCII and Unicode operators', () => {
    expect(R('A ∪ B')).toEqual(R('A u B'));
    expect(R('A ∩ B')).toEqual(R('A n B'));
    expect(R('A \\ B')).toEqual(R('A - B'));
    expect(R('A Δ B')).toEqual(R('A ^ B'));
    expect(R('A Δ B')).toEqual(R('A d B'));
    expect(R("A'")).toEqual(R('!A'));
    expect(R('AB')).toEqual(R('A ∩ B'));
  });
  it('precedence: complement > ∩ > ∪ \\ Δ (left to right)', () => {
    expect(showSet(parseSet('A u B n C'))).toBe('A ∪ B ∩ C');
    expect(R('A u B n C')).toEqual(R('A ∪ (B ∩ C)'));
    expect(R('A u B - C')).toEqual(R('(A ∪ B) \\ C'));
    expect(R("A n B'")).toEqual(R("A ∩ (B')"));
    expect(R("(A n B)'")).toEqual(R("A' ∪ B'"));
  });
  it('errors', () => {
    expect(() => parseSet('A ∪')).toThrow();
    expect(() => parseSet('(A')).toThrow(/missing/);
    expect(() => parseSet('A ? B')).toThrow();
    expect([...setsUsed(parseSet('A u C'))].sort()).toEqual(['A', 'C']);
  });
});

describe('regions', () => {
  it('hand-checked regions (bit2 = A, bit1 = B, bit0 = C)', () => {
    expect(R('A')).toEqual([4, 5, 6, 7]);
    expect(R('A n B n C')).toEqual([7]);
    expect(R('A \\ B')).toEqual([4, 5]);
    expect(R('A Δ B Δ C')).toEqual([1, 2, 4, 7]);
    expect(R("(A u B u C)'")).toEqual([0]);
    expect(R('U')).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(R('∅')).toEqual([]);
    expect(R('A n B', 2)).toEqual([3]);
    expect(R('A Δ B', 2)).toEqual([1, 2]);
    expect(regionLabel(5, 3)).toBe("A ∩ B' ∩ C");
  });
  it('De Morgan and distributivity hold by regions', () => {
    expect(R("(A ∪ B)'")).toEqual(R("A' ∩ B'"));
    expect(R('A ∩ (B ∪ C)')).toEqual(R('A ∩ B ∪ A ∩ C'));
    expect(R('A \\ (B ∪ C)')).toEqual(R('(A \\ B) ∩ (A \\ C)'));
    expect(R('A Δ B')).toEqual(R('(A \\ B) ∪ (B \\ A)'));
    expect(R('A \\ B ∪ C')).not.toEqual(R('A \\ (B ∪ C)'));
  });
  it('matches brute-force membership on random expressions', () => {
    let s = 7;
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const gen = (d: number): SNode => {
      if (d === 0 || r() < 0.3) return { t: 'set', name: (['A', 'B', 'C'] as const)[Math.floor(r() * 3)]! };
      if (r() < 0.2) return { t: 'comp', a: gen(d - 1) };
      return { t: 'bin', op: (['u', 'n', 'd', 's'] as const)[Math.floor(r() * 4)]!, a: gen(d - 1), b: gen(d - 1) };
    };
    for (let i = 0; i < 300; i++) {
      const e = gen(4);
      const mask = regionsMask(e, 3);
      for (let reg = 0; reg < 8; reg++) expect(((mask >> reg) & 1) === 1).toBe(member(e, !!(reg & 4), !!(reg & 2), !!(reg & 1)));
      expect(regionsMask(parseSet(showSet(e)), 3)).toBe(mask);
    }
  });
});

describe('elements mode', () => {
  it('computes concrete sets', () => {
    const A = parseList('{1, 2, 3, 4}'), B = parseList('3 4 5'), C = parseList('4;6');
    expect(evalElements(parseSet('A ∩ B'), A, B, C)).toEqual(['3', '4']);
    expect(evalElements(parseSet('A Δ B'), A, B, C)).toEqual(['1', '2', '5']);
    expect(evalElements(parseSet("A'"), A, B, C)).toEqual(['5', '6']);
    expect(evalElements(parseSet("A'"), A, B, C, parseList('1 2 3 4 5 6 7'))).toEqual(['5', '6', '7']);
  });
});

describe('accessible complement labels', () => {
  it('html label has hidden ¬ for complemented sets', () => {
    const h = regionLabel(0b10, 2, 'html');
    expect(h.replace(/<[^>]+>/g, '')).toBe('A ∩ ¬B');
  });
});
