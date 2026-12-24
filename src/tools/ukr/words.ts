// Curated list of frequently mistaken words (stress + spelling) and a map of common errors.
// Entry format: "словО|примітка~помилка1,помилка2"
//   - the stressed vowel is written as a capital letter (exactly one per word; phrases: one per entry);
//   - "|note" is optional (meaning of a homograph, allowed variant);
//   - "~wrong,..." lists typical misspellings that should lead to this word.
// Stresses checked against «Словник української мови» (СУМ-11 / СУМ-20) and the grammatical dictionary
// «Словники України online» (УМІФ НАН України), via https://goroh.pp.ua and https://lcorp.ulif.org.ua/dictua/.
// Where both dictionaries allow two stresses, the note gives the second one. Words on which reference
// dictionaries disagree (e.g. ненавидіти, решето, індустрія) are left out on purpose.

const RAW = `
аджЕ
алфавІт|допустимо також алфа́віт
асиметрІя
беззахИсний|допустимо також безза́хисний
бюлетЕнь
вИпадок
вимОга
вимОва
віднестИ
вітчИм
горошИна
граблІ
дЕщиця
добовИй
дОнька
дочкА
жалюзІ
завдАння
зАгадка
зАздрість
закінчИти|допустимо також закі́нчити
зАмок|споруда, палац
замОк|пристрій для замикання
зручнИй|допустимо також зру́чний
інструмЕнт
каталОг
квартАл
кіломЕтр
кОлесо
кропивА
кулінАрія
літОпис
легкИй
мерЕжа
металУргія
мізИнець
навчАння
ненАвисть
новИй
обіцЯнка
одинАдцять
дванАдцять
тринАдцять
чотирнАдцять
п’ятнАдцять
шістнАдцять~шіснадцять
сімнАдцять
вісімнАдцять
дев’ятнАдцять
п’ятдесЯт
шістдесЯт~шісдесят
сімдесЯт
вісімдесЯт
ознАка
пІдпис
помИлка|допустимо також по́милка
понЯття
посерЕдині
прийнЯти
рАзом
рЕмінь
сантимЕтр
серЕдина
симетрІя
сиротА
спИна
стАтуя
текстовИй
тризУб
тУфля
уподОбання
урочИстий
фОрзац
цЕнтнер
чарівнИй
черговИй
читАння
чорнОслив
щавЕль
щЕлепа
цемЕнт
пОдруга
вербА
видАння
відвезтИ
договІр|допустимо також до́говір
житловИй
запитАння
занЯття
оптОвий
руслО
вугІлля
атлАс|тканина
Атлас|збірник карт
мУка|страждання
мукА|борошно
Орган|частина тіла; установа
оргАн|музичний інструмент
гончАр
добУток
корИсний~користний
корОмисло
нАголос
перЕлік
фаховИй
листопАд
котрИй
отрУта
цЕгла
шовкОвий
магазИн
джерелО
кОрінь
мОлодь~молод
готОвий
глибОкий
веснЯний|допустимо також весняни́й
відсОток
украЇнський
Ірій|за Правописом 2019 правильно також ирій
проЄкт|за Правописом 2019; написання «проект» застаріле~проект
проЄктор~проектор
проЄкція~проекція
траєктОрія~траекторія
плЕєр~плеер
конвЕєр~конвеер
ефІр|правильно також етер (Правопис 2019)
мІф|правильно також міт (Правопис 2019)
кАфедра|правильно також катедра (Правопис 2019)
аудитОрія|правильно також авдиторія (Правопис 2019)~аудіторія
лауреАт|правильно також лавреат (Правопис 2019)
пАуза|правильно також павза (Правопис 2019)
систЕма~сістема
диктАнт~діктант
режИм~режім
шИфр~шіфр
рИтм~рітм
дирЕктор~діректор
сигнАл~сігнал
цИфра~ціфра
тИтул~тітул
дизАйн~дізайн
фІзика~физика
бібліотЕка~библиотека
рАдіо~радио
діалОг~диалог
лінгвІстика~лінгвистика
журІ~жюрі
парашУт~парашют
брошУра~брошюра
бюрО~буро
пюрЕ~пуре
бюджЕт
шосЕ~шоссе
кафЕ
таксІ
менЮ
резюмЕ
мозАїка~мозаіка
егоЇзм~егоізм
кофеЇн~кофеін
героЇзм~героізм
архаЇзм~архаізм
прозАїк~прозаік
клАс~класс
грУпа~группа
колектИв~коллектив
комІсія~коммісія
тОнна~тона
вАнна|ємність для купання~вана
брУтто~бруто
нЕтто~нето
іммігрАція~іміграція
ірраціонАльний~іраціональний
інтерв’Ю~інтервю
комп’Ютер~компютер
кар’Єра~карєра
бар’Єр~барєр
кур’Єр~курєр
п’єдестАл~пєдестал
прем’Єра~премєра
ад’ютАнт~адютант
ін’Єкція~інєкція
мЮзикл~м’юзикл
п’Ять~пять
м’Ята~мята
ім’Я~імя
сім’Я|родина (сі́м’я — насіння)~сімя
пІр’я~піря
подвІр’я~подвіря
здорОв’я~здоровя
черв’Як~червяк
торф’янИй~торфяний
бур’Ян~бурян
бурЯк~бур’як
свЯто~св’ято
цвЯх~цв’ях
тьмЯний~тьм’яний
морквЯний|допустимо також морквяни́й~моркв’яний
мАвпячий~мавп’ячий
з’Їзд~зїзд
роз’яснИти~розяснити
об’Єкт~обєкт
суб’Єкт~субєкт
об’єднАння|допустимо також об’є́днання~обєднання
від’Їзд~відїзд
мАтір’ю~матірю
дзвЯкнути~дзв’якнути
кІнь~кін
мІдь~мід
вІсь~віс
кільцЕ~кілце
сільськИй~сілський
учИтельський~учителський
різьбА~різба
боротьбА~боротба
бульйОн~бульон
мільйОн~міліон,мільон
батальйОн~баталйон
медальйОн~медальон
мільЯрд~мілярд
мЕнший~меньший
тОнший~тоньший
кІнчик~кіньчик
лІкар~лікарь
кобзАр~кобзарь
низькИй~низкий
близькИй~близкий
вузькИй~вузкий
сьогОдні~сегодні
тижнЕвий~тиждневий
проїзнИй~проїздний
виїзнИй~виїздний
щаслИвий~щастливий
обласнИй~областний
чЕсний~честний
Якісний~якістний
кІлькісний~кількістний
рАдісний~радістний
нещАсний~нещастний
улЕсливий~улестливий
сОвісний~совістний
хрЕсний~хрестний
захиснИй~захистний
блИснути~блискнути
трІснути~тріскнути
сЕрце~сердце
сОнце~солнце
кістлЯвий~кіслявий
пестлИвий~песливий
хвастлИвий~хвасливий
студЕнтський~студенський
агЕнтство~агенство
турИстський~туриський
контрАстний~контрасний
балАстний~баласний
випускнИй~випусний
знаннЯ~знаня
життЯ~житя
волОсся~волося
облИччя~обличя
суддЯ~судя
ввІчливий~вічливий
вІдділ~віділ
оббИти~обити
закОнний~законий
письмЕнник~письменик
годИнник~годиник
юннАт~юнат
тумАнний~туманий
незрівнЯнний~незрівняний
нескінчЕнний|без кінця; нескі́нчений — незавершений~нескінчений
невблагАнний~невблаганий
бездогАнний~бездоганий
дАний~данний
смАжений~смаженний
дерев’Яний~дерев’янний
склянИй~склянний
осІнній~осіній
рАнній~раній
щодЕнний~щоденій
старовИнний~старовиний
лебедИний~лебединний
орлИний~орлинний
солов’Їний~солов’їнний
сказАти~зказати
сфотографувАти~зфотографувати
схопИти~зхопити
сплатИти~зплатити
стИснути~зтиснути
зробИти~сробити
зшИти~сшити
зеконОмити~секономити
розписАти~росписати
рОзповідь~росповідь
безпЕчний~беспечний
безхмАрний~бесхмарний
прекрАсний~прикрасний
пречудОвий~причудовий
приЇхати~преїхати
прибудОва~пребудова
примОрський~преморський
прІзвище~призвище
прІзвисько~призвисько
прІрва~прирва
напівсОнний~напів-сонний,напів сонний
будь-якИй~будьякий,будь який
хто-нЕбудь~хтонебудь,хто небудь
абИхто~аби-хто
насАмперед~на самперед
водночАс|допустимо також водно́час~в одночас
щорАзу~що разу
навпакИ~на впаки
переддЕнь~передень
віцепрезидЕнт|за Правописом 2019 разом~віце-президент
ексчемпіОн~екс-чемпіон
півОстрів~пів острів
півкОло~пів коло
пів годИни|за Правописом 2019 окремо~півгодини,пів-години
пів Яблука|за Правописом 2019 окремо~пів’яблука,півяблука
жовто-блакИтний~жовтоблакитний
науково-технІчний~науковотехнічний
залізобетОнний~залізо-бетонний
сільськогосподАрський~сільсько-господарський
загальноосвІтній~загально-освітній
північно-зАхідний~північнозахідний
на жАль~нажаль
до побАчення~допобачення
по-мОєму~помоєму
по-украЇнськи~поукраїнськи
по-пЕрше~поперше
будь лАска~будьласка
`;

