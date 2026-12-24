import assert from 'node:assert/strict';
import { ACTIONS, ACTION_NAMES, validateAction, toolDefinitions } from '../../shared/chef-actions.js';
import { runChefAction } from '../chef-actions.js';

const jollof = { id: 'jollof', title: 'Jollof Rice', cuisine: 'Nigerian', minutes: 65, servings: 4, source: 'catalog', ingredients: [{ name: 'Rice', amount: '2', unit: 'cup' }, { name: 'Tomato paste', amount: '3', unit: 'tbsp' }, { name: 'Onion', amount: '1', unit: 'pcs' }], steps: ['Blend the tomatoes and onion until smooth.', 'Fry the paste in the oil over medium heat for 15 minutes, until the oil rises.', 'Add the rice and stock, cover, and cook on low for 25 minutes.'] };
const deps = (over = {}) => ({ pantry: [], country: '', recipes: async () => [jollof], recipe: async (id) => (id === 'jollof' ? jollof : null), search: async ({ q }) => (/jollof|rice/i.test(q) ? [jollof] : []), ...over });

describe('AI Chef action table', () => {
  it('lists exactly the actions in the brief, each with a kind', () => {
    const planning = ['get_week_plan', 'suggest_week_meals', 'draft_week_meals', 'draft_cuisine_message', 'get_pantry_expiries', 'plan_dinner', 'get_dinner_plan', 'update_dinner_dish', 'revise_dinner_plan', 'replace_dinner_dish', 'start_dinner_timer', 'change_dinner_timer', 'cancel_dinner_timer', 'advance_step', 'compare_recipe_ingredients', 'create_timer', 'discover_recipes', 'get_my_kitchen', 'get_recipe_step', 'recommend_recipes', 'save_recipe', 'search_recipes', 'update_shopping_list'];
    const cooking = ['get_cooking_session', 'get_current_step', 'get_recipe_ingredients', 'get_readiness_criteria', 'repeat_step', 'pause_cooking', 'resume_cooking', 'get_active_timers', 'cancel_timer', 'record_user_observation', 'record_temperature', 'check_food_safety', 'check_ingredient_substitution', 'suggest_recipe_adjustment', 'request_camera_capture', 'analyze_cooking_image', 'finish_cooking_session'];
    assert.deepEqual([...ACTION_NAMES].sort(), [...planning, ...cooking].sort());
    for (const name of ACTION_NAMES) assert.ok(['read', 'device', 'confirm'].includes(ACTIONS[name].kind), name);
  });
  it('refuses unknown actions, names that look like SQL, and inherited properties', () => {
    for (const name of ['run_sql', 'delete_everything', 'select * from users', '__proto__', 'constructor', 'toString', '', null, 42]) {
      const out = validateAction(name, {});
      assert.equal(out.ok, false, String(name));
      assert.equal(out.code, 'unknown_action', String(name));
    }
  });
  it('checks every argument for type, size and extras', () => {
    assert.deepEqual(validateAction('search_recipes', { query: '  jollof   rice ', limit: '3' }).args, { query: 'jollof rice', limit: 3 });
    assert.equal(validateAction('search_recipes', {}).code, 'bad_arguments');
    assert.equal(validateAction('search_recipes', { query: 'x'.repeat(121) }).ok, false);
    assert.equal(validateAction('search_recipes', { query: 'ok', sql: 'drop table recipes' }).ok, false);
    assert.equal(validateAction('search_recipes', { query: 'ok', limit: 99 }).ok, false);
    assert.equal(validateAction('get_recipe_step', { recipe_id: "x'; drop table recipes;--", step: 1 }).ok, false);
    assert.equal(validateAction('get_recipe_step', { recipe_id: 'jollof', step: 0 }).ok, false);
    assert.equal(validateAction('create_timer', { seconds: 2 }).ok, false);
    assert.equal(validateAction('create_timer', { seconds: 600, label: 'rice' }).ok, true);
    assert.equal(validateAction('advance_step', { direction: 'sideways' }).ok, false);
    assert.equal(validateAction('advance_step', { direction: 'next' }).kind, 'device');
    assert.equal(validateAction('save_recipe', { recipe_id: 'jollof' }).kind, 'confirm');
    assert.equal(validateAction('search_recipes', ['a']).ok, false);
    assert.equal(validateAction('get_my_kitchen', undefined).ok, true);
    assert.equal(validateAction('get_my_kitchen', { all: true }).ok, false);
    // control characters never reach a query
    assert.equal(validateAction('search_recipes', { query: 'jollof\u0000\nrice' }).args.query, 'jollof rice');
  });
  it('gives models only the table, in function form', () => {
    const tools = toolDefinitions();
    assert.equal(tools.length, ACTION_NAMES.length);
    assert.ok(tools.every((tool) => tool.parameters.additionalProperties === false));
    assert.deepEqual(toolDefinitions(['create_timer', 'nope']).map((tool) => tool.name), ['create_timer']);
  });
});

