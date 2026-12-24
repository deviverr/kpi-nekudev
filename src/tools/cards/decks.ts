// Flashcard decks (UA + EN). Every card cites a source. Practice only — not copies of any course quiz.
export interface Card { id: string; q: { uk: string; en: string }; a: { uk: string; en: string }; source: string }
export interface Deck { id: string; title: { uk: string; en: string }; cards: Card[] }

const WHO_CONST = 'https://www.who.int/about/governance/constitution';
const WHO_PA_GL = 'https://www.who.int/publications/i/item/9789240015128';
const WHO_PA = 'https://www.who.int/news-room/fact-sheets/detail/physical-activity';
const WHO_DIET = 'https://www.who.int/news-room/fact-sheets/detail/healthy-diet';
const WHO_TOB = 'https://www.who.int/news-room/fact-sheets/detail/tobacco';
const WHO_ALC = 'https://www.who.int/europe/news/item/04-01-2023-no-level-of-alcohol-consumption-is-safe-for-our-health';
const WHO_MH = 'https://www.who.int/news-room/fact-sheets/detail/mental-health-strengthening-our-response';
const WHO_STRESS = 'https://www.who.int/news-room/questions-and-answers/item/stress';
const WHO_OB = 'https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight';
const NSF = 'https://doi.org/10.1016/j.sleh.2014.12.010';
const AASM = 'https://doi.org/10.5664/jcsm.4758';
const ERC = 'https://cprguidelines.eu/';
const NHS_STROKE = 'https://www.nhs.uk/conditions/stroke/symptoms/';
const LAW112 = 'https://zakon.rada.gov.ua/laws/show/4499-17';

const c = (id: string, qUk: string, qEn: string, aUk: string, aEn: string, source: string): Card =>
  ({ id, q: { uk: qUk, en: qEn }, a: { uk: aUk, en: aEn }, source });

