import assert from 'node:assert/strict';
import { resolveChloeLocalReply, runAgent } from '../agent.js';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';
import { voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';
import { findTechnique } from '../../shared/techniques.js';

const scripted = () => {
  const sent = [];
  return { sent, chat: { completions: { create: async (request) => { sent.push(request); return { choices: [{ message: { content: 'should not run' } }] }; } } } };
};

const prior = { kind: 'recipe', dish: 'Jollof', constraints: { country: 'CM', countryName: 'Cameroon', diet: 'vegetarian', minutes: 30 } };

describe('CHL-021 intent is not a recipe name', () => {
  const questions = ['What time is it?', 'Who won the game?', 'Tell me a joke', 'What is the capital of France?', 'Set a timer for 10 minutes', 'Can you help me tell if it is raining?'];

  it('keeps unrelated questions off the recipe lookup, including five variations', async () => {
    const openai = scripted();
    for (const said of questions) {
      const turn = interpretChefChatTurn(said, { previous: prior });
      assert.equal(turn.kind, 'chat', said);
      assert.equal(turn.mode, 'general', said);
      assert.equal(turn.dish, undefined, said);
      assert.equal(turn.constraints.countryName, 'Cameroon', said);
      assert.equal(turn.constraints.diet, 'vegetarian', said);
      assert.match(turn.line, /won’t look up a dish/i, said);
      const local = resolveChloeLocalReply(said, { previous: prior, spoken: true });
      assert.equal(local.used.length, 0, said);
      assert.deepEqual(local.recipes, [], said);
      assert.equal(local.actions.length, 0, said);
      if (!/raining/i.test(said)) assert.equal(voiceTurnRoute(said, { previous: prior }).kind, 'general', said);
      const result = await runAgent({ openai, model: 'm', message: said, spoken: true, context: { lastTurn: prior }, tools: { search_recipes: async () => { throw new Error('recipe search'); } } });
      if (/raining/i.test(said)) assert.match(result.reply, /ZIP code/i, said);
      else assert.equal(result.reply, turn.line, said);
      assert.equal(result.used.length, 0, said);
    }
    assert.equal(openai.sent.length, 0);
    assert.equal(voiceTurnRoute('Is it raining?').kind, 'repair');
  });

  it('answers a technique from the written guide and still opens a named dish', () => {
    const saute = findTechnique('sauté');
    for (const said of ['What does sauté mean?', 'How do I sauté?', 'Explain sauté']) {
      const turn = interpretChefChatTurn(said);
      assert.equal(turn.mode, 'technique', said);
      assert.equal(turn.dish, undefined, said);
      assert.match(turn.line, new RegExp(saute.how.slice(0, 24), 'i'), said);
      assert.equal(turn.line.includes(saute.ready), true, said);
      assert.equal(resolveChloeLocalReply(said).actions.length, 0, said);
    }
    const jollof = interpretChefChatTurn('How do I cook jollof?');
    assert.equal(jollof.kind, 'recipe');
    assert.match(jollof.dish, /^jollof$/i);
    const yassa = interpretChefChatTurn('I want Yassa Poulet for four');
    assert.equal(yassa.kind, 'recipe');
    assert.match(yassa.dish, /Yassa Poulet/);
    const named = interpretChefChatTurn('What is jollof?');
    assert.equal(named.kind, 'recipe');
    assert.match(named.dish, /jollof/i);
  });

  it('does not turn a correction, a greeting, or an unknown technique into a dish', async () => {
    assert.notEqual(interpretChefChatTurn('Hey Chloe').kind, 'recipe');
    assert.equal(interpretChefChatTurn('Can you hear me?').mode, 'mic_check');
    const correction = interpretChefChatTurn('No, what time is it?', { previous: prior });
    assert.notEqual(correction.dish, 'No, what time is it');
    assert.notEqual(correction.kind, 'recipe');
    const missing = interpretChefChatTurn('What does flambé mean?');
    assert.equal(missing.mode, 'general');
    assert.equal(missing.dish, undefined);
    const missed = await runAgent({
      openai: scripted(),
      model: 'm',
      message: 'How do I cook jollof?',
      tools: { search_recipes: async () => [], get_recipe: async () => null, seen: new Map() },
    });
    assert.match(missed.reply, /couldn’t load a usable/i);
    assert.equal(missed.recipes.length, 0);
    assert.equal(missed.chefTurn.dish, 'Jollof');
  });
});
