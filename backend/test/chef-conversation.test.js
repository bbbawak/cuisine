import assert from 'node:assert/strict';
import { interpretCookingRequest } from '../../shared/cooking-intent.js';
import {
  editDistance,
  interpretChefTurn,
  recommendationCopy,
  RECOMMENDATION_LIMIT,
} from '../../shared/chef-conversation.js';

describe('Chef conversation routing', () => {
  it('treats typo’d soup recommendation as a category ask, not a dish title', () => {
    const turn = interpretChefTurn('why soup do you recommed');
    assert.equal(turn?.intent, 'recommend_category');
    assert.equal(turn?.category, 'soup');

    const intent = interpretCookingRequest('why soup do you recommed');
    assert.equal(intent.intent, 'recommend_category');
    assert.equal(intent.dish, '');
    assert.equal(intent.category, 'soup');
  });

  it('keeps soup follow-up after “what should I cook?”', () => {
    const prior = interpretCookingRequest('What should I cook?');
    assert.equal(prior.intent, 'suggest');
    const next = interpretCookingRequest('what soup do you recommend?', prior);
    assert.equal(next.intent, 'recommend_category');
    assert.equal(next.category, 'soup');
  });

  it('narrows with a bare category after a suggestion', () => {
    const prior = { intent: 'suggest', meal: 'dinner' };
    const turn = interpretChefTurn('soup', { previousIntent: prior });
    assert.equal(turn?.intent, 'recommend_category');
    assert.equal(turn?.category, 'soup');
  });

  it('does not swallow a named dish for soup category', () => {
    assert.notEqual(interpretCookingRequest('pepper soup').intent, 'recommend_category');
    assert.notEqual(interpretCookingRequest('what about pepper soup?').intent, 'recommend_category');
  });

  it('tolerates near-miss recommend spelling', () => {
    assert.ok(editDistance('recommed', 'recommend') <= 2);
    assert.equal(interpretChefTurn('suggest a stew')?.category, 'stew');
  });

  it('writes focused recommendation copy without claiming 62 no-guess picks', () => {
    const line = recommendationCopy({ categoryLabel: 'soup', shown: 4, total: 40 });
    assert.match(line, /soup/i);
    assert.match(line, /4/);
    assert.doesNotMatch(line, /no guessing/i);
    assert.equal(RECOMMENDATION_LIMIT, 5);
  });

  it('reads “what can i cock with rice” as cook-with-ingredient, not a dish title', () => {
    const intent = interpretCookingRequest('what can i cock with rice');
    assert.equal(intent.intent, 'recommend_category');
    assert.match(String(intent.queryHint || intent.categoryLabel || ''), /rice/i);
    assert.equal(intent.dish, '');
  });
});
