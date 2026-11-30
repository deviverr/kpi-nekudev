import type { Lang } from './subjects';

export interface ToolInfo { id: string; name: Record<Lang, string>; desc: Record<Lang, string> }

export const TOOLS: ToolInfo[] = [
  { id: 'c-runner', name: { uk: 'C-пісочниця', en: 'C playground' }, desc: { uk: 'Пишіть і запускайте C просто в браузері: справжній компілятор clang, stdin, math.h.', en: 'Write and run C right in the browser: the real clang compiler, stdin, math.h.' } },
  { id: 'exercises', name: { uk: 'Вправи з C', en: 'C exercises' }, desc: { uk: 'Задачі з автоматичною перевіркою на прихованих тестах.', en: 'Problems checked automatically against hidden tests.' } },
  { id: 'flowchart', name: { uk: 'Блок-схеми', en: 'Flowcharts' }, desc: { uk: 'Блок-схема алгоритму за ДСТУ ISO 5807: редагування, покрокове виконання, C ↔ схема, SVG/PNG.', en: 'Algorithm flowcharts per ISO 5807: edit, step through, C ↔ chart, SVG/PNG.' } },
  { id: 'memory', name: { uk: 'Пам’ять і вказівники', en: 'Memory and pointers' }, desc: { uk: 'Стек, купа, масиви й вказівники як стрілки — крок за кроком.', en: 'Stack, heap, arrays and pointers as arrows, step by step.' } },
  { id: 'sort-vis', name: { uk: 'Сортування', en: 'Sorting' }, desc: { uk: 'Анімація алгоритмів сортування з кодом C і поточним рядком.', en: 'Animated sorting algorithms with C code and the current line.' } },
  { id: 'structures-vis', name: { uk: 'Структури даних', en: 'Data structures' }, desc: { uk: 'Стек, черга, список, BST, купа, хеш-таблиця — операції наочно.', en: 'Stack, queue, list, BST, heap, hash table: operations visualised.' } },
  { id: 'matrix', name: { uk: 'Матричний калькулятор', en: 'Matrix calculator' }, desc: { uk: 'Визначник, обернена, ранг, метод Гаусса й Крамера — з усіма кроками.', en: 'Determinant, inverse, rank, Gauss and Cramer, with every step.' } },
  { id: 'formula', name: { uk: 'Редактор формул', en: 'Formula editor' }, desc: { uk: 'Набирайте формули візуально, копіюйте LaTeX, MathML для Word, PNG і SVG.', en: 'Type formulas visually, copy LaTeX, MathML for Word, PNG and SVG.' } },
  { id: 'plot', name: { uk: 'Графіки функцій', en: 'Function plotter' }, desc: { uk: 'Побудова графіків кількох функцій, масштаб, точки перетину.', en: 'Plot several functions, zoom, find intersections.' } },
  { id: 'derivative', name: { uk: 'Похідні й границі', en: 'Derivatives and limits' }, desc: { uk: 'Похідна з поясненням кожного правила; границі з кроками.', en: 'Derivatives with every rule explained; limits with steps.' } },
  { id: 'truth-table', name: { uk: 'Таблиці істинності', en: 'Truth tables' }, desc: { uk: 'Таблиця істинності, ДДНФ, ДКНФ, поліном Жегалкіна.', en: 'Truth table, canonical DNF/CNF, Zhegalkin polynomial.' } },
  { id: 'karnaugh', name: { uk: 'Карти Карно', en: 'Karnaugh maps' }, desc: { uk: 'Мінімізація функцій до 4 змінних з виділенням груп.', en: 'Minimise functions of up to 4 variables, groups highlighted.' } },
  { id: 'venn', name: { uk: 'Діаграми Венна', en: 'Venn diagrams' }, desc: { uk: 'Вираз над множинами A, B, C — і його область на діаграмі.', en: 'A set expression over A, B, C and its region on the diagram.' } },
  { id: 'graph', name: { uk: 'Графи', en: 'Graphs' }, desc: { uk: 'Редактор графів: BFS, DFS, Дейкстра, Прим, Крускал покроково.', en: 'Graph editor: BFS, DFS, Dijkstra, Prim, Kruskal step by step.' } },
  { id: 'drill', name: { uk: 'Тренажер правопису', en: 'Spelling drills' }, desc: { uk: 'Короткі вправи за Правописом 2019 з поясненням кожної відповіді.', en: 'Short drills on the 2019 Ukrainian orthography, every answer explained.' } },
  { id: 'templates', name: { uk: 'Шаблони документів', en: 'Document templates' }, desc: { uk: 'Заява, службова записка, протокол — заповніть поля й скопіюйте.', en: 'Application, memo, minutes: fill the fields and copy.' } },
  { id: 'spell', name: { uk: 'Перевірка слів', en: 'Word check' }, desc: { uk: 'Наголос і написання частих «проблемних» слів.', en: 'Stress and spelling of frequently confused words.' } },
  { id: 'cards', name: { uk: 'Картки й самоперевірка', en: 'Flashcards and quizzes' }, desc: { uk: 'Картки й короткі тести для самоперевірки (лише для себе).', en: 'Flashcards and short self-check quizzes (for yourself only).' } },
];

export const toolById = (id: string) => TOOLS.find((t) => t.id === id);
