import { z } from 'astro/zod';

/**
 * Lesson cards (Duolingo-style steps) for one topic: lessons/<subject>/<slug>.json.
 * Text fields use "lesson markdown": `code`, **bold**, $inline math$, $$display math$$, ```c fenced code```.
 * Every check card has an `id` unique within the topic; the global question id is `<subject>/<slug>#<id>`.
 */
const L = z.object({ uk: z.string().min(1), en: z.string().min(1) });
const LA = z.object({ uk: z.array(z.string().min(1)).min(1), en: z.array(z.string().min(1)).min(1) });
const id = z.string().regex(/^[a-z0-9-]{1,40}$/);
const rule = z.object({ re: z.string(), msg: L });

export const explainCard = z.object({ t: z.literal('explain'), text: L });
export const choiceCard = z.object({
  t: z.literal('choice'), id, q: L, options: LA, answer: z.number().int().min(0), why: L,
});
export const gapCard = z.object({
  /** q contains exactly one "___"; any of `answers` is accepted (trimmed, case-insensitive). */
  t: z.literal('gap'), id, q: L, answers: LA, why: L,
});
export const orderCard = z.object({
  /** items are given in the CORRECT order; the player shuffles them. */
  t: z.literal('order'), id, q: L, items: LA, why: L,
});
export const codeCard = z.object({
  /** C task checked by the in-browser compiler (C and АСД only). */
  t: z.literal('code'), id, q: L, starter: z.string(), solution: z.string(),
  tests: z.array(z.object({ in: z.string(), out: z.string() })).min(1),
  hints: LA.optional(), must: z.array(rule).optional(), mustNot: z.array(rule).optional(),
});
export const toolCard = z.object({
  /** "Try it" card: embeds a site tool with preset props and a short task (not graded). */
  t: z.literal('tool'), tool: z.string(), props: z.record(z.string(), z.unknown()).default({}), task: L,
});

export const card = z.discriminatedUnion('t', [explainCard, choiceCard, gapCard, orderCard, codeCard, toolCard]);
export const lessonSchema = z.object({
  v: z.literal(1),
  /** 5–10 cards; at least 3 checks (choice/gap/order/code). */
  steps: z.array(card).min(4).max(14),
});

export type Card = z.infer<typeof card>;
export type Lesson = z.infer<typeof lessonSchema>;
export type CheckCard = Extract<Card, { id: string }>;
export const isCheck = (c: Card): c is CheckCard => 'id' in c;
