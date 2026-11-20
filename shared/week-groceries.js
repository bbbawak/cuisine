import { foodKey } from './pantry-match.js';

function openRows(rows) {
  const result = new Map();
  for (const row of rows) {
    if (row.done) continue;
    const key = row.source === 'plan' && row.amount === row.planned
      ? JSON.stringify(['plan', foodKey(row.name), row.ingredientUnit || ''])
      : JSON.stringify(['manual', row.id]);
    result.set(key, { name: row.name, amount: row.amount });
  }
  return result;
}

export function weekGroceryChanges(before, after) {
  const current = openRows(before);
  const next = openRows(after);
  const add = [], remove = [], adjust = [];
  for (const [key, item] of next) {
    const prior = current.get(key);
    if (!prior) add.push(item);
    else if (prior.amount !== item.amount) adjust.push({ ...item, before: prior.amount });
  }
  for (const [key, item] of current) if (!next.has(key)) remove.push(item);
  return { add, remove, adjust };
}
