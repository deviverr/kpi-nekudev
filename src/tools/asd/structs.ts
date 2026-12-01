/**
 * Data structures for the АСД visualizer: each operation mutates a copy of the state and records
 * frames (state snapshot + highlighted C line + message + highlights). Pure, no DOM.
 */
import { tagged, type Tagged } from './ccode';

export type StructId = 'stack' | 'queue' | 'list' | 'bst' | 'heap' | 'hash';
export const STRUCTS: StructId[] = ['stack', 'queue', 'list', 'bst', 'heap', 'hash'];

export const STACK_CAP = 8;
export const QUEUE_CAP = 6;
export const HEAP_CAP = 31;
export const HASH_SIZES = [5, 7, 11, 13];

export interface StackS { data: (number | null)[]; top: number }
export interface QueueS { data: (number | null)[]; head: number; tail: number; count: number }
export interface LNode { id: number; val: number }
export interface ListS { nodes: LNode[]; nextId: number; pending: { id: number; val: number; next: number | null; after: number | null; where: 'front' | 'back' | 'after' } | null }
export interface TNode { key: number; left: number | null; right: number | null }
export interface BstS { root: number | null; n: Record<number, TNode>; nextId: number }
export interface HeapS { data: number[] }
export interface HNode { id: number; key: number }
export interface HashS { m: number; table: HNode[][]; nextId: number; pending: { id: number; key: number; bucket: number; linked: boolean } | null }
export type State = StackS | QueueS | ListS | BstS | HeapS | HashS;

export interface Msg { uk: string; en: string }
export type Mark = 'hot' | 'ok' | 'bad' | 'new' | 'dim';
export interface Hl {
  /** named pointers: value is an index (stack/queue/heap) or a node id (list/bst/hash); null = NULL */
  ptr?: Record<string, number | null>;
  /** colour marks by index / node id */
  mark?: Record<number, Mark>;
  bucket?: number;
}
export interface SFrame { s: State; line: number; msg: Msg; hl: Hl; out?: string; ok?: boolean }
export interface OpResult { frames: SFrame[]; state: State; res: string }

const m = (uk: string, en: string): Msg => ({ uk, en });
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

// ---------------------------------------------------------------- C code

const C_STACK = `#define CAP ${STACK_CAP}

typedef struct {
    int data[CAP];
    int top;
} Stack;

void init(Stack *s) {
    s->top = -1;
}

int push(Stack *s, int x) {
    if (s->top == CAP - 1)              //@pchk
        return 0;                       //@over
    s->top++;                           //@pinc
    s->data[s->top] = x;                //@pset
    return 1;
}

int pop(Stack *s, int *x) {
    if (s->top == -1)                   //@ochk
        return 0;                       //@under
    *x = s->data[s->top];               //@oget
    s->top--;                           //@odec
    return 1;
}

int peek(const Stack *s, int *x) {
    if (s->top == -1)                   //@kchk
        return 0;                       //@kunder
    *x = s->data[s->top];               //@kget
    return 1;
}`;

const C_QUEUE = `#define CAP ${QUEUE_CAP}

typedef struct {
    int data[CAP];
    int head;
    int tail;
    int count;
} Queue;

void init(Queue *q) {
    q->head = 0;
    q->tail = 0;
    q->count = 0;
}

int enqueue(Queue *q, int x) {
    if (q->count == CAP)                //@echk
        return 0;                       //@full
    q->data[q->tail] = x;               //@eset
    q->tail = (q->tail + 1) % CAP;      //@etail
    q->count++;                         //@ecnt
    return 1;
}

int dequeue(Queue *q, int *x) {
    if (q->count == 0)                  //@dchk
        return 0;                       //@empty
    *x = q->data[q->head];              //@dget
    q->head = (q->head + 1) % CAP;      //@dhead
    q->count--;                         //@dcnt
    return 1;
}`;

const C_LIST = `typedef struct Node {
    int val;
    struct Node *next;
} Node;

Node *new_node(int x) {
    Node *n = malloc(sizeof(Node));
    n->val = x;
    n->next = NULL;
    return n;
}

void push_front(Node **head, int x) {
    Node *n = new_node(x);              //@fnew
    n->next = *head;                    //@flink
    *head = n;                          //@fhead
}

void push_back(Node **head, int x) {
    Node *n = new_node(x);              //@bnew
    if (*head == NULL) {                //@bempty
        *head = n;                      //@bhead
        return;
    }
    Node *cur = *head;                  //@bcur
    while (cur->next != NULL)           //@bloop
        cur = cur->next;                //@bstep
    cur->next = n;                      //@blink
}

Node *search(Node *head, int x) {
    Node *cur = head;                   //@scur
    while (cur != NULL && cur->val != x) //@sloop
        cur = cur->next;                //@sstep
    return cur;                         //@sret
}

int insert_after(Node *head, int key, int x) {
    Node *p = search(head, key);        //@acall
    if (p == NULL)                      //@achk
        return 0;                       //@anone
    Node *n = new_node(x);              //@anew
    n->next = p->next;                  //@alink
    p->next = n;                        //@aset
    return 1;
}

int remove_value(Node **head, int x) {
    Node *prev = NULL;
    Node *cur = *head;                  //@rcur
    while (cur != NULL && cur->val != x) { //@rloop
        prev = cur;
        cur = cur->next;                //@rstep
    }
    if (cur == NULL)                    //@rchk
        return 0;                       //@rnone
    if (prev == NULL)                   //@rfirst
        *head = cur->next;              //@rhead
    else
        prev->next = cur->next;         //@rlink
    free(cur);                          //@rfree
    return 1;
}`;

