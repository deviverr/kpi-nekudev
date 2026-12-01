import { describe, it, expect } from 'vitest';
import { WORDS, ERRORS, stressCount, withAcute, parseEntry, MEANING_EN, ERROR_NOTE_EN, noteEn } from '../../src/tools/ukr/words';
import { search, levenshtein, norm } from '../../src/tools/ukr/search';

describe('word list integrity', () => {
  it('has at least 300 words', () => { expect(WORDS.length).toBeGreaterThanOrEqual(300); });
  it('every word has exactly one stress mark', () => {
    for (const w of WORDS) expect(stressCount(w.w), w.w).toBe(1);
  });
  it('no duplicate words except homographs with notes', () => {
    const keys = WORDS.map((w) => `${w.plain}|${w.note ?? ''}`);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
    const plains = WORDS.map((w) => w.plain);
    for (const p of plains.filter((k, i) => plains.indexOf(k) !== i)) {
      expect(WORDS.filter((w) => w.plain === p).every((w) => w.note), p).toBe(true);
    }
  });
  it('a misspelling never equals a correct word', () => {
    const correct = new Set(WORDS.map((w) => norm(w.plain)));
    for (const w of WORDS) for (const x of w.wrong) expect(correct.has(norm(x)), `${w.w} ~ ${x}`).toBe(false);
  });
  it('error map has unique, non-empty entries', () => {
    expect(ERRORS.length).toBeGreaterThanOrEqual(50);
    const k = ERRORS.map((e) => norm(e.wrong));
    expect(new Set(k).size).toBe(k.length);
    for (const e of ERRORS) { expect(e.right.trim()).not.toBe(''); expect(norm(e.right)).not.toBe(norm(e.wrong)); }
  });
  it('keeps dictionary stresses fixed after the review (СУМ, «Словники України»)', () => {
    const w = (p: string) => WORDS.filter((x) => x.plain === p).map((x) => x.w);
    expect(w('донька')).toEqual(['дОнька']);
    expect(w('подруга')).toEqual(['пОдруга']);
    expect(w('колесо')).toEqual(['кОлесо']);
    expect(w('фаховий')).toEqual(['фаховИй']);
    expect(w('знання')).toEqual(['знаннЯ']);
    // reference dictionaries disagree on these: not shown as a norm
    for (const p of ['ненавидіти', 'решето', 'індустрія']) expect(w(p)).toEqual([]);
  });
  it('error entries have an English gloss', () => {
    for (const e of ERRORS) expect(e.en?.trim(), e.wrong).toBeTruthy();
    expect(ERRORS.find((e) => e.wrong === 'вибачаюсь')?.note).not.toMatch(/себе/);
  });
  it('every explanation note has an English version (shown on English pages)', () => {
    for (const w of WORDS) if (w.note) expect(noteEn(w.note), w.w).toBeTruthy();
    for (const e of ERRORS) if (e.note) expect(ERROR_NOTE_EN[e.wrong], e.wrong).toBeTruthy();
    for (const k of Object.keys(ERROR_NOTE_EN)) expect(ERRORS.find((e) => e.wrong === k)?.note, k).toBeTruthy();
    expect(noteEn('за Правописом 2019; написання «проект» застаріле')).toBe('per the 2019 orthography; «проект» is outdated');
    expect(noteEn('допустимо також алфа́віт')).toBe('also acceptable: алфа́віт');
  });
  it('words with a misspelling or a note have an English meaning; meanings point to existing words', () => {
    for (const w of WORDS) if (w.wrong.length || w.note) expect(MEANING_EN[w.w], w.w).toBeTruthy();
    const forms = new Set(WORDS.map((w) => w.w));
    for (const k of Object.keys(MEANING_EN)) expect(forms.has(k), k).toBe(true);
  });
  it('parses entries and renders the acute accent', () => {
    expect(parseEntry('зАмок|споруда~замок')).toEqual({ w: 'зАмок', plain: 'замок', note: 'споруда', wrong: ['замок'] });
    expect(withAcute('вимОга')).toBe('вимо́га');
    expect(withAcute('Ірій')).toBe('і́рій');
  });
});

describe('search', () => {
  it('levenshtein distances', () => {
    expect(levenshtein('каталог', 'каталог')).toBe(0);
    expect(levenshtein('каталог', 'катлог')).toBe(1);
    expect(levenshtein('кіт', 'кот')).toBe(1);
    expect(levenshtein('проект', 'проєкт')).toBe(1);
    expect(levenshtein('abc', 'xyz')).toBe(3);
    expect(levenshtein('abcdef', 'a', 2)).toBe(3); // early exit returns max + 1
  });
  it('normalises stress marks, case and apostrophes', () => {
    expect(norm('Вимо́га')).toBe('вимога');
    expect(norm("комп'ютер")).toBe(norm('компʼютер'));
    expect(norm('  брати   участь ')).toBe('брати участь');
  });
  it('finds exact words', () => {
    const h = search('каталог')[0]!;
    expect(h.kind).toBe('word');
    if (h.kind === 'word') { expect(h.word.w).toBe('каталОг'); expect(h.dist).toBe(0); }
  });
  it('finds words with typos (distance ≤ 2)', () => {
    const top = (q: string) => { const h = search(q)[0]; return h?.kind === 'word' ? h.word.w : h?.kind === 'error' ? h.entry.right : undefined; };
    expect(top('катлог')).toBe('каталОг');
    expect(top('бюлетень')).toBe('бюлетЕнь');
    expect(top('бюлетн')).toBe('бюлетЕнь');
    expect(top('алфовіт')).toBe('алфавІт');
    expect(top('кілометер')).toBe('кіломЕтр');
  });
  it('leads from a misspelling to the correct form', () => {
    const h = search('проект')[0]!;
    expect(h.kind === 'word' && h.word.w).toBe('проЄкт');
    expect(h.kind === 'word' && h.viaWrong).toBe(true);
    const f = search('проектор')[0]!;
    expect(f.kind === 'word' && f.word.w).toBe('проЄктор');
  });
  it('finds entries of the error map, also with typos', () => {
    const e = search('приймати участь')[0]!;
    expect(e.kind === 'error' && e.entry.right).toBe('брати участь');
    const t = search('приймати учать')[0]!;
    expect(t.kind === 'error' && t.entry.right).toBe('брати участь');
    const s = search('слідуючий')[0]!;
    expect(s.kind === 'error' && s.entry.right).toBe('наступний');
  });
  it('ignores stress marks typed by the user', () => {
    const h = search('вимо́га')[0]!;
    expect(h.kind === 'word' && h.word.w).toBe('вимОга');
  });
  it('returns homographs together', () => {
    const ws = search('замок').filter((h) => h.kind === 'word' && h.dist === 0);
    expect(ws.length).toBe(2);
  });
  it('returns nothing for unrelated input', () => {
    expect(search('qwertyuiop')).toEqual([]);
    expect(search('   ')).toEqual([]);
  });
});
