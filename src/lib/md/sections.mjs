// Rehype plugin: wrap each H2 and the content up to the next H2 into <section class="sec">.
// The section whose heading is «Спробуйте» / "Try it" gets class "practice" (shown as the right-hand panel).
const PRACTICE = /^(Спробуйте|Try it)$/;
const textOf = (n) => (n.type === 'text' ? n.value : (n.children ?? []).map(textOf).join(''));

export default function sections() {
  return (tree) => {
    const out = [];
    let cur = null;
    for (const node of tree.children) {
      if (node.type === 'element' && node.tagName === 'h2') {
        const practice = PRACTICE.test(textOf(node).trim());
        cur = { type: 'element', tagName: 'section', properties: { className: practice ? ['sec', 'practice'] : ['sec'] }, children: [node] };
        out.push(cur);
      } else if (cur) cur.children.push(node);
      else out.push(node);
    }
    tree.children = out;
  };
}
