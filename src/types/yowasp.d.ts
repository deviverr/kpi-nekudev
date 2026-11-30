// The package exports runClang at runtime but its .d.ts omits it.
import type { Command } from '@yowasp/clang';
declare module '@yowasp/clang' {
  export const runClang: Command;
}
