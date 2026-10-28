import fs from 'fs';
import path from 'path';
import { cuisineName, ingredientText } from './matching.js';

const PANTRY = new Set(['salt', 'water', 'oil', 'vegetable oil', 'olive oil', 'cooking oil', 'black pepper']);
const PROTEINS = ['shrimp', 'prawn', 'chicken', 'beef', 'pork', 'lamb', 'goat', 'turkey', 'tofu', 'fish', 'egg'];
const METHODS = ['stir-fry', 'stir fry', 'steam', 'grill', 'bake', 'roast', 'braise', 'simmer', 'fry', 'boil', 'stew'];

function words(value) {
  return ingredientText(value).split(' ').filter(Boolean);
}

function hasWord(text, word) {
  const pattern = word.endsWith('egg') ? '\\beggs?\\b' : `\\b${word.replace(' ', '\\s+')}\\b`;
  return new RegExp(pattern, 'i').test(text);
}

export function visualIdentity(recipe) {
  const cuisine = cuisineName(recipe.cuisine || '') || 'Home cooking';
  const ingredientNames = (recipe.ingredients || []).map((item) => ingredientText(item.name || item)).filter((name) => name && !PANTRY.has(name));
  const proteins = PROTEINS.filter((protein) => ingredientNames.some((name) => hasWord(name, protein === 'prawn' ? 'prawn' : protein))).map((protein) => (protein === 'prawn' ? 'shrimp' : protein));
  const uniqueProteins = [...new Set(proteins)].sort();
  const defining = [...new Set(ingredientNames)].sort();
  const steps = (recipe.steps || []).join(' ').toLowerCase();
  const methods = [...new Set(METHODS.filter((method) => steps.includes(method)).map((method) => (method === 'stir fry' ? 'stir-fry' : method)))].sort();
  const variationId = [cuisine, uniqueProteins.join('+') || 'no-protein', defining.join('|'), methods.join('+') || 'cooked'].join('::');
  const dish = String(recipe.title || 'Recipe');
  return {
    recipeId: String(recipe.id || '').trim(),
    variationId,
    dish,
    family: String(recipe.dish || dish),
    dishKey: `${ingredientText(recipe.dish || dish)}::${ingredientText(cuisine)}`,
    cuisine,
    ingredients: defining,
    proteins: uniqueProteins,
    method: methods.join('+') || 'cooked',
  };
}

function samePicture(record, identity) {
  if (!identity.variationId || record.variationId !== identity.variationId) return false;
  if (record.recipeId && record.recipeId === identity.recipeId) return true;
  return identity.ingredients.length > 0;
}

function realPhoto(record) {
  if (!record || record.status !== 'approved' || !record.url || record.source === 'generated') return false;
  if (String(record.url).includes('/food/')) return false;
  return true;
}

function sharesFood(left, right) {
  const other = new Set(right.ingredients || []);
  return (left.ingredients || []).some((name) => other.has(name));
}

