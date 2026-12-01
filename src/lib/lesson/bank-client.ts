import type { Bank } from './quiz';
import { catalogOf } from './quiz';
import { setCatalog } from '../progress';

let pending: Promise<Bank> | null = null;

/** Fetch /lesson-bank.json once per page (static endpoint, cached by the service worker / HTTP cache). Also registers the lesson catalog for achievements. */
export function loadBank(): Promise<Bank> {
  pending ??= fetch('/lesson-bank.json')
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Bank>; })
    .then((b) => { setCatalog(catalogOf(b)); return b; })
    .catch((e) => { pending = null; throw e; });
  return pending;
}
