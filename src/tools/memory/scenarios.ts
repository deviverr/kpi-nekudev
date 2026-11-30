// Built-in scenarios of the memory visualizer. Line numbers are 1-based lines of `code`.
import { Mem, type Scenario } from './model';

const ch = (c: string) => (c === '\0' ? "'\\0'" : `'${c}'`);

function vars(): Scenario {
  const code = `int main(void) {
    int x = 10;
    int *p = &x;
    *p = 20;
    printf("%d\\n", x);
    return 0;
}`;
  const m = new Mem();
  m.frame('main', 'main()');
  m.snap(1, 'Виконання починається з main: на стеку створюється кадр цієї функції.', 'Execution starts in main: a stack frame is created for it.');
  m.scalar('x', 'int', 'int x', '10');
  m.snap(2, 'x займає 4 байти на стеку. Ліворуч — адреса цих байтів, праворуч — значення.', 'x takes 4 bytes on the stack. The address is on the left, the value on the right.');
  m.scalar('p', 'ptr', 'int *p', null);
  m.point('main.p', 'main.x');
  m.snap(3, 'p — вказівник: він зберігає адресу x (8 байтів). Стрілка означає «p вказує на x».', 'p is a pointer: it stores the address of x (8 bytes). The arrow means "p points to x".');
  m.set('main.x', '20');
  m.snap(4, '*p — це сама змінна x. Запис через вказівник змінив x, сам p не змінився.', '*p is x itself. Writing through the pointer changed x; p did not change.');
  m.print('20\n');
  m.snap(5, 'printf виводить x = 20.', 'printf prints x = 20.');
  m.ret();
  m.snap(6, 'main завершується, і її кадр стеку зникає разом з x та p.', 'main returns and its stack frame disappears along with x and p.');
  return { id: 'vars', title: { uk: 'Змінні й адреси', en: 'Variables and addresses' }, code, steps: m.steps };
}

function array(): Scenario {
  const code = `int main(void) {
    int a[4] = {1, 2, 3, 4};
    int *p = a;
    p++;
    *p = 20;
    p = p + 2;
    *p = 40;
    return 0;
}`;
  const m = new Mem();
  m.frame('main', 'main()');
  m.snap(1, 'Починається main.', 'main starts.');
  m.array('a', 'int', 4, ['1', '2', '3', '4']);
  m.snap(2, 'Масив — 4 елементи по 4 байти поспіль: адреси зростають на 4.', 'An array is 4 elements of 4 bytes in a row: addresses grow by 4.');
  m.scalar('p', 'ptr', 'int *p', null);
  m.point('main.p', 'main.a[0]');
  m.snap(3, 'Ім’я масиву у виразі — це адреса першого елемента: p = &a[0].', 'An array name in an expression is the address of its first element: p = &a[0].');
  m.point('main.p', 'main.a[1]');
  m.snap(4, 'p++ збільшує адресу не на 1 байт, а на sizeof(int) = 4: тепер p вказує на a[1].', 'p++ adds sizeof(int) = 4 bytes, not 1: p now points to a[1].');
  m.set('main.a[1]', '20');
  m.snap(5, '*p = 20 записує в a[1].', '*p = 20 writes to a[1].');
  m.point('main.p', 'main.a[3]');
  m.snap(6, 'p + 2 — це на 2 елементи (8 байтів) далі: p вказує на a[3].', 'p + 2 is 2 elements (8 bytes) further: p points to a[3].');
  m.set('main.a[3]', '40');
  m.snap(7, '*p = 40 записує в a[3]. Те саме, що p[0] = 40 або a[3] = 40.', '*p = 40 writes to a[3]. Same as p[0] = 40 or a[3] = 40.');
  m.ret();
  m.snap(8, 'main завершується, масив і вказівник зникають зі стеку.', 'main returns; the array and the pointer leave the stack.');
  return { id: 'array', title: { uk: 'Масив і арифметика вказівників', en: 'Arrays and pointer arithmetic' }, code, steps: m.steps };
}

