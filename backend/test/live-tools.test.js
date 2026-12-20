import assert from 'node:assert/strict';
import { LIVE_TOOL_NAMES, completedVoiceCalls, parseToolCall, runLiveTool, toolReplyEvents } from '../../shared/live-tools.js';
import { voiceSessionConfig } from '../voice-realtime.js';

const call = (name, args, id = 'call_1') => parseToolCall({ type: 'response.function_call_arguments.done', name, call_id: id, arguments: typeof args === 'string' ? args : JSON.stringify(args) });
const handlers = (extra = {}) => {
  const log = [];
  return {
    log,
    read: async (name, args) => { log.push(['read', name, args]); return { ok: true, result: { name } }; },
    kitchen: async () => ({ ok: true, result: { items: [{ name: 'Rice' }] } }),
    cooking: { advance: (direction) => { log.push(['advance', direction]); return { ok: true, step: 2, total: 5 }; }, timer: (seconds, label) => { log.push(['timer', seconds, label]); return { ok: true, seconds }; } },
    confirm: async (name, args) => { log.push(['confirm', name, args]); return true; },
    ...extra,
  };
};

describe('live voice tools', () => {
  it('gives the live model the same validated tool list and says how they behave', () => {
    const config = voiceSessionConfig({ title: 'Soup', steps: ['Stir.'], ingredients: [] }, 0);
    assert.deepEqual(config.tools.map((tool) => tool.name), LIVE_TOOL_NAMES);
    assert.ok(config.tools.every((tool) => tool.type === 'function' && tool.parameters.additionalProperties === false));
    assert.match(config.instructions, /Confirm completion only after Cuisine reports the save/);
    assert.match(config.instructions, /cannot tell doneness/);
    assert.doesNotMatch(JSON.stringify(config.tools), /sql|query_database|run_/i);
  });
  it('runs tool calls only after the voice response completes', () => {
    const item = { type: 'function_call', name: 'get_my_kitchen', call_id: 'pantry', arguments: '{}' };
    assert.deepEqual(completedVoiceCalls({ ...item, type: 'response.function_call_arguments.done' }), []);
    assert.deepEqual(completedVoiceCalls({ type: 'response.done', response: { status: 'cancelled', output: [item] } }), []);
    assert.deepEqual(
      completedVoiceCalls({ type: 'response.done', response: { status: 'completed', output: [{ type: 'message' }, item] } }),
      [{ callId: 'pantry', name: 'get_my_kitchen', args: {} }],
    );
  });

  it('reads, moves a step and starts a timer through the table', async () => {
    const h = handlers();
    const read = await runLiveTool(call('get_recipe_step', { recipe_id: 'jollof', step: 2 }, 'a'), h);
    assert.deepEqual(read.output, { ok: true, name: 'get_recipe_step' });
    const move = await runLiveTool(call('advance_step', { direction: 'next' }, 'b'), h);
    assert.equal(move.output.executed, true);
    assert.equal(move.output.step, 2);
    const timer = await runLiveTool(call('create_timer', { seconds: 600, label: 'rice' }, 'c'), h);
    assert.equal(timer.output.executed, true);
    assert.match(timer.output.note, /does not turn off or watch your stove/);
    assert.deepEqual(h.log.map((row) => row[0]), ['read', 'advance', 'timer']);
  });
  it('never claims a confirm action is done', async () => {
    const h = handlers();
    const save = await runLiveTool(call('save_recipe', { recipe_id: 'jollof' }, 'd'), h);
    assert.equal(save.output.executed, false);
    assert.equal(save.output.status, 'awaiting_cook_confirmation');
    assert.match(save.output.note, /NOT done yet/);
    const refused = await runLiveTool(call('update_shopping_list', { recipe_id: 'jollof' }, 'e'), handlers({ confirm: async () => false }));
    assert.equal(refused.output.ok, false);
    assert.match(refused.output.error, /Nothing was changed/);
  });
  it('refuses unknown actions, extra arguments, bad ids and broken JSON, and changes nothing', async () => {
    const h = handlers();
    for (const [name, args, id] of [['run_sql', { q: 'select 1' }, 'f'], ['search_recipes', { query: 'x', admin: true }, 'g'], ['get_recipe_step', { recipe_id: "x'; drop table recipes;--", step: 1 }, 'h'], ['create_timer', { seconds: 99999999 }, 'i'], ['advance_step', '{not json', 'j'], ['__proto__', {}, 'k'], ['constructor', {}, 'l']]) {
      const out = await runLiveTool(call(name, args, id), h);
      assert.equal(out.output.ok, false, name);
    }
    assert.equal((await runLiveTool(call('search_recipes', 'x'.repeat(2100), 'm'), h)).output.ok, false);
    assert.deepEqual(h.log, []);
  });
  it('will not move a step or start a timer when Cook Mode is not open', async () => {
    const h = handlers({ cooking: undefined });
    const out = await runLiveTool(call('advance_step', { direction: 'next' }, 'n'), h);
    assert.equal(out.output.ok, false);
    assert.match(out.output.error, /Cook Mode is not open/);
    assert.equal((await runLiveTool(call('create_timer', { seconds: 60 }, 'o'), h)).output.ok, false);
    assert.deepEqual(h.log, []);
  });
  it('answers My Kitchen only through the device, and reports a failure plainly', async () => {
    const out = await runLiveTool(call('get_my_kitchen', {}, 'p'), handlers({ kitchen: async () => ({ ok: false, error: 'My Kitchen is switched off.' }) }));
    assert.equal(out.output.ok, false);
    assert.match(out.output.error, /switched off/);
    const thrown = await runLiveTool(call('search_recipes', { query: 'rice' }, 'q'), handlers({ read: async () => { throw new Error('db down'); } }));
    assert.equal(thrown.output.ok, false);
    assert.match(thrown.output.error, /Nothing was changed/);
    assert.doesNotMatch(JSON.stringify(thrown.output), /db down/);
  });
  it('answers each call once and returns the result as the two events the model needs', async () => {
    const h = handlers();
    const seen = new Set();
    const first = await runLiveTool(call('get_recipe_step', { recipe_id: 'a', step: 1 }, 'same'), h, seen);
    assert.equal(await runLiveTool(call('get_recipe_step', { recipe_id: 'a', step: 1 }, 'same'), h, seen), null);
    const [item, create] = toolReplyEvents(first);
    assert.equal(item.item.type, 'function_call_output');
    assert.equal(item.item.call_id, 'same');
    assert.equal(JSON.parse(item.item.output).ok, true);
    assert.deepEqual(create, { type: 'response.create' });
    assert.equal(parseToolCall({ type: 'response.done' }), null);
    assert.equal(parseToolCall({ type: 'response.function_call_arguments.done', name: 'x', call_id: '../bad id' }), null);
  });
});

describe('Chloe photo requests', () => {
  it('offers a photo without starting a cook session or claiming to capture anything', async () => {
    const offered = [];
    const seen = new Set();
    const request = call('request_camera_capture', { subject: 'the diced onion' }, 'photo-1');
    const bridge = handlers({ cooking: undefined, requestPhoto: (subject) => {
      offered.push(subject);
      return { ok: true, executed: false, status: 'awaiting_cook_choice' };
    } });
    const result = await runLiveTool(request, bridge, seen);
    assert.deepEqual(result.output, { ok: true, executed: false, status: 'awaiting_cook_choice' });
    assert.equal(await runLiveTool(request, bridge, seen), null);
    assert.deepEqual(offered, ['the diced onion']);
  });

  it('asks for visible cues and keeps temperature separate from photo observations', () => {
    const { instructions } = voiceSessionConfig(null, 0, { mode: 'chloe' });
    assert.match(instructions, /dice size, browning/);
    assert.match(instructions, /thermometer reading/);
    assert.match(instructions, /skip jokes for safety/);
    assert.match(instructions, /Speak English/);
    assert.match(instructions, /explicitly asks you to speak another language/);
  });
});
