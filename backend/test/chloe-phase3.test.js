import assert from 'node:assert/strict';
import { phase3Ask, phase3CreoleAck, phase3CreoleStep, phase3DiscoveryLine, phase3EruLine, phase3MbongoLine, phase3PantryLine, phase3Second, phase3Shortlist } from '../../shared/chloe-phase3.js';

const lunch = (partial) => ({ meals: ['lunch'], minutes: 15, equipment: ['Pan'], ingredients: [], steps: ['Cook it on the stove.'], ...partial });

describe('Phase 3 recipe discovery', () => {
  const recipes = [
    lunch({ id: 'beans', title: 'Beans on Toast', minutes: 7, equipment: ['toaster', 'saucepan'], servings: 2, cuisine: 'British' }),
    lunch({ id: 'toast', title: 'Cheese on Toast', equipment: ['oven'], ingredients: [{ name: 'Cheese' }] }),
    lunch({ id: 'chickpea', title: 'Chickpea and Herb Salad', equipment: ['Mixing bowl'], ingredients: [{ name: 'Cooked chickpeas' }, { name: 'Tomato' }], servings: 4 }),
    lunch({ id: 'egg', title: 'Egg Drop Soup', ingredients: [{ name: 'chicken broth' }, { name: 'eggs' }] }),
    lunch({ id: 'gammon', title: 'Gammon and Eggs', ingredients: [{ name: 'Gammon' }, { name: 'Eggs' }] }),
    lunch({ id: 'caprese', title: 'Caprese Salad', ingredients: [{ name: 'Tomato' }, { name: 'Mozzarella' }], servings: 2 }),
  ];

  it('recognizes the spoken Creole switch and acknowledges the active dish in Creole', () => {
    for (const message of ['Ann pale kreyòl.', 'Hey Chloé, an pale kreyòl?']) {
      assert.equal(phase3Ask(message)?.constraints.replyLanguage, 'ht');
    }
    assert.equal(phase3CreoleAck({ title: 'Jollof Rice' }), 'Dakò. N ap kontinye an kreyòl sou Jollof Rice.');
  });

  it('041 keeps lunch, 15 minutes, and no oven', () => {
    const ask = phase3Ask('What should I make for lunch? I have 15 minutes and no oven.');
    assert.equal(ask.id, '041');
    assert.equal(ask.constraints.minutes, 15);
    assert.deepEqual(ask.constraints.gearMissing, ['oven']);
    const choices = phase3Shortlist(recipes);
    assert.deepEqual(choices.map((recipe) => recipe.id), ['beans', 'chickpea', 'egg']);
    assert.match(phase3DiscoveryLine(choices), /Beans on Toast/);
    assert.match(phase3DiscoveryLine(choices), /7 minutes/);
    assert.doesNotMatch(phase3DiscoveryLine(choices), /Cheese on Toast/);
  });

  it('042 names missing foods and keeps the limits', () => {
    assert.equal(phase3Ask('Actually, use what I have.', { constraints: { minutes: 15 } }).id, '042');
    assert.equal(phase3Ask('Actually, use what I had.', { constraints: { minutes: 15 } }).id, '042');
    assert.match(phase3PantryLine(recipes[0], ['baked beans', 'bread slices']), /Fifteen minutes and no oven/);
    assert.match(phase3PantryLine(recipes[0], ['baked beans', 'bread slices']), /baked beans, bread slices/);
    assert.match(phase3PantryLine(recipes[0], ['baked beans'], ['salt']), /Salt is assumed/);
  });

  it('043 offers a different vegetarian plate without peanuts', () => {
    const ask = phase3Ask('Something else, vegetarian and no peanuts.', { constraints: { meal: 'lunch', minutes: 15, gearMissing: ['oven'] }, options: [{ id: 'beans', title: 'Beans on Toast' }] });
    assert.equal(ask.constraints.diet, 'vegetarian');
    const choices = phase3Shortlist(recipes, { vegetarian: true, excludeIds: ['beans'] });
    assert.deepEqual(choices.map((recipe) => recipe.id), ['chickpea', 'caprese']);
    assert.doesNotMatch(phase3DiscoveryLine(choices, { vegetarian: true }), /Gammon/);
    assert.match(phase3DiscoveryLine(choices, { vegetarian: true }), /vegetarian and no peanuts/);
    assert.doesNotMatch(phase3DiscoveryLine(choices, { vegetarian: true }), /Egg Drop Soup/);
  });

  it('044 names the fish on the Mbongo card', () => {
    assert.equal(phase3Ask('I want to make Bongo Chobi with fish.').recipeId, 'mbongotchobi');
    assert.equal(phase3Ask('I want to make Bongo Chovy with fish.').recipeId, 'mbongotchobi');
    const line = phase3MbongoLine({ title: 'Mbongo Tchobi', servings: 4, ingredients: [{ name: 'Catfish' }] });
    assert.match(line, /Mbongo Tchobi/);
    assert.match(line, /catfish/);
    assert.match(line, /for 4/);
  });

  it('045 says the published Eru is not a dried-leaf recipe for four', () => {
    const recipe = { title: 'Eru', servings: 6, ingredients: [{ name: 'Eru leaves' }, { name: 'Waterleaf' }] };
    assert.match(phase3EruLine(recipe, 'dried'), /does not have a dried-leaf version/);
    assert.equal(phase3Ask('How do I make arrow?').recipeId, 'eru');
    assert.match(phase3EruLine(recipe, 'dried'), /written for 6/);
    assert.doesNotMatch(phase3EruLine(recipe, 'dried'), /I’ll scale/);
  });

  it('046 opens the second shown recipe and asks when there is no list', () => {
    const opened = phase3Second({ options: [{ id: 'beans', title: 'Beans on Toast' }, { id: 'chickpea', title: 'Chickpea and Herb Salad' }] });
    assert.equal(opened.recipeId, 'chickpea');
    assert.match(opened.line, /Chickpea and Herb Salad/);
    assert.match(phase3Second({}).line, /don’t have a shortlist/);
  });

  it('047 and 048 keep the recipe, the count, and the written first step', () => {
    assert.equal(phase3Ask('Actually, make it for six.').servings, 6);
    const heard = phase3Ask('Kontinye an Haitian Kreyòl, ki premye etap la?', { recipeId: 'caprese', servings: 6 });
    assert.equal(heard.id, '048');
    assert.equal(heard.step, true);
    assert.equal(phase3Ask('Ki premye etap la?').id, '048');
    assert.equal(phase3Ask('Ki premye etap la?').step, true);
    const line = phase3CreoleStep({ title: 'Caprese Salad', steps: ['Wash and slice the tomatoes. Drain and slice the mozzarella.'] }, 6);
    assert.match(line, /kreyòl/);
    assert.match(line, /Pou 6 pòsyon Caprese Salad/);
    assert.match(line, /Lave tomat yo epi tranch yo/);
    assert.match(line, /Egoute mozzarella a epi tranch li/);
    assert.match(line, /M pap kòmanse kwit/);
    assert.doesNotMatch(line, /Wash|slice|Drain/);
    const gap = phase3CreoleStep({ title: 'Beans on Toast', steps: ['Warm the beans.'] }, 6);
    assert.match(gap, /poko gen tradiksyon kreyòl/);
    assert.doesNotMatch(gap, /Warm the beans/);
  });
});
