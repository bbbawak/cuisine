// Queue, generate, check, review and publish recipe pictures. Generation spends money, so it runs only when the
// caller passes `authorized: true` and a dollar cap for the run. Everything else here is free and repeatable.
import { artDirection, PROMPT_VERSION, reviewChecklist } from '../shared/image-art-direction.js';
import { recipeImageKey } from '../shared/recipe-image-key.js';
import { checkImage, makeFiles } from './image-files.js';
import { imageDollars } from './food-image.js';

const RETRYABLE = [408, 429, 500, 502, 503, 504];
const GENERATED_LABEL = 'AI-generated image. Not a photograph of this dish.';

export const contentKey = (recipe) => recipeImageKey(recipe, PROMPT_VERSION);

// A recipe can have a picture made only when it is complete enough to picture and is Cuisine's own to illustrate.
export function eligible(recipe) {
  if (!recipe?.id || !recipe.title) return false;
  if (recipe.source === 'community' || recipe.ownerId || recipe.imageSource === 'upload') return false;
  if (recipe.privacy === 'private' || recipe.privacy === 'followers') return false;
  return Array.isArray(recipe.ingredients) && recipe.ingredients.length > 0 && Array.isArray(recipe.steps) && recipe.steps.length > 0;
}

export function queueRecipes({ ledger, recipes, ids = null, by = 'system' }) {
  const wanted = ids ? new Set(ids) : null;
  const result = { queued: [], existing: [], skipped: [] };
  for (const recipe of recipes) {
    if (wanted && !wanted.has(recipe.id)) continue;
    if (!eligible(recipe)) { result.skipped.push(recipe.id); continue; }
    const { record, created } = ledger.queue(recipe, artDirection(recipe), contentKey(recipe), by);
    (created ? result.queued : result.existing).push(record.id);
  }
  return result;
}

// An advisory read of the picture by a vision model. It can raise concerns. It never approves anything.
export async function visionReview({ client, model, recipe, bytes }) {
  const checklist = reviewChecklist(recipe).map((item) => item.label).join(' ');
  const response = await client.chat.completions.create({
    model,
    response_format: { type: 'json_object' },
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: `You check a food picture against a recipe. Recipe: ${recipe.title}. Ingredients: ${(recipe.ingredients || []).map((item) => item.name).join(', ')}. Return JSON only: {"dishMatches":true|false,"visibleIngredients":[],"unlistedFoods":[],"hasTextOrLogo":true|false,"concerns":[]}. Be strict. ${checklist}` },
        { type: 'image_url', image_url: { url: `data:image/webp;base64,${bytes.toString('base64')}` } },
      ],
    }],
  });
  const parsed = JSON.parse(response.choices?.[0]?.message?.content || '{}');
  return {
    model,
    advisory: true,
    dishMatches: parsed.dishMatches === true,
    visibleIngredients: Array.isArray(parsed.visibleIngredients) ? parsed.visibleIngredients.slice(0, 20) : [],
    unlistedFoods: Array.isArray(parsed.unlistedFoods) ? parsed.unlistedFoods.slice(0, 20) : [],
    hasTextOrLogo: parsed.hasTextOrLogo === true,
    concerns: Array.isArray(parsed.concerns) ? parsed.concerns.slice(0, 10).map(String) : [],
  };
}

