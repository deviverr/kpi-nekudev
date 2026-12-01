import type { Component } from 'svelte';

/** Client-side lazy tool loaders by tool id (ids as in src/data/tools.ts). Used by tool cards in lessons. */
type Loader = () => Promise<{ default: Component<any> }>;
export const TOOL_LOADERS: Record<string, Loader> = {
  'c-runner': () => import('../tools/CodeRunner.svelte'),
  exercises: () => import('../tools/ExerciseList.svelte'),
  flowchart: () => import('../tools/Flowchart.svelte'),
  memory: () => import('../tools/MemoryVis.svelte'),
  'sort-vis': () => import('../tools/SortVis.svelte'),
  'structures-vis': () => import('../tools/StructVis.svelte'),
  'truth-table': () => import('../tools/TruthTable.svelte'),
  matrix: () => import('../tools/Matrix.svelte'),
  formula: () => import('../tools/Formula.svelte'),
  plot: () => import('../tools/Plot.svelte'),
  derivative: () => import('../tools/Derivative.svelte'),
  karnaugh: () => import('../tools/Karnaugh.svelte'),
  venn: () => import('../tools/Venn.svelte'),
  graph: () => import('../tools/Graph.svelte'),
  drill: () => import('../tools/Drill.svelte'),
  templates: () => import('../tools/Templates.svelte'),
  spell: () => import('../tools/Spell.svelte'),
  cards: () => import('../tools/Cards.svelte'),
};