function namesMatch(a, b) {
  const left = ingredientText(a);
  const right = ingredientText(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const short = left.length <= right.length ? left : right;
  const long = left.length <= right.length ? right : left;
  if (short.length < 5) return false;
  const words = long.split(' ');
  const part = short.split(' ');
  return words.some((_, index) => part.every((word, offset) => words[index + offset] === word));
}

function related(record, identity) {
  const saved = [record.dish, record.family].filter(Boolean);
  const wanted = [identity.dish, identity.family].filter(Boolean);
  return saved.some((left) => wanted.some((right) => namesMatch(left, right)));
}

const LABELS = {
  1: 'Photograph of this recipe',
  2: 'Representative photograph of this dish',
  3: 'A similar dish, not this recipe',
};

function publicView(record, level, ownId) {
  const show = level < 4 && realPhoto(record);
  return {
    id: ownId || record?.id || '',
    url: show ? record.url : '',
    source: show ? record.source : '',
    status: show ? 'approved' : 'review',
    level: show ? level : 4,
    label: show ? LABELS[level] : '',
    attribution: show ? (record.attribution || '') : '',
    note: record?.note || '',
  };
}

function readFile(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function createLibrary({ file } = {}) {
  const records = file ? readFile(file) : [];
  const jobs = new Map();

  function save() {
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(records, null, 2));
  }

  function find(identity) {
    return records.find((record) => record.status === 'approved' && record.url && samePicture(record, identity))
      || records.find((record) => record.recipeId === identity.recipeId && record.variationId === identity.variationId);
  }

  return {
    records,
    seed(recipes) {
      const counts = new Map();
      recipes.forEach((recipe) => {
        if (!recipe.image) return;
        counts.set(recipe.image, (counts.get(recipe.image) || 0) + 1);
      });
      let changed = false;
      recipes.forEach((recipe) => {
        const identity = visualIdentity(recipe);
        if (!identity.recipeId) return;
        const existing = records.find((record) => record.recipeId === identity.recipeId && record.variationId === identity.variationId);
        const shared = recipe.image && counts.get(recipe.image) > 1;
        const hidden = !existing?.url || existing.source === 'generated' || String(existing.url).includes('/food/');
        if (existing) {
          if ((hidden || existing.status !== 'approved') && recipe.image && !shared && !String(recipe.image).includes('/food/')) {
            existing.url = recipe.image;
            existing.source = 'photograph';
            existing.status = 'approved';
            existing.attribution = recipe.credit || existing.attribution || '';
            existing.note = '';
            existing.updatedAt = new Date().toISOString();
            changed = true;
          }
          return;
        }
        records.push({
          id: `img-${identity.recipeId}`,
          ...identity,
          url: recipe.image || '',
          source: recipe.image ? 'photograph' : '',
          status: recipe.image && !shared ? 'approved' : 'needs-review',
          version: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          uses: 0,
          attribution: recipe.credit || (recipe.image && String(recipe.image).includes('unsplash') ? 'Unsplash' : ''),
          note: shared ? 'This photograph is also used for a different dish, so cooks do not see it.' : '',
        });
        changed = true;
      });
      if (changed) save();
    },
    attach(recipe) {
      const identity = visualIdentity(recipe);
      let own = find(identity);
      if (!own) {
        own = {
          id: `img-${identity.recipeId || 'new'}-${records.length + 1}`,
          ...identity,
          url: '',
          source: '',
          status: 'needs-review',
          version: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          uses: 0,
          attribution: '',
          note: 'No approved photograph yet.',
        };
        records.push(own);
        save();
      }
      const exact = records.find((record) => realPhoto(record) && record.source === 'upload' && record.recipeId === identity.recipeId);
      const sameDish = records.find((record) => realPhoto(record) && ingredientText(record.cuisine) === ingredientText(identity.cuisine) && related(record, identity));
      const similar = records.find((record) => realPhoto(record) && ingredientText(record.cuisine) !== ingredientText(identity.cuisine) && related(record, identity) && sharesFood(record, identity));
      const chosen = exact ? { record: exact, level: 1 } : sameDish ? { record: sameDish, level: 2 } : similar ? { record: similar, level: 3 } : { record: own, level: 4 };
      if (chosen.level < 4) chosen.record.uses += 1;
      return publicView(chosen.record, chosen.level, own.id);
    },
    list(query = '') {
      const needle = ingredientText(query);
      return records.filter((record) => !needle || `${record.dish} ${record.cuisine} ${record.recipeId}`.toLowerCase().includes(needle));
    },
    review(id, action, url = '') {
      const record = records.find((item) => item.id === id);
      if (!record) return null;
      if (action === 'offer' || action === 'replace') {
        const next = String(url || '').trim();
        if (next.startsWith('data:image/') && next.length > 5500000) {
          record.note = 'That photo is too large.';
          return record;
        }
        if (!next.startsWith('data:image/') && !next.startsWith('https://')) return record;
        record.url = next;
        record.source = 'upload';
        record.status = 'needs-review';
        record.note = 'A cook sent a real photo. It stays hidden until it is approved.';
      } else if (action === 'approve') {
        if (url) record.url = String(url).trim();
        if (!record.url) return record;
        record.status = 'approved';
        record.note = '';
      } else if (action === 'reject') {
        record.status = 'rejected';
        record.note = 'Rejected. Cooks do not see this picture.';
      }
      record.version += 1;
      record.updatedAt = new Date().toISOString();
      save();
      return record;
    },
    async generate(id, generator) {
      if (jobs.has(id)) return jobs.get(id);
      const record = records.find((item) => item.id === id);
      if (!record) return null;
      const job = Promise.resolve()
        .then(() => generator(record))
        .then((url) => {
          record.url = String(url || '');
          record.source = 'generated';
          record.status = 'needs-review';
          record.note = 'A generated picture is not a photograph, so cooks do not see it.';
          record.version += 1;
          record.updatedAt = new Date().toISOString();
          save();
          return record;
        })
        .catch((error) => {
          record.status = 'needs-review';
          record.note = 'Image generation failed. The recipe still opens without a picture.';
          record.updatedAt = new Date().toISOString();
          save();
          record.error = error.message;
          return record;
        })
        .finally(() => jobs.delete(id));
      jobs.set(id, job);
      return job;
    },
  };
}

export function photoPrompt(recipe) {
  const ingredients = (recipe.ingredients || []).map((item) => (typeof item === 'string' ? item : [item.amount, item.unit, item.name].filter(Boolean).join(' '))).join(', ');
  const steps = (recipe.steps || []).slice(0, 4).join(' ');
  return `A genuine photograph of a home-cooked ${recipe.dish || recipe.title}. Cuisine: ${recipe.cuisine || 'home cooking'}. Ingredients that must be visible: ${ingredients}. Cooking method: ${recipe.method || 'cooked'}. How it is made: ${steps}. Soft daylight from a window, 50mm lens, natural depth of field, a normal household portion on a real plate, true colors, moisture, and small imperfections. No illustration, no plastic shine, no extra garnish, no steam clouds.`.slice(0, 1000);
}
