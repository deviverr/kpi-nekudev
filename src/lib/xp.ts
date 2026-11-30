/** Pure XP / level rules. Kept free of DOM so it can be unit-tested and reused by the API. */
export const XP = { read: 10, solve: 30, toolUse: 2, streakDay: 5 } as const;
export const STAGES = [0, 60, 250, 700, 1600] as const;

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

export interface Progress {
  v: 1;
  xp: number;
  read: Record<string, number>;
  solved: Record<string, number>;
  code: Record<string, string>;
  formulas: string[];
  streak: { last: string; days: number };
  /** XP from streaks and tool use (not derivable from facts). */
  xp_extra?: number;
  updated: number;
}

export const emptyProgress = (): Progress => ({
  v: 1, xp: 0, read: {}, solved: {}, code: {}, formulas: [], streak: { last: '', days: 0 }, updated: 0,
});

export const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** Register activity today; returns XP gained from the streak. */
export function touchStreak(p: Progress, now: Date): number {
  const today = dayKey(now);
  if (p.streak.last === today) return 0;
  const y = new Date(now); y.setUTCDate(y.getUTCDate() - 1);
  p.streak.days = p.streak.last === dayKey(y) ? p.streak.days + 1 : 1;
  p.streak.last = today;
  return XP.streakDay;
}

/** XP is recomputed from facts so a merge can never double count. */
export function computeXp(p: Progress): number {
  return Object.keys(p.read).length * XP.read + Object.keys(p.solved).length * XP.solve + (p.xp_extra ?? 0);
}

/** Merge two progress objects (local into account). Union of facts, newer code wins. */
export function merge(a: Progress, b: Progress): Progress {
  const out = emptyProgress();
  out.read = { ...b.read, ...a.read };
  for (const k of Object.keys(b.read)) out.read[k] = Math.min(a.read[k] ?? Infinity, b.read[k]!);
  out.solved = { ...b.solved, ...a.solved };
  for (const k of Object.keys(b.solved)) out.solved[k] = Math.min(a.solved[k] ?? Infinity, b.solved[k]!);
  const newer = a.updated >= b.updated ? a : b, older = newer === a ? b : a;
  out.code = { ...older.code, ...newer.code };
  out.formulas = [...new Set([...newer.formulas, ...older.formulas])].slice(0, 200);
  out.streak = a.streak.last >= b.streak.last ? { ...a.streak } : { ...b.streak };
  out.xp_extra = Math.max(a.xp_extra ?? 0, b.xp_extra ?? 0);
  out.updated = Math.max(a.updated, b.updated);
  out.xp = computeXp(out);
  return out;
}

/** Validate untrusted JSON (from localStorage or the network). */
export function sanitize(x: unknown): Progress {
  const p = emptyProgress();
  if (!x || typeof x !== 'object') return p;
  const o = x as Record<string, unknown>;
  const rec = (v: unknown, f: (y: unknown) => boolean) => {
    const r: Record<string, any> = {};
    if (v && typeof v === 'object') for (const [k, y] of Object.entries(v)) if (k.length < 120 && f(y)) r[k] = y;
    return r;
  };
  p.read = rec(o.read, (y) => typeof y === 'number');
  p.solved = rec(o.solved, (y) => typeof y === 'number');
  p.code = rec(o.code, (y) => typeof y === 'string' && y.length < 20000);
  p.formulas = Array.isArray(o.formulas) ? o.formulas.filter((f): f is string => typeof f === 'string' && f.length < 2000).slice(0, 200) : [];
  const st = o.streak as Record<string, unknown> | undefined;
  if (st && typeof st.last === 'string' && typeof st.days === 'number') p.streak = { last: st.last.slice(0, 10), days: Math.max(0, Math.min(10000, st.days)) };
  p.xp_extra = typeof o.xp_extra === 'number' ? Math.max(0, Math.min(100000, o.xp_extra)) : 0;
  p.updated = typeof o.updated === 'number' ? o.updated : 0;
  p.xp = computeXp(p);
  return p;
}
