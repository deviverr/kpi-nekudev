// Business document templates (ДСТУ 4163:2020 layout conventions) — pure data + renderers (HTML for Word, preview HTML, plain text).
export type L = 'uk' | 'en';
type Txt = Record<L, string>;

export interface Field {
  key: string;
  label: Txt;
  def: string;
  multiline?: boolean;
  optional?: boolean;
  options?: string[];
  note?: Txt;
}

export type Block =
  | { k: 'right'; lines: string[] }
  | { k: 'left'; lines: string[] }
  | { k: 'center'; text: string; strong?: boolean; space?: boolean }
  | { k: 'p'; text: string }
  | { k: 'label'; text: string }
  | { k: 'pair'; left: string; right: string }
  | { k: 'sign'; role: string; name: string }
  | { k: 'gap' };

export interface Template { id: string; name: Txt; fields: Field[]; build: (v: (key: string) => string, has: (key: string) => boolean) => Block[] }

const N = {
  addrPos: { uk: 'Адресат — праворуч угорі. Посаду й назву установи пишемо в давальному відмінку.', en: 'Addressee — top right; position and institution in the dative case.' },
  addrName: { uk: 'Власне ім’я та ПРІЗВИЩЕ адресата в давальному відмінку, прізвище великими літерами: Петру КОВАЛЕНКУ.', en: 'Addressee’s first name and SURNAME in the dative, surname in capitals.' },
  author: { uk: 'Автор заяви — під адресатом, у родовому відмінку: студента групи КП-6Х.', en: 'Author of the application — under the addressee, genitive case.' },
  authorName: { uk: 'Ім’я та ПРІЗВИЩЕ автора в родовому відмінку: Івана ПЕТРЕНКА.', en: 'Author’s first name and SURNAME in the genitive.' },
  date: { uk: 'Дата: цифровий спосіб — 05.12.2026, словесно-цифровий — 5 грудня 2026 року.', en: 'Date: numeric 05.12.2026 or with the month in words.' },
  signName: { uk: 'Підпис за ДСТУ 4163:2020: посада, особистий підпис, власне ім’я та ПРІЗВИЩЕ (ім’я спочатку, прізвище великими літерами).', en: 'Signature per DSTU 4163:2020: position, personal signature, first name then SURNAME in capitals.' },
  signPos: { uk: 'Найменування посади особи, яка підписує документ.', en: 'Position of the person who signs.' },
  textZ: { uk: 'Текст заяви починають словом «Прошу…»; причину й дати називають конкретно.', en: 'An application starts with «Прошу…» (“I ask…”), with concrete reason and dates.' },
  attach: { uk: 'Відмітка про додаток: назва документа, кількість аркушів і примірників (на 1 арк. в 1 прим.).', en: 'Attachment: document name, number of sheets and copies.' },
  heading: { uk: 'Заголовок до тексту відповідає на питання «про що?»: Про …', en: 'The heading answers “about what?”: Про …' },
  index: { uk: 'Реєстраційний індекс (номер) документа ставлять в одному рядку з датою.', en: 'Registration index (number), on the same line as the date.' },
  place: { uk: 'Місце складення зазначають, якщо його не видно з назви установи: м. Київ.', en: 'Place of issue, if not evident from the institution name.' },
  org: { uk: 'Найменування установи (організації) — угорі посередині.', en: 'Name of the institution — top centre.' },
  cert: { uk: 'Засвідчення копії (витягу): «Згідно з оригіналом», посада, особистий підпис, ім’я ПРІЗВИЩЕ, дата.', en: 'Copy certification: «Згідно з оригіналом» (true copy), position, signature, name, date.' },
  text: { uk: 'Текст документа: коротко, без зайвих слів, від першої особи (я, прошу, повідомляю).', en: 'Body text: concise, in the first person.' },
  text3: { uk: 'Текст характеристики — від третьої особи: навчання, громадська робота, особисті якості.', en: 'Reference text in the third person: studies, activities, personal qualities.' },
  purpose: { uk: 'Мета видачі: для подання за місцем вимоги або до конкретної установи.', en: 'Purpose of issue.' },
} satisfies Record<string, Txt>;