function swap(): Scenario {
  const code = `void swap(int *a, int *b) {
    int t = *a;
    *a = *b;
    *b = t;
}

int main(void) {
    int x = 3, y = 7;
    swap(&x, &y);
    printf("%d %d\\n", x, y);
    return 0;
}`;
  const m = new Mem();
  m.frame('main', 'main()');
  m.snap(7, 'Починається main.', 'main starts.');
  m.scalar('x', 'int', 'int x', '3');
  m.scalar('y', 'int', 'int y', '7');
  m.snap(8, 'x і y лежать у кадрі main.', 'x and y live in the frame of main.');
  m.frame('swap', 'swap(int *a, int *b)');
  m.scalar('a', 'ptr', 'int *a', null); m.point('swap.a', 'main.x');
  m.scalar('b', 'ptr', 'int *b', null); m.point('swap.b', 'main.y');
  m.snap(1, 'Виклик swap створює новий кадр нижче. Параметри a і b отримують копії адрес x і y.', 'Calling swap creates a new frame below. Parameters a and b receive copies of the addresses of x and y.');
  m.scalar('t', 'int', 'int t', '3');
  m.snap(2, 't = *a: читаємо значення за адресою a, тобто x = 3.', 't = *a: read the value at address a, i.e. x = 3.');
  m.set('main.x', '7');
  m.snap(3, '*a = *b: у x записується значення y. Змінюється змінна main, а не копія.', '*a = *b: the value of y is written into x. The variable of main changes, not a copy.');
  m.set('main.y', '3');
  m.snap(4, '*b = t: у y записується 3.', '*b = t: 3 is written into y.');
  m.ret();
  m.snap(5, 'swap повертається: її кадр зникає, але x і y вже обміняні.', 'swap returns: its frame disappears, but x and y are already swapped.');
  m.print('7 3\n');
  m.snap(10, 'printf виводить 7 3. Без вказівників swap обміняв би лише свої копії.', 'printf prints 7 3. Without pointers swap would only swap its own copies.');
  m.ret();
  m.snap(11, 'main завершується.', 'main returns.');
  return { id: 'swap', title: { uk: 'Виклик функції: swap(&x, &y)', en: 'Function call: swap(&x, &y)' }, code, steps: m.steps };
}

function heap(): Scenario {
  const code = `#include <stdlib.h>

int main(void) {
    int n = 3;
    int *a = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++)
        a[i] = i * i;
    free(a);
    // a[0] = 5;  — не можна: пам’ять звільнено
    a = NULL;
    return 0;
}`;
  const m = new Mem();
  m.frame('main', 'main()');
  m.snap(3, 'Починається main.', 'main starts.');
  m.scalar('n', 'int', 'int n', '3');
  m.snap(4, 'n = 3 — на стеку.', 'n = 3 is on the stack.');
  m.scalar('a', 'ptr', 'int *a', null);
  const b = m.malloc('int[3]', 'int', ['[0]', '[1]', '[2]']);
  m.point('main.a', `${b.id}[0]`);
  m.snap(5, 'malloc виділяє 12 байтів у купі й повертає адресу першого байта. Вміст поки випадковий.', 'malloc reserves 12 bytes on the heap and returns the address of the first byte. The contents are garbage so far.');
  m.scalar('i', 'int', 'int i', '0');
  m.snap(6, 'Цикл: i = 0, умова 0 < 3 істинна.', 'Loop: i = 0, condition 0 < 3 holds.');
  m.set(`${b.id}[0]`, '0');
  m.snap(7, 'a[i] — це *(a + i): запис іде в купу, а не на стек.', 'a[i] is *(a + i): the write goes to the heap, not the stack.');
  m.set('main.i', '1');
  m.snap(6, 'i = 1.', 'i = 1.');
  m.set(`${b.id}[1]`, '1');
  m.snap(7, 'a[1] = 1.', 'a[1] = 1.');
  m.set('main.i', '2');
  m.snap(6, 'i = 2.', 'i = 2.');
  m.set(`${b.id}[2]`, '4');
  m.snap(7, 'a[2] = 4.', 'a[2] = 4.');
  m.set('main.i', '3');
  m.snap(6, 'i = 3: умова 3 < 3 хибна, цикл завершується.', 'i = 3: condition 3 < 3 fails, the loop ends.');
  m.drop('i');
  m.free(b.id);
  m.dangle('main.a');
  m.snap(8, 'free повертає блок купі. Але a досі містить стару адресу — це висячий вказівник.', 'free gives the block back to the heap. But a still holds the old address: a dangling pointer.', true);
  m.snap(9, 'Читати чи писати через a тепер не можна: це невизначена поведінка.', 'Reading or writing through a is now forbidden: undefined behaviour.', true);
  m.point('main.a', null);
  m.forget(b.id);
  m.snap(10, 'a = NULL: вказівник більше нікуди не вказує, і це видно перевіркою a == NULL.', 'a = NULL: the pointer points nowhere, which a == NULL can check.');
  m.ret();
  m.snap(11, 'main завершується.', 'main returns.');
  return { id: 'heap', title: { uk: 'malloc і free', en: 'malloc and free' }, code, steps: m.steps };
}

