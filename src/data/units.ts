import type { Lang } from './subjects';

/** Course path: each subject is split into units of lessons (slugs in course order). */
export interface Unit { title: Record<Lang, string>; slugs: string[] }

export const UNITS: Record<string, Unit[]> = {
  c: [
    { title: { uk: 'Перші кроки', en: 'First steps' }, slugs: ['first-program', 'compilation', 'flowcharts', 'types', 'input-output'] },
    { title: { uk: 'Керування виконанням', en: 'Control flow' }, slugs: ['operators', 'conditions', 'loops'] },
    { title: { uk: 'Масиви й функції', en: 'Arrays and functions' }, slugs: ['arrays', 'functions', 'pointers', 'matrices', 'unsigned'] },
    { title: { uk: 'Рядки, структури, файли', en: 'Strings, structs, files' }, slugs: ['strings', 'structs', 'enums', 'files', 'multi-file'] },
    { title: { uk: 'Пам’ять', en: 'Memory' }, slugs: ['memory-model', 'dynamic-memory', 'realloc', 'undefined-behavior'] },
    { title: { uk: 'Програми Unix і інструменти', en: 'Unix programs and tools' }, slugs: ['streams', 'argc-argv', 'files-dirs', 'debugging', 'git'] },
  ],
  asd: [
    { title: { uk: 'Основи', en: 'Foundations' }, slugs: ['complexity', 'recursion', 'recurrences', 'array-techniques', 'matrix-techniques'] },
    { title: { uk: 'Сортування й пошук', en: 'Sorting and searching' }, slugs: ['sorting', 'shell-sort', 'fast-sorting', 'counting-sort', 'searching', 'string-search'] },
    { title: { uk: 'Структури даних', en: 'Data structures' }, slugs: ['stack', 'queue', 'linked-list', 'hash-table', 'open-addressing'] },
    { title: { uk: 'Дерева', en: 'Trees' }, slugs: ['bst', 'heap', 'balanced-trees'] },
    { title: { uk: 'Графи', en: 'Graphs' }, slugs: ['graphs', 'graph-traversal', 'topological-sort', 'shortest-paths', 'bellman-ford-floyd', 'mst'] },
    { title: { uk: 'Методи розв’язання', en: 'Problem-solving methods' }, slugs: ['greedy-dp'] },
  ],
  linalg: [
    { title: { uk: 'Матриці й визначники', en: 'Matrices and determinants' }, slugs: ['matrices', 'determinants', 'rank', 'inverse'] },
    { title: { uk: 'Системи рівнянь', en: 'Linear systems' }, slugs: ['cramer', 'gauss'] },
    { title: { uk: 'Векторна алгебра', en: 'Vector algebra' }, slugs: ['vectors', 'dot-product', 'cross-product'] },
    { title: { uk: 'Аналітична геометрія', en: 'Analytic geometry' }, slugs: ['line-2d', 'conics', 'space-lines-planes', 'quadric-surfaces'] },
    { title: { uk: 'Лінійні простори й оператори', en: 'Linear spaces and operators' }, slugs: ['linear-spaces', 'euclidean-spaces', 'linear-operators', 'self-adjoint-operators', 'jordan-form', 'quadratic-forms'] },
  ],
  calculus: [
    { title: { uk: 'Вступ', en: 'Introduction' }, slugs: ['sets-numbers', 'functions', 'sequences'] },
    { title: { uk: 'Границі й неперервність', en: 'Limits and continuity' }, slugs: ['limits', 'remarkable-limits', 'continuity'] },
    { title: { uk: 'Похідна', en: 'Derivative' }, slugs: ['derivative', 'diff-rules', 'implicit-parametric', 'higher-derivatives', 'lhopital', 'taylor'] },
    { title: { uk: 'Дослідження функції', en: 'Function investigation' }, slugs: ['monotonic-extrema', 'convexity-asymptotes', 'investigation'] },
    { title: { uk: 'Інтеграли', en: 'Integrals' }, slugs: ['antiderivative', 'integration-methods', 'definite-integral', 'improper-integrals', 'integral-applications'] },
  ],
  kdm: [
    { title: { uk: 'Множини й відношення', en: 'Sets and relations' }, slugs: ['sets', 'relations', 'mappings', 'algebraic-structures', 'combinatorics'] },
    { title: { uk: 'Алгебра логіки', en: 'Boolean logic' }, slugs: ['propositional-logic', 'equivalences', 'normal-forms', 'zhegalkin-post', 'minimization'] },
    { title: { uk: 'Математична логіка', en: 'Mathematical logic' }, slugs: ['resolution', 'predicate-logic'] },
    { title: { uk: 'Графи', en: 'Graphs' }, slugs: ['graph-basics', 'paths-connectivity', 'trees', 'graph-algorithms', 'planarity-coloring', 'network-flows', 'critical-path'] },
    { title: { uk: 'Автомати й мови', en: 'Automata and languages' }, slugs: ['automata', 'grammars'] },
  ],
  ukr: [
    { title: { uk: 'Норми й правопис', en: 'Norms and orthography' }, slugs: ['language-policy', 'norms', 'pravopys-2019', 'apostrophe-soft-sign', 'consonants', 'prefixes'] },
    { title: { uk: 'Написання слів', en: 'Spelling words' }, slugs: ['capital-letters', 'compound-words', 'loanwords', 'vocative'] },
    { title: { uk: 'Ділове мовлення', en: 'Business language' }, slugs: ['punctuation', 'business-style', 'documents', 'numerals'] },
    { title: { uk: 'Фахова мова й риторика', en: 'Professional language and rhetoric' }, slugs: ['scientific-style', 'terminology', 'calques-surzhyk', 'rhetoric', 'academic-integrity', 'communication'] },
  ],
  zszh: [
    { title: { uk: 'Здоров’я щодня', en: 'Everyday health' }, slugs: ['health', 'activity', 'sleep', 'nutrition'] },
    { title: { uk: 'Ризики й допомога', en: 'Risks and help' }, slugs: ['bad-habits', 'stress', 'first-aid', 'study-health'] },
  ],
};
