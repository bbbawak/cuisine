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

describe('Chloe selected recipe memory', () => {
  it('keeps the recipe and servings through an unrelated turn and a storage reload', () => {
    const cooking = emptyChloeSession({ activeRecipeId: 'eru', activeServings: 3, lastTurn: { kind: 'chat', mode: 'joke' } });
    const unpacked = JSON.parse(JSON.stringify(cooking));
    const restored = mergeChloeSession(emptyChloeSession(unpacked), { goal: 'Is the microphone on?' });
    assert.equal(restored.activeRecipeId, 'eru');
    assert.equal(restored.activeServings, 3);
  });
});

describe('Chloe task refresh', () => {
  it('restores an Eru grocery preview with its exact recipe revision and no authorization to save', () => {
    const pendingGrocery = {
      name: 'update_shopping_list', recipeId: 'eru', recipeRevision: 'eru-v2', title: 'Eru',
      servings: 3, missing: ['500 g Waterleaf'], excluded: ['red palm oil'], confirmed: true,
    };
    const restored = mergeChloeSession(emptyChloeSession(), JSON.parse(JSON.stringify({
      activeRecipeId: 'eru', activeServings: 3, activeRecipeRevision: 'eru-v2', activeStep: 2, pendingGrocery,
    })));
    assert.equal(restored.activeStep, 2);
    assert.equal(restored.activeRecipeRevision, 'eru-v2');
    assert.equal(restored.pendingGrocery.servings, 3);
    assert.deepEqual(restored.pendingGrocery.missing, ['500 g Waterleaf']);
    assert.equal(restored.pendingGrocery.confirmed, undefined);
    assert.equal(emptyChloeSession({ pendingGrocery: { ...pendingGrocery, recipeRevision: '' } }).pendingGrocery, null);
  });
});
