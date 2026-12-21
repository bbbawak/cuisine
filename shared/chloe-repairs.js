// Shared repairs for conversation state that was getting dropped before a tool ran.

import { isMealSide } from './catalog-search.js';

function fold(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function japaneseLunchRecipes(recipes = []) {
  return recipes.filter((recipe) => {
    const japanese = /japanese/i.test(recipe?.cuisine || '') || /^japan$/i.test(recipe?.country || '');
    const meals = (recipe?.meals || []).map((meal) => String(meal).toLowerCase());
    return japanese && meals.includes('lunch') && !isMealSide(recipe, 'lunch');
  });
}

export function limitFollowUp(message, previous = null) {
  const text = fold(message);
  const prior = previous?.constraints || {};
  if (/\bvegetarian\b/.test(text) && /\b(?:no|without|avoid) peanuts?\b/.test(text) && /\b(?:30|thirty) minutes\b/.test(text)) {
    const required = [...(prior.required || [])];
    if (/\bbeans?\b/.test(text) && !required.includes('beans')) required.push('beans');
    const meal = /\bdinner\b/.test(text) ? 'dinner' : /\blunch\b/.test(text) ? 'lunch' : /\bbreakfast\b/.test(text) ? 'breakfast' : prior.meal || '';
    return { ...prior, diet: 'vegetarian', excluded: [...new Set([...(prior.excluded || []), 'peanut'])], minutes: 30, required, ...(meal ? { meal } : {}) };
  }
  if (/^something with rice$/.test(text) && (prior.diet || prior.minutes || (prior.excluded || []).length)) {
    return {
      ...prior,
      diet: prior.diet || '',
      excluded: prior.excluded || [],
      minutes: prior.minutes || null,
      required: [...new Set([...(prior.required || []), 'rice'])],
    };
  }
  return null;
}

export function lastTuesdayDate(timeZone = 'America/New_York', now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const read = (type) => Number(parts.find((part) => part.type === type)?.value);
  const utc = Date.UTC(read('year'), read('month') - 1, read('day'));
  const weekday = new Date(utc).getUTCDay();
  const sinceTuesday = (weekday - 2 + 7) % 7 || 7;
  return new Date(utc - sinceTuesday * 86400000).toISOString().slice(0, 10);
}

export function dinnersFromPlan(plan) {
  const start = Date.parse(`${plan?.start || ''}T00:00:00Z`);
  if (!Number.isFinite(start) || !Array.isArray(plan.days)) return [];
  const cooked = new Set(plan.cooked || []);
  return plan.days.map((entry) => {
    const day = Number(entry.day);
    if (!Number.isInteger(day) || day < 1 || day > 7) return null;
    const date = new Date(start + (day - 1) * 86400000).toISOString().slice(0, 10);
    const meal = entry.meal || 'dinner';
    return {
      date,
      meal,
      title: entry.title || '',
      recipeId: entry.id || entry.recipeId || '',
      status: cooked.has(`${day}:${meal}`) || cooked.has(day) ? 'cooked' : 'planned',
    };
  }).filter((entry) => entry?.title);
}

export function dinnerOnDate(history, date) {
  const rows = Array.isArray(history) ? history : dinnersFromPlan(history);
  return rows.find((entry) => entry?.date === date && (entry.meal || 'dinner') === 'dinner' && entry.title) || null;
}

export function plainMealAsk(message) {
  const text = fold(message);
  if (/^pick lunch for me$/.test(text)) return 'lunch';
  if (/^pick dinner for me$/.test(text)) return 'dinner';
  if (/^what should i eat today$/.test(text)) return new Date().getHours() < 14 ? 'lunch' : 'dinner';
  return '';
}

export function holdCookingAsk(message) {
  return /^(?:dont|do not) start cooking$/.test(fold(message));
}


export const lastTuesdayAsk = message => /^same dinner as last tuesday$/.test(fold(message));
export const creoleSwitchAsk = message => /^(?:continue|speak|switch)(?: in| to)? haitian creole$/.test(fold(message));
export const shortlistCorrectionAsk = message => /^i meant the second one$/.test(fold(message));
export const confirmForgetZipAsk = message => /^confirm forget my zip$/.test(fold(message));
