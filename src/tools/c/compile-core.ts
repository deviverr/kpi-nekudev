export const CFLAGS = ['-std=c17', '-O1', '-Wall', '-Wextra', '-fno-color-diagnostics', '-fsanitize=undefined', '-fsanitize-trap=undefined', '-Wl,-z,stack-size=16777216'];

export interface CompileResult { ok: boolean; wasm?: Uint8Array; diagnostics: string }

type RunClang = (args: string[], files: Record<string, unknown>, opts: object) => Promise<Record<string, unknown>>;

/** Compile C sources with YoWASP clang into a wasm32-wasi module. `files` may hold extra .c/.h files. */
export async function compileC(runClang: RunClang, src: string, files: Record<string, string> = {}): Promise<CompileResult> {
  let diag = '';
  const dec = new TextDecoder();
  // A hidden file makes stdout unbuffered, so text printed before a crash is not lost.
  const all: Record<string, string> = { 'main.c': src, ...files, '__kpi_init.c': '#include <stdio.h>\n__attribute__((constructor)) static void kpi_init(void) { setvbuf(stdout, NULL, _IONBF, 0); }\n' };
  const cfiles = Object.keys(all).filter((f) => f.endsWith('.c'));
  try {
    const out = await runClang(['clang', ...CFLAGS, ...cfiles, '-o', 'main.wasm', '-lm'], all, {
      stdout: (b: Uint8Array | null) => { if (b) diag += dec.decode(b); },
      stderr: (b: Uint8Array | null) => { if (b) diag += dec.decode(b); },
    });
    return { ok: true, wasm: out['main.wasm'] as Uint8Array, diagnostics: diag };
  } catch (e) {
    const code = (e as { code?: number }).code;
    if (code === undefined) throw e;
    return { ok: false, diagnostics: diag };
  }
}
