import katex from 'katex';

/**
 * "Lesson markdown" → HTML. Pure and XSS-safe: every piece of content text is HTML-escaped; only the tags produced here
 * and KaTeX output (trust: false) reach the result.
 * Supported: paragraphs (blank lines), "- " lists, ```lang fenced blocks```, $$display$$, `code`, **bold**, *italic*, $inline$ (\$ = literal $).
 */
export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function tex(src: string, display: boolean) {
  try {
    return katex.renderToString(src, { throwOnError: false, displayMode: display, trust: false, strict: 'ignore', output: 'htmlAndMathml' });
  } catch {
    return `<code>${esc(src)}</code>`;
  }
}

/** Inline formatting of one paragraph/list item. */
export function mdInline(s: string): string {
  const keep: string[] = [];
  const hold = (html: string) => `\u0000${keep.push(html) - 1}\u0000`;
  // eslint-disable-next-line no-control-regex -- \x00 marks placeholders
  let t = s.replace(/\u0000/g, '');
  t = t.replace(/\\\$/g, () => hold('$'));
  t = t.replace(/`([^`\n]+)`/g, (_, c: string) => hold(`<code>${esc(c)}</code>`));
  t = t.replace(/\$\$([^$]+?)\$\$/g, (_, m: string) => hold(tex(m, true)));
  t = t.replace(/\$([^$\n]+?)\$/g, (_, m: string) => hold(tex(m, false)));
  t = esc(t);
  t = t.replace(/\*\*(?=\S)([^*]+?)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[^*\w])\*(?=\S)([^*\n]+?)\*(?![*\w])/g, '$1<em>$2</em>');
  t = t.replace(/\n/g, '<br>');
  // eslint-disable-next-line no-control-regex -- \x00 marks placeholders
  return t.replace(/\u0000(\d+)\u0000/g, (_, i: string) => keep[+i]!);
}

/** One item of an ordering card: code-like lines keep their spaces and are shown as code, other items get inline markdown. */
export const orderItem = (s: string) => (/[;{}()#<>=[\]]|^\s{2,}/.test(s) && !/[`$]/.test(s) ? `<code>${esc(s)}</code>` : mdInline(s));
/** A whole order (the right one or the learner's). */
export const orderList = (items: readonly string[]) => `<ol class="order">${items.map((i) => `<li>${orderItem(i)}</li>`).join('')}</ol>`;

const isItem = (l: string) => /^\s*- /.test(l);

export function md(src: string): string {
  const out: string[] = [];
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  let para: string[] = [];
  const flush = () => {
    if (!para.length) return;
    // a list may follow a text line directly, without a blank line between them
    for (let i = 0; i < para.length;) {
      const item = isItem(para[i]!);
      let j = i;
      while (j < para.length && isItem(para[j]!) === item) j++;
      const run = para.slice(i, j);
      out.push(item ? `<ul>${run.map((l) => `<li>${mdInline(l.replace(/^\s*- /, ''))}</li>`).join('')}</ul>` : `<p>${mdInline(run.join('\n'))}</p>`);
      i = j;
    }
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const fence = /^\s*```\s*([\w+-]*)\s*$/.exec(line);
    if (fence) {
      flush();
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i]!)) body.push(lines[i++]!);
      const cls = fence[1] ? ` class="language-${esc(fence[1])}"` : '';
      out.push(`<pre><code${cls}>${esc(body.join('\n'))}</code></pre>`);
      continue;
    }
    if (/^\s*\$\$/.test(line)) {
      flush();
      let buf = line.replace(/^\s*\$\$/, '');
      while (!buf.includes('$$') && i + 1 < lines.length) buf += '\n' + lines[++i]!;
      const end = buf.indexOf('$$');
      const body = end >= 0 ? buf.slice(0, end) : buf;
      out.push(`<div class="math-display">${tex(body.trim(), true)}</div>`);
      const rest = end >= 0 ? buf.slice(end + 2).trim() : '';
      if (rest) para.push(rest);
      continue;
    }
    if (!line.trim()) { flush(); continue; }
    para.push(line);
  }
  flush();
  return out.join('');
}
