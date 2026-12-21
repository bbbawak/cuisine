import assert from 'node:assert/strict';
import { isCookPlan, proposeCook, readCookRequest } from '../../shared/cook-agent.js';

const recipes = [
  { id: 'ndole', title: 'Ndole', cuisine: 'Cameroon', minutes: 70, servings: 4, author: '', ingredients: [{ name: 'Bitterleaf', amount: '300', unit: 'g' }, { name: 'Chicken', amount: '500', unit: 'g' }] },
  { id: 'rice', title: 'Tomato rice', cuisine: 'Cameroon', minutes: 40, servings: 2, author: 'Amina', ingredients: [{ name: 'Rice', amount: '1', unit: 'cup' }, { name: 'Tomato', amount: '2', unit: 'pcs' }, { name: 'Onion', amount: '1', unit: 'pcs' }, { name: 'Oil', amount: '1', unit: 'tbsp' }] },
];

describe('cook agent', () => {
  const request = readCookRequest('I want something Cameroonian tonight. I have chicken, onions, tomatoes, and rice. I have 45 minutes.');
  const proposal = proposeCook(request, recipes, []);
  it('reads the place, the foods, and the time without writing anything', () => {
    assert.equal(request.place.name, 'Cameroon');
    assert.equal(request.minutes, 45);
    assert.deepEqual(request.ingredients, ['chicken', 'onions', 'tomatoes', 'rice']);
    assert.equal(proposal.actions.find((action) => action.id === 'grocery').needsConfirmation, true);
    assert.equal(proposal.actions.find((action) => action.id === 'plan').needsConfirmation, true);
  });
  it('keeps a longer published recipe out of the meals that fit', () => {
    assert.deepEqual(proposal.options.map((item) => item.id), ['rice']);
    assert.deepEqual(proposal.longer.map((item) => item.id), ['ndole']);
    assert.match(proposal.notes.join(' '), /longer than 45 minutes/);
    assert.match(proposal.notes.join(' '), /not assumed/);
    assert.equal(proposal.options[0].author, 'Amina');
  });
  it('checks one recipe from a video without assuming oil is at home', () => {
    const one = proposeCook(readCookRequest('Can I cook this with what I have?'), recipes, [], 'rice');
    assert.equal(one.options[0].id, 'rice');
    assert.ok(one.options[0].missing.some((line) => line.name === 'Oil'));
    assert.equal(isCookPlan(readCookRequest('How do I know the onions are soft?')), false);
  });
});

