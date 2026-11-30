/**
 * Sorting and searching algorithms as step generators, with the matching C code.
 * Each generator works on its own copy of the array and yields atomic steps; `replay()` turns
 * the step stream into frames (full state snapshots) for the visualizer and the tests.
 */
import { tagged, type Tagged } from './ccode';

export type AlgoId = 'bubble' | 'selection' | 'insertion' | 'merge' | 'quick' | 'counting' | 'heap' | 'linear' | 'binary';
export const SORTS: AlgoId[] = ['bubble', 'selection', 'insertion', 'merge', 'quick', 'counting', 'heap'];
export const SEARCHES: AlgoId[] = ['linear', 'binary'];
export const ALGOS: AlgoId[] = [...SORTS, ...SEARCHES];

type Vars = Record<string, number>;
export type Step =
  | { t: 'cmp'; i: number; j: number; line: number; v?: Vars }        // j = -1: compare with a variable (key, x, min…)
  | { t: 'swap'; i: number; j: number; line: number; v?: Vars }
  | { t: 'set'; i: number; val: number; line: number; v?: Vars }      // a[i] = val
  | { t: 'sorted'; idx: number[]; line?: number; v?: Vars }
  | { t: 'mark'; i: number; line?: number; v?: Vars }                 // pivot / min / key / mid; -1 clears
  | { t: 'range'; lo: number; hi: number; line?: number; v?: Vars }   // active part; lo = -1 clears
  | { t: 'aux'; i: number; val: number; line: number; v?: Vars }      // counting sort: count[i] = val
  | { t: 'auxInit'; size: number; line: number; v?: Vars }
  | { t: 'found'; i: number; line: number; v?: Vars }                 // search result, -1 = not found
  | { t: 'line'; line: number; v?: Vars };

export interface Frame {
  a: number[];
  line: number;
  cmp: [number, number] | null;
  swap: [number, number] | null;
  set: number | null;
  sorted: boolean[];
  mark: number;
  range: [number, number] | null;
  aux: number[] | null;
  auxHit: number;
  found: number | null;
  vars: Vars;
  comparisons: number;
  swaps: number;
  writes: number;
  kind: Step['t'] | 'start';
}

// ---------------------------------------------------------------- C sources

const SWAP = `void swap(int *a, int *b) {
    int t = *a;
    *a = *b;
    *b = t;
}
`;

