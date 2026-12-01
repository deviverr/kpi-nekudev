// Drill items for «Українська мова за професійним спрямуванням».
// Norm: «Український правопис» (2019). Tested words and sentences stay Ukrainian; each item has an English
// instruction (qEn) and explanations in Ukrainian (ex) and English (exEn).
// Authoring: each raw item is [question, correct, wrong(s), ruleKey, note?].
// A question containing ___ is a gap (the student may type the answer); otherwise "choose the correct form".
import { ORTH } from './drills-orth';
import { MORE } from './drills-more';

export type TopicId =
  | 'apostrophe' | 'soft' | 'simplify' | 'double' | 'prefix' | 'alternation'
  | 'capital' | 'hyphen' | 'foreign' | 'vocative' | 'punct' | 'business';

export interface DrillItem {
  id: string;
  topic: TopicId;
  kind: 'choose' | 'gap';
  q: string;
  /** English task instruction (gap: what to do; choose: the question itself, Ukrainian words kept) */
  qEn: string;
  /** options[answer] is the only correct one */
  options: string[];
  answer: number;
  ex: string;
  exEn: string;
}

export type Raw = [q: string, correct: string, wrong: string | string[], rule: string, note?: string];
export interface TopicData { rules: Record<string, [uk: string, en: string]>; items: Raw[] }

export const TOPICS: { id: TopicId; uk: string; en: string }[] = [
  { id: 'apostrophe', uk: 'Апостроф', en: 'Apostrophe' },
  { id: 'soft', uk: 'М’який знак', en: 'Soft sign' },
  { id: 'simplify', uk: 'Спрощення в групах приголосних', en: 'Consonant cluster simplification' },
  { id: 'double', uk: 'Подвоєння приголосних', en: 'Double consonants' },
  { id: 'prefix', uk: 'Префікси з-/с-, роз-, без-, пре-/при-/прі-', en: 'Prefixes' },
  { id: 'alternation', uk: 'Чергування у–в, і–й', en: 'у–в, і–й alternation' },
  { id: 'capital', uk: 'Велика літера', en: 'Capital letters' },
  { id: 'hyphen', uk: 'Разом, окремо, через дефіс', en: 'Solid, separate, hyphenated' },
  { id: 'foreign', uk: 'Іншомовні слова', en: 'Loanwords' },
  { id: 'vocative', uk: 'Кличний відмінок', en: 'Vocative case' },
  { id: 'punct', uk: 'Розділові знаки', en: 'Punctuation' },
  { id: 'business', uk: 'Ділова лексика й кальки', en: 'Business vocabulary and calques' },
];

const PROMPT: Partial<Record<TopicId, [uk: string, en: string]>> = {
  capital: ['Оберіть правильне написання', 'Choose the correct spelling'],
  punct: ['Оберіть речення з правильною пунктуацією', 'Choose the sentence with correct punctuation'],
  business: ['Оберіть нормативний варіант', 'Choose the standard form'],
};
const DEFAULT_PROMPT: [string, string] = ['Оберіть правильне написання', 'Choose the correct spelling'];
export const GAP_EN = 'Fill in the gap: type the missing part or pick it below';

/** English version of a custom Ukrainian question (Ukrainian words in «» are kept). */
function questionEn(q: string): string {
  const m = q.match(/^Який варіант Правопис 2019 допускає поряд зі словом («[^»]+»)\?$/);
  if (m) return `Which variant does the 2019 orthography allow alongside ${m[1]}?`;
  throw new Error(`drills: no English version for question «${q}»`);
}

function build(topic: TopicId, data: TopicData): DrillItem[] {
  return data.items.map((r, i) => {
    const [q, correct, wrong, rule, note] = r;
    const rr = data.rules[rule];
    if (!rr) throw new Error(`drills: unknown rule ${topic}/${rule}`);
    const gap = q.includes('___');
    return {
      id: `${topic}-${i + 1}`,
      topic,
      kind: gap ? 'gap' : 'choose',
      q: q || (PROMPT[topic] ?? DEFAULT_PROMPT)[0],
      qEn: gap ? GAP_EN : q ? questionEn(q) : (PROMPT[topic] ?? DEFAULT_PROMPT)[1],
      options: [correct, ...(Array.isArray(wrong) ? wrong : [wrong])],
      answer: 0,
      ex: note ? `${note} ${rr[0]}` : rr[0],
      exEn: rr[1],
    };
  });
}

const ALL: Record<TopicId, TopicData> = { ...ORTH, ...MORE } as Record<TopicId, TopicData>;

export const DRILLS: DrillItem[] = TOPICS.flatMap((t) => build(t.id, ALL[t.id]));

export const drillsFor = (topic: TopicId | 'all') => (topic === 'all' ? DRILLS : DRILLS.filter((d) => d.topic === topic));

/** Key used to detect duplicate questions: prompt + sorted options. */
export const questionKey = (d: DrillItem) => `${d.q}|${[...d.options].sort().join('|')}`;

const APOS = /[’ʼ`´‘]/g;
export const normAnswer = (s: string) => s.normalize('NFC').replace(APOS, "'").replace(/\s+/g, ' ').trim().toLowerCase();

/** Key that must be unique among an item's options: typed gap answers ignore case, chosen forms do not. */
export const optionKey = (item: DrillItem, s: string) =>
  item.kind === 'gap' ? normAnswer(s) : s.normalize('NFC').replace(APOS, "'").replace(/\s+/g, ' ').trim();

export function isCorrect(item: DrillItem, choice: string): boolean {
  return optionKey(item, choice) === optionKey(item, item.options[item.answer]!);
}
