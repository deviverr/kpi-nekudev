// Round logic for the drill: pick N questions, repeat wrong answers at the end of the round.
export type Rng = () => number;

export function shuffle<T>(arr: readonly T[], rng: Rng = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export interface Round {
  /** ids still to be asked, in order; repeats are appended at the end */
  queue: string[];
  /** first-attempt result per id */
  first: Record<string, boolean>;
  /** how many times each id was re-queued */
  repeats: Record<string, number>;
  total: number;
}

export const MAX_REPEATS = 2;

export function newRound(ids: readonly string[], n: number, rng: Rng = Math.random): Round {
  const picked = shuffle(ids, rng).slice(0, n);
  return { queue: picked, first: {}, repeats: {}, total: picked.length };
}

/** Record an answer for the current (front) question and advance. Returns the new round. */
export function answer(r: Round, correct: boolean): Round {
  const [id, ...rest] = r.queue;
  if (id === undefined) return r;
  const first = id in r.first ? r.first : { ...r.first, [id]: correct };
  const repeats = { ...r.repeats };
  const queue = rest;
  if (!correct && (repeats[id] ?? 0) < MAX_REPEATS) {
    repeats[id] = (repeats[id] ?? 0) + 1;
    queue.push(id);
  }
  return { ...r, queue, first, repeats };
}

export const current = (r: Round) => r.queue[0];
export const done = (r: Round) => r.queue.length === 0;
/** number of questions answered correctly on the first attempt */
export const score = (r: Round) => Object.values(r.first).filter(Boolean).length;
/** true when the front question is a repeat */
export const isRepeat = (r: Round) => { const id = r.queue[0]; return id !== undefined && id in r.first; };
