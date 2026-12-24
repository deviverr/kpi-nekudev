import { describe, it, expect } from 'vitest';
import { md, mdInline, esc, orderItem, orderList } from '../../src/lib/lesson/md';

describe('ordering cards', () => {
  it('shows formulas as formulas and code as code', () => {
    expect(orderItem('Знайти $\\lambda$ з $\\det(A - \\lambda E) = 0$')).toContain('class="katex"');
    expect(orderItem('Знайти $\\lambda$ з $\\det(A - \\lambda E) = 0$')).not.toContain('$');
    expect(orderItem('int x = 1; // <b>')).toBe('<code>int x = 1; // &lt;b&gt;</code>');
    expect(orderItem('виклик `free(p)`')).toBe('виклик <code>free(p)</code>');
    expect(orderList(['a', 'b'])).toBe('<ol class="order"><li>a</li><li>b</li></ol>');
  });
});

describe('lesson markdown', () => {
  it('escapes HTML everywhere', () => {
    expect(md('<script>alert(1)</script>')).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
    expect(md('<img src=x onerror="a()">')).not.toMatch(/<img/);
    expect(mdInline('`<b>`')).toBe('<code>&lt;b&gt;</code>');
    expect(md('- <i>x</i>')).toBe('<ul><li>&lt;i&gt;x&lt;/i&gt;</li></ul>');
    expect(md('```c\n</code><script>x</script>\n```')).toBe('<pre><code class="language-c">&lt;/code&gt;&lt;script&gt;x&lt;/script&gt;</code></pre>');
    expect(md('```"><svg onload=1>\nx\n```')).not.toMatch(/<svg/);
    expect(esc(`"'&`)).toBe('&quot;&#39;&amp;');
  });
  it('inline formatting', () => {
    expect(mdInline('**bold** and *it*')).toBe('<strong>bold</strong> and <em>it</em>');
    expect(mdInline('`a*b*c` x')).toBe('<code>a*b*c</code> x');
    expect(mdInline('2 * 3 * 4')).toBe('2 * 3 * 4');
    expect(mdInline('int *p')).toBe('int *p');
    expect(mdInline('a\nb')).toBe('a<br>b');
    expect(mdInline('costs \\$5')).toBe('costs $5');
  });
  it('paragraphs, lists, fenced code', () => {
    expect(md('one\n\ntwo')).toBe('<p>one</p><p>two</p>');
    expect(md('- a\n- **b**')).toBe('<ul><li>a</li><li><strong>b</strong></li></ul>');
    expect(md('text\n```c\nint main(void) {\n    return 0;\n}\n```\nafter')).toBe(
      '<p>text</p><pre><code class="language-c">int main(void) {\n    return 0;\n}</code></pre><p>after</p>');
  });
  it('math via KaTeX, content never raw', () => {
    const h = md('Площа $S = a^2$');
    expect(h).toMatch(/^<p>Площа <span class="katex">/);
    expect(h).toContain('<annotation encoding="application/x-tex">S = a^2</annotation>');
    const d = md('$$\n\\frac{1}{2}\n$$');
    expect(d).toMatch(/^<div class="math-display"><span class="katex-display">/);
    const bad = md('$\\href{javascript:alert(1)}{x}$ $<img src=x>$');
    expect(bad).not.toMatch(/href="javascript/);
    expect(bad).not.toMatch(/<img/);
    expect(() => md('$\\frac{$')).not.toThrow();
    expect(md('x $$a$$ y')).toContain('katex-display');
  });
  it('shows the sample lesson code block intact', () => {
    const h = md('```c\nprintf("Hello, world!\\n");\n```');
    expect(h).toBe('<pre><code class="language-c">printf(&quot;Hello, world!\\n&quot;);</code></pre>');
  });
  it('a list right after a text line is still a list', () => {
    expect(md('Rules:\n- one\n- two\nAfter')).toBe('<p>Rules:</p><ul><li>one</li><li>two</li></ul><p>After</p>');
  });
});
