import { recipeModelOptions } from './openai-models.js';
import { acceptanceErrors, PROMPT_VERSION, RECIPE_JSON_SCHEMA, RECIPE_SYSTEM_PROMPT, SCHEMA_VERSION } from '../shared/recipe-schema.js';
import { exactDishes, foldIdentity, generatedTitleFits, recipeMatchKind } from '../shared/dish-identity.js';
import { parseQuantity } from '../shared/pantry-match.js';
import { stepMinutes } from './timing.js';

const MATCH = new Set(['exact', 'alias', 'variant', 'regional']);

// The model sometimes writes an ingredient id in parentheses. A cook should see the food, not the id.
function cookStep(text) {
  return String(text || '').replace(/\s*\(([a-z][a-z0-9_]*)\)/g, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.;])/g, '$1').trim();
}

function failure(message, category = 'validation', clarifications = []) {
  return Object.assign(new Error(message), { status: 422, category, clarifications });
}

// The model sometimes titles a known dish by a gloss. If the draft itself names that dish,
// and the title is not some other known dish, the saved title is the dish the cook asked for.
function keepRequestedDishName(recipe, raw, request) {
  const known = exactDishes(request.query)[0];
  if (!known || !request.canonicalDishId || raw.canonicalDishId !== request.canonicalDishId) return;
  if (generatedTitleFits(request.query, recipe.title)) return;
  const labels = [known.name, ...(known.aliases || [])].map((name) => foldIdentity(name)).filter(Boolean);
  const title = foldIdentity(recipe.title);
  // A title that already names the dish failed for another reason, such as a different cooking method.
  if (labels.some((name) => name && title.includes(name))) return;
  const blob = foldIdentity([recipe.description, ...(raw.ingredients || []).map((item) => item?.name)].join(' '));
  const named = labels.some((name) => name && blob.includes(name));
  const other = exactDishes(recipe.title).some((item) => foldIdentity(item.name) !== foldIdentity(known.name));
  if (!named || other) return;
  recipe.title = known.name;
  raw.title = known.name;
}

export function validateStructuredRecipe(raw, request) {
  if (!raw || typeof raw !== 'object') throw failure('The recipe response was empty.');
  if (raw.status === 'needs_clarification') {
    const choices = (Array.isArray(raw.clarifications) ? raw.clarifications : [])
      .filter((choice) => typeof choice?.name === 'string' && choice.name.trim())
      .slice(0, 6)
      .map((choice) => ({ name: choice.name.slice(0, 120), label: choice.name.slice(0, 120), query: choice.name.slice(0, 120) }));
    throw failure('Choose a version of this dish.', 'clarification', choices);
  }
  if (raw.status === 'insufficient_evidence') throw failure('There is not enough reliable information to prepare this recipe.', 'evidence');
  if (raw.status !== 'ready' || !Array.isArray(raw.ingredients) || !Array.isArray(raw.steps)
    || !Array.isArray(raw.sourceIds) || !Array.isArray(raw.equipment)) throw failure('The recipe response is incomplete.');

  const recipe = { ...raw, minutes: raw.totalMinutes, cuisine: raw.region };
  keepRequestedDishName(recipe, raw, request);
  const allowedSources = new Set(request.sourceIds || []);
  const errors = acceptanceErrors(recipe, request);
  const used = new Set();
  for (const [index, step] of raw.steps.entries()) {
    if (!step || step.number !== index + 1 || !Array.isArray(step.ingredientIds)
      || !Number.isInteger(step.minutes) || step.minutes < 0
      || typeof step.text !== 'string' || typeof step.heat !== 'string'
      || typeof step.doneness !== 'string') {
      errors.push('Each step needs a consecutive number, method, heat, doneness cue and nonnegative duration.');
      continue;
    }
    step.ingredientIds.forEach((id) => used.add(id));
  }
  if (raw.ingredients.some((item) => !item?.id || !(parseQuantity(item.amount) > 0) || typeof item.unit !== 'string'
    || (!item.optional && !used.has(item.id)))) errors.push('Every required ingredient needs a positive quantity and a step reference.');
  if (!raw.equipment.some((item) => typeof item === 'string' && item.trim())) errors.push('Equipment is missing.');
  if (!Number.isInteger(raw.totalMinutes) || raw.totalMinutes <= 0) errors.push('Total elapsed time must be positive.');
  if (raw.sourceIds.some((id) => !allowedSources.has(id))) errors.push('A source was not supplied by the application.');
  if (request.region && foldIdentity(raw.region) !== foldIdentity(request.region)) errors.push('The requested region was changed.');
  if (request.canonicalDishId && raw.canonicalDishId !== request.canonicalDishId) errors.push('The canonical dish ID was changed.');
  const kind = recipeMatchKind(request.query, recipe);
  if (!MATCH.has(kind) && !generatedTitleFits(request.query, recipe.title)) errors.push(`The draft does not match the requested dish. It was titled "${recipe.title}".`);
  if (errors.length) {
    const failed = failure([...new Set(errors)].join(' '));
    failed.draftTitle = recipe.title;
    throw failed;
  }

  return {
    ...recipe,
    waitMinutes: raw.restMinutes,
    ingredients: raw.ingredients.map((item) => ({ ...item, note: item.preparation })),
    steps: raw.steps.map((step) => {
      const text = cookStep(step.text);
      return step.minutes > 0 && !stepMinutes(text) ? `${text} (About ${step.minutes} minutes.)` : text;
    }),
    structuredSteps: raw.steps.map((step) => ({ ...step, text: cookStep(step.text) })),
    source: 'generated',
    privacy: 'public',
    aiAssisted: true,
    provenance: 'ai-generated',
    verificationStatus: 'not-kitchen-tested',
    promptVersion: PROMPT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    image: '',
    imageStatus: 'pending',
    imageProvenance: '',
  };
}

export async function askStructuredRecipe(client, request, { timeoutMs, repair = '' }) {
  const result = await client.chat.completions.create({
    ...recipeModelOptions(6000),
    response_format: { type: 'json_schema', json_schema: { name: 'cuisine_recipe', strict: true, schema: RECIPE_JSON_SCHEMA } },
    messages: [
      { role: 'system', content: RECIPE_SYSTEM_PROMPT },
      { role: 'user', content: JSON.stringify({ ...request, promptVersion: PROMPT_VERSION, schemaVersion: SCHEMA_VERSION, repair }) },
    ],
  }, { timeout: timeoutMs, maxRetries: 0 });
  const choice = result.choices?.[0];
  if (choice?.finish_reason === 'length' || choice?.message?.refusal) throw failure('The provider did not return a complete recipe.');
  let raw;
  try { raw = JSON.parse(choice?.message?.content || 'null'); }
  catch { throw failure('The provider returned malformed recipe data.'); }
  return validateStructuredRecipe(raw, request);
}
