// Turns a saved kitchen fact into the next concrete result.
// A price, a timer, or a pantry write is described only from the record passed in.

import { sameFood } from './pantry-match.js';

const COUNTS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

export function countWord(token) {
  const key = String(token || '').toLowerCase();
  if (COUNTS[key]) return COUNTS[key];
  const value = Number(key);
  return Number.isFinite(value) ? value : 0;
}

export function partyPlan(message) {
  const text = String(message || '').toLowerCase();
  const named = text.match(/\bfor\s+(one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\b/);
  if (named) return { servings: countWord(named[1]), hostAssumed: false };
  const friends = text.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\s+(?:friends|guests)\b/);
  if (!friends) return { servings: 0, hostAssumed: false };
  const count = countWord(friends[1]);
  if (/\b(?:not eating|without me)\b/.test(text)) return { servings: count, hostAssumed: false };
  if (/\b(?:plus me|and me|including me)\b/.test(text)) return { servings: count + 1, hostAssumed: false };
  return { servings: count + 1, hostAssumed: true };
}

export function partySize(message) {
  return partyPlan(message).servings;
}

export function statedFoods(message) {
  const hits = [];
  const pattern = /\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+([a-z][a-z]{2,24})/gi;
  for (const match of String(message || '').matchAll(pattern)) {
    const count = countWord(match[1]);
    if (count > 0) hits.push({ count, word: match[1].toLowerCase(), food: match[2].toLowerCase() });
  }
  return hits;
}

export function followingStep(steps, current) {
  const list = (Array.isArray(steps) ? steps : []).map((step) => (typeof step === 'string' ? step : step?.text || '')).map((step) => step.trim()).filter(Boolean);
  const needle = String(current || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  let index = list.findIndex((step) => {
    const hay = step.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const clip = needle.slice(0, 48);
    return clip.length > 8 && (hay.includes(clip) || needle.includes(hay.slice(0, 48)));
  });
  if (index < 0 && /\b(?:chop|dice|mince|cut)\b/.test(needle)) {
    index = list.findIndex((step) => /\b(?:chop|dice|mince)\b/i.test(step));
  }
  if (index < 0) return null;
  const next = list[index + 1] || '';
  return { completed: list[index], next, stepNumber: index + 2, total: list.length, finished: !next };
}

export function clock(seconds) {
  const left = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(left / 60);
  return `${minutes}:${String(left % 60).padStart(2, '0')}`;
}

export function pickDinners(recipes, { count = 5, busyDay = '' } = {}) {
  const unique = [];
  for (const recipe of recipes || []) {
    if (!recipe?.id || !recipe.title || unique.some((item) => item.id === recipe.id)) continue;
    unique.push(recipe);
  }
  const timed = unique.filter((recipe) => Number(recipe.minutes) > 0).slice().sort((a, b) => Number(a.minutes) - Number(b.minutes));
  const withinHalfHour = timed.filter((recipe) => Number(recipe.minutes) <= 30);
  const quick = withinHalfHour.length ? withinHalfHour : timed.slice(0, 1);
  const chosen = [];
  if (busyDay && quick[0]) chosen.push({ day: busyDay, recipe: quick[0], quicker: Number(quick[0].minutes) <= 30 });
  for (const recipe of [...quick.slice(chosen.length ? 1 : 0), ...unique]) {
    if (chosen.length >= count) break;
    if (chosen.some((item) => item.recipe.id === recipe.id)) continue;
    chosen.push({ day: '', recipe, quicker: false });
  }
  return chosen.slice(0, count);
}

export function indoorPlates(recipes, count = 3) {
  return (recipes || []).filter((recipe) => recipe?.title && !/\b(?:grill|barbecue|bbq|outdoor|backyard|smoker)\b/i.test(`${recipe.title} ${(recipe.steps || []).join(' ')}`)).slice(0, count);
}

export function withoutFoods(list, excluded = []) {
  const skip = (excluded || []).map((name) => String(name || '').toLowerCase()).filter(Boolean);
  const buy = (list?.buy || []).filter((item) => !skip.some((name) => sameFood(name, item.name) || String(item.name || '').toLowerCase().includes(name)));
  const leftOut = [
    ...(list?.excluded || []).map((item) => item.name),
    ...(list?.buy || []).filter((item) => !buy.includes(item)).map((item) => item.name),
  ];
  return { buy, leftOut: [...new Set(leftOut.filter(Boolean))] };
}

export function listSpeech(list, excluded = []) {
  const split = withoutFoods(list, excluded);
  const buy = split.buy.map((item) => item.line || item.name).filter(Boolean);
  const have = split.leftOut;
  return `To buy: ${buy.join(', ') || 'nothing else from the card'}. Left out or already on hand: ${have.join(', ') || 'none'}.`;
}