export interface Word {
  /** stressed form with capital letter on the stressed vowel */
  w: string;
  /** lowercase plain spelling */
  plain: string;
  note?: string;
  wrong: string[];
}

const VOWELS = 'АЕЄИІЇОУЮЯ';

export function parseEntry(line: string): Word {
  const [main, wrongPart] = line.split('~') as [string, string | undefined];
  const [w, note] = main.split('|') as [string, string | undefined];
  return {
    w: w.trim(),
    plain: w.trim().toLowerCase(),
    note: note?.trim() || undefined,
    wrong: wrongPart ? wrongPart.split(',').map((s) => s.trim()).filter(Boolean) : [],
  };
}

export const WORDS: Word[] = RAW.split('\n').map((l) => l.trim()).filter(Boolean).map(parseEntry);

/** Number of capital vowels (stress marks) in a stressed form. */
export const stressCount = (w: string) => [...w].filter((c) => VOWELS.includes(c)).length;

/** "вимОга" → "вимо́га" (combining acute U+0301 after the stressed vowel). */
export const withAcute = (w: string) =>
  [...w].map((c) => (VOWELS.includes(c) ? c.toLowerCase() + '́' : c)).join('');

/** en: short English meaning of the correct form (shown on English pages). */
export interface ErrorEntry { wrong: string; right: string; note?: string; en?: string }