const zszh: Card[] = [
  c('who-health', 'Як ВООЗ визначає здоров’я?', 'How does WHO define health?',
    'Стан повного фізичного, психічного і соціального благополуччя, а не лише відсутність хвороб чи фізичних вад (Статут ВООЗ).',
    'A state of complete physical, mental and social well-being and not merely the absence of disease or infirmity (WHO Constitution).', WHO_CONST),
  c('health-parts', 'Які складові здоров’я названо у визначенні ВООЗ?', 'Which components of health does the WHO definition name?',
    'Фізичне, психічне (душевне) і соціальне благополуччя.', 'Physical, mental and social well-being.', WHO_CONST),
  c('mental-health', 'Що таке психічне здоров’я за ВООЗ?', 'What is mental health according to WHO?',
    'Стан психічного благополуччя, що дає змогу долати життєві стреси, реалізовувати свої здібності, добре навчатися й працювати та робити внесок у життя громади.',
    'A state of mental well-being that enables people to cope with the stresses of life, realise their abilities, learn and work well, and contribute to their community.', WHO_MH),
  c('pa-adult-aerobic', 'Скільки аеробної активності на тиждень рекомендує ВООЗ дорослим 18–64 років?', 'How much aerobic activity per week does WHO recommend for adults aged 18–64?',
    '150–300 хв помірної або 75–150 хв інтенсивної аеробної активності (чи рівноцінне поєднання).',
    '150–300 min of moderate or 75–150 min of vigorous aerobic activity (or an equivalent combination).', WHO_PA_GL),
  c('pa-adult-strength', 'Як часто дорослим потрібні силові вправи (ВООЗ, 2020)?', 'How often do adults need muscle-strengthening activity (WHO 2020)?',
    'Щонайменше 2 дні на тиждень, помірної чи вищої інтенсивності, на всі основні групи м’язів.',
    'On 2 or more days a week, at moderate or greater intensity, involving all major muscle groups.', WHO_PA_GL),
  c('pa-extra', 'Що дає активність понад 300 хв помірної (150 хв інтенсивної) на тиждень?', 'What does activity beyond 300 min moderate (150 min vigorous) a week give?',
    'Додаткову користь для здоров’я (ВООЗ, 2020).', 'Additional health benefits (WHO 2020).', WHO_PA_GL),
  c('pa-sedentary', 'Що ВООЗ радить щодо сидячого способу життя?', 'What does WHO advise about sedentary time?',
    'Обмежувати час сидіння й замінювати його будь-якою фізичною активністю, навіть легкою.',
    'Limit sedentary time and replace it with physical activity of any intensity, even light.', WHO_PA_GL),
  c('pa-kids', 'Скільки активності рекомендовано дітям і підліткам 5–17 років?', 'How much activity is recommended for children and adolescents aged 5–17?',
    'У середньому щонайменше 60 хв на день помірної та інтенсивної, переважно аеробної активності; інтенсивну й силову — щонайменше 3 дні на тиждень.',
    'An average of at least 60 min a day of moderate-to-vigorous, mostly aerobic activity; vigorous and muscle/bone-strengthening on at least 3 days a week.', WHO_PA_GL),
  c('pa-older', 'Що додатково рекомендовано людям 65+ років?', 'What is additionally recommended for adults 65+?',
    'Різнобічна активність із вправами на рівновагу й силу щонайменше 3 дні на тиждень (для профілактики падінь).',
    'Varied multicomponent activity emphasising balance and strength on 3 or more days a week (to prevent falls).', WHO_PA_GL),
  c('pa-risk', 'Наскільки зростає ризик смерті в людей із недостатньою фізичною активністю?', 'How much higher is the risk of death in insufficiently active people?',
    'На 20–30 % порівняно з достатньо активними людьми (ВООЗ).', 'By 20–30% compared with sufficiently active people (WHO).', WHO_PA),
  c('pa-any', 'Чи має сенс фізична активність, менша за рекомендовану?', 'Is activity below the recommended level worthwhile?',
    'Так: будь-яка активність краща, ніж її відсутність.', 'Yes: any amount of physical activity is better than none.', WHO_PA),
  c('sleep-nsf', 'Скільки сну рекомендує National Sleep Foundation дорослим 18–64 років?', 'How much sleep does the National Sleep Foundation recommend for adults 18–64?',
    '7–9 годин на добу.', '7–9 hours per day.', NSF),
  c('sleep-aasm', 'Скільки сну радять AASM і SRS здоровим дорослим?', 'How much sleep do AASM and SRS advise for healthy adults?',
    '7 або більше годин на добу регулярно.', '7 or more hours per night on a regular basis.', AASM),
  c('diet-fv', 'Скільки овочів і фруктів на день радить ВООЗ?', 'How many fruits and vegetables a day does WHO advise?',
    'Щонайменше 400 г (приблизно 5 порцій).', 'At least 400 g (about 5 portions).', WHO_DIET),
  c('diet-sugar', 'Яка частка енергії може припадати на вільні цукри?', 'What share of energy may come from free sugars?',
    'Менше 10 % загальної енергії (ще краще — менше 5 %).', 'Less than 10% of total energy intake (less than 5% for extra benefit).', WHO_DIET),
  c('diet-fat', 'Які межі споживання жирів радить ВООЗ дорослим?', 'What fat limits does WHO advise for adults?',
    'Загальні жири — не більше 30 % енергії, насичені — до 10 %, трансжири — до 1 %.', 'Total fat ≤ 30% of energy, saturated ≤ 10%, trans fat ≤ 1%.', WHO_DIET),
  c('diet-salt', 'Скільки солі на день максимум радить ВООЗ дорослим?', 'What is WHO’s maximum daily salt intake for adults?',
    'Менше 5 г (приблизно чайна ложка), сіль має бути йодованою.', 'Less than 5 g (about a teaspoon), and the salt should be iodised.', WHO_DIET),
  c('bmi', 'Як обчислюють індекс маси тіла (ІМТ)?', 'How is the body mass index (BMI) calculated?',
    'Маса (кг), поділена на квадрат зросту (м²).', 'Weight in kilograms divided by height in metres squared.', WHO_OB),
  c('bmi-adult', 'Які значення ІМТ у дорослих ВООЗ вважає надмірною вагою та ожирінням?', 'Which adult BMI values does WHO class as overweight and obesity?',
    'Надмірна вага — ІМТ ≥ 25, ожиріння — ІМТ ≥ 30.', 'Overweight: BMI ≥ 25; obesity: BMI ≥ 30.', WHO_OB),
  c('tobacco-deaths', 'Скільки людей щороку вбиває тютюн (ВООЗ)?', 'How many people does tobacco kill each year (WHO)?',
    'Понад 7 мільйонів, зокрема понад 1,6 млн некурців через пасивне куріння.', 'More than 7 million, including over 1.6 million non-smokers exposed to second-hand smoke.', WHO_TOB),
  c('second-hand', 'Чи є безпечний рівень пасивного куріння?', 'Is there a safe level of second-hand smoke exposure?',
    'Ні, безпечного рівня впливу вторинного тютюнового диму немає.', 'No, there is no safe level of exposure to second-hand tobacco smoke.', WHO_TOB),
  c('alcohol-safe', 'Чи існує безпечна для здоров’я кількість алкоголю (позиція ВООЗ)?', 'Is there an amount of alcohol that is safe for health (WHO position)?',
    'Ні: безпечного рівня споживання алкоголю, який не впливав би на здоров’я, немає.', 'No: there is no safe level of alcohol consumption that does not affect health.', WHO_ALC),
  c('alcohol-carcinogen', 'До якої групи канцерогенів належить алкоголь?', 'Which carcinogen group is alcohol in?',
    'До групи 1 (доведений канцероген для людини, за класифікацією IARC).', 'Group 1 (carcinogenic to humans, IARC classification).', WHO_ALC),
  c('stress-def', 'Як ВООЗ визначає стрес?', 'How does WHO define stress?',
    'Стан занепокоєння або психічного напруження, спричинений складною ситуацією.', 'A state of worry or mental tension caused by a difficult situation.', WHO_STRESS),
  c('stress-normal', 'Чи є стрес нормальною реакцією?', 'Is stress a normal reaction?',
    'Так, це природна реакція людини на виклики й загрози; важливо, як саме ми на нього реагуємо.', 'Yes, it is a natural human response to challenges and threats; how we respond to it matters.', WHO_STRESS),
  c('aid-112', 'Який єдиний номер екстреної допомоги діє в Україні?', 'What is the single emergency number in Ukraine?',
    '112 (також діють 101 — пожежна, 102 — поліція, 103 — швидка допомога).', '112 (101 fire, 102 police and 103 ambulance also work).', LAW112),
  c('aid-check', 'Що робити спершу, побачивши людину без свідомості?', 'What do you do first when you see an unresponsive person?',
    'Переконатися в безпеці, перевірити реакцію; якщо не реагує — одразу викликати 112 на гучному зв’язку й, поки чекаєте, відкрити дихальні шляхи та до 10 с оцінити дихання (ERC 2025).',
    'Make sure it is safe and check for a response; if there is none, call 112 at once on speakerphone and, while waiting, open the airway and check breathing for up to 10 s (ERC 2025).', ERC),
  c('aid-cpr-rate', 'З якою частотою й на яку глибину роблять компресії грудної клітки дорослому?', 'At what rate and depth are chest compressions done for an adult?',
    '100–120 натискань за хвилину на глибину щонайменше 5 см, але не більше 6 см, у центр грудної клітки.', '100–120 per minute, at least 5 cm but not more than 6 cm deep, in the centre of the chest.', ERC),
  c('aid-cpr-ratio', 'Яке співвідношення компресій і вдихів під час СЛР дорослого?', 'What is the compression-to-breath ratio in adult CPR?',
    '30 : 2.', '30 : 2.', ERC),
  c('aid-aed', 'Як користуватися автоматичним зовнішнім дефібрилятором (АЗД)?', 'How do you use an automated external defibrillator (AED)?',
    'Увімкнути його й виконувати голосові підказки; компресії переривати якомога менше.', 'Switch it on and follow the voice prompts; keep interruptions to compressions minimal.', ERC),
  c('aid-recovery', 'Коли людину кладуть у стабільне (відновлювальне) положення?', 'When is a person placed in the recovery position?',
    'Коли вона без свідомості, але нормально дихає (і немає підстав підозрювати травму, що цьому заважає).', 'When they are unresponsive but breathing normally (and there is no reason to suspect an injury that rules it out).', ERC),
  c('aid-bleeding', 'Як зупинити сильну зовнішню кровотечу?', 'How do you stop severe external bleeding?',
    'Сильно й безперервно притиснути рану; при загрозливій для життя кровотечі з кінцівки — якомога швидше турнікет на 5–7 см вище рани, не на суглоб.',
    'Apply firm, continuous direct pressure; for life-threatening limb bleeding apply a tourniquet as soon as possible, 5–7 cm above the wound, not over a joint.', ERC),
  c('aid-burn', 'Що робити з термічним опіком?', 'What do you do for a thermal burn?',
    'Якомога швидше охолоджувати прохолодною (не крижаною) проточною водою 20 хвилин; лід не прикладати.', 'Cool it as soon as possible with cool (not freezing) running water for 20 minutes; do not apply ice.', ERC),
  c('aid-choking', 'Як допомогти дорослому, що вдавився, якщо кашель неефективний?', 'How do you help a choking adult whose cough is ineffective?',
    'До 5 ударів між лопатками, потім до 5 поштовхів у живіт; чергувати, викликати 112.', 'Up to 5 back blows, then up to 5 abdominal thrusts; alternate and call 112.', ERC),
  c('stroke-fast', 'Що означає FAST для розпізнавання інсульту?', 'What does FAST mean for recognising a stroke?',
    'Face — обличчя перекошене; Arms — одна рука слабка або опускається; Speech — порушене мовлення; Time — негайно викликати допомогу.',
    'Face drooping, Arms: one arm is weak or drifts down, Speech slurred, Time to call emergency services.', NHS_STROKE),
];



