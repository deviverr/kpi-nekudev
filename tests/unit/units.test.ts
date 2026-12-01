import { describe, it, expect } from 'vitest';
import { readdirSync } from 'node:fs';
import { UNITS } from '../../src/data/units';
import { SUBJECTS } from '../../src/data/subjects';

describe('course units', () => {
  for (const s of SUBJECTS) {
    it(`${s.id}: every topic is in exactly one unit`, () => {
      const files = readdirSync(`content/uk/${s.id}`).filter((f) => f.endsWith('.mdx')).map((f) => f.slice(0, -4)).sort();
      const inUnits = (UNITS[s.id] ?? []).flatMap((u) => u.slugs);
      expect(new Set(inUnits).size).toBe(inUnits.length);
      expect([...inUnits].sort()).toEqual(files);
    });
  }
});