describe('cook agent: limits, regions, and location', () => {
  const pot = (id, over) => ({ id, title: id, cuisine: 'Cameroon', country: 'Cameroon', minutes: 25, servings: 4, meals: ['dinner'], author: '', steps: ['Heat a pot on the stove and simmer.'], ingredients: [{ name: 'Chicken', amount: '500', unit: 'g' }, { name: 'Tomato', amount: '3', unit: 'pcs' }], ...over });
  const catalog = [
    pot('chicken-stew'),
    pot('roast-chicken', { minutes: 25, steps: ['Roast in the oven for 25 minutes.'] }),
    pot('slow-chicken', { minutes: 90 }),
    pot('breakfast-eggs', { meals: ['breakfast'], ingredients: [{ name: 'Egg', amount: '4', unit: 'pcs' }, { name: 'Tomato', amount: '2', unit: 'pcs' }] }),
    pot('lamb-curry', { cuisine: 'Indian', country: 'India', ingredients: [{ name: 'Lamb', amount: '500', unit: 'g' }, { name: 'Tomato', amount: '3', unit: 'pcs' }] }),
    pot('chicken-cheese-bake', { steps: ['Simmer, then top with cheese.'], ingredients: [{ name: 'Chicken', amount: '500', unit: 'g' }, { name: 'Tomato', amount: '3', unit: 'pcs' }, { name: 'Cheddar', amount: '100', unit: 'g' }] }),
  ];

  it('reads the full request: foods, time, meal, missing gear, and where in the world', () => {
    const one = readCookRequest("Chef, I have chicken, rice, tomatoes, and onions. What can I make for dinner in 30 minutes? I don't have an oven.");
    assert.deepEqual(one.ingredients, ['chicken', 'rice', 'tomatoes', 'onions']);
    assert.equal(one.minutes, 30);
    assert.equal(one.meal, 'dinner');
    assert.deepEqual(one.gearMissing, ['oven']);
    const two = readCookRequest('Chef, recommend something African for dinner tonight. I have chicken and tomatoes, and I want it in 30 minutes.');
    assert.deepEqual(two.ingredients, ['chicken', 'tomatoes']);
    assert.equal(two.region, 'Africa');
    assert.equal(two.place, null);
    assert.equal(two.minutes, 30);
  });

  it('reads times in words and hours', () => {
    assert.equal(readCookRequest('something with rice in half an hour').minutes, 30);
    assert.equal(readCookRequest('dinner in an hour').minutes, 60);
    assert.equal(readCookRequest('a stew in 1 hour 15 minutes').minutes, 75);
  });

  it('never offers a recipe that breaks the time, the meal, or the gear', () => {
    const proposal = proposeCook(readCookRequest("I have chicken and tomatoes. Dinner in 30 minutes. I don't have an oven."), catalog, []);
    const ids = proposal.options.map((item) => item.id);
    assert.ok(ids.includes('chicken-stew'));
    assert.ok(!ids.includes('roast-chicken'), 'needs an oven');
    assert.ok(!ids.includes('slow-chicken'), 'too long');
    assert.ok(!ids.includes('breakfast-eggs'), 'not a dinner');
    assert.ok(!ids.includes('lamb-curry'), 'no chicken');
    assert.match(proposal.notes.join(' '), /limits, not preferences: dinner recipes only, ready in 30 minutes or less, no oven needed/);
    assert.deepEqual(proposal.longer.map((item) => item.id), ['slow-chicken']);
  });

  it('explains each pick with facts that are true of it', () => {
    const proposal = proposeCook(readCookRequest("I have chicken and tomatoes. Dinner in 30 minutes. I don't have an oven."), catalog, []);
    const why = proposal.options.find((item) => item.id === 'chicken-stew').why.join(' | ');
    assert.match(why, /25 minutes, inside your 30/);
    assert.match(why, /uses chicken, tomatoes/);
    assert.match(why, /needs no oven/);
    assert.match(why, /dinner dish/);
  });

  it('treats an African request as a broad region, not as one country', () => {
    const africa = [...catalog, pot('jollof', { cuisine: 'Nigeria', country: 'Nigeria', ingredients: [{ name: 'Rice', amount: '2', unit: 'cup' }, { name: 'Tomato', amount: '4', unit: 'pcs' }] })];
    const proposal = proposeCook(readCookRequest('Recommend something African for dinner. I have chicken and tomatoes in 30 minutes.'), africa, []);
    assert.ok(proposal.options.length > 0);
    for (const option of proposal.options) assert.ok(['Cameroon', 'Nigeria'].includes(option.cuisine));
    assert.equal(proposal.understood.region, 'Africa');
    assert.equal(proposal.understood.place, '');
  });

  it('keeps a diet as a hard limit', () => {
    const proposal = proposeCook(readCookRequest('A vegetarian dinner with tomatoes in 30 minutes'), catalog, []);
    assert.ok(!proposal.options.some((item) => ['chicken-stew', 'lamb-curry', 'chicken-cheese-bake'].includes(item.id)));
  });

  it('says plainly when nothing published fits, instead of offering something unrelated', () => {
    const proposal = proposeCook(readCookRequest('I have saffron and caviar. Dinner in 10 minutes.'), catalog, []);
    assert.equal(proposal.options.length, 0);
    assert.match(proposal.notes.join(' '), /No published recipe/);
  });

  it('uses a saved country only when the cook asks for local food', () => {
    const asked = readCookRequest('What is a good local dinner?', { country: 'Cameroon' });
    assert.equal(asked.place.name, 'Cameroon');
    const notAsked = readCookRequest('What is a good dinner?', { country: 'Cameroon' });
    assert.equal(notAsked.place, null, 'where the cook lives is not what they want to eat');
    const named = readCookRequest('Something Indian for dinner', { country: 'Cameroon' });
    assert.equal(named.place.name, 'India');
  });

  it('lists pantry items nobody has touched in two weeks, and trusts foods the cook just named', () => {
    const now = Date.parse('2026-11-15T12:00:00Z');
    const pantry = [
      { name: 'Milk', amount: '1', unit: 'l', updatedAt: '2026-10-20T10:00:00Z' },
      { name: 'Chicken', amount: '500', unit: 'g', updatedAt: '2026-10-01T10:00:00Z' },
      { name: 'Rice', amount: '1', unit: 'kg', updatedAt: '2026-11-14T10:00:00Z' },
    ];
    const proposal = proposeCook(readCookRequest('I have chicken. What can I cook?'), catalog, pantry, '', { now });
    assert.deepEqual(proposal.understood.stale, ['Milk']);
    assert.match(proposal.notes.join(' '), /last updated over 14 days ago: Milk/);
  });

  it('offers hands-free cooking as an action that changes nothing by itself', () => {
    const proposal = proposeCook(readCookRequest('I have chicken'), catalog, []);
    const cook = proposal.actions.find((action) => action.id === 'cook');
    assert.equal(cook.label, 'Cook hands-free with AI Chef');
    assert.equal(cook.needsConfirmation, false);
  });
});