/** Common errors in business Ukrainian: wrong → right. */
export const ERRORS: ErrorEntry[] = [
  { wrong: 'приймати участь', right: 'брати участь', en: 'take part' },
  { wrong: 'прийняти участь', right: 'взяти участь', en: 'take part (perfective)' },
  { wrong: 'приймати міри', right: 'вживати заходів', en: 'take measures' },
  { wrong: 'прийняти міри', right: 'вжити заходів', en: 'take measures (perfective)' },
  { wrong: 'слідуючий', right: 'наступний', en: 'next, following' },
  { wrong: 'слідуюче', right: 'таке, ось що', note: 'Зробили таке; сказав ось що.', en: 'the following' },
  { wrong: 'на протязі', right: 'протягом, упродовж', note: '«На протязі» — на вітрі.', en: 'during, throughout' },
  { wrong: 'співпадати', right: 'збігатися', en: 'coincide, match' },
  { wrong: 'співпадіння', right: 'збіг', en: 'coincidence, match' },
  { wrong: 'любий', right: 'будь-який', note: 'У значенні «будь-який»; «любий» — дорогий, милий.', en: 'any' },
  { wrong: 'міроприємство', right: 'захід', en: 'event, measure' },
  { wrong: 'являтися', right: 'бути, є; з’являтися', note: '«Являтися» означає «з’являтися».', en: 'be (not “appear”)' },
  { wrong: 'являється', right: 'є', en: 'is' },
  { wrong: 'згідно наказу', right: 'згідно з наказом', en: 'according to the order' },
  { wrong: 'згідно графіка', right: 'згідно з графіком', en: 'according to the schedule' },
  { wrong: 'відповідно наказу', right: 'відповідно до наказу', en: 'in accordance with the order' },
  { wrong: 'учбовий', right: 'навчальний', en: 'educational, study (adj.)' },
  { wrong: 'учбовий заклад', right: 'навчальний заклад', en: 'educational institution' },
  { wrong: 'вибачаюсь', right: 'вибачте, перепрошую', note: 'Форму «вибачаюсь» вважають ненормативною в офіційному мовленні; ввічливо — «вибачте», «перепрошую».', en: 'sorry, excuse me' },
  { wrong: 'вибачаюся', right: 'вибачте, перепрошую', note: 'Форму на -ся вважають ненормативною в офіційному мовленні.', en: 'sorry, excuse me' },
  { wrong: 'задавати питання', right: 'ставити запитання', en: 'ask questions' },
  { wrong: 'задати питання', right: 'поставити запитання', en: 'ask a question' },
  { wrong: 'дякуючи', right: 'завдяки', note: 'У значенні «завдяки чому».', en: 'thanks to' },
  { wrong: 'по крайній мірі', right: 'принаймні', en: 'at least' },
  { wrong: 'в кінці кінців', right: 'зрештою, врешті-решт', en: 'in the end, after all' },
  { wrong: 'приймати до уваги', right: 'брати до уваги', en: 'take into account' },
  { wrong: 'самий кращий', right: 'найкращий', en: 'the best' },
  { wrong: 'більш кращий', right: 'кращий', en: 'better' },
  { wrong: 'на рахунок', right: 'щодо', note: 'У значенні «щодо чого»; «на рахунок» — про банківський рахунок.', en: 'regarding, as for' },
  { wrong: 'завідуючий', right: 'завідувач', en: 'head (of a department)' },
  { wrong: 'виступаючий', right: 'промовець', en: 'speaker' },
  { wrong: 'відпочиваючий', right: 'відпочивальник', en: 'holidaymaker' },
  { wrong: 'оточуюче середовище', right: 'довкілля, навколишнє середовище', en: 'environment' },
  { wrong: 'приходиться', right: 'доводиться', en: 'one has to' },
  { wrong: 'заключати договір', right: 'укладати договір', en: 'conclude a contract' },
  { wrong: 'заключити договір', right: 'укласти договір', en: 'conclude a contract (perfective)' },
  { wrong: 'підводити підсумки', right: 'підбивати підсумки', en: 'sum up' },
  { wrong: 'по питанню', right: 'з питання', en: 'on the issue of' },
  { wrong: 'контрольна по математиці', right: 'контрольна з математики', en: 'maths test' },
  { wrong: 'рахувати', right: 'вважати', note: 'У значенні «мати думку»; «рахувати» — лічити.', en: 'consider, believe' },
  { wrong: 'співставляти', right: 'зіставляти', en: 'compare' },
  { wrong: 'співставити', right: 'зіставити', en: 'compare (perfective)' },
  { wrong: 'мішати', right: 'заважати', note: 'У значенні «заважати»; «мішати» — перемішувати.', en: 'disturb, bother' },
  { wrong: 'хворіти грипом', right: 'хворіти на грип', en: 'have the flu' },
  { wrong: 'в случаї', right: 'у разі', en: 'in case of' },
  { wrong: 'по закінченню', right: 'після закінчення, по закінченні', en: 'after finishing' },
  { wrong: 'по середах', right: 'щосереди', en: 'on Wednesdays' },
  { wrong: 'получати', right: 'одержувати, отримувати', en: 'receive, get' },
  { wrong: 'вірна відповідь', right: 'правильна відповідь', en: 'correct answer' },
  { wrong: 'виключення', right: 'виняток', note: 'Як виняток; «виключення» — дія за дієсловом «виключити».', en: 'exception' },
  { wrong: 'в якості', right: 'як, у ролі', en: 'as, in the role of' },
  { wrong: 'здати екзамен', right: 'скласти іспит', en: 'pass an exam' },
  { wrong: 'так як', right: 'оскільки, тому що', note: 'У значенні причини.', en: 'since, because' },
  { wrong: 'діючий закон', right: 'чинний закон', en: 'law in force' },
  { wrong: 'бувший', right: 'колишній', en: 'former' },
  { wrong: 'головна задача', right: 'головне завдання', note: '«Задача» — математична.', en: 'main task' },
  { wrong: 'з точки зору', right: 'з погляду, на думку', en: 'from the point of view, in the opinion of' },
  { wrong: 'тим не менше', right: 'проте, однак, але', en: 'nevertheless' },
  { wrong: 'в першу чергу', right: 'насамперед, передусім', en: 'first of all' },
  { wrong: 'біля двадцяти', right: 'близько двадцяти', note: '«Біля» означає місце.', en: 'about twenty' },
  { wrong: 'дякую вас', right: 'дякую вам', en: 'thank you' },
  { wrong: 'відмітити', right: 'зазначити, відзначити', note: 'У значенні «зазначити»; «відмітити» — поставити позначку.', en: 'note, point out' },
  { wrong: 'мається на увазі', right: 'ідеться про, маємо на увазі', en: 'it means, we mean' },
  { wrong: 'оплачувати за проїзд', right: 'оплачувати проїзд, платити за проїзд', en: 'pay the fare' },
  { wrong: 'відноситися', right: 'стосуватися; належати', note: 'У значеннях «стосуватися», «належати»: це стосується всіх; кит належить до ссавців. Про ставлення — «ставитися»: добре ставиться до нас.', en: 'concern, relate to; belong to' },
  { wrong: 'вірно', right: 'правильно', note: 'У значенні «правильно»; «вірно» — віддано.', en: 'correctly' },
];

