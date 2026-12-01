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
  | { t: 'outInit'; size: number; line: number; v?: Vars }           // counting sort: out = malloc(n)
  | { t: 'out'; i: number; pos: number; val: number; ci: number; cv: number; line: number; v?: Vars } // count[ci] = cv; out[pos] = a[i]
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
  out: (number | null)[] | null;
  outHit: number;
  fixed: number[];          // indices marked sorted by this step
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
    for (int v = 1; v < k; v++)
        count[v] += count[v - 1];             //@prefix
    int *out = malloc(n * sizeof(int));       //@outalloc
    for (int i = n - 1; i >= 0; i--)
        out[--count[a[i] - min]] = a[i];      //@place
    for (int i = 0; i < n; i++)
        a[i] = out[i];                        //@copy
    free(out);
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
  counting: { best: 'O(n + k)', avg: 'O(n + k)', worst: 'O(n + k)', stable: true, inPlace: false, memory: 'O(n + k)' },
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
  for (let v = 1; v < k; v++) {
    count[v]! += count[v - 1]!;
    yield { t: 'aux', i: v, val: count[v]!, line: L.prefix!, v: { min, k, v } };
  }
  const out = new Array<number>(n).fill(0);
  yield { t: 'outInit', size: n, line: L.outalloc!, v: { min, k, n } };
  for (let i = n - 1; i >= 0; i--) {
    const c = a[i]! - min;
    const p = --count[c]!;
    out[p] = a[i]!;
    yield { t: 'out', i, pos: p, val: a[i]!, ci: c, cv: count[c]!, line: L.place!, v: { min, i, pos: p } };
  }
  for (let i = 0; i < n; i++) {
    a[i] = out[i]!;
    yield { t: 'set', i, val: out[i]!, line: L.copy!, v: { i } };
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
    aux: null, auxHit: -1, out: null, outHit: -1, fixed: [], found: null, vars: {}, comparisons: 0, swaps: 0, writes: 0, kind: 'start',
  };
  const frames = [f];
  for (const s of st) {
    const g: Frame = { ...f, cmp: null, swap: null, set: null, auxHit: -1, outHit: -1, fixed: [], kind: s.t };
    if ('line' in s && s.line !== undefined) g.line = s.line;
    if (s.v) g.vars = s.v;
    switch (s.t) {
      case 'cmp': g.cmp = [s.i, s.j]; g.comparisons++; break;
      case 'swap': g.a = [...f.a]; sw(g.a, s.i, s.j); g.swap = [s.i, s.j]; g.swaps++; break;
      case 'set': g.a = [...f.a]; g.a[s.i] = s.val; g.set = s.i; g.writes++; break;
      case 'sorted': g.sorted = [...f.sorted]; for (const i of s.idx) g.sorted[i] = true; g.fixed = s.idx; break;
      case 'mark': g.mark = s.i; break;
      case 'range': g.range = s.lo < 0 ? null : [s.lo, s.hi]; break;
      case 'auxInit': g.aux = new Array<number>(s.size).fill(0); break;
      case 'aux': g.aux = [...(f.aux ?? [])]; g.aux[s.i] = s.val; g.auxHit = s.i; break;
      case 'outInit': g.out = new Array<number | null>(s.size).fill(null); break;
      case 'out': g.out = [...(f.out ?? [])]; g.out[s.pos] = s.val; g.outHit = s.pos; g.aux = [...(f.aux ?? [])]; g.aux[s.ci] = s.cv; g.auxHit = s.ci; g.cmp = [s.i, -1]; break;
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

// ---------------------------------------------------------------- explanations

/** One plain-language line for a frame (never empty). `algo` selects the wording; the frame's line tag tells which statement ran. */
export function explain(algo: AlgoId, fr: Frame, lang: 'uk' | 'en'): string {
  const uk = lang === 'uk';
  const L = C[algo].L;
  const at = (tag: string) => L[tag] !== undefined && fr.line === L[tag];
  const v = fr.vars;
  const el = (i: number) => `a[${i}] = ${fr.a[i]}`;
  const rng = (lo: number, hi: number) => `a[${lo}..${hi}]`;
  const done = fr.sorted.length > 0 && fr.sorted.every(Boolean);
  switch (fr.kind) {
    case 'start':
      return uk ? 'Початковий стан масиву' : 'Initial state of the array';
    case 'cmp': {
      const [i, j] = fr.cmp!;
      let other: string;
      if (j >= 0) other = el(j);
      else if (algo === 'insertion') other = `key = ${v.key}`;
      else if (algo === 'counting') other = at('cmpmin') ? `min = ${v.min}` : `max = ${v.max}`;
      else other = `x = ${v.x}`;
      let tail = '';
      if (algo === 'quick') tail = uk ? ' (опорний)' : ' (pivot)';
      else if (algo === 'merge') tail = uk ? ' (менший іде в tmp)' : ' (the smaller goes to tmp)';
      else if (algo === 'heap') tail = uk ? ' (шукаємо більшого з батька й дітей)' : ' (looking for the largest of parent and children)';
      else if (algo === 'binary' && at('cmplt')) return uk ? `Чи ${el(i)} < x = ${v.x}?` : `Is ${el(i)} < x = ${v.x}?`;
      else if (algo === 'binary' || algo === 'linear') return uk ? `Чи ${el(i)} дорівнює x = ${v.x}?` : `Is ${el(i)} equal to x = ${v.x}?`;
      return (uk ? `Порівнюємо ${el(i)} і ${other}` : `Compare ${el(i)} and ${other}`) + tail;
    }
    case 'swap': {
      const [i, j] = fr.swap!;
      if (algo === 'quick' && at('place')) return uk ? `Ставимо опорний елемент на його місце: a[${i}] ↔ a[${j}]` : `Put the pivot into its final place: a[${i}] ↔ a[${j}]`;
      if (algo === 'heap' && at('extract')) return uk ? `Найбільший елемент a[0] переносимо в кінець: a[0] ↔ a[${j}]` : `Move the largest element a[0] to the end: a[0] ↔ a[${j}]`;
      if (algo === 'heap') return uk ? `Дитина більша за батька: обмін a[${i}] ↔ a[${j}], просіюємо далі` : `A child is larger than its parent: swap a[${i}] ↔ a[${j}] and keep sifting`;
      if (algo === 'quick') return uk ? `a[${j}] ≤ pivot: переносимо його в ліву частину, a[${i}] ↔ a[${j}]` : `a[${j}] ≤ pivot: move it to the left part, a[${i}] ↔ a[${j}]`;
      if (algo === 'selection') return uk ? `Міняємо a[${i}] і мінімум a[${j}]` : `Swap a[${i}] with the minimum a[${j}]`;
      return uk ? `Більший праворуч: обмін a[${i}] ↔ a[${j}]` : `The larger goes right: swap a[${i}] ↔ a[${j}]`;
    }
    case 'set': {
      const i = fr.set!;
      if (algo === 'insertion' && at('shift')) return uk ? `${fr.a[i]} > key: зсуваємо його праворуч у a[${i}]` : `${fr.a[i]} > key: shift it right into a[${i}]`;
      if (algo === 'insertion') return uk ? `Вставляємо key = ${fr.a[i]} у a[${i}]` : `Insert key = ${fr.a[i]} into a[${i}]`;
      if (algo === 'merge') return uk ? `Копіюємо tmp[${v.k}] = ${fr.a[i]} назад у a[${i}]` : `Copy tmp[${v.k}] = ${fr.a[i]} back into a[${i}]`;
      if (algo === 'counting') return uk ? `Копіюємо out[${i}] = ${fr.a[i]} у a[${i}]` : `Copy out[${i}] = ${fr.a[i]} into a[${i}]`;
      return uk ? `Запис: a[${i}] = ${fr.a[i]}` : `Write: a[${i}] = ${fr.a[i]}`;
    }
    case 'sorted': {
      if (done) return uk ? 'Готово: масив відсортовано' : 'Done: the array is sorted';
      if (algo === 'bubble' && v.swapped === 0) return uk ? 'За прохід не було жодного обміну: масив відсортовано' : 'No swaps in this pass: the array is sorted';
      const i = fr.fixed[0] ?? 0;
      return uk ? `${el(i)} стоїть на своєму остаточному місці` : `${el(i)} is in its final place`;
    }
    case 'mark': {
      const i = fr.mark;
      if (i < 0) {
        if (algo === 'quick') return uk ? 'Розбиття завершено: ліворуч від опорного менші або рівні, праворуч — більші' : 'Partition done: smaller or equal elements are left of the pivot, larger ones right';
        if (algo === 'binary') return uk ? 'Діапазон пошуку порожній (lo > hi)' : 'The search range is empty (lo > hi)';
        return uk ? 'Зовнішній цикл завершено' : 'The outer loop is finished';
      }
      if (algo === 'selection' && at('min0')) return uk ? `Новий прохід: вважаємо мінімумом ${el(i)}` : `New pass: take ${el(i)} as the minimum`;
      if (algo === 'selection') return uk ? `Знайдено менший: тепер min = ${i} (${el(i)})` : `Found a smaller one: min = ${i} now (${el(i)})`;
      if (algo === 'insertion') return uk ? `Беремо key = ${el(i)} і шукаємо йому місце ліворуч` : `Take key = ${el(i)} and find its place on the left`;
      if (algo === 'quick') return uk ? `Опорний елемент pivot = ${el(i)} (останній у частині)` : `Pivot = ${el(i)} (the last one in the part)`;
      if (algo === 'binary') return uk ? `Середина: mid = ${i}, ${el(i)}` : `Middle: mid = ${i}, ${el(i)}`;
      return uk ? `Позначаємо ${el(i)}` : `Mark ${el(i)}`;
    }
    case 'range': {
      const r = fr.range;
      if (!r) return done ? (uk ? 'Готово' : 'Done') : uk ? 'Усі частини оброблено' : 'All parts are processed';
      if (algo === 'merge' && at('mid')) return uk ? `Ділимо ${rng(r[0], r[1])} навпіл: m = ${v.m}` : `Split ${rng(r[0], r[1])} in half: m = ${v.m}`;
      if (algo === 'merge') return uk ? `Зливаємо відсортовані ${rng(v.l!, v.m!)} і ${rng(v.m! + 1, v.r!)}` : `Merge the sorted ${rng(v.l!, v.m!)} and ${rng(v.m! + 1, v.r!)}`;
      if (algo === 'quick') return r[0] === r[1] ? (uk ? `Частина ${rng(r[0], r[1])} з одного елемента вже відсортована` : `The part ${rng(r[0], r[1])} has one element and is already sorted`) : uk ? `Сортуємо частину ${rng(r[0], r[1])}` : `Sort the part ${rng(r[0], r[1])}`;
      if (algo === 'heap' && at('build')) return uk ? `Будуємо купу: просіюємо вниз вузол i = ${v.i}` : `Build the heap: sift down node i = ${v.i}`;
      if (algo === 'heap') return uk ? `Купа тепер ${rng(r[0], r[1])}: відновлюємо її від кореня` : `The heap is now ${rng(r[0], r[1])}: restore it from the root`;
      if (algo === 'binary') return uk ? `Шукаємо x = ${v.x} у ${rng(r[0], r[1])}` : `Search for x = ${v.x} in ${rng(r[0], r[1])}`;
      return uk ? `Робоча частина ${rng(r[0], r[1])}` : `Working part ${rng(r[0], r[1])}`;
    }
    case 'line': {
      if (algo === 'selection') return v.min === v.i ? (uk ? `Мінімум уже на позиції ${v.i}: обмін не потрібен` : `The minimum is already at ${v.i}: no swap needed`) : uk ? `Мінімум на позиції ${v.min}, а не ${v.i}: міняємо` : `The minimum is at ${v.min}, not ${v.i}: swap`;
      if (algo === 'merge') return uk ? `Починаємо злиття: i = ${v.i}, j = ${v.j}, k = 0` : `Start merging: i = ${v.i}, j = ${v.j}, k = 0`;
      if (algo === 'quick') return uk ? `lo = ${v.lo} > hi = ${v.hi}: порожня частина, нічого робити` : `lo = ${v.lo} > hi = ${v.hi}: empty part, nothing to do`;
      if (algo === 'heap') return uk ? `a[${v.i}] не менший за своїх дітей: просіювання закінчено` : `a[${v.i}] is not smaller than its children: sifting is done`;
      if (algo === 'binary' && at('right')) return uk ? `a[mid] < x: шукаємо праворуч, lo = ${v.lo}` : `a[mid] < x: search right, lo = ${v.lo}`;
      if (algo === 'binary') return uk ? `a[mid] > x: шукаємо ліворуч, hi = ${v.hi}` : `a[mid] > x: search left, hi = ${v.hi}`;
      return uk ? 'Перевірка умови циклу' : 'Check the loop condition';
    }
    case 'auxInit':
      return uk ? `min = ${v.min}, max = ${v.max}: виділяємо масив count з k = ${v.k} нулів` : `min = ${v.min}, max = ${v.max}: allocate count with k = ${v.k} zeros`;
    case 'aux': {
      const c = fr.auxHit;
      if (algo === 'counting' && at('prefix')) return uk ? `Префіксна сума: count[${c}] = ${fr.aux![c]} (скільки елементів ≤ ${c + (v.min ?? 0)})` : `Prefix sum: count[${c}] = ${fr.aux![c]} (how many elements are ≤ ${c + (v.min ?? 0)})`;
      return uk ? `Рахуємо a[${v.i}] = ${fr.a[v.i!]}: count[${c}] = ${fr.aux![c]}` : `Count a[${v.i}] = ${fr.a[v.i!]}: count[${c}] = ${fr.aux![c]}`;
    }
    case 'outInit':
      return uk ? `Виділяємо допоміжний масив out з ${v.n} елементів і йдемо справа наліво` : `Allocate the helper array out of ${v.n} elements and go from right to left`;
    case 'out':
      return uk ? `a[${v.i}] = ${fr.out![v.pos!]} іде в out[${v.pos}] (count зменшено). Справа наліво — рівні елементи зберігають порядок` : `a[${v.i}] = ${fr.out![v.pos!]} goes to out[${v.pos}] (count decremented). Right to left keeps equal elements in order`;
    case 'found':
      return fr.found! >= 0 ? (uk ? `Знайдено: x = ${v.x} на індексі ${fr.found}` : `Found: x = ${v.x} at index ${fr.found}`) : uk ? `Не знайдено: x = ${v.x} у масиві немає, повертаємо −1` : `Not found: x = ${v.x} is not in the array, return −1`;
  }
}

