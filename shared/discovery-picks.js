import { classifications } from './catalog-model.js';

function hash(text) {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  value ^= value >>> 16;
  value = Math.imul(value, 0x85ebca6b);
  value ^= value >>> 13;
  return (value ^ (value >>> 16)) >>> 0;
}

export function discoverySchedule(groupKeys, { limit = 4, seed = '' } = {}) {
  const keys = [...groupKeys].sort((a, b) => hash(`cuisine:${a}`) - hash(`cuisine:${b}`) || a.localeCompare(b));
  if (!keys.length || limit <= 0) return [];
  const date = String(seed).match(/(\d{4})-(\d{2})-(\d{2})/);
  const day = date ? Math.floor(Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3])) / 86400000) + hash(String(seed).slice(0, date.index)) : hash(String(seed));
  const start = ((day % keys.length) + keys.length) % keys.length;
  const width = Math.min(Math.max(0, limit), keys.length);
  const cycle = Math.floor(day / keys.length);
  const selected = Array.from({ length: width }, (_, index) => (start + index) % keys.length);
  const visits = new Map(selected.map((index) => {
    let partial = 0;
    for (let previous = 0; previous < start; previous++) if ((index - previous + keys.length) % keys.length < width) partial++;
    return [index, cycle * width + partial];
  }));
  return selected.map((index) => ({ key: keys[index], visits: visits.get(index) }));
}

// Give geographic regions a turn before repeating them; otherwise group by the
// recipe's own cuisine. No photo, nationality, or popularity bonus.
export function discoveryPicks(recipes, { limit = 4, seed = '' } = {}) {
  const groups = new Map();
  const seen = new Set();
  for (const recipe of recipes) {
    if (!recipe.id || seen.has(recipe.id)) continue;
    seen.add(recipe.id);
    const labels = classifications(recipe);
    const key = (labels.regions[0] || labels.cuisines[0] || 'unclassified').toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(recipe);
  }
  const schedule = discoverySchedule([...groups.keys()], {limit,seed});
  for (const group of groups.values()) group.sort((a,b)=>hash(`recipe:${a.id}`)-hash(`recipe:${b.id}`)||a.id.localeCompare(b.id));
  const picked = [];
  for (let round = 0; picked.length < Math.max(0, limit); round++) {
    let added = false;
    for (const slot of schedule) {
      const group = groups.get(slot.key);
      if (round >= group.length) continue;
      picked.push(group[(slot.visits + round) % group.length]); added = true;
      if (picked.length >= limit) break;
    }
    if (!added) break;
  }
  return picked;
}
