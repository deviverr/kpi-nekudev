// Fuzzy lookup in the curated word list and the error map.
import { WORDS, ERRORS, type Word, type ErrorEntry } from './words';

const APOS = /[’ʼ`´‘']/g;

/** lowercase, no stress marks (U+0301), one apostrophe form, single spaces */
export function norm(s: string): string {
  return s.normalize('NFD').replace(/́/g, '').normalize('NFC')
    .toLowerCase().replace(APOS, '’').replace(/\s+/g, ' ').trim();
}

export function levenshtein(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  const A = [...a], B = [...b];
  if (Math.abs(A.length - B.length) > max) return max + 1;
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= B.length; j++) {
      const v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (A[i - 1] === B[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[B.length]!;
}

export type Hit =
  | { kind: 'word'; word: Word; via: string; dist: number; viaWrong: boolean }
  | { kind: 'error'; entry: ErrorEntry; dist: number };

interface Key { key: string; hit: (d: number) => Hit }

const KEYS: Key[] = [
  ...WORDS.flatMap((w) => [
    { key: norm(w.plain), hit: (d: number): Hit => ({ kind: 'word', word: w, via: w.plain, dist: d, viaWrong: false }) },
    ...w.wrong.map((x) => ({ key: norm(x), hit: (d: number): Hit => ({ kind: 'word', word: w, via: x, dist: d, viaWrong: true }) })),
  ]),
  ...ERRORS.map((e) => ({ key: norm(e.wrong), hit: (d: number): Hit => ({ kind: 'error', entry: e, dist: d }) })),
];

/** Allowed edit distance: 1 for short queries (≤ 4 letters), otherwise 2. */
export const maxDist = (q: string) => ([...q].length <= 4 ? 1 : 2);

export function search(query: string, limit = 8): Hit[] {
  const q = norm(query);
  if (!q) return [];
  const md = maxDist(q);
  const best = new Map<string, Hit>();
  for (const k of KEYS) {
    const d = levenshtein(q, k.key, md);
    if (d > md) continue;
    const h = k.hit(d);
    const id = h.kind === 'word' ? `w:${h.word.w}|${h.word.note ?? ''}` : `e:${h.entry.wrong}`;
    const old = best.get(id);
    if (!old || d < old.dist) best.set(id, h);
  }
  return [...best.values()]
    .sort((a, b) => a.dist - b.dist || (a.kind === 'word' && a.viaWrong ? 1 : 0) - (b.kind === 'word' && b.viaWrong ? 1 : 0))
    .slice(0, limit);
}