const C_SRC: Record<AlgoId, string> = {
  bubble: `${SWAP}
void bubble_sort(int a[], int n) {
    for (int i = 0; i < n - 1; i++) {
        int swapped = 0;
        for (int j = 0; j < n - 1 - i; j++) {
            if (a[j] > a[j + 1]) {            //@cmp
                swap(&a[j], &a[j + 1]);       //@swap
                swapped = 1;
            }
        }
        if (!swapped)                         //@check
            break;
    }
}`,
  selection: `${SWAP}
void selection_sort(int a[], int n) {
    for (int i = 0; i < n - 1; i++) {
        int min = i;                          //@min0
        for (int j = i + 1; j < n; j++)
            if (a[j] < a[min])                //@cmp
                min = j;                      //@newmin
        if (min != i)                         //@check
            swap(&a[i], &a[min]);             //@swap
    }
}`,
  insertion: `void insertion_sort(int a[], int n) {
    for (int i = 1; i < n; i++) {
        int key = a[i];                       //@key
        int j = i - 1;
        while (j >= 0 && a[j] > key) {        //@cmp
            a[j + 1] = a[j];                  //@shift
            j--;
        }
        a[j + 1] = key;                       //@put
    }
}`,
  merge: `void merge(int a[], int l, int m, int r) {
    int n = r - l + 1;
    int *tmp = malloc(n * sizeof(int));
    int i = l, j = m + 1, k = 0;              //@start
    while (i <= m && j <= r) {
        if (a[i] <= a[j])                     //@cmp
            tmp[k++] = a[i++];
        else
            tmp[k++] = a[j++];
    }
    while (i <= m)
        tmp[k++] = a[i++];
    while (j <= r)
        tmp[k++] = a[j++];
    for (k = 0; k < n; k++)
        a[l + k] = tmp[k];                    //@copy
    free(tmp);
}

void merge_sort(int a[], int l, int r) {
    if (l >= r)
        return;
    int m = l + (r - l) / 2;                  //@mid
    merge_sort(a, l, m);
    merge_sort(a, m + 1, r);
    merge(a, l, m, r);                        //@merge
}`,
  quick: `${SWAP}
int partition(int a[], int lo, int hi) {
    int pivot = a[hi];                        //@pivot
    int i = lo - 1;
    for (int j = lo; j < hi; j++) {
        if (a[j] <= pivot) {                  //@cmp
            i++;
            swap(&a[i], &a[j]);               //@swap
        }
    }
    swap(&a[i + 1], &a[hi]);                  //@place
    return i + 1;
}

void quick_sort(int a[], int lo, int hi) {
    if (lo < hi) {                            //@base
        int p = partition(a, lo, hi);
        quick_sort(a, lo, p - 1);
        quick_sort(a, p + 1, hi);
    }
}`,
  counting: `void counting_sort(int a[], int n) {
    int min = a[0], max = a[0];
    for (int i = 1; i < n; i++) {
        if (a[i] < min)                       //@cmpmin
            min = a[i];
        if (a[i] > max)                       //@cmpmax
            max = a[i];
    }
    int k = max - min + 1;
    int *count = calloc(k, sizeof(int));      //@alloc
    for (int i = 0; i < n; i++)
        count[a[i] - min]++;                  //@count
    int idx = 0;
    for (int v = 0; v < k; v++)
        for (int c = 0; c < count[v]; c++)
            a[idx++] = v + min;               //@write
    free(count);
}`,
  heap: `${SWAP}
void sift_down(int a[], int n, int i) {
    while (1) {
        int largest = i;
        int l = 2 * i + 1;
        int r = 2 * i + 2;
        if (l < n && a[l] > a[largest])       //@cmpl
            largest = l;
        if (r < n && a[r] > a[largest])       //@cmpr
            largest = r;
        if (largest == i)                     //@stop
            break;
        swap(&a[i], &a[largest]);             //@swap
        i = largest;
    }
}

void heap_sort(int a[], int n) {
    for (int i = n / 2 - 1; i >= 0; i--)
        sift_down(a, n, i);                   //@build
    for (int i = n - 1; i > 0; i--) {
        swap(&a[0], &a[i]);                   //@extract
        sift_down(a, i, 0);
    }
}`,
  linear: `int linear_search(const int a[], int n, int x) {
    for (int i = 0; i < n; i++)
        if (a[i] == x)                        //@cmp
            return i;                         //@found
    return -1;                                //@none
}`,
  binary: `int binary_search(const int a[], int n, int x) {
    int lo = 0, hi = n - 1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;         //@mid
        if (a[mid] == x)                      //@cmpeq
            return mid;                       //@found
        if (a[mid] < x)                       //@cmplt
            lo = mid + 1;                     //@right
        else
            hi = mid - 1;                     //@left
    }
    return -1;                                //@none
}`,
};

export const C: Record<AlgoId, Tagged> = Object.fromEntries(ALGOS.map((k) => [k, tagged(C_SRC[k])])) as Record<AlgoId, Tagged>;

/** C call used by the full program's main(). */
const CALL: Record<AlgoId, string> = {
  bubble: 'bubble_sort(a, n)', selection: 'selection_sort(a, n)', insertion: 'insertion_sort(a, n)',
  merge: 'merge_sort(a, 0, n - 1)', quick: 'quick_sort(a, 0, n - 1)', counting: 'counting_sort(a, n)',
  heap: 'heap_sort(a, n)', linear: 'linear_search(a, n, x)', binary: 'binary_search(a, n, x)',
};