function string(): Scenario {
  const code = `int main(void) {
    char s[] = "hi";
    printf("%zu\\n", sizeof s);
    s[0] = 'H';
    char *p = s;
    while (*p != '\\0')
        p++;
    printf("%s %d\\n", s, (int)(p - s));
    return 0;
}`;
  const m = new Mem();
  m.frame('main', 'main()');
  m.snap(1, 'Починається main.', 'main starts.');
  m.array('s', 'char', 3, [ch('h'), ch('i'), ch('\0')], 'char s[3]');
  m.snap(2, 'Рядок "hi" — це масив із 3 char: \'h\', \'i\' і завершальний \'\\0\'. Кожен char — 1 байт.', 'The string "hi" is an array of 3 chars: \'h\', \'i\' and the terminating \'\\0\'. Each char is 1 byte.');
  m.print('3\n');
  m.snap(3, 'sizeof s = 3: нуль-термінатор теж займає байт.', 'sizeof s = 3: the null terminator takes a byte too.');
  m.set('main.s[0]', ch('H'));
  m.snap(4, 's[0] = \'H\' змінює перший байт масиву.', 's[0] = \'H\' changes the first byte of the array.');
  m.scalar('p', 'ptr', 'char *p', null);
  m.point('main.p', 'main.s[0]');
  m.snap(5, 'p вказує на перший символ рядка.', 'p points to the first character of the string.');
  m.snap(6, '*p = \'H\', не \'\\0\' — тіло циклу виконується.', "*p = 'H', not '\\0': the loop body runs.");
  m.point('main.p', 'main.s[1]');
  m.snap(7, 'p++ для char * зсуває адресу на 1 байт.', 'p++ on a char * moves the address by 1 byte.');
  m.snap(6, '*p = \'i\' — ще не кінець.', "*p = 'i': not the end yet.");
  m.point('main.p', 'main.s[2]');
  m.snap(7, 'p++: тепер p вказує на \'\\0\'.', "p++: p now points to '\\0'.");
  m.snap(6, '*p == \'\\0\' — цикл зупиняється. Так strlen знаходить кінець рядка.', "*p == '\\0': the loop stops. This is how strlen finds the end of a string.");
  m.print('Hi 2\n');
  m.snap(8, 'p - s = 2: різниця адрес у елементах — це довжина рядка.', 'p - s = 2: the address difference in elements is the string length.');
  m.ret();
  m.snap(9, 'main завершується.', 'main returns.');
  return { id: 'string', title: { uk: 'Рядок і \'\\0\'', en: "Strings and '\\0'" }, code, steps: m.steps };
}

function struct(): Scenario {
  const code = `#include <stdlib.h>

struct Point { int x; int y; };

int main(void) {
    struct Point a = {1, 2};
    struct Point *p = &a;
    p->x = 10;
    (*p).y = 20;
    struct Point *q = malloc(sizeof *q);
    q->x = p->x + 1;
    q->y = 0;
    free(q);
    q = NULL;
    return 0;
}`;
  const m = new Mem();
  m.frame('main', 'main()');
  m.snap(5, 'Починається main.', 'main starts.');
  m.local('a', 'struct Point a', [{ name: 'x', type: 'int' }, { name: 'y', type: 'int' }], ['1', '2'], ['.x', '.y']);
  m.snap(6, 'Структура — поля підряд у пам’яті: a.x і за ним a.y (8 байтів разом).', 'A struct is its fields in a row: a.x then a.y (8 bytes in total).');
  m.scalar('p', 'ptr', 'struct Point *p', null);
  m.point('main.p', 'main.a.x');
  m.snap(7, 'p = &a: адреса структури збігається з адресою її першого поля.', 'p = &a: the address of a struct equals the address of its first field.');
  m.set('main.a.x', '10');
  m.snap(8, 'p->x — скорочення для (*p).x: змінюється a.x.', 'p->x is short for (*p).x: a.x changes.');
  m.set('main.a.y', '20');
  m.snap(9, '(*p).y = 20 — те саме, що p->y = 20.', '(*p).y = 20 is the same as p->y = 20.');
  m.scalar('q', 'ptr', 'struct Point *q', null);
  const b = m.malloc('struct Point', 'int', ['.x', '.y']);
  m.point('main.q', `${b.id}.x`);
  m.snap(10, 'malloc(sizeof *q) виділяє в купі місце під одну структуру (8 байтів).', 'malloc(sizeof *q) reserves room for one struct on the heap (8 bytes).');
  m.set(`${b.id}.x`, '11');
  m.snap(11, 'q->x = p->x + 1 = 11: читаємо зі стеку, пишемо в купу.', 'q->x = p->x + 1 = 11: read from the stack, write to the heap.');
  m.set(`${b.id}.y`, '0');
  m.snap(12, 'q->y = 0.', 'q->y = 0.');
  m.free(b.id);
  m.dangle('main.q');
  m.snap(13, 'free(q) звільняє структуру, але q досі вказує туди — висячий вказівник.', 'free(q) releases the struct, but q still points there: a dangling pointer.', true);
  m.point('main.q', null);
  m.forget(b.id);
  m.snap(14, 'q = NULL — безпечний стан вказівника.', 'q = NULL is the safe state for the pointer.');
  m.ret();
  m.snap(15, 'main завершується.', 'main returns.');
  return { id: 'struct', title: { uk: 'Структура й ->', en: 'Structs and ->' }, code, steps: m.steps };
}

export const SCENARIOS: Scenario[] = [vars(), array(), swap(), heap(), string(), struct()];
export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id);
