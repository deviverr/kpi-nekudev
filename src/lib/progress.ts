import { emptyProgress, sanitize, computeXp, touchStreak, XP, stageOf, type Progress } from './xp';

const KEY = 'kpi-progress';
let cache: Progress | null = null;

export function load(): Progress {
  if (cache) return cache;
  try { cache = sanitize(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { cache = emptyProgress(); }
  return cache;
}

export function save(p: Progress, reason: string, extra?: Record<string, unknown>) {
  const before = stageOf(cache?.xp ?? 0);
  p.updated = Date.now();
  p.xp = computeXp(p);
  cache = p;
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage full or blocked */ }
  window.dispatchEvent(new CustomEvent('kpi:progress', { detail: { reason, p, levelUp: stageOf(p.xp) > before, ...extra } }));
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

export function saveCode(id: string, src: string) {
  const p = load();
  p.code[id] = src;
  save(p, 'code');
}

export function replace(p: Progress) {
  save(p, 'sync');
}
