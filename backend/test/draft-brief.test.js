import assert from 'node:assert/strict';
import { draftBrief, draftTitle } from '../../shared/draft-brief.js';

describe('draft brief', () => {
  it('keeps the dish name and records a chosen preference without naming a country tradition', () => {
    assert.equal(draftTitle('Jollof rice', { place: 'Cameroon' }), 'Jollof rice');
    assert.equal(draftTitle('Jollof rice', { protein: 'without', minutes: 60 }), 'Jollof rice (no protein, 60 min)');
    const brief = draftBrief('Jollof rice', { place: 'Cameroon', servings: 4, protein: 'without' });
    assert.match(brief, /Set cuisine to Cameroon/);
    assert.match(brief, /has not been kitchen-tested/);
    assert.match(brief, /Do not include meat/);
    assert.doesNotMatch(brief, /traditional Cameroonian/i);
    assert.equal(draftTitle('Tomato soup', { diet: 'vegan' }), 'Tomato soup (vegan)');
    assert.match(draftBrief('Tomato soup', { diet: 'vegan' }), /do not include meat, poultry, fish, dairy/i);
    assert.match(draftBrief('sushi', {}), /Salmon Nigiri Sushi/);
    assert.match(draftBrief('sushi', {}), /not a US regulatory certification/);
    assert.match(draftBrief('sushi', {}), /substantially clearer/);
  });
});