const EN = (p: string) => `https://en.wikipedia.org/wiki/${p}`;
const OCW = 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/';

const asd: Card[] = [
  c('bubble', 'Складність бульбашкового сортування (найгірша й найкраща з перевіркою обмінів)?', 'Complexity of bubble sort (worst and best with the swap check)?',
    'Найгірша O(n²); найкраща O(n) на вже відсортованому масиві, якщо зупинятися після проходу без обмінів.', 'Worst O(n²); best O(n) on an already sorted array if it stops after a pass with no swaps.', EN('Bubble_sort')),
  c('insertion', 'Складність сортування вставками і коли воно швидке?', 'Complexity of insertion sort and when is it fast?',
    'O(n²) у гіршому й середньому, O(n) на майже відсортованому масиві; стійке, на місці.', 'O(n²) worst and average, O(n) on a nearly sorted array; stable, in place.', EN('Insertion_sort')),
  c('selection', 'Чи стійке сортування вибором і яка його складність?', 'Is selection sort stable and what is its complexity?',
    'Нестійке (обмін може перестрибнути рівний елемент); завжди O(n²) порівнянь, але лише O(n) обмінів.', 'Unstable (a swap can jump over an equal element); always O(n²) comparisons but only O(n) swaps.', EN('Selection_sort')),
  c('merge', 'Складність і пам’ять сортування злиттям?', 'Complexity and memory of merge sort?',
    'O(n log n) завжди; додаткова пам’ять O(n) для злиття; стійке.', 'O(n log n) always; O(n) extra memory for merging; stable.', EN('Merge_sort')),
  c('quick', 'Складність швидкого сортування в середньому й у гіршому випадку?', 'Average and worst-case complexity of quicksort?',
    'У середньому O(n log n), у гіршому O(n²) (невдалі опорні, наприклад останній елемент на відсортованому масиві); нестійке.', 'Average O(n log n), worst O(n²) (bad pivots, e.g. the last element on a sorted array); unstable.', EN('Quicksort')),
  c('heapsort', 'Складність пірамідального сортування і чи стійке воно?', 'Complexity of heapsort and is it stable?',
    'O(n log n) завжди, на місці (O(1) додаткової пам’яті), нестійке.', 'O(n log n) always, in place (O(1) extra memory), unstable.', EN('Heapsort')),
  c('counting', 'Складність сортування підрахунком?', 'Complexity of counting sort?',
    'O(n + k), де k — діапазон значень; пам’ять O(n + k); стійке у варіанті з префіксними сумами.', 'O(n + k), where k is the value range; memory O(n + k); stable in the prefix-sum version.', EN('Counting_sort')),
  c('radix', 'Як працює порозрядне сортування (LSD) і яка складність?', 'How does LSD radix sort work and what is its complexity?',
    'Стійко сортує за кожною цифрою, від молодшої до старшої; O(d · (n + b)) для d цифр в основі b.', 'Stably sorts by each digit from least to most significant; O(d · (n + b)) for d digits in base b.', EN('Radix_sort')),
  c('stable', 'Що означає стійке сортування?', 'What does a stable sort mean?',
    'Елементи з рівними ключами залишаються в тому самому взаємному порядку, що й на вході.', 'Elements with equal keys keep the same relative order as in the input.', EN('Sorting_algorithm#Stability')),
  c('lower-bound', 'Яка нижня межа для сортування порівняннями і чому?', 'What is the lower bound for comparison sorting and why?',
    'Ω(n log n): дерево рішень має щонайменше n! листків, тож його висота не менша за log₂ n!.', 'Ω(n log n): the decision tree has at least n! leaves, so its height is at least log₂ n!.', EN('Comparison_sort')),
  c('linear-search', 'Складність лінійного пошуку?', 'Complexity of linear search?',
    'O(n) у гіршому випадку; в середньому близько n/2 порівнянь для наявного елемента; масив не мусить бути відсортованим.', 'O(n) in the worst case; on average about n/2 comparisons for a present element; the array need not be sorted.', EN('Linear_search')),
  c('binary-search', 'Складність бінарного пошуку і що для нього потрібно?', 'Complexity of binary search and what does it need?',
    'O(log n), до ⌊log₂ n⌋ + 1 кроків; масив має бути відсортованим і з доступом за індексом.', 'O(log n), at most ⌊log₂ n⌋ + 1 steps; the array must be sorted with index access.', EN('Binary_search')),
  c('binsearch-inv', 'Який інваріант бінарного пошуку?', 'What is the invariant of binary search?',
    'Якщо шуканий елемент є в масиві, він лежить у поточному відрізку [lo, hi]; відрізок щокроку зменшується вдвічі.', 'If the target is in the array, it lies in the current range [lo, hi]; the range halves every step.', EN('Binary_search')),
  c('stack', 'Складність операцій стека і за яким принципом він працює?', 'Complexity of stack operations and what principle does it follow?',
    'LIFO (останнім прийшов — першим вийшов); push, pop, top — O(1).', 'LIFO (last in, first out); push, pop, top are O(1).', EN('Stack_(abstract_data_type)')),
  c('queue', 'Складність операцій черги на кільцевому буфері?', 'Complexity of queue operations on a circular buffer?',
    'FIFO; enqueue і dequeue — O(1), індекси рухаються по колу за модулем місткості.', 'FIFO; enqueue and dequeue are O(1), indices wrap around modulo the capacity.', EN('Circular_buffer')),
  c('list', 'Складність вставки й пошуку в однозв’язному списку?', 'Complexity of insertion and search in a singly linked list?',
    'Вставка на початок (або після відомого вузла) O(1); пошук і доступ за номером O(n).', 'Insertion at the head (or after a known node) is O(1); search and access by position are O(n).', EN('Linked_list')),
  c('array-vs-list', 'Чим масив кращий за список і навпаки?', 'When is an array better than a list and vice versa?',
    'Масив: доступ за індексом O(1), але вставка в середину O(n). Список: вставка/видалення за відомим вузлом O(1), але доступ O(n).', 'Array: index access O(1), but insertion in the middle O(n). List: insert/delete after a known node O(1), but access O(n).', EN('Linked_list')),
  c('bst-prop', 'Яку властивість має бінарне дерево пошуку?', 'What property does a binary search tree have?',
    'У лівому піддереві вузла всі ключі менші, у правому — більші; симетричний обхід дає ключі за зростанням.', 'All keys in a node’s left subtree are smaller and in the right subtree larger; in-order traversal gives the keys in ascending order.', EN('Binary_search_tree')),
  c('bst-ops', 'Складність пошуку, вставки й видалення в BST?', 'Complexity of search, insertion and deletion in a BST?',
    'O(h), де h — висота: O(log n) для збалансованого дерева, O(n) для ланцюжка (відсортований вхід).', 'O(h), where h is the height: O(log n) for a balanced tree, O(n) for a chain (sorted input).', EN('Binary_search_tree')),
  c('avl', 'Яка умова балансу AVL-дерева і яка його висота?', 'What is the balance condition of an AVL tree and its height?',
    'Висоти піддерев кожного вузла відрізняються не більше ніж на 1; висота не більша за 1,44 log₂(n + 2).', 'The subtree heights of every node differ by at most 1; the height is at most 1.44 log₂(n + 2).', EN('AVL_tree')),
  c('rbtree', 'Які гарантії дає червоно-чорне дерево?', 'What does a red-black tree guarantee?',
    'Немає двох червоних поспіль, однакова кількість чорних на всіх шляхах до листків; висота ≤ 2 log₂(n + 1), операції O(log n).', 'No two reds in a row, the same number of blacks on every path to the leaves; height ≤ 2 log₂(n + 1), operations O(log n).', EN('Red%E2%80%93black_tree')),
  c('heap-prop', 'Яку властивість має min-купа і де діти вузла i в масиві?', 'What property does a min-heap have and where are the children of node i in the array?',
    'Батько не більший за дітей, мінімум у корені; діти вузла i — 2i + 1 і 2i + 2 (індекси з 0).', 'A parent is not larger than its children, the minimum is at the root; the children of node i are 2i + 1 and 2i + 2 (0-based).', EN('Binary_heap')),
  c('heap-ops', 'Складність операцій бінарної купи?', 'Complexity of binary heap operations?',
    'Мінімум O(1); вставка й вилучення мінімуму O(log n); побудова з масиву (heapify) O(n).', 'Find-min O(1); insert and extract-min O(log n); building from an array (heapify) O(n).', EN('Binary_heap')),
  c('hash-avg', 'Складність операцій хеш-таблиці?', 'Complexity of hash table operations?',
    'У середньому O(1) при помірному коефіцієнті заповнення α = n/m; у гіршому (усі ключі в одну комірку) O(n).', 'On average O(1) with a moderate load factor α = n/m; in the worst case (all keys in one slot) O(n).', EN('Hash_table')),
  c('chaining-vs-open', 'Чим метод ланцюжків відрізняється від відкритої адресації?', 'How does separate chaining differ from open addressing?',
    'Ланцюжки: у комірці список ключів, α може бути більше 1. Відкрита адресація: усі ключі в масиві, колізію розв’язують пробами, α не більше 1.', 'Chaining: a slot holds a list of keys and α can exceed 1. Open addressing: all keys are in the array, collisions are resolved by probing, α is at most 1.', EN('Hash_table#Collision_resolution')),
  c('tombstone', 'Навіщо надгробок при видаленні з відкритої адресації?', 'Why use a tombstone when deleting under open addressing?',
    'Порожня комірка зупиняє пошук; надгробок не обриває ланцюжок проб, тож ключі за ним і далі можна знайти.', 'An empty slot stops a search; a tombstone keeps the probe sequence intact, so keys behind it can still be found.', EN('Lazy_deletion')),
  c('bfs', 'Складність BFS і що він знаходить?', 'Complexity of BFS and what does it find?',
    'O(V + E) зі списками суміжності; найкоротші шляхи за кількістю ребер у незваженому графі.', 'O(V + E) with adjacency lists; shortest paths by number of edges in an unweighted graph.', EN('Breadth-first_search')),
  c('dfs', 'Складність DFS і для чого він?', 'Complexity of DFS and what is it for?',
    'O(V + E); компоненти зв’язності, пошук циклів, топологічне сортування.', 'O(V + E); connected components, cycle detection, topological sort.', EN('Depth-first_search')),
  c('adj-memory', 'Скільки пам’яті займають матриця й списки суміжності?', 'How much memory do an adjacency matrix and adjacency lists take?',
    'Матриця O(V²), перевірка ребра O(1); списки O(V + E), кращі для розріджених графів.', 'Matrix O(V²) with O(1) edge check; lists O(V + E), better for sparse graphs.', EN('Adjacency_list')),
  c('dijkstra', 'Складність алгоритму Дейкстри і його обмеження?', 'Complexity of Dijkstra’s algorithm and its limitation?',
    'O(V²) з масивом або O((V + E) log V) з купою; лише невід’ємні ваги.', 'O(V²) with an array or O((V + E) log V) with a heap; non-negative weights only.', EN('Dijkstra%27s_algorithm')),
  c('bellman-ford', 'Складність алгоритму Беллмана — Форда і що він уміє понад Дейкстру?', 'Complexity of Bellman–Ford and what can it do beyond Dijkstra?',
    'O(V E); працює з від’ємними вагами й виявляє від’ємні цикли (покращення в раунді V).', 'O(V E); handles negative weights and detects negative cycles (an improvement in round V).', EN('Bellman%E2%80%93Ford_algorithm')),
  c('floyd', 'Складність алгоритму Флойда — Воршелла?', 'Complexity of the Floyd–Warshall algorithm?',
    'O(V³) часу й O(V²) пам’яті; відстані між усіма парами, цикл за проміжною вершиною k — зовнішній.', 'O(V³) time and O(V²) memory; all-pairs distances, the loop over the intermediate vertex k is outermost.', EN('Floyd%E2%80%93Warshall_algorithm')),
  c('kruskal', 'Складність алгоритму Крускала?', 'Complexity of Kruskal’s algorithm?',
    'O(E log E) на сортування ребер плюс майже лінійні операції системи неперетинних множин.', 'O(E log E) for sorting the edges plus near-linear disjoint-set operations.', EN('Kruskal%27s_algorithm')),
  c('prim', 'Складність алгоритму Прима?', 'Complexity of Prim’s algorithm?',
    'O(V²) з масивом (щільні графи) або O((V + E) log V) з купою.', 'O(V²) with an array (dense graphs) or O((V + E) log V) with a heap.', EN('Prim%27s_algorithm')),
  c('mst-edges', 'Скільки ребер у кістяковому дереві зв’язного графа з V вершинами?', 'How many edges does a spanning tree of a connected graph with V vertices have?',
    'Рівно V - 1.', 'Exactly V - 1.', EN('Spanning_tree')),
  c('topo', 'Складність топологічного сортування і коли воно існує?', 'Complexity of topological sort and when does it exist?',
    'O(V + E) (Кан або DFS); існує лише для орієнтованого графа без циклів.', 'O(V + E) (Kahn or DFS); it exists only for a directed acyclic graph.', EN('Topological_sorting')),
  c('kmp', 'Складність алгоритму КМП і наївного пошуку підрядка?', 'Complexity of KMP and of naive substring search?',
    'КМП O(n + m) завдяки префікс-функції; наївний O(n · m) у гіршому випадку.', 'KMP O(n + m) thanks to the prefix function; naive O(n · m) in the worst case.', EN('Knuth%E2%80%93Morris%E2%80%93Pratt_algorithm')),
  c('master', 'Що дає основна теорема для T(n) = 2T(n/2) + n?', 'What does the master theorem give for T(n) = 2T(n/2) + n?',
    'Θ(n log n): d = 1 = log₂ 2, тож кожен рівень дерева рекурсії робить однакову роботу.', 'Θ(n log n): d = 1 = log₂ 2, so every level of the recursion tree does equal work.', EN('Master_theorem_(analysis_of_algorithms)')),
  c('prefix', 'Скільки коштують префіксні суми?', 'What do prefix sums cost?',
    'Побудова O(n), потім сума будь-якого відрізка a[l..r] за O(1): p[r + 1] - p[l], де p[i] — сума перших i елементів (індекси з 0).', 'Building O(n), then the sum of any range a[l..r] in O(1): p[r + 1] - p[l], where p[i] is the sum of the first i elements (0-based).', EN('Prefix_sum')),
  c('dp-vs-greedy', 'Чим динамічне програмування відрізняється від жадібного алгоритму?', 'How does dynamic programming differ from a greedy algorithm?',
    'ДП перебирає всі варіанти останнього кроку й зберігає відповіді підзадач; жадібний бере локально найкращий крок і не переглядає його.', 'DP tries every option for the last step and stores subproblem answers; greedy takes the locally best step and never revisits it.', OCW),
];

