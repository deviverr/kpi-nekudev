import { describe, it, expect } from 'vitest';
import { DECKS, deckById } from '../../src/tools/cards/decks';
import { grade, pickNext, boxCounts, dueCount, deckStats, sanitizeStore, makeQuiz, distractorScore, topicOf, INTERVAL_DAYS, BOXES } from '../../src/tools/cards/leitner';
import { cardKey, type CardKeyCtx } from '../../src/tools/cards/keys';

const DAY = 86_400_000;
const seeded = (s: number) => () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };

describe('decks integrity', () => {
  it('has the starter decks with 30+ cards each', () => {
    for (const id of ['zszh-basics']) expect(deckById(id)!.cards.length, id).toBeGreaterThanOrEqual(30);
  });
  it('unique deck and card ids', () => {
    expect(new Set(DECKS.map((d) => d.id)).size).toBe(DECKS.length);
    for (const d of DECKS) expect(new Set(d.cards.map((c) => c.id)).size, d.id).toBe(d.cards.length);
  });
  it('both languages filled and sources are https URLs', () => {
    for (const d of DECKS) {
      expect(d.title.uk && d.title.en).toBeTruthy();
      for (const c of d.cards) {
        for (const s of [c.q.uk, c.q.en, c.a.uk, c.a.en]) expect(s.trim().length, `${d.id}/${c.id}`).toBeGreaterThan(1);
        expect(() => new URL(c.source)).not.toThrow();
        expect(new URL(c.source).protocol, c.id).toBe('https:');
      }
    }
  });
  it('no duplicate questions inside a deck', () => {
    for (const d of DECKS) { const q = d.cards.map((c) => c.q.uk); expect(new Set(q).size, d.id).toBe(q.length); }
  });
});

describe('Leitner boxes', () => {
  const now = 1_000_000_000_000;
  it('«знаю» moves a card up one box with the right interval', () => {
    let s = grade(undefined, true, now);
    expect(s).toEqual({ b: 2, d: now + INTERVAL_DAYS[1] * DAY });
    s = grade(s, true, now);
    expect(s).toEqual({ b: 3, d: now + 3 * DAY });
    s = grade(grade(s, true, now), true, now);
    expect(s.b).toBe(5);
    expect(s.d).toBe(now + 14 * DAY);
    expect(grade(s, true, now).b).toBe(BOXES); // capped at 5
  });
  it('«не знаю» sends a card back to box 1, due now', () => {
    expect(grade({ b: 4, d: now + 7 * DAY }, false, now)).toEqual({ b: 1, d: now });
  });
  it('picks due cards, lowest box first, skipping the card just shown', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const st = { a: { b: 3, d: now - 1 }, b: { b: 2, d: now - 5 }, c: { b: 4, d: now + DAY } };
    expect(pickNext(ids, st, now)).toBe('d');          // new card = box 1
    expect(pickNext(ids, st, now, 'd')).toBe('b');     // then box 2
    expect(pickNext(['c'], st, now)).toBeNull();       // not due yet
    expect(pickNext(['c'], st, now + DAY)).toBe('c');
    expect(pickNext(['a'], st, now, 'a')).toBe('a');   // only one due: shown again
  });
  it('counts boxes and due cards', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const st = { a: { b: 3, d: now - 1 }, b: { b: 2, d: now - 5 }, c: { b: 4, d: now + DAY } };
    expect(boxCounts(ids, st)).toEqual([1, 1, 1, 1, 0]);
    expect(dueCount(ids, st, now)).toBe(3);
  });
  it('new cards are due immediately; stats split new / due today / learned', () => {
    const ids = DECKS[1]!.cards.map((c) => c.id);
    expect(deckStats(ids, {}, now)).toEqual({ fresh: ids.length, due: 0, learned: 0 });
    expect(pickNext(ids, {}, now)).toBe(ids[0]);
    const st = { a: { b: 1, d: now }, b: { b: 3, d: now + 3 * DAY }, c: { b: 2, d: now - DAY } };
    expect(deckStats(['a', 'b', 'c', 'd'], st, now)).toEqual({ fresh: 1, due: 2, learned: 1 });
  });
  it('sanitizes stored data', () => {
    expect(sanitizeStore(null)).toEqual({ v: 1, decks: {} });
    expect(sanitizeStore({ decks: { x: { a: { b: 2, d: 5 }, bad: { b: 9, d: 1 }, s: 'x' } } })).toEqual({ v: 1, decks: { x: { a: { b: 2, d: 5 } } } });
  });
});

