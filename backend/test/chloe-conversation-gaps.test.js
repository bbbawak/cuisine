import assert from 'node:assert/strict';
import { resolveChloeLocalReply, runAgent } from '../agent.js';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';
import { foodMethodQuestion, foodsToUse, foodTalk, usesFood } from '../../shared/cooking-intent.js';
import { needsTrustedStage1Lookup, voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';

// Four faults heard in a long spoken conversation on the live site, December 30, 2026.
const steak = 'A thermometer gives you the most accurate result.';
const hears = (said) => admitChloeAudio(said, { active: true, spoken: steak, playbackRecent: false });
const route = (said) => voiceTurnRoute(said, { previous: null });

describe('Chloe conversation gaps', () => {
  it('answers a question that starts with thanks', () => {
    for (const said of ['Thank you. What should I serve with it?', 'Thanks, how long do I rest it?', 'Thank you so much. How do I make rice?', 'What should I serve with it?']) {
      assert.equal(hears(said), true, said);
      assert.equal(foodTalk(said), true, said);
      assert.equal(route(said).route === 'local', false, said);
    }
    assert.equal(hears('Thanks for picking up the kids'), false);
    assert.equal(foodTalk('Thanks. What time is the game?'), false);
  });
  it('explains a bare method but cooks a named food', () => {
    for (const said of ['How do I boil eggs?', 'Hi Chloe, how do I boil eggs?', 'How do I roast a chicken?', 'How long do I boil potatoes?', 'How to fry an egg']) {
      assert.notEqual(route(said).kind, 'technique', said);
      assert.equal(resolveChloeLocalReply(said), null, said);
    }
    for (const said of ['How do I boil?', 'What does boil mean?', 'How do I deglaze a pan?', 'How do I dice an onion?']) assert.equal(route(said).kind, 'technique', said);
    assert.equal(foodMethodQuestion('How do I boil it?'), false);
  });
  it('reads the foods named, and leaves pantry and limited requests alone', () => {
    assert.deepEqual(foodsToUse('Hi Chloe, what can I make with chicken and rice?'), ['chicken', 'rice']);
    assert.deepEqual(foodsToUse('What can I cook with eggs, potatoes and cheese?'), ['eggs', 'potatoes', 'cheese']);
    for (const said of ['What can I make with my pantry?', 'What can I cook with what I have?', 'What can I make with rice under 30 minutes?', 'What can I make?']) assert.deepEqual(foodsToUse(said), [], said);
    assert.equal(usesFood({ ingredients: [{ name: 'Boneless chicken thighs' }] }, 'chicken'), true);
    assert.equal(usesFood({ ingredients: [{ name: 'Chicken stock' }] }, 'chicken'), false);
    assert.equal(usesFood({ ingredients: ['Large egg'] }, 'eggs'), true);
  });
  it('offers only recipes that contain every named food', async () => {
    const said = 'Hi Chloe, what can I make with chicken and rice?';
    assert.equal(needsTrustedStage1Lookup(said), true);
    const book = { a: { id: 'a', title: 'Chicken Rice Test', ingredients: [{ name: 'chicken thighs' }, { name: 'long-grain rice' }] }, b: { id: 'b', title: 'Bean Rice Test', ingredients: [{ name: 'beans' }, { name: 'rice' }, { name: 'chicken stock' }] },
      c: { id: 'c', title: 'Conflict Test', householdConflict: 'peanut', ingredients: [{ name: 'chicken' }, { name: 'rice' }] } };
    const tools = { seen: new Map(), search_recipes: async () => ({ recipes: Object.values(book) }), get_recipe: async ({ recipe_id }) => book[recipe_id] };
    const out = await runAgent({ openai: null, model: '', message: said, tools, spoken: true });
    assert.deepEqual(out.recipes.map((recipe) => recipe.id), ['a']);
    assert.match(out.reply, /Chicken Rice Test/);
    assert.doesNotMatch(out.reply, /lentil|quesadilla/i);
  });
  it('still gives ideas when no food is named', () => {
    assert.match(resolveChloeLocalReply('What do you think I can eat?').reply, /egg fried rice/i);
  });
});
