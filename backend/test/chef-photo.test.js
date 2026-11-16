import assert from 'node:assert/strict';
import { askAboutPhoto, checkPhoto, PHOTO_SYSTEM, scrubPhotoAnswer } from '../chef-photo.js';

const photo = (bytes = 9000) => `data:image/jpeg;base64,${Buffer.alloc(bytes, 1).toString('base64')}`;
const client = (text, seen = []) => ({ chat: { completions: { create: async (request) => { seen.push(request); return { choices: [{ message: { content: text } }] }; } } } });

describe('photo help', () => {
  it('accepts only a real, reasonably sized image', () => {
    assert.equal(checkPhoto(photo()).ok, true);
    assert.equal(checkPhoto('data:text/html;base64,AAAA').ok, false);
    assert.equal(checkPhoto('data:image/svg+xml;base64,AAAA').ok, false);
    assert.equal(checkPhoto(photo(100)).ok, false);
    assert.equal(checkPhoto(`data:image/png;base64,${'A'.repeat(5600000)}`).ok, false);
    assert.equal(checkPhoto(undefined).ok, false);
  });
  it('removes any sentence that judges doneness or safety from a picture', () => {
    const { answer, removed } = scrubPhotoAnswer('The onions are golden at the edges. The chicken looks cooked through. It is safe to eat. The sauce has small bubbles. The rice appears perfectly done.');
    assert.equal(removed, 3);
    assert.equal(answer, 'The onions are golden at the edges. The sauce has small bubbles.');
    assert.equal(scrubPhotoAnswer('The surface is brown and the liquid has reduced by half.').removed, 0);
  });
  it('tells the model never to call food done and returns the thermometer note every time', async () => {
    const seen = [];
    const out = await askAboutPhoto({ client: client('The chicken looks cooked through. The skin is pale and glossy.', seen), model: 'm', image: photo(), question: 'Is it done?', step: 'Roast for 40 minutes.', title: 'Roast chicken' });
    assert.match(PHOTO_SYSTEM, /Never say that food is done/);
    assert.equal(seen[0].messages[0].content, PHOTO_SYSTEM);
    assert.match(seen[0].messages[1].content[0].text, /Roast chicken/);
    assert.equal(seen[0].messages[1].content[1].image_url.detail, 'low');
    assert.equal(out.answer, 'The skin is pale and glossy.');
    assert.equal(out.removedJudgments, 1);
    assert.equal(out.stored, false);
    assert.match(out.notes.join(' '), /not a check that the food is done or safe/);
    assert.match(out.notes.join(' '), /food thermometer/);
  });
  it('says so when the model gives nothing usable, instead of inventing an answer', async () => {
    const out = await askAboutPhoto({ client: client('It is fully cooked and safe to eat.'), model: 'm', image: photo() });
    assert.match(out.answer, /cannot tell much/);
    assert.equal(out.removedJudgments, 1);
  });
});

