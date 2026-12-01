import { describe, it, expect } from 'vitest';
import { ACHIEVEMENTS, newAchievements } from '../../src/lib/lesson/achievements';
import { CAT_ITEMS, newItems, isUnlocked } from '../../src/lib/lesson/cat-items';
import { toastsFromProgress } from '../../src/lib/lesson/toast';
import { emptyProgress, computeXp } from '../../src/lib/xp';

describe('achievements', () => {
  it('about 20, unique ids, both languages', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(18);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) for (const l of ['uk', 'en'] as const) expect(a.name[l] && a.desc[l], a.id).toBeTruthy();
  });
  it('nothing for an empty profile', () => {
    expect(newAchievements(emptyProgress())).toEqual([]);
  });
  it('lessons, perfect lesson, streaks, goal days', () => {
    const p = emptyProgress();
    p.lessons = { 'c/a': { done: true, step: 0, bestScore: 100 } };
    p.streak = { last: '2026-11-01', days: 2, best: 7 };
    p.days = { '2026-11-01': 20, '2026-11-02': 25, '2026-11-03': 5, '2026-11-04': 20, '2026-11-05': 30, '2026-11-06': 120 };
    p.xp = computeXp(p);
    const ids = newAchievements(p);
    expect(ids).toEqual(expect.arrayContaining(['first-lesson', 'perfect-lesson', 'streak-3', 'streak-7', 'goal-5', 'goal-100']));
    expect(ids).not.toContain('streak-30');
    expect(ids).not.toContain('lessons-10');
    p.goal = 50;
    expect(newAchievements(p)).not.toContain('goal-5');
  });
  it('already earned ones are not repeated', () => {
    const p = emptyProgress();
    p.lessons = { a: { done: true, step: 0, bestScore: 50 } };
    p.ach = { 'first-lesson': 1 };
    expect(newAchievements(p)).not.toContain('first-lesson');
  });
  it('code, hints, exam, reviews, answers', () => {
    const p = emptyProgress();
    p.solved = { 'c/a#hello': 1 }; p.stats = { reviews: 100, noHint: 1, exam: 80 };
    p.q = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`q${i}`, { right: 2, wrong: 0, lastSeen: 0, box: 3 }]));
    const ids = newAchievements(p);
    expect(ids).toEqual(expect.arrayContaining(['first-code', 'no-hint', 'exam-80', 'reviews-100', 'answers-100', 'first-answer']));
    p.stats.exam = 79;
    expect(newAchievements(p)).not.toContain('exam-80');
  });
  it('whole subject needs every lesson of the catalog', () => {
    const p = emptyProgress();
    p.lessons = { 'c/a': { done: true, step: 0, bestScore: 10 }, 'c/b': { done: false, step: 2, bestScore: 0 } };
    expect(newAchievements(p, { catalog: { c: ['c/a', 'c/b'] } })).not.toContain('subject-complete');
    p.lessons['c/b']!.done = true;
    expect(newAchievements(p, { catalog: { c: ['c/a', 'c/b'] } })).toContain('subject-complete');
    expect(newAchievements(p)).not.toContain('subject-complete');
  });
  it('cat name', () => {
    const p = emptyProgress(); p.catName = 'Мурчик';
    expect(newAchievements(p)).toContain('cat-named');
  });
});

describe('cat items', () => {
  it('the eight items, each unlock refers to a real achievement', () => {
    expect(CAT_ITEMS.map((i) => i.id).sort()).toEqual(['beanie', 'bow-tie', 'crown', 'flower', 'glasses-round', 'headphones', 'party-hat', 'wizard-hat']);
    for (const it of CAT_ITEMS) if ('ach' in it.unlock) expect(ACHIEVEMENTS.some((a) => a.id === (it.unlock as { ach: string }).ach), it.id).toBe(true);
  });
  it('unlock by achievement or XP', () => {
    const p = emptyProgress();
    expect(newItems(p)).toEqual([]);
    p.ach = { 'first-lesson': 1 };
    expect(newItems(p)).toEqual(['party-hat']);
    p.xp = 250;
    expect(isUnlocked(p, CAT_ITEMS.find((i) => i.id === 'beanie')!)).toBe(true);
    p.catItems.owned = ['party-hat'];
    expect(newItems(p)).toEqual(['beanie']);
  });
});

describe('toasts', () => {
  it('builds messages from a progress event', () => {
    expect(toastsFromProgress({ reason: 'lesson', gained: 25, achievements: ['first-lesson'], items: ['party-hat'], goalReached: true }, 'uk').map((t) => t.text))
      .toEqual(['+25 XP', 'Денну ціль виконано!', 'Досягнення: Перший урок', 'Нова річ для кошеняти: Святковий ковпачок']);
    expect(toastsFromProgress({ reason: 'sync', gained: 99 }, 'en')).toEqual([]);
    expect(toastsFromProgress({ reason: 'answer', gained: 2 }, 'en')).toEqual([]);
    expect(toastsFromProgress({ reason: 'code', gained: 0 }, 'en')).toEqual([]);
  });
});
