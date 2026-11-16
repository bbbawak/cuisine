import assert from 'node:assert/strict';
import { runCookTool } from '../../shared/cook-tools.js';
import { COOK_TOOLS, LIVE_TOOL_NAMES, checkAdvance, parseToolCall, runLiveTool } from '../../shared/live-tools.js';
import { ACTIONS, validateAction } from '../../shared/chef-actions.js';
import { readinessCriteria } from '../../shared/readiness.js';

const recipe = {
  title: 'Chicken Jollof Rice',
  ingredients: [{ name: 'long grain rice', amount: 2, unit: 'cup' }, { name: 'chicken thighs', amount: 600, unit: 'g' }, { name: 'chicken stock', amount: 500, unit: 'ml' }, { name: 'tomato paste', amount: 3, unit: 'tbsp' }],
  steps: ['Season the chicken with salt and thyme.', 'Add the rice and stock, cover, and simmer on low for 25 to 30 minutes until the rice is tender and the liquid is absorbed.', 'Cook the chicken until it is cooked through and the juices run clear, about 20 minutes.'],
  substitutions: ['Chicken stock: use vegetable stock.'],
};
const snap = (step = 1, extra = {}) => ({ now: 5_000_000, recipe, step, mode: 'guided', paused: false, timers: [], criteria: readinessCriteria(recipe, step), evidence: { observations: [], temperatures: [] }, elapsedSeconds: 0, timerFinished: false, ...extra });
const call = (name, args, id) => parseToolCall({ type: 'response.function_call_arguments.done', name, call_id: id, arguments: JSON.stringify(args) });

describe('cooking companion tools: the session answers, not the model', () => {
  it('reports the live step, mode and timers from the snapshot', () => {
    const out = runCookTool('get_cooking_session', {}, snap(1, { mode: 'ask', timers: [{ id: 't1', label: 'Rice', seconds: 600, running: true }] }));
    assert.equal(out.ok, true);
    assert.equal(out.step, 2);
    assert.equal(out.total, 3);
    assert.equal(out.mode, 'ask');
    assert.equal(out.timers[0].spoken, '10 minutes left');
    assert.match(out.note, /Trust it over anything said earlier/);
  });

  it('records the cook\'s report as a report, and says the verdict changed', () => {
    const out = runCookTool('record_user_observation', { observation: 'the rice is tender and the water is gone' }, snap(1));
    assert.equal(out.recorded, true);
    assert.match(out.source, /not verified/);
    assert.ok(out.effects.some((effect) => effect.type === 'observe' && effect.entries.length));
    const none = runCookTool('record_user_observation', { observation: 'my cousin called' }, snap(1));
    assert.equal(none.recorded, false);
    assert.equal(none.effects, undefined);
  });

  it('turns a fire report into an emergency and records no evidence', () => {
    const out = runCookTool('record_user_observation', { observation: 'the pan is on fire' }, snap(1));
    assert.equal(out.urgent, true);
    assert.match(out.advice, /do not use water/i);
    assert.deepEqual(out.effects, [{ type: 'hazard', id: 'fire' }]);
  });

  it('needs a unit and a possible number before a temperature is recorded', () => {
    const chicken = snap(2);
    const noUnit = runCookTool('record_temperature', { reading: '165' }, chicken);
    assert.equal(noUnit.ok, false);
    assert.equal(noUnit.needs_unit, true);
    assert.match(noUnit.error, /Nothing was recorded/);
    assert.equal(runCookTool('record_temperature', { reading: '900 F' }, chicken).ok, false);
    assert.equal(runCookTool('record_temperature', { reading: 'warm' }, chicken).ok, false);
    const good = runCookTool('record_temperature', { reading: '165 F' }, chicken);
    assert.equal(good.ok, true);
    assert.equal(good.celsius, 73.9);
    assert.equal(good.effects[0].type, 'temperature');
  });

  it('never calls chicken ready from a timer or a photo alone', () => {
    const timerOnly = runCookTool('get_readiness_criteria', {}, snap(2, { elapsedSeconds: 1500, timerFinished: true }));
    assert.notEqual(timerOnly.readiness.verdict, 'ready');
    const photo = runCookTool('analyze_cooking_image', {}, snap(2, { photo: { summary: 'The chicken looks golden.', verdict: 'possibly_ready' } }));
    assert.match(photo.note, /not proof of doneness, safety or allergens/);
    assert.equal(runCookTool('analyze_cooking_image', {}, snap(2)).ok, false);
  });

  it('answers a safety question from fixed rules and refuses allergen claims', () => {
    assert.match(runCookTool('check_food_safety', { question: 'is it safe if the chicken is still pink?' }, snap(2)).answer, /thermometer|74|165/i);
    assert.match(runCookTool('check_food_safety', { question: 'is this allergen free?' }, snap(2)).answer, /cannot check for allergens/);
  });

  it('cancels only the timer the cook named, and asks when it is ambiguous', () => {
    const timers = [{ id: 'a', label: 'Rice', seconds: 600 }, { id: 'b', label: 'Chicken', seconds: 300 }];
    assert.deepEqual(runCookTool('cancel_timer', { label: 'chicken' }, snap(1, { timers })).effects, [{ type: 'timer.cancel', id: 'b' }]);
    const ambiguous = runCookTool('cancel_timer', {}, snap(1, { timers }));
    assert.equal(ambiguous.ok, false);
    assert.match(ambiguous.error, /Ask which one/);
    assert.equal(runCookTool('cancel_timer', { label: 'pasta' }, snap(1, { timers })).ok, false);
    assert.equal(runCookTool('cancel_timer', {}, snap(1)).ok, false);
    assert.deepEqual(runCookTool('cancel_timer', {}, snap(1, { timers: [timers[0]] })).effects, [{ type: 'timer.cancel', id: 'a' }]);
  });

  it('looks up a listed swap and refuses to invent one', () => {
    assert.equal(runCookTool('check_ingredient_substitution', { ingredient: 'chicken stock' }, snap()).listed, true);
    const none = runCookTool('check_ingredient_substitution', { ingredient: 'tomato paste' }, snap());
    assert.equal(none.listed, false);
    assert.match(none.answer, /Do not invent one/);
    assert.match(runCookTool('check_ingredient_substitution', { ingredient: 'saffron' }, snap()).answer, /not an ingredient/);
  });

  it('troubleshoots a real problem and flags the dangerous ones', () => {
    const fire = runCookTool('suggest_recipe_adjustment', { problem: 'the oil is on fire' }, snap());
    assert.equal(fire.urgent, true);
    assert.ok(fire.effects.some((effect) => effect.type === 'hazard'));
    assert.equal(runCookTool('suggest_recipe_adjustment', { problem: 'banana' }, snap()).understood, false);
  });

  it('opens Show Chef without turning a camera on', () => {
    const out = runCookTool('request_camera_capture', { subject: 'the sauce' }, snap());
    assert.equal(out.executed, false);
    assert.match(out.note, /camera is OFF/);
    assert.deepEqual(out.effects, [{ type: 'show', subject: 'the sauce' }]);
  });

  it('pauses only the voice, and says the timers keep going', () => {
    const out = runCookTool('pause_cooking', {}, snap());
    assert.match(out.note, /Timers keep running/);
    assert.deepEqual(out.effects, [{ type: 'guidance', paused: true }]);
  });
});

