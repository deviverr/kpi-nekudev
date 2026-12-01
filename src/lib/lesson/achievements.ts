import type { Progress } from '../xp';
import type { Lang } from '../../data/subjects';

/** Extra facts the progress object does not know: lesson keys per subject in course order (from /lesson-bank.json). */
export interface AchCtx { catalog?: Record<string, string[]> }

export interface Achievement {
  id: string;
  /** short badge glyph (text, not emoji) */
  glyph: string;
  name: Record<Lang, string>;
  desc: Record<Lang, string>;
  check: (p: Progress, ctx: AchCtx) => boolean;
}

const lessonsDone = (p: Progress) => Object.values(p.lessons).filter((l) => l.done).length;
const bestStreak = (p: Progress) => Math.max(p.streak.best ?? 0, p.streak.days);
const rightTotal = (p: Progress) => Object.values(p.q).reduce((s, q) => s + q.right, 0);
const goalDays = (p: Progress) => Object.values(p.days).filter((x) => x >= p.goal).length;

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-answer', glyph: '✓', name: { uk: 'Перша відповідь', en: 'First answer' }, desc: { uk: 'Правильно відповісти на перше запитання', en: 'Answer your first question correctly' }, check: (p) => Object.values(p.q).some((q) => q.right > 0) },
  { id: 'first-lesson', glyph: '1', name: { uk: 'Перший урок', en: 'First lesson' }, desc: { uk: 'Пройти перший урок до кінця', en: 'Finish your first lesson' }, check: (p) => lessonsDone(p) >= 1 },
  { id: 'lessons-10', glyph: '10', name: { uk: 'Десятка', en: 'Ten lessons' }, desc: { uk: 'Пройти 10 уроків', en: 'Finish 10 lessons' }, check: (p) => lessonsDone(p) >= 10 },
  { id: 'lessons-50', glyph: '50', name: { uk: 'Півсотні', en: 'Fifty lessons' }, desc: { uk: 'Пройти 50 уроків', en: 'Finish 50 lessons' }, check: (p) => lessonsDone(p) >= 50 },
  { id: 'perfect-lesson', glyph: '★', name: { uk: 'Без жодної помилки', en: 'Flawless' }, desc: { uk: 'Пройти урок без жодної помилки', en: 'Finish a lesson without a single mistake' }, check: (p) => Object.values(p.lessons).some((l) => l.done && l.bestScore === 100) },
  { id: 'first-code', glyph: '{}', name: { uk: 'Перший код', en: 'First code' }, desc: { uk: 'Запустити або розв’язати першу задачу з кодом', en: 'Run or solve your first coding task' }, check: (p) => Object.keys(p.solved).length > 0 || Object.keys(p.code).some((k) => k !== 'playground') },
  { id: 'no-hint', glyph: '!', name: { uk: 'Сам собі підказка', en: 'No hints needed' }, desc: { uk: 'Розв’язати задачу з кодом без підказок', en: 'Solve a coding task without hints' }, check: (p) => p.stats.noHint > 0 },
  { id: 'solved-10', glyph: '#', name: { uk: 'Розв’язувач', en: 'Problem solver' }, desc: { uk: 'Розв’язати 10 задач', en: 'Solve 10 problems' }, check: (p) => Object.keys(p.solved).length >= 10 },
  { id: 'streak-3', glyph: '3', name: { uk: 'Три дні поспіль', en: 'Three in a row' }, desc: { uk: 'Навчатися 3 дні поспіль', en: 'Study 3 days in a row' }, check: (p) => bestStreak(p) >= 3 },
  { id: 'streak-7', glyph: '7', name: { uk: 'Тиждень', en: 'One week' }, desc: { uk: 'Навчатися 7 днів поспіль', en: 'Study 7 days in a row' }, check: (p) => bestStreak(p) >= 7 },
  { id: 'streak-30', glyph: '30', name: { uk: 'Місяць', en: 'One month' }, desc: { uk: 'Навчатися 30 днів поспіль', en: 'Study 30 days in a row' }, check: (p) => bestStreak(p) >= 30 },
  { id: 'goal-5', glyph: '◎', name: { uk: 'Ціль досягнуто', en: 'On target' }, desc: { uk: 'Виконати денну ціль 5 разів', en: 'Reach your daily goal on 5 days' }, check: (p) => goalDays(p) >= 5 },
  { id: 'goal-100', glyph: '◉', name: { uk: 'Марафонець', en: 'Marathoner' }, desc: { uk: 'Набрати 100 XP за один день', en: 'Earn 100 XP in one day' }, check: (p) => Object.values(p.days).some((x) => x >= 100) },
  { id: 'subject-complete', glyph: '▣', name: { uk: 'Увесь предмет', en: 'Whole subject' }, desc: { uk: 'Пройти всі уроки одного предмета', en: 'Finish every lesson of a subject' }, check: (p, c) => Object.values(c.catalog ?? {}).some((keys) => keys.length > 0 && keys.every((k) => p.lessons[k]?.done)) },
  { id: 'exam-80', glyph: 'A', name: { uk: 'Іспит складено', en: 'Exam passed' }, desc: { uk: 'Набрати щонайменше 80 % на іспиті з предмета', en: 'Score at least 80% on a subject exam' }, check: (p) => p.stats.exam >= 80 },
  { id: 'reviews-100', glyph: '↻', name: { uk: 'Повторення — мати навчання', en: 'Practice makes perfect' }, desc: { uk: 'Дати 100 відповідей у щоденному повторенні', en: 'Give 100 answers in daily review' }, check: (p) => p.stats.reviews >= 100 },
  { id: 'answers-100', glyph: '∑', name: { uk: 'Сотня відповідей', en: 'Hundred answers' }, desc: { uk: 'Дати 100 правильних відповідей', en: 'Give 100 correct answers' }, check: (p) => rightTotal(p) >= 100 },
  { id: 'read-10', glyph: '¶', name: { uk: 'Читач', en: 'Reader' }, desc: { uk: 'Прочитати 10 тем довідки', en: 'Read 10 reference topics' }, check: (p) => Object.keys(p.read).length >= 10 },
  { id: 'xp-250', glyph: '+', name: { uk: '250 XP', en: '250 XP' }, desc: { uk: 'Набрати 250 XP', en: 'Earn 250 XP' }, check: (p) => p.xp >= 250 },
  { id: 'xp-1000', glyph: '++', name: { uk: '1000 XP', en: '1000 XP' }, desc: { uk: 'Набрати 1000 XP', en: 'Earn 1000 XP' }, check: (p) => p.xp >= 1000 },
  { id: 'cat-named', glyph: '=^', name: { uk: 'Знайомство', en: 'Nice to meet you' }, desc: { uk: 'Дати кошеняті ім’я', en: 'Give the kitten a name' }, check: (p) => p.catName !== 'cwat' },
];

export const achievementById = (id: string) => ACHIEVEMENTS.find((a) => a.id === id);

/** Ids of achievements satisfied now but not yet recorded in p.ach (in list order). Pure. */
export function newAchievements(p: Progress, ctx: AchCtx = {}): string[] {
  return ACHIEVEMENTS.filter((a) => !p.ach[a.id] && a.check(p, ctx)).map((a) => a.id);
}
