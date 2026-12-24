import assert from 'node:assert/strict';
import { runChefAction } from '../chef-actions.js';
import {
  mealDecision,
  mealTaskCardMatches,
  mealFamily,
  mealKitchenAside,
  mealRecommendationLine,
  welcomeKitchenLine,
} from '../../shared/chloe-meal-task.js';
import { emptyChloeSession, mergeChloeSession } from '../../shared/chloe-session.js';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';
import { isCasualHello } from '../../shared/chef-voice.js';

describe('Chloe delegated meal decision', () => {
  const recipe = (id, title, cuisine, meals) => ({
    id, title, cuisine, meals, minutes: 25, servings: 2, ingredients: [{ name: 'Rice', amount: 200, unit: 'g' }],
  });
  const catalog = [
    recipe('veg-pan', 'Vegetable stir-fry', 'Chinese', ['dinner']),
    recipe('chicken-pan', 'Chicken stir-fry', 'Japanese', ['lunch', 'dinner']),
    recipe('lentil', 'Red lentil soup', 'Turkish', ['dinner']),
    recipe('teriyaki', 'Teriyaki chicken', 'Japanese', ['dinner']),
    recipe('oyakodon', 'Oyakodon', 'Japanese', ['lunch']),
  ];
  const deps = { recipes: async () => catalog, pantry: [{ name: 'Rice', amount: 300, unit: 'g' }] };

  it('resolves a cuisine-qualified request to a single published lunch with measured ingredients', async () => {
    const decision = mealDecision('Pick a Japanese lunch for me', null);
    assert.equal(decision?.delegated, true);
    assert.equal(decision.meal, 'lunch');
    assert.equal(decision.cuisine, 'Japan');
    assert.equal(mealDecision('Find me dinner', null)?.meal, 'dinner');
    const ranked = await runChefAction('recommend_recipes', {
      request: 'Recommend Japan lunch recipes', strict_cuisine: decision.cuisine, exclude_ids: 'chicken-pan',
    }, deps);
    assert.equal(ranked.result.options[0].id, 'oyakodon');
    assert.deepEqual(catalog.find(item => item.id === ranked.result.options[0].id).ingredients,
      [{ name: 'Rice', amount: 200, unit: 'g' }]);
  });

  it('replays Bernard’s Japanese late-lunch transcript across voice, reconnect, and typing', async () => {
    assert.equal(isCasualHello('Hey, hey, hey, Chloe.'), true);

    let session = emptyChloeSession();
    const first = 'Pick dinner for me';
    assert.equal(admitChloeAudio(first, { active: true }), true);
    let task = { ...mealDecision(first, null), options: [{ id: catalog[0].id, title: catalog[0].title }] };
    assert.equal(task.delegated, true);
    assert.equal(task.meal, 'dinner');
    assert.equal(task.options.length, 1);

    for (const message of [
      'I don’t want that, you keep picking the same thing.',
      'No, let’s make something Japanese.',
      'It’s 2 afternoon, why are you suggesting something for dinner?',
    ]) {
      assert.equal(admitChloeAudio(message, { active: true, mealTask: task }), true, message);
      task = { ...mealDecision(message, task), options: task.options };
      assert.ok(task, message);
    }
    assert.equal(task.meal, 'lunch');
    assert.equal(task.cuisine, 'Japan');
    assert.equal(task.lateLunch, true);
    assert.ok(task.rejected.some((item) => item.id === 'veg-pan'));

    const ranked = await runChefAction('recommend_recipes', {
      request: 'Recommend Japan late lunch recipes',
      strict_cuisine: 'Japan',
      exclude_ids: task.rejected.map((item) => item.id).join(','),
      exclude_families: task.rejected.map((item) => mealFamily(item.title)).filter(Boolean).join(','),
    }, deps);
    assert.equal(ranked.ok, true);
    assert.deepEqual(ranked.result.options.map((option) => option.id), ['oyakodon']);
    assert.equal(ranked.result.options[0].missing.length, 0);

    const spoken = mealRecommendationLine({
      task,
      title: 'Oyakodon',
      minutes: 25,
      kitchenAside: mealKitchenAside('stocked', { ready: true }),
      resume: false,
    });
    assert.match(spoken, /Japanese late lunch/i);
    assert.match(spoken, /I’d make Oyakodon/i);
    assert.doesNotMatch(spoken, /Pick dinner|please pick|I checked My Kitchen/i);

    session = mergeChloeSession(session, {
      mealTask: {
        ...task,
        recipeId: 'oyakodon',
        revision: 'published-r1',
        options: [{ id: 'oyakodon', title: 'Oyakodon' }],
        recommendation: spoken,
        kitchenChecked: true,
      },
    });
    // Voice reconnect / refresh keeps delegated state.
    session = emptyChloeSession(JSON.parse(JSON.stringify(session)));
    assert.equal(session.mealTask.delegated, true);
    assert.equal(session.mealTask.lateLunch, true);

    const greeting = 'Hey, Chloe.';
    assert.equal(isCasualHello(greeting), true);
    assert.equal(admitChloeAudio(greeting, { active: true, mealTask: session.mealTask }), true);
    const resumed = mealDecision(greeting, session.mealTask, isCasualHello(greeting));
    assert.equal(resumed.resume, true);
    assert.equal(resumed.meal, 'lunch');
    assert.equal(resumed.cuisine, 'Japan');
    assert.equal(resumed.lateLunch, true);
    assert.ok(resumed.rejected.some((item) => item.id === 'oyakodon'), 'prior pick stays rejected for a fresh dish');

    const fresh = mealRecommendationLine({
      task: resumed,
      title: 'Teriyaki chicken',
      minutes: 25,
      resume: true,
      kitchenKnown: true,
    });
    assert.match(fresh, /^I’m here\. Japanese late lunch, and I’ll pick this time\. I’d make Teriyaki chicken\./i);
    assert.match(fresh, /walk you through it/i);
    assert.doesNotMatch(fresh, /please pick|Pick dinner|I checked My Kitchen|Want me to check what you have/i);

    assert.equal(welcomeKitchenLine('unavailable', 'Hey, what are you in the mood for?'), 'Hey, what are you in the mood for?');
    assert.equal(welcomeKitchenLine('unlogged', 'Hey, what are you in the mood for?'), 'Hey, what are you in the mood for?');
    assert.match(welcomeKitchenLine('stocked', 'fallback'), /I checked My Kitchen/);
    assert.match(mealKitchenAside('unavailable'), /couldn’t verify/);

    const dinner = mealDecision('Plan dinner for tonight', session.mealTask);
    assert.equal(dinner.meal, 'dinner');
    assert.equal(dinner.lateLunch, false);
    assert.equal(dinner.delegated, true);
    assert.equal(mealDecision('It’s 2 in the afternoon.', session.mealTask), null);
  });

  it('keeps a named cuisine as a requirement even if the catalog has no matching dishes', async () => {
    const result = await runChefAction('recommend_recipes', { request: 'Recommend Japanese lunch recipes', strict_cuisine: 'Japan' },
      { ...deps, recipes: async () => [catalog[0]] });
    assert.equal(result.ok, true);
    assert.deepEqual(result.result.options, []);
  });
  it('carries a compound spoken correction and filters to skillet-friendly Japanese lunch', async () => {
    const message = 'Actually, Japanese lunch. Pick for me. I only have a skillet.';
    const previous = { delegated: true, meal: 'dinner', rejected: [catalog[0]] };
    assert.equal(admitChloeAudio(message, { active: true, mealTask: previous }), true);
    const task = mealDecision(message, previous);
    assert.equal(task.cuisine, 'Japan');
    assert.equal(task.meal, 'lunch');
    assert.equal(task.equipment, 'skillet');
    assert.deepEqual(task.rejected.map(item => item.id), previous.rejected.map(item => item.id));
    const ovenDish = { ...recipe('oven', 'Baked rice', 'Japanese', ['lunch']), steps: ['Bake it in the oven.'] };
    const riceCookerDish = { ...recipe('rice-cooker', 'Rice bowl', 'Japanese', ['lunch']), equipment: ['Rice cooker'] };
    const skilletDish = { ...catalog[4], steps: ['Cook in a skillet.'] };
    const { result } = await runChefAction('recommend_recipes', {
      request: 'Recommend Japan lunch recipes', strict_cuisine: 'Japan', equipment_only: 'skillet',
    }, { ...deps, recipes: async () => [ovenDish, riceCookerDish, skilletDish] });
    assert.deepEqual(result.options.map(option => option.id), ['oyakodon']);
    const corrected = mealDecision('Actually, I don’t have an oven.', task);
    assert.deepEqual(corrected.gearMissing, ['oven']);
    assert.equal(corrected.equipment, 'skillet');
    assert.equal(corrected.cuisine, 'Japan');
  });

});

