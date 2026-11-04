import assert from 'node:assert/strict';
import { regionalPreparation } from '../../shared/regional-preparations.js';
import { draftBrief } from '../../shared/draft-brief.js';

describe('regional preparations', () => {
  it('grounds Cameroon Jollof in an attributed household method', () => {
    const context = regionalPreparation('Jollof', 'Cameroon');
    assert.match(context.url, /^https:\/\/www.preciouscore.com\//);
    const prompt = draftBrief('Jollof', { place: 'Cameroon' });
    assert.match(prompt, /cook the rice separately/i);
    assert.match(prompt, /not.*national rule/i);
    assert.match(prompt, /personal adaptations/);
  });
  it('does not transfer Cameroon evidence to another country or dish', () => {
    assert.equal(regionalPreparation('Jollof', 'Nigeria'), null);
    assert.equal(regionalPreparation('Egusi', 'Cameroon'), null);
    assert.doesNotMatch(draftBrief('Jollof', { place: 'Japan' }), /preciouscore/);
    assert.match(draftBrief('Jollof', { place: 'Japan' }), /regional knowledge is insufficient/);
  });
});
