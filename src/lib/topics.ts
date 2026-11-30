import { getCollection, type CollectionEntry } from 'astro:content';
import type { Lang } from '../data/subjects';

export type Topic = CollectionEntry<'topics'>;

/** id looks like "uk/c/pointers" */
export const parts = (t: Topic) => {
  const [lang, subject, slug] = t.id.split('/') as [Lang, string, string];
  return { lang, subject, slug };
};

export async function topicsOf(lang: Lang, subject?: string) {
  const all = await getCollection('topics', (t) => {
    const p = parts(t);
    return p.lang === lang && (!subject || p.subject === subject);
  });
  return all.sort((a, b) => a.data.order - b.data.order);
}

export const topicKey = (subject: string, slug: string) => `${subject}/${slug}`;
