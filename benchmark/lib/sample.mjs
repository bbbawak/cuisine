// Deterministic stratified sample shared by the benchmark runner and the OpenAI comparison harness.
// Within each category, requests are ordered by sha1(id) and the first N are kept, so every run draws the same set.
import { createHash } from 'node:crypto';

export function stratified(requests, perCategory) {
  if (!perCategory) return requests;
  const rank = (item) => createHash('sha1').update(item.id).digest('hex');
  const groups = new Map();
  for (const item of requests) {
    if (!groups.has(item.category)) groups.set(item.category, []);
    groups.get(item.category).push(item);
  }
  return [...groups.values()].flatMap((list) => list.sort((a, b) => rank(a).localeCompare(rank(b))).slice(0, perCategory)).sort((a, b) => a.id.localeCompare(b.id));
}