describe('cook agent: what the cook chose to share, and the store', () => {
  const day = 86400000;
  const now = Date.parse('2026-11-15T12:00:00Z');
  const make = (id, cuisine, extra = {}) => ({ id, title: id.replace(/-/g, ' '), cuisine, minutes: 30, servings: 2, author: '', meals: ['dinner'], ingredients: [{ name: 'Rice', amount: '1', unit: 'cup' }, { name: 'Onion', amount: '1', unit: 'pcs' }], ...extra });
  const pool = [make('aa-first', 'Ghana'), make('bb-second', 'Peru'), make('cc-third', 'Peru'), make('dd-fourth', 'Peru')];
  const ask = readCookRequest('dinner with rice and onion in 40 minutes');
  const stock = [{ name: 'Rice', amount: '1', unit: 'kg' }, { name: 'Onion', amount: '5', unit: 'pcs' }];
  const titles = (plan) => plan.options.map((option) => option.id);

  it('changes nothing when no signals are sent', () => {
    const plain = proposeCook(ask, pool, stock, '', { now });
    const empty = proposeCook(ask, pool, stock, '', { now, signals: { cooked: [], saved: [], dismissed: [] } });
    assert.deepEqual(titles(empty), titles(plain));
    assert.equal(plain.understood.signals, undefined);
  });
  it('leaves out a dish marked not for me and says how many', () => {
    const plan = proposeCook(ask, pool, stock, '', { now, signals: { dismissed: ['aa-first'] } });
    assert.ok(!titles(plan).includes('aa-first'));
    assert.match(plan.notes.join(' '), /One dish you marked not for me is left out/);
    assert.equal(plan.understood.signals.dismissed, 1);
  });
  it('lists a dish cooked this week after fresher ones, and says why', () => {
    const plan = proposeCook(ask, pool, stock, '', { now, signals: { cooked: [{ id: 'aa-first', at: now - 2 * day }] } });
    assert.equal(titles(plan).at(-1), 'aa-first');
    assert.match(plan.options.at(-1).why.join(' '), /you cooked it 2 days ago/);
    const old = proposeCook(ask, pool, stock, '', { now, signals: { cooked: [{ id: 'aa-first', at: now - 30 * day }] } });
    assert.equal(titles(old)[0], 'aa-first');
  });
  it('prefers a cuisine the cook has cooked or saved, from real history only', () => {
    const plan = proposeCook(ask, pool, stock, '', { now, signals: { saved: ['bb-second', 'cc-third'], cooked: [{ id: 'dd-fourth', at: now - 40 * day }] } });
    assert.notEqual(titles(plan)[0], 'aa-first');
    assert.match(plan.options[0].why.join(' '), /you have cooked or saved 3 Peru dishes/);
    const lone = proposeCook(ask, pool, stock, '', { now, signals: { saved: ['bb-second'] } });
    assert.doesNotMatch(lone.options.map((option) => option.why.join(' ')).join(' '), /cooked or saved/);
  });
  it('never lets signals override a limit or add a dish', () => {
    const long = [make('slow-peru', 'Peru', { minutes: 120 }), ...pool];
    const plan = proposeCook(ask, long, stock, '', { now, signals: { saved: ['slow-peru', 'slow-peru'], cooked: [{ id: 'slow-peru', at: now - 100 * day }], dismissed: ['ghost-id'] } });
    assert.ok(!titles(plan).includes('slow-peru'));
    assert.ok(plan.longer.some((option) => option.id === 'slow-peru'));
    const hostile = proposeCook(ask, pool, stock, '', { now, signals: { cooked: [{ id: 'aa-first', at: 'never' }, { id: '__proto__', at: now }], saved: [{ evil: true }], dismissed: 'bb-second' } });
    assert.equal(hostile.understood.signals, undefined);
  });
  it('reads a shopping request and keeps it on the screen', () => {
    const plan = proposeCook(readCookRequest("I'm at the grocery store. What am I missing for dinner?"), pool, [{ name: 'Rice', amount: '1', unit: 'kg' }], '', { now });
    assert.equal(plan.understood.store, true);
    assert.match(plan.notes.join(' '), /Nothing listens/);
    assert.ok(plan.actions.some((action) => action.id === 'list'));
    assert.equal(plan.actions.find((action) => action.id === 'scan').needsConfirmation, true);
    assert.match(plan.notes.join(' '), /does not prove the food is still there/);
  });
});