/** Short English meanings of words (keyed by the stressed form), shown on English pages. Stress-only words may have none. */
export const MEANING_EN: Record<string, string> = {
  'алфавІт': 'alphabet', 'беззахИсний': 'defenceless', 'закінчИти': 'finish', 'зАмок': 'castle', 'замОк': 'lock',
  'зручнИй': 'convenient', 'шістнАдцять': 'sixteen', 'шістдесЯт': 'sixty', 'помИлка': 'mistake', 'договІр': 'contract, agreement',
  'атлАс': 'satin', 'Атлас': 'atlas', 'мУка': 'torment', 'мукА': 'flour', 'Орган': 'organ (of the body); body, authority',
  'оргАн': 'pipe organ', 'корИсний': 'useful', 'мОлодь': 'young people', 'веснЯний': 'spring (adj.)', 'Ірій': 'mythical warm land of birds',
  'проЄкт': 'project', 'проЄктор': 'projector', 'проЄкція': 'projection', 'траєктОрія': 'trajectory', 'плЕєр': 'player (device)',
  'конвЕєр': 'conveyor', 'ефІр': 'ether; broadcast', 'мІф': 'myth', 'кАфедра': 'department (university)', 'аудитОрія': 'lecture room; audience',
  'лауреАт': 'laureate', 'пАуза': 'pause', 'систЕма': 'system', 'диктАнт': 'dictation', 'режИм': 'mode, regime',
  'шИфр': 'cipher, code', 'рИтм': 'rhythm', 'дирЕктор': 'director', 'сигнАл': 'signal', 'цИфра': 'digit',
  'тИтул': 'title', 'дизАйн': 'design', 'фІзика': 'physics', 'бібліотЕка': 'library', 'рАдіо': 'radio',
  'діалОг': 'dialogue', 'лінгвІстика': 'linguistics', 'журІ': 'jury', 'парашУт': 'parachute', 'брошУра': 'brochure',
  'бюрО': 'bureau', 'пюрЕ': 'purée', 'шосЕ': 'highway', 'мозАїка': 'mosaic', 'егоЇзм': 'egoism',
  'кофеЇн': 'caffeine', 'героЇзм': 'heroism', 'архаЇзм': 'archaism', 'прозАїк': 'prose writer', 'клАс': 'class',
  'грУпа': 'group', 'колектИв': 'team, staff', 'комІсія': 'commission, committee', 'тОнна': 'tonne', 'вАнна': 'bathtub',
  'брУтто': 'gross (weight)', 'нЕтто': 'net (weight)', 'іммігрАція': 'immigration', 'ірраціонАльний': 'irrational', "інтерв’Ю": 'interview',
  "комп’Ютер": 'computer', "кар’Єра": 'career', "бар’Єр": 'barrier', "кур’Єр": 'courier', "п’єдестАл": 'pedestal',
  "прем’Єра": 'premiere', "ад’ютАнт": 'aide-de-camp', "ін’Єкція": 'injection', 'мЮзикл': 'musical', "п’Ять": 'five',
  "м’Ята": 'mint', "ім’Я": 'name', "сім’Я": 'family', "пІр’я": 'feathers', "подвІр’я": 'yard, courtyard',
  "здорОв’я": 'health', "черв’Як": 'worm', "торф’янИй": 'peat (adj.)', "бур’Ян": 'weed', 'бурЯк': 'beet',
  'свЯто': 'holiday', 'цвЯх': 'nail', 'тьмЯний': 'dim', 'морквЯний': 'carrot (adj.)', 'мАвпячий': 'monkey (adj.)',
  "з’Їзд": 'congress', "роз’яснИти": 'explain', "об’Єкт": 'object', "суб’Єкт": 'subject', "об’єднАння": 'association, union',
  "від’Їзд": 'departure', "мАтір’ю": 'by the mother (instrumental)', 'дзвЯкнути': 'clink', 'кІнь': 'horse', 'мІдь': 'copper',
  'вІсь': 'axis', 'кільцЕ': 'ring', 'сільськИй': 'rural, village (adj.)', 'учИтельський': "teacher's", 'різьбА': 'carving; thread (screw)',
  'боротьбА': 'struggle', 'бульйОн': 'broth', 'мільйОн': 'million', 'батальйОн': 'battalion', 'медальйОн': 'medallion',
  'мільЯрд': 'billion', 'мЕнший': 'smaller', 'тОнший': 'thinner', 'кІнчик': 'tip', 'лІкар': 'doctor',
  'кобзАр': 'kobza player', 'низькИй': 'low', 'близькИй': 'close, near', 'вузькИй': 'narrow', 'сьогОдні': 'today',
  'тижнЕвий': 'weekly', 'проїзнИй': 'travel pass; travel (adj.)', 'виїзнИй': 'away, travelling (adj.)', 'щаслИвий': 'happy', 'обласнИй': 'regional',
  'чЕсний': 'honest', 'Якісний': 'qualitative; high-quality', 'кІлькісний': 'quantitative', 'рАдісний': 'joyful', 'нещАсний': 'unhappy',
  'улЕсливий': 'flattering', 'сОвісний': 'conscientious', 'хрЕсний': 'godparent; of the cross', 'захиснИй': 'protective', 'блИснути': 'flash',
  'трІснути': 'crack', 'сЕрце': 'heart', 'сОнце': 'sun', 'кістлЯвий': 'bony', 'пестлИвий': 'affectionate',
  'хвастлИвий': 'boastful', 'студЕнтський': 'student (adj.)', 'агЕнтство': 'agency', 'турИстський': 'tourist (adj.)', 'контрАстний': 'contrasting',
  'балАстний': 'ballast (adj.)', 'випускнИй': 'graduation (adj.); final', 'знаннЯ': 'knowledge', 'життЯ': 'life', 'волОсся': 'hair',
  'облИччя': 'face', 'суддЯ': 'judge', 'ввІчливий': 'polite', 'вІдділ': 'department, division', 'оббИти': 'upholster',
  'закОнний': 'lawful', 'письмЕнник': 'writer', 'годИнник': 'clock, watch', 'юннАт': 'young naturalist', 'тумАнний': 'foggy',
  'незрівнЯнний': 'incomparable', 'нескінчЕнний': 'endless, infinite', 'невблагАнний': 'relentless', 'бездогАнний': 'flawless', 'дАний': 'given',
  'смАжений': 'fried', "дерев’Яний": 'wooden', 'склянИй': 'glass (adj.)', 'осІнній': 'autumn (adj.)', 'рАнній': 'early',
  'щодЕнний': 'daily', 'старовИнний': 'ancient', 'лебедИний': 'swan (adj.)', 'орлИний': 'eagle (adj.)', "солов’Їний": 'nightingale (adj.)',
  'сказАти': 'say', 'сфотографувАти': 'take a photo', 'схопИти': 'grab', 'сплатИти': 'pay', 'стИснути': 'squeeze, compress',
  'зробИти': 'do, make', 'зшИти': 'sew together', 'зеконОмити': 'save', 'розписАти': 'write out; paint', 'рОзповідь': 'story',
  'безпЕчний': 'safe', 'безхмАрний': 'cloudless', 'прекрАсний': 'beautiful', 'пречудОвий': 'wonderful', 'приЇхати': 'arrive',
  'прибудОва': 'annex (building)', 'примОрський': 'seaside (adj.)', 'прІзвище': 'surname', 'прІзвисько': 'nickname', 'прІрва': 'abyss',
  'напівсОнний': 'half-asleep', 'будь-якИй': 'any', 'хто-нЕбудь': 'anyone', 'абИхто': 'just anyone', 'насАмперед': 'first of all',
  'водночАс': 'at the same time', 'щорАзу': 'every time', 'навпакИ': 'on the contrary', 'переддЕнь': 'eve', 'віцепрезидЕнт': 'vice president',
  'ексчемпіОн': 'former champion', 'півОстрів': 'peninsula', 'півкОло': 'semicircle', 'пів годИни': 'half an hour', 'пів Яблука': 'half an apple',
  'жовто-блакИтний': 'yellow-blue', 'науково-технІчний': 'scientific and technical', 'залізобетОнний': 'reinforced-concrete', 'сільськогосподАрський': 'agricultural', 'загальноосвІтній': 'general education (adj.)',
  'північно-зАхідний': 'north-western', 'на жАль': 'unfortunately', 'до побАчення': 'goodbye', 'по-мОєму': 'in my opinion', 'по-украЇнськи': 'in Ukrainian',
  'по-пЕрше': 'firstly', 'будь лАска': 'please',
};

