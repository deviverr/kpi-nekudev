// Pure quiz logic shared by the lesson player and the tests hub: answer checking, Leitner stats, question selection.
import type { QStat } from '../xp';
import { INTERVAL_DAYS, BOXES } from '../../tools/cards/leitner';
import type { Lang } from '../../data/subjects';

const DAY = 86_400_000;
type L = Record<Lang, string>;
type LA = Record<Lang, string[]>;

export type QuizCard =
  | { t: 'choice'; id: string; q: L; options: LA; answer: number; why: L }
  | { t: 'gap'; id: string; q: L; answers: LA; why: L }
  | { t: 'order'; id: string; q: L; items: LA; why: L };

/** One bank question: `id` is the global question id "<subject>/<slug>#<card id>". */
export interface BankQ { id: string; lesson: string; subject: string; card: QuizCard }
export interface BankLesson { key: string; subject: string; slug: string; title: L; order: number; href: L }
/** Shape of /lesson-bank.json. */
export interface Bank { v: 1; lessons: BankLesson[]; questions: BankQ[] }

export const qid = (lessonKey: string, cardId: string) => `${lessonKey}#${cardId}`;

/** Normalise a typed answer: trim, collapse spaces, lower case, unify apostrophes (’ ʼ ' ` ′) and dashes. */
export const normAnswer = (s: string) =>
  s.normalize('NFC').replace(/[’ʼ`′‘']/g, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();

/** Value of a typed number: "−3", "10 000", "0,5" and "1 / 24" are understood; null for anything else (also for "3.0", which is not how an integer is written). */
export function numericAnswer(s: string): number | null {
  const t = s.replace(/\u2212/g, '-').replace(/\s*\/\s*/, '/').replace(/^-\s+/, '-').trim();
  if (/^-?\d+$/.test(t) || /^-?\d{1,3}(\s\d{3})+$/.test(t)) return Number(t.replace(/\s/g, ''));
  const m = t.match(/^(-?\d+)\/(\d+)$/);
  const v = m ? Number(m[1]) / Number(m[2]) : /^-?\d+[.,]\d+$/.test(t) ? Number(t.replace(',', '.')) : NaN;
  return Number.isFinite(v) && !Number.isInteger(v) ? v : null;
}

export const checkGap = (answers: readonly string[], given: string) => {
  const g = normAnswer(given);
  if (!g) return false;
  const n = numericAnswer(g);
  return answers.some((a) => normAnswer(a) === g || (n !== null && numericAnswer(normAnswer(a)) === n));
};

/** order: `given` is a list of indices into the correct `items`; identical texts are interchangeable. */
export const checkOrder = (items: readonly string[], given: readonly number[]) =>
  given.length === items.length && given.every((i, k) => items[i] === items[k]);

export function shuffle<T>(arr: readonly T[], rng: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}

/** Shuffle indices 0..n-1 so the result is not the identity (when n > 1 and items differ). */
export function shuffleOrder(items: readonly string[], rng: () => number = Math.random): number[] {
  const idx = items.map((_, i) => i);
  if (new Set(items).size < 2) return idx;
  for (let t = 0; t < 20; t++) {
    const s = shuffle(idx, rng);
    if (!checkOrder(items, s)) return s;
  }
  return [...idx.slice(1), idx[0]!];
}

/** Update a question's stats after an answer (Leitner: right → next box, wrong → box 1; a wrong answer needs 2 right ones to clear). */
export function gradeStat(prev: QStat | undefined, correct: boolean, now: number): QStat {
  const s: QStat = prev ? { ...prev } : { right: 0, wrong: 0, lastSeen: 0, box: 1 };
  s.lastSeen = now;
  if (correct) {
    s.right++;
    s.box = Math.min(BOXES, s.box + 1);
    if (s.fix) s.fix--;
    if (!s.fix) delete s.fix;
  } else {
    s.wrong++;
    s.box = 1;
    s.fix = 2;
  }
  return s;
}

/** When a seen question is due again: lastSeen + interval of its box (box 1 → due immediately). */
export const dueAt = (s: QStat) => s.lastSeen + INTERVAL_DAYS[Math.max(1, Math.min(BOXES, s.box)) - 1]! * DAY;

/** Daily review: up to `max` seen questions that are due, lowest box first, then the longest overdue. */
export function dueQuestions(bank: readonly BankQ[], stats: Record<string, QStat>, now: number, max = 15): BankQ[] {
  return bank
    .filter((q) => stats[q.id] && dueAt(stats[q.id]!) <= now)
    .sort((a, b) => stats[a.id]!.box - stats[b.id]!.box || dueAt(stats[a.id]!) - dueAt(stats[b.id]!) || a.id.localeCompare(b.id))
    .slice(0, max);
}

export const dueCount = (bank: readonly BankQ[], stats: Record<string, QStat>, now: number) =>
  bank.filter((q) => stats[q.id] && dueAt(stats[q.id]!) <= now).length;

/** Mistakes practice: questions answered wrong and not yet answered right twice since, most recent first. */
export function mistakeQuestions(bank: readonly BankQ[], stats: Record<string, QStat>, max = 20): BankQ[] {
  return bank.filter((q) => (stats[q.id]?.fix ?? 0) > 0).sort((a, b) => stats[b.id]!.lastSeen - stats[a.id]!.lastSeen).slice(0, max);
}

/** Topic quiz: 5–10 questions of one lesson (all of them when it has fewer than 5). */
export function topicQuiz(bank: readonly BankQ[], lessonKey: string, rng: () => number = Math.random, max = 10): BankQ[] {
  return shuffle(bank.filter((q) => q.lesson === lessonKey), rng).slice(0, max);
}

/** Subject exam: 20–30 random questions across a subject (all of them when it has fewer than 20). */
export function subjectExam(bank: readonly BankQ[], subject: string, rng: () => number = Math.random): BankQ[] {
  const all = bank.filter((q) => q.subject === subject);
  const n = Math.min(all.length, 20 + Math.floor(rng() * 11));
  return shuffle(all, rng).slice(0, n);
}

export const EXAM_SECONDS_PER_Q = 30;
export const score = (right: number, total: number) => (total ? Math.round((right / total) * 100) : 0);

/** Lesson score: share of check cards answered correctly on the first try (0..100). */
export function lessonScore(firstTry: Record<string, boolean>, checkIds: readonly string[]) {
  return score(checkIds.filter((id) => firstTry[id]).length, checkIds.length);
}

/**
 * State of a lesson that was left halfway at `step` (page reloaded, or continued on another device), read back from the
 * answer stats: which questions were right on the first try, and the steps whose mistake still has to come back at the end.
 */
export function resumeState(steps: readonly { t: string; id?: string }[], lessonKey: string, step: number, stats: Record<string, QStat>, solved: Record<string, unknown>) {
  const firstTry: Record<string, boolean> = {};
  const redo: number[] = [];
  steps.slice(0, step + 1).forEach((c, i) => {
    if (!c.id) return;
    const id = qid(lessonKey, c.id);
    if (c.t === 'code') { if (i < step) firstTry[c.id] = id in solved; return; }
    const s = stats[id];
    if (!s) return;
    firstTry[c.id] = s.wrong === 0;
    if (i < step && s.fix === 2) redo.push(i);
  });
  return { firstTry, redo };
}

/** subject → lesson keys in course order (for the "whole subject" achievement). */
export function catalogOf(bank: Pick<Bank, 'lessons'>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const l of [...bank.lessons].sort((a, b) => a.order - b.order)) (out[l.subject] ??= []).push(l.key);
  return out;
}
