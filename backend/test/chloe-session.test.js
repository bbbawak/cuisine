import assert from 'node:assert/strict';
import {
  clarifyingQuestion,
  emptyChloeSession,
  mergeChloeSession,
  shouldOfferAllergyAsk,
} from '../../shared/chloe-session.js';
import { softenSpeechTypos } from '../../shared/chef-conversation.js';

describe('Chloe session + speech soften', () => {
  it('offers one allergy clarifying question when unknown', () => {
    const session = emptyChloeSession();
    assert.match(clarifyingQuestion(session), /allerg/i);
    assert.equal(shouldOfferAllergyAsk(session, 'What should I cook for dinner?'), true);
    assert.equal(shouldOfferAllergyAsk(mergeChloeSession(session, { allergyAsked: true }), 'What should I cook?'), false);
  });

  it('softens pep per soup and khach apuri for search', () => {
    assert.match(softenSpeechTypos('pep per soup'), /pepper soup/i);
    assert.match(softenSpeechTypos('khach apuri'), /khachapuri/i);
    assert.match(softenSpeechTypos('chin chin'), /chin chin/i);
  });
});
