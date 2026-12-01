import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { lessonSchema } from './lib/lesson/schema';

const topics = defineCollection({
  loader: glob({ pattern: '{uk,en}/*/*.mdx', base: './content' }),
  schema: z.object({
    title: z.string(),
    /** The one-sentence idea shown under the title. */
    idea: z.string(),
    order: z.number(),
    /** Optional English term shown in parentheses on UA pages. */
    term: z.string().optional(),
    sources: z.array(z.object({ title: z.string(), url: z.url() })).min(1),
    lecture: z.string().optional(),
    /** Alternative word forms for search (not shown). */
    keywords: z.array(z.string()).optional(),
  }),
});

const docs = defineCollection({
  loader: glob({ pattern: '{uk,en}/*.mdx', base: './docs' }),
  schema: z.object({ title: z.string(), order: z.number(), idea: z.string().optional() }),
});

/** Step cards per topic: lessons/<subject>/<slug>.json (id "<subject>/<slug>"). */
const lessons = defineCollection({
  loader: glob({ pattern: '*/*.json', base: './lessons' }),
  schema: lessonSchema,
});

export const collections = { topics, docs, lessons };
