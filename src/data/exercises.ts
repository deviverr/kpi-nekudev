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

/** Deterministic pseudo-random generator for the large hidden tests (the same data on every build). */
function lcg(seed: number) {
  let s = seed >>> 0;
  return (mod: number) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) % mod; };
}
const asc = (x: number, y: number) => x - y;
const randArr = (seed: number, n: number, mod: number) => { const r = lcg(seed); return Array.from({ length: n }, () => r(mod)); };
/** n numbers to sort: input "n\na…", output sorted. */
function bigSort(seed: number, n: number, mod: number) {
  const a = randArr(seed, n, mod);
  return { in: `${n}\n${a.join(' ')}`, out: [...a].sort(asc).join(' ') };
}
function bigKSmallest(seed: number, n: number, k: number, mod: number) {
  const a = randArr(seed, n, mod);
  return { in: `${n} ${k}\n${a.join(' ')}`, out: [...a].sort(asc).slice(0, k).join(' ') };
}
function bigStable(seed: number, n: number) {
  const r = lcg(seed);
  const recs = Array.from({ length: n }, (_, i) => ({ k: r(101), id: i + 1 }));
  const out = [...recs].sort((x, y) => x.k - y.k || x.id - y.id); // ids grow with input order, so this is the stable order
  return { in: `${n}\n${recs.map((x) => `${x.k} ${x.id}`).join('\n')}`, out: out.map((x) => x.id).join(' ') };
}
/** Dijkstra trap: the shortest path 1 → n → n−1 → … → 2 runs against vertex order, and every direct edge 1–v is heavier. */
function reverseChain(n: number) {
  const edges: string[] = [];
  for (let v = n; v > 2; v--) edges.push(`${v} ${v - 1} 1`);
  edges.push(`1 ${n} 1`);
  for (let v = 2; v < n; v++) edges.push(`1 ${v} 1000`);
  const d = Array.from({ length: n }, (_, i) => (i === 0 ? 0 : n + 1 - (i + 1)));
  return { in: `${n} ${edges.length} 1\n${edges.join('\n')}`, out: d.join(' ') };
}
function bigChain(n: number, len: number) {
  const edges = Array.from({ length: len }, (_, i) => `${i + 1} ${i + 2}`);
  return { in: `${n} ${len}\n${edges.join('\n')}\n1 ${len + 1}`, out: String(len) };
}
function bigPairs(n: number, x: number) {
  const a = Array.from({ length: n }, (_, i) => 2 * i + 1);
  let c = 0;
  for (let lo = 0, hi = n - 1; lo < hi;) { const s = a[lo]! + a[hi]!; if (s === x) { c++; lo++; hi--; } else if (s < x) lo++; else hi--; }
  return { in: `${n} ${x}\n${a.join(' ')}`, out: String(c) };
}
function bigPrefix(seed: number, n: number, q: number) {
  const r = lcg(seed);
  const a = Array.from({ length: n }, () => r(10));
  const p = [0]; a.forEach((v, i) => p.push(p[i]! + v));
  const qs: string[] = [], out: number[] = [];
  for (let i = 0; i < q; i++) { let l = 1 + r(n), rr = 1 + r(n); if (l > rr) [l, rr] = [rr, l]; qs.push(`${l} ${rr}`); out.push(p[rr]! - p[l - 1]!); }
  return { in: `${n} ${q}\n${a.join(' ')}\n${qs.join('\n')}`, out: out.join('\n') };
}
/** Sorted array with many duplicates and queries for the first occurrence (lower bound); a linear scan is too slow. */
function bigLowerBound(seed: number, n: number, q: number) {
  const r = lcg(seed);
  const a = Array.from({ length: n }, () => r(40000) * 25000).sort(asc);
  const qs: number[] = [], out: number[] = [];
  for (let i = 0; i < q; i++) {
    const x = i % 3 === 2 ? r(40000) * 25000 + 1 : a[r(n)]!;
    let lo = 0, hi = n;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (a[mid]! < x) lo = mid + 1; else hi = mid; }
    qs.push(x); out.push(lo < n && a[lo] === x ? lo : -1);
  }
  return { in: `${n}\n${a.join(' ')}\n${q}\n${qs.join(' ')}`, out: out.join('\n') };
}
const NO_QSORT: Rule = { re: '\\bqsort\\s*\\(', msg: { uk: 'Тут алгоритм треба написати самостійно, без `qsort`.', en: 'Write the algorithm yourself here, without `qsort`.' } };
const NO_ARRAYS: Rule = { re: '\\[', msg: { uk: 'Без масивів: вправа про структуру з вказівниками, тож дані мають жити у вузлах.', en: 'No arrays: the exercise is about a pointer-linked structure, so the data must live in nodes.' } };
/** Dijkstra: one condition both skips processed vertices and compares a distance with the current minimum (`d[v] < d[u]`, `d[v] < best`). */
const DONE = '!\\s*(?:done|used|visited|vis|closed|fixed|processed)\\s*\\[[^\\]]*\\]';
const LESS_MIN = '\\w+\\s*\\[[^\\]]*\\]\\s*<=?\\s*(?:\\w+\\s*\\[|(?:min|best|mn|lo)\\w*)';
const DIJKSTRA_MIN = `${DONE}[^;{}]*${LESS_MIN}|${LESS_MIN}[^;{}]*${DONE}`;
/** Source contains `re` at least `k` times (linear-time regex, no nested backtracking). */
const times = (re: string, k: number) => `^(?:(?:(?!${re})[\\s\\S])*${re}){${k}}`;

