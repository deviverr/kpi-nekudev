import { describe, it, expect } from 'vitest';
import { shortcut, isToolPage, type KeyCtx } from '../../src/tools/asd/keys';

const base: KeyCtx = { key: 'ArrowRight', mod: false, inRoot: false, onBody: true, isMain: true, inField: false };

describe('asd: visualizer keyboard shortcuts', () => {
  it('work with nothing focused on the tool page', () => {
    expect(shortcut(base)).toBe('next');
    expect(shortcut({ ...base, key: 'ArrowLeft' })).toBe('prev');
    expect(shortcut({ ...base, key: 'Home' })).toBe('start');
    expect(shortcut({ ...base, key: 'End' })).toBe('end');
    expect(shortcut({ ...base, key: ' ' })).toBe('play');
  });
  it('need focus inside the tool on other pages (embedded in a topic)', () => {
    expect(shortcut({ ...base, isMain: false })).toBeNull();
    expect(shortcut({ ...base, isMain: false, onBody: false, inRoot: true })).toBe('next');
  });
  it('Space on a focused button of the tool toggles play (caller prevents the click)', () => {
    expect(shortcut({ ...base, key: ' ', onBody: false, inRoot: true })).toBe('play');
  });
  it('leave fields, other tools, own-use elements and modified keys alone', () => {
    expect(shortcut({ ...base, onBody: false, inRoot: true, inField: true })).toBeNull();
    expect(shortcut({ ...base, onBody: false, inRoot: false })).toBeNull(); // focus in another tool or a link
    expect(shortcut({ ...base, onBody: false, inRoot: true, ownUse: true })).toBeNull();
    expect(shortcut({ ...base, mod: true })).toBeNull();
    expect(shortcut({ ...base, key: 'a' })).toBeNull();
    expect(shortcut({ ...base, key: 'Home' }, ['next', 'prev', 'play'])).toBeNull();
  });
  it('recognises the tool page', () => {
    expect(isToolPage('/tools/sort-vis/', 'sort-vis')).toBe(true);
    expect(isToolPage('/en/tools/sort-vis', 'sort-vis')).toBe(true);
    expect(isToolPage('/asd/sorting/', 'sort-vis')).toBe(false);
    expect(isToolPage('/tools/graph/', 'sort-vis')).toBe(false);
  });
});
