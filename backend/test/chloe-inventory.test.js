import { needsTrustedStage1Lookup } from '../../shared/chloe-voice-stage1.js';
import assert from 'node:assert/strict';
import { inventoryCorrections, restoreInventoryCorrections, conversationInventory, spokenPantryStatement, pantryMealBrief, inventoryIntent, inventoryStatus, pantryContext, savedInventoryReply } from '../../shared/chloe-inventory.js';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';
import { rankPantryRecipes } from '../../shared/pantry-match.js';

const now = Date.parse('2026-11-21T12:00:00Z');
const stock = [
  { name: 'Eggs', amount: '6', unit: 'piece', location: 'fridge', updatedAt: '2026-11-20' },
  { name: 'Spinach', amount: '200', unit: 'g', location: 'fridge', updatedAt: '2026-11-20' },
  { name: 'Rice', amount: '300', unit: 'g', location: 'pantry', updatedAt: '2026-11-20' },
];
const recipes = [
  { title: 'Omelet', minutes: 10, ingredients: [{ name: 'Eggs', amount: '2', unit: 'piece' }, { name: 'Spinach', amount: '50', unit: 'g' }] },
  { title: 'Spinach rice', minutes: 20, ingredients: [{ name: 'Spinach', amount: '50', unit: 'g' }, { name: 'Rice', amount: '100', unit: 'g' }] },
];

