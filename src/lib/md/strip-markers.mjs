// Remark plugin: hide test-only marker lines (`// expect: ...`) in fenced C code blocks.
export default function stripMarkers() {
  return (tree) => {
    const walk = (n) => {
      if (n.type === 'code' && n.lang === 'c') n.value = n.value.replace(/^[ \t]*\/\/\s*expect:.*\n?/gm, '');
      n.children?.forEach(walk);
    };
    walk(tree);
  };
}
