import { WASI, WASIProcExit, File, OpenFile, ConsoleStdout, PreopenDirectory, Directory, type Inode } from '@bjorn3/browser_wasi_shim';

export interface RunInput { stdin?: string; args?: string[]; files?: Record<string, string> }
export interface RunResult { stdout: string; stderr: string; exit: number; files: Record<string, string>; truncated: boolean; trap?: string }

const LIMIT = 256 * 1024;

/** Run a WASI (preview1) module with in-memory stdin, stdout, stderr and a preopened "." directory. */
export async function runWasm(wasm: BufferSource | WebAssembly.Module, input: RunInput = {}): Promise<RunResult> {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  let out = '', err = '', truncated = false;
  const sink = (which: 'out' | 'err') => (b: Uint8Array) => {
    const s = dec.decode(b, { stream: true });
    if (which === 'out') { if (out.length < LIMIT) out += s; else truncated = true; }
    else if (err.length < LIMIT) err += s;
  };
  const contents = new Map<string, Inode>();
  for (const [name, text] of Object.entries(input.files ?? {})) contents.set(name, new File(enc.encode(text)));
  const dir = new PreopenDirectory('.', contents);
  const fds = [
    new OpenFile(new File(enc.encode(input.stdin ?? ''))),
    new ConsoleStdout(sink('out')),
    new ConsoleStdout(sink('err')),
    dir,
  ];
  const wasi = new WASI(['main', ...(input.args ?? [])], [], fds);
  const mod = wasm instanceof WebAssembly.Module ? wasm : await WebAssembly.compile(wasm);
  const inst = await WebAssembly.instantiate(mod, { wasi_snapshot_preview1: wasi.wasiImport });
  let exit: number, trap: string | undefined;
  try {
    exit = wasi.start(inst as unknown as { exports: { memory: WebAssembly.Memory; _start: () => unknown } });
  } catch (e) {
    if (e instanceof WASIProcExit) exit = e.code;
    else { trap = e instanceof Error ? e.message : String(e); exit = 134; }
  }
  const files: Record<string, string> = {};
  const walk = (d: Directory, prefix: string) => {
    for (const [name, node] of d.contents) {
      if (node instanceof File) files[prefix + name] = dec.decode(node.data);
      else if (node instanceof Directory) walk(node, prefix + name + '/');
    }
  };
  walk(dir.dir, '');
  return { stdout: out, stderr: err, exit, files, truncated, ...(trap ? { trap } : {}) };
}

/** Normalise output for comparison: trailing spaces per line and trailing newlines are ignored. */
export const normalize = (s: string) => s.replace(/\r\n/g, '\n').split('\n').map((l) => l.replace(/[ \t]+$/, '')).join('\n').replace(/\n+$/, '');
