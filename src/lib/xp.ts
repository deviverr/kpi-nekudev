/** Pure XP / level / streak rules. Kept free of DOM so it can be unit-tested and reused by the API (same merge/sanitize). */
export const XP = { read: 10, solve: 30, toolUse: 2, streakDay: 5, lesson: 20, check: 2, review: 2 } as const;
export const STAGES = [0, 60, 250, 700, 1600] as const;
/** Daily XP goal choices (XP per UTC day). */
export const GOALS = [10, 20, 50, 100] as const;
export const DEFAULT_GOAL = 20;
export const DEFAULT_CAT = 'cwat';
export const MAX_FREEZES = 2;
/** How many days of XP history are kept. */
export const HISTORY_DAYS = 60;
/** Limits that keep a synced progress object well under the API's request size. */
export const MAX_CODE_TOTAL = 250_000;
export const MAX_FORMULAS = 200;
/** Longest program that is saved. */
export const MAX_CODE = 20_000;
const DAY = 86_400_000;

export function stageOf(xp: number): number {
  let s = 0;
  for (let i = 0; i < STAGES.length; i++) if (xp >= STAGES[i]!) s = i;
  return s;
}

/** 0..1 progress toward the next stage (1 at max stage). */
export function stageProgress(xp: number): number {
  const s = stageOf(xp);
  if (s === STAGES.length - 1) return 1;
  const a = STAGES[s]!, b = STAGES[s + 1]!;
  return (xp - a) / (b - a);
}

/** Per-question stats (global question id "<subject>/<slug>#<id>"). box: Leitner box 1..5; fix: right answers still needed to clear a mistake (0..2). */
export interface QStat { right: number; wrong: number; lastSeen: number; box: number; fix?: number }
/** Lesson state per "<subject>/<slug>". bestScore: 0..100 (first-try share of checks). */
export interface LessonState { done: boolean; step: number; bestScore: number; /** last time the lesson was touched (ms) */ at?: number }
export interface Stats {
  /** answers given in Daily review */
  reviews: number;
  /** code cards solved without opening a hint */
  noHint: number;
  /** best subject exam score, 0..100 */
  exam: number;
}

export interface Progress {
  v: 1;
  xp: number;
  read: Record<string, number>;
  solved: Record<string, number>;
  code: Record<string, string>;
  /** when each code entry was last edited (ms); missing in data saved before this field existed */
  codeAt: Record<string, number>;
  formulas: string[];
  /** formula → time it was saved (positive) or deleted (negative), so a deletion survives a merge */
  formAt: Record<string, number>;
  streak: { last: string; days: number; freezes?: number; best?: number };
  /** XP from streaks and tool use (not derivable from facts). */
  xp_extra?: number;
  q: Record<string, QStat>;
  lessons: Record<string, LessonState>;
  goal: number;
  /** XP earned per UTC day ("YYYY-MM-DD"), last HISTORY_DAYS days. */
  days: Record<string, number>;
  /** unlocked achievements: id → timestamp */
  ach: Record<string, number>;
  stats: Stats;
  catName: string;
  catItems: { owned: string[]; worn: string | null };
  /** when the goal, the kitten's name or its item was last changed by the user (ms) */
  setAt: number;
  updated: number;
}

export const emptyProgress = (): Progress => ({
  v: 1, xp: 0, read: {}, solved: {}, code: {}, codeAt: {}, formulas: [], formAt: {}, streak: { last: '', days: 0 }, updated: 0,
  q: {}, lessons: {}, goal: DEFAULT_GOAL, days: {}, ach: {}, stats: { reviews: 0, noHint: 0, exam: 0 },
  catName: DEFAULT_CAT, catItems: { owned: [], worn: null }, setAt: 0,
});

/** UTC day key. All streak/goal logic uses UTC days so devices in different time zones agree. */
export const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const dayNum = (k: string) => Math.round(Date.parse(`${k}T00:00:00Z`) / DAY);
/** Whole UTC days from day key a to day key b (b later → positive). NaN for invalid keys. */
export const daysBetween = (a: string, b: string) => dayNum(b) - dayNum(a);

/**
 * Register activity today; returns XP gained from the streak.
 * A missed day is covered by a freeze token when one is available (the streak survives but frozen days do not add to it).
 * Every 7th streak day earns a freeze (max MAX_FREEZES).
 */
