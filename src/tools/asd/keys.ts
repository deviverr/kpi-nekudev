// Keyboard shortcuts of the step-by-step visualizers (sort-vis, graph, structures-vis). Pure routing logic, no DOM.

export type Action = 'next' | 'prev' | 'start' | 'end' | 'play';

/** Where the key event happened, as seen from one tool instance. */
export interface KeyCtx {
  key: string;
  /** Alt, Ctrl or Meta held (browser/OS shortcuts are never taken over). */
  mod: boolean;
  /** Target is inside this tool. */
  inRoot: boolean;
  /** Target is the page itself (body / html), i.e. nothing is focused. */
  onBody: boolean;
  /** This tool is the main content of the page (its own tool page). */
  isMain: boolean;
  /** Target is a text field, select or contenteditable (keys belong to it). */
  inField: boolean;
  /** Target is an element of the tool that uses these keys itself (graph vertex/edge, <summary>). */
  ownUse?: boolean;
  /** Target is a button, link or other control that Space activates natively (Space is left to it; «P» still works). */
  onControl?: boolean;
}

const MAP: Record<string, Action> = { ArrowRight: 'next', ArrowLeft: 'prev', Home: 'start', End: 'end', ' ': 'play', Spacebar: 'play', p: 'play', P: 'play', 'з': 'play', 'З': 'play' };
const SPACE = new Set([' ', 'Spacebar']);

/** CSS selector of elements where Space has its own native meaning (activation). */
export const CONTROL_SEL = 'button, a[href], [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="tab"], [role="menuitem"], input[type="checkbox"], input[type="radio"]';

/**
 * The action for a key, or null to leave the event alone. Keys work while focus is inside the tool, and also with nothing
 * focused when the tool is the main content of its page; never in fields, never inside another tool.
 * Space is never taken from a focused button/control (it activates that control); play/pause there is «P».
 * When an action is returned the caller must preventDefault.
 */
export function shortcut(c: KeyCtx, keys: readonly Action[] = ['next', 'prev', 'start', 'end', 'play']): Action | null {
  if (c.mod || c.inField || c.ownUse) return null;
  if (!c.inRoot && !(c.onBody && c.isMain)) return null;
  if (c.onControl && SPACE.has(c.key)) return null;
  const a = MAP[c.key];
  return a && keys.includes(a) ? a : null;
}

/** True on the tool's own page: /tools/<id>/ or /en/tools/<id>/. */
export const isToolPage = (pathname: string, id: string) => new RegExp(`^(/en)?/tools/${id}/?$`).test(pathname);
