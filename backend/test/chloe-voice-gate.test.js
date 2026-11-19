import assert from 'node:assert/strict';
import { canDispatchRecipeLookup, mergeVoiceFragments, shouldAcceptVoiceTurn } from '../../shared/chloe-voice-gate.js';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';

describe('Chloe voice gate (hands-free listening)', () => {
  it('rejects unfinished and background transcripts — stay silent', () => {
    assert.equal(shouldAcceptVoiceTurn('I mean, because').ok, false);
    assert.equal(shouldAcceptVoiceTurn('I mean, because').hold, true);
    assert.equal(shouldAcceptVoiceTurn('Breaking news about Nvidia CEO Jensen Huang may have been compromised').ok, false);
    assert.equal(shouldAcceptVoiceTurn('um').ok, false);
    assert.equal(shouldAcceptVoiceTurn('').ok, false);
    assert.equal(shouldAcceptVoiceTurn('chips and flavors for the whole family this weekend on sale', { active: true, priorMode: 'ideas' }).ok, false);
  });

  it('accepts mic checks, meal advice, and corn cravings', () => {
    assert.equal(shouldAcceptVoiceTurn('Hey Chloe can you hear me').ok, true);
    assert.equal(shouldAcceptVoiceTurn('What do you think I can eat').ok, true);
    assert.equal(shouldAcceptVoiceTurn('I want to eat corn Chef').ok, true);
  });

  it('only dispatches recipe lookup with clear retrieval intent', () => {
    assert.equal(canDispatchRecipeLookup('Open a recipe for Mexican street corn', {
      kind: 'recipe', dish: 'Mexican street corn', original: 'Open a recipe for Mexican street corn',
    }), true);
    assert.equal(canDispatchRecipeLookup('How do I make Eru?', {
      kind: 'recipe', dish: 'Eru', original: 'How do I make Eru?',
    }), true);
    assert.equal(canDispatchRecipeLookup('When did you learn that Nvidia CEO Jensen Huang may have been compromised', {
      kind: 'recipe', dish: 'When did you learn that Nvidia CEO Jensen Huang may have been compromised',
    }), false);
    assert.equal(canDispatchRecipeLookup('chips and flavors for the whole family this weekend on sale', {
      kind: 'recipe', dish: 'chips and flavors',
    }), false);
  });

  it('routes Nvidia / hear / eat / corn / street corn correctly end to end', () => {
    assert.equal(interpretChefChatTurn('When did you learn that Nvidia CEO Jensen Huang may have been compromised').kind, 'chat');
    assert.notEqual(interpretChefChatTurn('When did you learn that Nvidia CEO Jensen Huang may have been compromised').kind, 'recipe');
    assert.equal(interpretChefChatTurn('What do you think I can eat').mode, 'ideas');
    const corn = interpretChefChatTurn('I want to eat corn Chef');
    assert.notEqual(corn.kind, 'recipe');
    assert.ok(corn.kind === 'decide' || corn.kind === 'chat');
    const open = interpretChefChatTurn('Open a recipe for Mexican street corn');
    assert.equal(open.kind, 'recipe');
    assert.match(String(open.dish || ''), /mexican street corn/i);
    assert.doesNotMatch(String(open.dish || ''), /^open/i);
    const ideas = interpretChefChatTurn('What can I eat');
    const second = interpretChefChatTurn('Show me the second one', { previous: ideas });
    assert.equal(second.kind, 'recipe');
    assert.match(String(second.dish || ''), /lentil/i);
  });

  it('merges short speech fragments', () => {
    assert.equal(mergeVoiceFragments('I want to eat', 'corn Chef'), 'I want to eat corn Chef');
  });
});