/** Complete program: reads "n\\na1 … an" (and x for searches) from stdin, prints the sorted array (or the index). */
export function cProgram(algo: AlgoId): string {
  const search = SEARCHES.includes(algo);
  return `#include <stdio.h>
#include <stdlib.h>

${C[algo].code}

int main(void) {
    int n;
    if (scanf("%d", &n) != 1 || n <= 0)
        return 0;
    int *a = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++)
        scanf("%d", &a[i]);
${search
    ? `    int x;
    scanf("%d", &x);
    printf("%d\\n", ${CALL[algo]});`
    : `    ${CALL[algo]};
    for (int i = 0; i < n; i++)
        printf("%d%c", a[i], i == n - 1 ? '\\n' : ' ');`}
    free(a);
    return 0;
}
`;
}

export interface Info { best: string; avg: string; worst: string; stable: boolean | null; inPlace: boolean; memory: string }
export const INFO: Record<AlgoId, Info> = {
  bubble: { best: 'O(n)', avg: 'O(n²)', worst: 'O(n²)', stable: true, inPlace: true, memory: 'O(1)' },
  selection: { best: 'O(n²)', avg: 'O(n²)', worst: 'O(n²)', stable: false, inPlace: true, memory: 'O(1)' },
  insertion: { best: 'O(n)', avg: 'O(n²)', worst: 'O(n²)', stable: true, inPlace: true, memory: 'O(1)' },
  merge: { best: 'O(n log n)', avg: 'O(n log n)', worst: 'O(n log n)', stable: true, inPlace: false, memory: 'O(n)' },
  quick: { best: 'O(n log n)', avg: 'O(n log n)', worst: 'O(n²)', stable: false, inPlace: true, memory: 'O(log n)…O(n)' },
  counting: { best: 'O(n + k)', avg: 'O(n + k)', worst: 'O(n + k)', stable: null, inPlace: false, memory: 'O(k)' },
  heap: { best: 'O(n log n)', avg: 'O(n log n)', worst: 'O(n log n)', stable: false, inPlace: true, memory: 'O(1)' },
  linear: { best: 'O(1)', avg: 'O(n)', worst: 'O(n)', stable: null, inPlace: true, memory: 'O(1)' },
  binary: { best: 'O(1)', avg: 'O(log n)', worst: 'O(log n)', stable: null, inPlace: true, memory: 'O(1)' },
};

// ---------------------------------------------------------------- generators

type Gen = Generator<Step, void, unknown>;
const all = (n: number) => Array.from({ length: n }, (_, i) => i);
const sw = (a: number[], i: number, j: number) => { const t = a[i]!; a[i] = a[j]!; a[j] = t; };

function* bubble(a: number[]): Gen {
  const L = C.bubble.L, n = a.length;
  for (let i = 0; i < n - 1; i++) {
    let swapped = false;
    for (let j = 0; j < n - 1 - i; j++) {
      yield { t: 'cmp', i: j, j: j + 1, line: L.cmp!, v: { i, j } };
      if (a[j]! > a[j + 1]!) { sw(a, j, j + 1); swapped = true; yield { t: 'swap', i: j, j: j + 1, line: L.swap!, v: { i, j } }; }
    }
    yield { t: 'sorted', idx: [n - 1 - i], line: L.check!, v: { i, swapped: swapped ? 1 : 0 } };
    if (!swapped) break;
  }
  yield { t: 'sorted', idx: all(n) };
}

