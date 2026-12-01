// Light spaced repetition: Leitner boxes 1–5 and a multiple-choice quiz generator. Pure, no DOM.
export const STORAGE_KEY = 'kpi-cards';
export const BOXES = 5;
/** days until a card in box b (1-based) is due again */
export const INTERVAL_DAYS = [0, 1, 3, 7, 14] as const;
const DAY = 86_400_000;

export interface CardState { b: number; d: number } // box 1..5, due timestamp (ms)
export type DeckState = Record<string, CardState>;
export interface Store { v: 1; decks: Record<string, DeckState> }

export const emptyStore = (): Store => ({ v: 1, decks: {} });

export function sanitizeStore(x: unknown): Store {
  const s = emptyStore();
  if (!x || typeof x !== 'object') return s;
  const decks = (x as { decks?: unknown }).decks;
  if (!decks || typeof decks !== 'object') return s;
  for (const [deck, cards] of Object.entries(decks as Record<string, unknown>)) {
    if (!cards || typeof cards !== 'object') continue;
    const out: DeckState = {};
    for (const [id, st] of Object.entries(cards as Record<string, unknown>)) {
      const b = Number((st as CardState)?.b), d = Number((st as CardState)?.d);
      if (Number.isInteger(b) && b >= 1 && b <= BOXES && Number.isFinite(d)) out[id] = { b, d };
    }
    s.decks[deck] = out;
  }
  return s;
}

export const boxOf = (st: DeckState, id: string) => st[id]?.b ?? 1;

/** «знаю» moves the card one box up (max 5); «не знаю» sends it back to box 1, due now. */
export function grade(prev: CardState | undefined, known: boolean, now: number): CardState {
  if (!known) return { b: 1, d: now };
  const b = Math.min(BOXES, (prev?.b ?? 1) + 1);
  return { b, d: now + INTERVAL_DAYS[b - 1]! * DAY };
}

export const isDue = (st: DeckState, id: string, now: number) => (st[id]?.d ?? 0) <= now;

/**
 * Next card to show: among due cards, the lowest box first, then the earliest due, then deck order.
 * `avoid` (the card just shown) is skipped when another due card exists.
 * Returns null when nothing is due.
 */
export function pickNext(ids: readonly string[], st: DeckState, now: number, avoid?: string): string | null {
  const due = ids.map((id, i) => ({ id, i, b: boxOf(st, id), d: st[id]?.d ?? 0 })).filter((c) => c.d <= now);
  if (!due.length) return null;
  due.sort((a, b) => a.b - b.b || a.d - b.d || a.i - b.i);
  const first = due.find((c) => c.id !== avoid) ?? due[0]!;
  return first.id;
}

export function boxCounts(ids: readonly string[], st: DeckState): number[] {
  const c = Array(BOXES).fill(0) as number[];
  for (const id of ids) c[boxOf(st, id) - 1]!++;
  return c;
}

export const dueCount = (ids: readonly string[], st: DeckState, now: number) => ids.filter((id) => isDue(st, id, now)).length;

/**
 * Deck summary without jargon: new (never answered, due immediately), due today (answered before and due now),
 * learned (answered and not due yet). new + due + learned = ids.length.
 */
export function deckStats(ids: readonly string[], st: DeckState, now: number): { fresh: number; due: number; learned: number } {
  let fresh = 0, due = 0, learned = 0;
  for (const id of ids) {
    const s = st[id];
    if (!s) fresh++;
    else if (s.d <= now) due++;
    else learned++;
  }
  return { fresh, due, learned };
}

export interface QuizQ { id: string; question: string; options: string[]; answer: number }
export interface QuizCard { id: string; q: string; a: string; topic?: string; source?: string }

/** Topic of a card: explicit `topic`, else the id prefix before the first «-» (aid-cpr-rate → aid). */
export const topicOf = (c: QuizCard) => c.topic ?? c.id.split('-')[0]!;

/**
 * How plausible `o`'s answer is as a distractor for `c` (higher = better):
 * same topic +4, same source +3, similar length up to +2, both or neither containing digits +1.
 */
export function distractorScore(c: QuizCard, o: QuizCard): number {
  let s = 0;
  if (topicOf(c) === topicOf(o)) s += 4;
  if (c.source && c.source === o.source) s += 3;
  const la = c.a.length, lb = o.a.length;
  s += 2 * (Math.min(la, lb) / Math.max(la, lb, 1));
  if (/\d/.test(c.a) === /\d/.test(o.a)) s += 1;
  return s;
}

/**
 * Multiple-choice questions: the right answer plus up to 3 distinct distractors taken from other cards' answers,
 * the most plausible ones first (same topic/source, similar length and type); ties are broken randomly.
 */
export function makeQuiz(cards: readonly QuizCard[], n: number, rng: () => number = Math.random): QuizQ[] {
  const shuffle = <T,>(arr: readonly T[]) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
    return a;
  };
  return shuffle(cards).slice(0, n).map((c) => {
    const seen = new Set<string>([c.a]);
    const ranked = cards
      .filter((o) => o.id !== c.id)
      .map((o) => ({ a: o.a, s: distractorScore(c, o) + rng() * 0.5 }))
      .sort((x, y) => y.s - x.s);
    const picks: string[] = [];
    for (const r of ranked) {
      if (picks.length === 3) break;
      if (seen.has(r.a)) continue;
      seen.add(r.a); picks.push(r.a);
    }
    const opts = shuffle([c.a, ...picks]);
    return { id: c.id, question: c.q, options: opts, answer: opts.indexOf(c.a) };
  });
}