const C_BST = `typedef struct TNode {
    int key;
    struct TNode *left, *right;
} TNode;

TNode *new_tnode(int key) {
    TNode *t = malloc(sizeof(TNode));
    t->key = key;
    t->left = t->right = NULL;
    return t;
}

TNode *insert(TNode *root, int key) {
    if (root == NULL)                              //@inull
        return new_tnode(key);                     //@inew
    if (key < root->key)                           //@ilt
        root->left = insert(root->left, key);      //@igol
    else if (key > root->key)                      //@igt
        root->right = insert(root->right, key);    //@igor
    return root;                                   //@iret
}

TNode *search(TNode *root, int key) {
    while (root != NULL && root->key != key) {     //@sloop
        if (key < root->key)                       //@slt
            root = root->left;                     //@sl
        else
            root = root->right;                    //@sr
    }
    return root;                                   //@sret
}

TNode *delete_node(TNode *root, int key) {
    if (root == NULL)                              //@dnull
        return NULL;                               //@dnone
    if (key < root->key)                           //@dlt
        root->left = delete_node(root->left, key); //@dgol
    else if (key > root->key)                      //@dgt
        root->right = delete_node(root->right, key); //@dgor
    else {
        if (root->left == NULL) {                  //@dnoleft
            TNode *r = root->right;
            free(root);                            //@dfreer
            return r;
        }
        if (root->right == NULL) {                 //@dnoright
            TNode *l = root->left;
            free(root);                            //@dfreel
            return l;
        }
        TNode *s = root->right;                    //@dsucc
        while (s->left != NULL)                    //@dsloop
            s = s->left;                           //@dsstep
        root->key = s->key;                        //@dcopy
        root->right = delete_node(root->right, s->key); //@ddel
    }
    return root;                                   //@dret
}

void inorder(const TNode *t) {
    if (t == NULL)
        return;
    inorder(t->left);
    printf("%d ", t->key);                         //@vin
    inorder(t->right);
}

void preorder(const TNode *t) {
    if (t == NULL)
        return;
    printf("%d ", t->key);                         //@vpre
    preorder(t->left);
    preorder(t->right);
}

void postorder(const TNode *t) {
    if (t == NULL)
        return;
    postorder(t->left);
    postorder(t->right);
    printf("%d ", t->key);                         //@vpost
}`;

const C_HEAP = `#define CAP ${HEAP_CAP}

typedef struct {
    int data[CAP];
    int size;
} Heap;

void swap(int *a, int *b) {
    int t = *a;
    *a = *b;
    *b = t;
}

int heap_insert(Heap *h, int x) {
    if (h->size == CAP)                            //@ichk
        return 0;                                  //@ifull
    int i = h->size++;
    h->data[i] = x;                                //@iset
    while (i > 0 && h->data[(i - 1) / 2] > h->data[i]) { //@icmp
        swap(&h->data[i], &h->data[(i - 1) / 2]);  //@iswap
        i = (i - 1) / 2;
    }
    return 1;                                      //@idone
}

int heap_extract_min(Heap *h, int *x) {
    if (h->size == 0)                              //@xchk
        return 0;                                  //@xempty
    *x = h->data[0];                               //@xget
    h->data[0] = h->data[--h->size];               //@xmove
    int i = 0;
    while (1) {
        int m = i;
        int l = 2 * i + 1;
        int r = 2 * i + 2;
        if (l < h->size && h->data[l] < h->data[m]) //@xcl
            m = l;
        if (r < h->size && h->data[r] < h->data[m]) //@xcr
            m = r;
        if (m == i)                                //@xstop
            break;
        swap(&h->data[i], &h->data[m]);            //@xswap
        i = m;
    }
    return 1;
}`;

const cHash = (mm: number) => `#define M ${mm}

typedef struct HNode {
    int key;
    struct HNode *next;
} HNode;

HNode *table[M];

int hash(int k) {
    return ((k % M) + M) % M;                      //@hash
}

HNode *ht_search(int k) {
    HNode *cur = table[hash(k)];                   //@sstart
    while (cur != NULL && cur->key != k)           //@sloop
        cur = cur->next;                           //@sstep
    return cur;                                    //@sret
}

int ht_insert(int k) {
    if (ht_search(k) != NULL)                      //@idup
        return 0;                                  //@iexists
    int h = hash(k);                               //@ihash
    HNode *n = malloc(sizeof(HNode));
    n->key = k;                                    //@inew
    n->next = table[h];                            //@ilink
    table[h] = n;                                  //@ihead
    return 1;
}

int ht_delete(int k) {
    int h = hash(k);                               //@dhash
    HNode *prev = NULL, *cur = table[h];           //@dstart
    while (cur != NULL && cur->key != k) {         //@dloop
        prev = cur;
        cur = cur->next;                           //@dstep
    }
    if (cur == NULL)                               //@dchk
        return 0;                                  //@dnone
    if (prev == NULL)                              //@dfirst
        table[h] = cur->next;                      //@dhead
    else
        prev->next = cur->next;                    //@dlink
    free(cur);                                     //@dfree
    return 1;
}`;

const CODE_CACHE: Record<string, Tagged> = {};
/** Displayed C code of a structure (hash table depends on m). */
export function cCode(id: StructId, hashM = 7): Tagged {
  const key = id === 'hash' ? `hash${hashM}` : id;
  return (CODE_CACHE[key] ??= tagged(
    id === 'stack' ? C_STACK : id === 'queue' ? C_QUEUE : id === 'list' ? C_LIST : id === 'bst' ? C_BST : id === 'heap' ? C_HEAP : cHash(hashM),
  ));
}

// ---------------------------------------------------------------- operations

export interface OpDef { id: string; args: 0 | 1 | 2 }
export const OPS: Record<StructId, OpDef[]> = {
  stack: [{ id: 'push', args: 1 }, { id: 'pop', args: 0 }, { id: 'peek', args: 0 }],
  queue: [{ id: 'enqueue', args: 1 }, { id: 'dequeue', args: 0 }],
  list: [{ id: 'front', args: 1 }, { id: 'back', args: 1 }, { id: 'after', args: 2 }, { id: 'remove', args: 1 }, { id: 'search', args: 1 }],
  bst: [{ id: 'insert', args: 1 }, { id: 'search', args: 1 }, { id: 'remove', args: 1 }, { id: 'inorder', args: 0 }, { id: 'preorder', args: 0 }, { id: 'postorder', args: 0 }],
  heap: [{ id: 'insert', args: 1 }, { id: 'extract', args: 0 }],
  hash: [{ id: 'insert', args: 1 }, { id: 'search', args: 1 }, { id: 'remove', args: 1 }],
};

