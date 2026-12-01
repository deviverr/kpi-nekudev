import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { SUBJECTS } from '../data/subjects';
import type { Bank, BankLesson, BankQ } from '../lib/lesson/quiz';

/**
 * Static question bank for the tests page (and the lesson catalog for achievements): every lesson in course order and
 * every choice/gap/order card ("code" and "tool" cards are not included). Built once at build time.
 */
export const GET: APIRoute = async () => {
  const [lessons, topics] = await Promise.all([getCollection('lessons'), getCollection('topics')]);
  const topic = new Map(topics.map((t) => [t.id, t.data]));
  const outL: BankLesson[] = [];
  const questions: BankQ[] = [];
  for (const l of lessons) {
    const [subject, slug] = l.id.split('/') as [string, string];
    const si = SUBJECTS.findIndex((s) => s.id === subject);
    const uk = topic.get(`uk/${subject}/${slug}`), en = topic.get(`en/${subject}/${slug}`);
    outL.push({
      key: l.id, subject, slug,
      title: { uk: uk?.title ?? slug, en: en?.title ?? uk?.title ?? slug },
      order: (si < 0 ? 99 : si) * 1000 + (uk?.order ?? 999),
      href: { uk: `/${subject}/${slug}/`, en: `/en/${subject}/${slug}/` },
    });
    for (const c of l.data.steps) {
      if (c.t === 'choice' || c.t === 'gap' || c.t === 'order') questions.push({ id: `${l.id}#${c.id}`, lesson: l.id, subject, card: c });
    }
  }
  outL.sort((a, b) => a.order - b.order);
  const bank: Bank = { v: 1, lessons: outL, questions };
  return new Response(JSON.stringify(bank), { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
