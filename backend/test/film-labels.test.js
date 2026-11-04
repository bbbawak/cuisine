import assert from 'node:assert/strict';
import { filmLabels, normalizeComposition, recipeCover } from '../../shared/studio-edit.js';
import { cuisineEvent } from '../../shared/cuisine-events.js';

const recipe = {
  title: 'Eru',
  ingredients: [{ name: 'Waterleaf', amount: '300', unit: 'g' }],
  steps: ['Cook the waterleaf until it softens, about 8 minutes.'],
};

describe('recipe video labels', () => {
  it('places the written amount and step on the timeline', () => {
    const labels = filmLabels(recipe, 8);
    assert.equal(labels[0].text, 'Eru');
    assert.match(labels.map((label) => label.text).join(' '), /300 g Waterleaf/);
    assert.match(labels.map((label) => label.text).join(' '), /Step 1/);
    const plan = normalizeComposition({ clips: [{ url: '/api/media/videos/abcd1234-clip.webm', start: 0, end: 8 }], labels, title: 'Eru', cover: '/photos/eru.jpg' });
    assert.equal(plan.labels.length, labels.length);
    assert.equal(plan.cover, '/photos/eru.jpg');
    assert.equal(recipeCover('https://example.com/eru.jpg'), '');
  });
  it('records a video event without a pantry payload', () => {
    const event = cuisineEvent({ type: 'video.published', actorId: 'cook', entityType: 'recipe', entityId: 'eru' });
    assert.equal(event.type, 'video.published');
    assert.equal(JSON.stringify(event).includes('amount'), false);
    assert.throws(() => cuisineEvent({ type: 'pantry.secret' }), /not recorded/);
  });
});