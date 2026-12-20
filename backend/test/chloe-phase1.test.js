import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runAgent } from '../agent.js';
import { voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';
import { voiceSessionConfig } from '../voice-realtime.js';
import { transcriptionUpdate } from '../../shared/chloe-transcription.js';
import { SESSION_GAP_MS, resumeAfterDisconnect } from '../../shared/chloe-production.js';

const prior = { kind: 'recipe', dish: 'Eru', cuisine: 'Cameroonian', recipeId: 'eru' };

describe('phase 1 conversation', () => {
  it('answers a greeting and a joke without a recipe search', async () => {
    const hear = await runAgent({ message: 'Hey, Chloe. Can you hear me?', context: { lastTurn: prior }, spoken: true });
    assert.equal(hear.reply, 'Yep, I can hear you.');
    assert.deepEqual(hear.used, []);
    assert.equal(hear.recipes.length, 0);
    const hungry = await runAgent({ message: 'Are you hungry?', context: { lastTurn: prior } });
    assert.match(hungry.reply, /I don’t get hungry/);
    assert.equal(hungry.chefTurn.recipeId, prior.recipeId);
    for (const ask of ['Are you hungry?', 'Hello, are you hungry?']) {
      assert.deepEqual(voiceTurnRoute(ask, { previous: prior }), { route: 'local', kind: 'hunger-banter' });
    }
    assert.deepEqual(hungry.used, []);
  });

  it('waits, recalls the open dish, and switches to Creole without a search', async () => {
    const wait = await runAgent({ message: 'Um... wait a second.', context: { lastTurn: prior } });
    assert.equal(wait.reply, 'I’m here. Take your time.');
    assert.deepEqual(wait.used, []);
    for (const request of ['Um... wait a second.', 'Wait a second.']) {
      assert.deepEqual(voiceTurnRoute(request, { previous: prior }), { route: 'local', kind: 'quiet-wait' });
    }
    const back = await runAgent({ message: 'Where were we?', context: { lastTurn: prior } });
    assert.match(back.reply, /Eru/);
    assert.equal(back.chefTurn.dish, 'Eru');
    const creole = await runAgent({ message: 'Ann pale kreyòl.', context: { lastTurn: prior } });
    assert.match(creole.reply, /kreyòl/);
    assert.match(creole.reply, /Eru/);
    assert.equal(creole.chefTurn.constraints.replyLanguage, 'ht');
    assert.deepEqual(creole.used, []);
  });

  it('stops speech without dropping the dish, and asks for a city instead of a pantry search', async () => {
    const stop = await runAgent({ message: 'Stop talking.', context: { lastTurn: prior } });
    assert.equal(stop.reply, 'Okay. I’ll stop.');
    assert.equal(stop.chefTurn.dish, 'Eru');
    assert.equal(stop.chefTurn.mode, 'paused-speech');
    const weather = await runAgent({ message: "What's the weather in my city?", context: { lastTurn: prior }, tools: { search_recipes: async () => { throw new Error('search'); } } });
    assert.match(weather.reply, /ZIP code/i);
    assert.deepEqual(weather.used, []);
    assert.doesNotMatch(weather.reply, /pantry|fridge/i);
  });

  it('keeps an English transcript unless the cook asked for Creole or French, and records the eight-minute gap', () => {
    assert.equal(voiceSessionConfig(null, 0, { mode: 'chloe' }).audio.input.transcription.language, 'en');
    assert.equal(voiceSessionConfig(null, 0, { mode: 'chloe', context: { replyLanguage: 'ht' } }).audio.input.transcription.language, undefined);
    const creoleUpdate = transcriptionUpdate({ language: 'ht' });
    assert.equal(creoleUpdate.session.audio.input.transcription.language, undefined);
    assert.equal(creoleUpdate.session.audio.input.transcription.prompt, undefined);
    const frenchUpdate = transcriptionUpdate({ language: 'fr', cuisine: 'Senegalese' });
    assert.equal(frenchUpdate.session.audio.input.transcription.language, undefined);
    assert.match(frenchUpdate.session.audio.input.transcription.prompt, /Chebujen/);
    assert.equal(transcriptionUpdate({ language: 'en' }), null);
    const hinted = voiceSessionConfig(null, 0, { mode: 'chloe', context: { cuisine: 'Senegalese' } }).audio.input.transcription;
    assert.equal(hinted.language, 'en');
    assert.match(hinted.prompt, /Chebujen/);
    assert.match(hinted.prompt, /Thieboudienne/);
    assert.doesNotMatch(hinted.prompt, /ChatGPT/);
    const senegal = voiceSessionConfig(null, 0, { mode: 'chloe', context: { cuisine: 'Senegal' } }).audio.input.transcription;
    assert.match(senegal.prompt, /Chebujen/);
    assert.doesNotMatch(senegal.prompt, /ChatGPT/);
    assert.equal(voiceSessionConfig(null, 0, { mode: 'chloe' }).audio.input.transcription.prompt, undefined);
    assert.equal(SESSION_GAP_MS, 8 * 60 * 1000);
    const session = { goal: 'Make Eru', constraints: ['no peanuts'], activeRecipeId: 'eru' };
    assert.match(resumeAfterDisconnect(session, SESSION_GAP_MS + 1).say, /longer than eight minutes/);
    assert.match(resumeAfterDisconnect(session, 60_000).say, /same task/);
  });
});
