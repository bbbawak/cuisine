import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runAgent } from '../agent.js';
import { voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';
import { groceryPriceIntent } from '../../shared/grocery-prices.js';
import { applyNamedTimers } from '../../shared/chloe-voice-pack.js';
import { SESSION_GAP_MS, resumeAfterDisconnect } from '../../shared/chloe-production.js';
import { acceptTranscript, commandsAfterTranscript, playbackInterruptEvents, traceVoicePlayback, voiceCaptureStillOpen, VOICE_CAPTURE_MINUTES } from '../../shared/voice-session-clock.js';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';
import { voiceSessionConfig } from '../voice-realtime.js';

const openai = { chat: { completions: { create: async () => { throw new Error('MODEL'); } } } };
const lentil = { id: 'lentil', title: 'Red lentil soup', ingredients: ['red lentils', 'onion'], steps: ['Simmer the lentils.'] };
const tools = {
  search_recipes: async () => ({ recipes: [lentil, { id: 'cornchaff', title: 'Corn Chaff' }] }),
  get_recipe: async ({ recipe_id }) => recipe_id === 'mbongotchobi'
    ? { id: 'mbongotchobi', title: 'Mbongo Tchobi', ingredients: ['fish', 'mbongo spice'], steps: ['Simmer the fish.'] }
    : lentil,
};

describe('15-phase voice pack', () => {
  it('keeps a hearing check free of recipe lookup and then takes Wednesday dinner', async () => {
    const hear = await runAgent({ openai, model: 'm', message: 'Can you hear me?', spoken: true, tools });
    assert.equal(hear.reply, 'Yep, I can hear you.');
    assert.deepEqual(hear.used, []);
    const day = await runAgent({ openai, model: 'm', message: 'Actually, Wednesday dinner.', tools });
    assert.match(day.reply, /Wednesday dinner/);
    assert.equal(day.chefTurn.constraints.meal, 'dinner');
    assert.deepEqual(day.used, []);
    assert.equal(voiceTurnRoute('Actually, Wednesday dinner.').route, 'local');
  });

  it('narrows a vegetarian no-oven meal from a published card', async () => {
    const meal = await runAgent({ openai, model: 'm', message: 'Something vegetarian for two, no oven.', tools });
    assert.match(meal.reply, /Red lentil soup/);
    assert.equal(meal.chefTurn.constraints.guests, 2);
    assert.equal(meal.chefTurn.constraints.gearMissing, 'oven');
    assert.equal(meal.used[0], 'search_recipes');
  });

  it('carries the grocery item, stores, and ZIP into a walk-in check', async () => {
    const priceComparison = async () => ({ speech: 'Current online listing $3.99. No branch price verified.', comparison: {} });
    const first = await runAgent({ openai, model: 'm', priceComparison, message: 'Compare cranberry juice, 64 ounces, at Kroger and Walmart near 30253.', tools });
    assert.equal(first.chefTurn.zip, '30253');
    assert.match(first.chefTurn.item, /cranberry/i);
    assert.ok(first.chefTurn.stores.includes('Kroger'));
    const walk = groceryPriceIntent('How much if I walk in?', {
      sessionZip: first.chefTurn.zip,
      rememberedItem: first.chefTurn.item,
      rememberedStores: first.chefTurn.stores,
      dealActive: true,
    });
    assert.equal(walk.channel, 'in-store');
    assert.equal(walk.zip, '30253');
    assert.match(walk.item, /cranberry/i);
    assert.deepEqual([...walk.stores].sort(), ['Kroger', 'Walmart']);
    const followed = await runAgent({
      openai, model: 'm', priceComparison, message: 'How much if I walk in?', tools,
      context: { lastTurn: first.chefTurn },
    });
    assert.equal(followed.chefTurn.channel, 'in-store');
    assert.equal(followed.chefTurn.zip, '30253');
    assert.match(followed.reply, /online listing \$3\.99/);
    assert.match(followed.reply, /No branch price verified/);
  });

  it('does not invent coupons, spending, stock changes, or a checkout total', async () => {
    const coupon = await runAgent({ openai, model: 'm', message: 'Any coupons for flour at Kroger?', tools });
    assert.equal(coupon.chefTurn.item, 'flour');
    assert.deepEqual(coupon.chefTurn.stores, ['Kroger']);
    const one = await runAgent({ openai, model: 'm', message: 'Does the buy-two deal apply if I only need one?', tools });
    assert.match(one.reply, /couldn’t verify whether one/);
    const spent = await runAgent({ openai, model: 'm', message: 'How much did I spend on groceries last month?', tools });
    assert.match(spent.reply, /won’t give a total/);
    const twice = await runAgent({ openai, model: 'm', message: 'I scanned that receipt twice. Did it double my total?', tools });
    assert.match(twice.reply, /won’t change a spending total/);
    const soon = await runAgent({ openai, model: 'm', message: 'Use my spinach and mushrooms before they go bad.', tools, pantry: [] });
    assert.match(soon.reply, /can’t confirm spinach and mushrooms/);
    assert.equal(soon.actions.length, 0);
    const half = await runAgent({ openai, model: 'm', message: 'I used half the spinach.', tools });
    assert.match(half.reply, /won’t change My Kitchen/);
    const budget = await runAgent({ openai, model: 'm', message: 'Dinner for four under $20, dairy-free.', tools });
    assert.match(budget.reply, /20-dollar basket/);
    const beans = { id: 'beans', title: 'Beans and Rice', servings: 2, steps: ['Simmer.'],
      ingredients: [{ name: 'black beans', amount: 1, unit: 'cup' }, { name: 'rice', amount: 1, unit: 'cup' }] };
    const swap = await runAgent({ openai, model: 'm', message: 'I already have rice. Swap the chicken for beans.',
      context: { lastTurn: budget.chefTurn },
      tools: { search_recipes: async () => ({ recipes: [beans] }), get_recipe: async () => beans },
    });
    assert.equal(swap.recipes[0].id, 'beans');
    assert.equal(swap.recipes[0].servings, 4);
    assert.deepEqual(swap.chefTurn.have, ['rice']);
    assert.equal(swap.chefTurn.constraints.diet, 'dairy-free');
    assert.match(swap.reply, /what ZIP code/i);
  });

  it('drafts Monday, then only Wednesday, and does not save the week', async () => {
    const { nextWeekMonday } = await import('../../shared/week-draft.js');
    const monday = await runAgent({ openai, model: 'm', message: 'Let’s plan next week. Start with Monday.', tools });
    assert.equal(monday.chefTurn.slots.monday.status, 'draft');
    assert.equal(monday.chefTurn.slots.monday.date, nextWeekMonday(new Date(), 'America/New_York'));
    assert.equal(monday.chefTurn.slots.wednesday.status, 'open');
    assert.equal(monday.chefTurn.saved, false);
    assert.equal(monday.actions.length, 0);
    const idea = await runAgent({ openai, model: 'm', spoken: true, message: 'What do you think I can eat?', context: { lastTurn: monday.chefTurn }, tools });
    assert.equal(idea.chefTurn.pendingIdea, 'monday');
    assert.equal(idea.chefTurn.slots.monday.recipeId, '');
    assert.equal(idea.chefTurn.saved, false);
    const wednesday = await runAgent({ openai, model: 'm', spoken: true, message: 'On Wednesday.', context: { lastTurn: idea.chefTurn }, tools });
    assert.equal(wednesday.chefTurn.slots.wednesday.recipeId, wednesday.recipes[0].id);
    assert.match(wednesday.reply, new RegExp(wednesday.recipes[0].title));
    assert.equal(wednesday.chefTurn.slots.monday.recipeId, '');
    assert.equal(wednesday.chefTurn.saved, false);
    const veg = await runAgent({ openai, model: 'm', message: 'Make it vegetarian.', context: { lastTurn: wednesday.chefTurn }, tools });
    assert.equal(veg.chefTurn.slots.wednesday.recipeId, wednesday.recipes[0].id);
    assert.equal(veg.chefTurn.slots.wednesday.vegetarian, true);
    assert.equal(veg.chefTurn.saved, false);
    assert.equal(veg.actions.length, 0);
  });

  it('starts named timers only with a duration and cancels one', async () => {
    const ask = await runAgent({ openai, model: 'm', message: 'Start a rice timer and a sauce timer.', tools });
    assert.match(ask.reply, /won’t start either/);
    const started = applyNamedTimers(null, { start: [{ label: 'Rice', seconds: 600 }, { label: 'Sauce', seconds: 480 }] });
    assert.equal(started.ok, true);
    assert.equal(started.timers.length, 2);
    const canceled = await runAgent({
      openai, model: 'm', message: 'Cancel the sauce timer.', tools,
      context: { lastTurn: { kind: 'timers', dinnerPlan: started.plan } },
    });
    assert.match(canceled.reply, /Sauce timer is canceled/);
    assert.match(canceled.reply, /rice timer is still running/i);
  });

  it('pauses, resumes the dish in Creole, and refuses visual doneness', async () => {
    const held = await runAgent({ openai, model: 'm', message: 'Hold on.', context: { lastTurn: { dish: 'Eru', recipeId: 'eru' } }, tools });
    assert.equal(held.chefTurn.dish, 'Eru');
    const back = await runAgent({ openai, model: 'm', message: 'Where were we? Pale kreyòl avè m.', context: { lastTurn: held.chefTurn }, tools });
    assert.match(back.reply, /Eru/);
    assert.equal(back.chefTurn.constraints.replyLanguage, 'ht');
    const sauce = await runAgent({ openai, model: 'm', message: 'Is this sauce splitting?', tools });
    assert.match(sauce.reply, /don’t have a photo/);
    const chicken = await runAgent({ openai, model: 'm', message: 'Is this chicken done?', tools });
    assert.match(chicken.reply, /165/);
    assert.doesNotMatch(chicken.reply, /it is done/i);
  });

  it('plans a party without a price, keeps a store, and does not order', async () => {
    const host = await runAgent({ openai, model: 'm', message: 'Four friends are coming at seven, $70, one guest is dairy-free.', tools });
    assert.match(host.reply, /Are you eating too/);
    const next = await runAgent({ openai, model: 'm', message: 'One more guest, same budget, only one oven.', context: { lastTurn: host.chefTurn }, tools });
    assert.match(next.reply, /one oven/i);
    const salty = await runAgent({ openai, model: 'm', message: 'My soup is too salty.', tools });
    assert.match(salty.reply, /taste again/);
    const fish = await runAgent({ openai, model: 'm', message: 'I want Bongo Chobi with fish.', tools });
    assert.match(fish.reply, /Mbongo Tchobi/);
    assert.match(fish.reply, /Fish is listed/);
    const breakfast = await runAgent({ openai, model: 'm', message: 'Give me a Cameroonian breakfast with corn.', tools });
    assert.match(breakfast.reply, /Corn Chaff/);
    assert.match(breakfast.reply, /won’t call it a breakfast/);
    const cart = await runAgent({ openai, model: 'm', message: 'Add what I’m missing to my Kroger cart.', tools });
    assert.match(cart.reply, /won’t say the cart changed/);
    const instacart = await runAgent({ openai, model: 'm', message: 'Send this list to Instacart.', tools });
    assert.match(instacart.reply, /won’t say the list was sent/);
    const order = await runAgent({ openai, model: 'm', message: 'Order those groceries.', tools });
    assert.match(order.reply, /won’t place that order/);
  });
});

describe('phase 1 voice session harness', () => {
  it('interrupts playback, ignores a duplicate transcript, and does not kill capture at eight minutes', () => {
    assert.deepEqual(playbackInterruptEvents(), [
      { type: 'response.cancel' },
      { type: 'output_audio_buffer.clear' },
    ]);
    const seen = new Set(['item-1']);
    assert.equal(acceptTranscript(seen, 'item-1', 'Stop talking.').reason, 'duplicate');
    assert.equal(acceptTranscript(seen, 'item-2', 'Where were we?').accept, true);
    for (const minutes of VOICE_CAPTURE_MINUTES) {
      assert.equal(voiceCaptureStillOpen({ connectionState: 'connected' }), true, String(minutes));
      assert.ok(minutes * 60 * 1000 >= SESSION_GAP_MS || minutes < 8);
    }
    assert.equal(voiceCaptureStillOpen({ trackEnded: true }), false);
    const config = voiceSessionConfig(null, 0, { mode: 'chloe' });
    assert.equal(config.audio.input.turn_detection.interrupt_response, false);
    assert.equal(config.audio.input.turn_detection.create_response, false);
    const admit = (text) => admitChloeAudio(text, {
      active: true,
      playbackRecent: true,
      spoken: 'I’d make Abacha for 2. Do you want something quick or something you can prep ahead?',
    });
    const playing = [
      { type: 'response.created' },
      { type: 'output_audio_buffer.started' },
      { type: 'input_audio_buffer.speech_started' },
      { type: 'input_audio_buffer.speech_stopped' },
    ];
    const providerFirst = traceVoicePlayback([
      ...playing,
      { type: 'conversation.item.input_audio_transcription.completed', transcript: "I'll see you." },
    ], { interruptResponse: true, createResponse: true, admit });
    assert.equal(providerFirst.browserCleared, false);
    assert.equal(providerFirst.providerClearedBeforeTranscript, true);
    assert.equal(providerFirst.trace.find((event) => event.type === 'output_audio_buffer.cleared').source, 'provider');
    for (const transcript of ["I'll see you.", 'Right now.']) {
      const traced = traceVoicePlayback([
        ...playing,
        { type: 'conversation.item.input_audio_transcription.completed', transcript },
      ], {
        interruptResponse: config.audio.input.turn_detection.interrupt_response,
        createResponse: config.audio.input.turn_detection.create_response,
        webrtcClearsBuffer: true,
        admit,
      });
      assert.equal(traced.browserCleared, false, transcript);
      assert.equal(traced.providerClearedBeforeTranscript, true, transcript);
      assert.deepEqual(traced.clientCommands, [{ type: 'response.create', resume: true }], transcript);
      assert.equal(traced.clientCommands.some((command) => command.type === 'output_audio_buffer.clear'), false, transcript);
    }
    for (const transcript of ['Something else.', 'Stop talking.']) {
      const traced = traceVoicePlayback([
        ...playing,
        { type: 'conversation.item.input_audio_transcription.completed', transcript },
      ], { interruptResponse: false, createResponse: false, webrtcClearsBuffer: true, admit });
      assert.deepEqual(traced.clientCommands, playbackInterruptEvents(), transcript);
      const heardAt = traced.trace.findIndex((event) => event.transcript === transcript);
      const clearAt = traced.trace.findIndex((event) => event.type === 'output_audio_buffer.clear' && event.source === 'client');
      assert.ok(clearAt > heardAt, transcript);
    }
    assert.deepEqual(commandsAfterTranscript({ admitted: false, earlierPlayback: true }), []);
    const session = { activeRecipeId: 'eru', goal: 'Make Eru' };
    assert.match(resumeAfterDisconnect(session, 7 * 60 * 1000).say, /same task/);
    assert.match(resumeAfterDisconnect(session, SESSION_GAP_MS + 1).say, /longer than eight minutes/);
  });
});