const LAW_LANG = 'https://zakon.rada.gov.ua/laws/show/2704-19';
const CONST_UA = 'https://zakon.rada.gov.ua/laws/show/254%D0%BA/96-%D0%B2%D1%80';
const COURT_99 = 'https://zakon.rada.gov.ua/laws/show/v010p710-99';
const FUNCTIONS = 'https://uk.wikipedia.org/wiki/%D0%A4%D1%83%D0%BD%D0%BA%D1%86%D1%96%D1%97_%D0%BC%D0%BE%D0%B2%D0%B8';
const JAKOBSON = 'https://en.wikipedia.org/wiki/Jakobson%27s_functions_of_language';
const LAW_INT = 'https://zakon.rada.gov.ua/laws/show/4742-20';
const LIB_KPI = 'https://www.library.kpi.ua/oformlennya-spysku-vykorystanyh-dzherel/';

const language: Card[] = [
  c('fn-phatic', 'Яка функція мови головна в репліці «Алло, чуєте мене?»', 'Which language function leads in «Алло, чуєте мене?» (Hello, can you hear me?)',
    'Фатична: установлює й підтримує контакт.', 'Phatic: it opens and keeps up contact.', JAKOBSON),
  c('fn-emotive', 'Яка функція мови головна у вигуку «Нарешті запрацювало!»?', 'Which language function leads in «Нарешті запрацювало!» (It works at last!)?',
    'Емотивна: передає почуття мовця.', 'Emotive: it conveys the speaker’s feelings.', JAKOBSON),
  c('fn-impressive', 'Яка функція мови головна в проханні «Збережіть файл перед запуском»?', 'Which language function leads in «Збережіть файл перед запуском» (Save the file before running)?',
    'Імпресивна: спонукає адресата до дії.', 'Conative (імпресивна): it prompts the addressee to act.', JAKOBSON),
  c('fn-cognitive', 'Яка функція мови головна у визначенні терміна?', 'Which language function leads in the definition of a term?',
    'Когнітивна: закріплює знання про світ.', 'Cognitive: it fixes knowledge about the world.', FUNCTIONS),
  c('sys-speech', 'Чим мова відрізняється від мовлення?', 'How does language differ from speech?',
    'Мова — спільна система знаків і правил, мовлення — її використання в конкретній ситуації.', 'Language is a shared system of signs and rules; speech is its use in a particular situation.', FUNCTIONS),
  c('law-const', 'Яка стаття Конституції України визначає державну мову?', 'Which article of the Constitution of Ukraine sets the state language?',
    'Стаття 10: державною мовою в Україні є українська.', 'Article 10: the state language of Ukraine is Ukrainian.', CONST_UA),
  c('law-court', 'Як Конституційний Суд витлумачив статус державної мови 1999 року?', 'How did the Constitutional Court interpret the status of the state language in 1999?',
    'Це обов’язковий засіб спілкування в публічних сферах суспільного життя.', 'It is the mandatory means of communication in the public spheres of social life.', COURT_99),
  c('law-private', 'Чи поширюється мовний закон 2019 року на приватне спілкування?', 'Does the 2019 language law cover private communication?',
    'Ні. Він не поширюється на приватне спілкування й релігійні обряди (стаття 2).', 'No. It does not cover private communication or religious rites (Article 2).', LAW_LANG),
  c('law-service', 'Якою мовою обслуговують споживачів за законом 2019 року?', 'In which language are consumers served under the 2019 law?',
    'Державною; на прохання клієнта персонально можна перейти на іншу, прийнятну для обох (стаття 30).', 'In the state language; at the client’s request, personally, in another one acceptable to both (Article 30).', LAW_LANG),
  c('law-study', 'Якою є мова освітнього процесу за законом 2019 року?', 'What is the language of education under the 2019 law?',
    'Державна; окремі дисципліни можна викладати двома чи більше мовами (стаття 21).', 'The state language; some courses may be taught in two or more languages (Article 21).', LAW_LANG),
];

