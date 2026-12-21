import assert from 'node:assert/strict';
import { makeAgentTools, resolveChloeLocalReply, runAgent } from '../agent.js';
import { naturalGreeting, chefLine } from '../../shared/chef-voice.js';
import { voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';

const scripted = () => {
  const sent = [];
  return {
    sent,
    chat: { completions: { create: async (request) => { sent.push(request); return { choices: [{ message: { content: 'should not run' } }] }; } } },
  };
};

describe('CHL-001 natural greeting', () => {
  const variations = ['Hey Chloe.', 'Hi Chloe', 'Hello', 'Yo Chloe', 'Good morning, Chloe', 'Chloe'];

  it('answers the example and five other greetings with one stable hello and no tools', async () => {
    const openai = scripted();
    for (const said of variations) {
      const local = resolveChloeLocalReply(said, { spoken: true });
      assert.equal(local.reply, naturalGreeting(said, { spoken: true }), said);
      assert.equal(local.reply, chefLine('hello', { asked: said, spoken: true }), said);
      assert.equal(local.reply, naturalGreeting(said, { spoken: true }), said);
      assert.equal(local.used.length, 0, said);
      assert.deepEqual(local.recipes, [], said);
      assert.deepEqual(local.actions, [], said);
      assert.equal(voiceTurnRoute(said).route, 'local', said);
      assert.equal(voiceTurnRoute(said).kind, 'greeting', said);
      const result = await runAgent({ openai, model: 'm', message: said, spoken: true, tools: { search_recipes: async () => { throw new Error('recipe search'); } } });
      assert.equal(result.reply, local.reply, said);
      assert.equal(result.used.length, 0, said);
    }
    assert.equal(openai.sent.length, 0);
  });

  it('keeps a real cook or reconnect line instead of replacing it with a hello', () => {
    const step = 'Add the chopped onions and cook over medium heat until softened.';
    assert.equal(naturalGreeting('Hey Chloe', { contextual: step }), step);
    const back = 'I’m back. We’re still on the same task, with the same restrictions.';
    assert.equal(naturalGreeting('Hey', { contextual: back }), back);
  });

  it('does not greet through an interruption, a correction, silence, or a cooking ask', () => {
    for (const said of ['Hey Chloe, make jollof', 'Hey Chloe, how do I cook burgoo', 'No, I meant jollof', 'Stop talking.', '   ', '']) {
      assert.notEqual(voiceTurnRoute(said).kind, 'greeting', said);
      const local = resolveChloeLocalReply(said, { spoken: true });
      if (local) assert.notEqual(local.reply, naturalGreeting(said, { spoken: true }));
    }
    assert.equal(voiceTurnRoute('').route, 'ignore');
    assert.equal(voiceTurnRoute('   ').route, 'ignore');
    assert.equal(resolveChloeLocalReply('Hey Chloe, make jollof'), null);
  });

  it('does not replace a failed model call with the greeting', async () => {
    const openai = { sent: 0, chat: { completions: { create: async () => { openai.sent += 1; throw new Error('voice model unavailable'); } } } };
    const tools = makeAgentTools({ searchRecipes: async () => [], getRecipe: async () => null });
    const result = await runAgent({ openai, model: 'm', message: 'Hey Chloe, make jollof', spoken: true, tools });
    assert.match(result.reply, /Jollof/);
    assert.notEqual(result.reply, naturalGreeting('Hey Chloe, make jollof', { spoken: true }));
    assert.equal(openai.sent, 0);
  });
});
