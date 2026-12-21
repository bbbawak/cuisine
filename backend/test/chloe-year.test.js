import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { yearAsk } from '../../shared/chloe-year.js';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';
import { voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';
import { completeCookYear } from '../cook-year-turn.js';

const beef = {
  id: 'ndole',
  title: 'Ndole',
  servings: 6,
  description: 'Cameroonian bitterleaf stew with beef and groundnuts.',
  ingredients: [
    { name: 'Bitterleaf', amount: '500', unit: 'g' },
    { name: 'Beef stew meat', amount: '500', unit: 'g' },
    { name: 'Raw shelled groundnuts', amount: '400', unit: 'g' },
  ],
  steps: ['Boil the groundnuts until soft.'],
};
const shrimp = {
  id: 'ndole-shrimp',
  title: 'Cameroonian Ndolé with Shrimp and Fried Plantains',
  servings: 4,
  variant: 'Ndole with shrimp, served with fried plantain',
  ingredients: [
    { name: 'Bitterleaf', amount: '300', unit: 'g' },
    { name: 'Peanut butter', amount: '4', unit: 'tbsp' },
    { name: 'Shrimp', amount: '200', unit: 'g' },
    { name: 'Ripe plantain', amount: '2', unit: 'pcs' },
  ],
  steps: ['Boil the bitterleaf, then fry the plantains.'],
};
const tools = {
  async search_recipes() { return { recipes: [beef, shrimp] }; },
  async get_recipe({ recipe_id }) { return [beef, shrimp].find((recipe) => recipe.id === recipe_id); },
};

describe('chloe year voice', () => {
  it('routes the ndole dinner clock to the agent and names the plantain card', async () => {
    const said = 'Chloe, make Cameroonian Ndolé with fish and plantains for six. I have one burner free, and dinner is at seven.';
    const turn = interpretChefChatTurn(said);
    assert.equal(turn.packTool, 'cook-year');
    assert.equal(turn.line, '');
    assert.equal(voiceTurnRoute(said).route, 'agent');
    const cooked = await completeCookYear({ year: turn.year, previous: null, tools });
    assert.equal(cooked.recipes[0].id, 'ndole-shrimp');
    assert.equal(cooked.recipes[0].servings, 6);
    assert.match(cooked.reply, /plantain/i);
    assert.match(cooked.reply, /fish is not on this card/i);
    assert.match(cooked.reply, /one burner/i);
    assert.equal(cooked.chefTurn.actions.length, 0);
  });

  it('gives one first move when the fish is late', async () => {
    const said = 'The fish is running late, and the plantains are ready. What should I do first?';
    const previous = { cookYear: { title: 'Cameroonian Ndolé with Shrimp and Fried Plantains', step: 'Fry the plantains.' } };
    const year = yearAsk(said, previous);
    const cooked = await completeCookYear({ year, previous, tools });
    assert.match(cooked.reply, /Leave the plantains off the heat/);
    assert.match(cooked.reply, /Give the burner to the fish/);
    assert.equal(cooked.chefTurn.cookYear.focus, 'fish');
  });

  it('recovers a hard rice and a salty sauce before dinner', async () => {
    const cooked = await completeCookYear({
      year: yearAsk('The rice is still hard, the sauce is too salty, and we eat in 15 minutes.'),
      previous: null,
      tools,
    });
    assert.match(cooked.reply, /splash of hot water/);
    assert.match(cooked.reply, /Do not add salt/);
    assert.match(cooked.reply, /15 minutes/);
  });

  it('keeps a shared meal on one clock without inventing a card', async () => {
    const year = yearAsk('I want the fish, rice, and vegetables ready at seven. I have one oven and two burners.');
    const cooked = await completeCookYear({ year, previous: null, tools: { async search_recipes() { return { recipes: [] }; } } });
    assert.match(cooked.reply, /won’t invent/i);
  });

  it('asks about storage before using leftovers across meals', async () => {
    const cooked = await completeCookYear({
      year: yearAsk('Use up the spinach, half a cabbage, and cooked rice by Thursday.'),
      previous: null,
      tools,
    });
    assert.match(cooked.reply, /spinach/i);
    assert.match(cooked.reply, /refrigerator/);
    assert.equal(cooked.chefTurn.cookYear.saved, false);
  });

  it('separates a vegetarian finish from a peanut allergy', async () => {
    const cooked = await completeCookYear({
      year: yearAsk('Nine of us are eating. Two are vegetarian and one has a peanut allergy. I want one dinner.'),
      previous: null,
      tools,
    });
    assert.match(cooked.reply, /no peanut/);
    assert.match(cooked.reply, /separate pan/);
    assert.match(cooked.reply, /9 plates/);
  });

  it('opens the groundnut ndole and names the other version', async () => {
    const said = 'I want Cameroonian Ndolé with groundnuts. Show me the version I can make with what I have.';
    const cooked = await completeCookYear({ year: yearAsk(said), previous: null, tools });
    assert.equal(cooked.recipes[0].id, 'ndole');
    assert.match(cooked.reply, /groundnut|Bitterleaf/i);
    assert.match(cooked.reply, /adaptation/i);
  });

  it('keeps a family telling unsaved and estimated', async () => {
    const cooked = await completeCookYear({
      year: yearAsk("My aunt makes this by feel. I'll tell you what she does. Turn it into a recipe we can cook again."),
      previous: null,
      tools,
    });
    assert.match(cooked.reply, /estimate/);
    assert.match(cooked.reply, /original/);
    assert.equal(cooked.chefTurn.cookYear.saved, false);
  });

  it('names the expired timer and waits for the pan', async () => {
    const previous = { cookYear: { step: 'The onion is softening in the oil.' } };
    const cooked = await completeCookYear({
      year: yearAsk('My phone locked. The onion timer went off. Where was I?', previous),
      previous,
      tools,
    });
    assert.match(cooked.reply, /onion timer/);
    assert.match(cooked.reply, /softening/);
    assert.match(cooked.reply, /before I move you on/);
  });

  it('writes a handoff without opening the other phone', async () => {
    const previous = { cookYear: { step: 'The sauce is simmering.' } };
    const cooked = await completeCookYear({
      year: yearAsk("I have to leave. Tell my brother what's done and what's left.", previous),
      previous,
      tools,
    });
    assert.match(cooked.reply, /brother/);
    assert.match(cooked.reply, /won’t open his phone/);
    assert.match(cooked.reply, /simmering/);
  });

  it('asks for the dough photo before adding flour', async () => {
    const cooked = await completeCookYear({
      year: yearAsk('Look at this dough. Should I add more flour?'),
      previous: null,
      tools,
    });
    assert.match(cooked.reply, /need the photo/);
    assert.match(cooked.reply, /one teaspoon/);
    assert.equal(cooked.chefTurn.cookYear.seen, false);
  });

  it('reads a label only after it is visible and keeps the pantry in review', async () => {
    const cooked = await completeCookYear({
      year: yearAsk('Does this coconut cream work in the recipe? Read the label.'),
      previous: null,
      tools,
    });
    assert.match(cooked.reply, /coconut cream/);
    assert.match(cooked.reply, /review/);
    assert.equal(cooked.chefTurn.cookYear.saved, false);
  });

  it('compares two stores without a guessed total', async () => {
    const cooked = await completeCookYear({
      year: yearAsk('Is taco night cheaper at Kroger or Walmart if I already have rice and beans?'),
      previous: null,
      tools,
    });
    assert.match(cooked.reply, /Kroger and Walmart/);
    assert.match(cooked.reply, /rice and beans stay off/);
    assert.match(cooked.reply, /unknown/);
    assert.equal(cooked.chefTurn.awaitingZip, true);
  });

  it('rebuilds the plan and waits to save', async () => {
    const previous = { cookYear: { servings: 4, title: 'Ndole' } };
    const cooked = await completeCookYear({
      year: yearAsk('Two more people are coming, the grill is out, and I still have $70.', previous),
      previous,
      tools,
    });
    assert.match(cooked.reply, /6 servings/);
    assert.match(cooked.reply, /grill/);
    assert.match(cooked.reply, /\$70/);
    assert.match(cooked.reply, /confirm/);
    assert.equal(cooked.chefTurn.cookYear.saved, false);
  });

  it('teaches the fold and returns to the same step', async () => {
    const cooked = await completeCookYear({
      year: yearAsk("Show me what 'fold gently' means while I'm making this."),
      previous: { cookYear: { step: 'Fold the batter.' } },
      tools,
    });
    assert.match(cooked.reply, /spatula/);
    assert.match(cooked.reply, /same step/);
  });

  it('refuses a tuesday repeat it cannot retrieve', async () => {
    const cooked = await completeCookYear({
      year: yearAsk('Make last Tuesday’s dinner again. The kids liked it with less heat.'),
      previous: null,
      tools,
    });
    assert.match(cooked.reply, /won’t invent/);
  });

  it('applies less heat only after asking how long it lasts', async () => {
    const previous = { dish: 'Ndole', cookYear: { title: 'Ndole' } };
    const cooked = await completeCookYear({
      year: yearAsk('Make last Tuesday’s dinner again. The kids liked it with less heat.', previous),
      previous,
      tools,
    });
    assert.match(cooked.reply, /less heat tonight/);
    assert.match(cooked.reply, /tonight only/);
  });
});
