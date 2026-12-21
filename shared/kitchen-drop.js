import { groceryStore } from '../src/lib/pantry.js';
import { normalizeSearch, searchSuggestions } from './search-suggestions.js';

export function storageFor(name) {
  const text = String(name || '').trim();
  if (/\bfrozen\b/i.test(text)) return 'freezer';
  if (/^(?:cherry |grape |roma |plum )?tomato(?:es)?$/i.test(text)) return 'fridge';
  if (/\bcoriander\b/i.test(text) && /\bleaves\b/i.test(text)) return 'fridge';
  const place = groceryStore(text);
  return place === 'fridge' || place === 'freezer' || place === 'pantry' ? place : 'pantry';
}

function nearIngredient(query, label) {
  const asked = normalizeSearch(query);
  const name = normalizeSearch(label);
  if (!asked || !name) return false;
  if (name === asked || name.startsWith(asked) || name.split(' ').some((word) => word.startsWith(asked))) return true;
  const stem = asked.slice(0, 3);
  return asked.length >= 4 && name.split(' ').some((word) => word.startsWith(stem));
}

export function ingredientChoices(query, recipes = [], limit = 6) {
  const asked = normalizeSearch(query);
  if (asked.length < 1) return [];
  const ranked = searchSuggestions(query, recipes, 120, 120).filter((item) => item.kind === 'ingredient' && nearIngredient(query, item.label));
  const seen = new Set();
  const choices = [];
  for (const item of ranked) {
    const key = normalizeSearch(item.label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    choices.push({ name: item.label, location: storageFor(item.label) });
    if (choices.length >= limit) break;
  }
  return choices;
}

export function placeIngredient(items, input, now = new Date().toISOString()) {
  const name = String(input?.name || '').trim().replace(/\s+/g, ' ');
  const key = normalizeSearch(name);
  if (!key) return { items, status: 'empty', item: null };
  const location = ['fridge', 'freezer', 'pantry'].includes(input.location) ? input.location : storageFor(name);
  const existing = (items || []).find((item) => normalizeSearch(item.name) === key && (item.location || 'pantry') === location);
  if (existing) return { items, status: 'already', item: existing };
  const item = {
    id: String(input.id || `pan-${Date.now()}`),
    name,
    amount: '',
    unit: '',
    location,
    uncertain: true,
    source: 'tap',
    updatedAt: now,
  };
  return { items: [item, ...items], status: 'added', item };
}