export function touchStreak(p: Progress, now: Date): number {
  const today = dayKey(now);
  const s = p.streak;
  if (s.last === today) return 0;
  let freezes = s.freezes ?? 0;
  const gap = s.last ? daysBetween(s.last, today) : NaN;
  if (gap === 1) s.days += 1;
  else if (gap > 1 && gap - 1 <= freezes) { freezes -= gap - 1; s.days += 1; }
  else s.days = 1;
  if (s.days % 7 === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
  s.freezes = freezes;
  s.best = Math.max(s.best ?? 0, s.days);
  s.last = today;
  return XP.streakDay;
}

/** Streak to display now: 0 if it is already broken (missed days not covered by freezes). */
export function currentStreak(p: Progress, now: Date): number {
  const s = p.streak;
  if (!s.last) return 0;
  const gap = daysBetween(s.last, dayKey(now));
  if (gap <= 1) return s.days;
  return gap - 1 <= (s.freezes ?? 0) ? s.days : 0;
}

export const xpToday = (p: Progress, now: Date) => p.days[dayKey(now)] ?? 0;

/** Add XP to a day's history and drop days older than HISTORY_DAYS. */
export function addDayXp(p: Progress, now: Date, gained: number) {
  if (gained <= 0) return;
  const k = dayKey(now);
  p.days[k] = (p.days[k] ?? 0) + gained;
  p.days = pruneDays(p.days);
}

function pruneDays(d: Record<string, number>): Record<string, number> {
  const keys = Object.keys(d).sort().reverse().slice(0, HISTORY_DAYS);
  const out: Record<string, number> = {};
  for (const k of keys.sort()) out[k] = d[k]!;
  return out;
}

/** XP is recomputed from facts so a merge can never double count. */
export function computeXp(p: Progress): number {
  const lessonsDone = Object.values(p.lessons ?? {}).filter((l) => l.done).length;
  const checks = Object.values(p.q ?? {}).filter((s) => s.right > 0).length;
  return Object.keys(p.read).length * XP.read + Object.keys(p.solved).length * XP.solve + (p.xp_extra ?? 0)
    + lessonsDone * XP.lesson + checks * XP.check + (p.stats?.reviews ?? 0) * XP.review;
}

const minMerge = (a: Record<string, number>, b: Record<string, number>) => {
  const out: Record<string, number> = { ...b, ...a };
  for (const k of Object.keys(b)) out[k] = Math.min(a[k] ?? Infinity, b[k]!);
  return out;
};

/** Merge two progress objects (local into account). Union of facts, newer code/settings win. merge(a, b) never drops a key from either side. */
export function merge(a: Progress, b: Progress): Progress {
  const out = emptyProgress();
  out.read = minMerge(a.read, b.read);
  out.solved = minMerge(a.solved, b.solved);
  const newer = a.updated >= b.updated ? a : b, older = newer === a ? b : a;
  for (const k of new Set([...Object.keys(newer.code), ...Object.keys(older.code)])) {
    const inBoth = k in newer.code && k in older.code;
    const src = inBoth ? ((older.codeAt[k] ?? 0) > (newer.codeAt[k] ?? 0) ? older : newer) : k in newer.code ? newer : older;
    out.code[k] = src.code[k]!;
    if (src.codeAt[k]) out.codeAt[k] = src.codeAt[k]!;
  }
  pruneCode(out);
  out.formAt = { ...older.formAt };
  for (const [f, at] of Object.entries(newer.formAt)) if (Math.abs(at) >= Math.abs(out.formAt[f] ?? 0)) out.formAt[f] = at;
  out.formulas = [...new Set([...newer.formulas, ...older.formulas])].filter((f) => (out.formAt[f] ?? 0) >= 0).slice(0, MAX_FORMULAS);
  out.formAt = pruneFormAt(out.formAt);
  const sa = a.streak, sb = b.streak;
  const ps = sa.last > sb.last || (sa.last === sb.last && sa.days >= sb.days) ? sa : sb;
  out.streak = { ...ps, best: Math.max(sa.best ?? sa.days, sb.best ?? sb.days) };
  if (ps.freezes === undefined) delete out.streak.freezes;
  out.xp_extra = Math.max(a.xp_extra ?? 0, b.xp_extra ?? 0);
  // questions: counters take the max, box/lastSeen/fix come from the most recent answer
  out.q = { ...b.q, ...a.q };
  for (const k of Object.keys(b.q)) {
    const x = a.q[k], y = b.q[k]!;
    if (!x) continue;
    const r = x.lastSeen >= y.lastSeen ? x : y;
    out.q[k] = { ...r, right: Math.max(x.right, y.right), wrong: Math.max(x.wrong, y.wrong) };
  }
  out.lessons = {};
  for (const k of new Set([...Object.keys(a.lessons), ...Object.keys(b.lessons)])) {
    const n = newer.lessons[k], o = older.lessons[k];
    const later = n && o && (o.at ?? 0) > (n.at ?? 0) ? o : n ?? o!;
    const x = later, y = later === n ? o ?? n : n ?? o!;
    out.lessons[k] = { done: x.done || y.done, step: x.step, bestScore: Math.max(x.bestScore, y.bestScore) };
    const at = Math.max(x.at ?? 0, y.at ?? 0);
    if (at) out.lessons[k]!.at = at;
  }
  // Settings come from the side where the user changed them last; untouched defaults never replace a choice.
  const untouched = !newer.setAt && newer.goal === DEFAULT_GOAL && newer.catName === DEFAULT_CAT && !newer.catItems.worn;
  const set = older.setAt > newer.setAt || (older.setAt === newer.setAt && untouched) ? older : newer;
  out.setAt = set.setAt;
  out.goal = set.goal;
  out.days = {};
  for (const k of new Set([...Object.keys(a.days), ...Object.keys(b.days)])) out.days[k] = Math.max(a.days[k] ?? 0, b.days[k] ?? 0);
  out.days = pruneDays(out.days);
  out.ach = minMerge(a.ach, b.ach);
  out.stats = {
    reviews: Math.max(a.stats.reviews, b.stats.reviews),
    noHint: Math.max(a.stats.noHint, b.stats.noHint),
    exam: Math.max(a.stats.exam, b.stats.exam),
  };
  out.catName = set.catName;
  const owned = [...new Set([...newer.catItems.owned, ...older.catItems.owned])];
  const worn = set.catItems.worn;
  out.catItems = { owned, worn: worn && owned.includes(worn) ? worn : null };
  out.updated = Math.max(a.updated, b.updated);
  out.xp = computeXp(out);
  return out;
}

/** Drop the oldest code entries once all code together is over the limit. */
function pruneCode(p: Pick<Progress, 'code' | 'codeAt'>) {
  let total = Object.values(p.code).reduce((n, s) => n + s.length, 0);
  if (total <= MAX_CODE_TOTAL) return;
  for (const k of Object.keys(p.code).sort((a, b) => (p.codeAt[a] ?? 0) - (p.codeAt[b] ?? 0))) {
    if (total <= MAX_CODE_TOTAL) break;
    total -= p.code[k]!.length;
    delete p.code[k]; delete p.codeAt[k];
  }
}

const pruneFormAt = (m: Record<string, number>) =>
  Object.fromEntries(Object.entries(m).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2 * MAX_FORMULAS));

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const isDayKey = (k: string) => /^\d{4}-\d{2}-\d{2}$/.test(k) && !Number.isNaN(dayNum(k));