/** English versions of word notes; notes of the form «допустимо також X» / «правильно також X (Правопис 2019)» are translated by pattern. */
const NOTE_EN: Record<string, string> = {
  'споруда, палац': 'building, palace',
  'пристрій для замикання': 'locking device',
  'тканина': 'fabric',
  'збірник карт': 'collection of maps',
  'страждання': 'suffering',
  'борошно': 'flour',
  'частина тіла; установа': 'part of the body; institution',
  'музичний інструмент': 'musical instrument',
  'за Правописом 2019 правильно також ирій': 'per the 2019 orthography, «ирій» is also correct',
  'за Правописом 2019; написання «проект» застаріле': 'per the 2019 orthography; «проект» is outdated',
  'ємність для купання': 'container for bathing',
  'родина (сі́м’я — насіння)': 'family (сі́м’я means seed)',
  'без кінця; нескі́нчений — незавершений': 'without end; нескі́нчений means unfinished',
  'за Правописом 2019 разом': 'written as one word per the 2019 orthography',
  'за Правописом 2019 окремо': 'written separately per the 2019 orthography',
};

/** English version of a word note, or undefined if there is none. */
export function noteEn(note: string | undefined): string | undefined {
  if (!note) return undefined;
  if (NOTE_EN[note]) return NOTE_EN[note];
  let m = note.match(/^допустимо також (.+)$/);
  if (m) return `also acceptable: ${m[1]}`;
  m = note.match(/^правильно також (.+) \(Правопис 2019\)$/);
  if (m) return `also correct: ${m[1]} (2019 orthography)`;
  return undefined;
}