export function initial(id: StructId, hashM = 7): State {
  switch (id) {
    case 'stack': return { data: new Array<number | null>(STACK_CAP).fill(null), top: -1 };
    case 'queue': return { data: new Array<number | null>(QUEUE_CAP).fill(null), head: 0, tail: 0, count: 0 };
    case 'list': return { nodes: [], nextId: 1, pending: null };
    case 'bst': return { root: null, n: {}, nextId: 1 };
    case 'heap': return { data: [] };
    case 'hash': return { m: hashM, table: Array.from({ length: hashM }, () => []), nextId: 1, pending: null };
  }
}

class Rec<S extends State> {
  frames: SFrame[] = [];
  constructor(public s: S, public L: Record<string, number>) {}
  f(tag: string, msg: Msg, hl: Hl = {}, extra: Partial<SFrame> = {}) {
    const line = this.L[tag];
    if (line === undefined) throw new Error(`no tag ${tag}`);
    this.frames.push({ s: clone(this.s), line, msg, hl, ...extra });
  }
}

// ---- stack
function stackOp(s0: StackS, op: string, x: number): OpResult {
  const s = clone(s0), r = new Rec(s, cCode('stack').L);
  const top = () => ({ ptr: { top: s.top } });
  if (op === 'push') {
    r.f('pchk', m(`Перевірка: top = ${s.top}, CAP − 1 = ${STACK_CAP - 1}`, `Check: top = ${s.top}, CAP − 1 = ${STACK_CAP - 1}`), top());
    if (s.top === STACK_CAP - 1) { r.f('over', m('Переповнення стеку (overflow): push неможливий', 'Stack overflow: cannot push'), top(), { ok: false }); return { frames: r.frames, state: s, res: '0' }; }
    s.top++;
    r.f('pinc', m(`top = ${s.top}`, `top = ${s.top}`), top());
    s.data[s.top] = x;
    r.f('pset', m(`data[${s.top}] = ${x}`, `data[${s.top}] = ${x}`), { ...top(), mark: { [s.top]: 'new' } }, { ok: true });
    return { frames: r.frames, state: s, res: '1' };
  }
  const pk = op === 'peek';
  r.f(pk ? 'kchk' : 'ochk', m(`Перевірка: top = ${s.top}`, `Check: top = ${s.top}`), top());
  if (s.top === -1) {
    r.f(pk ? 'kunder' : 'under', m('Стек порожній (underflow): елемента немає', 'Stack underflow: the stack is empty'), top(), { ok: false });
    return { frames: r.frames, state: s, res: 'E' };
  }
  const v = s.data[s.top]!;
  r.f(pk ? 'kget' : 'oget', m(`*x = data[${s.top}] = ${v}`, `*x = data[${s.top}] = ${v}`), { ...top(), mark: { [s.top]: 'hot' } }, { ok: pk, out: String(v) });
  if (!pk) {
    s.top--;
    r.f('odec', m(`top = ${s.top}; значення ${v} лишилося в масиві, але вже не належить стеку`, `top = ${s.top}; ${v} stays in memory but is no longer in the stack`), top(), { ok: true, out: String(v) });
  }
  return { frames: r.frames, state: s, res: String(v) };
}

// ---- queue
function queueOp(s0: QueueS, op: string, x: number): OpResult {
  const s = clone(s0), r = new Rec(s, cCode('queue').L);
  const p = () => ({ ptr: { head: s.head, tail: s.tail } });
  if (op === 'enqueue') {
    r.f('echk', m(`Перевірка: count = ${s.count}, CAP = ${QUEUE_CAP}`, `Check: count = ${s.count}, CAP = ${QUEUE_CAP}`), p());
    if (s.count === QUEUE_CAP) { r.f('full', m('Черга заповнена: enqueue неможливий', 'Queue is full: cannot enqueue'), p(), { ok: false }); return { frames: r.frames, state: s, res: '0' }; }
    s.data[s.tail] = x;
    r.f('eset', m(`data[${s.tail}] = ${x}`, `data[${s.tail}] = ${x}`), { ...p(), mark: { [s.tail]: 'new' } });
    const old = s.tail;
    s.tail = (s.tail + 1) % QUEUE_CAP;
    r.f('etail', m(`tail = (${old} + 1) % ${QUEUE_CAP} = ${s.tail}${s.tail === 0 ? ' — перехід на початок масиву' : ''}`, `tail = (${old} + 1) % ${QUEUE_CAP} = ${s.tail}${s.tail === 0 ? ' (wraps around)' : ''}`), p());
    s.count++;
    r.f('ecnt', m(`count = ${s.count}`, `count = ${s.count}`), p(), { ok: true });
    return { frames: r.frames, state: s, res: '1' };
  }
  r.f('dchk', m(`Перевірка: count = ${s.count}`, `Check: count = ${s.count}`), p());
  if (s.count === 0) { r.f('empty', m('Черга порожня: dequeue неможливий', 'Queue is empty: cannot dequeue'), p(), { ok: false }); return { frames: r.frames, state: s, res: 'E' }; }
  const v = s.data[s.head]!;
  r.f('dget', m(`*x = data[${s.head}] = ${v}`, `*x = data[${s.head}] = ${v}`), { ...p(), mark: { [s.head]: 'hot' } }, { out: String(v) });
  const old = s.head;
  s.head = (s.head + 1) % QUEUE_CAP;
  r.f('dhead', m(`head = (${old} + 1) % ${QUEUE_CAP} = ${s.head}`, `head = (${old} + 1) % ${QUEUE_CAP} = ${s.head}`), p(), { out: String(v) });
  s.count--;
  r.f('dcnt', m(`count = ${s.count}`, `count = ${s.count}`), p(), { ok: true, out: String(v) });
  return { frames: r.frames, state: s, res: String(v) };
}