describe('quiz', () => {
  const cards = DECKS[0]!.cards.map((c) => ({ id: c.id, q: c.q.uk, a: c.a.uk }));
  it('makes questions with 4 distinct options and exactly one right answer', () => {
    const qs = makeQuiz(cards, 10, seeded(3));
    expect(qs.length).toBe(10);
    expect(new Set(qs.map((q) => q.id)).size).toBe(10);
    for (const q of qs) {
      expect(q.options.length).toBe(4);
      expect(new Set(q.options).size).toBe(4);
      const right = cards.find((c) => c.id === q.id)!.a;
      expect(q.options[q.answer]).toBe(right);
      expect(q.options.filter((o) => o === right).length).toBe(1);
    }
  });
  it('works with tiny decks', () => {
    const qs = makeQuiz([{ id: '1', q: 'a', a: 'x' }, { id: '2', q: 'b', a: 'y' }], 5, seeded(1));
    expect(qs.length).toBe(2);
    for (const q of qs) expect(q.options.length).toBe(2);
  });
  it('prefers distractors from the same topic and source', () => {
    const pool = [
      { id: 'aid-cpr-rate', q: 'Темп компресій?', a: '100–120 за хвилину', source: 'erc' },
      { id: 'aid-cpr-ratio', q: 'Співвідношення?', a: '30 компресій : 2 вдихи', source: 'erc' },
      { id: 'aid-burn', q: 'Опік?', a: 'Охолоджувати проточною водою 20 хв', source: 'erc' },
      { id: 'aid-112', q: 'Номер?', a: '112', source: 'law' },
      { id: 'w-theses', q: 'Тези?', a: 'Короткий виклад основних положень доповіді', source: 'x' },
      { id: 'doi', q: 'DOI?', a: 'Постійний цифровий ідентифікатор публікації', source: 'y' },
    ];
    expect(topicOf(pool[0]!)).toBe('aid');
    expect(topicOf({ id: 'doi', q: '', a: '' })).toBe('doi');
    // same topic + source + digits: 4 + 3 + 2·(18/22) + 1
    expect(distractorScore(pool[0]!, pool[1]!)).toBeCloseTo(4 + 3 + 2 * (18 / 22) + 1, 6);
    expect(distractorScore(pool[0]!, pool[4]!)).toBeLessThan(3);
    for (let seed = 1; seed < 20; seed++) {
      const q = makeQuiz(pool, 6, seeded(seed)).find((x) => x.id === 'aid-cpr-rate')!;
      const wrong = q.options.filter((_, i) => i !== q.answer);
      expect(wrong.sort()).toEqual(['112', '30 компресій : 2 вдихи', 'Охолоджувати проточною водою 20 хв'].sort());
    }
  });
  it('real decks: most distractors share the topic when the topic has enough cards', () => {
    const deck = DECKS.find((d) => d.id === 'zszh-basics')!.cards.map((c) => ({ id: c.id, q: c.q.uk, a: c.a.uk, source: c.source }));
    const q = makeQuiz(deck, deck.length, seeded(7)).find((x) => x.id === 'aid-burn')!;
    const byA = new Map(deck.map((c) => [c.a, c.id]));
    const wrong = q.options.filter((_, i) => i !== q.answer).map((a) => byA.get(a)!);
    expect(wrong.filter((id) => id.startsWith('aid-')).length).toBeGreaterThanOrEqual(2);
  });
});


describe('cards: keyboard', () => {
  const base: CardKeyCtx = { key: ' ', mod: false, inRoot: false, onBody: true, isMain: true, inField: false, onControl: false, flipped: false, active: true };
  it('Space / Enter flip with nothing focused on the tool page or on a non-control inside the tool', () => {
    expect(cardKey(base)).toBe('flip');
    expect(cardKey({ ...base, key: 'Enter' })).toBe('flip');
    expect(cardKey({ ...base, onBody: false, inRoot: true })).toBe('flip');
    expect(cardKey({ ...base, flipped: true })).toBe('flip');
  });
  it('Space / Enter on a focused button are left to the button', () => {
    expect(cardKey({ ...base, onBody: false, inRoot: true, onControl: true })).toBeNull();
    expect(cardKey({ ...base, key: 'Enter', onBody: false, inRoot: true, onControl: true })).toBeNull();
  });
  it('1 = «Не знаю», 2 = «Знаю», only after flipping (also while a button has focus)', () => {
    expect(cardKey({ ...base, key: '1' })).toBeNull();
    expect(cardKey({ ...base, key: '2' })).toBeNull();
    expect(cardKey({ ...base, key: '1', flipped: true })).toBe('dont');
    expect(cardKey({ ...base, key: '2', flipped: true })).toBe('know');
    expect(cardKey({ ...base, key: '2', flipped: true, onBody: false, inRoot: true, onControl: true })).toBe('know');
  });
  it('ignores fields, other places on the page, embedded use without focus, modifiers and the quiz', () => {
    expect(cardKey({ ...base, onBody: false, inRoot: true, inField: true })).toBeNull();
    expect(cardKey({ ...base, onBody: false })).toBeNull();
    expect(cardKey({ ...base, isMain: false })).toBeNull();
    expect(cardKey({ ...base, mod: true })).toBeNull();
    expect(cardKey({ ...base, active: false })).toBeNull();
    expect(cardKey({ ...base, key: '3', flipped: true })).toBeNull();
  });
});