function* selection(a: number[]): Gen {
  const L = C.selection.L, n = a.length;
  for (let i = 0; i < n - 1; i++) {
    let min = i;
    yield { t: 'mark', i, line: L.min0!, v: { i, min } };
    for (let j = i + 1; j < n; j++) {
      yield { t: 'cmp', i: j, j: min, line: L.cmp!, v: { i, j, min } };
      if (a[j]! < a[min]!) { min = j; yield { t: 'mark', i: min, line: L.newmin!, v: { i, j, min } }; }
    }
    yield { t: 'line', line: L.check!, v: { i, min } };
    if (min !== i) { sw(a, i, min); yield { t: 'swap', i, j: min, line: L.swap!, v: { i, min } }; }
    yield { t: 'sorted', idx: [i] };
  }
  yield { t: 'mark', i: -1 };
  yield { t: 'sorted', idx: all(n) };
}

function* insertion(a: number[]): Gen {
  const L = C.insertion.L, n = a.length;
  for (let i = 1; i < n; i++) {
    const key = a[i]!;
    let j = i - 1;
    yield { t: 'mark', i, line: L.key!, v: { i, key } };
    while (j >= 0) {
      yield { t: 'cmp', i: j, j: -1, line: L.cmp!, v: { i, j, key } };
      if (!(a[j]! > key)) break;
      a[j + 1] = a[j]!;
      yield { t: 'set', i: j + 1, val: a[j]!, line: L.shift!, v: { i, j, key } };
      j--;
    }
    a[j + 1] = key;
    yield { t: 'set', i: j + 1, val: key, line: L.put!, v: { i, j, key } };
  }
  yield { t: 'mark', i: -1 };
  yield { t: 'sorted', idx: all(n) };
}

function* mergeRec(a: number[], l: number, r: number): Gen {
  const L = C.merge.L;
  if (l >= r) return;
  const m = l + Math.floor((r - l) / 2);
  yield { t: 'range', lo: l, hi: r, line: L.mid!, v: { l, m, r } };
  yield* mergeRec(a, l, m);
  yield* mergeRec(a, m + 1, r);
  yield { t: 'range', lo: l, hi: r, line: L.merge!, v: { l, m, r } };
  const tmp: number[] = [];
  let i = l, j = m + 1;
  yield { t: 'line', line: L.start!, v: { l, m, r, i, j, k: 0 } };
  while (i <= m && j <= r) {
    yield { t: 'cmp', i, j, line: L.cmp!, v: { l, m, r, i, j, k: tmp.length } };
    if (a[i]! <= a[j]!) tmp.push(a[i++]!); else tmp.push(a[j++]!);
  }
  while (i <= m) tmp.push(a[i++]!);
  while (j <= r) tmp.push(a[j++]!);
  for (let k = 0; k < tmp.length; k++) {
    a[l + k] = tmp[k]!;
    yield { t: 'set', i: l + k, val: tmp[k]!, line: L.copy!, v: { l, m, r, k } };
  }
}
function* merge(a: number[]): Gen {
  yield* mergeRec(a, 0, a.length - 1);
  yield { t: 'range', lo: -1, hi: -1 };
  yield { t: 'sorted', idx: all(a.length) };
}

function* quickRec(a: number[], lo: number, hi: number): Gen {
  const L = C.quick.L;
  if (lo <= hi) yield { t: 'range', lo, hi, line: L.base!, v: { lo, hi } };
  else yield { t: 'line', line: L.base!, v: { lo, hi } };
  if (lo < hi) {
    const pivot = a[hi]!;
    yield { t: 'mark', i: hi, line: L.pivot!, v: { lo, hi, pivot } };
    let i = lo - 1;
    for (let j = lo; j < hi; j++) {
      yield { t: 'cmp', i: j, j: hi, line: L.cmp!, v: { lo, hi, pivot, i, j } };
      if (a[j]! <= pivot) { i++; sw(a, i, j); yield { t: 'swap', i, j, line: L.swap!, v: { lo, hi, pivot, i, j } }; }
    }
    sw(a, i + 1, hi);
    yield { t: 'swap', i: i + 1, j: hi, line: L.place!, v: { lo, hi, pivot, i } };
    const p = i + 1;
    yield { t: 'mark', i: -1 };
    yield { t: 'sorted', idx: [p] };
    yield* quickRec(a, lo, p - 1);
    yield* quickRec(a, p + 1, hi);
  } else if (lo === hi) {
    yield { t: 'sorted', idx: [lo] };
  }
}
function* quick(a: number[]): Gen {
  yield* quickRec(a, 0, a.length - 1);
  yield { t: 'range', lo: -1, hi: -1 };
  yield { t: 'sorted', idx: all(a.length) };
}

