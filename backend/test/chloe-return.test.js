import assert from 'node:assert/strict';
import { advanceCookGuide, restoreCookGuide } from '../../shared/cook-guide.js';
import { chloeOpening, cookReturnIntent, cookingHistoryReply, cookingMemoryIntent, cookingStepReply, suggestionPreference } from '../../shared/chloe-return.js';
import { inventoryIntent } from '../../shared/chloe-inventory.js';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';

describe('Chloe opens with the saved cook state', () => {
  it('admits quiet-mode requests by voice and preserves explicit dinner requests', () => {
    const stop = 'Stop suggesting things until I ask.';
    assert.equal(suggestionPreference(stop), 'quiet');
    assert.equal(admitChloeAudio(stop, {active: true}), true);
    assert.equal(suggestionPreference('Chloe, turn on meal suggestions.'), 'enabled');
    assert.equal(suggestionPreference('What should I eat?'), null);
  });

  it('answers history from finished cooks in the prior local calendar week', () => {
    const now = new Date(2026, 10, 21, 12);
    const previous = new Date(2026, 10, 15, 23, 59).getTime();
    const current = new Date(2026, 10, 16, 0, 0).getTime();
    const text = 'Chloe, what did we cook last week?';
    assert.equal(cookingMemoryIntent(text), 'last-week');
    assert.equal(admitChloeAudio(text, { active: true }), true);
    const reply = cookingHistoryReply([
      { title: 'Squash soup', status: 'finished', at: previous },
      { title: 'Unfinished rice', status: 'ended', at: previous },
      { title: 'Lentils', status: 'finished', at: current },
    ], 'last-week', now);
    assert.match(reply, /Squash soup/);
    assert.doesNotMatch(reply, /Lentils|Unfinished rice/);
  });

  it('reports the stored guided step without advancing it', () => {
    const cook = { title: 'Squash soup', step: 2 };
    assert.equal(cookingMemoryIntent('What step am I on?'), 'current-step');
    assert.equal(cookingStepReply(cook), 'You’re on step 3 of Squash soup.');
    assert.equal(cook.step, 2);
  });

  it('offers a useful starting point for new, returning, planned and completed sessions', () => {
    const now = 1000000000;
    assert.equal(chloeOpening({ now }).kind, 'new');
    assert.equal(chloeOpening({ now, returning: true }).kind, 'hello');
    assert.equal(chloeOpening({ now, dinner: { title: 'Chicken and rice' } }).kind, 'dinner');
    const outcome = { status: 'finished', title: 'Squash soup', at: now - 1000 };
    assert.equal(chloeOpening({ now, outcome }).kind, 'review');
    assert.equal(chloeOpening({ now, outcome: { ...outcome, reviewed: true }, returning: true }).kind, 'hello');
    assert.equal(chloeOpening({ now, outcome, active: { title: 'Eru', updatedAt: now - 1000 } }).kind, 'resume');
    assert.equal(chloeOpening({ now, active: { title: 'Eru', updatedAt: now - 86400000 } }).kind, 'check');
  });

  it('restores an instruction separately from reported progress', () => {
    const transcript = [
      'Help me make butternut squash soup.',
      'I have frozen squash and already softened the onion.',
      'The squash is soft. I don’t have a blender.',
    ].map(text => ({ role: 'user', text }));
    const restored = restoreCookGuide(null, transcript);
    const reopened = JSON.parse(JSON.stringify(restored));
    assert.equal(reopened.cook.confirmedStep, 'soften squash');
    assert.equal(reopened.cook.instructedStep, 'mash');
    assert.equal(reopened.cook.squashWasSoft, true);
    assert.equal(advanceCookGuide('I mashed it', reopened).turn.cook.confirmedStep, 'mash squash');
  });

  it('recognizes explicit outcomes and continues a new meal request after completion', () => {
    const message = 'I already finished. What can I make tomorrow?';
    const intent = cookReturnIntent(message);
    assert.deepEqual(intent, { kind: 'finished', next: 'What can I make tomorrow?' });
    assert.equal(inventoryIntent(intent.next).kind, 'ideas');
    assert.equal(admitChloeAudio(message, { active: true }), true);
    assert.equal(cookReturnIntent('Yeah, and I already ate.').kind, 'finished');
    assert.equal(cookReturnIntent('I stopped making it.').kind, 'ended');
    assert.equal(cookReturnIntent('I’m back').kind, 'resume');
    for (const text of ['The timer went off', 'I finished chopping.', 'That was the last step', 'What can I eat?']) {
      assert.equal(cookReturnIntent(text), null, text);
    }
  });
});
