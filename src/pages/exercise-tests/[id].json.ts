import type { APIRoute } from 'astro';
import { EXERCISES } from '../../data/exercises';

/** All tests of an exercise, fetched only when the student presses "Check" (keeps pages light). */
export function getStaticPaths() {
  return EXERCISES.map((e) => ({ params: { id: e.id } }));
}

export const GET: APIRoute = ({ params }) => {
  const ex = EXERCISES.find((e) => e.id === params.id)!;
  return new Response(JSON.stringify(ex.tests), { headers: { 'content-type': 'application/json' } });
};