const integrity: Card[] = [
  c('cite-quote', 'Як оформити пряму цитату?', 'How do you format a direct quotation?',
    'Чужі слова без змін, у лапках, з посиланням на джерело й сторінку.', 'Someone’s exact words, in quotation marks, with a reference to the source and page.', LIB_KPI),
  c('cite-paraphrase', 'Чи потрібне посилання, якщо думку переказано своїми словами?', 'Is a reference needed when you restate an idea in your own words?',
    'Так: лапок немає, але посилання обов’язкове, бо думка чужа.', 'Yes: no quotation marks, but the reference is mandatory because the idea is not yours.', LAW_INT),
  c('cite-brackets', 'Що означає запис [5, с. 12] у тексті?', 'What does [5, с. 12] mean in a text?',
    'Джерело № 5 у списку, сторінка 12.', 'Source no. 5 in the list, page 12.', LIB_KPI),
  c('viol-plagiarism', 'Що таке академічний плагіат?', 'What is academic plagiarism?',
    'Чужий результат або твір, поданий без посилання на автора.', 'Someone else’s result or work presented without crediting the author.', LAW_INT),
  c('viol-self', 'Що таке самоплагіат?', 'What is self-plagiarism?',
    'Повторне оприлюднення власних раніше опублікованих наукових результатів без вказівки на першу публікацію.', 'Publishing your own earlier published research results again without pointing to the first publication.', LAW_INT),
  c('viol-fabrication', 'Що таке фабрикація?', 'What is fabrication?',
    'Вигадування даних, яких не було.', 'Inventing data that never existed.', LAW_INT),
  c('viol-falsification', 'Що таке фальсифікація?', 'What is falsification?',
    'Свідома зміна наявних даних.', 'Deliberately changing existing data.', LAW_INT),
  c('viol-ai', 'Коли використання ШІ в роботі стає порушенням?', 'When does using AI in your work become a violation?',
    'Коли згенерований текст чи результат видано за власний.', 'When generated text or results are passed off as your own.', LAW_INT),
  c('ref-web', 'Що обов’язково вказати в описі вебсторінки?', 'What must a web page reference include?',
    'Назву, URL і дату звернення.', 'The title, the URL and the access date.', LIB_KPI),
  c('ref-standard', 'За яким стандартом в Україні оформлюють бібліографічні посилання?', 'Which standard sets the format of bibliographic references in Ukraine?',
    'ДСТУ 8302:2015.', 'DSTU 8302:2015.', LIB_KPI),
];

export const DECKS: Deck[] = [
  { id: 'zszh-basics', title: { uk: 'Здоровий спосіб життя: основи', en: 'Healthy lifestyle: basics' }, cards: zszh },
  { id: 'asd-basics', title: { uk: 'АСД: складності й властивості', en: 'Algorithms: complexities and properties' }, cards: asd },
  { id: 'ukr-language', title: { uk: 'Українська: функції мови й мовний закон', en: 'Ukrainian: language functions and language law' }, cards: language },
  { id: 'ukr-integrity', title: { uk: 'Українська: доброчесність і посилання', en: 'Ukrainian: academic integrity and references' }, cards: integrity },
];

export const deckById = (id: string) => DECKS.find((d) => d.id === id);
