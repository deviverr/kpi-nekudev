import type { Lang } from '../../data/subjects';
import { achievementById } from './achievements';
import { itemById } from './cat-items';

export type ToastKind = 'xp' | 'ach' | 'goal' | 'item' | 'info';
export interface ToastMsg { text: string; kind: ToastKind; xp?: number }

/** Show a toast from anywhere (rendered by Toasts.svelte). */
export function toast(text: string, kind: ToastKind = 'info') {
  window.dispatchEvent(new CustomEvent('kpi:toast', { detail: { text, kind } satisfies ToastMsg }));
}

const T = {
  uk: { ach: 'Досягнення', goal: 'Денну ціль виконано!', item: 'Нова річ для кошеняти' },
  en: { ach: 'Achievement', goal: 'Daily goal reached!', item: 'New item for the kitten' },
};

/** Toasts for one `kpi:progress` event detail. Pure. */
export function toastsFromProgress(d: { reason?: string; gained?: number; achievements?: string[]; items?: string[]; goalReached?: boolean }, lang: Lang): ToastMsg[] {
  if (!d || d.reason === 'sync') return [];
  const out: ToastMsg[] = [];
  if (d.gained && d.gained > 0 && d.reason !== 'answer') out.push({ text: `+${d.gained} XP`, kind: 'xp', xp: d.gained });
  if (d.goalReached) out.push({ text: T[lang].goal, kind: 'goal' });
  for (const id of d.achievements ?? []) { const a = achievementById(id); if (a) out.push({ text: `${T[lang].ach}: ${a.name[lang]}`, kind: 'ach' }); }
  for (const id of d.items ?? []) { const it = itemById(id); if (it) out.push({ text: `${T[lang].item}: ${it.name[lang]}`, kind: 'item' }); }
  return out;
}
