import assert from 'node:assert/strict';
import { runAgent, resolveChloeLocalReply } from '../agent.js';
import { weatherForPlace } from '../chloe-weather.js';
import { topicAside } from '../../shared/chloe-production.js';
import { voiceTurnRoute, needsTrustedStage1Lookup } from '../../shared/chloe-voice-stage1.js';
import { groceryOrderSpeech, groceryOrderIntent } from '../../shared/grocery-order.js';
import { CHLOE_REPLY_LANGUAGE } from '../../shared/chloe-handsfree.js';
import { groceryPriceIntent } from '../../shared/grocery-prices.js';
import { cookHowReply, embeddedStepCoach, nearestStoreSpeech } from '../../shared/chloe-turn-repair.js';
import { naturalGreeting } from '../../shared/chef-voice.js';

const senegal = { kind: 'recipe', dish: 'Thieboudienne', cuisine: 'Senegalese', recipeId: 'thieboudienne' };
const yassa = { id: 'yassa', title: 'Yassa Poulet', cuisine: 'Senegalese', minutes: 50, image: '', source: 'catalog', ingredients: ['Chicken 1 lb', 'Onion 2 cup'], steps: ['Simmer the chicken and onions until the onions are soft.'] };
const thieb = { id: 'thieboudienne', title: 'Senegalese Thiéboudienne', cuisine: 'Senegalese' };
const spaghetti = { id: 'spaghetti', title: 'Spaghetti', cuisine: 'Italian' };
const soup = { id: 'carrot-ginger', title: 'Carrot ginger soup', cuisine: 'American', image: '', source: 'generated', aiGenerated: true, ingredients: ['Carrot 4 pcs', 'Ginger 1 tbsp'], steps: ['Simmer the carrots until soft, then blend.'] };

function kit(recipes) {
  return {
    search_recipes: async () => ({ recipes }),
    get_recipe: async ({ recipe_id }) => recipes.find((recipe) => recipe.id === recipe_id) || null,
    write_recipe: async ({ dish }) => ({ ...soup, title: dish }),
  };
}

