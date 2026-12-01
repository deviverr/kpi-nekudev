// Keyboard routing of the flashcards tool. Pure logic, no DOM.

export type CardAction = 'flip' | 'dont' | 'know';

export interface CardKeyCtx {
  key: string;
  /** Alt, Ctrl or Meta held. */
  mod: boolean;
  /** Target is inside the cards tool. */
  inRoot: boolean;
  /** Nothing is focused (target is body / html). */
  onBody: boolean;
  /** The cards tool is the main content of the page (/tools/cards/). */
  isMain: boolean;
  /** Target is a text field or select. */
  inField: boolean;
  /** Target is a button, link or other control: Space/Enter activate it natively (the card button flips itself). */
  onControl: boolean;
  /** The card shows its answer. */
  flipped: boolean;
  /** Flashcard mode with a card on screen (not the quiz, not «all done»). */
  active: boolean;
}

/**
 * Space / Enter flip the card, 1 = «Не знаю», 2 = «Знаю» (only once the answer is shown).
 * Keys work while focus is inside the tool, or with nothing focused on the tool's own page; never in fields.
 * Space / Enter on a focused button are left to that button. The caller must preventDefault when an action is returned.
 */
export function cardKey(c: CardKeyCtx): CardAction | null {
  if (!c.active || c.mod || c.inField) return null;
  if (!c.inRoot && !(c.onBody && c.isMain)) return null;
  if (c.key === ' ' || c.key === 'Spacebar' || c.key === 'Enter') return c.onControl ? null : 'flip';
  if (!c.flipped) return null;
  if (c.key === '1') return 'dont';
  if (c.key === '2') return 'know';
  return null;
}
