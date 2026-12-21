import assert from 'assert';
import { admitChloeAudio, chloePantryStatement, isUseFirstAsk } from '../../shared/chloe-voice-gate.js';
import { alreadyRecorded, applyStatement, applyStock, cookUsage, deduct, groceryStore, isEdible, mergeDrafts, parseQuickAdd, parseStatement, proposals, quantityGaps, reviewScannedGroceries, sameFood, scanStamp } from '../../src/lib/pantry.js';

describe('pantry capture and cooking use', () => {
  it('routes recorded voice and typed pantry commands through the same measured inventory logic', () => {
    const add = 'Add 12 eggs to my pantry';
    const correction = 'I actually have eight eggs';
    assert.ok(admitChloeAudio(add, { active: true }));
    assert.ok(admitChloeAudio(correction, { active: true }));
    assert.ok(admitChloeAudio('confirm pantry update', { active: true }));
    assert.ok(admitChloeAudio('What should I use first?', { active: true }));
    assert.ok(isUseFirstAsk('What should I use first?'));
    assert.equal(chloePantryStatement('I have chicken and rice to cook'), '');
    const preview = parseStatement(chloePantryStatement(add), []);
    assert.equal(preview.confirm, true);
    const original = applyStatement([], preview).items;
    assert.equal(original[0].amount, '12');
    const revised = applyStatement(original, parseStatement(chloePantryStatement(correction), original)).items;
    assert.equal(revised[0].amount, '8');
    assert.equal(original[0].amount, '12');
  });

  it('keeps explicitly frozen groceries in the freezer', () => {
    assert.equal(groceryStore('Frozen chicken thighs'), 'freezer');
  });

  it('filters non-food and payment lines without fabricating receipt quantities', () => {
    const reviewed = reviewScannedGroceries([
      { name: 'Frozen chicken thighs', quantity: '1/2', unit: 'lb' },
      { name: 'Milk', quantity: '1–2', unit: 'carton' },
      { name: 'Unclear berry item', quantity: '', uncertain: true },
      { name: 'Sales tax 7%', quantity: '1' },
      { name: 'Visa ending 0123', quantity: '1' },
      { name: 'Paper towels', quantity: '2' },
      null,
    ], 'receipt');
    assert.deepEqual(reviewed.map(({ name, quantity, unit, location, uncertain }) => [name, quantity, unit, location, uncertain]), [
      ['Frozen chicken thighs', '0.5', 'lb', 'freezer', false],
      ['Milk', '', '', 'fridge', true],
      ['Unclear berry item', '', '', 'fridge', true],
    ]);
    const saved = mergeDrafts([{ name: 'Milk', amount: '2', unit: 'carton', location: 'fridge' }], reviewed);
    assert.equal(saved.items.find(item => item.name === 'Milk').amount, '2');
    assert.ok(saved.items.some(item => item.name === 'Milk' && item.amount === '' && item.uncertain));
    const weighed = reviewScannedGroceries([
      { name: 'Eggs', quantity: '12', unit: 'piece' },
      { name: 'VOID Eggs', quantity: '12', unit: 'piece' },
      { name: 'Milk', quantity: '-1', unit: 'carton' },
      { name: 'Bananas', quantity: '1.42', unit: 'lb' },
      { name: 'Broth', quantity: '2', unit: 'x 32 fl oz' },
      { name: 'Laundry detergent', quantity: '1', unit: 'bottle' },
      { name: 'Coupon', quantity: '1' },
    ], 'receipt');
    assert.deepEqual(weighed.map((item) => [item.name, item.quantity, item.unit, item.packageCount || '', item.packageSize || '']), [
      ['Bananas', '1.42', 'lb', '', ''],
      ['Broth', '2', '', '2', '32 fl oz'],
    ]);
  });

  it('preserves fractional use and leaves unmeasured stock alone', () => {
    const stock = [
      { id: 'oil', name: 'Olive oil', amount: '2', unit: 'cup' },
      { id: 'lettuce', name: 'Lettuce', amount: '', unit: 'piece' },
    ];
    const [use] = proposals({ ingredients: [{ name: 'Olive oil', amount: '1/2', unit: 'cup' }] }, stock);
    assert.equal(use.quantity, '0.5');
    const updated = deduct(stock, [use]).items;
    assert.equal(updated.find(row => row.id === 'oil').amount, '1.5');
    assert.equal(updated.find(row => row.id === 'lettuce').amount, '');
  });
});

describe('quick add', () => {
  it('parses a grocery sentence into names, quantities, and units', () => {
    const items = parseQuickAdd('6 eggs, 2 plantains, 1 bag of spinach, 3 tomatoes');
    assert.deepEqual(items.map((item) => [item.name, item.quantity, item.unit]), [
      ['Eggs', '6', 'piece'],
      ['Plantains', '2', 'piece'],
      ['Spinach', '1', 'bag'],
      ['Tomatoes', '3', 'piece'],
    ]);
  });

  it('understands a dozen and does not invent a quantity for a bare name', () => {
    assert.equal(parseQuickAdd('a dozen eggs')[0].quantity, '12');
    const spinach = parseQuickAdd('spinach')[0];
    assert.equal(spinach.quantity, '');
    assert.equal(spinach.uncertain, true);
  });
});

