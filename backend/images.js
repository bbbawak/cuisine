import { readJsonStore, writeJsonStore } from './durable-store.js';
import { isStoredPhoto } from './photo-storage.js';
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
  const url = String(record.url);
  if (url.includes('/food/') || url.includes('unsplash.com') || url.includes('images.openai.com')) return false;
  return true;
}

// A generated image is shown only after it is stored on this site or in this project's own photo
// bucket, and labeled as generated.
function ownedGenerated(record) {
  return Boolean(record && record.status === 'approved' && record.source === 'generated' && (String(record.url).startsWith('/photos/') || isStoredPhoto(String(record.url))));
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
const GENERATED_LABEL = 'AI-generated image. Not a photograph of this dish.';

function publicView(record, level, ownId) {
  const generated = ownedGenerated(record);
  // Level 3 is “similar dish, not this recipe” — never publish that URL as the dish photograph.
  const show = generated || (level < 3 && realPhoto(record));
  return {
    id: ownId || record?.id || '',
    url: show ? record.url : '',
    source: show ? record.source : '',
    status: show ? 'approved' : 'review',
    level: show ? (generated ? 2 : level) : Math.max(level, 3),
    label: generated ? `${record.dish ? `${record.dish}. ` : ''}${GENERATED_LABEL}` : (show ? LABELS[level] : ''),
    attribution: show ? (record.attribution || '') : '',
    note: record?.note || '',
    model: show ? (record.model || '') : '',
  };
}

function readFile(file) {
  try {
    const parsed = readJsonStore(file);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Short, stable suffix from a variation id, so two versions of one recipe never share a photo id.
function shortHash(text) {
  let hash = 0;
  for (const char of String(text || '')) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash.toString(36).slice(0, 6);
}

export function createLibrary({ file } = {}) {
  const records = file ? readFile(file) : [];
  const jobs = new Map();

  function uniqueId(base, variationId) {
    if (!records.some((record) => record.id === base)) return base;
    let candidate = `${base}-${shortHash(variationId)}`;
    for (let n = 2; records.some((record) => record.id === candidate); n += 1) candidate = `${base}-${shortHash(variationId)}-${n}`;
    return candidate;
  }

  // Earlier versions gave every variation of a recipe the same id. Keep every record, but renumber
  // the later copies so each photo can be reviewed and shown on its own.
  const seenIds = new Set();
  let renamed = false;
  records.forEach((record) => {
    if (seenIds.has(record.id)) {
      const base = record.id;
      record.id = `${base}-${shortHash(record.variationId)}`;
      for (let n = 2; seenIds.has(record.id); n += 1) record.id = `${base}-${shortHash(record.variationId)}-${n}`;
      renamed = true;
    }
    seenIds.add(record.id);
  });

  function save() {
    if (file && writeJsonStore(file, records)) return;
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(records, null, 2));
  }

  if (renamed) save();

  function find(identity, candidates = records) {
    return candidates.find((record) => record.status === 'approved' && record.url && samePicture(record, identity))
      || candidates.find((record) => record.recipeId === identity.recipeId && record.variationId === identity.variationId);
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
        const licensed = recipe.imageSource !== 'generated' && recipe.image && String(recipe.image).startsWith('/photos/') && !String(recipe.image).includes('/food/');
        const generatedFile = recipe.imageSource === 'generated' && String(recipe.image || '').startsWith('/photos/');
        // An outside stock photo is never shown for a specific dish, so the recipe's own picture on
        // this site replaces it; otherwise the dish would have no image at all.
        const ownFile = String(recipe.image || '').startsWith('/photos/');
        const hidden = !existing?.url || existing.source === 'generated' || String(existing.url).includes('/food/') || (ownFile && /^https?:/i.test(String(existing.url)));
        if (existing) {
          if (generatedFile && existing.source !== 'generated') {
            existing.url = recipe.image;
            existing.source = 'generated';
            existing.status = 'approved';
            existing.model = recipe.imageModel || '';
            existing.attribution = `Generated with ${existing.model || 'an image model'}`;
            existing.note = GENERATED_LABEL;
            existing.updatedAt = new Date().toISOString();
            changed = true;
            return;
          }
          if (existing.source === 'generated' && String(existing.url).startsWith('/photos/') && !licensed) {
            if (generatedFile && recipe.image && !shared && existing.url !== recipe.image) {
              existing.url = recipe.image;
              existing.updatedAt = new Date().toISOString();
              changed = true;
            }
            return;
          }
          if (recipe.credit && existing.attribution !== recipe.credit) {
            existing.attribution = recipe.credit;
            existing.updatedAt = new Date().toISOString();
            changed = true;
          }
          if ((hidden || existing.status !== 'approved') && recipe.image && !shared && !String(recipe.image).includes('/food/')) {
            existing.url = recipe.image;
            existing.source = generatedFile ? 'generated' : 'photograph';
            existing.status = 'approved';
            existing.model = generatedFile ? (recipe.imageModel || existing.model || '') : '';
            existing.attribution = generatedFile ? `Generated with ${existing.model || 'an image model'}` : (recipe.credit || existing.attribution || '');
            existing.note = generatedFile ? GENERATED_LABEL : '';
            existing.updatedAt = new Date().toISOString();
            changed = true;
          }
          return;
        }
        records.push({
          id: uniqueId(`img-${identity.recipeId}`, identity.variationId),
          ...identity,
          url: recipe.image || '',
          source: generatedFile ? 'generated' : (recipe.image ? 'photograph' : ''),
          status: recipe.image && !shared ? 'approved' : 'needs-review',
          version: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          uses: 0,
          model: generatedFile ? (recipe.imageModel || '') : '',
          attribution: generatedFile ? `Generated with ${recipe.imageModel || 'an image model'}` : (recipe.credit || (recipe.image && String(recipe.image).includes('unsplash') ? 'Unsplash' : '')),
          note: generatedFile ? GENERATED_LABEL : (shared ? 'This photograph is also used for a different dish, so cooks do not see it.' : ''),
        });
        changed = true;
      });
      if (changed) save();
    },
    attach(recipe, { persist = true } = {}) {
      const identity = visualIdentity(recipe);
      const candidates = persist ? records : records.map(record => record.recipeId === identity.recipeId ? { ...record } : record);
      const persistChange = persist ? save : () => {};
      let own = find(identity, candidates);
      const plate = String(recipe.image || '');
      const localPlate = plate.startsWith('/photos/') && !plate.includes('/food/');
      const plateSource = recipe.imageSource === 'photograph' ? 'photograph' : 'generated';
      const replaceGenerated = own && localPlate && own.source !== 'upload' && own.source !== 'photograph' && own.recipeId === identity.recipeId && own.url !== plate;
      if (own && localPlate && (replaceGenerated || !own.url || own.status !== 'approved')) {
        own.url = plate;
        own.source = plateSource;
        own.status = 'approved';
        own.note = plateSource === 'generated' ? GENERATED_LABEL : own.note;
        own.updatedAt = new Date().toISOString();
        persistChange();
      }
      if (!own) {
        own = {
          id: persist ? `img-${identity.recipeId || 'new'}-${candidates.length + 1}` : '',
          ...identity,
          url: localPlate ? plate : '',
          source: localPlate ? plateSource : '',
          status: localPlate ? 'approved' : 'needs-review',
          version: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          uses: 0,
          attribution: '',
          note: localPlate ? (plateSource === 'generated' ? GENERATED_LABEL : '') : 'No approved photograph yet.',
        };
        candidates.push(own);
        persistChange();
      }
      // A recipe that now has its own plate replaces an older remote stock photo of that same dish.
      if (recipe.imageSource === 'generated' && localPlate) {
        for (const record of candidates) {
          if (record.recipeId !== identity.recipeId || record.source === 'upload') continue;
          if (!/^https?:/i.test(String(record.url || ''))) continue;
          record.url = plate;
          record.source = 'generated';
          record.status = 'approved';
          record.model = recipe.imageModel || record.model || '';
          record.attribution = `Generated with ${record.model || 'an image model'}`;
          record.note = GENERATED_LABEL;
          record.updatedAt = new Date().toISOString();
          persistChange();
        }
      }
      const exact = candidates.find((record) => realPhoto(record) && record.source === 'upload' && record.recipeId === identity.recipeId);
      const ownPhoto = candidates.find((record) => realPhoto(record) && record.recipeId === identity.recipeId);
      const sameDish = candidates.find((record) => realPhoto(record) && ingredientText(record.cuisine) === ingredientText(identity.cuisine)
        && related(record, identity) && sharesFood(record, identity) && record.method === identity.method
        && (record.proteins || []).join('+') === identity.proteins.join('+'));
      const similar = candidates.find((record) => realPhoto(record) && ingredientText(record.cuisine) !== ingredientText(identity.cuisine) && related(record, identity) && sharesFood(record, identity));
      const generatedRecord = candidates.find((record) => ownedGenerated(record) && record.recipeId === identity.recipeId);
      // The recipe's current plate replaces an older generated file for that same dish.
      if (generatedRecord && recipe.imageSource === 'generated' && localPlate && generatedRecord.url !== plate) {
        generatedRecord.url = plate;
        generatedRecord.model = recipe.imageModel || generatedRecord.model || '';
        generatedRecord.attribution = `Generated with ${generatedRecord.model || 'an image model'}`;
        generatedRecord.note = GENERATED_LABEL;
        generatedRecord.updatedAt = new Date().toISOString();
        persistChange();
      }
      const generated = generatedRecord ? { record: generatedRecord, level: 2 } : null;
      const chosen = exact ? { record: exact, level: 1 } : ownPhoto || sameDish ? { record: ownPhoto || sameDish, level: 2 } : generated || (similar ? { record: similar, level: 3 } : { record: own, level: 4 });
      if (persist && chosen.level < 4) chosen.record.uses += 1;
      const view = publicView(chosen.record, chosen.level, own.id);
      return persist || own.id ? view : { ...view, id: '' };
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
    acceptGenerated(id, url, model) {
      const record = records.find((item) => item.id === id);
      const next = String(url || '');
      if (!record || !(next.startsWith('/photos/') || isStoredPhoto(next))) return null;
      record.url = next;
      record.source = 'generated';
      record.status = 'approved';
      record.model = String(model || '');
      record.attribution = record.model ? `Generated with ${record.model}` : 'AI-generated';
      record.note = GENERATED_LABEL;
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
  const brief = JSON.stringify({ title:recipe.title, dish:recipe.dish, cuisine:recipe.cuisine, variant:recipe.variant, servings:recipe.servings, ingredients:(recipe.ingredients||[]).map(item=>typeof item==='string'?item:{name:item.name,amount:item.amount,unit:item.unit,preparation:item.note||''}), method:recipe.steps||[], optionalAccompaniments:recipe.accompaniments||[] });
  if(brief.length>26000)throw new Error('The full recipe exceeds the image brief limit. Review it before generating; no ingredients or steps were silently removed.');
  return `Make one sharp food photograph of the FINISHED dish, with the detail and natural color of a careful kitchen photograph. Infer the finished food from every measured ingredient and every cooking step, not from the name alone. Soft window light from the side, shallow focus on the food, real sauce sheen, grain, char, and crumb. A simple ceramic plate or bowl on linen. Close, generous serving. Show only foods that are in the finished dish. Salt, flour, broth, and raw ingredients do not need to appear on their own. Do not add a side, a garnish, a drink, or a utensil unless the recipe lists it. No text, watermark, logo, border, collage, plastic skin, or illustration look. Recipe: ${brief}`;
}
