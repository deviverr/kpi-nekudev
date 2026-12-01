import type { Lang } from '../../data/subjects';

interface Rule { re: RegExp; uk: string; en: string }

/** Friendly explanations for common clang diagnostics. Order matters: first match wins per line. */
export const RULES: Rule[] = [
  { re: /expected ';'/, uk: 'Бракує крапки з комою `;` у кінці інструкції. Часто вона потрібна в рядку вище за вказаний.', en: 'A semicolon `;` is missing at the end of a statement, often on the line above the one shown.' },
  { re: /use of undeclared identifier '(\w+)'/, uk: 'Ім’я `$1` не оголошене: перевірте написання (C розрізняє великі й малі літери) і чи оголосили ви змінну до використання.', en: 'The name `$1` is not declared: check spelling (C is case-sensitive) and that the variable is declared before use.' },
  { re: /call to undeclared (?:library )?function '(\w+)'|implicit (?:declaration of function|ly declaring library function) '(\w+)'/, uk: 'Функція `$1$2` не оголошена. Додайте потрібний `#include` (наприклад, `<stdio.h>` для printf, `<math.h>` для sqrt, `<stdlib.h>` для malloc, `<string.h>` для strlen) або оголосіть її вище.', en: 'Function `$1$2` is not declared. Add the right `#include` (`<stdio.h>` for printf, `<math.h>` for sqrt, `<stdlib.h>` for malloc, `<string.h>` for strlen) or declare it above.' },
  { re: /expected '\}'|expected '\)'|expected ']'/, uk: 'Дужки не збалансовані: десь бракує закривальної `}` `)` або `]`. Порахуйте пари.', en: 'Brackets are unbalanced: a closing `}` `)` or `]` is missing somewhere. Count the pairs.' },
  { re: /extraneous closing brace/, uk: 'Зайва закривальна дужка `}`.', en: 'An extra closing brace `}`.' },
  { re: /format specifies type '([^']+)' but the argument has type '([^']+)'/, uk: 'Специфікатор у рядку формату очікує `$1`, а передано `$2`. Наприклад: `%d` — int, `%lld` — long long, `%f` — double (у scanf — `%lf`), `%c` — char, `%s` — рядок, `%zu` — size_t, `%ld` — long.', en: 'The format specifier expects `$1` but got `$2`. For example: `%d` int, `%lld` long long, `%f` double (`%lf` in scanf), `%c` char, `%s` string, `%zu` size_t, `%ld` long.' },
  { re: /more '%' conversions than data arguments/, uk: 'У рядку формату більше `%…`, ніж переданих значень.', en: 'There are more `%…` in the format string than values passed.' },
  { re: /data argument not used by format string/, uk: 'Передано більше значень, ніж `%…` у рядку формату.', en: 'More values were passed than `%…` in the format string.' },
  { re: /variable '(\w+)' is uninitialized when used|variable '(\w+)' may be uninitialized/, uk: 'Змінна `$1$2` використовується до того, як отримала значення — там «сміття». Ініціалізуйте її, наприклад `= 0`.', en: 'Variable `$1$2` is used before it gets a value, so it holds garbage. Initialise it, e.g. `= 0`.' },
  { re: /using the result of an assignment as a condition/, uk: 'В умові стоїть `=` (присвоєння). Для порівняння потрібно `==`.', en: 'The condition uses `=` (assignment). Comparison needs `==`.' },
  { re: /unused variable '(\w+)'/, uk: 'Змінна `$1` оголошена, але не використовується. Це лише попередження.', en: 'Variable `$1` is declared but never used. Just a warning.' },
  { re: /non-void function does not return a value|control reaches end of non-void function/, uk: 'Функція має повертати значення (`return …;`), але на якомусь шляху виконання `return` немає.', en: 'The function must return a value (`return …;`) but some path has no `return`.' },
  { re: /incompatible pointer to integer conversion|incompatible integer to pointer conversion/, uk: 'Змішано вказівник і число. Можливо, бракує `&` у scanf або `*` при розіменуванні.', en: 'A pointer and an integer are mixed. Maybe `&` is missing in scanf, or `*` when dereferencing.' },
  { re: /array index (\d+) is past the end of the array/, uk: 'Індекс $1 виходить за межі масиву. Індекси йдуть від 0 до N−1.', en: 'Index $1 is past the end of the array. Indices go from 0 to N−1.' },
  { re: /redefinition of '(\w+)'/, uk: '`$1` оголошено двічі в одній області видимості.', en: '`$1` is defined twice in the same scope.' },
  { re: /too few arguments to function call/, uk: 'Функції передано менше аргументів, ніж у її оголошенні.', en: 'Fewer arguments were passed than the function declares.' },
  { re: /too many arguments to function call/, uk: 'Функції передано більше аргументів, ніж у її оголошенні.', en: 'More arguments were passed than the function declares.' },
  { re: /comparison of integers of different signs/, uk: 'Порівнюються знакове й беззнакове числа (наприклад, int і size_t): −1 може стати дуже великим. Приведіть типи.', en: 'Signed and unsigned integers are compared (e.g. int and size_t): −1 can become huge. Make the types match.' },
  { re: /'(\w+\.h)' file not found/, uk: 'Заголовка `$1` немає. Перевірте назву; у браузері доступна лише стандартна бібліотека C.', en: 'Header `$1` not found. Check the name; only the standard C library is available in the browser.' },
  { re: /undefined symbol: (\w+)/, uk: 'Функцію `$1` оголошено, але ніде не визначено (немає тіла), або в назві помилка. Для `main` — перевірте, що вона є.', en: 'Function `$1` is declared but never defined (no body), or the name is misspelled. For `main`, make sure it exists.' },
  { re: /invalid operands to binary expression/, uk: 'Операцію не можна застосувати до таких типів. Найчастіша причина в новачків — пропущена `;` у кінці попереднього рядка: тоді компілятор склеює два рядки в один вираз (наприклад, `*a` читає як множення).', en: 'This operation cannot be applied to these types. A common beginner cause is a missing `;` at the end of the previous line, so the compiler joins two lines into one expression (e.g. it reads `*a` as multiplication).' },
  { re: /unused parameter '(\w+)'/, uk: 'Параметр `$1` не використовується у функції. Це лише попередження: можливо, ви забули його застосувати.', en: 'Parameter `$1` is not used in the function. Just a warning: maybe you forgot to use it.' },
  { re: /has no effect|expression result unused/, uk: 'Вираз обчислюється, але результат нікуди не йде (наприклад, `x + 1;` замість `x = x + 1;` або `a == b;` замість `a = b;`).', en: 'The expression is computed but its result goes nowhere (e.g. `x + 1;` instead of `x = x + 1;`, or `a == b;` instead of `a = b;`).' },
  { re: /incompatible pointer types/, uk: 'Вказівник одного типу передано туди, де очікується інший. Перевірте `&`, `*` і типи параметрів.', en: 'A pointer of one type is passed where another is expected. Check `&`, `*` and the parameter types.' },
  { re: /returning '.*' from a function with incompatible result type|address of stack memory/, uk: 'Функція повертає не той тип або адресу локальної змінної — після виходу з функції ця пам’ять уже не ваша.', en: 'The function returns the wrong type or the address of a local variable; that memory is no longer yours after the function returns.' },
  { re: /expected expression/, uk: 'Тут очікувався вираз: можливо, зайвий символ, пропущене значення або незакрита дужка.', en: 'An expression was expected: maybe a stray symbol, a missing value or an unclosed bracket.' },
  { re: /missing terminating '"' character|missing terminating ' character/, uk: 'Не закриті лапки. Рядок має закінчуватися `"` у тому ж рядку коду.', en: 'Quotes are not closed. A string must end with `"` on the same line of code.' },
  { re: /multi-character character constant/, uk: 'Кілька символів у одинарних лапках. Для рядка потрібні подвійні лапки: `"abc"`.', en: 'Several characters in single quotes. Strings need double quotes: `"abc"`.' },
  { re: /division by zero/, uk: 'Ділення на нуль — невизначена поведінка (undefined behavior).', en: 'Division by zero is undefined behavior.' },
];

export interface Diag { line: number; col: number; kind: 'error' | 'warning' | 'note'; msg: string; explain?: string }

export function parseDiagnostics(text: string, lang: Lang): Diag[] {
  const out: Diag[] = [];
  for (const m of text.matchAll(/^[\w./-]+\.c:(\d+):(\d+): (error|warning|note): (.*)$/gm)) {
    const d: Diag = { line: +m[1]!, col: +m[2]!, kind: m[3] as Diag['kind'], msg: m[4]! };
    for (const r of RULES) {
      const mm = d.msg.match(r.re);
      if (mm) { d.explain = r[lang].replace(/\$(\d)/g, (_, i) => mm[+i] ?? ''); break; }
    }
    out.push(d);
  }
  const ld = text.match(/wasm-ld: error: .*undefined symbol: (\w+)/);
  if (ld) {
    const r = RULES.find((x) => x.re.source.startsWith('undefined symbol'))!;
    out.push({ line: 0, col: 0, kind: 'error', msg: ld[0], explain: r[lang].replace(/\$1/g, ld[1]!) });
  }
  return out;
}

export function explainRuntime(exit: number, trap: string | undefined, lang: Lang): string | null {
  if (!trap) {
    if (exit === 0) return null;
    return lang === 'uk'
      ? `Програма завершилась з кодом ${exit}: main повернула ${exit} або було викликано exit(${exit}). Код 0 означає «успішно».`
      : `The program finished with exit code ${exit}: main returned ${exit} or exit(${exit}) was called. Code 0 means success.`;
  }
  if (/out of bounds|memory access/i.test(trap))
    return lang === 'uk' ? 'Звернення до пам’яті поза межами (аналог Segmentation fault): вихід за межі масиву, NULL-вказівник або звільнена пам’ять.' : 'Out-of-bounds memory access (like a segmentation fault): array overrun, NULL pointer or freed memory.';
  if (/divide by zero|integer overflow/i.test(trap))
    return lang === 'uk' ? 'Цілочисельне ділення на нуль.' : 'Integer division by zero.';
  if (/stack|call stack/i.test(trap))
    return lang === 'uk' ? 'Переповнення стеку: рекурсія без умови виходу або завелика.' : 'Stack overflow: recursion without a base case, or too deep.';
  if (/unreachable/i.test(trap))
    return lang === 'uk'
      ? 'Програму зупинено: невизначена поведінка (undefined behavior). Найчастіше це розіменування NULL, вихід за межі масиву, переповнення знакового цілого або ділення на нуль. Також так закінчуються abort() і невдалий assert().'
      : 'The program was stopped: undefined behavior. Most often a NULL dereference, an array index out of bounds, signed integer overflow or division by zero. abort() and a failed assert() also end this way.';
  return lang === 'uk' ? `Аварійна зупинка: ${trap}` : `Crashed: ${trap}`;
}
