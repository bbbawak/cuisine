import { recipeNeedsGear } from '../shared/cooking-intent.js';
import { mealFamily } from '../shared/chloe-meal-task.js';
// Server side of the AI Chef's action table (shared/chef-actions.js). Only "read" actions run here, against published data.
// "device" and "confirm" actions are checked and handed back as requests: the server cannot touch a cook's screen, timers,
// pantry or saves, so a model that asks for one gets a validated request, never a changed record.

import { validateAction, ACTIONS } from '../shared/chef-actions.js';
import { stepCues } from '../shared/cook-cues.js';
import { stepIngredients } from '../shared/step-uses.js';
import { assessEvidence, gatherExternalEvidence, tierLabel } from '../shared/external-evidence.js';
import { pantryReadiness as readiness, recipeForServings } from '../shared/pantry-match.js';
import { proposeCook, readCookRequest } from '../shared/cook-agent.js';

const card = (recipe) => ({ id: recipe.id, title: recipe.title, cuisine: recipe.cuisine || '', minutes: Number(recipe.minutes) || null, image: recipe.image || '', source: recipe.source || '' });

// deps: { search(options) -> recipes[], recipe(id) -> recipe|null, recipes() -> recipes[], pantry[], country, signals, fetchImpl?, now? }
export async function runChefAction(name, rawArgs, deps) {
  const checked = validateAction(name, rawArgs);
  if (!checked.ok) return { ok: false, code: checked.code, error: checked.error };
  const { args, kind } = checked;
  const meta = ACTIONS[name];

  // The server cannot change a screen, timer, pantry or save. It confirms the request is well formed and returns it.
  if (kind !== 'read') {
    return {
      ok: true, action: name, kind, executed: false,
      request: args,
      needsConfirmation: kind === 'confirm',
      note: kind === 'confirm' ? 'This changes what you keep, so it waits for a tap.' : 'This runs on your device.',
    };
  }

  try {
    if (name === 'search_recipes') {
      const found = await deps.search({ q: args.query, time: args.max_minutes || 0, limit: args.limit || 5 });
      const picked = (found || []).slice(0, args.limit || 5);
      return { ok: true, action: name, kind, executed: true, result: { count: picked.length, recipes: picked.map(card), note: picked.length ? '' : 'No published recipe matched. Nothing was written. Say so, and offer to look the dish up or draft one if the cook wants.' } };
    }
    if (name === 'recommend_recipes') {
      const request = readCookRequest(args.request, { country: deps.country || '' });
      const excluded = new Set((args.exclude_ids || '').split(',').filter(Boolean));
      const families = new Set((args.exclude_families || '').split(',').filter(Boolean));
      if (args.strict_cuisine) request.strictPlace = true;
      const skilletOnly = args.equipment_only === 'skillet';
      const extraVessel = /\b(?:saucepan|stockpot|rice cooker|wok|pot|baking (?:dish|sheet)|tray|steamer)\b/i;
      const pool = (await deps.recipes()).filter(recipe => {
        if (excluded.has(recipe.id) || families.has(mealFamily(recipe.title))) return false;
        if (!skilletOnly) return true;
        return !['oven', 'microwave', 'air-fryer', 'slow-cooker', 'blender'].some(gear => recipeNeedsGear(recipe, gear))
          && !extraVessel.test([...(recipe.equipment || []), ...(recipe.steps || [])].join(' '));
      });
      const plan = proposeCook(request, pool, deps.pantry || [], '', { signals: deps.signals, now: deps.now });
      return { ok: true, action: name, kind, executed: true, result: { understood: plan.understood, notes: plan.notes, options: plan.options, longer: plan.longer } };
    }
    if (name === 'get_recipe_step') {
      const recipe = await deps.recipe(args.recipe_id);
      if (!recipe) return { ok: false, code: 'not_found', error: 'No published recipe has that id.' };
      const steps = recipe.steps || [];
      if (args.step > steps.length) return { ok: false, code: 'no_such_step', error: `That recipe has ${steps.length} steps.` };
      const index = args.step - 1;
      const cues = stepCues(steps[index]);
      return { ok: true, action: name, kind, executed: true, result: { recipeId: recipe.id, recipeRevision: recipe.revision, title: recipe.title, step: args.step, total: steps.length, text: steps[index], ingredients: stepIngredients(recipe, index).map((item) => ({ name: item.name, amount: item.amount, unit: item.unit || '' })), timers: cues.map((cue) => ({ minutes: cue.minutes, purpose: cue.purpose })) } };
    }
    if (name === 'compare_recipe_ingredients') {
      const recipe = await deps.recipe(args.recipe_id);
      if (!recipe) return { ok: false, code: 'not_found', error: 'No published recipe has that id.' };
      if (!(deps.pantry || []).length) return { ok: true, action: name, kind, executed: true, result: { pantry: 'empty', note: 'My Kitchen is empty or off, so nothing can be compared. Nothing is assumed.' } };
      const sized = args.servings ? recipeForServings(recipe, args.servings) : recipe;
      const review = readiness(sized, deps.pantry, { servings: args.servings || recipe.servings, assumeStaples: false });
      return { ok: true, action: name, kind, executed: true, result: { title: recipe.title, servings: review.servings, ready: review.ready, group: review.group, summary: review.label, have: review.lines.filter((line) => line.state === 'available').map((line) => line.name), missing: review.missing.map((line) => ({ name: line.name, amount: line.amount, unit: line.unit || '' })), check: review.unknown.map((line) => line.name), assumed: review.assumed } };
    }
    if (name === 'discover_recipes') {
      // Outside sources can say that a dish exists and where it is from. They are not used to write a recipe here.
      const evidence = await gatherExternalEvidence(args.dish, { fetchImpl: deps.fetchImpl || globalThis.fetch });
      const verdict = assessEvidence(args.dish, { sources: evidence.sources, adapters: evidence.adapters });
      return { ok: true, action: name, kind, executed: true, result: { dish: args.dish, tier: verdict.tier, identified: verdict.identified, inconclusive: verdict.inconclusive, label: tierLabel(verdict.tier, { countries: verdict.countries }), countries: verdict.countries, citations: verdict.citations.slice(0, 5), note: 'These sources name the dish. Cuisine has not written a recipe from them, and no amounts or steps are given here.' } };
    }
  } catch {
    return { ok: false, code: 'failed', error: `${meta.summary.split('.')[0]} could not be done just now. Nothing was changed.` };
  }
  return { ok: false, code: 'unknown_action', error: 'That is not an action Chef can take.' };
}