/** Logical contents of a queue, head first. */
export const queueItems = (s: QueueS) => Array.from({ length: s.count }, (_, i) => s.data[(s.head + i) % QUEUE_CAP]!);

// ---- singly linked list
function listOp(s0: ListS, op: string, x: number, y: number): OpResult {
  const s = clone(s0), r = new Rec(s, cCode('list').L);
  const N = s.nodes;
  const id = (i: number) => (i >= 0 && i < N.length ? N[i]!.id : null);
  const mkPending = (where: 'front' | 'back' | 'after', after: number | null, next: number | null) => { s.pending = { id: s.nextId++, val: x, next, after, where }; return s.pending.id; };
  const commit = (pos: number) => { const p = s.pending!; N.splice(pos, 0, { id: p.id, val: p.val }); s.pending = null; return p.id; };
  // traversal used by search / insert_after
  const searchFrames = (key: number) => {
    let i = 0;
    r.f('scur', m('cur = head', 'cur = head'), { ptr: { cur: id(0) } });
    while (i < N.length && N[i]!.val !== key) {
      r.f('sloop', m(`${N[i]!.val} ≠ ${key}`, `${N[i]!.val} ≠ ${key}`), { ptr: { cur: id(i) }, mark: { [N[i]!.id]: 'hot' } });
      i++;
      r.f('sstep', m('cur = cur->next', 'cur = cur->next'), { ptr: { cur: id(i) } });
    }
    if (i < N.length) r.f('sloop', m(`Знайдено: ${key}`, `Found: ${key}`), { ptr: { cur: id(i) }, mark: { [N[i]!.id]: 'ok' } });
    else r.f('sloop', m('cur == NULL — кінець списку', 'cur == NULL: end of list'), { ptr: { cur: null } });
    return i < N.length ? i : -1;
  };
  switch (op) {
    case 'front': {
      const nid = mkPending('front', null, null);
      r.f('fnew', m(`Новий вузол ${x}`, `New node ${x}`), { ptr: { n: nid }, mark: { [nid]: 'new' } });
      s.pending!.next = id(0);
      r.f('flink', m('n->next = head', 'n->next = head'), { ptr: { n: nid }, mark: { [nid]: 'new' } });
      commit(0);
      r.f('fhead', m('head = n', 'head = n'), { ptr: { n: nid }, mark: { [nid]: 'ok' } }, { ok: true });
      return { frames: r.frames, state: s, res: '' };
    }
    case 'back': {
      const nid = mkPending('back', null, null);
      r.f('bnew', m(`Новий вузол ${x}`, `New node ${x}`), { ptr: { n: nid }, mark: { [nid]: 'new' } });
      r.f('bempty', m(N.length ? 'Список не порожній' : 'Список порожній', N.length ? 'The list is not empty' : 'The list is empty'), { ptr: { n: nid } });
      if (!N.length) { commit(0); r.f('bhead', m('head = n', 'head = n'), { mark: { [nid]: 'ok' } }, { ok: true }); return { frames: r.frames, state: s, res: '' }; }
      let i = 0;
      r.f('bcur', m('cur = head', 'cur = head'), { ptr: { cur: id(0), n: nid } });
      while (i < N.length - 1) {
        r.f('bloop', m('cur->next ≠ NULL', 'cur->next ≠ NULL'), { ptr: { cur: id(i), n: nid }, mark: { [N[i]!.id]: 'hot' } });
        i++;
        r.f('bstep', m('cur = cur->next', 'cur = cur->next'), { ptr: { cur: id(i), n: nid } });
      }
      r.f('bloop', m('cur->next == NULL — останній вузол', 'cur->next == NULL: last node'), { ptr: { cur: id(i), n: nid }, mark: { [N[i]!.id]: 'hot' } });
      s.pending!.after = id(i);
      commit(N.length);
      r.f('blink', m('cur->next = n', 'cur->next = n'), { ptr: { cur: id(i) }, mark: { [nid]: 'ok' } }, { ok: true });
      return { frames: r.frames, state: s, res: '' };
    }
    case 'search': {
      const i = searchFrames(x);
      r.f('sret', i >= 0 ? m(`Готово: ${x} знайдено`, `Done: ${x} found`) : m(`${x} не знайдено: у списку його немає`, `${x} not found: it is not in the list`),
        { ptr: { cur: id(i) }, mark: i >= 0 ? { [N[i]!.id]: 'ok' } : {} }, { ok: i >= 0 });
      return { frames: r.frames, state: s, res: i >= 0 ? '1' : '0' };
    }
    case 'after': {
      // x = key to find, y = value to insert
      const key = x; x = y;
      const i = searchFrames(key);
      r.f('achk', m(i >= 0 ? `p → ${key}` : 'p == NULL', i >= 0 ? `p → ${key}` : 'p == NULL'), { ptr: { p: id(i) } });
      if (i < 0) { r.f('anone', m(`Вузла ${key} немає — вставка неможлива`, `No node ${key}: nothing inserted`), { ptr: { p: null } }, { ok: false }); return { frames: r.frames, state: s, res: '0' }; }
      const nid = mkPending('after', id(i), null);
      r.f('anew', m(`Новий вузол ${x}`, `New node ${x}`), { ptr: { p: id(i), n: nid }, mark: { [nid]: 'new' } });
      s.pending!.next = id(i + 1);
      r.f('alink', m('n->next = p->next', 'n->next = p->next'), { ptr: { p: id(i), n: nid }, mark: { [nid]: 'new' } });
      commit(i + 1);
      r.f('aset', m('p->next = n', 'p->next = n'), { ptr: { p: id(i), n: nid }, mark: { [nid]: 'ok' } }, { ok: true });
      return { frames: r.frames, state: s, res: '1' };
    }
    default: { // remove
      let i = 0;
      r.f('rcur', m('prev = NULL, cur = head', 'prev = NULL, cur = head'), { ptr: { prev: null, cur: id(0) } });
      while (i < N.length && N[i]!.val !== x) {
        r.f('rloop', m(`${N[i]!.val} ≠ ${x}`, `${N[i]!.val} ≠ ${x}`), { ptr: { prev: id(i - 1), cur: id(i) }, mark: { [N[i]!.id]: 'hot' } });
        i++;
        r.f('rstep', m('prev = cur, cur = cur->next', 'prev = cur, cur = cur->next'), { ptr: { prev: id(i - 1), cur: id(i) } });
      }
      r.f('rchk', m(i < N.length ? `Знайдено ${x}` : 'cur == NULL', i < N.length ? `Found ${x}` : 'cur == NULL'), { ptr: { prev: id(i - 1), cur: id(i) }, mark: i < N.length ? { [N[i]!.id]: 'bad' } : {} });
      if (i >= N.length) { r.f('rnone', m(`${x} не знайдено, список не змінився`, `${x} not found, the list is unchanged`), { ptr: { cur: null } }, { ok: false }); return { frames: r.frames, state: s, res: '0' }; }
      const victim = N[i]!.id;
      r.f('rfirst', m(i === 0 ? 'prev == NULL — видаляємо перший вузол' : 'prev ≠ NULL', i === 0 ? 'prev == NULL: removing the first node' : 'prev ≠ NULL'), { ptr: { prev: id(i - 1), cur: victim }, mark: { [victim]: 'bad' } });
      r.f(i === 0 ? 'rhead' : 'rlink', m(i === 0 ? 'head = cur->next' : 'prev->next = cur->next', i === 0 ? 'head = cur->next' : 'prev->next = cur->next'), { ptr: { prev: id(i - 1), cur: victim }, mark: { [victim]: 'bad' } });
      N.splice(i, 1);
      r.f('rfree', m(`Готово: ${x} видалено`, `Done: ${x} deleted`), { ptr: { prev: id(i - 1) } }, { ok: true });
      return { frames: r.frames, state: s, res: '1' };
    }
  }
}