describe('Chloe transcript repair', () => {
  it('answers a hearing check and a later hey without a recipe search', () => {
    const heard = resolveChloeLocalReply('Can you hear me?', { spoken: true });
    assert.match(heard.reply, /hear/i);
    assert.equal(heard.used.length, 0);
    assert.equal(voiceTurnRoute('Can you hear me?').route, 'local');
    assert.equal(needsTrustedStage1Lookup('Can you hear me?'), false);
    const hey = resolveChloeLocalReply('Hey', { previous: { kind: 'recipe', dish: 'spaghetti' }, spoken: true });
    assert.equal(hey.reply, naturalGreeting('Hey', { spoken: true }));
    assert.doesNotMatch(hey.reply, /spaghetti|\$\d|order was placed/i);
    assert.equal(hey.used.length, 0);
    assert.equal(voiceTurnRoute('Hey', { previous: senegal }).route, 'local');
    assert.match(CHLOE_REPLY_LANGUAGE, /only when the person explicitly asks/);
    assert.match(CHLOE_REPLY_LANGUAGE, /Never mention language/);
  });

  it('keeps Senegalese food when the cook asks for something else', async () => {
    const result = await runAgent({
      message: 'Pick something else',
      context: { lastTurn: senegal },
      tools: kit([thieb, spaghetti, yassa]),
    });
    assert.equal(result.recipes[0].id, 'yassa');
    assert.equal(result.actions.length, 0);
    assert.match(result.reply, /Yassa Poulet/);
    assert.match(result.reply, /won’t start cooking/);
    assert.doesNotMatch(result.reply, /spaghetti|boiling/i);
    assert.ok(result.chefTurn.rejectedDishes.some((name) => /thieboudienne/i.test(name)));
  });

  it('stops a rejected dish instead of continuing it', async () => {
    const result = await runAgent({
      message: 'No',
      context: { lastTurn: { kind: 'recipe', dish: 'Carrot soup', recipeId: 'carrot-soup', cuisine: 'American' } },
      tools: kit([]),
    });
    assert.equal(result.actions.length, 0);
    assert.equal(result.recipes.length, 0);
    assert.match(result.reply, /won’t cook Carrot soup/);
    assert.doesNotMatch(result.reply, /boiling|first,/i);
    assert.equal(result.chefTurn.mode, 'stopped');
  });

  it('shows a missing soup as a labeled draft and does not start cooking', async () => {
    const result = await runAgent({
      message: 'Show me the carrot ginger soup',
      tools: kit([]),
    });
    assert.equal(result.used[0], 'write_recipe');
    assert.equal(result.actions.length, 0);
    assert.match(result.reply, /not kitchen-tested/);
    assert.match(result.reply, /won’t start cooking/);
    assert.equal(result.recipes[0].title, 'carrot ginger soup');
  });

  it('asks for a ZIP before looking for a store, and does not invent a price', async () => {
    const result = await runAgent({ message: 'Where can I buy chicken?', tools: kit([]) });
    assert.deepEqual(result.used, ['grocery_prices']);
    assert.equal(result.actions.length, 0);
    assert.match(result.reply, /ZIP/);
    assert.doesNotMatch(result.reply, /\$\d/);
    assert.equal(result.chefTurn.item, 'chicken');
    assert.equal(voiceTurnRoute('Where can I buy chicken?').route, 'agent');
  });

  it('uses a place forecast for McDonough and reports a provider failure without a fake temperature', async () => {
    const intent = topicAside("What's the weather in McDonough, Georgia?");
    assert.equal(intent.place, 'mcdonough');
    assert.equal(intent.region, 'georgia');
    assert.equal(intent.zip, '');
    const periods = [{ startTime: '2026-11-22T21:00:00-05:00', endTime: '2026-11-22T22:00:00-05:00', temperature: 52, temperatureUnit: 'F', shortForecast: 'Clear' }];
    const fetcher = async (url) => Response.json(String(url).includes('open-meteo')
      ? { results: [{ name: 'McDonough', admin1: 'Georgia', country_code: 'US', latitude: 33.4, longitude: -84.1 }] }
      : String(url).includes('/points/')
        ? { properties: { forecastHourly: 'https://api.weather.gov/gridpoints/FFC/12,22/forecast/hourly', timeZone: 'America/New_York' } }
        : { properties: { periods } });
    const live = await weatherForPlace('mcdonough', 'georgia', false, fetcher, new Date('2026-11-23T02:30:00Z'));
    assert.match(live.say, /McDonough/);
    assert.match(live.say, /52°F this hour/);
    const spoken = await runAgent({
      message: "What's the weather in McDonough, Georgia?",
      tools: kit([]),
      forecastPlace: async () => live,
    });
    assert.deepEqual(spoken.used, ['weather']);
    assert.match(spoken.reply, /52°F/);
    const failed = await runAgent({
      message: "What's the weather in McDonough, Georgia?",
      tools: kit([]),
      forecastPlace: async () => { const error = new Error('down'); error.code = 'unavailable'; throw error; },
    });
    assert.match(failed.reply, /couldn’t get a current forecast/);
    assert.doesNotMatch(failed.reply, /\d+°/);
    assert.equal(voiceTurnRoute("What's the weather in McDonough, Georgia?").route, 'agent');
  });

  it('answers the open cooking step and a milk deal without opening the kitchen', async () => {
    const step = embeddedStepCoach("I'm on step 2 of Scrambled eggs with tomato, for 3 servings. The step says: Add the beaten eggs and stir over medium-low heat until just set. Start with that instruction, in one or two short sentences.");
    assert.equal(step.instruction, 'Add the beaten eggs and stir over medium-low heat until just set');
    const doubled = embeddedStepCoach("I'm on step 1 of Scrambled eggs with tomato, for 3 servings. The step says: Cook the onion and tomato in the oil with the salt until the tomato is soft.. Start with that instruction, in one or two short sentences.");
    assert.equal(doubled.instruction, 'Cook the onion and tomato in the oil with the salt until the tomato is soft');
    const shorter = embeddedStepCoach("I'm on step 2 of Scrambled eggs with tomato. The step says: Add the beaten eggs and stir over medium-low heat until just set. Start with that instruction.");
    assert.equal(shorter.instruction, 'Add the beaten eggs and stir over medium-low heat until just set');
    assert.match(cookHowReply({ title: 'Kentucky-Style Burgoo', servings: 8, steps: ['Cut the beef, pork, and chicken into even pieces.'] }, { howTo: true, servings: 8 }), /step 1 for 8/);
    assert.match(cookHowReply({ title: 'Kentucky-Style Burgoo', servings: 8, steps: [] }, { howTo: true, servings: 8 }), /won’t invent/);
    const deal = groceryPriceIntent('deal for milk');
    assert.equal(deal.item, 'milk');
    assert.equal(deal.kind, 'need-zip');
    const result = await runAgent({ message: 'deal for milk', tools: kit([]) });
    assert.deepEqual(result.used, ['grocery_prices']);
    assert.match(result.reply, /ZIP/);
    assert.doesNotMatch(result.reply, /Digital Kitchen|Refrigerator|Pantry/);
    assert.notEqual(result.chefTurn?.kind, 'pantry');
  });

  it('names the nearest Kroger for a ZIP and does not switch to the open recipe', async () => {
    const asked = await runAgent({ message: 'What is the closest Kroger?', tools: kit([]) });
    assert.equal(asked.chefTurn.kind, 'nearest-store');
    assert.match(asked.reply, /ZIP/);
    assert.doesNotMatch(asked.reply, /burgoo|price/i);
    const found = await runAgent({
      message: '30253',
      context: { lastTurn: asked.chefTurn },
      tools: kit([]),
      locateStores: async () => ({ places: [{ label: 'Kroger · 100 Main St · McDonough' }], connected: { kroger: true } }),
    });
    assert.match(found.reply, /100 Main St/);
    assert.doesNotMatch(found.reply, /burgoo|Digital Kitchen|grocery list/i);
    assert.match(nearestStoreSpeech({ store: 'Kroger', zip: '30253', places: [], connected: false }), /isn’t connected/);
    assert.equal(topicAside('can you help me tell if it is raining').kind, 'weather');
  });

  it('does not claim a Kroger order was placed', () => {
    const intent = groceryOrderIntent('Add it to my Kroger cart');
    assert.equal(intent.kind, 'open-kroger-review');
    const speech = groceryOrderSpeech({ intent, kroger: false, listReady: true });
    assert.match(speech, /will not claim an order was placed|does not place/i);
    assert.doesNotMatch(speech, /order placed|payment confirmed/i);
  });
});
