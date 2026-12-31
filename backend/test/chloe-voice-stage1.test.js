import assert from 'node:assert/strict';
import { activeCookRecall } from '../../shared/chloe-turn-repair.js';
import { acceptTranscript, foreignScriptNoise, normalizeSpokenZip } from '../../shared/voice-session-clock.js';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';
import {
  groceryPriceVoiceIntent,
  needsTrustedStage1Lookup,
  pendingConfirmIntent,
  voiceTurnRoute,
} from '../../shared/chloe-voice-stage1.js';

describe('Chloe mic Stage 1 routing', () => {
  it('recalls the open recipe and zero-based cooking step from a spoken turn', () => {
    const view = { title: 'Jollof Rice', step: 0, instruction: 'Blend the tomatoes.' };
    assert.equal(activeCookRecall('Where were we?', view), 'We’re on step 1 of Jollof Rice. Blend the tomatoes.');
    assert.equal(activeCookRecall('Where were we?', { ...view, step: 2 }), 'We’re on step 3 of Jollof Rice. Blend the tomatoes.');
    assert.equal(activeCookRecall('Where were we?', null), '');
    assert.equal(activeCookRecall('What’s next?', view), '');
  });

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


it('admits the hearing check once for a Jollof cook and uses the local voice reply', () => {
  const prior = Object.freeze({ kind: 'recipe', dish: 'Jollof', recipeId: 'jollof', recipeRevision: 'saved-revision', servings: 4 });
  const transcript = 'Hey Chloe, can you hear me?';
  const seen = new Set();
  assert.equal(acceptTranscript(seen, 'mic-check-01', transcript).accept, true);
  seen.add('mic-check-01');
  assert.equal(admitChloeAudio(transcript, { active: true }), true);
  assert.deepEqual(voiceTurnRoute(transcript, { previous: prior }), { route: 'local', kind: 'mic_check' });
  assert.equal(needsTrustedStage1Lookup(transcript, { previous: prior }), false);
  assert.equal(acceptTranscript(seen, 'mic-check-01', transcript).reason, 'duplicate');
});

describe('foreign-script noise in an English voice session', () => {
  it('treats a short non-Latin mumble as noise, not a dish request', () => {
    assert.equal(foreignScriptNoise('Угу, ок..'), true);
    assert.equal(foreignScriptNoise('ご視聴ありがとうございました'), true);
    assert.equal(foreignScriptNoise('شكرا'), true);
  });
  it('keeps English, French, Creole, numbers and longer speech', () => {
    for (const said of ['Uh huh, okay.', 'Je continue en français', 'Ann pale kreyòl', '30303', '', 'Это длинная фраза из пяти слов']) assert.equal(foreignScriptNoise(said), false, said);
  });
  it('keeps a Cyrillic dish name during a Senegalese conversation for the Thieboudienne check', () => {
    assert.equal(foreignScriptNoise('Севюджен', { cuisine: 'Senegalese' }), false);
    assert.equal(foreignScriptNoise('Севюджен', { cuisine: 'Italian' }), true);
  });
});

describe('spoken ZIP codes written as money', () => {
  it('turns a five-digit amount after a location word back into a ZIP', () => {
    assert.equal(normalizeSpokenZip('How much are eggs near $30,303?'), 'How much are eggs near 30303?');
    assert.equal(normalizeSpokenZip('My ZIP code is 30,253.'), 'My ZIP code is 30253.');
    assert.equal(normalizeSpokenZip('Find stores in $30,309.00'), 'Find stores in 30309');
  });
  it('leaves real money and other numbers alone', () => {
    assert.equal(normalizeSpokenZip('Keep it under $30,000 a year'), 'Keep it under $30,000 a year');
    assert.equal(normalizeSpokenZip('Eggs cost $3.99'), 'Eggs cost $3.99');
    assert.equal(normalizeSpokenZip('I paid $12,500 at the store'), 'I paid $12,500 at the store');
    assert.equal(normalizeSpokenZip('near 30303'), 'near 30303');
  });
});