const f = (key: string, uk: string, en: string, def: string, extra: Partial<Field> = {}): Field => ({ key, label: { uk, en }, def, ...extra });

const DEAN = 'Деканові факультету інформатики та обчислювальної техніки';
const addressee = (pos = DEAN, name = 'Петру КОВАЛЕНКУ'): Field[] => [
  f('addrPos', 'Адресат: посада', 'Addressee: position', pos, { note: N.addrPos }),
  f('addrName', 'Адресат: ім’я ПРІЗВИЩЕ', 'Addressee: name', name, { note: N.addrName }),
];

function zayava(id: string, name: Txt, text: string, attach: string, pos?: string, addrName?: string): Template {
  return {
    id, name,
    fields: [
      ...addressee(pos, addrName),
      f('author', 'Автор: хто (родовий відмінок)', 'Author (genitive)', 'студента групи КП-6Х', { note: N.author }),
      f('authorName', 'Автор: ім’я ПРІЗВИЩЕ', 'Author: name', 'Івана ПЕТРЕНКА', { note: N.authorName }),
      f('text', 'Текст', 'Text', text, { multiline: true, note: N.textZ }),
      f('attach', 'Додаток', 'Attachment', attach, { optional: true, note: N.attach }),
      f('date', 'Дата', 'Date', '05.12.2026', { note: N.date }),
      f('signName', 'Підпис: ім’я ПРІЗВИЩЕ', 'Signature: name', 'Іван ПЕТРЕНКО', { note: N.signName }),
    ],
    build: (v, has) => [
      { k: 'right', lines: [v('addrPos'), v('addrName'), v('author'), v('authorName')] },
      { k: 'center', text: 'ЗАЯВА', space: true },
      { k: 'p', text: v('text') },
      ...(has('attach') ? [{ k: 'p', text: v('attach') } as Block] : []),
      { k: 'gap' },
      { k: 'pair', left: v('date'), right: `(підпис)   ${v('signName')}` },
    ],
  };
}

const signFields = (pos: string, name: string): Field[] => [
  f('signPos', 'Підпис: посада', 'Signature: position', pos, { note: N.signPos }),
  f('signName', 'Підпис: ім’я ПРІЗВИЩЕ', 'Signature: name', name, { note: N.signName }),
];

const protoHead = (title: string): Field[] => [
  f('org', 'Установа', 'Institution', 'Студентська рада факультету інформатики та обчислювальної техніки', { note: N.org }),
  f('date', 'Дата', 'Date', '05.12.2026', { note: N.date }),
  f('number', 'Номер', 'Number', '3', { note: N.index }),
  f('place', 'Місце складення', 'Place', 'м. Київ', { note: N.place }),
  f('heading', 'Заголовок', 'Heading', title, { note: { uk: 'Вид засідання в родовому відмінку: засідання студентської ради.', en: 'Kind of meeting (genitive).' } }),
  f('chair', 'Голова', 'Chair', 'Іван ПЕТРЕНКО'),
  f('secretary', 'Секретар', 'Secretary', 'Олена КОВАЛЬ'),
  f('present', 'Присутні', 'Present', '12 осіб (список додається)', { note: { uk: 'Якщо присутніх понад 15, указують кількість і «список додається».', en: 'If more than 15, give the number and attach the list.' } }),
];
const protoTop = (v: (k: string) => string, title: string): Block[] => [
  { k: 'center', text: v('org'), strong: true },
  { k: 'center', text: title, space: true },
  { k: 'pair', left: v('date'), right: `№ ${v('number')}` },
  { k: 'center', text: v('place') },
  { k: 'center', text: v('heading'), space: true },
  { k: 'gap' },
  { k: 'p', text: `Голова — ${v('chair')}` },
  { k: 'p', text: `Секретар — ${v('secretary')}` },
  { k: 'p', text: `Присутні: ${v('present')}` },
];
const protoSigns = (v: (k: string) => string): Block[] => [
  { k: 'gap' },
  { k: 'sign', role: 'Голова', name: v('chair') },
  { k: 'sign', role: 'Секретар', name: v('secretary') },
];

