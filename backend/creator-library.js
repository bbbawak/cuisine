import { blockReason } from './safety.js';
import { documentedKitchenTest } from '../shared/recipe-provenance.js';
import { assessRecipe } from '../shared/recipe-quality.js';
import { readJsonStore, writeJsonStore } from './durable-store.js';
import { randomUUID } from 'node:crypto';
import fs from 'fs';

const FILLER = /^(prep the ingredients|cook until done|serve and enjoy|mix everything)[.!]?$/i;

function problem(status, error) {
  const err = new Error(error);
  err.status = status;
  return err;
}

export function emptyLibrary() {
  return { recipes: [] };
}

export function loadCreatorLibrary(file) {
  try {
    const parsed = readJsonStore(file);
    return { recipes: Array.isArray(parsed.recipes) ? parsed.recipes : [] };
  } catch {
    return emptyLibrary();
  }
}

export function saveCreatorLibrary(file, store) {
  if (writeJsonStore(file, { recipes: store.recipes })) return;
  const temporary = `${file}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify({ recipes: store.recipes }), { mode: 0o600 });
  fs.renameSync(temporary, file);
}

function same(a, b) {
  return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
}

function owner(input) {
  const personId = String(input.personId || '').trim();
  const name = String(input.name || input.ownerName || '').trim().slice(0, 40);
  if (!personId || !name) throw problem(400, 'Save a display name before adding a recipe.');
  return { personId, name };
}

function photo(value) {
  const image = String(value || '');
  if (!image) return '';
  if (!/^data:image\/(jpeg|png|webp);base64,/i.test(image)) throw problem(400, 'Use a JPEG, PNG, or WebP photo.');
  if (image.length > 180000) throw problem(400, 'That photo is too large. Use a smaller picture.');
  return image;
}

function writtenText(value, maximum, label) {
  const text = String(value || '').trim();
  if (text.length > maximum) throw problem(400, `${label} supports up to ${maximum} characters. Your draft has not been shortened.`);
  return text;
}

function recipeFrom(input, current) {
  if (input.video) throw problem(400, 'Cooking videos are not available yet. A video is not saved or turned into a recipe.');
  const title = writtenText(input.title, 80, 'Recipe title');
  if (!title) throw problem(400, 'Add a recipe title.');
  const writtenIngredients = Array.isArray(input.ingredients) ? input.ingredients : [];
  if (writtenIngredients.length > 100) throw problem(400, 'A recipe can contain up to 100 ingredients. Split larger menus into recipes.');
  const ingredients = writtenIngredients.map((item) => ({
    name: writtenText(item?.name, 200, 'Ingredient name'),
    amount: writtenText(item?.amount, 40, 'Ingredient amount'),
    unit: writtenText(item?.unit, 40, 'Ingredient unit'),
    ...(typeof item?.note === 'string' && item.note.trim() ? { note: writtenText(item.note, 200, 'Ingredient note') } : {}),
    ...(Array.isArray(item?.alternatives) && item.alternatives.length ? { alternatives: item.alternatives.map((option) => writtenText(option, 200, 'Ingredient alternative')).filter(Boolean).slice(0, 3) } : {}),
  })).filter((item) => item.name);
  if (!ingredients.length || ingredients.some((item) => !item.amount)) throw problem(400, 'Every ingredient needs an amount. Nothing is invented for you.');
  const writtenSteps = Array.isArray(input.steps) ? input.steps : [];
  if (writtenSteps.length > 100 || writtenSteps.some((step) => String(step).length > 4000)) throw problem(400, 'Use up to 100 steps, with up to 4000 characters in each step. Your draft has not been shortened.');
  const steps = writtenSteps.map((step) => String(step || '').trim()).filter(Boolean);
  if (steps.length < 1 || (steps.length === 1 && FILLER.test(steps[0]))) {
    throw problem(400, 'Write each step so it says what you do and how you know it is ready.');
  }
  const list = (key, length = 100) => {
    const values = Array.isArray(input[key]) ? input[key] : current?.[key] || [];
    if (values.length > 30 || values.some((value) => typeof value !== 'string' || value.trim().length > length)) throw problem(400, `${key}: use up to 30 text entries, each up to ${length} characters. Your draft has not been shortened.`);
    return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
  };
  const originNote = writtenText(input.originNote ?? current?.originNote, 1500, 'Cultural context');
  const originSources = list('originSources', 2000);
  if (originSources.some((url) => !/^https?:\/\/[^\s]+$/i.test(url))) throw problem(400, 'Origin sources need valid http or https links.');
  if (originNote && !originSources.length) throw problem(400, 'Add a source link for the cultural or origin note.');
  const privacy = ['private', 'followers', 'public'].includes(input.privacy) ? input.privacy : 'private';
  const aiAssisted=Boolean(current?.aiAssisted||input.aiAssisted);
  if(aiAssisted&&privacy!=='private')throw problem(403,'AI-assisted recipes stay private until editorial review is available.');
  const diet = list('diet');
  if (privacy !== 'private') for (const label of diet) {
    const key = label.toLowerCase();
    if (!['vegetarian', 'vegan', 'gluten-free'].includes(key)) continue;
    const conflict = blockReason({ ingredients }, { diets: [key] });
    if (conflict) throw problem(400, `Review the ${label} label before publishing: ${conflict} Correct the ingredients or remove the label.`);
  }
  const prepMinutes = Math.min(1440, Math.max(0, Number(input.prepMinutes) || 0));
  const cookMinutes = Math.min(1440, Math.max(0, Number(input.cookMinutes) || 0));
  const waitMinutes = Math.min(1440, Math.max(0, Number(input.waitMinutes) || 0));
  const minutes = prepMinutes || cookMinutes || waitMinutes
    ? prepMinutes + cookMinutes + waitMinutes
    : Math.min(1440, Math.max(0, Number(input.minutes) || 0));
  return {
    id: current?.id || `r-${randomUUID()}`,
    ownerId: current?.ownerId,
    ownerName: current?.ownerName,
    title,
    description: writtenText(input.description, 280, 'Description'),
    cookingNotes: writtenText(input.cookingNotes ?? current?.cookingNotes, 4000, 'Cooking notes'),
    cuisine: writtenText(input.cuisine, 100, 'Cuisine'),
    cuisines: list('cuisines'), countries: list('countries'), regions: list('regions'), traditions: list('traditions'), cookingStyles: list('cookingStyles'), aliases: list('aliases'), equipment: list('equipment'),
    diet, meals: list('meals').filter((meal) => ['breakfast', 'lunch', 'dinner'].includes(meal)),
    difficulty: ['Easy', 'Medium', 'Hard'].includes(input.difficulty) ? input.difficulty : current?.difficulty || '',
    originNote, originSources, aiAssisted, substitutions:list('substitutions',600), safetyNotes:list('safetyNotes',600),
    sourceRecipeId: current?.sourceRecipeId || writtenText(input.sourceRecipeId, 200, 'Source recipe'),
    sourceRecipeTitle: current?.sourceRecipeTitle || writtenText(input.sourceRecipeTitle, 80, 'Source title'),
    sourceRecipeAuthor: current?.sourceRecipeAuthor || writtenText(input.sourceRecipeAuthor, 100, 'Source cook'),
    sourceRestricted: Boolean(current?.sourceRestricted ?? input.sourceRestricted),
    source: 'community',
    chefVerified: current?.chefVerified === true,
    kitchenTest: documentedKitchenTest(current?.kitchenTest, current?.revision) ? current.kitchenTest : undefined,
    minutes,
    prepMinutes,
    cookMinutes,
    waitMinutes,
    ...(waitMinutes && typeof input.waitNote === 'string' && input.waitNote.trim() ? { waitNote: input.waitNote.trim().slice(0, 200) } : {}),
    servings: Math.min(24, Math.max(1, Number(input.servings) || 4)),
    ingredients,
    steps,
    privacy,
    likes: Array.isArray(current?.likes) ? current.likes.filter((id) => typeof id === 'string').slice(0, 500) : [],
    image: input.image === undefined && current ? current.image || '' : photo(input.image),
    createdAt: current?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    revision: (Number(current?.revision)||0)+1,
  };
}

function canSee(recipe, viewer, follows) {
  if (viewer && recipe.ownerId === viewer.personId) return true;
  if (recipe.privacy === 'public') return true;
  if (recipe.privacy === 'followers' && viewer && follows(recipe.ownerName, viewer.name)) return true;
  return false;
}

export function saveOwnedRecipe(store, input) {
  const who = owner(input);
  const existing = input.id ? store.recipes.find((item) => item.id === String(input.id)) : null;
  if (existing && existing.ownerId !== who.personId) throw problem(403, 'Only the cook who saved this recipe can change it.');
  if(existing&&input.expectedRevision!==undefined&&Number(input.expectedRevision)!==(Number(existing.revision)||0))throw problem(409,'This recipe changed since you opened it. Your draft is kept; reload the saved recipe before replacing it.');
  if(existing&&input.expectedUpdatedAt&&input.expectedUpdatedAt!==existing.updatedAt)throw problem(409,'This recipe changed since you opened it. Your draft is kept; reload the saved recipe before replacing it.');
  const next = recipeFrom(input, existing);
  next.ownerId = who.personId;
  next.ownerName = who.name;
  next.quality = assessRecipe(next);
  if (next.privacy !== 'private' && next.quality.status === 'blocked') {
    const reasons = next.quality.findings.filter((finding) => finding.severity === 'critical').map((finding) => finding.message).join(' ');
    throw problem(400, `This recipe is not ready to publish. ${reasons} Nothing was saved.`);
  }
  if (existing) Object.assign(existing, next);
  else store.recipes.unshift(next);
  return next;
}

export function likeVisibleRecipe(store, id, viewer, follows) {
  const personId = String(viewer?.personId || '').trim();
  if (!personId) throw problem(400, 'Save a display name before liking a recipe.');
  const recipe = readVisibleRecipe(store, id, viewer, follows);
  const likes = new Set(Array.isArray(recipe.likes) ? recipe.likes : []);
  if (likes.has(personId)) likes.delete(personId);
  else likes.add(personId);
  recipe.likes = [...likes];
  return { likes: recipe.likes.length, liked: recipe.likes.includes(personId) };
}

export function removeOwnedRecipe(store, id, personId) {
  const recipe = store.recipes.find((item) => item.id === String(id));
  if (!recipe || recipe.ownerId !== String(personId || '')) throw problem(404, 'That recipe is not in your library.');
  store.recipes = store.recipes.filter((item) => item.id !== recipe.id);
  return { removed: recipe.id };
}

export function visibleRecipes(store, viewer, follows) {
  return store.recipes.filter((recipe) => canSee(recipe, viewer, follows));
}

export function readVisibleRecipe(store, id, viewer, follows) {
  const recipe = store.recipes.find((item) => item.id === String(id));
  if (!recipe || !canSee(recipe, viewer, follows)) throw problem(404, 'That recipe is private.');
  return recipe;
}