// ---- binary search tree
function bstOp(s0: BstS, op: string, x: number): OpResult {
  const s = clone(s0), r = new Rec(s, cCode('bst').L);
  const T = s.n;
  const at = (id: number | null, extra: Record<number, Mark> = {}): Hl => ({ ptr: { root: id }, mark: id !== null ? { [id]: 'hot', ...extra } : extra });
  if (op === 'insert') {
    let res = '1';
    const ins = (id: number | null): number => {
      r.f('inull', m(id === null ? 'root == NULL — тут вставляємо' : `Порівнюємо ${x} з ${T[id]!.key}`, id === null ? 'root == NULL: insert here' : `Compare ${x} with ${T[id]!.key}`), at(id));
      if (id === null) {
        const nid = s.nextId++;
        T[nid] = { key: x, left: null, right: null };
        return nid;
      }
      const t = T[id]!;
      r.f('ilt', m(`${x} < ${t.key}?`, `${x} < ${t.key}?`), at(id));
      if (x < t.key) { r.f('igol', m('Ідемо ліворуч', 'Go left'), at(id)); t.left = ins(t.left); return id; }
      r.f('igt', m(`${x} > ${t.key}?`, `${x} > ${t.key}?`), at(id));
      if (x > t.key) { r.f('igor', m('Ідемо праворуч', 'Go right'), at(id)); t.right = ins(t.right); return id; }
      res = '0';
      r.f('iret', m(`${x} уже є в дереві — дублікати не вставляємо`, `${x} is already in the tree: no duplicates`), { ptr: { root: id }, mark: { [id]: 'ok' } }, { ok: false });
      return id;
    };
    const before = s.nextId;
    s.root = ins(s.root);
    if (s.nextId > before) r.f('inew', m(`Готово: ${x} вставлено`, `Done: ${x} inserted`), { mark: { [before]: 'new' } }, { ok: true });
    return { frames: r.frames, state: s, res };
  }
  if (op === 'search') {
    let id = s.root;
    while (id !== null && T[id]!.key !== x) {
      const t = T[id]!;
      r.f('sloop', m(`${t.key} ≠ ${x}`, `${t.key} ≠ ${x}`), at(id));
      r.f('slt', m(`${x} < ${t.key}?`, `${x} < ${t.key}?`), at(id));
      if (x < t.key) { id = t.left; r.f('sl', m('root = root->left', 'root = root->left'), at(id)); }
      else { id = t.right; r.f('sr', m('root = root->right', 'root = root->right'), at(id)); }
    }
    if (id !== null) r.f('sloop', m(`Знайдено ${x}`, `Found ${x}`), { ptr: { root: id }, mark: { [id]: 'ok' } });
    r.f('sret', id !== null ? m(`Готово: ${x} знайдено`, `Done: ${x} found`) : m(`${x} не знайдено: такого ключа в дереві немає`, `${x} not found: there is no such key in the tree`),
      id !== null ? { mark: { [id]: 'ok' } } : {}, { ok: id !== null });
    return { frames: r.frames, state: s, res: id !== null ? '1' : '0' };
  }
  if (op === 'remove') {
    let found = false;
    let succ: number | null = null;
    const del = (id: number | null, key: number, link: (v: number | null) => void): number | null => {
      r.f('dnull', m(id === null ? 'root == NULL' : `Порівнюємо ${key} з ${T[id]!.key}`, id === null ? 'root == NULL' : `Compare ${key} with ${T[id]!.key}`), at(id));
      if (id === null) { r.f('dnone', m(`${key} немає в дереві`, `${key} is not in the tree`), {}, { ok: false }); return null; }
      const t = T[id]!;
      r.f('dlt', m(`${key} < ${t.key}?`, `${key} < ${t.key}?`), at(id));
      if (key < t.key) { r.f('dgol', m('Ідемо ліворуч', 'Go left'), at(id)); t.left = del(t.left, key, (v) => { t.left = v; }); return id; }
      r.f('dgt', m(`${key} > ${t.key}?`, `${key} > ${t.key}?`), at(id));
      if (key > t.key) { r.f('dgor', m('Ідемо праворуч', 'Go right'), at(id)); t.right = del(t.right, key, (v) => { t.right = v; }); return id; }
      found = true;
      const kind = t.left === null && t.right === null ? 0 : t.left === null || t.right === null ? 1 : 2;
      const caseMsg = [m('Випадок 1: листок — просто видаляємо', 'Case 1: a leaf, just remove it'), m('Випадок 2: один нащадок — він заступає вузол', 'Case 2: one child replaces the node'), m('Випадок 3: два нащадки — шукаємо наступника (мінімум правого піддерева)', 'Case 3: two children, find the successor (minimum of the right subtree)')][kind]!;
      r.f('dnoleft', caseMsg, { ptr: { root: id }, mark: { [id]: 'bad' } });
      if (t.left === null) { const rr = t.right; delete T[id]; link(rr); r.f('dfreer', m(rr === null ? `Вузол ${key} звільнено (free); батько отримує NULL замість нього` : `Вузол ${key} звільнено (free); його місце займає правий нащадок`, rr === null ? `Node ${key} is freed; its parent gets NULL instead` : `Node ${key} is freed; its right child takes its place`), { ptr: { root: rr }, mark: rr !== null ? { [rr]: 'ok' } : {} }); return rr; }
      r.f('dnoright', t.right === null ? m('Лівий нащадок є, правого немає', 'Left child only') : m('Обидва нащадки є', 'Both children exist'), { ptr: { root: id }, mark: { [id]: 'bad' } });
      if (t.right === null) { const ll = t.left; delete T[id]; link(ll); r.f('dfreel', m(`Вузол ${key} звільнено (free); його місце займає лівий нащадок`, `Node ${key} is freed; its left child takes its place`), { ptr: { root: ll }, mark: { [ll]: 'ok' } }); return ll; }
      let sid = t.right;
      r.f('dsucc', m('s = root->right', 's = root->right'), { ptr: { root: id, s: sid }, mark: { [id]: 'bad', [sid]: 'hot' } });
      while (T[sid]!.left !== null) {
        r.f('dsloop', m('s->left ≠ NULL', 's->left ≠ NULL'), { ptr: { root: id, s: sid }, mark: { [id]: 'bad', [sid]: 'hot' } });
        sid = T[sid]!.left!;
        r.f('dsstep', m('s = s->left', 's = s->left'), { ptr: { root: id, s: sid }, mark: { [id]: 'bad', [sid]: 'hot' } });
      }
      r.f('dsloop', m(`Наступник: ${T[sid]!.key}`, `Successor: ${T[sid]!.key}`), { ptr: { root: id, s: sid }, mark: { [id]: 'bad', [sid]: 'ok' } });
      const sk = T[sid]!.key;
      if (succ === null) succ = sk;
      t.key = sk;
      r.f('dcopy', m(`root->key = ${sk}`, `root->key = ${sk}`), { ptr: { root: id, s: sid }, mark: { [id]: 'new', [sid]: 'bad' } });
      r.f('ddel', m(`Видаляємо ${sk} з правого піддерева`, `Delete ${sk} from the right subtree`), { ptr: { root: t.right }, mark: { [sid]: 'bad' } });
      t.right = del(t.right, sk, (v) => { t.right = v; });
      return id;
    };
    s.root = del(s.root, x, (v) => { s.root = v; });
    const repl = succ !== null ? Object.keys(T).map(Number).find((k) => T[k]!.key === succ) : undefined;
    r.f('dret', found
      ? (succ !== null ? m(`Готово: ${x} видалено, на його місці ${succ}`, `Done: ${x} deleted, ${succ} took its place`) : m(`Готово: ${x} видалено`, `Done: ${x} deleted`))
      : m(`${x} не знайдено, дерево не змінилося`, `${x} not found, the tree is unchanged`),
      repl !== undefined ? { mark: { [repl]: 'ok' } } : {}, { ok: found });
    return { frames: r.frames, state: s, res: found ? '1' : '0' };
  }
  // traversals
  const tag = op === 'inorder' ? 'vin' : op === 'preorder' ? 'vpre' : 'vpost';
  let out = '';
  const visit = (id: number) => { out += `${T[id]!.key} `; r.f(tag, m(`printf ${T[id]!.key}`, `printf ${T[id]!.key}`), { ptr: { t: id }, mark: { [id]: 'hot' } }, { out }); };
  const walk = (id: number | null) => {
    if (id === null) return;
    const t = T[id]!;
    if (op === 'preorder') visit(id);
    walk(t.left);
    if (op === 'inorder') visit(id);
    walk(t.right);
    if (op === 'postorder') visit(id);
  };
  walk(s.root);
  if (!r.frames.length) r.f(tag, m('Дерево порожнє', 'The tree is empty'), {}, { out: '' });
  r.frames[r.frames.length - 1]!.ok = true;
  return { frames: r.frames, state: s, res: out };
}

