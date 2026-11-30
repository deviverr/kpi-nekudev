/// <reference lib="webworker" />
import { compileC } from './compile-core';

type Clang = typeof import('@yowasp/clang');
let clang: Promise<Clang> | null = null;

self.onmessage = async (e: MessageEvent<{ id: number; src: string; files?: Record<string, string> }>) => {
  const { id, src, files } = e.data;
  try {
    clang ??= import('@yowasp/clang');
    const { runClang } = await clang;
    const progress = (ev: { totalLength: number; doneLength: number }) =>
      self.postMessage({ id, progress: ev.totalLength ? ev.doneLength / ev.totalLength : 0 });
    const res = await compileC((args, f, opts) => runClang(args, f as never, { ...opts, fetchProgress: progress }) as never, src, files);
    self.postMessage({ id, result: res }, res.wasm ? [res.wasm.buffer] : []);
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