/** Cat name: trimmed, collapsed whitespace, no control/markup characters, ≤ 24 chars; '' → null (invalid). */
export function cleanCatName(s: unknown): string | null {
  if (typeof s !== 'string') return null;
  // eslint-disable-next-line no-control-regex -- strip control characters
  const t = s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
  if (!t || [...t].length > 24) return null;
  return t;
}

/** Time of a new change: always later than the change it replaces, even when this device's clock is behind. */
export const stamp = (prev?: number) => Math.max(Date.now(), Math.abs(prev ?? 0) + 1);

/** Move every time in `p` by `ms` (never past `latest`): progress from a device with a wrong clock, translated to the server's clock. */
export function shiftTimes(p: Progress, ms: number, latest = Infinity): Progress {
  const by = (v: number) => (v ? Math.sign(v) * Math.max(1, Math.min(latest, Math.abs(v) + ms)) : v);
  for (const m of [p.codeAt, p.formAt]) for (const k of Object.keys(m)) m[k] = by(m[k]!);
  for (const s of Object.values(p.q)) s.lastSeen = by(s.lastSeen);
  for (const l of Object.values(p.lessons)) if (l.at) l.at = by(l.at);
  p.setAt = by(p.setAt);
  p.updated = by(p.updated);
  return p;
}

/**
 * Validate untrusted JSON (from localStorage or the network).
 * Times later than `now` + 1 day (a device with a wrong clock) are pulled back, otherwise they would win every merge;
 * `keepTimes` leaves them alone when the clock error is known and corrected later.
 */