export const EXERCISES: Exercise[] = [
  {
    id: 'hello', subject: 'c', topic: 'first-program',
    title: { uk: 'Привітання', en: 'Greeting' },
    task: { uk: 'Виведіть рядок `Hello, KPI!` і перехід на новий рядок.', en: 'Print the line `Hello, KPI!` followed by a newline.' },
    hints: { uk: ['Рядок виводить функція `printf` з `<stdio.h>`; текст береться в подвійні лапки.', 'printf("…\\n");'], en: ['The line is printed by `printf` from `<stdio.h>`; the text goes in double quotes.', 'printf("…\\n");'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    printf("Hello, KPI!\\n");\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '', out: 'Hello, KPI!\n' }],
  },
  {
    id: 'sum-two', subject: 'c', topic: 'input-output',
    title: { uk: 'Сума двох чисел', en: 'Sum of two numbers' },
    task: { uk: 'Прочитайте два цілі числа `a` і `b` та виведіть їхню суму.', en: 'Read two integers `a` and `b` and print their sum.' },
    hints: { uk: ['Спершу оголосіть дві змінні типу `int`, потім прочитайте їх одним викликом `scanf`.', 'scanf("%d %d", &a, &b); — не забудьте `&`.'], en: ['First declare two `int` variables, then read both with one `scanf` call.', 'scanf("%d %d", &a, &b); — do not forget `&`.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int a, b;\n    scanf("%d %d", &a, &b);\n    printf("%d\\n", a + b);\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '2 3', out: '5' }, { in: '-7 7', out: '0' }, { in: '1000000 2000000', out: '3000000' }, { in: '-5 -6', out: '-11' }],
  },
  {
    id: 'average', subject: 'c', topic: 'operators',
    title: { uk: 'Середнє арифметичне', en: 'Average' },
    task: { uk: 'Прочитайте три цілі числа й виведіть їхнє середнє з двома знаками після коми.', en: 'Read three integers and print their average with two digits after the point.' },
    hints: { uk: ['Сума трьох чисел, поділена на 3 — це середнє; подумайте, якого типу буде результат ділення.', 'Ціле ділення відкидає дробову частину: поділіть на `3.0` або приведіть до `double`. Формат `%.2f`.'], en: ['The sum of the three numbers divided by 3 is the average; think about the type of the division result.', 'Integer division drops the fraction: divide by `3.0` or cast to `double`. Format `%.2f`.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int a, b, c;\n    scanf("%d %d %d", &a, &b, &c);\n    printf("%.2f\\n", (a + b + c) / 3.0);\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '1 2 3', out: '2.00' }, { in: '1 2 2', out: '1.67' }, { in: '-1 0 0', out: '-0.33' }, { in: '100 100 101', out: '100.33' }],
  },
  {
    id: 'even-odd', subject: 'c', topic: 'conditions',
    title: { uk: 'Парне чи непарне', en: 'Even or odd' },
    task: { uk: 'Прочитайте ціле число й виведіть `even`, якщо воно парне, інакше `odd`.', en: 'Read an integer and print `even` if it is even, otherwise `odd`.' },
    hints: { uk: ['Парне число ділиться на 2 без остачі. Яка операція в C дає остачу?', 'Остача від ділення: `n % 2 == 0`. Для від’ємних `-3 % 2` дорівнює `-1`, не `1`.'], en: ['An even number divides by 2 with no remainder. Which C operator gives the remainder?', 'Remainder: `n % 2 == 0`. For negatives `-3 % 2` is `-1`, not `1`.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    if (n % 2 == 0) printf("even\\n");\n    else printf("odd\\n");\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '4', out: 'even' }, { in: '7', out: 'odd' }, { in: '0', out: 'even' }, { in: '-3', out: 'odd' }, { in: '-10', out: 'even' }],
  },
  {
    id: 'max-three', subject: 'c', topic: 'conditions',
    title: { uk: 'Найбільше з трьох', en: 'Largest of three' },
    task: { uk: 'Прочитайте три цілі числа й виведіть найбільше.', en: 'Read three integers and print the largest.' },
    hints: { uk: ['Не треба перебирати всі шість порядків: досить пам’ятати найбільше з уже переглянутих чисел.', 'Заведіть `max = a`, потім порівняйте з `b` і `c`.'], en: ['No need to try all six orders: just remember the largest of the numbers seen so far.', 'Start with `max = a`, then compare with `b` and `c`.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int a, b, c;\n    scanf("%d %d %d", &a, &b, &c);\n    int max = a;\n    if (b > max) max = b;\n    if (c > max) max = c;\n    printf("%d\\n", max);\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '1 5 3', out: '5' }, { in: '9 2 3', out: '9' }, { in: '-1 -5 -3', out: '-1' }, { in: '4 4 4', out: '4' }, { in: '1 2 8', out: '8' }],
  },
  {
    id: 'sum-to-n', subject: 'c', topic: 'loops',
    title: { uk: 'Сума від 1 до n', en: 'Sum from 1 to n' },
    task: { uk: 'Прочитайте n (0 ≤ n ≤ 100000) і виведіть 1 + 2 + … + n. Увага: сума може не вміститися в int.', en: 'Read n (0 ≤ n ≤ 100000) and print 1 + 2 + … + n. Note: the sum may not fit in an int.' },
    hints: { uk: ['Заведіть змінну-суму, що дорівнює 0, і в циклі від 1 до n додавайте до неї лічильник.', 'Для n = 100000 сума більша за 2³¹ − 1 — використайте `long long` і `%lld`.'], en: ['Start a sum variable at 0 and add the counter to it in a loop from 1 to n.', 'For n = 100000 the sum exceeds 2³¹ − 1: use `long long` and `%lld`.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    long long s = 0;\n    for (int i = 1; i <= n; i++) s += i;\n    printf("%lld\\n", s);\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '3', out: '6' }, { in: '10', out: '55' }, { in: '0', out: '0' }, { in: '100000', out: '5000050000' }],
  },
  {
    id: 'triangle', subject: 'c', topic: 'loops',
    title: { uk: 'Трикутник із зірочок', en: 'Star triangle' },
    task: { uk: 'Прочитайте n і виведіть n рядків: у рядку i — i зірочок `*`.', en: 'Read n and print n lines: line i has i stars `*`.' },
    hints: { uk: ['Рядок i складається з i зірочок і переходу на новий рядок.', 'Два вкладені цикли: зовнішній по рядках, внутрішній друкує зірочки.'], en: ['Line i consists of i stars followed by a newline.', 'Two nested loops: the outer for lines, the inner prints stars.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    for (int i = 1; i <= n; i++) {\n        for (int j = 0; j < i; j++) printf("*");\n        printf("\\n");\n    }\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '3', out: '*\n**\n***' }, { in: '1', out: '*' }, { in: '5', out: '*\n**\n***\n****\n*****' }],
  },
  {
    id: 'digit-sum', subject: 'c', topic: 'loops',
    title: { uk: 'Сума цифр', en: 'Sum of digits' },
    task: { uk: 'Прочитайте ціле число n (0 ≤ n ≤ 10⁹) і виведіть суму його цифр.', en: 'Read an integer n (0 ≤ n ≤ 10⁹) and print the sum of its digits.' },
    hints: {
      uk: ['Останню цифру числа дає остача від ділення на 10.', 'У циклі `while (n > 0)` додавайте `n % 10` до суми й відкидайте останню цифру: `n /= 10`. Для n = 0 цикл не виконається жодного разу — і відповідь 0 правильна.'],
      en: ['The last digit of a number is the remainder after dividing by 10.', 'In a `while (n > 0)` loop add `n % 10` to the sum and drop the last digit with `n /= 10`. For n = 0 the loop never runs, and 0 is the right answer.'],
    },
    must: [{ re: '\\b(while|for)\\s*\\(', msg: { uk: 'Вправа про цикли: розберіть число на цифри в циклі.', en: 'This exercise is about loops: split the number into digits in a loop.' } }],
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    int s = 0;\n    while (n > 0) {\n        s += n % 10;\n        n /= 10;\n    }\n    printf("%d\\n", s);\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '12345', out: '15' }, { in: '7', out: '7' }, { in: '0', out: '0' }, { in: '1000000000', out: '1' }, { in: '999999999', out: '81' }],
  },
  {
    id: 'divisors', subject: 'c', topic: 'loops',
    title: { uk: 'Дільники числа', en: 'Divisors of a number' },
    task: { uk: 'Прочитайте n (1 ≤ n ≤ 10⁶) і виведіть усі його натуральні дільники за зростанням через пробіл.', en: 'Read n (1 ≤ n ≤ 10⁶) and print all its positive divisors in increasing order, separated by spaces.' },
    hints: {
      uk: ['Число d — дільник n, якщо n ділиться на d без остачі.', 'Переберіть d від 1 до n циклом `for` і друкуйте ті d, для яких `n % d == 0`. Пробіл ставте між числами, не після останнього (останній дільник — саме n).'],
      en: ['A number d divides n if n divided by d leaves no remainder.', 'Loop d from 1 to n with `for` and print each d with `n % d == 0`. Put a space between numbers, not after the last one (the last divisor is n itself).'],
    },
    must: [{ re: '\\b(while|for)\\s*\\(', msg: { uk: 'Вправа про цикли: переберіть кандидати в циклі.', en: 'This exercise is about loops: try the candidates in a loop.' } }],
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    for (int d = 1; d < n; d++)\n        if (n % d == 0) printf("%d ", d);\n    printf("%d\\n", n);\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '12', out: '1 2 3 4 6 12' }, { in: '1', out: '1' }, { in: '13', out: '1 13' }, { in: '36', out: '1 2 3 4 6 9 12 18 36' }, { in: '1000000', out: '1 2 4 5 8 10 16 20 25 32 40 50 64 80 100 125 160 200 250 320 400 500 625 800 1000 1250 1600 2000 2500 3125 4000 5000 6250 8000 10000 12500 15625 20000 25000 31250 40000 50000 62500 100000 125000 200000 250000 500000 1000000' }],
  },
  {
    id: 'array-max', subject: 'c', topic: 'arrays',
    title: { uk: 'Максимум масиву та його індекс', en: 'Array maximum and its index' },
    task: { uk: 'Перший рядок — n (1 ≤ n ≤ 1000), другий — n цілих чисел. Виведіть найбільше число та індекс його першої появи (з 0).', en: 'First line: n (1 ≤ n ≤ 1000); second: n integers. Print the largest number and the index of its first occurrence (from 0).' },
    hints: { uk: ['Спершу прочитайте всі n чисел у масив, потім пройдіть його ще раз.', 'Почніть з `max = a[0]`, `idx = 0`; оновлюйте лише при строго більшому значенні.'], en: ['First read all n numbers into an array, then walk through it again.', 'Start with `max = a[0]`, `idx = 0`; update only on a strictly larger value.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n, a[1000];\n    scanf("%d", &n);\n    for (int i = 0; i < n; i++) scanf("%d", &a[i]);\n    int idx = 0;\n    for (int i = 1; i < n; i++) if (a[i] > a[idx]) idx = i;\n    printf("%d %d\\n", a[idx], idx);\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '5\n3 9 2 9 1', out: '9 1' }, { in: '1\n-4', out: '-4 0' }, { in: '4\n-5 -2 -9 -2', out: '-2 1' }, { in: '3\n7 8 9', out: '9 2' }],
  },
  {
    id: 'reverse-array', subject: 'c', topic: 'arrays',
    title: { uk: 'Розвернути масив', en: 'Reverse an array' },
    task: { uk: 'Прочитайте n (1 ≤ n ≤ 1000) і n цілих чисел, виведіть їх у зворотному порядку через пробіл.', en: 'Read n (1 ≤ n ≤ 1000) and n integers, print them in reverse order separated by spaces.' },
    hints: { uk: ['Числа треба запам’ятати в масиві: вивести їх можна лише після того, як прочитано останнє.', 'Цикл від `n - 1` до `0`. Пробіл друкуйте між числами, не після останнього.'], en: ['Store the numbers in an array: you can print them only after the last one has been read.', 'Loop from `n - 1` down to `0`. Print a space between numbers, not after the last.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n, a[1000];\n    scanf("%d", &n);\n    for (int i = 0; i < n; i++) scanf("%d", &a[i]);\n    for (int i = n - 1; i >= 0; i--) printf(i ? "%d " : "%d\\n", a[i]);\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '5\n1 2 3 4 5', out: '5 4 3 2 1' }, { in: '1\n42', out: '42' }, { in: '3\n-1 0 1', out: '1 0 -1' }],
  },
  {
    id: 'factorial', subject: 'c', topic: 'functions',
    title: { uk: 'Функція факторіала', en: 'Factorial function' },
    task: { uk: 'Напишіть функцію `long long fact(int n)` і виведіть n! для прочитаного n (0 ≤ n ≤ 20).', en: 'Write `long long fact(int n)` and print n! for the given n (0 ≤ n ≤ 20).' },
    hints: { uk: ['n! = 1 · 2 · … · n: заведіть добуток, що дорівнює 1, і множте його в циклі.', '0! = 1. 20! вміщується в `long long`.'], en: ['n! = 1 · 2 · … · n: start a product at 1 and multiply it in a loop.', '0! = 1. 20! fits in `long long`.'] },
    starter: '#include <stdio.h>\n\nlong long fact(int n) {\n    \n}\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    printf("%lld\\n", fact(n));\n    return 0;\n}\n',
    solution: '#include <stdio.h>\n\nlong long fact(int n) {\n    long long r = 1;\n    for (int i = 2; i <= n; i++) r *= i;\n    return r;\n}\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    printf("%lld\\n", fact(n));\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '5', out: '120' }, { in: '0', out: '1' }, { in: '1', out: '1' }, { in: '20', out: '2432902008176640000' }],
  },
  {
    id: 'is-prime', subject: 'c', topic: 'functions',
    title: { uk: 'Функція «просте число»', en: 'Prime check function' },
    task: { uk: 'Напишіть функцію `int is_prime(int n)`, що повертає 1, якщо n просте, і 0 інакше. Для прочитаного n (0 ≤ n ≤ 10⁹) виведіть `yes` або `no`. Числа 0 і 1 не прості.', en: 'Write `int is_prime(int n)` that returns 1 if n is prime and 0 otherwise. For the given n (0 ≤ n ≤ 10⁹) print `yes` or `no`. 0 and 1 are not prime.' },
    hints: {
      uk: ['Просте число має рівно два дільники: 1 і себе. Спершу окремо поверніть 0 для n < 2.', 'Шукайте дільник d від 2, поки `d <= n / d` (тобто d² ≤ n): якщо дільника до √n немає, то його немає взагалі. Перебір до n для 10⁹ надто повільний.'],
      en: ['A prime has exactly two divisors: 1 and itself. First return 0 for n < 2 as a special case.', 'Look for a divisor d from 2 while `d <= n / d` (that is, d² ≤ n): if there is none up to √n, there is none at all. Trying every d up to n is too slow for 10⁹.'],
    },
    must: [
      { re: 'int\\s+is_prime\\s*\\(\\s*int\\s+\\w+\\s*\\)', msg: { uk: 'Залиште функцію `int is_prime(int n)`: вправа про функції.', en: 'Keep the function `int is_prime(int n)`: the exercise is about functions.' } },
      { re: times('is_prime\\s*\\(', 2), msg: { uk: 'Викличте `is_prime` з `main`.', en: 'Call `is_prime` from `main`.' } },
    ],
    starter: '#include <stdio.h>\n\nint is_prime(int n) {\n    \n}\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    printf("%s\\n", is_prime(n) ? "yes" : "no");\n    return 0;\n}\n',
    solution: '#include <stdio.h>\n\nint is_prime(int n) {\n    if (n < 2) return 0;\n    for (int d = 2; d <= n / d; d++)\n        if (n % d == 0) return 0;\n    return 1;\n}\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    printf("%s\\n", is_prime(n) ? "yes" : "no");\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '7', out: 'yes' }, { in: '12', out: 'no' }, { in: '1', out: 'no' }, { in: '0', out: 'no' }, { in: '2', out: 'yes' }, { in: '49', out: 'no' }, { in: '999999937', out: 'yes' }, { in: '999999999', out: 'no' }],
  },
  {
    id: 'gcd-func', subject: 'c', topic: 'functions',
    title: { uk: 'Функція НСД', en: 'GCD function' },
    task: { uk: 'Напишіть функцію `int gcd(int a, int b)`, що повертає найбільший спільний дільник. Прочитайте a і b (0 ≤ a, b ≤ 10⁹, не обидва нулі) і виведіть НСД.', en: 'Write `int gcd(int a, int b)` that returns the greatest common divisor. Read a and b (0 ≤ a, b ≤ 10⁹, not both zero) and print their GCD.' },
    hints: {
      uk: ['Алгоритм Евкліда: НСД(a, b) = НСД(b, a mod b), а НСД(a, 0) = a.', 'Поки `b != 0`, замінюйте пару (a, b) на (b, a % b) — через тимчасову змінну. Коли b стане 0, відповідь — a. Перебір усіх дільників до 10⁹ надто повільний.'],
      en: ['Euclid’s algorithm: gcd(a, b) = gcd(b, a mod b), and gcd(a, 0) = a.', 'While `b != 0`, replace the pair (a, b) with (b, a % b) using a temporary variable. When b becomes 0, the answer is a. Trying every divisor up to 10⁹ is too slow.'],
    },
    must: [
      { re: 'int\\s+gcd\\s*\\(\\s*int\\s+\\w+\\s*,\\s*int\\s+\\w+\\s*\\)', msg: { uk: 'Залиште функцію `int gcd(int a, int b)`: вправа про функції.', en: 'Keep the function `int gcd(int a, int b)`: the exercise is about functions.' } },
      { re: times('gcd\\s*\\(', 2), msg: { uk: 'Викличте `gcd` з `main`.', en: 'Call `gcd` from `main`.' } },
    ],
    starter: '#include <stdio.h>\n\nint gcd(int a, int b) {\n    \n}\n\nint main(void) {\n    int a, b;\n    scanf("%d %d", &a, &b);\n    printf("%d\\n", gcd(a, b));\n    return 0;\n}\n',
    solution: '#include <stdio.h>\n\nint gcd(int a, int b) {\n    while (b != 0) {\n        int t = a % b;\n        a = b;\n        b = t;\n    }\n    return a;\n}\n\nint main(void) {\n    int a, b;\n    scanf("%d %d", &a, &b);\n    printf("%d\\n", gcd(a, b));\n    return 0;\n}\n',
    sample: 2, tests: [{ in: '12 18', out: '6' }, { in: '7 13', out: '1' }, { in: '0 5', out: '5' }, { in: '5 0', out: '5' }, { in: '48 180', out: '12' }, { in: '1000000000 999999999', out: '1' }, { in: '1000000000 750000000', out: '250000000' }],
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
    hints: { uk: ['Пройдіть рядок символ за символом до нульового символу `\\0` і рахуйте ті, що є голосними.', '`tolower` з `<ctype.h>` і `strchr("aeiou", c)`.'], en: ['Walk the string character by character up to the null character `\\0` and count the vowels.', '`tolower` from `<ctype.h>` and `strchr("aeiou", c)`.'] },
    starter: '#include <stdio.h>\n#include <string.h>\n#include <ctype.h>\n\nint main(void) {\n    char w[101];\n    scanf("%100s", w);\n    \n    return 0;\n}\n',
    solution: '#include <stdio.h>\n#include <string.h>\n#include <ctype.h>\n\nint main(void) {\n    char w[101];\n    scanf("%100s", w);\n    int n = 0;\n    for (size_t i = 0; w[i]; i++)\n        if (strchr("aeiou", tolower((unsigned char)w[i]))) n++;\n    printf("%d\\n", n);\n    return 0;\n}\n',
    sample: 1, tests: [{ in: 'Programming', out: '3' }, { in: 'xyz', out: '0' }, { in: 'AEIOUaeiou', out: '10' }, { in: 'KPI', out: '1' }],
  },
  {
    id: 'struct-point', subject: 'c', topic: 'structs',
    title: { uk: 'Відстань між точками', en: 'Distance between points' },
    task: { uk: 'Опишіть `struct Point { double x, y; }`, прочитайте дві точки й виведіть відстань між ними з трьома знаками після коми.', en: 'Define `struct Point { double x, y; }`, read two points and print the distance with three decimals.' },
    hints: { uk: ['Відстань між точками — за теоремою Піфагора: катети дорівнюють різницям координат.', '`sqrt(dx*dx + dy*dy)` з `<math.h>`; читайте `%lf`.'], en: ['The distance follows from Pythagoras: the legs are the differences of the coordinates.', '`sqrt(dx*dx + dy*dy)` from `<math.h>`; read with `%lf`.'] },
    starter: '#include <stdio.h>\n#include <math.h>\n\nint main(void) {\n    \n    return 0;\n}\n',
    solution: '#include <stdio.h>\n#include <math.h>\n\nstruct Point { double x, y; };\n\ndouble dist(struct Point a, struct Point b) {\n    double dx = a.x - b.x, dy = a.y - b.y;\n    return sqrt(dx * dx + dy * dy);\n}\n\nint main(void) {\n    struct Point a, b;\n    scanf("%lf %lf %lf %lf", &a.x, &a.y, &b.x, &b.y);\n    printf("%.3f\\n", dist(a, b));\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '0 0 3 4', out: '5.000' }, { in: '1 1 1 1', out: '0.000' }, { in: '-1 -1 2 3', out: '5.000' }, { in: '0.5 0 0 0.5', out: '0.707' }],
  },
  {
    id: 'dyn-array', subject: 'c', topic: 'dynamic-memory',
    title: { uk: 'Динамічний масив', en: 'Dynamic array' },
    task: { uk: 'Прочитайте n (1 ≤ n ≤ 10⁶), потім n цілих чисел. Виділіть пам’ять через `malloc`, виведіть суму чисел, більших за середнє, і звільніть пам’ять.', en: 'Read n (1 ≤ n ≤ 10⁶), then n integers. Allocate with `malloc`, print the sum of the numbers greater than the average, and free the memory.' },
    hints: { uk: ['`malloc(n * sizeof *a)` виділяє місце для n елементів; перевірте, що результат не `NULL`, і в кінці викличте `free`.', 'Порівнюйте `(long long)a[i] * n > total`, щоб уникнути дробів і переповнення `int`. Суму тримайте в `long long`.'], en: ['`malloc(n * sizeof *a)` reserves room for n elements; check the result is not `NULL` and call `free` at the end.', 'Compare `(long long)a[i] * n > total` to avoid fractions and `int` overflow. Keep sums in `long long`.'] },
    starter: '#include <stdio.h>\n#include <stdlib.h>\n\nint main(void) {\n    \n    return 0;\n}\n',
    solution: '#include <stdio.h>\n#include <stdlib.h>\n\nint main(void) {\n    int n;\n    if (scanf("%d", &n) != 1 || n <= 0) return 1;\n    long long *a = malloc(n * sizeof *a);\n    if (!a) return 1;\n    long long total = 0;\n    for (int i = 0; i < n; i++) { scanf("%lld", &a[i]); total += a[i]; }\n    long long s = 0;\n    for (int i = 0; i < n; i++) if (a[i] * n > total) s += a[i];\n    printf("%lld\\n", s);\n    free(a);\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '4\n1 2 3 10', out: '10' }, { in: '3\n5 5 5', out: '0' }, { in: '5\n-1 -2 -3 4 5', out: '9' }],
  },
  {
    id: 'bubble-sort', subject: 'asd', topic: 'sorting',
    title: { uk: 'Сортування бульбашкою', en: 'Bubble sort' },
    task: { uk: 'Прочитайте n (1 ≤ n ≤ 1000) і n цілих чисел, відсортуйте за зростанням бульбашкою й виведіть через пробіл.', en: 'Read n (1 ≤ n ≤ 1000) and n integers, sort ascending with bubble sort and print separated by spaces.' },
    mustNot: [{ re: 'qsort\\s*\\(', msg: { uk: 'Тут треба написати бульбашку самостійно, без `qsort`.', en: 'Write bubble sort yourself here, without `qsort`.' } }],
    hints: { uk: ['Порівнюйте сусідні елементи `a[j]` і `a[j + 1]` і міняйте їх місцями, якщо вони стоять неправильно; повторіть проходи.', 'Після проходу i найбільший елемент «спливає» в кінець — внутрішній цикл до `n - 1 - i`.'], en: ['Compare neighbours `a[j]` and `a[j + 1]` and swap them if they are out of order; repeat the passes.', 'After pass i the largest element bubbles to the end, so the inner loop goes to `n - 1 - i`.'] },
    starter: MAIN,
    solution: '#include <stdio.h>\n\nint main(void) {\n    int n, a[10000];\n    scanf("%d", &n);\n    for (int i = 0; i < n; i++) scanf("%d", &a[i]);\n    for (int i = 0; i < n - 1; i++)\n        for (int j = 0; j < n - 1 - i; j++)\n            if (a[j] > a[j + 1]) { int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t; }\n    for (int i = 0; i < n; i++) printf(i + 1 < n ? "%d " : "%d\\n", a[i]);\n    return 0;\n}\n',
    sample: 1, tests: [{ in: '5\n5 1 4 2 8', out: '1 2 4 5 8' }, { in: '1\n7', out: '7' }, { in: '6\n3 -1 3 0 -1 2', out: '-1 -1 0 2 3 3' }],
  },
  {
    id: 'binary-search', subject: 'asd', topic: 'searching',
    title: { uk: 'Бінарний пошук', en: 'Binary search' },
    task: {
      uk: 'Перший рядок — n (1 ≤ n ≤ 10⁵), другий — n цілих чисел, упорядкованих за неспаданням (за модулем не більше 10⁹; числа можуть повторюватися). Далі — q (1 ≤ q ≤ 10⁵) і q запитів x. Для кожного x виведіть в окремому рядку індекс (з 0) **першої** появи x у масиві або -1, якщо x немає.',
      en: 'First line: n (1 ≤ n ≤ 10⁵); second: n integers in non-decreasing order (absolute value at most 10⁹; values may repeat). Then q (1 ≤ q ≤ 10⁵) and q queries x. For each x print on its own line the index (from 0) of the **first** occurrence of x in the array, or -1 if x is absent.',
    },
    hints: {
      uk: ['Тримайте межі `lo` і `hi` ділянки, де ще може бути x, і щоразу дивіться на середину.', 'Середину рахуйте як `lo + (hi - lo) / 2`; якщо `a[mid] < x`, пошук іде праворуч.', 'Коли `a[mid]` дорівнює x, не зупиняйтеся: перша поява може бути лівіше. Звужуйте пошук до лівої частини разом із `mid`, а наприкінці перевірте, чи на знайденій позиції справді x.'],
      en: ['Keep bounds `lo` and `hi` of the part where x can still be, and look at the middle each time.', 'Compute the middle as `lo + (hi - lo) / 2`; if `a[mid] < x`, search to the right.', 'When `a[mid]` equals x, do not stop: the first occurrence may be further left. Narrow the search to the left part including `mid`, and at the end check that the position you found really holds x.'],
    },
    must: [{ re: '(low|lo|left|l|start|begin)\\s*<=?\\s*(high|hi|right|r|end)', msg: { uk: 'Потрібен саме бінарний пошук: цикл, що звужує межі `lo`/`hi`.', en: 'Use binary search: a loop that narrows the bounds `lo`/`hi`.' } }],
    mustNot: [{ re: 'bsearch\\s*\\(', msg: { uk: 'Напишіть пошук самі, без `bsearch`.', en: 'Write the search yourself, without `bsearch`.' } }],
    starter: MAIN,
    solution: '#include <stdio.h>\n\nstatic int a[100000];\n\nint main(void) {\n    int n, q;\n    scanf("%d", &n);\n    for (int i = 0; i < n; i++) scanf("%d", &a[i]);\n    scanf("%d", &q);\n    while (q--) {\n        int x, lo = 0, hi = n;\n        scanf("%d", &x);\n        while (lo < hi) {\n            int mid = lo + (hi - lo) / 2;\n            if (a[mid] < x) lo = mid + 1; else hi = mid;\n        }\n        printf("%d\\n", lo < n && a[lo] == x ? lo : -1);\n    }\n    return 0;\n}\n',
    sample: 1,
    tests: [
      { in: '5\n1 3 5 7 9\n3\n7 1 4', out: '3\n0\n-1' },
      { in: '1\n5\n2\n5 6', out: '0\n-1' },
      { in: '4\n-8 -2 0 11\n3\n11 -8 -9', out: '3\n0\n-1' },
      { in: '7\n1 2 2 2 2 2 3\n3\n2 1 3', out: '1\n0\n6' },
      { in: '6\n4 4 4 4 4 4\n3\n4 3 5', out: '0\n-1\n-1' },
      { in: '5\n-1000000000 -1000000000 0 1000000000 1000000000\n3\n1000000000 -1000000000 999999999', out: '3\n0\n-1' },
      bigLowerBound(17, 100000, 20000),
    ],
  },
  {
    id: 'ptr-sum', subject: 'c', topic: 'pointers',
    title: { uk: 'Сума масиву через вказівник', en: 'Array sum with a pointer' },
    task: { uk: 'Допишіть `long long sum(const int *a, int n)`, яка повертає суму n елементів, проходячи масив вказівником (`p++`, `*p`) без індексів `a[i]`. Вхідні дані: n (1 ≤ n ≤ 1000) і n цілих чисел.', en: 'Complete `long long sum(const int *a, int n)` that returns the sum of n elements by walking the array with a pointer (`p++`, `*p`), without `a[i]` indexing. Input: n (1 ≤ n ≤ 1000) and n integers.' },
    hints: {
      uk: ['Заведіть вказівник `const int *p = a;` — він показує на поточний елемент.', 'Кінець масиву — адреса `a + n`; цикл іде, поки `p < a + n`, на кожному кроці додайте `*p` і зсуньте `p`.', 'Сума чотирьох чисел по 10⁹ не вміщується в `int` — накопичуйте в `long long`.'],
      en: ['Declare a pointer `const int *p = a;`: it points to the current element.', 'The end of the array is the address `a + n`; loop while `p < a + n`, add `*p` and move `p` on every step.', 'Four numbers of 10⁹ do not fit in `int`: accumulate in `long long`.'],
    },
    must: [{ re: 'long\\s+long\\s+sum\\s*\\(\\s*const\\s+int\\s*\\*\\s*\\w+\\s*,\\s*int\\s+\\w+\\s*\\)', msg: { uk: 'Залиште функцію `long long sum(const int *a, int n)`.', en: 'Keep the function `long long sum(const int *a, int n)`.' } }],
    mustNot: [{ re: 'sum\\s*\\([^)]*\\)\\s*\\{[^}]*\\[', msg: { uk: 'Усередині `sum` не використовуйте `[]`: ідіть вказівником (`*p`, `p++`).', en: 'Do not use `[]` inside `sum`: walk with a pointer (`*p`, `p++`).' } }],
    starter: `#include <stdio.h>

long long sum(const int *a, int n) {

    return 0;
}

int main(void) {
    int n, a[1000];
    scanf("%d", &n);
    for (int i = 0; i < n; i++) scanf("%d", &a[i]);
    printf("%lld\\n", sum(a, n));
    return 0;
}
`,
    solution: `#include <stdio.h>

long long sum(const int *a, int n) {
    long long s = 0;
    for (const int *p = a; p < a + n; p++) s += *p;
    return s;
}

int main(void) {
    int n, a[1000];
    scanf("%d", &n);
    for (int i = 0; i < n; i++) scanf("%d", &a[i]);
    printf("%lld\\n", sum(a, n));
    return 0;
}
`,
    sample: 2, tests: [{ in: '3\n1 2 3', out: '6' }, { in: '1\n-5', out: '-5' }, { in: '4\n1000000000 1000000000 1000000000 1000000000', out: '4000000000' }, { in: '5\n-1 1 -1 1 7', out: '7' }],
  },
  {
    id: 'minmax-out', subject: 'c', topic: 'pointers',
    title: { uk: 'Мінімум і максимум через параметри-вказівники', en: 'Min and max via output parameters' },
    task: { uk: 'Допишіть `void minmax(const int *a, int n, int *mn, int *mx)`: функція записує найменший елемент за адресою `mn`, найбільший — за адресою `mx`. Вхідні дані: n (1 ≤ n ≤ 1000) і n цілих чисел; виведення: `min max`.', en: 'Complete `void minmax(const int *a, int n, int *mn, int *mx)`: it stores the smallest element at the address `mn` and the largest at `mx`. Input: n (1 ≤ n ≤ 1000) and n integers; output: `min max`.' },
    hints: {
      uk: ['`return` повертає лише одне значення; два результати функція записує туди, куди показують `mn` і `mx`.', 'Почніть з першого елемента: і мінімум, і максимум спочатку дорівнюють `a[0]`.', 'Порівнюйте з `*mn` і `*mx`, а не з `mn` і `mx` — це адреси, а не числа.'],
      en: ['`return` gives back only one value; the function writes the two results where `mn` and `mx` point.', 'Start from the first element: both the minimum and the maximum are `a[0]` at first.', 'Compare with `*mn` and `*mx`, not with `mn` and `mx`: those are addresses, not numbers.'],
    },
    must: [
      { re: 'void\\s+minmax\\s*\\(\\s*const\\s+int\\s*\\*\\s*\\w+\\s*,\\s*int\\s+\\w+\\s*,\\s*int\\s*\\*\\s*\\w+\\s*,\\s*int\\s*\\*\\s*\\w+\\s*\\)', msg: { uk: 'Залиште `void minmax(const int *a, int n, int *mn, int *mx)`.', en: 'Keep `void minmax(const int *a, int n, int *mn, int *mx)`.' } },
      { re: 'minmax\\s*\\(\\s*\\w+\\s*,\\s*\\w+\\s*,\\s*&\\s*\\w+\\s*,\\s*&\\s*\\w+\\s*\\)', msg: { uk: 'Викличте `minmax(a, n, &lo, &hi)` з `main`.', en: 'Call `minmax(a, n, &lo, &hi)` from `main`.' } },
      { re: '\\*\\s*\\w+\\s*=[^=]', msg: { uk: 'Запишіть результат через вказівник: `*mn = …`.', en: 'Store the result through the pointer: `*mn = …`.' } },
    ],
    starter: `#include <stdio.h>

void minmax(const int *a, int n, int *mn, int *mx) {

}

int main(void) {
    int n, a[1000];
    scanf("%d", &n);
    for (int i = 0; i < n; i++) scanf("%d", &a[i]);
    int lo, hi;
    minmax(a, n, &lo, &hi);
    printf("%d %d\\n", lo, hi);
    return 0;
}
`,
    solution: `#include <stdio.h>

void minmax(const int *a, int n, int *mn, int *mx) {
    *mn = *mx = a[0];
    for (int i = 1; i < n; i++) {
        if (a[i] < *mn) *mn = a[i];
        if (a[i] > *mx) *mx = a[i];
    }
}

int main(void) {
    int n, a[1000];
    scanf("%d", &n);
    for (int i = 0; i < n; i++) scanf("%d", &a[i]);
    int lo, hi;
    minmax(a, n, &lo, &hi);
    printf("%d %d\\n", lo, hi);
    return 0;
}
`,
    sample: 2, tests: [{ in: '5\n3 9 -2 9 1', out: '-2 9' }, { in: '1\n7', out: '7 7' }, { in: '3\n-5 -5 -5', out: '-5 -5' }, { in: '4\n2147483647 -2147483648 0 5', out: '-2147483648 2147483647' }, { in: '3\n1 2 3', out: '1 3' }],
  },
  {
    id: 'ptr-strlen', subject: 'c', topic: 'pointers',
    title: { uk: 'Довжина рядка проходом вказівника', en: 'String length by a pointer walk' },
    task: { uk: 'Допишіть `size_t my_strlen(const char *s)` без `strlen` і без `[]`: вказівник іде від початку рядка до символу `\'\\0\'`. Програма читає один рядок (до 1000 символів) і виводить його довжину.', en: 'Complete `size_t my_strlen(const char *s)` without `strlen` and without `[]`: a pointer walks from the start of the string to the `\'\\0\'` character. The program reads one line (up to 1000 characters) and prints its length.' },
    hints: {
      uk: ['Рядок у C закінчується нульовим символом; поки `*p` не нуль, рядок триває.', 'Збережіть початок і рухайте окремий вказівник `p`; довжина — це різниця вказівників `p - s`.'],
      en: ['A C string ends with a null character; while `*p` is not zero, the string goes on.', 'Keep the start and move a separate pointer `p`; the length is the pointer difference `p - s`.'],
    },
    must: [{ re: 'size_t\\s+my_strlen\\s*\\(\\s*const\\s+char\\s*\\*\\s*\\w+\\s*\\)', msg: { uk: 'Залиште функцію `size_t my_strlen(const char *s)`.', en: 'Keep the function `size_t my_strlen(const char *s)`.' } }],
    mustNot: [
      { re: '\\bstrlen\\s*\\(', msg: { uk: 'Без `strlen`: порахуйте довжину самі.', en: 'No `strlen`: count the length yourself.' } },
      { re: 'my_strlen\\s*\\([^)]*\\)\\s*\\{[^}]*\\[', msg: { uk: 'Усередині `my_strlen` не використовуйте `[]`: рухайте вказівник.', en: 'Do not use `[]` inside `my_strlen`: move a pointer.' } },
    ],
    starter: `#include <stdio.h>
#include <string.h>

size_t my_strlen(const char *s) {

    return 0;
}

int main(void) {
    char s[1001] = "";
    if (fgets(s, sizeof s, stdin)) s[strcspn(s, "\\n")] = '\\0';
    printf("%zu\\n", my_strlen(s));
    return 0;
}
`,
    solution: `#include <stdio.h>
#include <string.h>

size_t my_strlen(const char *s) {
    const char *p = s;
    while (*p) p++;
    return (size_t)(p - s);
}

int main(void) {
    char s[1001] = "";
    if (fgets(s, sizeof s, stdin)) s[strcspn(s, "\\n")] = '\\0';
    printf("%zu\\n", my_strlen(s));
    return 0;
}
`,
    sample: 2, tests: [{ in: 'hello', out: '5' }, { in: 'Hello, KPI!', out: '11' }, { in: 'a', out: '1' }, { in: 'x y z', out: '5' }, { in: 'abcdefghij'.repeat(30), out: '300' }],
  },
  {
    id: 'second-max', subject: 'c', topic: 'arrays',
    title: { uk: 'Другий за величиною', en: 'Second largest' },
    task: { uk: 'Прочитайте n (2 ≤ n ≤ 1000) і n цілих чисел. Виведіть друге за величиною **різне** значення або `none`, якщо всі числа однакові. Обійдіться одним проходом без сортування.', en: 'Read n (2 ≤ n ≤ 1000) and n integers. Print the second largest **distinct** value, or `none` if all numbers are equal. Use one pass without sorting.' },
    hints: {
      uk: ['Тримайте дві змінні: найбільше значення і друге за ним.', 'Коли зустріли нове найбільше, старе найбільше стає другим.', 'Число, рівне найбільшому, не повинно потрапити в «друге»; а щоб відрізнити «другого ще немає», заведіть прапорець.'],
      en: ['Keep two variables: the largest value and the one right after it.', 'When a new largest value appears, the old largest becomes the second.', 'A number equal to the largest must not become the second; to tell "no second yet", keep a flag.'],
    },
    mustNot: [NO_QSORT],
    starter: MAIN,
    solution: `#include <stdio.h>

int main(void) {
    int n, a[1000];
    scanf("%d", &n);
    for (int i = 0; i < n; i++) scanf("%d", &a[i]);
    int first = a[0], second = 0, has_second = 0;
    for (int i = 1; i < n; i++) {
        if (a[i] > first) {
            second = first;
            has_second = 1;
            first = a[i];
        } else if (a[i] < first && (!has_second || a[i] > second)) {
            second = a[i];
            has_second = 1;
        }
    }
    if (has_second) printf("%d\\n", second);
    else printf("none\\n");
    return 0;
}
`,
    sample: 2, tests: [{ in: '5\n3 9 2 9 1', out: '3' }, { in: '3\n4 4 4', out: 'none' }, { in: '2\n-1 -7', out: '-7' }, { in: '6\n1 2 3 4 5 5', out: '4' }, { in: '4\n10 9 8 10', out: '9' }, { in: '3\n1 5 5', out: '1' }],
  },
  {
    id: 'count-occ', subject: 'c', topic: 'arrays',
    title: { uk: 'Скільки разів трапляється число', en: 'Count occurrences' },
    task: { uk: 'Напишіть `int count(const int a[], int n, int x)`, що повертає кількість елементів, рівних x. Вхідні дані: n (1 ≤ n ≤ 1000), n цілих чисел, потім x.', en: 'Write `int count(const int a[], int n, int x)` that returns how many elements equal x. Input: n (1 ≤ n ≤ 1000), n integers, then x.' },
    hints: {
      uk: ['Масив передається у функцію як адреса першого елемента, тому розмір `n` передають окремо.', 'Лічильник починається з нуля і збільшується, коли `a[i] == x`.'],
      en: ['An array is passed to a function as the address of its first element, so the size `n` goes separately.', 'The counter starts at zero and grows when `a[i] == x`.'],
    },
    must: [
      { re: 'int\\s+count\\s*\\(\\s*const\\s+int\\s*(\\w+\\s*\\[\\s*\\]|\\*\\s*\\w+)\\s*,\\s*int\\s+\\w+\\s*,\\s*int\\s+\\w+\\s*\\)', msg: { uk: 'Опишіть функцію `int count(const int a[], int n, int x)`.', en: 'Define the function `int count(const int a[], int n, int x)`.' } },
      { re: times('\\bcount\\s*\\(', 2), msg: { uk: 'Викличте `count(a, n, x)` з `main` і виведіть результат.', en: 'Call `count(a, n, x)` from `main` and print the result.' } },
    ],
    starter: `#include <stdio.h>

int count(const int a[], int n, int x) {

    return 0;
}

int main(void) {

    return 0;
}
`,
    solution: `#include <stdio.h>

int count(const int a[], int n, int x) {
    int c = 0;
    for (int i = 0; i < n; i++)
        if (a[i] == x) c++;
    return c;
}

int main(void) {
    int n, x, a[1000];
    scanf("%d", &n);
    for (int i = 0; i < n; i++) scanf("%d", &a[i]);
    scanf("%d", &x);
    printf("%d\\n", count(a, n, x));
    return 0;
}
`,
    sample: 2, tests: [{ in: '6\n1 2 1 3 1 2\n1', out: '3' }, { in: '3\n5 6 7\n4', out: '0' }, { in: '1\n0\n0', out: '1' }, { in: '5\n-2 -2 -2 -2 -2\n-2', out: '5' }, { in: '4\n7 70 77 7\n7', out: '2' }],
  },
  {
    id: 'matrix-transpose', subject: 'c', topic: 'matrices',
    title: { uk: 'Транспонування матриці', en: 'Matrix transpose' },
    task: { uk: 'Прочитайте r і c (1 ≤ r, c ≤ 10), потім матрицю r × c. Виведіть транспоновану матрицю (c рядків по r чисел через пробіл). Збережіть матрицю у двовимірному масиві.', en: 'Read r and c (1 ≤ r, c ≤ 10), then an r × c matrix. Print the transposed matrix (c lines of r numbers separated by spaces). Store the matrix in a two-dimensional array.' },
    hints: {
      uk: ['Двовимірний масив оголошують як `int m[10][10];` і читають двома вкладеними циклами.', 'У транспонованій матриці рядок j складається з елементів стовпця j: зовнішній цикл тепер іде по стовпцях.'],
      en: ['A two-dimensional array is declared as `int m[10][10];` and read with two nested loops.', 'Row j of the transposed matrix is column j of the original: the outer loop now goes over columns.'],
    },
    must: [{ re: '\\w+\\s*\\[\\s*\\w+\\s*\\]\\s*\\[\\s*\\w+\\s*\\]', msg: { uk: 'Збережіть матрицю у двовимірному масиві `int m[10][10]`.', en: 'Store the matrix in a two-dimensional array `int m[10][10]`.' } }],
    starter: MAIN,
    solution: `#include <stdio.h>

int main(void) {
    int r, c, m[10][10];
    scanf("%d %d", &r, &c);
    for (int i = 0; i < r; i++)
        for (int j = 0; j < c; j++) scanf("%d", &m[i][j]);
    for (int j = 0; j < c; j++)
        for (int i = 0; i < r; i++) printf(i + 1 < r ? "%d " : "%d\\n", m[i][j]);
    return 0;
}
`,
    sample: 1, tests: [{ in: '2 3\n1 2 3\n4 5 6', out: '1 4\n2 5\n3 6' }, { in: '1 1\n7', out: '7' }, { in: '1 4\n1 2 3 4', out: '1\n2\n3\n4' }, { in: '3 2\n1 2\n3 4\n5 6', out: '1 3 5\n2 4 6' }],
  },
  {
    id: 'palindrome', subject: 'c', topic: 'strings',
    title: { uk: 'Паліндром', en: 'Palindrome' },
    task: { uk: 'Прочитайте рядок (до 1000 символів). Виведіть `yes`, якщо його латинські літери, прочитані без урахування регістру й інших символів, однакові з обох боків, інакше `no`. Використайте два індекси, що йдуть назустріч.', en: 'Read a line (up to 1000 characters). Print `yes` if its Latin letters, ignoring case and all other characters, read the same from both ends, otherwise `no`. Use two indices moving towards each other.' },
    hints: {
      uk: ['Один індекс починає з початку рядка, другий — з останнього символу (`strlen(s) - 1`).', 'Символи, що не є літерами (`isalpha` з `<ctype.h>`), просто пропускайте, зсуваючи відповідний індекс.', 'Порівнюйте `tolower` обох символів; зупиніться, коли індекси зустрілися.'],
      en: ['One index starts at the beginning, the other at the last character (`strlen(s) - 1`).', 'Skip characters that are not letters (`isalpha` from `<ctype.h>`) by moving that index.', 'Compare `tolower` of both characters; stop when the indices meet.'],
    },
    must: [
      { re: '\\b(tolower|toupper)\\s*\\(', msg: { uk: 'Регістр не має значення: порівнюйте через `tolower`.', en: 'Case does not matter: compare via `tolower`.' } },
      { re: 'while\\s*\\(\\s*(?:\\w+\\s*&&\\s*)?\\w+\\s*<=?\\s*\\w+\\s*(?:\\)|&&)', msg: { uk: 'Потрібні два індекси назустріч: `while (i < j)`.', en: 'Use two indices moving towards each other: `while (i < j)`.' } },
    ],
    starter: `#include <stdio.h>
#include <string.h>
#include <ctype.h>

int main(void) {
    char s[1001] = "";
    if (!fgets(s, sizeof s, stdin)) s[0] = '\\0';

    return 0;
}
`,
    solution: `#include <stdio.h>
#include <string.h>
#include <ctype.h>

int main(void) {
    char s[1001] = "";
    if (!fgets(s, sizeof s, stdin)) s[0] = '\\0';
    int i = 0, j = (int)strlen(s) - 1, ok = 1;
    while (i < j) {
        if (!isalpha((unsigned char)s[i])) { i++; continue; }
        if (!isalpha((unsigned char)s[j])) { j--; continue; }
        if (tolower((unsigned char)s[i]) != tolower((unsigned char)s[j])) { ok = 0; break; }
        i++;
        j--;
    }
    puts(ok ? "yes" : "no");
    return 0;
}
`,
    sample: 2, tests: [{ in: 'Never odd or even', out: 'yes' }, { in: 'KPI', out: 'no' }, { in: 'A man, a plan, a canal: Panama', out: 'yes' }, { in: 'ab', out: 'no' }, { in: 'Abba', out: 'yes' }, { in: 'abca', out: 'no' }],
  },
  {
    id: 'brackets', subject: 'asd', topic: 'stack',
    title: { uk: 'Правильні дужки', en: 'Balanced brackets' },
    task: { uk: 'Дано рядок до 10⁵ символів з дужками `()[]{}` та іншими символами. Виведіть `yes`, якщо дужки розставлено правильно (кожна закривна відповідає останній незакритій відкривній того самого типу, і всі відкривні закрито), інакше `no`. Використайте стек на масиві.', en: 'Given a line of up to 10⁵ characters with brackets `()[]{}` and other characters, print `yes` if the brackets are balanced (each closing one matches the last unclosed opening one of the same type, and every opening one is closed), otherwise `no`. Use an array-based stack.' },
    hints: {
      uk: ['Лічильника дужок не досить: `([)]` має порівну дужок кожного типу, але неправильний.', 'Відкривну дужку кладіть у стек; закривна має збігтися за типом із верхівкою стека, яку тоді знімають.', 'Не забудьте два кінцеві випадки: закривна при порожньому стеку і непорожній стек після кінця рядка.'],
      en: ['A bracket counter is not enough: `([)]` has equal counts of each type but is wrong.', 'Push an opening bracket; a closing one must match the type on top of the stack, which is then popped.', 'Remember two edge cases: a closing bracket on an empty stack, and a non-empty stack at the end of the line.'],
    },
    must: [
      { re: '\\[\\s*\\w+\\s*\\+\\+\\s*\\]', msg: { uk: 'Потрібен стек: покладіть дужку як `st[top++] = c`.', en: 'Use a stack: push a bracket as `st[top++] = c`.' } },
      { re: '\\[\\s*--\\s*\\w+\\s*\\]|\\b\\w+\\s*--', msg: { uk: 'Знімайте верхівку стека: `st[--top]`.', en: 'Pop the top of the stack: `st[--top]`.' } },
    ],
    starter: MAIN,
    solution: `#include <stdio.h>

int main(void) {
    static char st[100001];
    int top = 0, ok = 1, c;
    while ((c = getchar()) != EOF && c != '\\n') {
        if (c == '(' || c == '[' || c == '{') {
            st[top++] = (char)c;
        } else if (c == ')' || c == ']' || c == '}') {
            char want = c == ')' ? '(' : c == ']' ? '[' : '{';
            if (top == 0 || st[--top] != want) { ok = 0; break; }
        }
    }
    puts(ok && top == 0 ? "yes" : "no");
    return 0;
}
`,
    sample: 2, tests: [{ in: '([]{})', out: 'yes' }, { in: '([)]', out: 'no' }, { in: '((', out: 'no' }, { in: 'a(b)c', out: 'yes' }, { in: '}', out: 'no' }, { in: '{[()()]}x', out: 'yes' }, { in: '('.repeat(50000) + ')'.repeat(50000), out: 'yes' }],
  },
  {
    id: 'circular-queue', subject: 'asd', topic: 'queue',
    title: { uk: 'Черга на кільцевому буфері', en: 'Circular buffer queue' },
    task: { uk: 'Перший рядок — k (місткість, 1 ≤ k ≤ 10⁵) і q (кількість команд, q ≤ 2·10⁵). Команди: `+ x` — додати x у кінець (якщо черга повна, вивести `full`); `-` — вийняти з початку й вивести значення (або `empty`). Реалізуйте чергу на масиві з k елементів з індексами, що йдуть по колу (`%`), без зсуву елементів.', en: 'The first line has k (capacity, 1 ≤ k ≤ 10⁵) and q (number of commands, q ≤ 2·10⁵). Commands: `+ x` adds x to the back (print `full` if the queue is full); `-` removes from the front and prints the value (or `empty`). Implement the queue on an array of k elements with indices that wrap around (`%`), without shifting elements.' },
    hints: {
      uk: ['Зберігайте індекс початку `head` і кількість елементів `size` — тоді «повна» і «порожня» розрізняються легко.', 'Місце для нового елемента — `(head + size) % k`; після вилучення `head` переходить на `(head + 1) % k`.', 'Команду читайте як `scanf(" %c", &op)` — пробіл перед `%c` пропускає перехід рядка.'],
      en: ['Keep the front index `head` and the element count `size`: then "full" and "empty" are easy to tell apart.', 'The slot for a new element is `(head + size) % k`; after removal `head` becomes `(head + 1) % k`.', 'Read a command with `scanf(" %c", &op)`: the space before `%c` skips the newline.'],
    },
    must: [{ re: '%\\s*\\w+', msg: { uk: 'Індекси мають іти по колу: використайте остачу `% k`.', en: 'Indices must wrap around: use the remainder `% k`.' } }],
    starter: MAIN,
    solution: `#include <stdio.h>

int main(void) {
    static int buf[100000];
    int k, q, head = 0, size = 0;
    scanf("%d %d", &k, &q);
    while (q--) {
        char op;
        scanf(" %c", &op);
        if (op == '+') {
            int x;
            scanf("%d", &x);
            if (size == k) puts("full");
            else { buf[(head + size) % k] = x; size++; }
        } else if (size == 0) {
            puts("empty");
        } else {
            printf("%d\\n", buf[head]);
            head = (head + 1) % k;
            size--;
        }
    }
    return 0;
}
`,
    sample: 2, tests: [
      { in: '3 7\n+ 1\n+ 2\n+ 3\n+ 4\n-\n+ 5\n-', out: 'full\n1\n2' },
      { in: '1 4\n-\n+ 9\n+ 8\n-', out: 'empty\nfull\n9' },
      { in: '2 8\n+ 1\n+ 2\n-\n+ 3\n-\n+ 4\n-\n-', out: '1\n2\n3\n4' },
      { in: '2 3\n-\n-\n+ 5', out: 'empty\nempty' },
      { in: '3 9\n+ 1\n+ 2\n+ 3\n-\n-\n+ 4\n+ 5\n+ 6\n-', out: '1\n2\nfull\n3' },
    ],
  },
  {
    id: 'list-reverse', subject: 'asd', topic: 'linked-list',
    title: { uk: 'Розвернути зв’язний список', en: 'Reverse a linked list' },
    task: { uk: 'Прочитайте n (1 ≤ n ≤ 10⁵) і n чисел, побудуйте однозв’язний список (вузли `struct Node` з полем `next`, пам’ять через `malloc`, додавання в кінець). Допишіть `struct Node *reverse(struct Node *head)`, що розвертає список, перемикаючи вказівники `next`, виведіть розвернутий список і звільніть пам’ять. Масиви не використовуйте.', en: 'Read n (1 ≤ n ≤ 10⁵) and n numbers, build a singly linked list (`struct Node` nodes with a `next` field, memory from `malloc`, appending at the tail). Complete `struct Node *reverse(struct Node *head)` that reverses the list by redirecting the `next` pointers, print the reversed list and free the memory. Do not use arrays.' },
    hints: {
      uk: ['Щоб додавати в кінець за O(1), тримайте вказівник на останній вузол `tail`.', 'Для розвороту потрібні три вказівники: попередній (спочатку `NULL`), поточний і наступний.', 'Спершу збережіть `cur->next`, лише потім перенаправляйте його на попередній вузол — інакше решту списку буде втрачено.'],
      en: ['To append in O(1), keep a pointer to the last node, `tail`.', 'Reversal needs three pointers: previous (initially `NULL`), current and next.', 'Save `cur->next` first and only then point it to the previous node, otherwise the rest of the list is lost.'],
    },
    must: [
      { re: 'struct\\s+\\w+\\s*\\{[^}]*struct\\s+\\w+\\s*\\*\\s*next', msg: { uk: 'Опишіть вузол `struct Node { int value; struct Node *next; }`.', en: 'Define the node `struct Node { int value; struct Node *next; }`.' } },
      { re: 'struct\\s+Node\\s*\\*\\s*reverse\\s*\\(\\s*struct\\s+Node\\s*\\*\\s*\\w+\\s*\\)', msg: { uk: 'Залиште функцію `struct Node *reverse(struct Node *head)`.', en: 'Keep the function `struct Node *reverse(struct Node *head)`.' } },
      { re: '\\bmalloc\\s*\\(', msg: { uk: 'Вузли створюйте через `malloc`.', en: 'Create nodes with `malloc`.' } },
      { re: '\\bfree\\s*\\(', msg: { uk: 'Звільніть вузли через `free`.', en: 'Free the nodes with `free`.' } },
    ],
    mustNot: [NO_ARRAYS],
    starter: `#include <stdio.h>
#include <stdlib.h>

struct Node {
    int value;
    struct Node *next;
};

struct Node *reverse(struct Node *head) {

    return head;
}

int main(void) {

    return 0;
}
`,
    solution: `#include <stdio.h>
#include <stdlib.h>

struct Node {
    int value;
    struct Node *next;
};

struct Node *reverse(struct Node *head) {
    struct Node *prev = NULL;
    while (head) {
        struct Node *next = head->next;
        head->next = prev;
        prev = head;
        head = next;
    }
    return prev;
}

int main(void) {
    int n;
    if (scanf("%d", &n) != 1) return 1;
    struct Node *head = NULL, *tail = NULL;
    for (int i = 0; i < n; i++) {
        struct Node *node = malloc(sizeof *node);
        if (!node) return 1;
        scanf("%d", &node->value);
        node->next = NULL;
        if (tail) tail->next = node; else head = node;
        tail = node;
    }
    head = reverse(head);
    for (struct Node *p = head; p; p = p->next) printf(p->next ? "%d " : "%d\\n", p->value);
    while (head) {
        struct Node *next = head->next;
        free(head);
        head = next;
    }
    return 0;
}
`,
    sample: 1, tests: [{ in: '5\n1 2 3 4 5', out: '5 4 3 2 1' }, { in: '1\n42', out: '42' }, { in: '3\n-1 0 7', out: '7 0 -1' }, { in: '4\n10 20 30 40', out: '40 30 20 10' }],
  },
  {
    id: 'bst-inorder', subject: 'asd', topic: 'bst',
    title: { uk: 'BST: вставка й обхід', en: 'BST: insert and in-order traversal' },
    task: { uk: 'Прочитайте n (1 ≤ n ≤ 1000) і n цілих чисел, вставте їх у бінарне дерево пошуку в заданому порядку (повтори ігноруйте). Виведіть ключі симетричним обходом (inorder) через пробіл, а в другому рядку — висоту дерева в ребрах (як у темі: дерево з одного вузла має висоту 0, порожнє — −1). Вузли — `struct` з вказівниками `left`, `right`, пам’ять через `malloc`.', en: 'Read n (1 ≤ n ≤ 1000) and n integers, insert them into a binary search tree in the given order (ignore duplicates). Print the keys in in-order traversal separated by spaces and, on the second line, the tree height in edges (as in the topic: a single node has height 0, an empty tree −1). Nodes are a `struct` with `left` and `right` pointers, memory from `malloc`.' },
    hints: {
      uk: ['Вставка рекурсивна: порожнє місце — створіть вузол; менший ключ — ідіть ліворуч, більший — праворуч.', 'Inorder: ліве піддерево, сам вузол, праве піддерево — для BST це зростаючий порядок.', 'Висота порожнього дерева −1 (тоді лист отримує 0), інакше 1 + більша з висот піддерев.'],
      en: ['Insertion is recursive: at an empty spot create a node; a smaller key goes left, a larger one goes right.', 'In-order: left subtree, the node itself, right subtree; for a BST that is ascending order.', 'The height of an empty tree is −1 (so a leaf gets 0), otherwise 1 + the larger of the subtree heights.'],
    },
    must: [
      { re: '\\*\\s*left\\b', msg: { uk: 'У вузлі потрібен вказівник `struct Node *left`.', en: 'The node needs a `struct Node *left` pointer.' } },
      { re: '\\*\\s*right\\b', msg: { uk: 'У вузлі потрібен вказівник `struct Node *right`.', en: 'The node needs a `struct Node *right` pointer.' } },
      { re: '\\bmalloc\\s*\\(', msg: { uk: 'Вузли створюйте через `malloc`.', en: 'Create nodes with `malloc`.' } },
    ],
    mustNot: [NO_ARRAYS, NO_QSORT],
    starter: `#include <stdio.h>
#include <stdlib.h>

struct Node {
    int key;
    struct Node *left, *right;
};

int main(void) {

    return 0;
}
`,
    solution: `#include <stdio.h>
#include <stdlib.h>

struct Node {
    int key;
    struct Node *left, *right;
};

struct Node *insert(struct Node *t, int key) {
    if (!t) {
        t = malloc(sizeof *t);
        if (!t) exit(1);
        t->key = key;
        t->left = t->right = NULL;
    } else if (key < t->key) {
        t->left = insert(t->left, key);
    } else if (key > t->key) {
        t->right = insert(t->right, key);
    }
    return t;
}

int printed = 0;

void inorder(const struct Node *t) {
    if (!t) return;
    inorder(t->left);
    printf(printed++ ? " %d" : "%d", t->key);
    inorder(t->right);
}

int height(const struct Node *t) {
    if (!t) return -1;
    int l = height(t->left), r = height(t->right);
    return 1 + (l > r ? l : r);
}

void destroy(struct Node *t) {
    if (!t) return;
    destroy(t->left);
    destroy(t->right);
    free(t);
}

int main(void) {
    int n, x;
    struct Node *root = NULL;
    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &x);
        root = insert(root, x);
    }
    inorder(root);
    printf("\\n%d\\n", height(root));
    destroy(root);
    return 0;
}
`,
    sample: 1, tests: [{ in: '7\n50 30 70 20 40 60 80', out: '20 30 40 50 60 70 80\n2' }, { in: '5\n1 2 3 4 5', out: '1 2 3 4 5\n4' }, { in: '1\n9', out: '9\n0' }, { in: '6\n5 3 5 8 3 1', out: '1 3 5 8\n2' }, { in: '4\n4 3 2 1', out: '1 2 3 4\n3' }],
  },
  {
    id: 'k-smallest-heap', subject: 'asd', topic: 'heap',
    title: { uk: 'k найменших через купу', en: 'k smallest with a heap' },
    task: { uk: 'Прочитайте n і k (1 ≤ k ≤ n ≤ 10⁵), потім n цілих чисел. Виведіть k найменших за зростанням через пробіл (повтори рахуються). Побудуйте мінімальну купу (min-heap) на масиві й k разів вийміть мінімум; `qsort` заборонено.', en: 'Read n and k (1 ≤ k ≤ n ≤ 10⁵), then n integers. Print the k smallest in ascending order separated by spaces (duplicates count). Build a min-heap on an array and extract the minimum k times; `qsort` is not allowed.' },
    hints: {
      uk: ['У купі на масиві діти вузла i мають індекси `2*i + 1` і `2*i + 2`, корінь — найменший.', 'Просіювання вниз (sift down): поки вузол більший за меншого з дітей, міняйте їх місцями.', 'Купу з n чисел будують за O(n): просіюйте вниз вузли від `n/2 - 1` до 0. Вилучення: корінь замінюють останнім елементом і просіюють.'],
      en: ['In an array heap the children of node i are at `2*i + 1` and `2*i + 2`, and the root is the smallest.', 'Sift down: while a node is larger than its smaller child, swap them.', 'A heap of n numbers is built in O(n): sift down nodes from `n/2 - 1` down to 0. Extraction: replace the root with the last element and sift it down.'],
    },
    must: [{ re: '2\\s*\\*\\s*\\w+\\s*\\+\\s*[12]|\\w+\\s*\\*\\s*2\\s*\\+\\s*[12]', msg: { uk: 'Потрібна купа на масиві: діти вузла i — `2*i + 1` і `2*i + 2`.', en: 'Use an array heap: the children of node i are `2*i + 1` and `2*i + 2`.' } }],
    mustNot: [NO_QSORT],
    starter: MAIN,
    solution: `#include <stdio.h>

static int h[100000];
static int size;

void sift_down(int i) {
    for (;;) {
        int l = 2 * i + 1, r = l + 1, m = i;
        if (l < size && h[l] < h[m]) m = l;
        if (r < size && h[r] < h[m]) m = r;
        if (m == i) return;
        int t = h[i];
        h[i] = h[m];
        h[m] = t;
        i = m;
    }
}

int main(void) {
    int n, k;
    scanf("%d %d", &n, &k);
    for (int i = 0; i < n; i++) scanf("%d", &h[i]);
    size = n;
    for (int i = n / 2 - 1; i >= 0; i--) sift_down(i);
    for (int j = 0; j < k; j++) {
        printf(j + 1 < k ? "%d " : "%d\\n", h[0]);
        h[0] = h[--size];
        sift_down(0);
    }
    return 0;
}
`,
    sample: 2, tests: [{ in: '6 3\n5 1 4 2 8 0', out: '0 1 2' }, { in: '1 1\n7', out: '7' }, { in: '5 5\n3 3 1 2 1', out: '1 1 2 3 3' }, { in: '4 2\n-1 -5 10 -5', out: '-5 -5' }, bigKSmallest(11, 50000, 100, 1000)],
  },
  {
    id: 'counting-sort-stable', subject: 'asd', topic: 'counting-sort',
    title: { uk: 'Стійке сортування підрахунком', en: 'Stable counting sort' },
    task: { uk: 'Перший рядок — n (1 ≤ n ≤ 10⁵), далі n рядків `бал id` (0 ≤ бал ≤ 100). Виведіть id через пробіл у порядку зростання балу; за рівних балів зберігайте порядок введення. Розв’яжіть сортуванням підрахунком за O(n + 101), без `qsort`.', en: 'The first line is n (1 ≤ n ≤ 10⁵), then n lines `score id` (0 ≤ score ≤ 100). Print the ids separated by spaces in order of increasing score; for equal scores keep the input order. Solve it with counting sort in O(n + 101), without `qsort`.' },
    hints: {
      uk: ['Порахуйте, скільки записів має кожен бал: масив лічильників на 101 комірку.', 'Префіксні суми лічильників кажуть, з якої позиції результату починається кожен бал.', 'Ставте записи на їхні позиції в порядку введення (або з кінця, якщо префікси вказують на кінець групи) — так рівні бали не міняються місцями.'],
      en: ['Count how many records have each score: a counter array of 101 cells.', 'Prefix sums of the counters tell at which output position each score starts.', 'Place records in input order (or from the end if the prefixes point to the end of each group): then equal scores keep their order.'],
    },
    must: [
      { re: '\\w+\\s*\\[[^\\[\\]]*\\[[^\\[\\]]*\\][^\\[\\]]*\\]\\s*(\\+\\+|--)|(\\+\\+|--)\\s*\\w+\\s*\\[[^\\[\\]]*\\[', msg: { uk: 'Потрібен масив лічильників, індексований балом: `cnt[score[i]]++`.', en: 'Use a counter array indexed by the score: `cnt[score[i]]++`.' } },
      { re: '\\[\\s*\\w+\\s*-\\s*1\\s*\\]', msg: { uk: 'Порахуйте префіксні суми лічильників: `cnt[v] += cnt[v - 1]`.', en: 'Compute prefix sums of the counters: `cnt[v] += cnt[v - 1]`.' } },
    ],
    mustNot: [NO_QSORT],
    starter: MAIN,
    solution: `#include <stdio.h>

static int score[100000], id[100000], out[100000];

int main(void) {
    int n, cnt[102] = {0};
    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d %d", &score[i], &id[i]);
        cnt[score[i] + 1]++;
    }
    for (int v = 1; v <= 101; v++) cnt[v] += cnt[v - 1];
    for (int i = 0; i < n; i++) out[cnt[score[i]]++] = id[i];
    for (int i = 0; i < n; i++) printf(i + 1 < n ? "%d " : "%d\\n", out[i]);
    return 0;
}
`,
    sample: 2, tests: [{ in: '5\n90 1\n70 2\n90 3\n70 4\n100 5', out: '2 4 1 3 5' }, { in: '1\n0 42', out: '42' }, { in: '4\n5 9\n5 8\n5 7\n5 6', out: '9 8 7 6' }, { in: '6\n100 1\n0 2\n50 3\n0 4\n100 5\n50 6', out: '2 4 3 6 1 5' }, bigStable(21, 20000)],
  },
  {
    id: 'merge-sort', subject: 'asd', topic: 'fast-sorting',
    title: { uk: 'Сортування злиттям', en: 'Merge sort' },
    task: { uk: 'Прочитайте n (1 ≤ n ≤ 10⁵) і n цілих чисел, відсортуйте за зростанням рекурсивним сортуванням злиттям і виведіть через пробіл. Допишіть `merge` і `merge_sort` (напіввідкритий відрізок `[l, r)`); `qsort` заборонено.', en: 'Read n (1 ≤ n ≤ 10⁵) and n integers, sort ascending with recursive merge sort and print separated by spaces. Complete `merge` and `merge_sort` (half-open range `[l, r)`); `qsort` is not allowed.' },
    hints: {
      uk: ['Відрізок з 0 або 1 елемента вже відсортований — це базовий випадок рекурсії.', 'Поділіть `[l, r)` навпіл у точці `m`, відсортуйте обидві половини рекурсивно, потім злийте.', 'Злиття: два індекси по половинах, щоразу менший елемент іде в допоміжний масив; потім залишок і копіювання назад. Беріть з лівої половини при рівності — сортування буде стійким.'],
      en: ['A range of 0 or 1 elements is already sorted: that is the base case.', 'Split `[l, r)` in half at `m`, sort both halves recursively, then merge.', 'Merging: two indices over the halves, the smaller element goes to a helper array each time; then the leftovers and a copy back. Take from the left half on ties to keep the sort stable.'],
    },
    must: [
      { re: '\\bmerge\\s*\\(', msg: { uk: 'Потрібна функція злиття `merge`.', en: 'A merging function `merge` is needed.' } },
      { re: times('\\bmerge_sort\\s*\\(', 4), msg: { uk: 'Потрібна рекурсія: `merge_sort` викликає себе для обох половин (і викликається з `main`).', en: 'Recursion is needed: `merge_sort` calls itself for both halves (and is called from `main`).' } },
    ],
    mustNot: [NO_QSORT],
    starter: `#include <stdio.h>

static int arr[100000], buf[100000];

void merge(int *a, int *tmp, int l, int m, int r) {

}

void merge_sort(int *a, int *tmp, int l, int r) {

}

int main(void) {
    int n;
    scanf("%d", &n);
    for (int i = 0; i < n; i++) scanf("%d", &arr[i]);
    merge_sort(arr, buf, 0, n);
    for (int i = 0; i < n; i++) printf(i + 1 < n ? "%d " : "%d\\n", arr[i]);
    return 0;
}
`,
    solution: `#include <stdio.h>

static int arr[100000], buf[100000];

void merge(int *a, int *tmp, int l, int m, int r) {
    int i = l, j = m, k = l;
    while (i < m && j < r) tmp[k++] = a[j] < a[i] ? a[j++] : a[i++];
    while (i < m) tmp[k++] = a[i++];
    while (j < r) tmp[k++] = a[j++];
    for (k = l; k < r; k++) a[k] = tmp[k];
}

void merge_sort(int *a, int *tmp, int l, int r) {
    if (r - l < 2) return;
    int m = l + (r - l) / 2;
    merge_sort(a, tmp, l, m);
    merge_sort(a, tmp, m, r);
    merge(a, tmp, l, m, r);
}

int main(void) {
    int n;
    scanf("%d", &n);
    for (int i = 0; i < n; i++) scanf("%d", &arr[i]);
    merge_sort(arr, buf, 0, n);
    for (int i = 0; i < n; i++) printf(i + 1 < n ? "%d " : "%d\\n", arr[i]);
    return 0;
}
`,
    sample: 2, tests: [{ in: '5\n5 2 4 7 1', out: '1 2 4 5 7' }, { in: '1\n3', out: '3' }, { in: '8\n5 2 4 7 1 3 2 6', out: '1 2 2 3 4 5 6 7' }, { in: '6\n-3 10 -3 0 10 -100', out: '-100 -3 -3 0 10 10' }, bigSort(31, 40000, 1000)],
  },
  {
    id: 'quick-sort', subject: 'asd', topic: 'fast-sorting',
    title: { uk: 'Швидке сортування (Ломуто)', en: 'Quicksort (Lomuto)' },
    task: { uk: 'Прочитайте n (1 ≤ n ≤ 10⁵) і n цілих чисел, відсортуйте за зростанням швидким сортуванням з розбиттям Ломуто й виведіть через пробіл. Допишіть `partition` (повертає кінцеву позицію опорного) і рекурсивну `quick_sort` на відрізку `[lo, hi]`; `qsort` заборонено.', en: 'Read n (1 ≤ n ≤ 10⁵) and n integers, sort ascending with quicksort using the Lomuto partition and print separated by spaces. Complete `partition` (returns the final position of the pivot) and the recursive `quick_sort` on the range `[lo, hi]`; `qsort` is not allowed.' },
    hints: {
      uk: ['Ломуто: опорний — останній елемент `a[hi]`; індекс `i` показує, куди класти наступний елемент, менший за опорний.', 'Пройдіть `j` від `lo` до `hi - 1`; менший за опорний елемент міняйте з `a[i]` і збільшуйте `i`. Наприкінці поставте опорний на позицію `i`.', 'Після розбиття опорний уже на своєму місці: рекурсивно сортуйте `[lo, p - 1]` і `[p + 1, hi]`. Щоб відсортовані вхідні дані не давали O(n²), спершу поміняйте середній елемент з останнім.'],
      en: ['Lomuto: the pivot is the last element `a[hi]`; index `i` shows where the next element smaller than the pivot goes.', 'Run `j` from `lo` to `hi - 1`; swap an element smaller than the pivot with `a[i]` and increase `i`. At the end put the pivot at position `i`.', 'After partitioning the pivot is in its final place: recursively sort `[lo, p - 1]` and `[p + 1, hi]`. To keep sorted input from giving O(n²), first swap the middle element with the last.'],
    },
    must: [
      { re: 'int\\s+partition\\s*\\(', msg: { uk: 'Потрібна функція `int partition(int *a, int lo, int hi)`.', en: 'A function `int partition(int *a, int lo, int hi)` is needed.' } },
      { re: times('\\bquick_sort\\s*\\(', 4), msg: { uk: 'Потрібна рекурсія: `quick_sort` викликає себе для обох частин (і викликається з `main`).', en: 'Recursion is needed: `quick_sort` calls itself for both parts (and is called from `main`).' } },
    ],
    mustNot: [NO_QSORT],
    starter: `#include <stdio.h>

static int arr[100000];

int partition(int *a, int lo, int hi) {

    return lo;
}

void quick_sort(int *a, int lo, int hi) {

}

int main(void) {
    int n;
    scanf("%d", &n);
    for (int i = 0; i < n; i++) scanf("%d", &arr[i]);
    quick_sort(arr, 0, n - 1);
    for (int i = 0; i < n; i++) printf(i + 1 < n ? "%d " : "%d\\n", arr[i]);
    return 0;
}
`,
    solution: `#include <stdio.h>

static int arr[100000];

void swap(int *x, int *y) {
    int t = *x;
    *x = *y;
    *y = t;
}

int partition(int *a, int lo, int hi) {
    swap(&a[lo + (hi - lo) / 2], &a[hi]);
    int pivot = a[hi], i = lo;
    for (int j = lo; j < hi; j++)
        if (a[j] < pivot) swap(&a[i++], &a[j]);
    swap(&a[i], &a[hi]);
    return i;
}

void quick_sort(int *a, int lo, int hi) {
    if (lo >= hi) return;
    int p = partition(a, lo, hi);
    quick_sort(a, lo, p - 1);
    quick_sort(a, p + 1, hi);
}

int main(void) {
    int n;
    scanf("%d", &n);
    for (int i = 0; i < n; i++) scanf("%d", &arr[i]);
    quick_sort(arr, 0, n - 1);
    for (int i = 0; i < n; i++) printf(i + 1 < n ? "%d " : "%d\\n", arr[i]);
    return 0;
}
`,
    sample: 2, tests: [{ in: '8\n5 2 4 7 1 3 2 6', out: '1 2 2 3 4 5 6 7' }, { in: '1\n-4', out: '-4' }, { in: '5\n1 2 3 4 5', out: '1 2 3 4 5' }, { in: '6\n9 9 -1 9 0 -1', out: '-1 -1 0 9 9 9' }, bigSort(41, 40000, 1000)],
  },
  {
    id: 'bfs-shortest', subject: 'asd', topic: 'graph-traversal',
    title: { uk: 'Найкоротший шлях у незваженому графі', en: 'Shortest path in an unweighted graph' },
    task: { uk: 'Неорієнтований граф: n вершин (1 ≤ n ≤ 10⁵, номери з 1) і m ребер (m ≤ 2·10⁵), потім m рядків `u v`, останній рядок — `s t`. Виведіть найменшу кількість ребер на шляху з s у t або -1, якщо шляху немає. Використайте BFS зі списками суміжності (матриця 10⁵ × 10⁵ у пам’ять не вміститься).', en: 'An undirected graph: n vertices (1 ≤ n ≤ 10⁵, numbered from 1) and m edges (m ≤ 2·10⁵), then m lines `u v`, and the last line `s t`. Print the smallest number of edges on a path from s to t, or -1 if there is none. Use BFS with adjacency lists (a 10⁵ × 10⁵ matrix does not fit in memory).' },
    hints: {
      uk: ['BFS обходить вершини шарами: спочатку всі на відстані 1, потім 2… — тому перша знайдена відстань і є найкоротшою.', 'Списки суміжності без `malloc`: масиви `head[v]` (останнє ребро вершини), `nxt[e]` і `to[e]`; кожне неорієнтоване ребро додайте двічі.', 'Черга — масив з індексами `qh` і `qt`; `dist[v] = -1` означає «ще не відвідана», відстань сусіда — `dist[u] + 1`.'],
      en: ['BFS visits vertices in layers: first all at distance 1, then 2, …, so the first distance found is the shortest.', 'Adjacency lists without `malloc`: arrays `head[v]` (last edge of the vertex), `nxt[e]` and `to[e]`; add each undirected edge twice.', 'The queue is an array with indices `qh` and `qt`; `dist[v] = -1` means "not visited yet", and a neighbour\'s distance is `dist[u] + 1`.'],
    },
    must: [
      { re: '\\[\\s*\\w+\\s*\\+\\+\\s*\\]\\s*=[^=]', msg: { uk: 'Потрібна черга: додавайте вершину як `q[qt++] = v`.', en: 'Use a queue: push a vertex as `q[qt++] = v`.' } },
      { re: '=\\s*\\w+\\s*\\[\\s*\\w+\\s*\\+\\+\\s*\\]', msg: { uk: 'Беріть вершину з початку черги: `u = q[qh++]`.', en: 'Take a vertex from the front of the queue: `u = q[qh++]`.' } },
    ],
    mustNot: [{ re: '\\w+\\s*\\[[^\\]]+\\]\\s*\\[[^\\]]+\\]', msg: { uk: 'Без двовимірних масивів: матриця суміжності для n = 10⁵ не вміщується. Використайте списки (`head`, `nxt`, `to`).', en: 'No two-dimensional arrays: an adjacency matrix for n = 10⁵ does not fit. Use lists (`head`, `nxt`, `to`).' } }],
    starter: MAIN,
    solution: `#include <stdio.h>

#define MAXN 100001
#define MAXM 400000

static int head[MAXN], nxt[MAXM], to[MAXM], dist[MAXN], q[MAXN];
static int edges;

void add_edge(int u, int v) {
    to[edges] = v;
    nxt[edges] = head[u];
    head[u] = edges++;
}

int main(void) {
    int n, m, s, t;
    scanf("%d %d", &n, &m);
    for (int v = 1; v <= n; v++) { head[v] = -1; dist[v] = -1; }
    for (int i = 0; i < m; i++) {
        int u, v;
        scanf("%d %d", &u, &v);
        add_edge(u, v);
        add_edge(v, u);
    }
    scanf("%d %d", &s, &t);
    int qh = 0, qt = 0;
    dist[s] = 0;
    q[qt++] = s;
    while (qh < qt) {
        int u = q[qh++];
        for (int e = head[u]; e != -1; e = nxt[e])
            if (dist[to[e]] == -1) {
                dist[to[e]] = dist[u] + 1;
                q[qt++] = to[e];
            }
    }
    printf("%d\\n", dist[t]);
    return 0;
}
`,
    sample: 2, tests: [{ in: '4 4\n1 2\n2 3\n3 4\n1 3\n1 4', out: '2' }, { in: '3 1\n1 2\n1 3', out: '-1' }, { in: '1 0\n1 1', out: '0' }, { in: '6 7\n1 2\n1 3\n2 4\n3 4\n4 5\n5 6\n2 6\n1 6', out: '2' }, bigChain(100000, 10000)],
  },
  {
    id: 'dijkstra-small', subject: 'asd', topic: 'shortest-paths',
    title: { uk: 'Алгоритм Дейкстри', en: "Dijkstra's algorithm" },
    task: { uk: 'Неорієнтований зважений граф: n, m, s (1 ≤ n ≤ 100, m ≤ 10⁴), далі m рядків `u v w` (1 ≤ w ≤ 1000, можливі кратні ребра). З кратних ребер діє найлегше. Виведіть через пробіл найкоротші відстані від s до вершин 1…n (-1 для недосяжних). Реалізуйте Дейкстру за O(n²) з масивом опрацьованих вершин.', en: 'An undirected weighted graph: n, m, s (1 ≤ n ≤ 100, m ≤ 10⁴), then m lines `u v w` (1 ≤ w ≤ 1000, parallel edges possible). Of parallel edges the lightest one counts. Print the shortest distances from s to vertices 1…n separated by spaces (-1 for unreachable). Implement Dijkstra in O(n²) with an array of processed vertices.' },
    hints: {
      uk: ['Для n ≤ 100 зручна матриця ваг; з кратних ребер залишайте найлегше.', 'Щоразу беріть неопрацьовану вершину з найменшою поточною відстанню й позначайте її в масиві `done`.', 'Релаксація: якщо `d[u] + w < d[v]`, оновіть `d[v]`. «Нескінченність» беріть на зразок `1000000000`, а недосяжні вершини не беріть.'],
      en: ['For n ≤ 100 a weight matrix is convenient; of parallel edges keep the lightest.', 'Each time take the unprocessed vertex with the smallest current distance and mark it in a `done` array.', 'Relaxation: if `d[u] + w < d[v]`, update `d[v]`. Use an "infinity" like `1000000000`, and never take unreachable vertices.'],
    },
    must: [
      { re: '\\b(done|used|visited|vis|closed|fixed|processed)\\s*\\[', msg: { uk: 'Позначайте опрацьовані вершини в масиві `done[v]` — це суть Дейкстри.', en: 'Mark processed vertices in an array `done[v]`: that is the core of Dijkstra.' } },
      { re: DIJKSTRA_MIN, msg: { uk: 'На кожному кроці виберіть неопрацьовану вершину з найменшою відстанню, напр. `if (!done[v] && (u == -1 || d[v] < d[u])) u = v;` — без цього вибору це не Дейкстра.', en: 'At every step pick the unprocessed vertex with the smallest distance, e.g. `if (!done[v] && (u == -1 || d[v] < d[u])) u = v;`: without this choice it is not Dijkstra.' } },
    ],
    mustNot: [{ re: 'for\\s*\\([^)]*\\)\\s*\\{?\\s*for\\s*\\([^)]*\\)\\s*\\{?\\s*for\\s*\\(', msg: { uk: 'Три вкладені цикли — це Флойд — Воршелл, а тут потрібна Дейкстра.', en: 'Three nested loops are Floyd–Warshall; Dijkstra is required here.' } }],
    starter: MAIN,
    solution: `#include <stdio.h>

#define INF 1000000000

int main(void) {
    static int w[101][101];
    int n, m, s, d[101], done[101] = {0};
    scanf("%d %d %d", &n, &m, &s);
    for (int i = 0; i < m; i++) {
        int u, v, c;
        scanf("%d %d %d", &u, &v, &c);
        if (w[u][v] == 0 || c < w[u][v]) w[u][v] = w[v][u] = c;
    }
    for (int v = 1; v <= n; v++) d[v] = INF;
    d[s] = 0;
    for (int it = 0; it < n; it++) {
        int u = -1;
        for (int v = 1; v <= n; v++)
            if (!done[v] && d[v] != INF && (u == -1 || d[v] < d[u])) u = v;
        if (u == -1) break;
        done[u] = 1;
        for (int v = 1; v <= n; v++)
            if (w[u][v] > 0 && d[u] + w[u][v] < d[v]) d[v] = d[u] + w[u][v];
    }
    for (int v = 1; v <= n; v++) printf(v < n ? "%d " : "%d\\n", d[v] == INF ? -1 : d[v]);
    return 0;
}
`,
    sample: 2, tests: [{ in: '6 9 1\n1 2 7\n1 3 9\n1 6 14\n2 3 10\n2 4 15\n3 4 11\n3 6 2\n4 5 6\n5 6 9', out: '0 7 9 20 20 11' }, { in: '3 1 1\n1 2 5', out: '0 5 -1' }, { in: '2 2 2\n1 2 10\n2 1 3', out: '3 0' }, { in: '4 4 1\n1 2 1\n2 3 1\n3 4 1\n1 4 5', out: '0 1 2 3' }, { in: '1 0 1', out: '0' }, { in: '3 4 1\n1 2 2\n1 2 5\n3 2 1\n2 3 7', out: '0 2 3' }, { in: '4 5 4\n4 3 9\n3 4 1\n3 2 1\n1 2 8\n2 1 1', out: '3 2 1 0' }, reverseChain(8), reverseChain(100)],
  },
  {
    id: 'mst-weight', subject: 'asd', topic: 'mst',
    title: { uk: 'Вага мінімального кістякового дерева', en: 'Minimum spanning tree weight' },
    task: { uk: 'Неорієнтований зважений граф: n і m (1 ≤ n ≤ 1000, m ≤ 10⁴), далі m рядків `u v w` (1 ≤ w ≤ 10⁶). Виведіть сумарну вагу мінімального кістякового дерева або -1, якщо граф незв’язний. Алгоритм Крускала (з `find` системи неперетинних множин) або Прима (з масивом `used`); тут `qsort` дозволено.', en: 'An undirected weighted graph: n and m (1 ≤ n ≤ 1000, m ≤ 10⁴), then m lines `u v w` (1 ≤ w ≤ 10⁶). Print the total weight of the minimum spanning tree, or -1 if the graph is disconnected. Use Kruskal (with a disjoint-set `find`) or Prim (with a `used` array); `qsort` is allowed here.' },
    hints: {
      uk: ['Крускал: відсортуйте ребра за вагою й беріть ребро, якщо воно не утворює циклу.', 'Цикл перевіряє система неперетинних множин: `find(v)` повертає представника множини; ребро беремо, коли представники кінців різні, і об’єднуємо множини.', 'Кістякове дерево має рівно n − 1 ребер; якщо набралося менше, граф незв’язний. Суму тримайте в `long long`.'],
      en: ['Kruskal: sort the edges by weight and take an edge if it does not form a cycle.', 'A disjoint-set structure checks cycles: `find(v)` returns the representative of the set; take the edge when the ends have different representatives, and merge the sets.', 'A spanning tree has exactly n − 1 edges; if fewer were taken, the graph is disconnected. Keep the sum in `long long`.'],
    },
    must: [{ re: '\\b(find|find_set|root|get_root|leader)\\s*\\(|\\b(used|in_tree|in_mst|done|visited|vis)\\s*\\[', msg: { uk: 'Потрібен Крускал з функцією `find` або Прим з масивом `used`.', en: 'Use Kruskal with a `find` function or Prim with a `used` array.' } }],
    starter: MAIN,
    solution: `#include <stdio.h>
#include <stdlib.h>

struct Edge { int u, v, w; };

static struct Edge e[10000];
static int parent[1001];

int by_weight(const void *a, const void *b) {
    const struct Edge *x = a, *y = b;
    return (x->w > y->w) - (x->w < y->w);
}

int find(int v) {
    while (parent[v] != v) {
        parent[v] = parent[parent[v]];
        v = parent[v];
    }
    return v;
}

int main(void) {
    int n, m;
    scanf("%d %d", &n, &m);
    for (int i = 0; i < m; i++) scanf("%d %d %d", &e[i].u, &e[i].v, &e[i].w);
    qsort(e, m, sizeof e[0], by_weight);
    for (int v = 1; v <= n; v++) parent[v] = v;
    long long total = 0;
    int taken = 0;
    for (int i = 0; i < m && taken < n - 1; i++) {
        int a = find(e[i].u), b = find(e[i].v);
        if (a != b) {
            parent[a] = b;
            total += e[i].w;
            taken++;
        }
    }
    if (taken == n - 1) printf("%lld\\n", total);
    else printf("-1\\n");
    return 0;
}
`,
    sample: 2, tests: [{ in: '6 9\n1 2 4\n1 3 1\n2 3 2\n2 4 5\n3 4 8\n3 5 6\n4 5 3\n4 6 7\n5 6 9', out: '18' }, { in: '3 1\n1 2 5', out: '-1' }, { in: '1 0', out: '0' }, { in: '4 5\n1 2 1\n2 3 1\n3 4 1\n4 1 1\n1 3 1', out: '3' }, { in: '3 3\n1 2 1000000\n2 3 1000000\n1 3 1000000', out: '2000000' }],
  },
  {
    id: 'pair-sum', subject: 'asd', topic: 'array-techniques',
    title: { uk: 'Пари із заданою сумою', en: 'Pairs with a given sum' },
    task: { uk: 'Перший рядок — n і x (1 ≤ n ≤ 2·10⁵, |x| ≤ 2·10⁹), другий — n цілих чисел у строго зростаючому порядку (|aᵢ| ≤ 10⁹). Виведіть кількість пар i < j з aᵢ + aⱼ = x. Розв’яжіть двома вказівниками за O(n).', en: 'The first line is n and x (1 ≤ n ≤ 2·10⁵, |x| ≤ 2·10⁹), the second has n integers in strictly increasing order (|aᵢ| ≤ 10⁹). Print the number of pairs i < j with aᵢ + aⱼ = x. Solve it with two pointers in O(n).' },
    hints: {
      uk: ['Перебір усіх пар — O(n²), для 2·10⁵ це 2·10¹⁰ перевірок. Масив відсортований — скористайтеся цим.', 'Поставте `lo` на початок, `hi` на кінець. Сума замала — збільшуйте `lo`, завелика — зменшуйте `hi`.', 'Коли сума збіглася, пару знайдено, і обидва вказівники зсуваються (числа різні). Сума двох чисел до 10⁹ ще вміщується в 32-бітний `int` (2·10⁹ < 2³¹ − 1), а для більших меж потрібен `long long`.'],
      en: ['Checking all pairs is O(n²): for 2·10⁵ that is 2·10¹⁰ checks. The array is sorted: use that.', 'Put `lo` at the start and `hi` at the end. Sum too small: increase `lo`; too large: decrease `hi`.', 'When the sum matches, a pair is found and both pointers move (the numbers are distinct). A sum of two numbers up to 10⁹ still fits in a 32-bit `int` (2·10⁹ < 2³¹ − 1); larger limits would need `long long`.'],
    },
    must: [
      { re: 'while\\s*\\(\\s*\\w+\\s*<\\s*\\w+\\s*\\)', msg: { uk: 'Потрібні два вказівники: цикл `while (lo < hi)`.', en: 'Use two pointers: a loop `while (lo < hi)`.' } },
      { re: '\\b\\w+\\s*--|--\\s*\\w+', msg: { uk: 'Правий вказівник рухається ліворуч: `hi--`.', en: 'The right pointer moves left: `hi--`.' } },
    ],
    starter: MAIN,
    solution: `#include <stdio.h>

static long long a[200000];

int main(void) {
    int n;
    long long x;
    scanf("%d %lld", &n, &x);
    for (int i = 0; i < n; i++) scanf("%lld", &a[i]);
    int lo = 0, hi = n - 1;
    long long count = 0;
    while (lo < hi) {
        long long s = a[lo] + a[hi];
        if (s == x) { count++; lo++; hi--; }
        else if (s < x) lo++;
        else hi--;
    }
    printf("%lld\\n", count);
    return 0;
}
`,
    sample: 2, tests: [{ in: '6 9\n1 2 4 5 7 11', out: '2' }, { in: '1 5\n5', out: '0' }, { in: '5 0\n-3 -1 0 1 3', out: '2' }, { in: '4 1999999998\n1 999999998 999999999 1000000000', out: '1' }, bigPairs(50000, 50000)],
  },
  {
    id: 'prefix-queries', subject: 'asd', topic: 'array-techniques',
    title: { uk: 'Суми на відрізках', en: 'Range sum queries' },
    task: { uk: 'Перший рядок — n і q (1 ≤ n, q ≤ 2·10⁵), другий — n цілих чисел (|aᵢ| ≤ 10⁹), далі q рядків `l r` (1 ≤ l ≤ r ≤ n). Для кожного запиту виведіть суму aₗ + … + aᵣ. Використайте префіксні суми: кожна відповідь за O(1).', en: 'The first line is n and q (1 ≤ n, q ≤ 2·10⁵), the second has n integers (|aᵢ| ≤ 10⁹), then q lines `l r` (1 ≤ l ≤ r ≤ n). For each query print aₗ + … + aᵣ. Use prefix sums: each answer in O(1).' },
    hints: {
      uk: ['Сумування кожного відрізка заново — O(nq), до 4·10¹⁰ операцій.', 'Префіксна сума `p[i]` — сума перших i чисел, `p[0] = 0`; кожну наступну отримують з попередньої одним додаванням.', 'Сума відрізка — різниця двох префіксів; зверніть увагу, який індекс віднімати, щоб `a[l]` залишився. Тип — `long long`.'],
      en: ['Summing each range from scratch is O(nq), up to 4·10¹⁰ operations.', 'The prefix sum `p[i]` is the sum of the first i numbers, `p[0] = 0`; each one comes from the previous with one addition.', 'A range sum is the difference of two prefixes; watch which index to subtract so that `a[l]` stays in. Use `long long`.'],
    },
    must: [
      { re: '\\w+\\s*\\[\\s*\\w+\\s*(\\+\\s*1\\s*)?\\]\\s*=\\s*\\w+\\s*\\[\\s*\\w+\\s*(-\\s*1\\s*)?\\]\\s*\\+|\\w+\\s*\\[\\s*\\w+\\s*\\]\\s*\\+=\\s*\\w+\\s*\\[\\s*\\w+\\s*-\\s*1\\s*\\]', msg: { uk: 'Побудуйте префіксні суми: `p[i] = p[i - 1] + a[i]`.', en: 'Build prefix sums: `p[i] = p[i - 1] + a[i]`.' } },
      { re: '\\w+\\s*\\[[^\\]]+\\]\\s*-\\s*\\w+\\s*\\[', msg: { uk: 'Відповідайте на запит різницею префіксів `p[r] - p[l - 1]`, без циклу.', en: 'Answer a query with the prefix difference `p[r] - p[l - 1]`, without a loop.' } },
    ],
    starter: MAIN,
    solution: `#include <stdio.h>

static long long p[200001];

int main(void) {
    int n, q;
    scanf("%d %d", &n, &q);
    for (int i = 1; i <= n; i++) {
        long long x;
        scanf("%lld", &x);
        p[i] = p[i - 1] + x;
    }
    while (q--) {
        int l, r;
        scanf("%d %d", &l, &r);
        printf("%lld\\n", p[r] - p[l - 1]);
    }
    return 0;
}
`,
    sample: 2, tests: [{ in: '5 3\n3 1 4 1 5\n1 5\n2 4\n3 3', out: '14\n6\n4' }, { in: '1 1\n-7\n1 1', out: '-7' }, { in: '4 2\n1000000000 1000000000 1000000000 1000000000\n1 4\n2 3', out: '4000000000\n2000000000' }, { in: '3 3\n-1 2 -3\n1 2\n2 3\n1 3', out: '1\n-1\n-2' }, bigPrefix(51, 50000, 10000)],
  },
  {
    id: 'hash-distinct', subject: 'asd', topic: 'hash-table',
    title: { uk: 'Різні числа через хеш-таблицю', en: 'Distinct numbers with a hash table' },
    task: { uk: 'Прочитайте n (1 ≤ n ≤ 2·10⁵) і n цілих чисел (|x| ≤ 10⁹). Виведіть, скільки серед них різних. Напишіть власну хеш-таблицю (ланцюжки або відкрита адресація) з хеш-функцією через остачу `%`; `qsort` заборонено.', en: 'Read n (1 ≤ n ≤ 2·10⁵) and n integers (|x| ≤ 10⁹). Print how many of them are distinct. Write your own hash table (chaining or open addressing) with a remainder `%` hash function; `qsort` is not allowed.' },
    hints: {
      uk: ['Порівнювати кожне число з усіма попередніми — O(n²), для 2·10⁵ це 2·10¹⁰ порівнянь.', 'Візьміть таблицю з простим розміром m, більшим за 2n (наприклад 400009), і масив прапорців «комірка зайнята».', 'Лінійне пробування: від `h = x mod m` ідіть уперед, доки не знайдете або цей самий ключ (уже був), або порожню комірку (новий ключ). Від’ємне x спершу приведіть до `unsigned`.'],
      en: ['Comparing each number with all previous ones is O(n²): for 2·10⁵ that is 2·10¹⁰ comparisons.', 'Take a table of prime size m larger than 2n (for example 400009) and an array of "slot is taken" flags.', 'Linear probing: from `h = x mod m` move forward until you find either the same key (seen before) or an empty slot (a new key). Convert a negative x to `unsigned` first.'],
    },
    must: [{ re: '%\\s*\\w+', msg: { uk: 'Потрібна хеш-функція через остачу: `h = x % M`.', en: 'A remainder hash function is needed: `h = x % M`.' } }],
    mustNot: [NO_QSORT, { re: 'for\\s*\\([^)]*\\)\\s*\\{?[^{}]*?for\\s*\\(\\s*int\\s+\\w+\\s*=\\s*0\\s*;\\s*\\w+\\s*<\\s*i\\b', msg: { uk: 'Порівняння з усіма попередніми числами — це O(n²); використайте хеш-таблицю.', en: 'Comparing with all previous numbers is O(n²); use a hash table.' } }],
    starter: MAIN,
    solution: `#include <stdio.h>
#include <stdbool.h>

#define M 400009

static int key[M];
static bool used[M];

int main(void) {
    int n, distinct = 0;
    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        int x;
        scanf("%d", &x);
        unsigned h = (unsigned)x % M;
        while (used[h] && key[h] != x) h = (h + 1) % M;
        if (!used[h]) {
            used[h] = true;
            key[h] = x;
            distinct++;
        }
    }
    printf("%d\\n", distinct);
    return 0;
}
`,
    sample: 2, tests: [{ in: '6\n1 2 1 3 2 1', out: '3' }, { in: '1\n-5', out: '1' }, { in: '5\n-1 1 -1 1 0', out: '3' }, { in: '4\n1000000000 -1000000000 1000000000 400009', out: '3' }, { in: '4\n0 400009 800018 0', out: '3' }, (() => { const a = randArr(61, 50000, 30000); return { in: `50000\n${a.join(' ')}`, out: String(new Set(a).size) }; })()],
  },
];

export const exerciseById = (id: string) => EXERCISES.find((e) => e.id === id);
