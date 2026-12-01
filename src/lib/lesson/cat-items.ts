import type { Progress } from '../xp';
import type { Lang } from '../../data/subjects';

/**
 * Cat accessories. Sprites (drawn by the lead): /cat/items/<id>.png with the same layout as /cat/cwat.png
 * (8 frames × 5 stages), drawn over the cat. Each item unlocks by an achievement or an XP threshold.
 */
export interface CatItem { id: string; name: Record<Lang, string>; unlock: { ach: string } | { xp: number } }

export const CAT_ITEMS: CatItem[] = [
  { id: 'party-hat', name: { uk: 'Святковий ковпачок', en: 'Party hat' }, unlock: { ach: 'first-lesson' } },
  { id: 'glasses-round', name: { uk: 'Круглі окуляри', en: 'Round glasses' }, unlock: { ach: 'first-code' } },
  { id: 'bow-tie', name: { uk: 'Метелик', en: 'Bow tie' }, unlock: { ach: 'streak-3' } },
  { id: 'beanie', name: { uk: 'Шапка-біні', en: 'Beanie' }, unlock: { xp: 250 } },
  { id: 'headphones', name: { uk: 'Навушники', en: 'Headphones' }, unlock: { ach: 'lessons-10' } },
  { id: 'flower', name: { uk: 'Квітка', en: 'Flower' }, unlock: { ach: 'goal-5' } },
  { id: 'wizard-hat', name: { uk: 'Капелюх чарівника', en: 'Wizard hat' }, unlock: { ach: 'exam-80' } },
  { id: 'crown', name: { uk: 'Корона', en: 'Crown' }, unlock: { ach: 'streak-30' } },
];

export const isUnlocked = (p: Progress, it: CatItem) => ('ach' in it.unlock ? !!p.ach[it.unlock.ach] : p.xp >= it.unlock.xp);

/** Items whose condition holds but which are not in p.catItems.owned yet. Pure. */
export const newItems = (p: Progress) => CAT_ITEMS.filter((it) => !p.catItems.owned.includes(it.id) && isUnlocked(p, it)).map((it) => it.id);

export const itemById = (id: string) => CAT_ITEMS.find((i) => i.id === id);