export function bstKeys(s: BstS, order: 'in' | 'pre' | 'post' = 'in'): number[] {
  const out: number[] = [];
  const w = (id: number | null) => {
    if (id === null) return;
    const t = s.n[id]!;
    if (order === 'pre') out.push(t.key);
    w(t.left);
    if (order === 'in') out.push(t.key);
    w(t.right);
    if (order === 'post') out.push(t.key);
  };
  w(s.root);
  return out;
}

// ---- binary min-heap
function heapOp(s0: HeapS, op: string, x: number): OpResult {
  const s = clone(s0), r = new Rec(s, cCode('heap').L);
  const a = s.data;
  const sw = (i: number, j: number) => { const t = a[i]!; a[i] = a[j]!; a[j] = t; };
  if (op === 'insert') {
    r.f('ichk', m(`size = ${a.length}, CAP = ${HEAP_CAP}`, `size = ${a.length}, CAP = ${HEAP_CAP}`), {});
    if (a.length === HEAP_CAP) { r.f('ifull', m('Купа заповнена', 'The heap is full'), {}, { ok: false }); return { frames: r.frames, state: s, res: '0' }; }
    let i = a.length;
    a.push(x);
    r.f('iset', m(`data[${i}] = ${x} — у кінець масиву`, `data[${i}] = ${x}, at the end of the array`), { ptr: { i }, mark: { [i]: 'new' } });
    for (;;) {
      if (i === 0) { r.f('icmp', m('i = 0 — дійшли до кореня', 'i = 0: reached the root'), { ptr: { i } }); break; }
      const p = (i - 1) >> 1;
      r.f('icmp', m(`Батько data[${p}] = ${a[p]} > ${a[i]}?`, `Parent data[${p}] = ${a[p]} > ${a[i]}?`), { ptr: { i, parent: p }, mark: { [i]: 'hot', [p]: 'hot' } });
      if (!(a[p]! > a[i]!)) break;
      sw(i, p);
      r.f('iswap', m(`Обмін data[${i}] ↔ data[${p}] (просіювання вгору)`, `Swap data[${i}] ↔ data[${p}] (sift up)`), { ptr: { i: p }, mark: { [p]: 'new', [i]: 'hot' } });
      i = p;
    }
    r.f('idone', m('Властивість купи відновлено', 'Heap property restored'), { mark: { [i]: 'ok' } }, { ok: true });
    return { frames: r.frames, state: s, res: '1' };
  }
  r.f('xchk', m(`size = ${a.length}`, `size = ${a.length}`), {});
  if (!a.length) { r.f('xempty', m('Купа порожня', 'The heap is empty'), {}, { ok: false }); return { frames: r.frames, state: s, res: 'E' }; }
  const min = a[0]!;
  r.f('xget', m(`Мінімум у корені: ${min}`, `Minimum is at the root: ${min}`), { mark: { 0: 'ok' } }, { out: String(min) });
  const lastV = a.pop()!;
  if (a.length) a[0] = lastV;
  r.f('xmove', m(a.length ? `Останній елемент ${lastV} переносимо в корінь` : 'Купа стала порожньою', a.length ? `Move the last element ${lastV} to the root` : 'The heap is now empty'), a.length ? { ptr: { i: 0 }, mark: { 0: 'new' } } : {}, { out: String(min) });
  let i = 0;
  const n = a.length;
  for (;;) {
    let mi = i;
    const l = 2 * i + 1, rr = 2 * i + 2;
    if (l < n) { r.f('xcl', m(`Лівий нащадок ${a[l]} < ${a[mi]}?`, `Left child ${a[l]} < ${a[mi]}?`), { ptr: { i, l }, mark: { [i]: 'hot', [l]: 'hot' } }, { out: String(min) }); if (a[l]! < a[mi]!) mi = l; }
    if (rr < n) { r.f('xcr', m(`Правий нащадок ${a[rr]} < ${a[mi]}?`, `Right child ${a[rr]} < ${a[mi]}?`), { ptr: { i, r: rr }, mark: { [mi]: 'hot', [rr]: 'hot' } }, { out: String(min) }); if (a[rr]! < a[mi]!) mi = rr; }
    if (mi === i) { if (n) r.f('xstop', m('Нащадки не менші — зупиняємось', 'No smaller child: stop'), { ptr: { i }, mark: { [i]: 'ok' } }, { out: String(min) }); break; }
    sw(i, mi);
    r.f('xswap', m(`Обмін data[${i}] ↔ data[${mi}] (просіювання вниз)`, `Swap data[${i}] ↔ data[${mi}] (sift down)`), { ptr: { i: mi }, mark: { [mi]: 'new', [i]: 'hot' } }, { out: String(min) });
    i = mi;
  }
  r.frames[r.frames.length - 1]!.ok = true;
  return { frames: r.frames, state: s, res: String(min) };
}