describe('Show Chef: a photo read against the recipe checklist', () => {
  const recipe = {
    title: 'Chicken Jollof Rice',
    ingredients: [{ name: 'rice' }, { name: 'chicken thighs' }],
    steps: ['Add the rice and stock, cover, and simmer on low for 25 to 30 minutes until the rice is tender and the liquid is absorbed.', 'Cook the chicken until it is cooked through.'],
  };
  const reply = (value, seen = []) => client(typeof value === 'string' ? value : JSON.stringify(value), seen);
  const run = async (value, step, extra = {}) => {
    const { readinessCriteria } = await import('../../shared/readiness.js');
    const { analyzeCookingPhoto } = await import('../chef-photo.js');
    return analyzeCookingPhoto({ client: reply(value), model: 'm', image: photo(), question: 'Is it ready?', title: recipe.title, stepText: recipe.steps[step], criteria: readinessCriteria(recipe, step), ...extra });
  };

  it('separates what is seen from what is inferred and what cannot be known, and sends the recipe context', async () => {
    const seen = [];
    const { readinessCriteria } = await import('../../shared/readiness.js');
    const { analyzeCookingPhoto, SHOW_CHEF_SYSTEM } = await import('../chef-photo.js');
    const out = await analyzeCookingPhoto({ client: reply({ observed: ['Small bubbles around the edge of the pot.', 'A thin layer of liquid is still visible.'], consistent_with_recipe: ['The surface matches a rice that is still simmering.'], cannot_tell: ['Whether the center of a grain is firm.'], checks: [{ id: 'liquid', appears: 'inconsistent' }], follow_up_question: 'Taste a grain.', next_checks: ['Keep the lid on.'] }, seen), model: 'm', image: photo(), question: 'Is the rice ready?', title: recipe.title, stepText: recipe.steps[0], criteria: readinessCriteria(recipe, 0), elapsedSeconds: 900, observations: [{ id: 'stick', option: 'no', source: 'user' }] });
    const text = seen[0].messages[1].content[0].text;
    assert.equal(seen[0].messages[0].content, SHOW_CHEF_SYSTEM);
    assert.equal(seen[0].response_format.type, 'json_object');
    assert.match(text, /Chicken Jollof Rice/);
    assert.match(text, /until the rice is tender/);
    assert.match(text, /Time on this step so far: 15 minutes/);
    assert.match(text, /stick=no/);
    assert.match(text, /grain: Taste a grain/);
    assert.deepEqual(out.observed.length, 2);
    assert.equal(out.entries[0].id, 'liquid');
    assert.equal(out.entries[0].source, 'image');
    assert.equal(out.verdict.verdict, 'not_ready');
    assert.match(out.uncertain.join(' '), /cannot taste, smell, or touch/);
    assert.equal(out.stored, false);
  });

  it('cannot be talked into "ready" by a confident model: a photo alone stays at possibly ready or lower', async () => {
    const out = await run({ observed: ['The grains look separate and fluffy.', 'The pot looks dry.'], consistent_with_recipe: ['The surface matches the step.'], checks: [{ id: 'grain', appears: 'consistent' }, { id: 'liquid', appears: 'consistent' }, { id: 'stick', appears: 'consistent' }], follow_up_question: '' }, 0, { timerFinished: true });
    assert.equal(out.verdict.verdict, 'possibly_ready');
    assert.ok(out.verdict.nextQuestion);
    assert.match(out.verdict.nextQuestion, /confirm it yourself|Taste a grain/);
  });

  it('removes a claimed taste, smell, measurement, doneness verdict, or allergen claim from every field', async () => {
    const out = await run({
      observed: ['The sauce is golden at the edges.', 'It looks fully cooked.', 'I can smell the garlic.'],
      consistent_with_recipe: ['The chicken is cooked through.', 'It is allergen-free.'],
      cannot_tell: ['The temperature reads 80 degrees.', 'Whether it is seasoned.'],
      next_checks: ['It is safe to eat.', 'Check the center.'],
      follow_up_question: 'It is ready to serve.',
    }, 1);
    const all = [...out.observed, ...out.inferred, ...out.uncertain, ...out.nextChecks, out.followUp].join(' ');
    assert.doesNotMatch(all, /fully cooked|cooked through|allergen-free|reads 80|safe to eat|ready to serve/i);
    assert.doesNotMatch(out.observed.join(' '), /smell the garlic/i);
    assert.ok(out.removedJudgments >= 6);
    assert.match(out.notes.join(' '), /was removed/);
  });

  it('asks for a thermometer for chicken and never gives a verdict above insufficient from a photo', async () => {
    const out = await run({ observed: ['The chicken is browned on top.'], consistent_with_recipe: ['It matches the step.'], checks: [{ id: 'until', appears: 'consistent' }] }, 1);
    assert.notEqual(out.verdict.verdict, 'ready');
    assert.match(out.verdict.nextQuestion, /thermometer/);
    assert.match(out.uncertain.join(' '), /cannot tell from a picture that it is safe/);
    assert.match(out.uncertain.join(' '), /74 degrees Celsius, 165 Fahrenheit/);
  });

  it('says so when the picture is not food, and when the model does not answer in JSON', async () => {
    const none = await run({ observed: ['A blue sky.'], not_food: true, cannot_tell: ['What the dish looks like.'] }, 0);
    assert.equal(none.notFood, true);
    assert.deepEqual(none.observed, []);
    assert.deepEqual(none.entries, []);
    assert.match(none.answer, /does not look like food/);
    const plain = await run('The rice looks cooked through. The surface has small bubbles.', 0);
    assert.deepEqual(plain.observed, ['The surface has small bubbles.']);
    assert.equal(plain.removedJudgments, 1);
  });

  it('ignores a check id the recipe does not have, and a non-visual check', async () => {
    const out = await run({ observed: ['Steam rising.'], checks: [{ id: 'made-up', appears: 'consistent' }] }, 0);
    assert.deepEqual(out.entries, []);
  });
});
