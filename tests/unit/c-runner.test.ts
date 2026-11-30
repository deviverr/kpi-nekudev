import { describe, it, expect, beforeAll } from 'vitest';
import { runClang } from '@yowasp/clang';
import { compileC } from '../../src/tools/c/compile-core';
import { runWasm, normalize } from '../../src/tools/c/run-core';

const cc = (src: string, files?: Record<string, string>) => compileC(runClang as never, src, files);

describe('C runner', () => {
  beforeAll(async () => { await cc('int main(void){return 0;}'); });

  it('reads stdin, uses math.h, string.h, stdlib.h', async () => {
    const r = await cc(`#include <stdio.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>
int main(void){int n;char s[32];scanf("%d %31s",&n,s);int*a=malloc(n*sizeof*a);for(int i=0;i<n;i++)a[i]=i*i;printf("%.3f %zu %d\\n",sqrt(n),strlen(s),a[n-1]);free(a);return 3;}`);
    expect(r.ok).toBe(true);
    const o = await runWasm(r.wasm!, { stdin: '7 hello\n' });
    expect(o.stdout).toBe('2.646 5 36\n');
    expect(o.exit).toBe(3);
  });

  it('reports compile errors with line numbers', async () => {
    const r = await cc('#include <stdio.h>\nint main(void){ int x = 5\n return 0; }');
    expect(r.ok).toBe(false);
    expect(r.diagnostics).toMatch(/main\.c:2:\d+: error: expected ';'/);
  });

  it('reads and writes files in the working directory', async () => {
    const r = await cc(`#include <stdio.h>
int main(void){FILE*f=fopen("input.txt","r");int a,b;fscanf(f,"%d %d",&a,&b);fclose(f);FILE*g=fopen("out.txt","w");fprintf(g,"%d\\n",a+b);fclose(g);return 0;}`);
    const o = await runWasm(r.wasm!, { files: { 'input.txt': '2 40' } });
    expect(o.files['out.txt']).toBe('42\n');
  });

  it('handles deep recursion and argv', async () => {
    const r = await cc(`#include <stdio.h>
int f(int n){return n?1+f(n-1):0;}
int main(int argc,char**argv){printf("%d %d %s\\n",f(100000),argc,argv[1]);return 0;}`);
    const o = await runWasm(r.wasm!, { args: ['x'] });
    expect(o.stdout).toBe('100000 2 x\n');
  });

  it('turns traps into exit 134', async () => {
    const r = await cc('int main(void){ __builtin_trap(); }');
    const o = await runWasm(r.wasm!);
    expect(o.exit).toBe(134);
    expect(o.trap).toBeTruthy();
  });

  it('normalises trailing whitespace', () => {
    expect(normalize('a  \nb\n\n')).toBe('a\nb');
  });
});
