// Program tree → compilable C source.
import { analyze } from './analyze';
import type { Node, Program } from './tree';

const IND = '    ';

export function generateC(p: Program, lang: 'uk' | 'en' = 'uk'): string {
  const a = analyze(p);
  const L: string[] = ['#include <stdio.h>'];
  for (const inc of p.includes) L.push(`#include ${inc}`);
  if (a.usesMath && !p.includes.includes('<math.h>')) L.push('#include <math.h>');
  if (p.defines.length) { L.push(''); for (const d of p.defines) L.push(`#define ${d.name} ${d.value}`.trimEnd()); }
  if (p.globals.length) { L.push(''); for (const g of p.globals) L.push(`${g};`); }
  if (p.prelude.trim()) { L.push(''); L.push(p.prelude.trim()); }
  L.push('', 'int main(void) {');
  for (const d of p.decls) L.push(`${IND}${d};`);
  const groups: Record<string, string[]> = {};
  for (const u of a.undeclared) (groups[u.type] ??= []).push(u.array ? `${u.name}[100]` : u.name);
  for (const [t, names] of Object.entries(groups)) {
    const arr = names.some((n) => n.endsWith('[100]'));
    L.push(`${IND}${t} ${names.join(', ')};${arr ? (lang === 'uk' ? ' /* розмір масиву вибрано довільно */' : ' /* array size chosen arbitrarily */') : ''}`);
  }
  if (p.decls.length || a.undeclared.length) L.push('');
  body(p.body, 1, L);
  const last = p.body[p.body.length - 1];
  if (!last || last.k !== 'ret') L.push(`${IND}return 0;`);
  L.push('}', '');
  return L.join('\n');
}

const cm = (n: Node) => (n.comment ? ` // ${n.comment.replace(/\n/g, ' ')}` : '');

function body(list: Node[], d: number, L: string[]) {
  const ind = IND.repeat(d);
  for (const n of list) {
    switch (n.k) {
      case 'stmt': L.push(`${ind}${n.code.trim()};${cm(n)}`); break;
      case 'ret': L.push(`${ind}return${n.code.trim() ? ' ' + n.code.trim() : ''};${cm(n)}`); break;
      case 'if':
        L.push(`${ind}if (${n.cond}) {${cm(n)}`); body(n.then, d + 1, L);
        if (n.else.length) { L.push(`${ind}} else {`); body(n.else, d + 1, L); }
        L.push(`${ind}}`); break;
      case 'while': L.push(`${ind}while (${n.cond}) {${cm(n)}`); body(n.body, d + 1, L); L.push(`${ind}}`); break;
      case 'do': L.push(`${ind}do {`); body(n.body, d + 1, L); L.push(`${ind}} while (${n.cond});${cm(n)}`); break;
      case 'for': L.push(`${ind}for (${n.init}; ${n.cond}; ${n.step}) {${cm(n)}`); body(n.body, d + 1, L); L.push(`${ind}}`); break;
    }
  }
}