describe('cooking companion tools: the door', () => {
  const handlers = (extra = {}) => {
    const log = [];
    return { log, read: async () => ({ ok: true, result: {} }), confirm: async () => true, cooking: { advance: () => ({ ok: true }), timer: () => ({ ok: true }), run: (name, args) => { log.push([name, args]); return runCookTool(name, args, snap()); }, ...extra } };
  };

  it('puts every tool on the table with a kind, and keeps the model away from raw access', () => {
    for (const name of COOK_TOOLS) {
      assert.ok(ACTIONS[name], name);
      assert.ok(LIVE_TOOL_NAMES.includes(name), name);
      assert.ok(['device', 'confirm'].includes(ACTIONS[name].kind), name);
    }
    assert.equal(validateAction('record_temperature', { reading: '165 F', sql: 'x' }).ok, false);
    assert.equal(validateAction('record_user_observation', { observation: 'x'.repeat(201) }).ok, false);
    assert.equal(validateAction('get_cooking_session', { id: 7 }).ok, false);
    assert.equal(ACTIONS.finish_cooking_session.kind, 'confirm');
  });

  it('refuses a stale or repeated advance instead of skipping a step', () => {
    assert.deepEqual(checkAdvance({ direction: 'next', fromStep: 2, step: 1, total: 5 }), { ok: true, target: 2 });
    const stale = checkAdvance({ direction: 'next', fromStep: 2, step: 2, total: 5 });
    assert.equal(stale.ok, false);
    assert.equal(stale.stale, true);
    assert.equal(stale.step, 3);
    assert.equal(checkAdvance({ direction: 'back', step: 0, total: 5 }).ok, false);
    assert.equal(checkAdvance({ direction: 'next', step: 4, total: 5 }).ok, false);
    assert.deepEqual(checkAdvance({ direction: 'next', step: 1, total: 5 }), { ok: true, target: 2 });
  });

  it('runs a cook tool on the device and answers the same call id only once', async () => {
    const h = handlers();
    const seen = new Set();
    const first = await runLiveTool(call('get_active_timers', {}, 'x1'), h, seen);
    assert.equal(first.output.ok, true);
    assert.equal(await runLiveTool(call('get_active_timers', {}, 'x1'), h, seen), null);
    assert.equal(h.log.length, 1);
  });

  it('needs Cook Mode for any cook tool', async () => {
    const out = await runLiveTool(call('record_temperature', { reading: '165 F' }, 'x2'), { read: async () => ({ ok: true }), confirm: async () => true });
    assert.equal(out.output.ok, false);
    assert.match(out.output.error, /Cook Mode is not open/);
  });

  it('never says the cook is finished: it waits for the tap', async () => {
    const out = await runLiveTool(call('finish_cooking_session', {}, 'x3'), handlers());
    assert.equal(out.output.executed, false);
    assert.equal(out.output.status, 'awaiting_cook_confirmation');
    assert.match(out.output.note, /NOT finished/);
  });

  it('turns a bad argument into an error with nothing changed', async () => {
    const h = handlers();
    const out = await runLiveTool(call('record_user_observation', { observation: '' }, 'x4'), h);
    assert.equal(out.output.ok, false);
    assert.match(out.output.error, /Nothing was changed/);
    assert.equal(h.log.length, 0);
  });
});
