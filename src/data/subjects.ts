export type Lang = 'uk' | 'en';
export const LANGS: Lang[] = ['uk', 'en'];

export interface Subject {
  id: string;
  name: Record<Lang, string>;
  short: Record<Lang, string>;
  /** Course whose lectures the explanations are based on (attribution). */
  course: Record<Lang, string>;
  tools: string[];
}

export const SUBJECTS: Subject[] = [
  {
    id: 'c',
    name: { uk: 'Основи програмування (C)', en: 'Programming Fundamentals (C)' },
    short: { uk: 'Програмування', en: 'Programming' },
    course: {
      uk: 'курсу «Основи програмування. Частина 1. Базові конструкції», КПІ ім. Ігоря Сікорського',
      en: 'course "Programming Fundamentals. Part 1. Basic Constructs", Igor Sikorsky KPI',
    },
    tools: ['exercises', 'c-runner', 'flowchart', 'memory'],
  },
  {
    id: 'asd',
    name: { uk: 'Алгоритми і структури даних', en: 'Algorithms and Data Structures' },
    short: { uk: 'АСД', en: 'Algorithms' },
    course: { uk: 'курсу «Алгоритми і структури даних», КПІ ім. Ігоря Сікорського', en: 'course "Algorithms and Data Structures", Igor Sikorsky KPI' },
    tools: ['exercises', 'sort-vis', 'structures-vis', 'graph', 'cards'],
  },
  {
    id: 'linalg',
    name: { uk: 'Лінійна алгебра та аналітична геометрія', en: 'Linear Algebra and Analytic Geometry' },
    short: { uk: 'Лінійна алгебра', en: 'Linear algebra' },
    course: { uk: 'курсу «Лінійна алгебра та аналітична геометрія», КПІ ім. Ігоря Сікорського', en: 'course "Linear Algebra and Analytic Geometry", Igor Sikorsky KPI' },
    tools: ['matrix', 'formula'],
  },
  {
    id: 'calculus',
    name: { uk: 'Математичний аналіз', en: 'Calculus' },
    short: { uk: 'Матаналіз', en: 'Calculus' },
    course: { uk: 'курсу «Математичний аналіз», КПІ ім. Ігоря Сікорського', en: 'course "Calculus", Igor Sikorsky KPI' },
    tools: ['plot', 'derivative', 'formula'],
  },
  {
    id: 'kdm',
    name: { uk: 'Комп’ютерна дискретна математика', en: 'Discrete Mathematics' },
    short: { uk: 'КДМ', en: 'Discrete math' },
    course: { uk: 'курсу «Комп’ютерна дискретна математика», КПІ ім. Ігоря Сікорського', en: 'course "Computer Discrete Mathematics", Igor Sikorsky KPI' },
    tools: ['truth-table', 'karnaugh', 'venn', 'graph'],
  },
  {
    id: 'ukr',
    name: { uk: 'Українська мова за професійним спрямуванням', en: 'Professional Ukrainian' },
    short: { uk: 'Українська мова', en: 'Ukrainian' },
    course: { uk: 'курсу «Українська мова за професійним спрямуванням», КПІ ім. Ігоря Сікорського', en: 'course "Professional Ukrainian", Igor Sikorsky KPI' },
    tools: ['drill', 'templates', 'spell'],
  },
  {
    id: 'ons',
    name: { uk: 'Основи наукових студій', en: 'Foundations of Academic Study' },
    short: { uk: 'ОНС', en: 'Academic study' },
    course: { uk: 'курсу «Основи наукових студій», КПІ ім. Ігоря Сікорського', en: 'course "Foundations of Academic Study", Igor Sikorsky KPI' },
    tools: ['cards'],
  },
  {
    id: 'zszh',
    name: { uk: 'Основи здорового способу життя', en: 'Healthy Lifestyle Basics' },
    short: { uk: 'ЗСЖ', en: 'Healthy lifestyle' },
    course: { uk: 'курсу «Основи здорового способу життя», КПІ ім. Ігоря Сікорського', en: 'course "Healthy Lifestyle Basics", Igor Sikorsky KPI' },
    tools: ['cards'],
  },
];

export const subjectById = (id: string) => SUBJECTS.find((s) => s.id === id);
