// Queue, generate, check, review and publish recipe pictures. Generation spends money, so it runs only when the
// caller passes `authorized: true` and a dollar cap for the run. Everything else here is free and repeatable.
import { artDirection, PROMPT_VERSION, reviewChecklist } from '../shared/image-art-direction.js';
import { recipeImageKey } from '../shared/recipe-image-key.js';
import { checkImage, makeFiles } from './image-files.js';
import { imageDollars } from './food-image.js';

const RETRYABLE = [408, 429, 500, 502, 503, 504];
const GENERATED_LABEL = 'AI-generated image. Not a photograph of this dish.';
const PHOTO_CHECK = { id: 'license', label: 'The photo is freely licensed for reuse and the credit names the photographer and license.' };

// What a reviewer must confirm. A licensed photograph also needs its license and credit confirmed.
export function checklistFor(recipe, record) {
  return [...reviewChecklist(recipe), ...(record?.source === 'photograph' ? [PHOTO_CHECK] : [])];
}

// Finds a freely licensed photograph for recipes that have no open picture record, and puts it up for review.
// No paid service is called. `find(title)` returns { image, imageCredit, imageSource: 'photograph' } or null.
export async function findPhotographs({ ledger, recipes, ids = null, find, fetchBytes, storage, limit = 10, by = 'system' }) {
  if (typeof find !== 'function' || typeof fetchBytes !== 'function' || !storage) throw Object.assign(new Error('The photo finder or photo storage is not connected.'), { status: 503 });
  const wanted = ids ? new Set(ids) : null;
  const result = { found: [], none: [], rejected: [], skipped: [] };
  for (const recipe of recipes) {
    if (result.found.length + result.rejected.length >= limit) break;
    if (wanted && !wanted.has(recipe.id)) continue;
    if (!eligible(recipe) || ledger.forRecipe(recipe.id).some((record) => ['generated', 'approved', 'published'].includes(record.state))) { result.skipped.push(recipe.id); continue; }
    const photo = await find(recipe.title);
    if (!photo?.image || photo.imageSource !== 'photograph' || !photo.imageCredit) { result.none.push(recipe.id); continue; }
    const bytes = await fetchBytes(photo.image);
    const others = ledger.records.filter((item) => item.recipeId !== recipe.id && item.checks?.auto?.sha256).map((item) => ({ recipeId: item.recipeId, sha256: item.checks.auto.sha256, dhash: item.checks.auto.dhash }));
    const checks = await checkImage(bytes, { others });
    let files = null;
    const key = contentKey(recipe);
    if (checks.passed) {
      const made = await makeFiles(bytes);
      const stored = await storage.store(recipe.id, key, 'photograph', made);
      files = { master: stored.master, width: made.master.width, height: made.master.height, variants: stored.variants, storage: storage.kind };
    }
    const license = (String(photo.imageCredit).match(/\b(?:CC0|CC BY(?:-SA)?(?: [0-9.]+)?|Public domain|GFDL)\b/i) || [])[0] || '';
    const { record } = ledger.addCandidate(recipe, { key, credit: photo.imageCredit, license, sourceUrl: photo.image, files, checks }, by);
    (record.state === 'rejected' ? result.rejected : result.found).push(record.id);
  }
  return result;
}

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
        // A regenerated picture gets its own file path. The files are cached for a year, so reusing a path would keep showing the rejected one.
        const attempt = Number(String(record.id).split(':').pop()) || 1;
        const stored = await storage.store(recipe.id, record.key, attempt > 1 ? `${record.promptVersion}-a${attempt}` : record.promptVersion, made);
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
  const approved = ledger.approve(id, { reviewer, checklist, items: checklistFor(recipe, ledger.find(id)), notes });
  if (approved.error) return approved;
  return ledger.publish(id, { by: reviewer, replaces: current });
}

// What a cook sees for a recipe once its picture is published. The hero file is the default; the card and thumb
// files are chosen by width from the file name (see shared/card-photo.js).
export function publishedView(record) {
  if (!record || record.state !== 'published' || !record.files?.variants?.length) return null;
  const hero = record.files.variants.find((variant) => variant.name === 'hero') || record.files.variants[record.files.variants.length - 1];
  const photograph = record.source === 'photograph';
  return {
    image: hero.url,
    imageSource: photograph ? 'photograph' : 'generated',
    imageLabel: photograph ? 'Licensed photograph of this dish, not of this exact preparation.' : GENERATED_LABEL,
    ...(photograph ? { imageCredit: record.credit, imageLicense: record.license } : {}),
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