// ---- hash table with chaining
export const hashOf = (k: number, mm: number) => ((k % mm) + mm) % mm;

function hashOp(s0: HashS, op: string, x: number): OpResult {
  const s = clone(s0), r = new Rec(s, cCode('hash', s.m).L);
  const h = hashOf(x, s.m);
  const hMsg = m(`h(${x}) = ${x} mod ${s.m} = ${h}`, `h(${x}) = ${x} mod ${s.m} = ${h}`);
  const chain = s.table[h]!;
  const lookup = () => {
    r.f('hash', hMsg, { bucket: h });
    r.f('sstart', m(`cur = table[${h}]`, `cur = table[${h}]`), { bucket: h, ptr: { cur: chain[0]?.id ?? null } });
    let i = 0;
    while (i < chain.length && chain[i]!.key !== x) {
      r.f('sloop', m(`${chain[i]!.key} ≠ ${x}`, `${chain[i]!.key} ≠ ${x}`), { bucket: h, ptr: { cur: chain[i]!.id }, mark: { [chain[i]!.id]: 'hot' } });
      i++;
      r.f('sstep', m('cur = cur->next', 'cur = cur->next'), { bucket: h, ptr: { cur: chain[i]?.id ?? null } });
    }
    const f = i < chain.length;
    r.f('sret', f ? m(`Знайдено ${x} у ланцюжку ${h}`, `Found ${x} in chain ${h}`) : m(`${x} немає в таблиці`, `${x} is not in the table`),
      { bucket: h, ptr: { cur: f ? chain[i]!.id : null }, mark: f ? { [chain[i]!.id]: 'ok' } : {} });
    return f ? i : -1;
  };
  if (op === 'search') {
    const i = lookup();
    const lf = r.frames[r.frames.length - 1]!;
    lf.ok = i >= 0;
    lf.msg = i >= 0 ? m(`Готово: ${x} знайдено в ланцюжку ${h}`, `Done: ${x} found in chain ${h}`) : m(`${x} не знайдено`, `${x} not found`);
    return { frames: r.frames, state: s, res: i >= 0 ? '1' : '0' };
  }
  if (op === 'insert') {
    const i = lookup();
    r.f('idup', m(i >= 0 ? `${x} уже є` : `${x} ще немає — вставляємо`, i >= 0 ? `${x} is already there` : `${x} is new: insert`), { bucket: h });
    if (i >= 0) { r.f('iexists', m('Дублікати не вставляємо', 'No duplicates'), { bucket: h, mark: { [chain[i]!.id]: 'ok' } }, { ok: false }); return { frames: r.frames, state: s, res: '0' }; }
    r.f('ihash', hMsg, { bucket: h });
    const nid = s.nextId++;
    s.pending = { id: nid, key: x, bucket: h, linked: false };
    r.f('inew', m(`Новий вузол ${x}`, `New node ${x}`), { bucket: h, mark: { [nid]: 'new' } });
    s.pending.linked = true;
    r.f('ilink', m(`n->next = table[${h}]`, `n->next = table[${h}]`), { bucket: h, mark: { [nid]: 'new' } });
    chain.unshift({ id: nid, key: x });
    s.pending = null;
    r.f('ihead', m(`table[${h}] = n — вставка на початок ланцюжка`, `table[${h}] = n: insert at the head of the chain`), { bucket: h, mark: { [nid]: 'ok' } }, { ok: true });
    return { frames: r.frames, state: s, res: '1' };
  }
  // remove
  r.f('dhash', hMsg, { bucket: h });
  r.f('dstart', m(`prev = NULL, cur = table[${h}]`, `prev = NULL, cur = table[${h}]`), { bucket: h, ptr: { prev: null, cur: chain[0]?.id ?? null } });
  let i = 0;
  while (i < chain.length && chain[i]!.key !== x) {
    r.f('dloop', m(`${chain[i]!.key} ≠ ${x}`, `${chain[i]!.key} ≠ ${x}`), { bucket: h, ptr: { prev: chain[i - 1]?.id ?? null, cur: chain[i]!.id }, mark: { [chain[i]!.id]: 'hot' } });
    i++;
    r.f('dstep', m('prev = cur, cur = cur->next', 'prev = cur, cur = cur->next'), { bucket: h, ptr: { prev: chain[i - 1]?.id ?? null, cur: chain[i]?.id ?? null } });
  }
  r.f('dchk', m(i < chain.length ? `Знайдено ${x}` : 'cur == NULL', i < chain.length ? `Found ${x}` : 'cur == NULL'), { bucket: h, mark: i < chain.length ? { [chain[i]!.id]: 'bad' } : {} });
  if (i >= chain.length) { r.f('dnone', m(`${x} не знайдено, таблиця не змінилася`, `${x} not found, the table is unchanged`), { bucket: h }, { ok: false }); return { frames: r.frames, state: s, res: '0' }; }
  const victim = chain[i]!.id;
  r.f('dfirst', m(i === 0 ? 'Вузол перший у ланцюжку' : 'Вузол не перший', i === 0 ? 'The node is first in the chain' : 'The node is not first'), { bucket: h, mark: { [victim]: 'bad' } });
  r.f(i === 0 ? 'dhead' : 'dlink', m(i === 0 ? `table[${h}] = cur->next` : 'prev->next = cur->next', i === 0 ? `table[${h}] = cur->next` : 'prev->next = cur->next'), { bucket: h, mark: { [victim]: 'bad' } });
  chain.splice(i, 1);
  r.f('dfree', m(`Готово: ${x} видалено`, `Done: ${x} deleted`), { bucket: h }, { ok: true });
  return { frames: r.frames, state: s, res: '1' };
}

