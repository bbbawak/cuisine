import { USDA_FOODS } from './usda-foods.js';
import { recipes } from '../backend/data.js';
import { foodGroup, sameFood } from '../src/lib/pantry.js';
import { IDENTITIES, INGREDIENT_SOURCES, INGREDIENT_TARGET } from './ingredient-identity.js';
import { WIKIDATA_INGREDIENTS } from './wikidata-ingredients.js';
import { WIKIDATA_CUISINE_FOODS } from './wikidata-cuisine-ingredients.js';

export { INGREDIENT_SOURCES, INGREDIENT_TARGET };

// A cooking ingredient, a packaged product, and a store price are three different records.
// USDA nutrition is attached only when the ingredient name is that exact USDA food.
const ALIASES = { tomatoes: 'tomato', eggs: 'egg' };

export const RETAILERS = [
  { id: 'kroger', name: 'Kroger', status: 'not_connected', note: 'Store lookup needs a registered Kroger developer key. No prices are stored.' },
  { id: 'walmart', name: 'Walmart', status: 'not_connected', note: 'The catalog feed needs an approved partner account. No prices are stored.' },
  { id: 'publix', name: 'Publix', status: 'not_connected', note: 'No public product API is connected. No prices are stored.' },
  { id: 'aldi', name: 'ALDI', status: 'not_connected', note: 'No public product API is connected. No prices are stored.' },
  { id: 'target', name: 'Target', status: 'not_connected', note: 'No public product API is connected. No prices are stored.' },
  { id: 'costco', name: 'Costco', status: 'not_connected', note: 'No public product API is connected. No prices are stored.' },
];

