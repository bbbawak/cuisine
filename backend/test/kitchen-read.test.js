import assert from 'node:assert/strict';
import { kitchenReadResult, kitchenReadSpeech } from '../../shared/kitchen-read.js';
import { steakSeasoningHelp } from '../../shared/steak-coaching.js';

describe('My Kitchen reads', () => {
  it('keeps an empty kitchen distinct from a failed read', () => {
    const empty = kitchenReadResult({ rows: [] });
    assert.equal(empty.ok, true);
    assert.equal(empty.result.status, 'unlogged');
    assert.match(kitchenReadSpeech(empty), /Nothing is saved in My Kitchen yet/);
    assert.doesNotMatch(kitchenReadSpeech(empty), /empty on this device/);

    const failed = kitchenReadResult({ failed: true });
    assert.equal(failed.ok, false);
    assert.match(kitchenReadSpeech(failed), /does not mean it is empty/);
    assert.equal(kitchenReadResult({ off: true }).ok, false);
  });

  it('keeps foods the cook stated without calling them saved', () => {
    const read = kitchenReadResult({ rows: [], stated: ['steak', 'tomatoes', 'onions'] });
    assert.deepEqual(read.result.items.map((item) => item.name), ['steak', 'tomatoes', 'onions']);
    assert.ok(read.result.items.every((item) => item.stated));
    const speech = kitchenReadSpeech(read);
    assert.match(speech, /Nothing is saved/);
    assert.match(speech, /steak, tomatoes, onions/);
    assert.match(speech, /have not saved/);
  });
});

describe('seasoning challenge', () => {
  it('withdraws a measured salt guess when the cook asks how Chloe knows', () => {
    const reply = steakSeasoningHelp('How do you know that’s enough?', 'Season the steak with salt and pepper.');
    assert.match(reply, /light, even dusting/);
    assert.match(reply, /finger thick/);
    assert.doesNotMatch(reply, /teaspoon|tablespoon|half/);
  });
});
