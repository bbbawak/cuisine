import fs from 'fs';

const FILLER = /^(prep the ingredients|cook until done|serve and enjoy|mix everything)/i;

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
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { recipes: Array.isArray(parsed.recipes) ? parsed.recipes : [] };
  } catch {
    return emptyLibrary();
  }
}

export function saveCreatorLibrary(file, store) {
  fs.writeFileSync(file, JSON.stringify({ recipes: store.recipes.slice(0, 80) }));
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

function recipeFrom(input, current) {
  if (input.video) throw problem(400, 'Cooking videos are not available yet. A video is not saved or turned into a recipe.');
  const title = String(input.title || '').trim().slice(0, 80);
  if (!title) throw problem(400, 'Add a recipe title.');
  const ingredients = (Array.isArray(input.ingredients) ? input.ingredients : []).slice(0, 24).map((item) => ({
    name: String(item?.name || '').trim().slice(0, 40),
    amount: String(item?.amount || '').trim().slice(0, 12),
    unit: String(item?.unit || '').trim().slice(0, 16),
  })).filter((item) => item.name);
  if (!ingredients.length || ingredients.some((item) => !item.amount)) throw problem(400, 'Every ingredient needs an amount. Nothing is invented for you.');
  const steps = (Array.isArray(input.steps) ? input.steps : []).map((step) => String(step || '').trim().slice(0, 400)).filter(Boolean).slice(0, 12);
  if (steps.length < 1 || steps.some((step) => step.length < 20 || FILLER.test(step))) {
    throw problem(400, 'Write each step so it says what you do and how you know it is ready.');
  }
  const privacy = ['private', 'followers', 'public'].includes(input.privacy) ? input.privacy : 'private';
  return {
    id: current?.id || `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ownerId: current?.ownerId,
    ownerName: current?.ownerName,
    title,
    description: String(input.description || '').trim().slice(0, 280),
    cuisine: String(input.cuisine || '').trim().slice(0, 40),
    minutes: Math.min(240, Math.max(0, Number(input.minutes) || 0)),
    servings: Math.min(24, Math.max(1, Number(input.servings) || 4)),
    ingredients,
    steps,
    privacy,
    image: input.image === undefined && current ? current.image || '' : photo(input.image),
    createdAt: current?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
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
  const next = recipeFrom(input, existing);
  next.ownerId = who.personId;
  next.ownerName = who.name;
  if (existing) Object.assign(existing, next);
  else store.recipes.unshift(next);
  store.recipes = store.recipes.slice(0, 80);
  return next;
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
