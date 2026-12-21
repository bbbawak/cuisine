import assert from 'node:assert/strict';
import { pantryMealProgress, pantryProgressIntent } from '../../shared/chloe-pantry-progress.js';
import { spokenPantryStatement, savedInventoryReply } from '../../shared/chloe-inventory.js';
import { isChloeBackchannel } from '../../shared/chloe-voice-gate.js';

describe('Chloe rice, spinach and chicken progression', () => {
  it('keeps the meal and preparation question across acknowledgments, a status check, and a reload', () => {
    const confirm = [
      spokenPantryStatement('Ah, yes, I have some rice and spinach.'),
      spokenPantryStatement('I have some other chicken, just small.'),
    ].join(' and ').split(' and ').map(name => ({ name }));
    assert.deepEqual(confirm.map(item => item.name), ['rice', 'spinach', 'chicken']);
    assert.equal(pantryProgressIntent('Yeah, but that is very small.'), 'small');
    for (const text of ['OK.', 'Yes.', 'Thursday.']) {
      assert.equal(isChloeBackchannel(text, 'Which brunch idea do you want?'), true);
    }
    const easy = 'Eating, kind of like easy.';
    assert.equal(pantryProgressIntent(easy), 'easy');
    const pick = pantryMealProgress(confirm, 'easy', null, easy);
    assert.match(pick.reply, /spinach rice bowl/);
    assert.match(pick.reply, /little bit of chicken/);
    assert.match(pick.reply, /already cooked/);
    assert.doesNotMatch(pick.reply, /eggs|couldn’t check/);
    assert.match(savedInventoryReply(null, 'pantry'), /couldn’t check/);
    const saved = JSON.parse(JSON.stringify(pick.task));
    assert.match(pantryMealProgress(confirm, pantryProgressIntent('What are you working on?'), saved).reply, /We’ve picked a spinach rice bowl/);
    const first = pantryMealProgress(confirm, 'prep-state', saved, 'The rice is cooked.');
    assert.match(first.reply, /Is the chicken/);
    const next = pantryMealProgress(confirm, 'prep-state', first.task, 'The chicken is cooked too.');
    assert.match(next.reply, /setting the cooked rice and chicken beside the stove/);
    assert.equal(next.task.question, '');
    assert.equal(pantryMealProgress([{ name: 'pasta' }], 'easy', null), null);
  });
});
