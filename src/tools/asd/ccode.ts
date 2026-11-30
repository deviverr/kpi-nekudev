/**
 * C source helpers for the АСД visualizers.
 * Sources are written with trailing `//@tag` markers on the lines the animation highlights;
 * `tagged()` strips the markers and returns the clean code plus a tag → 1-based line map.
 */
export interface Tagged<K extends string = string> { code: string; L: Record<K, number> }

export function tagged<K extends string>(src: string): Tagged<K> {
  const L: Record<string, number> = {};
  const out = src.replace(/^\n/, '').replace(/\s+$/, '').split('\n').map((line, i) => {
    const m = line.match(/\s*\/\/@([\w,]+)\s*$/);
    if (!m) return line;
    for (const tag of m[1]!.split(',')) {
      if (tag in L) throw new Error(`duplicate tag ${tag}`);
      L[tag] = i + 1;
    }
    return line.slice(0, m.index);
  });
  return { code: out.join('\n'), L: L as Record<K, number> };
}

/** A line is "real" when it holds code, not just whitespace or braces. */
export const realLine = (code: string, n: number) => {
  const s = code.split('\n')[n - 1];
  return s !== undefined && /[^\s{}]/.test(s);
};

export type Tok = { t: 'kw' | 'type' | 'num' | 'str' | 'pre' | 'com' | 'fn' | 'p'; s: string };
const KW = new Set(['if', 'else', 'while', 'for', 'do', 'return', 'break', 'continue', 'sizeof', 'typedef', 'struct', 'const', 'static', 'switch', 'case', 'default']);
const TYPES = new Set(['int', 'void', 'char', 'long', 'unsigned', 'double', 'float', 'size_t', 'Stack', 'Queue', 'Node', 'TNode', 'Heap', 'HNode', 'NULL']);

/** Tiny C tokenizer for read-only highlighting (one line at a time). */
export function highlight(line: string): Tok[] {
  const toks: Tok[] = [];
  const re = /(\/\*.*?\*\/|\/\/.*$)|(#\s*\w+.*$)|("(?:\\.|[^"])*"|'(?:\\.|[^'])*')|(\b\d+\b)|([A-Za-z_]\w*)|(\s+|.)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m[1]) toks.push({ t: 'com', s: m[1] });
    else if (m[2]) toks.push({ t: 'pre', s: m[2] });
    else if (m[3]) toks.push({ t: 'str', s: m[3] });
    else if (m[4]) toks.push({ t: 'num', s: m[4] });
    else if (m[5]) {
      const w = m[5];
      const t = KW.has(w) ? 'kw' : TYPES.has(w) ? 'type' : /^\s*\(/.test(line.slice(re.lastIndex)) ? 'fn' : 'p';
      toks.push({ t, s: w });
    } else toks.push({ t: 'p', s: m[6]! });
  }
  // merge plain runs to keep the DOM small
  const merged: Tok[] = [];
  for (const k of toks) {
    const last = merged[merged.length - 1];
    if (last && last.t === 'p' && k.t === 'p') last.s += k.s; else merged.push({ ...k });
  }
  return merged;
}