describe('receipt scan', () => {
  it('keeps edibles and files them in the pantry or the refrigerator', () => {
    assert.equal(isEdible('Dish soap'), false);
    assert.equal(isEdible('Paper towels'), false);
    assert.equal(isEdible('Tax'), false);
    assert.equal(isEdible('Dog food'), false);
    assert.equal(isEdible('Milk'), true);
    assert.equal(isEdible('Rice'), true);
    assert.equal(groceryStore('Milk'), 'fridge');
    assert.equal(groceryStore('Eggs'), 'fridge');
    assert.equal(groceryStore('Spinach'), 'fridge');
    assert.equal(groceryStore('Tomatoes'), 'fridge');
    assert.equal(groceryStore('Rice'), 'pantry');
    assert.equal(groceryStore('Plantains'), 'pantry');
    assert.equal(groceryStore('Tomato paste'), 'pantry');
    assert.equal(groceryStore('Fish sauce'), 'pantry');
    assert.equal(scanStamp(new Date(2026, 9, 29)), '2026-10-29');
  });

  it('stores a receipt line with its scan date', () => {
    const saved = mergeDrafts([], [{
      name: 'Eggs',
      quantity: '12',
      unit: 'piece',
      location: groceryStore('Eggs'),
      purchased: '2026-10-29',
      source: 'receipt',
    }]);
    assert.equal(saved.items[0].location, 'fridge');
    assert.equal(saved.items[0].purchased, '2026-10-29');
    assert.equal(saved.items[0].amount, '12');
  });
});

describe('inventory changes', () => {
  it('adds a second batch of the same food instead of replacing it', () => {
    const first = mergeDrafts([], parseQuickAdd('6 eggs')).items;
    const second = mergeDrafts(first, parseQuickAdd('6 eggs'));
    assert.equal(second.items.length, 1);
    assert.equal(second.items[0].amount, '12');
    assert.match(second.notes[0], /6 \+ 6 = 12/);
  });

  it('keeps fridge and freezer batches separate', () => {
    const fridge = mergeDrafts([], [{ name: 'Chicken', quantity: '2', unit: 'lb', location: 'fridge' }]).items;
    const both = mergeDrafts(fridge, [{ name: 'Chicken', quantity: '1', unit: 'lb', location: 'freezer' }]);
    assert.equal(both.items.length, 2);
  });

  it('deducts across units and from a pantry food named more simply than the recipe', () => {
    const stock = [{ name: 'Oil', amount: '1', unit: 'l' }, { name: 'Rice', amount: '2', unit: 'kg' }, { name: 'Spinach', amount: '300', unit: 'g' }];
    const used = deduct(stock, [{ name: 'olive oil', quantity: '3', unit: 'tbsp' }, { name: 'Rice', quantity: '3', unit: 'cup' }, { name: 'baby spinach', quantity: '150', unit: 'g' }]);
    assert.deepEqual(used.items.map((row) => `${row.name} ${row.amount} ${row.unit}`), ['Oil 0.956 l', 'Rice 1.446 kg', 'Spinach 150 g']);
    assert.deepEqual(used.notes, []);
  });

  it('deducts confirmed cooking amounts and does not go below zero', () => {
    const stock = mergeDrafts([], parseQuickAdd('12 eggs')).items;
    const used = deduct(stock, [{ name: 'Eggs', quantity: '3', unit: 'piece' }]);
    assert.equal(used.items[0].amount, '9');
    const emptied = deduct(stock, [{ name: 'Eggs', quantity: '20', unit: 'piece' }]);
    assert.equal(emptied.items.length, 0);
    assert.match(emptied.notes[0], /now at 0/);
  });
});

describe('recipe quantities', () => {
  it('marks the shortfall when the pantry has the food but not enough', () => {
    const stock = [{ name: 'Eggs', amount: '2', unit: 'piece', location: 'fridge' }];
    const gaps = quantityGaps({ ingredients: [{ name: 'Eggs', amount: '4', unit: 'pcs' }] }, stock);
    assert.equal(gaps.length, 1);
    assert.match(gaps[0].sentence, /You have 2 piece Eggs/);
    assert.match(gaps[0].sentence, /lists 4 piece/);
  });

  it('does not treat tomato as tomato paste', () => {
    assert.equal(sameFood('Tomato', 'Tomato paste'), false);
    const gaps = quantityGaps({ ingredients: [{ name: 'Tomato paste', amount: '2', unit: 'tbsp' }] }, [{ name: 'Tomato', amount: '4', unit: 'piece' }]);
    assert.equal(gaps.length, 0);
  });

  it('moves a name-matched recipe out of cook now when the quantity is short', () => {
    const recipe = applyStock({
      availability: { status: 'cook', used: ['Eggs'], missing: [], assumed: [], definingMissing: [], variation: '' },
      ingredients: [{ name: 'Eggs', amount: '4', unit: 'pcs' }],
    }, [{ name: 'Eggs', amount: '2', unit: 'piece' }]);
    assert.equal(recipe.availability.status, 'almost');
    assert.match(recipe.availability.quantityNote, /lists 4 piece/);
  });
});