/** English versions of error-map notes, keyed by the wrong form. */
export const ERROR_NOTE_EN: Record<string, string> = {
  'слідуюче': 'We did the following → «Зробили таке»; he said the following → «сказав ось що».',
  'на протязі': '«На протязі» means “in a draught”.',
  'любий': 'In the sense “any”; «любий» means “dear, beloved”.',
  'являтися': '«Являтися» means “to appear”.',
  'вибачаюсь': 'The form «вибачаюсь» is considered non-standard in formal speech; polite forms are «вибачте», «перепрошую».',
  'вибачаюся': 'The form ending in -ся is considered non-standard in formal speech.',
  'дякуючи': 'In the sense “thanks to something”.',
  'на рахунок': 'In the sense “regarding”; «на рахунок» is about a bank account.',
  'рахувати': 'In the sense “to hold an opinion”; «рахувати» means “to count”.',
  'мішати': 'In the sense “to disturb”; «мішати» means “to stir, mix”.',
  'виключення': 'As an exception → «як виняток»; «виключення» is the act of excluding or switching off.',
  'так як': 'When it gives a reason.',
  'головна задача': '«Задача» is a maths problem.',
  'біля двадцяти': '«Біля» refers to place (“near”).',
  'відмітити': 'In the sense “to note”; «відмітити» means “to put a mark”.',
  'вірно': 'In the sense “correctly”; «вірно» means “faithfully”.',
  'відноситися': 'In the senses “concern” and “belong to”: «це стосується всіх»; «кит належить до ссавців». For attitude use «ставитися»: «добре ставиться до нас».',
};
