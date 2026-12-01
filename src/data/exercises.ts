import type { Lang } from './subjects';

export interface Rule { re: string; msg: Record<Lang, string> }

export interface Exercise {
  id: string;
  subject: 'c' | 'asd';
  topic: string; // topic slug it belongs to
  title: Record<Lang, string>;
  task: Record<Lang, string>;
  /** Graded hints: first a nudge, the last one closest to the answer. Never the full solution. */
  hints: Record<Lang, string[]>;
  /** Structural requirements checked on the source before tests (e.g. "uses a pointer parameter"). */
  must?: Rule[];
  /** Forbidden constructs (e.g. qsort in a sorting exercise). */
  mustNot?: Rule[];
  starter: string;
  solution: string;
  /** First `sample` tests are shown in the statement, the rest are hidden. */
  sample: number;
  tests: { in: string; out: string }[];
}

const MAIN = '#include <stdio.h>\n\nint main(void) {\n    \n    return 0;\n}\n';

export const EXERCISES: Exercise[] = [
  {
    id: 'hello', subject: 'c', topic: 'first-program',
    title: { uk: 'Привітання', en: 'Greeting' },
    task: { uk: 'Виведіть рядок `Hello, KPI!` і перехід на новий рядок.', en: 'Print the line `Hello, KPI!` followed by a newline.' },
    hints: { uk: ['printf("…\\n");'], en: ['printf("…\\n");'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    printf("Hello, KPI!\\n");\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '', out: 'Hello, KPI!\n' }],
  },
  {
    id: 'sum-two', subject: 'c', topic: 'input-output',
    title: { uk: 'Сума двох чисел', en: 'Sum of two numbers' },
    task: { uk: 'Прочитайте два цілі числа `a` і `b` та виведіть їхню суму.', en: 'Read two integers `a` and `b` and print their sum.' },
    hints: { uk: ['scanf("%d %d", &a, &b); — не забудьте `&`.'], en: ['scanf("%d %d", &a, &b); — do not forget `&`.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int a, b;\n    scanf("%d %d", &a, &b);\n    printf("%d\\n", a + b);\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '2 3', out: '5' }, { in: '-7 7', out: '0' }, { in: '1000000 2000000', out: '3000000' }, { in: '-5 -6', out: '-11' }],
  },
  {
    id: 'average', subject: 'c', topic: 'operators',
    title: { uk: 'Середнє арифметичне', en: 'Average' },
    task: { uk: 'Прочитайте три цілі числа й виведіть їхнє середнє з двома знаками після коми.', en: 'Read three integers and print their average with two digits after the point.' },
    hints: { uk: ['Ціле ділення відкидає дробову частину: поділіть на `3.0` або приведіть до `double`. Формат `%.2f`.'], en: ['Integer division drops the fraction: divide by `3.0` or cast to `double`. Format `%.2f`.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int a, b, c;\n    scanf("%d %d %d", &a, &b, &c);\n    printf("%.2f\\n", (a + b + c) / 3.0);\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '1 2 3', out: '2.00' }, { in: '1 2 2', out: '1.67' }, { in: '-1 0 0', out: '-0.33' }, { in: '100 100 101', out: '100.33' }],
  },
  {
    id: 'even-odd', subject: 'c', topic: 'conditions',
    title: { uk: 'Парне чи непарне', en: 'Even or odd' },
    task: { uk: 'Прочитайте ціле число й виведіть `even`, якщо воно парне, інакше `odd`.', en: 'Read an integer and print `even` if it is even, otherwise `odd`.' },
    hints: { uk: ['Остача від ділення: `n % 2 == 0`. Для від’ємних `-3 % 2` дорівнює `-1`, не `1`.'], en: ['Remainder: `n % 2 == 0`. For negatives `-3 % 2` is `-1`, not `1`.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    if (n % 2 == 0) printf("even\\n");\n    else printf("odd\\n");\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '4', out: 'even' }, { in: '7', out: 'odd' }, { in: '0', out: 'even' }, { in: '-3', out: 'odd' }, { in: '-10', out: 'even' }],
  },
  {
    id: 'max-three', subject: 'c', topic: 'conditions',
    title: { uk: 'Найбільше з трьох', en: 'Largest of three' },
    task: { uk: 'Прочитайте три цілі числа й виведіть найбільше.', en: 'Read three integers and print the largest.' },
    hints: { uk: ['Заведіть `max = a`, потім порівняйте з `b` і `c`.'], en: ['Start with `max = a`, then compare with `b` and `c`.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int a, b, c;\n    scanf("%d %d %d", &a, &b, &c);\n    int max = a;\n    if (b > max) max = b;\n    if (c > max) max = c;\n    printf("%d\\n", max);\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '1 5 3', out: '5' }, { in: '9 2 3', out: '9' }, { in: '-1 -5 -3', out: '-1' }, { in: '4 4 4', out: '4' }, { in: '1 2 8', out: '8' }],
  },
  {
    id: 'sum-to-n', subject: 'c', topic: 'loops',
    title: { uk: 'Сума від 1 до n', en: 'Sum from 1 to n' },
    task: { uk: 'Прочитайте n (0 ≤ n ≤ 100000) і виведіть 1 + 2 + … + n.', en: 'Read n (0 ≤ n ≤ 100000) and print 1 + 2 + … + n.' },
    hints: { uk: ['Для n = 100000 сума більша за 2³¹ − 1 — використайте `long long` і `%lld`.'], en: ['For n = 100000 the sum exceeds 2³¹ − 1: use `long long` and `%lld`.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    long long s = 0;\n    for (int i = 1; i <= n; i++) s += i;\n    printf("%lld\\n", s);\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '3', out: '6' }, { in: '10', out: '55' }, { in: '0', out: '0' }, { in: '100000', out: '5000050000' }],
  },
  {
    id: 'triangle', subject: 'c', topic: 'loops',
    title: { uk: 'Трикутник із зірочок', en: 'Star triangle' },
    task: { uk: 'Прочитайте n і виведіть n рядків: у рядку i — i зірочок `*`.', en: 'Read n and print n lines: line i has i stars `*`.' },
    hints: { uk: ['Два вкладені цикли: зовнішній по рядках, внутрішній друкує зірочки.'], en: ['Two nested loops: the outer for lines, the inner prints stars.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    for (int i = 1; i <= n; i++) {\n        for (int j = 0; j < i; j++) printf("*");\n        printf("\\n");\n    }\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '3', out: '*\n**\n***' }, { in: '1', out: '*' }, { in: '5', out: '*\n**\n***\n****\n*****' }],
  },
  {
    id: 'array-max', subject: 'c', topic: 'arrays',
    title: { uk: 'Максимум масиву та його індекс', en: 'Array maximum and its index' },
    task: { uk: 'Перший рядок — n (1 ≤ n ≤ 1000), другий — n цілих чисел. Виведіть найбільше число та індекс його першої появи (з 0).', en: 'First line: n (1 ≤ n ≤ 1000); second: n integers. Print the largest number and the index of its first occurrence (from 0).' },
    hints: { uk: ['Почніть з `max = a[0]`, `idx = 0`; оновлюйте лише при строго більшому значенні.'], en: ['Start with `max = a[0]`, `idx = 0`; update only on a strictly larger value.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n, a[1000];\n    scanf("%d", &n);\n    for (int i = 0; i < n; i++) scanf("%d", &a[i]);\n    int idx = 0;\n    for (int i = 1; i < n; i++) if (a[i] > a[idx]) idx = i;\n    printf("%d %d\\n", a[idx], idx);\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '5\n3 9 2 9 1', out: '9 1' }, { in: '1\n-4', out: '-4 0' }, { in: '4\n-5 -2 -9 -2', out: '-2 1' }, { in: '3\n7 8 9', out: '9 2' }],
  },
  {
    id: 'reverse-array', subject: 'c', topic: 'arrays',
    title: { uk: 'Розвернути масив', en: 'Reverse an array' },
    task: { uk: 'Прочитайте n і n чисел, виведіть їх у зворотному порядку через пробіл.', en: 'Read n and n numbers, print them in reverse order separated by spaces.' },
    hints: { uk: ['Цикл від `n - 1` до `0`. Пробіл друкуйте між числами, не після останнього.'], en: ['Loop from `n - 1` down to `0`. Print a space between numbers, not after the last.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n, a[1000];\n    scanf("%d", &n);\n    for (int i = 0; i < n; i++) scanf("%d", &a[i]);\n    for (int i = n - 1; i >= 0; i--) printf(i ? "%d " : "%d\\n", a[i]);\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '5\n1 2 3 4 5', out: '5 4 3 2 1' }, { in: '1\n42', out: '42' }, { in: '3\n-1 0 1', out: '1 0 -1' }],
  },
  {
    id: 'factorial', subject: 'c', topic: 'functions',
    title: { uk: 'Функція факторіала', en: 'Factorial function' },
    task: { uk: 'Напишіть функцію `long long fact(int n)` і виведіть n! для прочитаного n (0 ≤ n ≤ 20).', en: 'Write `long long fact(int n)` and print n! for the given n (0 ≤ n ≤ 20).' },
    hints: { uk: ['0! = 1. 20! вміщується в `long long`.'], en: ['0! = 1. 20! fits in `long long`.'] },
    starter: '#include <stdio.h>\n\nlong long fact(int n) {\n    \n}\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    printf("%lld\\n", fact(n));\n    return 0;\n}\n',
    solution: '#include <stdio.h>\n\nlong long fact(int n) {\n    long long r = 1;\n    for (int i = 2; i <= n; i++) r *= i;\n    return r;\n}\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    printf("%lld\\n", fact(n));\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '5', out: '120' }, { in: '0', out: '1' }, { in: '1', out: '1' }, { in: '20', out: '2432902008176640000' }],
  },
  {
    id: 'swap', subject: 'c', topic: 'pointers',
    title: { uk: 'Обмін через вказівники', en: 'Swap via pointers' },
    task: { uk: 'Допишіть `void swap(int *a, int *b)`, щоб вона міняла значення місцями.', en: 'Complete `void swap(int *a, int *b)` so it swaps the values.' },
    hints: {
      uk: ['Функція отримує адреси змінних, тож змінювати треба значення за адресами: `*a`, `*b`.', 'Щоб не втратити одне значення, збережіть його в тимчасовій змінній `int t`.'],
      en: ['The function receives addresses, so change the values at those addresses: `*a`, `*b`.', 'To avoid losing one value, keep it in a temporary variable `int t`.'],
    },
    must: [{ re: 'void\\s+swap\\s*\\(\\s*int\\s*\\*', msg: { uk: 'Залиште функцію `void swap(int *a, int *b)`: вправа саме про вказівники.', en: 'Keep the function `void swap(int *a, int *b)`: the exercise is about pointers.' } }, { re: 'swap\\s*\\(\\s*&', msg: { uk: 'Викличте `swap(&x, &y)` з `main`.', en: 'Call `swap(&x, &y)` from `main`.' } }],
    starter: '#include <stdio.h>\n\nvoid swap(int *a, int *b) {\n    \n}\n\nint main(void) {\n    int x, y;\n    scanf("%d %d", &x, &y);\n    swap(&x, &y);\n    printf("%d %d\\n", x, y);\n    return 0;\n}\n',
    solution: '#include <stdio.h>\n\nvoid swap(int *a, int *b) {\n    int t = *a;\n    *a = *b;\n    *b = t;\n}\n\nint main(void) {\n    int x, y;\n    scanf("%d %d", &x, &y);\n    swap(&x, &y);\n    printf("%d %d\\n", x, y);\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '1 2', out: '2 1' }, { in: '5 5', out: '5 5' }, { in: '-3 8', out: '8 -3' }],
  },
  {
    id: 'count-vowels', subject: 'c', topic: 'strings',
    title: { uk: 'Голосні в слові', en: 'Vowels in a word' },
    task: { uk: 'Прочитайте одне слово (латиниця, до 100 символів) і виведіть кількість голосних a, e, i, o, u (великих і малих).', en: 'Read one word (Latin letters, up to 100 chars) and print the number of vowels a, e, i, o, u (any case).' },
    hints: { uk: ['`tolower` з `<ctype.h>` і `strchr("aeiou", c)`.'], en: ['`tolower` from `<ctype.h>` and `strchr("aeiou", c)`.'] },
    starter: '#include <stdio.h>\n#include <string.h>\n#include <ctype.h>\n\nint main(void) {\n    char w[101];\n    scanf("%100s", w);\n    \n    return 0;\n}\n',
    solution: '#include <stdio.h>\n#include <string.h>\n#include <ctype.h>\n\nint main(void) {\n    char w[101];\n    scanf("%100s", w);\n    int n = 0;\n    for (size_t i = 0; w[i]; i++)\n        if (strchr("aeiou", tolower((unsigned char)w[i]))) n++;\n    printf("%d\\n", n);\n    return 0;\n}\n',
    sample: 1, tests: [{ in: 'Programming', out: '3' }, { in: 'xyz', out: '0' }, { in: 'AEIOUaeiou', out: '10' }, { in: 'KPI', out: '1' }],
  },
  {
    id: 'struct-point', subject: 'c', topic: 'structs',
    title: { uk: 'Відстань між точками', en: 'Distance between points' },
    task: { uk: 'Опишіть `struct Point { double x, y; }`, прочитайте дві точки й виведіть відстань між ними з трьома знаками після коми.', en: 'Define `struct Point { double x, y; }`, read two points and print the distance with three decimals.' },
    hints: { uk: ['`sqrt(dx*dx + dy*dy)` з `<math.h>`; читайте `%lf`.'], en: ['`sqrt(dx*dx + dy*dy)` from `<math.h>`; read with `%lf`.'] },
    starter: '#include <stdio.h>\n#include <math.h>\n\nint main(void) {\n    \n    return 0;\n}\n',
    solution: '#include <stdio.h>\n#include <math.h>\n\nstruct Point { double x, y; };\n\ndouble dist(struct Point a, struct Point b) {\n    double dx = a.x - b.x, dy = a.y - b.y;\n    return sqrt(dx * dx + dy * dy);\n}\n\nint main(void) {\n    struct Point a, b;\n    scanf("%lf %lf %lf %lf", &a.x, &a.y, &b.x, &b.y);\n    printf("%.3f\\n", dist(a, b));\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '0 0 3 4', out: '5.000' }, { in: '1 1 1 1', out: '0.000' }, { in: '-1 -1 2 3', out: '5.000' }, { in: '0.5 0 0 0.5', out: '0.707' }],
  },
  {
    id: 'dyn-array', subject: 'c', topic: 'dynamic-memory',
    title: { uk: 'Динамічний масив', en: 'Dynamic array' },
    task: { uk: 'Прочитайте n (до 10⁶), потім n чисел. Виділіть пам’ять `malloc`, виведіть суму чисел більших за середнє (як ціле), звільніть пам’ять.', en: 'Read n (up to 10⁶), then n numbers. Allocate with `malloc`, print the sum of numbers greater than the average (integer), free the memory.' },
    hints: { uk: ['Порівнюйте `a[i] * n > total`, щоб уникнути дробів. Суму тримайте в `long long`.'], en: ['Compare `a[i] * n > total` to avoid fractions. Keep sums in `long long`.'] },
    starter: '#include <stdio.h>\n#include <stdlib.h>\n\nint main(void) {\n    \n    return 0;\n}\n',
    solution: '#include <stdio.h>\n#include <stdlib.h>\n\nint main(void) {\n    int n;\n    if (scanf("%d", &n) != 1 || n <= 0) return 1;\n    long long *a = malloc(n * sizeof *a);\n    if (!a) return 1;\n    long long total = 0;\n    for (int i = 0; i < n; i++) { scanf("%lld", &a[i]); total += a[i]; }\n    long long s = 0;\n    for (int i = 0; i < n; i++) if (a[i] * n > total) s += a[i];\n    printf("%lld\\n", s);\n    free(a);\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '4\n1 2 3 10', out: '10' }, { in: '3\n5 5 5', out: '0' }, { in: '5\n-1 -2 -3 4 5', out: '9' }],
  },
  {
    id: 'bubble-sort', subject: 'asd', topic: 'sorting',
    title: { uk: 'Сортування бульбашкою', en: 'Bubble sort' },
    task: { uk: 'Прочитайте n і n цілих чисел, відсортуйте за зростанням бульбашкою й виведіть через пробіл.', en: 'Read n and n integers, sort ascending with bubble sort and print separated by spaces.' },
    mustNot: [{ re: 'qsort\\s*\\(', msg: { uk: 'Тут треба написати бульбашку самостійно, без `qsort`.', en: 'Write bubble sort yourself here, without `qsort`.' } }],
    hints: { uk: ['Після проходу i найбільший елемент «спливає» в кінець — внутрішній цикл до `n - 1 - i`.'], en: ['After pass i the largest element bubbles to the end, so the inner loop goes to `n - 1 - i`.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n, a[10000];\n    scanf("%d", &n);\n    for (int i = 0; i < n; i++) scanf("%d", &a[i]);\n    for (int i = 0; i < n - 1; i++)\n        for (int j = 0; j < n - 1 - i; j++)\n            if (a[j] > a[j + 1]) { int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t; }\n    for (int i = 0; i < n; i++) printf(i + 1 < n ? "%d " : "%d\\n", a[i]);\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '5\n5 1 4 2 8', out: '1 2 4 5 8' }, { in: '1\n7', out: '7' }, { in: '6\n3 -1 3 0 -1 2', out: '-1 -1 0 2 3 3' }],
  },
  {
    id: 'binary-search', subject: 'asd', topic: 'searching',
    title: { uk: 'Бінарний пошук', en: 'Binary search' },
    task: { uk: 'Дано відсортований масив з n чисел і q запитів. Для кожного запиту x виведіть індекс x у масиві (з 0) або -1.', en: 'Given a sorted array of n numbers and q queries, print the index of each x (from 0) or -1.' },
    hints: {
      uk: ['Тримайте межі `lo` і `hi` ділянки, де ще може бути x, і щоразу дивіться на середину.', 'Середину рахуйте як `lo + (hi - lo) / 2`; якщо `a[mid] < x`, пошук іде праворуч.'],
      en: ['Keep bounds `lo` and `hi` of the part where x can still be, and look at the middle each time.', 'Compute the middle as `lo + (hi - lo) / 2`; if `a[mid] < x`, search to the right.'],
    },
    must: [{ re: '(lo|left|l)\\s*<=?\\s*(hi|right|r)', msg: { uk: 'Потрібен саме бінарний пошук: цикл, що звужує межі `lo`/`hi`.', en: 'Use binary search: a loop that narrows the bounds `lo`/`hi`.' } }],
    mustNot: [{ re: 'bsearch\\s*\\(', msg: { uk: 'Напишіть пошук самі, без `bsearch`.', en: 'Write the search yourself, without `bsearch`.' } }],
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n, q, a[100000];\n    scanf("%d", &n);\n    for (int i = 0; i < n; i++) scanf("%d", &a[i]);\n    scanf("%d", &q);\n    while (q--) {\n        int x, lo = 0, hi = n - 1, ans = -1;\n        scanf("%d", &x);\n        while (lo <= hi) {\n            int mid = lo + (hi - lo) / 2;\n            if (a[mid] == x) { ans = mid; break; }\n            if (a[mid] < x) lo = mid + 1; else hi = mid - 1;\n        }\n        printf("%d\\n", ans);\n    }\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '5\n1 3 5 7 9\n3\n7 1 4', out: '3\n0\n-1' }, { in: '1\n5\n2\n5 6', out: '0\n-1' }, { in: '4\n-8 -2 0 11\n2\n11 -8', out: '3\n0' }],
  },
];

export const exerciseById = (id: string) => EXERCISES.find((e) => e.id === id);