describe('spoken inventory', () => {
  const jollof = {
    id: 'jollof',
    title: 'Jollof Rice',
    servings: 6,
    ingredients: [
      { name: 'Rice', amount: '3', unit: 'cup' },
      { name: 'Tomato', amount: '4', unit: 'pcs' },
    ],
  };

  it('adds, uses, and adds again without replacing the earlier amount', () => {
    let stock = [];
    stock = applyStatement(stock, parseStatement('I bought 12 eggs.', stock)).items;
    assert.equal(stock[0].amount, '12');
    stock = applyStatement(stock, parseStatement('I cooked 3 eggs this morning.', stock)).items;
    assert.equal(stock[0].amount, '9');
    stock = applyStatement(stock, parseStatement('I bought 6 eggs.', stock)).items;
    assert.equal(stock[0].amount, '15');
    stock = applyStatement(stock, parseStatement('I used 4 eggs.', stock)).items;
    assert.equal(stock[0].amount, '11');
    const emptied = applyStatement(stock, parseStatement('I used 20 eggs.', stock));
    assert.equal(emptied.items.length, 0);
    assert.match(emptied.notes[0], /now at 0/);
  });

  it('halves the spinach you have, and keeps a new bag of rice as a bag', () => {
    const spinach = [{ name: 'Spinach', amount: '1', unit: 'bag', location: 'fridge' }];
    const half = parseStatement('I used half the spinach.', spinach);
    assert.equal(half.quantity, 0.5);
    assert.match(half.summary, /half of the 1 bag/);
    assert.equal(applyStatement(spinach, half).items[0].amount, '0.5');

    const rice = [{ name: 'Rice', amount: '1000', unit: 'g', location: 'pantry' }];
    const bag = parseStatement('I bought another bag of rice.', rice);
    assert.equal(bag.unit, 'bag');
    assert.match(bag.summary, /not known/);
    const added = applyStatement(rice, bag);
    assert.equal(added.items.length, 2);
    assert.equal(added.items.find((item) => item.unit === 'g').amount, '1000');
  });

  it('records waste, sets a quantity, and moves food without changing the total', () => {
    const tomatoes = [{ name: 'Tomatoes', amount: '6', unit: 'piece', location: 'fridge' }];
    const tossed = parseStatement('I threw away 2 spoiled tomatoes.', tomatoes);
    assert.equal(tossed.type, 'discard');
    assert.match(tossed.summary, /food waste/);
    assert.equal(applyStatement(tomatoes, tossed).items[0].amount, '4');

    const eggs = [{ name: 'Eggs', amount: '10', unit: 'piece', location: 'fridge' }];
    const set = parseStatement('I actually have 8 eggs, not 10.', eggs);
    assert.equal(set.type, 'set');
    assert.match(set.summary, /does not add/);
    assert.equal(applyStatement(eggs, set).items[0].amount, '8');

    const chicken = [{ name: 'Chicken', amount: '500', unit: 'g', location: 'fridge' }];
    const moved = applyStatement(chicken, parseStatement('I moved the chicken to the freezer.', chicken));
    assert.equal(moved.items[0].location, 'freezer');
    assert.equal(moved.items[0].amount, '500');
  });

  it('prepares a recipe for the stated number of people and does not change the kitchen until applied', () => {
    const stock = [{ name: 'Rice', amount: '3', unit: 'cup', location: 'pantry' }];
    const cooked = parseStatement('I cooked Jollof Rice for four people.', stock, [jollof]);
    assert.equal(cooked.type, 'cook');
    assert.equal(cooked.servings, 4);
    assert.equal(stock[0].amount, '3');
    const rice = cooked.lines.find((line) => line.name === 'Rice');
    assert.equal(rice.quantity, '2');
    assert.equal(applyStatement(stock, cooked).items[0].amount, '1');
    assert.equal(cookUsage(jollof, 4, stock)[0].quantity, '2');
  });

  it('asks when a sentence could mean either an addition or a correction', () => {
    const said = parseStatement('I have 12 eggs.', []);
    assert.equal(said.type, 'clarify');
    assert.equal(applyStatement([], said).items.length, 0);
  });

  it('refuses the same receipt key a second time', () => {
    const key = 'receipt:eggs|12|piece';
    assert.equal(alreadyRecorded([{ key }], key), true);
    assert.equal(alreadyRecorded([{ key: 'other' }], key), false);
  });
});