describe('first companion journey seed', () => {
  const seed = "I have eggs, tomatoes, and onions, 20 minutes, and I'm cooking for two.";
  it('keeps foods, time, and servings apart', () => {
    const request = readCookRequest(seed);
    assert.deepEqual(request.ingredients, ['eggs', 'tomatoes', 'onions']);
    assert.equal(request.minutes, 20);
    assert.equal(request.servings, 2);
    const typed = readCookRequest(seed.replace("I'm", "I’m"));
    assert.deepEqual(typed.ingredients, request.ingredients);
    assert.equal(typed.minutes, request.minutes);
    assert.equal(typed.servings, request.servings);
  });
  it('ranks a timed egg dish with missing oil and unknown quantities for two', () => {
    const recipes = [
      { id: 'scramble', title: 'Tomato scramble', cuisine: 'Home', minutes: 15, servings: 2, author: '', ingredients: [{ name: 'Eggs', amount: '4', unit: 'piece' }, { name: 'Tomato', amount: '2', unit: 'piece' }, { name: 'Onion', amount: '1', unit: 'piece' }, { name: 'Oil', amount: '1', unit: 'tbsp' }], steps: ['Cook'] },
      { id: 'slow', title: 'Egg stew', cuisine: 'Home', minutes: 45, servings: 4, author: '', ingredients: [{ name: 'Eggs', amount: '4', unit: 'piece' }, { name: 'Tomato', amount: '3', unit: 'piece' }, { name: 'Onion', amount: '1', unit: 'piece' }], steps: ['Simmer'] },
    ];
    const pantry = [
      { name: 'Eggs', amount: '', unit: '', uncertain: true },
      { name: 'Tomatoes', amount: '', unit: '', uncertain: true },
      { name: 'Onions', amount: '', unit: '', uncertain: true },
    ];
    const plan = proposeCook(readCookRequest(seed), recipes, pantry);
    assert.equal(plan.understood.servings, 2);
    assert.deepEqual(plan.options.map((item) => item.id), ['scramble']);
    assert.match(plan.options[0].why.join(' | '), /15 minutes, inside your 20/);
    assert.match(plan.options[0].why.join(' | '), /eggs, tomatoes, onions/);
    assert.ok(plan.options[0].missing.some((line) => /oil/i.test(line.name)));
    assert.ok(plan.options[0].unknown.some((line) => /egg/i.test(line)));
    assert.match(plan.longer[0].why.join(' | '), /longer than your 20/);
  });
});