export const hashCount = (s: HashS) => s.table.reduce((n, c) => n + c.length, 0);

/** Run one operation; `state` is not modified. */
export function apply(id: StructId, state: State, op: string, x = 0, y = 0): OpResult {
  switch (id) {
    case 'stack': return stackOp(state as StackS, op, x);
    case 'queue': return queueOp(state as QueueS, op, x);
    case 'list': return listOp(state as ListS, op, x, y);
    case 'bst': return bstOp(state as BstS, op, x);
    case 'heap': return heapOp(state as HeapS, op, x);
    case 'hash': return hashOp(state as HashS, op, x);
  }
}

/** Text dump in the same format as the C test drivers print. */
export function dump(id: StructId, st: State): string {
  switch (id) {
    case 'stack': { const s = st as StackS; return s.data.slice(0, s.top + 1).join(' '); }
    case 'queue': return queueItems(st as QueueS).join(' ');
    case 'list': return (st as ListS).nodes.map((n) => n.val).join(' ');
    case 'bst': return bstKeys(st as BstS, 'pre').map((k) => `${k} `).join('');
    case 'heap': return (st as HeapS).data.join(' ');
    case 'hash': return (st as HashS).table.map((c, i) => `${i}:${c.map((n) => n.key).join(',')}`).join(';');
  }
}

// ---------------------------------------------------------------- tree layout

export interface Pos { x: number; y: number }
/** In-order rank as x, depth as y: no two nodes share an x, so nodes never overlap. */
export function layoutTree(root: number | null, kids: (id: number) => [number | null, number | null]): Map<number, Pos> {
  const pos = new Map<number, Pos>();
  let x = 0;
  const w = (id: number | null, d: number) => {
    if (id === null) return;
    const [l, r] = kids(id);
    w(l, d + 1);
    pos.set(id, { x: x++, y: d });
    w(r, d + 1);
  };
  w(root, 0);
  return pos;
}
export const bstLayout = (s: BstS) => layoutTree(s.root, (id) => [s.n[id]!.left, s.n[id]!.right]);
export const heapLayout = (n: number) => layoutTree(n ? 0 : null, (i) => [2 * i + 1 < n ? 2 * i + 1 : null, 2 * i + 2 < n ? 2 * i + 2 : null]);