// Generates queued pictures, one at a time. Stops at the first error, at the limit, or at the run's dollar cap.
// `render(recipe)` returns { bytes, model, usage, ... }. `budget` is the shared monthly budget.
export async function runQueue({ ledger, recipes, render, storage, budget, limit = 1, maxDollars, estimateDollars, authorized = false, vision = null, by = 'system' }) {
  if (authorized !== true) throw Object.assign(new Error('Generating pictures spends money and needs explicit authorization.'), { status: 403 });
  if (!(Number(maxDollars) > 0) || !(Number(estimateDollars) > 0)) throw Object.assign(new Error('A dollar cap and a per-picture estimate are required.'), { status: 400 });
  if (typeof render !== 'function' || !storage) throw Object.assign(new Error('The image service or photo storage is not connected.'), { status: 503 });
  const index = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const run = { processed: [], stopped: '', spent: 0 };
  const queued = ledger.records.filter((record) => record.state === 'queued');
  for (const candidate of queued) {
    if (run.processed.length >= limit) { run.stopped = 'limit'; break; }
    if (run.spent + estimateDollars > maxDollars) { run.stopped = 'run-cap'; break; }
    const recipe = index.get(candidate.recipeId);
    if (!recipe || contentKey(recipe) !== candidate.key) { ledger.lease(candidate.id); ledger.fail(candidate.id, 'The recipe changed after this picture was queued. Queue it again.', false); continue; }
    const record = ledger.lease(candidate.id);
    if (!record) continue;
    const hold = budget.reserve();
    if (!hold?.ok) { ledger.fail(record.id, 'The monthly image budget is used up. No request was made.', true); run.stopped = 'monthly-budget'; break; }
    let settled = false;
    try {
      const rendered = await render(recipe);
      const dollars = imageDollars(rendered.usage);
      budget.settle(rendered.usage);
      settled = true;
      run.spent += dollars ?? estimateDollars;
      const others = ledger.records.filter((item) => item.recipeId !== recipe.id && item.checks?.auto?.sha256).map((item) => ({ recipeId: item.recipeId, sha256: item.checks.auto.sha256, dhash: item.checks.auto.dhash }));
      const checks = await checkImage(rendered.bytes, { others });
      let files = null;
      let made = null;
      if (checks.passed) {
        made = await makeFiles(rendered.bytes);
        const stored = await storage.store(recipe.id, record.key, record.promptVersion, made);
        files = { master: stored.master, width: made.master.width, height: made.master.height, variants: stored.variants, storage: storage.kind };
      }
      const done = ledger.complete(record.id, { model: rendered.model, usage: rendered.usage, dollars, files, checks, direction: { promptHash: rendered.promptHash || record.promptHash, size: rendered.size || record.size } });
      if (vision && checks.passed) {
        try { ledger.attachVision(record.id, await visionReview({ client: vision.client, model: vision.model, recipe, bytes: made.variants.find((variant) => variant.name === 'card').bytes })); } catch (error) { ledger.attachVision(record.id, { advisory: true, error: String(error.message || error).slice(0, 200) }); }
      }
      run.processed.push({ id: record.id, state: done.state, dollars });
    } catch (error) {
      if (!settled) budget.release();
      const status = Number(error?.status || 0);
      const message = String(error?.message || 'Generation failed.');
      const retryable = RETRYABLE.includes(status) && !/quota|billing|budget|api.?key|authentication/i.test(message);
      ledger.fail(record.id, message, retryable);
      run.stopped = 'error';
      run.error = ledger.find(record.id).lastError;
      break;
    }
  }
  if (!run.stopped) run.stopped = 'queue-empty';
  return run;
}

// Approval and publication. The reviewer must tick every box on the recipe's checklist.
export function reviewAndPublish({ ledger, id, recipe, reviewer, decision, checklist, notes, reason, current = null }) {
  if (decision === 'reject') return ledger.reject(id, { reviewer, reason });
  if (decision !== 'approve') return { error: 'decision-must-be-approve-or-reject' };
  const approved = ledger.approve(id, { reviewer, checklist, items: reviewChecklist(recipe), notes });
  if (approved.error) return approved;
  return ledger.publish(id, { by: reviewer, replaces: current });
}

// What a cook sees for a recipe once its picture is published. The hero file is the default; the card and thumb
// files are chosen by width from the file name (see shared/card-photo.js).
export function publishedView(record) {
  if (!record || record.state !== 'published' || !record.files?.variants?.length) return null;
  const hero = record.files.variants.find((variant) => variant.name === 'hero') || record.files.variants[record.files.variants.length - 1];
  return {
    image: hero.url,
    imageSource: 'generated',
    imageLabel: GENERATED_LABEL,
    imageModel: record.model,
    imageStatus: 'approved',
    imageLevel: 2,
    imageVariants: record.files.variants.map(({ name, width, url }) => ({ name, width, url })),
    imageWidth: record.files.width,
    imageHeight: record.files.height,
    imagePromptVersion: record.promptVersion,
    imageRecordId: record.id,
  };
}