function* counting(a: number[]): Gen {
  const L = C.counting.L, n = a.length;
  let min = a[0]!, max = a[0]!;
  for (let i = 1; i < n; i++) {
    yield { t: 'cmp', i, j: -1, line: L.cmpmin!, v: { i, min, max } };
    if (a[i]! < min) min = a[i]!;
    yield { t: 'cmp', i, j: -1, line: L.cmpmax!, v: { i, min, max } };
    if (a[i]! > max) max = a[i]!;
  }
  const k = max - min + 1;
  const count = new Array<number>(k).fill(0);
  yield { t: 'auxInit', size: k, line: L.alloc!, v: { min, max, k } };
  for (let i = 0; i < n; i++) {
    const c = a[i]! - min;
    count[c]!++;
    yield { t: 'aux', i: c, val: count[c]!, line: L.count!, v: { min, k, i } };
  }
  let idx = 0;
  for (let v = 0; v < k; v++) {
    for (let c = 0; c < count[v]!; c++) {
      a[idx] = v + min;
      yield { t: 'set', i: idx, val: v + min, line: L.write!, v: { min, k, v, c, idx } };
      idx++;
    }
  }
  yield { t: 'sorted', idx: all(n) };
}

function* siftDown(a: number[], n: number, i: number): Gen {
  const L = C.heap.L;
  for (;;) {
    let largest = i;
    const l = 2 * i + 1, r = 2 * i + 2;
    if (l < n) { yield { t: 'cmp', i: l, j: largest, line: L.cmpl!, v: { n, i, l, r, largest } }; if (a[l]! > a[largest]!) largest = l; }
    if (r < n) { yield { t: 'cmp', i: r, j: largest, line: L.cmpr!, v: { n, i, l, r, largest } }; if (a[r]! > a[largest]!) largest = r; }
    if (largest === i) { yield { t: 'line', line: L.stop!, v: { n, i, largest } }; return; }
    sw(a, i, largest);
    yield { t: 'swap', i, j: largest, line: L.swap!, v: { n, i, largest } };
    i = largest;
  }
}
function* heap(a: number[]): Gen {
  const L = C.heap.L, n = a.length;
  for (let i = Math.floor(n / 2) - 1; i >= 0; i--) {
    yield { t: 'range', lo: 0, hi: n - 1, line: L.build!, v: { n, i } };
    yield* siftDown(a, n, i);
  }
  for (let i = n - 1; i > 0; i--) {
    sw(a, 0, i);
    yield { t: 'swap', i: 0, j: i, line: L.extract!, v: { i } };
    yield { t: 'sorted', idx: [i] };
    yield { t: 'range', lo: 0, hi: i - 1 };
    yield* siftDown(a, i, 0);
  }
  yield { t: 'range', lo: -1, hi: -1 };
  yield { t: 'sorted', idx: all(n) };
}

function* linear(a: number[], x: number): Gen {
  const L = C.linear.L;
  for (let i = 0; i < a.length; i++) {
    yield { t: 'cmp', i, j: -1, line: L.cmp!, v: { x, i } };
    if (a[i] === x) { yield { t: 'found', i, line: L.found!, v: { x, i } }; return; }
  }
  yield { t: 'found', i: -1, line: L.none!, v: { x } };
}

