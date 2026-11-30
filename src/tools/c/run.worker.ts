/// <reference lib="webworker" />
import { runWasm, type RunInput } from './run-core';

self.onmessage = async (e: MessageEvent<{ wasm: Uint8Array; input: RunInput }>) => {
  try {
    const r = await runWasm(e.data.wasm, e.data.input);
    self.postMessage({ result: r });
  } catch (err) {
    self.postMessage({ error: String(err) });
  }
};
