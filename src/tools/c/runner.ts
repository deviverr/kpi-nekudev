import type { CompileResult } from './compile-core';
import type { RunInput, RunResult } from './run-core';
import CompileWorker from './compile.worker?worker';
import RunWorker from './run.worker?worker';

let cw: Worker | null = null;
let seq = 0;
const cache = new Map<string, CompileResult>();
export let compilerReady = false;

export function compile(src: string, files: Record<string, string> = {}, onProgress?: (p: number) => void): Promise<CompileResult> {
  const key = JSON.stringify([src, files]);
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  cw ??= new CompileWorker();
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const onMsg = (e: MessageEvent) => {
      if (e.data.id !== id) return;
      if ('progress' in e.data) { onProgress?.(e.data.progress); return; }
      cw!.removeEventListener('message', onMsg);
      if (e.data.error) reject(new Error(e.data.error));
      else {
        compilerReady = true;
        const r = e.data.result as CompileResult;
        if (cache.size > 30) cache.clear();
        cache.set(key, r);
        resolve(r);
      }
    };
    cw!.addEventListener('message', onMsg);
    cw!.postMessage({ id, src, files });
  });
}

export const TIMEOUT = 'TIMEOUT';

/** Run in a fresh worker so an endless loop can be killed. */
export function run(wasm: Uint8Array, input: RunInput = {}, ms = 3000): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const w = new RunWorker();
    const timer = setTimeout(() => { w.terminate(); reject(new Error(TIMEOUT)); }, ms);
    w.onmessage = (e) => {
      clearTimeout(timer); w.terminate();
      if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data.result);
    };
    w.postMessage({ wasm: wasm.slice(), input });
  });
}