export function sanitize(x: unknown, now = Date.now(), keepTimes = false): Progress {
  const latest = now + DAY;
  const time = (v: number) => (!keepTimes && Math.abs(v) > latest ? Math.sign(v) * now : v);
  const p = emptyProgress();
  if (!x || typeof x !== 'object') return p;
  const o = x as Record<string, unknown>;
  const rec = <T,>(v: unknown, f: (y: unknown) => boolean, max = 2000) => {
    const r: Record<string, T> = {};
    let n = 0;
    if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k, y] of Object.entries(v)) if (k.length < 120 && k !== '__proto__' && f(y) && n++ < max) r[k] = y as T;
    return r;
  };
  p.read = rec(o.read, (y) => typeof y === 'number');
  p.solved = rec(o.solved, (y) => typeof y === 'number');
  p.code = rec(o.code, (y) => typeof y === 'string' && y.length < MAX_CODE);
  const codeAt = rec<number>(o.codeAt, (y) => typeof y === 'number' && Number.isFinite(y) && y > 0);
  for (const k of Object.keys(p.code)) if (codeAt[k]) p.codeAt[k] = time(codeAt[k]!);
  pruneCode(p);
  p.formulas = Array.isArray(o.formulas) ? o.formulas.filter((f): f is string => typeof f === 'string' && f.length < 2000).slice(0, MAX_FORMULAS) : [];
  if (o.formAt && typeof o.formAt === 'object' && !Array.isArray(o.formAt)) {
    p.formAt = pruneFormAt(Object.fromEntries(Object.entries(o.formAt).filter((e): e is [string, number] => e[0].length < 2000 && typeof e[1] === 'number' && Number.isFinite(e[1])).map(([f, at]) => [f, time(at)])));
  }
  const st = o.streak as Record<string, unknown> | undefined;
  if (st && typeof st.last === 'string' && typeof st.days === 'number') {
    const last = st.last.slice(0, 10);
    p.streak = { last: last > dayKey(new Date(latest)) ? dayKey(new Date(now)) : last, days: num(st.days, 0, 10000, 0) };
    if (typeof st.freezes === 'number') p.streak.freezes = Math.round(num(st.freezes, 0, MAX_FREEZES, 0));
    if (typeof st.best === 'number') p.streak.best = num(st.best, 0, 10000, 0);
  }
  p.xp_extra = typeof o.xp_extra === 'number' ? Math.max(0, Math.min(100000, o.xp_extra)) : 0;
  const q = rec<Record<string, unknown>>(o.q, (y) => !!y && typeof y === 'object');
  for (const [k, s] of Object.entries(q)) {
    const box = Math.round(num(s.box, 1, 5, 1));
    const stat: QStat = { right: Math.round(num(s.right, 0, 1e6, 0)), wrong: Math.round(num(s.wrong, 0, 1e6, 0)), lastSeen: time(num(s.lastSeen, 0, 1e15, 0)), box };
    if (typeof s.fix === 'number') stat.fix = Math.round(num(s.fix, 0, 2, 0));
    p.q[k] = stat;
  }
  const ls = rec<Record<string, unknown>>(o.lessons, (y) => !!y && typeof y === 'object', 1000);
  for (const [k, l] of Object.entries(ls)) {
    p.lessons[k] = { done: l.done === true, step: Math.round(num(l.step, 0, 100, 0)), bestScore: Math.round(num(l.bestScore, 0, 100, 0)) };
    if (typeof l.at === 'number' && Number.isFinite(l.at) && l.at > 0) p.lessons[k]!.at = time(l.at);
  }
  p.goal = (GOALS as readonly number[]).includes(o.goal as number) ? (o.goal as number) : DEFAULT_GOAL;
  const days = rec<number>(o.days, (y) => typeof y === 'number' && Number.isFinite(y) && y >= 0, 1000);
  for (const [k, v] of Object.entries(days)) if (isDayKey(k) && k <= dayKey(new Date(latest))) p.days[k] = Math.min(v, 100000);
  p.days = pruneDays(p.days);
  p.ach = rec<number>(o.ach, (y) => typeof y === 'number', 200);
  const s = (o.stats && typeof o.stats === 'object' ? o.stats : {}) as Record<string, unknown>;
  p.stats = { reviews: Math.round(num(s.reviews, 0, 1e6, 0)), noHint: Math.round(num(s.noHint, 0, 1e6, 0)), exam: Math.round(num(s.exam, 0, 100, 0)) };
  p.catName = cleanCatName(o.catName) ?? DEFAULT_CAT;
  const ci = (o.catItems && typeof o.catItems === 'object' ? o.catItems : {}) as Record<string, unknown>;
  const owned = Array.isArray(ci.owned) ? [...new Set(ci.owned.filter((i): i is string => typeof i === 'string' && /^[a-z0-9-]{1,40}$/.test(i)))].slice(0, 50) : [];
  p.catItems = { owned, worn: typeof ci.worn === 'string' && owned.includes(ci.worn) ? ci.worn : null };
  p.setAt = time(num(o.setAt, 0, 1e15, 0));
  p.updated = time(num(o.updated, 0, 1e15, 0));
  p.xp = computeXp(p);
  return p;
}