describe('Chloe natural meal state and grounded cards',()=>{
  const make=(title,minutes,ingredients)=>({id:title,title,meals:['dinner'],minutes,servings:2,ingredients:ingredients.map(name=>({name})),steps:['Cook and serve']});
  it('binds time clarification, guest count, dietary and equipment corrections to the same task',()=>{
    let a=mealDecision("Chloe, I'm exhausted. I haven't eaten all day.",null);assert.equal(a.awaitingTime,true);
    a=mealDecision('Ten minutes, max.',a);assert.equal(a.minutes,10);assert.equal(a.meal,'dinner');
    const slow=make('Slow meal',20,['Rice']), quick=make('Fast meal',9,['Rice']);
    assert.equal(mealTaskCardMatches(a,slow),false);assert.equal(mealTaskCardMatches(a,quick),true);
    a=mealDecision('It’s only me tonight.',a);assert.equal(a.servings,1);assert.equal(a.requestedServings,1);
    a=mealDecision('No peanuts.',a);assert(a.avoid.includes('peanuts') || a.avoid.includes('peanut'));
    assert.equal(mealTaskCardMatches(a,make('Peanut rice',9,['Rice','Peanuts'])),false);
    const noOven=mealDecision('No oven.',a);assert(noOven.gearMissing.includes('oven'));assert.deepEqual(noOven.avoid,a.avoid);assert.equal(mealTaskCardMatches(noOven,quick),true);
    const noChicken=mealDecision("I'm tired of chicken.",a);assert(noChicken.excludedFoods.includes('chicken'));assert.equal(mealTaskCardMatches(noChicken,make('Chicken rice',9,['Chicken','Rice'])),false);assert.equal(mealTaskCardMatches(noChicken,quick),true);assert.equal(mealDecision('No thanks.',a),null);
  });
  it('maintains the named dish on a changed plan and filters actual ingredients',()=>{
    let a=mealDecision("Let's make spaghetti tonight.",null);assert.equal(a.dish,'spaghetti');
    a=mealDecision("Actually, my sister's coming and she's vegetarian.",a);assert(a.diets.includes('vegetarian'));assert.equal(a.dish,'spaghetti');
    assert.equal(mealTaskCardMatches(a,make('Spaghetti',20,['Spaghetti','Tomatoes'])),true);
    assert.equal(mealTaskCardMatches(a,make('Spaghetti',20,['Spaghetti','Chicken'])),false);
    assert.equal(mealTaskCardMatches(a,make('Rice',20,['Rice'])),false);
    assert.equal(mealDecision("Chloe, hold on. Someone's calling.",a).pauseAction,'pause');
    assert.equal(mealDecision('Okay, where were we?',a).pauseAction,'resume');assert.equal(mealDecision('Make a grocery list for spaghetti for three',a),null);assert.equal(mealDecision('Set a timer for ten minutes',a),null);assert.equal(mealDecision('Hey, Chloe.',a,true).pauseAction,'resume');assert.equal(a.requestedServings,null);
  });
});
