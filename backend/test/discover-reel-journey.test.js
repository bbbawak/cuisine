import assert from 'node:assert/strict';
import { createFeed } from '../feed.js';
import { applyEvent, rankItems } from '../recommendations.js';
import { cookHref } from '../../shared/cook-flow.js';

const creator = { id: 'creator', username: 'homecook', name: 'Home Cook' };
const viewer = { id: 'viewer', username: 'dinnercook', name: 'Dinner Cook' };
const skillet = {
  id: 'skillet', title: 'Skillet chicken', cuisine: 'French', equipment: ['skillet'],
  revision: 'revision-2', servings: 2, ingredients: [{ name: 'chicken' }],
};
const media = '/api/media/videos/abc12345.mp4';

describe('Discover Reel publishing and recommendations', () => {
  it('connects a creator and a second cook, while keeping unlinked tips public and playable', () => {
    const follows = [];
    const feed = createFeed({ follows: () => follows });
    const cover = 'data:image/jpeg;base64,YQ==';
    const linked = feed.create(creator, {
      audience: 'public', video: { url: media, cover },
      recipeId: skillet.id, recipeTitle: skillet.title, recipeRevision: skillet.revision,
    });
    const tip = feed.create(creator, { audience: 'public', video: { url: media }, text: 'A dumpling folding tip.', kind: 'tip' });
    const guestTip = feed.get(tip.id, {});
    assert.equal(guestTip.recipeId, '');
    assert.equal(guestTip.video.url, media);
    assert.equal(feed.get(linked.id, {}).video.cover, cover);
    assert.equal(feed.list(viewer, 'following').length, 0);
    follows.push({ followerId: viewer.id, hostId: creator.id, status: 'accepted' });
    assert.deepEqual(new Set(feed.list(viewer, 'following').map(post => post.id)), new Set([linked.id, tip.id]));
    const recipeLink = feed.get(linked.id, viewer);
    assert.equal(cookHref(recipeLink.recipeId, undefined, skillet.servings, recipeLink.recipeRevision), '/cook/skillet?servings=2&revision=revision-2');
  });

  it('keeps Following chronological even when older clips have more engagement', () => {
    const reel = (id, createdAt, likes) => ({ id, following: true, post: { createdAt, likes, video: { url: media } } });
    const earlier = reel('earlier', '2026-11-20', 100);
    const recent = reel('recent', '2026-11-21', 0);
    assert.deepEqual(rankItems([earlier, recent], {}, { mode: 'following', videoOnly: true }).map(item => item.id), ['recent', 'earlier']);
  });

  it('leans on saves and starts, and lowers similar clips after explicit feedback', () => {
    const meal = { id: 'meal', recipe: skillet, post: { authorId: creator.id, video: { url: media } } };
    const related = { ...meal, id: 'related' };
    const cake = { id: 'cake', recipe: { id: 'cake', title: 'Cake', ingredients: [{ name: 'flour' }] }, post: { authorId: 'baker', video: { url: media } } };
    let profile = applyEvent({}, { eventId: 'watch', action: 'view', seconds: 30, duration: 30 }, cake);
    profile = applyEvent(profile, { eventId: 'save', action: 'save' }, meal);
    profile = applyEvent(profile, { eventId: 'cook', action: 'cook_start' }, meal);
    assert.equal(rankItems([related, cake], profile, { seed: 'reels', videoOnly: true })[0].id, related.id);
    profile = applyEvent(profile, { eventId: 'less', action: 'less' }, meal);
    assert.ok(profile.hidden.includes(meal.id));
    assert.deepEqual(rankItems([related, meal, cake], profile, { seed: 'reels', videoOnly: true }).map(item => item.id), [cake.id, related.id]);
  });
});