describe('Chloe conversation inventory', () => {
  it('routes a natural spoken meal question to the kitchen suggestion flow', () => {
    const question = 'What do you think I should cook?';
    assert.deepEqual(inventoryIntent(question), { kind: 'ideas' });
    assert.equal(admitChloeAudio(question, { active: true }), true);
  });

  it('keeps food, deadline, and yield separate in a single spoken brief', () => {
    const message = 'I have eggs, tomatoes, and onions, 20 minutes, and I’m cooking for two.';
    assert.deepEqual(pantryMealBrief(message), { foods: 'eggs, tomatoes, and onions', minutes: 20, servings: 2 });
    assert.equal(admitChloeAudio(message, { active: true }), true);
    assert.equal(pantryMealBrief('I have eggs, 0 minutes, for two'), null);
  });

  it('keeps negative stock corrections and the age of confirmations through a session reload', () => {
    const memory = { removed: new Set(['Rice']), fridgeEmpty: true, confirmed: [{name: 'Beans', amount: '1', updatedAt: '2026-10-01'}] };
    const saved = JSON.parse(JSON.stringify(inventoryCorrections(memory)));
    const restored = restoreInventoryCorrections(saved);
    assert.equal(restored.active, true);
    const rows = conversationInventory(stock, restored.removed, restored.confirmed, restored.fridgeEmpty, now);
    assert.deepEqual(rows.map(row => row.name), ['Beans']);
    assert.equal(rows[0].uncertain, true);
    assert.equal(restoreInventoryCorrections().active, false);
  });

  it('keeps rice, spinach, and unmeasured chicken from successive spoken turns', () => {
    assert.equal(spokenPantryStatement('Ah, yes, I have some rice and spinach.'), 'rice and spinach');
    assert.equal(spokenPantryStatement('I have some other chicken, just small.'), 'chicken');
    assert.equal(spokenPantryStatement('I have a question about Saturday.', { inKitchenConversation: true }), '');
  });

  it('routes the reported pantry follow-up to saved inventory even with spoken lead-ins', () => {
    for (const message of ['Okay, what do I have in my pantry?', 'Hey, Chloe, okay, what do I have in my pantry?', 'Well, what is in my pantry?']) {
      const turn = inventoryIntent(message);
      assert.deepEqual(turn, { kind: 'list', location: 'pantry' });
      assert.equal(needsTrustedStage1Lookup(message), true);
      assert.match(savedInventoryReply([{ name: 'Rice', amount: '300', unit: 'g' }], turn.location), /Rice 300 g/);
      assert.equal(savedInventoryReply([], turn.location), 'Nothing is saved in your pantry yet.');
      assert.match(savedInventoryReply(null, turn.location), /couldn’t check/);
    }
    assert.deepEqual(inventoryIntent('What do I have in My Kitchen?'), { kind: 'list', location: 'all' });
  });

  it('reads a named pantry-enough ask without trailing save chatter', () => {
    assert.deepEqual(inventoryIntent('Do I have everything for Egusi soup?'), { kind: 'enough', dish: 'Egusi soup' });
    assert.deepEqual(
      inventoryIntent('Do I have everything for Egusi soup? Save what I am missing.'),
      { kind: 'enough', dish: 'Egusi soup' },
    );
  });

  it('uses saved stock for a spoken list request even when chat has unsaved ingredients', () => {
    const message = 'Chloe, list out things I have in my pantry';
    const intent = inventoryIntent(message);
    assert.deepEqual(intent, { kind: 'list', location: 'pantry' });
    assert.equal(admitChloeAudio(message, { active: true }), true);
    const confirmed = conversationInventory([], new Set(), [{ name: 'Eggs', amount: '6', location: 'pantry' }], false, now);
    assert.equal(confirmed.length, 1);
    assert.equal(savedInventoryReply([], intent.location), 'Nothing is saved in your pantry yet.');
    assert.equal(savedInventoryReply(stock, intent.location), 'Saved in your pantry: Rice 300 g.');
    assert.match(savedInventoryReply(null, intent.location), /couldn’t check/);
  });

  it('gives live voice a fresh pantry status and leaves uncertain items out of confirmed stock', () => {
    const rows = conversationInventory(stock, new Set(['Eggs']), [], false, now);
    assert.match(pantryContext(stock, rows), /stocked/);
    assert.match(pantryContext(stock, rows), /Spinach/);
    assert.doesNotMatch(pantryContext(stock, rows), /Eggs/);
    assert.match(pantryContext([], []), /unlogged/);
    assert.match(pantryContext(null, []), /unavailable/);
  });

  it('uses stocked ingredients, then keeps the remaining food after a spoken correction', () => {
    assert.equal(inventoryIntent('What can I eat?').kind, 'ideas');
    const removed = new Set();
    const current = () => conversationInventory(stock, removed, [], false, now);
    assert.equal(rankPantryRecipes(recipes, current())[0].recipe.title, 'Omelet');
    const correction = 'I’m out of eggs';
    assert.equal(admitChloeAudio(correction, { active: true }), true);
    removed.add(inventoryIntent(correction).foods);
    assert.equal(inventoryIntent('What else can I make?').kind, 'ideas');
    assert.deepEqual(current().map(item => item.name), ['Spinach', 'Rice']);
    assert.equal(rankPantryRecipes(recipes, current())[0].recipe.title, 'Spinach rice');
    assert.equal(stock[0].amount, '6');
  });

  it('distinguishes unlogged, unavailable and explicitly empty inventory', () => {
    assert.equal(inventoryStatus(stock), 'stocked');
    assert.equal(inventoryStatus([]), 'unlogged');
    assert.equal(inventoryStatus(null), 'unavailable');
    assert.equal(inventoryIntent('My fridge is empty.').kind, 'empty');
    assert.equal(inventoryIntent("My fridge’s empty.").kind, 'empty');
    assert.deepEqual(conversationInventory(stock, new Set(), [], true, now).map(row => row.name), ['Rice']);
    assert.deepEqual(inventoryIntent('What do I have in the fridge?'), { kind: 'list', location: 'fridge' });
    assert.deepEqual(inventoryIntent('Do I have everything for spinach rice?'), { kind: 'enough', dish: 'spinach rice' });
  });

  it('flags aging or unmeasured records and uses guest confirmations without a saved inventory', () => {
    const old = { ...stock[0], updatedAt: '2026-10-01' };
    const unmeasured = { ...stock[1], amount: '' };
    const uncertain = conversationInventory([old, unmeasured, stock[2]], new Set(), [], false, now);
    assert.deepEqual(uncertain.map(row => row.uncertain), [true, true, false]);
    const confirmed = [{ ...stock[0], amount: '2' }];
    assert.deepEqual(conversationInventory(null, new Set(), confirmed, false, now).map(row => row.amount), ['2']);
    assert.equal(conversationInventory([old], new Set(), confirmed, false, now)[0].uncertain, false);
  });
});
