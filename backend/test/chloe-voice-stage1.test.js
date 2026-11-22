import assert from 'node:assert/strict';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';
import {
  groceryPriceVoiceIntent,
  needsTrustedStage1Lookup,
  pendingConfirmIntent,
} from '../../shared/chloe-voice-stage1.js';

describe('Chloe mic Stage 1 routing', () => {
  it('admits ZIP price talk and remember answers without a wake word', () => {
    assert.equal(admitChloeAudio('Find the cheapest groceries near me', { active: true }), true);
    assert.equal(admitChloeAudio('30253', { active: true, awaitingZip: true }), true);
    assert.equal(admitChloeAudio('yes', { active: true, awaitingZipRemember: true, spoken: 'Want me to remember ZIP 30253?' }), true);
    assert.equal(admitChloeAudio('forget my zip', { active: true }), true);
    assert.equal(admitChloeAudio('yes', { active: true, hasPendingConfirm: true, spoken: 'Save the missing items?' }), true);
    assert.equal(admitChloeAudio('no', { active: true, hasPendingConfirm: true }), true);
  });

  it('routes recipe, pantry, and grocery list asks to trusted Stage 1 lookup', () => {
    assert.equal(needsTrustedStage1Lookup('How do I make Eru?'), true);
    assert.equal(needsTrustedStage1Lookup('What ingredients do I need for Egusi soup?'), true);
    assert.equal(needsTrustedStage1Lookup('Make a grocery list for jollof'), true);
    assert.equal(needsTrustedStage1Lookup('What’s in my fridge?'), true);
    assert.equal(needsTrustedStage1Lookup('What can I eat'), true);
    assert.equal(needsTrustedStage1Lookup('Hey, can you hear me?'), false);
    assert.equal(needsTrustedStage1Lookup('Are you hungry?'), false);
  });

  it('recognizes grocery price intents and spoken confirmations', () => {
    assert.equal(groceryPriceVoiceIntent('Compare Walmart and Kroger prices').kind, 'need-zip');
    assert.equal(groceryPriceVoiceIntent('30253', { awaitingZip: true }).kind, 'zip');
    assert.equal(groceryPriceVoiceIntent('yes', { awaitingRemember: true }).kind, 'remember-yes');
    assert.equal(pendingConfirmIntent('Yes'), 'yes');
    assert.equal(pendingConfirmIntent('No thanks'), 'no');
    assert.equal(pendingConfirmIntent('save the list'), '');
  });
});