const itemNo = (s: string) => s.match(/^\s*(\d+)\./)?.[1] ?? '';

export const TEMPLATES: Template[] = [
  zayava('zayava-leave', { uk: 'Заява: академічна відпустка', en: 'Application: academic leave' },
    'Прошу надати мені академічну відпустку за медичними показаннями з 01.02.2027 до 31.01.2028.',
    'Додаток: висновок лікарсько-консультаційної комісії на 1 арк. в 1 прим.'),
  zayava('zayava-retake', { uk: 'Заява: перескладання', en: 'Application: exam retake' },
    'Прошу дозволити мені перескладання екзамену з дисципліни «Вища математика» у зв’язку з хворобою під час екзаменаційної сесії.',
    'Додаток: медична довідка на 1 арк. в 1 прим.'),
  zayava('zayava-transfer', { uk: 'Заява: переведення', en: 'Application: transfer' },
    'Прошу перевести мене на навчання за спеціальністю «Комп’ютерна інженерія» з 01.02.2027.',
    'Додаток: академічна довідка на 1 арк. в 1 прим.',
    'Ректорові Національного технічного університету України «Київський політехнічний інститут імені Ігоря Сікорського»', 'Олександру БОНДАРЕНКУ'),
  {
    id: 'sluzhbova', name: { uk: 'Службова записка (доповідна / службова)', en: 'Internal memo (report / service note)' },
    fields: [
      f('unit', 'Структурний підрозділ', 'Department', 'Група КП-6Х', { note: { uk: 'Назва підрозділу-автора — угорі ліворуч.', en: 'Author’s unit — top left.' } }),
      ...addressee(),
      f('kind', 'Вид документа', 'Document type', 'ДОПОВІДНА ЗАПИСКА', { options: ['ДОПОВІДНА ЗАПИСКА', 'СЛУЖБОВА ЗАПИСКА'], note: { uk: 'Доповідна — керівникові про факти й події; службова — між підрозділами.', en: 'A report goes to a superior; a service note between units.' } }),
      f('date', 'Дата', 'Date', '05.12.2026', { note: N.date }),
      f('index', 'Індекс', 'Index', '12', { note: N.index }),
      f('heading', 'Заголовок', 'Heading', 'Про пропуски занять', { note: N.heading }),
      f('text', 'Текст', 'Text', 'Повідомляю, що студенти групи КП-6Х Іван ПЕТРЕНКО та Олена КОВАЛЬ з 01.12.2026 до 05.12.2026 не відвідували занять з дисципліни «Програмування». Причини відсутності невідомі.', { multiline: true, note: N.text }),
      ...signFields('Староста групи КП-6Х', 'Іван ПЕТРЕНКО'),
    ],
    build: (v) => [
      { k: 'left', lines: [v('unit')] },
      { k: 'right', lines: [v('addrPos'), v('addrName')] },
      { k: 'center', text: v('kind'), space: true },
      { k: 'pair', left: v('date'), right: `№ ${v('index')}` },
      { k: 'label', text: v('heading') },
      { k: 'p', text: v('text') },
      { k: 'gap' },
      { k: 'sign', role: v('signPos'), name: v('signName') },
    ],
  },
  {
    id: 'poiasniuvalna', name: { uk: 'Пояснювальна записка', en: 'Explanatory note' },
    fields: [
      ...addressee(),
      f('date', 'Дата', 'Date', '05.12.2026', { note: N.date }),
      f('heading', 'Заголовок', 'Heading', 'Про відсутність на заняттях', { note: N.heading }),
      f('text', 'Текст', 'Text', 'Я, студент групи КП-6Х Іван ПЕТРЕНКО, був відсутній на заняттях 03.12.2026, оскільки супроводжував родича до лікарні. Документ, що це підтверджує, додаю.', { multiline: true, note: N.text }),
      ...signFields('Студент групи КП-6Х', 'Іван ПЕТРЕНКО'),
    ],
    build: (v) => [
      { k: 'right', lines: [v('addrPos'), v('addrName')] },
      { k: 'center', text: 'ПОЯСНЮВАЛЬНА ЗАПИСКА', space: true },
      { k: 'left', lines: [v('date')] },
      { k: 'label', text: v('heading') },
      { k: 'p', text: v('text') },
      { k: 'gap' },
      { k: 'sign', role: v('signPos'), name: v('signName') },
    ],
  },
  {
    id: 'protokol', name: { uk: 'Протокол (повний)', en: 'Minutes (full)' },
    fields: [
      ...protoHead('засідання студентської ради'),
      f('agenda', 'Порядок денний', 'Agenda', '1. Про підготовку до зимової екзаменаційної сесії.\n2. Різне.', { multiline: true }),
      f('heard', 'Слухали', 'Heard', 'Івана ПЕТРЕНКА — про графік консультацій перед сесією.', { multiline: true, note: { uk: 'Хто доповідав (родовий відмінок) і про що.', en: 'Who reported (genitive) and on what.' } }),
      f('spoke', 'Виступили', 'Spoke', 'Олена КОВАЛЬ — запропонувала оприлюднити графік у спільному каналі групи.', { multiline: true, optional: true }),
      f('vote', 'Голосування', 'Vote', 'Голосували: «за» — 12, «проти» — 0, «утрималися» — 0.', { optional: true }),
      f('decided', 'Ухвалили', 'Decided', '1.1. Оприлюднити графік консультацій до 10.12.2026.\n1.2. Відповідальна — Олена КОВАЛЬ.', { multiline: true }),
    ],
    build: (v, has) => [
      ...protoTop(v, 'ПРОТОКОЛ'),
      { k: 'label', text: 'ПОРЯДОК ДЕННИЙ:' },
      { k: 'p', text: v('agenda') },
      { k: 'label', text: '1. СЛУХАЛИ:' },
      { k: 'p', text: v('heard') },
      ...(has('spoke') ? [{ k: 'label', text: 'ВИСТУПИЛИ:' } as Block, { k: 'p', text: v('spoke') } as Block] : []),
      ...(has('vote') ? [{ k: 'p', text: v('vote') } as Block] : []),
      { k: 'label', text: 'УХВАЛИЛИ:' },
      { k: 'p', text: v('decided') },
      ...protoSigns(v),
    ],
  },
  {
    id: 'vytiah', name: { uk: 'Витяг з протоколу', en: 'Extract from minutes' },
    fields: [
      ...protoHead('засідання студентської ради'),
      f('item', 'Питання порядку денного', 'Agenda item', '2. Про відзначення активістів.', { note: { uk: 'У витязі наводять лише потрібне питання з його номером.', en: 'Only the relevant item, with its number.' } }),
      f('heard', 'Слухали', 'Heard', 'Олену КОВАЛЬ — про відзначення студентів за організацію тижня факультету.', { multiline: true }),
      f('decided', 'Ухвалили', 'Decided', 'Оголосити подяку студентові групи КП-6Х Івану ПЕТРЕНКУ.', { multiline: true }),
      f('certPos', 'Засвідчення: посада', 'Certified by: position', 'Секретар', { note: N.cert }),
      f('certName', 'Засвідчення: ім’я ПРІЗВИЩЕ', 'Certified by: name', 'Олена КОВАЛЬ'),
      f('certDate', 'Засвідчення: дата', 'Certification date', '06.12.2026', { note: N.date }),
    ],
    build: (v) => [
      ...protoTop(v, 'ВИТЯГ З ПРОТОКОЛУ'),
      { k: 'label', text: 'ПОРЯДОК ДЕННИЙ:' },
      { k: 'p', text: v('item') },
      { k: 'label', text: itemNo(v('item')) ? `${itemNo(v('item'))}. СЛУХАЛИ:` : 'СЛУХАЛИ:' },
      { k: 'p', text: v('heard') },
      { k: 'label', text: 'УХВАЛИЛИ:' },
      { k: 'p', text: v('decided') },
      ...protoSigns(v),
      { k: 'gap' },
      { k: 'left', lines: ['Згідно з оригіналом'] },
      { k: 'sign', role: v('certPos'), name: v('certName') },
      { k: 'left', lines: [v('certDate')] },
    ],
  },
  {
    id: 'avtobiohrafiia', name: { uk: 'Автобіографія', en: 'Autobiography' },
    fields: [
      f('text', 'Текст', 'Text', 'Я, Іван Олександрович Петренко, народився 1 січня 2008 року в місті Житомирі.\nУ 2025 році закінчив загальноосвітній ліцей і вступив до університету. Навчаюся на першому курсі в групі КП-6Х.\nВолодію англійською мовою на рівні B2. Захоплююся програмуванням і плаванням.', { multiline: true, note: { uk: 'Від першої особи, у хронологічному порядку: народження, освіта, робота, громадська діяльність, навички.', en: 'First person, chronological: birth, education, work, activities, skills.' } }),
      f('date', 'Дата', 'Date', '05.12.2026', { note: N.date }),
      f('signName', 'Підпис: ім’я ПРІЗВИЩЕ', 'Signature: name', 'Іван ПЕТРЕНКО', { note: N.signName }),
    ],
    build: (v) => [
      { k: 'center', text: 'АВТОБІОГРАФІЯ', space: true },
      { k: 'p', text: v('text') },
      { k: 'gap' },
      { k: 'pair', left: v('date'), right: `(підпис)   ${v('signName')}` },
    ],
  },
  {
    id: 'rezume', name: { uk: 'Резюме (CV)', en: 'CV (résumé)' },
    fields: [
      f('name', 'Ім’я ПРІЗВИЩЕ', 'Name', 'Іван ПЕТРЕНКО'),
      f('contacts', 'Контакти', 'Contacts', 'тел. +380 00 000 00 00, ivan.petrenko@example.com, м. Київ', { note: { uk: 'Телефон, електронна пошта, місто. Без зайвих персональних даних.', en: 'Phone, e-mail, city. No unnecessary personal data.' } }),
      f('goal', 'Мета', 'Objective', 'Стажування на посаді молодшого розробника програмного забезпечення.'),
      f('education', 'Освіта', 'Education', '2025 — дотепер: бакалаврат, спеціальність «Інженерія програмного забезпечення», група КП-6Х.', { multiline: true }),
      f('experience', 'Досвід', 'Experience', '2026: навчальний проєкт — вебзастосунок для розкладу занять (TypeScript, Svelte).', { multiline: true }),
      f('skills', 'Навички', 'Skills', 'C, TypeScript, Git, SQL; робота в команді.', { multiline: true }),
      f('languages', 'Мови', 'Languages', 'українська — рідна; англійська — B2.'),
      f('extra', 'Додатково', 'Additional', 'Учасник студентських олімпіад з програмування.', { optional: true, multiline: true }),
    ],
    build: (v, has) => [
      { k: 'center', text: 'РЕЗЮМЕ', space: true },
      { k: 'center', text: v('name'), strong: true },
      { k: 'center', text: v('contacts') },
      { k: 'label', text: 'Мета' }, { k: 'p', text: v('goal') },
      { k: 'label', text: 'Освіта' }, { k: 'p', text: v('education') },
      { k: 'label', text: 'Досвід' }, { k: 'p', text: v('experience') },
      { k: 'label', text: 'Навички' }, { k: 'p', text: v('skills') },
      { k: 'label', text: 'Мови' }, { k: 'p', text: v('languages') },
      ...(has('extra') ? [{ k: 'label', text: 'Додатково' } as Block, { k: 'p', text: v('extra') } as Block] : []),
    ],
  },
  {
    id: 'dovidka', name: { uk: 'Довідка', en: 'Certificate (довідка)' },
    fields: [
      f('org', 'Установа', 'Institution', 'Національний технічний університет України «Київський політехнічний інститут імені Ігоря Сікорського»', { note: N.org }),
      f('date', 'Дата', 'Date', '05.12.2026', { note: N.date }),
      f('number', 'Номер', 'Number', '125', { note: N.index }),
      f('place', 'Місце складення', 'Place', 'м. Київ', { note: N.place }),
      f('text', 'Текст', 'Text', 'Іван ПЕТРЕНКО справді навчається на першому курсі факультету інформатики та обчислювальної техніки за денною формою навчання, група КП-6Х.', { multiline: true, note: { uk: 'Ім’я та ПРІЗВИЩЕ особи на початку тексту, далі — факт, який підтверджують.', en: 'Name first, then the fact being confirmed.' } }),
      f('purpose', 'Мета видачі', 'Purpose', 'Довідку видано для подання за місцем вимоги.', { note: N.purpose }),
      ...signFields('Декан факультету', 'Петро КОВАЛЕНКО'),
    ],
    build: (v) => [
      { k: 'center', text: v('org'), strong: true },
      { k: 'center', text: 'ДОВІДКА', space: true },
      { k: 'pair', left: v('date'), right: `№ ${v('number')}` },
      { k: 'center', text: v('place') },
      { k: 'gap' },
      { k: 'p', text: v('text') },
      { k: 'p', text: v('purpose') },
      { k: 'gap' },
      { k: 'sign', role: v('signPos'), name: v('signName') },
    ],
  },
  {
    id: 'kharakterystyka', name: { uk: 'Характеристика', en: 'Character reference' },
    fields: [
      f('heading', 'Кого характеризують', 'About whom', 'студента групи КП-6Х факультету інформатики та обчислювальної техніки Івана ПЕТРЕНКА', { note: { uk: 'У родовому відмінку: посада/статус, ім’я ПРІЗВИЩЕ.', en: 'Genitive case: status, name.' } }),
      f('text', 'Текст', 'Text', 'Іван ПЕТРЕНКО навчається в університеті з 2025 року. За час навчання показав добрі знання з фахових дисциплін, сумлінно виконує навчальні завдання.\nБере активну участь у роботі студентської ради факультету. Відповідальний, доброзичливий, користується повагою в колективі.', { multiline: true, note: N.text3 }),
      f('purpose', 'Мета видачі', 'Purpose', 'Характеристику видано для подання до стипендіальної комісії.', { note: N.purpose }),
      ...signFields('Куратор групи КП-6Х', 'Олена КОВАЛЬ'),
      f('date', 'Дата', 'Date', '05.12.2026', { note: N.date }),
    ],
    build: (v) => [
      { k: 'center', text: 'ХАРАКТЕРИСТИКА', space: true },
      { k: 'center', text: v('heading') },
      { k: 'gap' },
      { k: 'p', text: v('text') },
      { k: 'p', text: v('purpose') },
      { k: 'gap' },
      { k: 'sign', role: v('signPos'), name: v('signName') },
      { k: 'left', lines: [v('date')] },
    ],
  },
];

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id);
export const defaults = (t: Template): Record<string, string> => Object.fromEntries(t.fields.map((x) => [x.key, x.def]));