describe('AI Chef actions on the server', () => {
  it('answers reads from published data', async () => {
    const found = await runChefAction('search_recipes', { query: 'jollof' }, deps());
    assert.equal(found.ok, true);
    assert.deepEqual(found.result.recipes.map((r) => r.id), ['jollof']);
    const none = await runChefAction('search_recipes', { query: 'unicorn stew' }, deps());
    assert.equal(none.result.count, 0);
    assert.match(none.result.note, /Nothing was written/);
  });
  it('returns the step with its own ingredients and written time, and says when a step does not exist', async () => {
    const step = await runChefAction('get_recipe_step', { recipe_id: 'jollof', step: 2 }, deps());
    assert.equal(step.result.step, 2);
    assert.equal(step.result.total, 3);
    assert.match(step.result.text, /Fry the paste/);
    assert.deepEqual(step.result.timers.map((t) => t.minutes), [15]);
    assert.equal((await runChefAction('get_recipe_step', { recipe_id: 'jollof', step: 9 }, deps())).code, 'no_such_step');
    assert.equal((await runChefAction('get_recipe_step', { recipe_id: 'ghost', step: 1 }, deps())).code, 'not_found');
  });
  it('compares only with a kitchen it was given, and never assumes one', async () => {
    const empty = await runChefAction('compare_recipe_ingredients', { recipe_id: 'jollof' }, deps());
    assert.equal(empty.result.pantry, 'empty');
    const some = await runChefAction('compare_recipe_ingredients', { recipe_id: 'jollof' }, deps({ pantry: [{ name: 'Rice', amount: '1', unit: 'kg' }, { name: 'Onion', amount: '3', unit: 'pcs' }] }));
    assert.equal(some.result.ready, false);
    assert.ok(some.result.missing.some((line) => /tomato paste/i.test(line.name)));
    assert.ok(some.result.have.includes('Rice'));
  });
  it('recommends with limits and writes nothing', async () => {
    const out = await runChefAction('recommend_recipes', { request: 'dinner in 30 minutes with rice, no oven' }, deps());
    assert.equal(out.ok, true);
    assert.equal(out.result.understood.minutes, 30);
    assert.ok(out.result.options.every((option) => option.minutes <= 30));
    assert.match(out.result.notes.join(' '), /Applied as limits/);
  });
  it('hands device and confirm actions back as requests and never executes them', async () => {
    const timer = await runChefAction('create_timer', { seconds: 600, label: 'rice' }, deps());
    assert.equal(timer.executed, false);
    assert.deepEqual(timer.request, { seconds: 600, label: 'rice' });
    assert.equal(timer.needsConfirmation, false);
    const grocery = await runChefAction('update_shopping_list', { recipe_id: 'jollof', servings: 6 }, deps());
    assert.equal(grocery.executed, false);
    assert.equal(grocery.needsConfirmation, true);
    const kitchen = await runChefAction('get_my_kitchen', {}, deps());
    assert.equal(kitchen.kind, 'device');
    assert.equal(kitchen.executed, false);
  });
  it('turns a lookup failure into a plain error, not a stack trace or a partial change', async () => {
    const out = await runChefAction('search_recipes', { query: 'jollof' }, deps({ search: async () => { throw new Error('connection refused at 10.0.0.4'); } }));
    assert.equal(out.ok, false);
    assert.equal(out.code, 'failed');
    assert.doesNotMatch(JSON.stringify(out), /10\.0\.0\.4|connection/);
    assert.match(out.error, /Nothing was changed/);
  });
  it('looks a dish up in sources without writing a recipe', async function () {
    this.timeout(15000);
    const fetchImpl = async () => ({ ok: false, status: 503, json: async () => ({}), text: async () => '' });
    const out = await runChefAction('discover_recipes', { dish: 'Mofongo' }, deps({ fetchImpl }));
    assert.equal(out.ok, true);
    assert.ok(['insufficient', 'ai-assisted', 'source-supported', 'verified'].includes(out.result.tier));
    assert.match(out.result.note, /has not written a recipe/);
    // Every source failed, so the check says it was incomplete instead of calling the dish unknown.
    assert.equal(out.result.inconclusive, true);
    assert.equal(out.result.steps, undefined);
    assert.equal(out.result.ingredients, undefined);
  });
});


it('recommends a published dinner to a guest who has no saved pantry', async () => {
  const { result } = await runChefAction('recommend_recipes', { request: 'Recommend dinner recipes' }, deps());
  assert.equal(result.options[0]?.id, 'jollof');
  const excluded = await runChefAction('recommend_recipes', { request: 'Recommend dinner recipes', exclude_ids: 'jollof' }, deps());
  assert.deepEqual(excluded.result.options, []);
});