export function ingredientKey(name) {
  return String(name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}

function usdaRecord(row) {
  return {
    id: ingredientKey(row.name),
    name: row.name,
    aisle: foodGroup(row.name),
    usdaFdcId: row.fdcId,
    usdaDescription: row.description,
    per100g: row.per100g,
    source: 'usda',
    license: 'CC0',
    externalId: String(row.fdcId),
    note: '',
  };
}

function statedFoodName(name) {
  return String(name || '').replace(/ as food$/i, '').trim();
}

function blankIngredient(name, source, license) {
  return { id: ingredientKey(name), name, aisle: foodGroup(name), usdaFdcId: null, usdaDescription: '', per100g: null, source, license, externalId: '', note: '' };
}

export function masterIngredients(foods = USDA_FOODS, catalog = recipes) {
  const byId = new Map();
  for (const row of foods) {
    if (!row?.name || row.per100g?.calories == null || row.per100g?.protein == null) continue;
    const record = usdaRecord(row);
    if (record.id) byId.set(record.id, record);
  }
  for (const recipe of catalog) {
    for (const item of recipe.ingredients || []) {
      const name = String(item.name || '').trim();
      const alias = ALIASES[name.toLowerCase()];
      const id = ingredientKey(alias || name);
      if (!id || byId.has(id)) continue;
      byId.set(id, blankIngredient(alias ? alias[0].toUpperCase() + alias.slice(1) : name, 'cuisine-catalog', 'cuisine'));
    }
  }
  for (const identity of IDENTITIES) {
    const id = ingredientKey(identity.name);
    if (!id) continue;
    const current = byId.get(id) || blankIngredient(identity.name, 'cuisine-catalog', 'cuisine');
    current.note = identity.note || '';
    byId.set(id, current);
  }
  for (const row of WIKIDATA_INGREDIENTS) {
    const id = ingredientKey(row.name);
    if (!id || byId.has(id)) continue;
    const record = blankIngredient(row.name, 'wikidata', 'CC0');
    record.externalId = row.qid;
    byId.set(id, record);
  }
  const same = sameAliasIndex();
  for (const row of WIKIDATA_CUISINE_FOODS) {
    const name = statedFoodName(row.name);
    const key = ingredientKey(name);
    const id = same.get(key) || key;
    if (!id || byId.has(id)) continue;
    const record = blankIngredient(name, 'wikidata', 'CC0');
    record.externalId = row.qid;
    byId.set(id, record);
  }
  return [...byId.values()].sort((left, right) => left.name.localeCompare(right.name));
}

const CATALOG = masterIngredients();

function sameAliasIndex(identities = IDENTITIES) {
  const index = new Map();
  for (const identity of identities) {
    const id = ingredientKey(identity.name);
    for (const alias of identity.aliases || []) {
      if (alias.kind !== 'same') continue;
      const key = ingredientKey(alias.name);
      if (!key || key === id) continue;
      if (index.has(key) && index.get(key) !== id) index.set(key, '');
      else index.set(key, id);
    }
  }
  for (const [key, id] of index) if (!id) index.delete(key);
  return index;
}

const SAME_ALIASES = sameAliasIndex();

export function ingredientAliases(identities = IDENTITIES, wikidata = WIKIDATA_INGREDIENTS) {
  const rows = [];
  for (const identity of identities) {
    const ingredientId = ingredientKey(identity.name);
    for (const alias of identity.aliases || []) {
      const name = String(alias.name || '').trim();
      if (!ingredientId || !name) continue;
      rows.push({ ingredientId, name, kind: alias.kind === 'context' ? 'context' : 'same' });
    }
  }
  const taken = new Set(CATALOG.map((item) => item.id));
  for (const row of wikidata) {
    const ingredientId = ingredientKey(row.name);
    if (!ingredientId || !taken.has(ingredientId) || CATALOG.find((item) => item.id === ingredientId)?.source !== 'wikidata') continue;
    for (const alias of row.aliases || []) {
      const name = String(alias || '').trim();
      if (!name) continue;
      rows.push({ ingredientId, name, kind: 'recorded' });
    }
  }
  return rows;
}

export function ingredientCuisines(identities = IDENTITIES, catalog = recipes, extra = WIKIDATA_CUISINE_FOODS) {
  const same = sameAliasIndex();
  const rows = new Map();
  const add = (name, cuisine) => {
    const key = ingredientKey(statedFoodName(name));
    const ingredientId = same.get(key) || key;
    const label = String(cuisine || '').trim();
    if (!ingredientId || !label) return;
    rows.set(`${ingredientId}\n${label}`, { ingredientId, cuisine: label });
  };
  for (const identity of identities) for (const cuisine of identity.cuisines || []) add(identity.name, cuisine);
  for (const recipe of catalog) for (const item of recipe.ingredients || []) add(item.name, recipe.cuisine);
  for (const food of extra) for (const cuisine of food.cuisines || []) add(food.name, cuisine);
  return [...rows.values()];
}

export function ingredientNutrition(ingredients = CATALOG) {
  return ingredients.filter((item) => item.source === 'usda' && item.usdaFdcId && item.per100g).map((item) => ({
    ingredientId: item.id,
    source: 'usda',
    externalId: String(item.usdaFdcId),
    calories: item.per100g.calories,
    protein: item.per100g.protein,
    carbs: item.per100g.carbs,
    fat: item.per100g.fat,
  }));
}

export function matchIngredient(name, ingredients = CATALOG) {
  const plain = String(name || '').trim().toLowerCase();
  if (!plain) return null;
  const key = ingredientKey(ALIASES[plain] || plain);
  const id = SAME_ALIASES.get(key) || key;
  return ingredients.find((item) => item.id === id) || null;
}

export function regionalNames(ingredientId, identities = IDENTITIES) {
  return identities.find((identity) => ingredientKey(identity.name) === ingredientId)?.aliases.filter((alias) => alias.kind === 'same').map((alias) => alias.name) || [];
}

export function ingredientLine(record) {
  if (!record) return '';
  const names = regionalNames(record.id);
  const called = names.length ? ` Also called ${names.join(', ')}.` : '';
  if (record.source === 'usda' && record.usdaFdcId) return `${record.name} · USDA FoodData Central ${record.usdaFdcId}, per 100 g.${called} Not a store price.`;
  if (record.source === 'wikidata') return `${record.name} · Wikidata ${record.externalId}. Packaged products and store prices are kept separate.`;
  return `${record.name} · Cuisine ingredient.${called} Packaged products and store prices are kept separate.`;
}

export function productSearchWord(name) {
  const words = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((word) => word.length >= 3);
  return words.sort((left, right) => right.length - left.length)[0] || '';
}

const DIFFERENT_FOOD = new Set(['soup', 'juice', 'ravioli', 'ketchup', 'puree', 'paste', 'sauce', 'noodle', 'noodles', 'powder', 'stock', 'broth', 'cheese', 'cream', 'milk', 'butter', 'oil', 'salsa', 'jam', 'jelly', 'drink', 'soda', 'candy', 'chip', 'chips', 'cracker', 'bread', 'cake', 'cookie', 'biscuit', 'yogurt', 'seasoned', 'smoked', 'fried', 'roasted', 'marinated', 'stuffed', 'filled', 'flavored', 'flavoured', 'pie', 'pizza', 'sandwich']);

// A packaged product fulfills an ingredient only when the names are the same food in both directions.
// Tomato paste, tomato soup, and rice noodles do not fulfill the plain ingredient.
export function productFulfills(productName, ingredientName) {
  if (!sameFood(ingredientName, productName) || !sameFood(productName, ingredientName)) return false;
  const words = String(productName || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean);
  return !words.some((word) => DIFFERENT_FOOD.has(word));
}