/** Placeholder shown for an empty required field. */
export const placeholder = (fl: Field, lang: L = 'uk') => `[${fl.label[lang]}]`;

export function blocks(t: Template, values: Record<string, string>, lang: L = 'uk'): Block[] {
  const byKey = new Map(t.fields.map((x) => [x.key, x]));
  const has = (k: string) => !!values[k]?.trim();
  const v = (k: string) => {
    const fl = byKey.get(k);
    if (!fl) throw new Error(`template ${t.id}: unknown field ${k}`);
    return has(k) ? values[k]!.trim() : placeholder(fl, lang);
  };
  return t.build(v, has);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lines = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/** HTML with inline styles for pasting into Word (A4, Times New Roman 14 pt, ДСТУ-like placement). */
export function toWordHtml(bs: Block[]): string {
  const P = 'margin:0;';
  const out = bs.map((b) => {
    switch (b.k) {
      case 'right': return `<p style="${P}margin-left:9cm;">${b.lines.map(esc).join('<br>')}</p>`;
      case 'left': return `<p style="${P}">${b.lines.map(esc).join('<br>')}</p>`;
      case 'center': return `<p style="${P}text-align:center;${b.space ? 'margin-top:12pt;margin-bottom:6pt;' : ''}${b.strong ? 'font-weight:bold;' : ''}">${esc(b.text)}</p>`;
      case 'p': return lines(b.text).map((l) => `<p style="${P}text-indent:1.25cm;text-align:justify;">${esc(l)}</p>`).join('');
      case 'label': return `<p style="${P}margin-top:6pt;">${esc(b.text)}</p>`;
      case 'gap': return `<p style="${P}">&nbsp;</p>`;
      case 'pair': return `<table style="width:100%;border-collapse:collapse;border:none;"><tr><td style="padding:0;border:none;font-family:'Times New Roman',serif;font-size:14pt;">${esc(b.left)}</td><td style="padding:0;border:none;text-align:right;font-family:'Times New Roman',serif;font-size:14pt;">${esc(b.right)}</td></tr></table>`;
      case 'sign': return `<table style="width:100%;border-collapse:collapse;border:none;"><tr><td style="padding:0;border:none;width:45%;font-family:'Times New Roman',serif;font-size:14pt;">${esc(b.role)}</td><td style="padding:0;border:none;width:20%;text-align:center;font-family:'Times New Roman',serif;font-size:14pt;">(підпис)</td><td style="padding:0;border:none;text-align:right;font-family:'Times New Roman',serif;font-size:14pt;">${esc(b.name)}</td></tr></table>`;
    }
  });
  return `<div style="font-family:'Times New Roman',Times,serif;font-size:14pt;line-height:1.5;">${out.join('')}</div>`;
}

/** HTML for the on-screen preview: classes only, styled by the component. Placeholders get class "ph". */
export function toPreviewHtml(bs: Block[]): string {
  const e = (s: string) => esc(s).replace(/\[[^\]\n]+\]/g, (m) => `<span class="ph">${m}</span>`);
  return bs.map((b) => {
    switch (b.k) {
      case 'right': return `<p class="d-right">${b.lines.map(e).join('<br>')}</p>`;
      case 'left': return `<p class="d-left">${b.lines.map(e).join('<br>')}</p>`;
      case 'center': return `<p class="d-center${b.space ? ' d-space' : ''}${b.strong ? ' d-strong' : ''}">${e(b.text)}</p>`;
      case 'p': return lines(b.text).map((l) => `<p class="d-p">${e(l)}</p>`).join('');
      case 'label': return `<p class="d-label">${e(b.text)}</p>`;
      case 'gap': return '<p class="d-gap"></p>';
      case 'pair': return `<div class="d-pair"><span>${e(b.left)}</span><span>${e(b.right)}</span></div>`;
      case 'sign': return `<div class="d-sign"><span>${e(b.role)}</span><span class="d-sig">(підпис)</span><span>${e(b.name)}</span></div>`;
    }
  }).join('');
}

/** Plain text (addressee block indented with spaces). */
export function toText(bs: Block[]): string {
  const W = 72, IND = ' '.repeat(36);
  const pad = (l: string, r: string) => l + ' '.repeat(Math.max(3, W - [...l].length - [...r].length)) + r;
  const center = (s: string) => ' '.repeat(Math.max(0, Math.floor((W - [...s].length) / 2))) + s;
  const out: string[] = [];
  for (const b of bs) {
    switch (b.k) {
      case 'right': out.push(...b.lines.map((l) => IND + l)); break;
      case 'left': out.push(...b.lines); break;
      case 'center': if (b.space) out.push(''); out.push(center(b.text)); if (b.space) out.push(''); break;
      case 'p': out.push(...lines(b.text).map((l) => '    ' + l)); break;
      case 'label': out.push('', b.text); break;
      case 'gap': out.push(''); break;
      case 'pair': out.push(pad(b.left, b.right)); break;
      case 'sign': out.push(pad(`${b.role}   (підпис)`, b.name)); break;
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