function* binary(a: number[], x: number): Gen {
  const L = C.binary.L;
  let lo = 0, hi = a.length - 1;
  while (lo <= hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    yield { t: 'range', lo, hi, line: L.mid!, v: { x, lo, hi, mid } };
    yield { t: 'mark', i: mid, line: L.mid!, v: { x, lo, hi, mid } };
    yield { t: 'cmp', i: mid, j: -1, line: L.cmpeq!, v: { x, lo, hi, mid } };
    if (a[mid] === x) { yield { t: 'found', i: mid, line: L.found!, v: { x, lo, hi, mid } }; return; }
    yield { t: 'cmp', i: mid, j: -1, line: L.cmplt!, v: { x, lo, hi, mid } };
    if (a[mid]! < x) { lo = mid + 1; yield { t: 'line', line: L.right!, v: { x, lo, hi, mid } }; }
    else { hi = mid - 1; yield { t: 'line', line: L.left!, v: { x, lo, hi, mid } }; }
  }
  yield { t: 'range', lo: -1, hi: -1 };
  yield { t: 'mark', i: -1 };
  yield { t: 'found', i: -1, line: L.none!, v: { x, lo, hi } };
}

const GENS: Record<AlgoId, (a: number[], x: number) => Gen> = { bubble, selection, insertion, merge, quick, counting, heap, linear, binary };

/** All steps of `algo` on `input` (input is not modified). For binary search the input must be sorted. */
export function steps(algo: AlgoId, input: number[], x = 0): Step[] {
  if (!input.length) return [];
  return [...GENS[algo]([...input], x)];
}

/** Apply steps one by one; frames[0] is the initial state, frames[k] the state after step k. */
export function replay(input: number[], st: Step[]): Frame[] {
  let f: Frame = {
    a: [...input], line: 0, cmp: null, swap: null, set: null, sorted: input.map(() => false), mark: -1, range: null,
    aux: null, auxHit: -1, found: null, vars: {}, comparisons: 0, swaps: 0, writes: 0, kind: 'start',
  };
  const frames = [f];
  for (const s of st) {
    const g: Frame = { ...f, cmp: null, swap: null, set: null, auxHit: -1, kind: s.t };
    if ('line' in s && s.line !== undefined) g.line = s.line;
    if (s.v) g.vars = s.v;
    switch (s.t) {
      case 'cmp': g.cmp = [s.i, s.j]; g.comparisons++; break;
      case 'swap': g.a = [...f.a]; sw(g.a, s.i, s.j); g.swap = [s.i, s.j]; g.swaps++; break;
      case 'set': g.a = [...f.a]; g.a[s.i] = s.val; g.set = s.i; g.writes++; break;
      case 'sorted': g.sorted = [...f.sorted]; for (const i of s.idx) g.sorted[i] = true; break;
      case 'mark': g.mark = s.i; break;
      case 'range': g.range = s.lo < 0 ? null : [s.lo, s.hi]; break;
      case 'auxInit': g.aux = new Array<number>(s.size).fill(0); break;
      case 'aux': g.aux = [...(f.aux ?? [])]; g.aux[s.i] = s.val; g.auxHit = s.i; break;
      case 'found': g.found = s.i; g.mark = s.i; break;
      case 'line': break;
    }
    frames.push(g);
    f = g;
  }
  return frames;
}

/** Parse "5 1 4 2 8" (commas allowed). Returns null on bad tokens. */
export function parseArray(s: string, min = -999, max = 999, maxLen = 40): number[] | null {
  const toks = s.split(/[\s,;]+/).filter(Boolean);
  if (!toks.length || toks.length > maxLen) return null;
  const out: number[] = [];
  for (const t of toks) {
    if (!/^[-+]?\d+$/.test(t)) return null;
    const v = Number(t);
    if (v < min || v > max) return null;
    out.push(v);
  }
  return out;
}

export function randomArray(n: number, rnd: () => number = Math.random, lo = 1, hi = 99): number[] {
  return Array.from({ length: n }, () => lo + Math.floor(rnd() * (hi - lo + 1)));
}
