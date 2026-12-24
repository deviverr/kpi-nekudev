import { emptyProgress, sanitize, merge, shiftTimes, computeXp, touchStreak, XP, stageOf, addDayXp, xpToday, cleanCatName, GOALS, MAX_FORMULAS, MAX_CODE, stamp, type Progress } from './xp';
import { newAchievements, type AchCtx } from './lesson/achievements';
import { newItems } from './lesson/cat-items';
import { gradeStat } from './lesson/quiz';

const KEY = 'kpi-progress';
let cache: Progress | null = null;
/** The stored text `cache` was read from or written as: when another tab saves, the texts differ and we read again. */
let cacheRaw: string | null = null;
const stored = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
let ctx: AchCtx = {};

const SKEW = 'kpi-skew';
/** How far this device's clock was from the server's at the last sync (ms); null when it was right or never synced. */
export const clockSkew = (): number | null => { try { return Number(localStorage.getItem(SKEW)) || null; } catch { return null; } };
export const setClockSkew = (ms: number | null) => { try { if (ms) localStorage.setItem(SKEW, String(ms)); else localStorage.removeItem(SKEW); } catch { /* storage blocked */ } };

/** Lesson catalog (subject → lesson keys) used by the "whole subject" achievement. */
export function setCatalog(catalog: Record<string, string[]>) { ctx = { catalog }; }

/** Text of the stored progress; changes whenever any tab saves. */
export const snapshot = () => stored();

export function load(): Progress {
  const raw = stored();
  if (cache && raw === cacheRaw) return cache;
  try { cache = sanitize(JSON.parse(raw || 'null'), Date.now(), clockSkew() !== null); } catch { cache = emptyProgress(); }
  cacheRaw = raw;
  return cache;
}

/**
 * Persist and broadcast. Event detail: { reason, p, levelUp, gained (XP this save), achievements (new ids),
 * items (new cat item ids), goalReached (today's goal just reached), ...extra }.
 */
export function save(p: Progress, reason: string, extra?: Record<string, unknown>) {
  const prevXp = p === cache ? p.xp : (cache?.xp ?? 0);
  const before = stageOf(prevXp);
  const now = new Date();
  const todayBefore = xpToday(p, now);
  if (reason !== 'sync') p.updated = stamp(p.updated);
  p.xp = computeXp(p);
  const gained = reason === 'sync' ? 0 : Math.max(0, p.xp - prevXp);
  addDayXp(p, now, gained);
  const achievements = newAchievements(p, ctx);
  for (const id of achievements) p.ach[id] = now.getTime();
  const items = newItems(p);
  p.catItems.owned.push(...items);
  const goalReached = gained > 0 && todayBefore < p.goal && xpToday(p, now) >= p.goal;
  cache = p;
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage full or blocked: keep the copy in memory */ }
  cacheRaw = stored();
  window.dispatchEvent(new CustomEvent('kpi:progress', { detail: { reason, p, levelUp: stageOf(p.xp) > before, gained, achievements, items, goalReached, ...extra } }));
}

function streak(p: Progress) {
  const gain = touchStreak(p, new Date());
  if (gain) p.xp_extra = (p.xp_extra ?? 0) + gain;
}

export function markRead(key: string) {
  const p = load();
  if (p.read[key]) return;
  p.read[key] = Date.now();
  streak(p);
  save(p, 'read');
}

export function markSolved(id: string) {
  const p = load();
  const first = !p.solved[id];
  if (first) p.solved[id] = Date.now();
  streak(p);
  save(p, 'solved', { first });
}

export function markFailed() {
  window.dispatchEvent(new CustomEvent('kpi:progress', { detail: { reason: 'failed', p: load() } }));
}

export function toolUsed() {
  const p = load();
  p.xp_extra = Math.min((p.xp_extra ?? 0) + XP.toolUse, 100000);
  streak(p);
  save(p, 'tool');
}

/** Returns false (nothing saved) when the program is too long to keep. */
export function saveCode(id: string, src: string): boolean {
  if (src.length >= MAX_CODE) return false;
  const p = load();
  p.code[id] = src;
  p.codeAt[id] = stamp(p.codeAt[id]);
  save(p, 'code');
  return true;
}

/**
 * Add what the account has to the local progress. Changes made while the request was running are kept.
 * `shift`: the device clock was corrected by this much since the last sync, so the local times move with it.
 */
export function mergeIn(server: Progress, shift = 0) {
  const local = shift ? shiftTimes(structuredClone(load()), shift, Date.now()) : load();
  save(merge(local, server), 'sync');
}

/** Put another progress in place of the local one (a different account signed in, or the user signed out). */
export function replace(p: Progress) {
  save(p, 'sync');
}

/** Save or delete a formula; the time lets a deletion survive the next sync. */
export function setFormula(f: string, keep: boolean) {
  const p = load();
  const rest = p.formulas.filter((x) => x !== f);
  p.formulas = keep ? [f, ...rest].slice(0, MAX_FORMULAS) : rest;
  p.formAt[f] = (keep ? 1 : -1) * stamp(p.formAt[f]);
  save(p, 'formula');
}

/**
 * Record an answer to a check card (question id "<subject>/<slug>#<id>").
 * mode 'review' counts toward stats.reviews; silent (exam) dispatches reason 'answer' so the cat does not give answers away.
 */
export function answerQuestion(qid: string, correct: boolean, opts: { review?: boolean; silent?: boolean } = {}) {
  const p = load();
  p.q[qid] = gradeStat(p.q[qid], correct, Date.now());
  if (opts.review) p.stats.reviews++;
  streak(p);
  save(p, opts.silent ? 'answer' : correct ? 'solved' : 'failed', { qid, correct });
}

/** Remember where the learner is in a lesson (index of the furthest original step reached). */
export function setLessonStep(key: string, step: number) {
  const p = load();
  const l = p.lessons[key] ?? { done: false, step: 0, bestScore: 0 };
  if (l.step === step && p.lessons[key]) return;
  p.lessons[key] = { ...l, step, at: Date.now() };
  save(p, 'lesson-step');
}

export function finishLesson(key: string, score: number) {
  const p = load();
  const l = p.lessons[key] ?? { done: false, step: 0, bestScore: 0 };
  p.lessons[key] = { done: true, step: 0, bestScore: Math.max(l.bestScore, Math.round(score)), at: Date.now() };
  streak(p);
  save(p, 'lesson', { key, score });
}

/** Restart a lesson from the first card (keeps done/bestScore). */
export function restartLesson(key: string) { setLessonStep(key, 0); }

export function recordExam(score: number) {
  const p = load();
  p.stats.exam = Math.max(p.stats.exam, Math.round(score));
  save(p, 'exam', { score });
}

export function noHintSolve() {
  const p = load();
  p.stats.noHint++;
  save(p, 'no-hint');
}

export function setGoal(goal: number) {
  if (!(GOALS as readonly number[]).includes(goal)) return;
  const p = load();
  p.goal = goal;
  p.setAt = stamp(p.setAt);
  save(p, 'goal');
}

/** Returns false when the name is invalid (empty or longer than 24 characters). */
export function setCatName(name: string): boolean {
  const n = cleanCatName(name);
  if (!n) return false;
  const p = load();
  p.catName = n;
  p.setAt = stamp(p.setAt);
  save(p, 'cat');
  return true;
}

export function wearItem(id: string | null) {
  const p = load();
  if (id !== null && !p.catItems.owned.includes(id)) return;
  p.catItems.worn = id;
  p.setAt = stamp(p.setAt);
  save(p, 'cat');
}
