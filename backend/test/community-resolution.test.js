import assert from 'node:assert/strict';
import { resolveCommunity, generatedImageMayAttach } from '../../shared/community-resolution.js';
import { rememberFlight } from '../../shared/recipe-memory.js';

function plate(id, extra = {}) {
  return {
    id,
    source: 'community',
    privacy: 'public',
    title: extra.title || 'Jollof Rice',
    cuisine: extra.cuisine || 'Ghana',
    ownerId: extra.ownerId || `cook-${id}`,
    ownerName: extra.ownerName || 'Cook',
    chefVerified: extra.chefVerified === true,
    ingredients: [
      { name: 'Rice', amount: '2', unit: 'cups' },
      { name: 'Tomato', amount: '4', unit: 'whole' },
    ],
    steps: [
      'Simmer the rice and tomato over medium heat until the rice is tender.',
      'Rest the pot off the heat until the steam settles.',
    ],
    likes: extra.likes || [],
    votes: extra.votes || [],
    invalidInteractions: extra.invalidInteractions || [],
    ...extra.rest,
  };
}

describe('community recipe resolution', () => {
  it('lets a non-verified cook outrank a verified chef when the votes are higher', () => {
    const decision = resolveCommunity({
      query: 'jollof',
      place: 'Ghana',
      recipes: [
        plate('verified', { ownerId: 'chef', chefVerified: true, votes: ['one'] }),
        plate('home', { ownerId: 'ada', votes: ['one', 'two', 'three'] }),
      ],
    });
    assert.equal(decision.recipe.id, 'home');
    assert.equal(decision.recipe.chefVerified, false);
    assert.equal(decision.recipe.communityVotes, 3);
    assert.equal(decision.usedVotes, true);
  });

  it('ranks Recommended by votes, and does not let a cook report outrank those votes', () => {
    const recipes = [
      plate('voted', { ownerId: 'a', votes: ['one', 'two', 'three'] }),
      plate('cooked', { ownerId: 'b', votes: ['one'], rest: { cooked: ['sam', 'jo'] } }),
      plate('liked', { ownerId: 'c', likes: ['one', 'two', 'three', 'four'] }),
    ];
    const recommended = resolveCommunity({ query: 'jollof', place: 'Ghana', recipes });
    const voted = resolveCommunity({ query: 'jollof', place: 'Ghana', recipes, sort: 'most-voted' });
    const liked = resolveCommunity({ query: 'jollof', place: 'Ghana', recipes, sort: 'most-liked' });
    assert.equal(recommended.recipe.id, 'voted');
    assert.equal(recommended.recipe.resolutionLabel, 'Community recipe');
    assert.equal(recommended.recipe.communityEngagement, 'votes');
    assert.equal(voted.recipe.id, 'voted');
    assert.equal(liked.recipe.id, 'liked');
  });

  it('uses likes when the candidate set has no votes, and keeps the two sorts separate', () => {
    const recipes = [
      plate('quiet', { ownerId: 'a', likes: ['one'] }),
      plate('liked', { ownerId: 'b', likes: ['one', 'two'] }),
    ];
    const recommended = resolveCommunity({ query: 'jollof', place: 'Ghana', recipes });
    const liked = resolveCommunity({ query: 'jollof', place: 'Ghana', recipes, sort: 'most-liked' });
    const voted = resolveCommunity({ query: 'jollof', place: 'Ghana', recipes, sort: 'most-voted' });
    assert.equal(recommended.recipe.id, 'liked');
    assert.equal(recommended.recipe.communityEngagement, 'likes');
    assert.equal(liked.recipe.communityLikes, 2);
    assert.equal(voted.recipe.communityVotes, 0);
  });

  it('breaks a tie with verified-chef status, then a stable id', () => {
    const tied = resolveCommunity({
      query: 'jollof',
      place: 'Ghana',
      recipes: [
        plate('b-home', { ownerId: 'b', votes: ['one'] }),
        plate('a-chef', { ownerId: 'a', chefVerified: true, votes: ['two'] }),
      ],
    });
    assert.equal(tied.recipe.id, 'a-chef');
    const same = resolveCommunity({
      query: 'jollof',
      place: 'Ghana',
      recipes: [plate('zeta', { ownerId: 'z' }), plate('alpha', { ownerId: 'a' })],
    });
    assert.equal(same.recipe.id, 'alpha');
  });

  it('keeps a zero-engagement public recipe and ignores a video-only reel', () => {
    const decision = resolveCommunity({
      query: 'jollof',
      place: 'Ghana',
      recipes: [plate('plain', { ownerId: 'ada' })],
      posts: [
        { id: 'reel-1', authorId: 'kojo', audience: 'public', video: { url: '/api/media/videos/abcdefgh.mp4' }, recipeTitle: 'Jollof Rice', likes: ['many'] },
      ],
    });
    assert.equal(decision.recipe.id, 'plain');
    assert.equal(decision.recipe.communityLikes, 0);
    assert.equal(decision.relatedVideos.length, 1);
    assert.equal(decision.relatedVideos[0].id, 'reel-1');
  });

  it('accepts a pasted public recipe and counts one account once across that cook’s posts', () => {
    const pasted = plate('pasted', { ownerId: 'ada' });
    const decision = resolveCommunity({
      query: 'jollof',
      place: 'Ghana',
      posts: [
        { id: 'p1', authorId: 'ada', authorName: 'Ada', audience: 'public', likes: ['sam', { accountId: 'sam', reversed: true }, 'jo'], recipe: pasted },
        { id: 'p2', authorId: 'ada', authorName: 'Ada', audience: 'public', likes: ['sam', 'bo'], recipe: pasted },
      ],
    });
    assert.equal(decision.recipe.id, 'pasted');
    assert.equal(decision.recipe.ownerId, 'ada');
    assert.equal(decision.recipe.communityLikes, 3);
  });

  it('hides a private recipe, a deleted post, and a regional mismatch', () => {
    const decision = resolveCommunity({
      query: 'jollof',
      place: 'Ghana',
      viewer: { id: 'guest' },
      recipes: [
        plate('secret', { rest: { privacy: 'private' } }),
        plate('nigeria', { cuisine: 'Nigeria', likes: ['a', 'b', 'c'] }),
      ],
      posts: [
        { id: 'gone', authorId: 'ada', audience: 'public', removed: true, likes: ['a'], recipe: plate('deleted-post', { ownerId: 'ada' }) },
      ],
    });
    assert.equal(decision.recipe, null);
  });

  it('asks for a version when public recipes disagree on the region', () => {
    const decision = resolveCommunity({
      query: 'jollof',
      recipes: [plate('gh', { cuisine: 'Ghana' }), plate('ng', { cuisine: 'Nigeria' })],
    });
    assert.equal(decision.clarify, true);
    assert.equal(decision.recipe, null);
    assert.equal(decision.versions.length, 2);
  });

  it('does not replace a cook’s photo or attach a late image to another version', () => {
    assert.equal(generatedImageMayAttach({ id: 'c1', source: 'community', image: '/cook.jpg' }, { imageSource: 'generated' }), false);
    assert.equal(generatedImageMayAttach({ id: 'g1', source: 'generated', image: '/plate.jpg' }, { imageSource: 'generated', recipeId: 'g1' }), false);
    assert.equal(generatedImageMayAttach({ id: 'g1', source: 'generated' }, { imageSource: 'generated', recipeId: 'g2' }), false);
    assert.equal(generatedImageMayAttach({ id: 'g1', source: 'generated' }, { imageSource: 'generated', recipeId: 'g1' }), true);
  });

  it('runs one generation when two callers ask for the same dish', async () => {
    let calls = 0;
    const key = `community-flight-${Date.now()}`;
    const work = async () => { calls += 1; return 'ready'; };
    const [first, second] = await Promise.all([rememberFlight(key, work), rememberFlight(key, work)]);
    assert.equal(first, 'ready');
    assert.equal(second, 'ready');
    assert.equal(calls, 1);
  });

  it('gives Cameroonian Ndolé to the unverified cook with more votes and keeps the reel related', () => {
    const votes = (prefix, count) => Array.from({ length: count }, (_, index) => `${prefix}${index}`);
    const decision = resolveCommunity({
      query: 'ndole',
      place: 'Cameroon',
      recipes: [
        plate('chef', { title: 'Ndole', cuisine: 'Cameroon', ownerId: 'chef', chefVerified: true, votes: votes('c', 18) }),
        plate('home', { title: 'Ndole', cuisine: 'Cameroon', ownerId: 'ada', votes: votes('h', 26) }),
      ],
      posts: [{
        id: 'reel-ndole', authorId: 'kojo', audience: 'public', recipeTitle: 'Ndole',
        video: { url: '/api/media/videos/abcdefgh.mp4' }, likes: votes('l', 20),
      }],
    });
    assert.equal(decision.recipe.id, 'home');
    assert.equal(decision.recipe.chefVerified, false);
    assert.equal(decision.recipe.communityVotes, 26);
    assert.equal(decision.recipe.resolutionLabel, 'Community recipe');
    assert.equal(decision.relatedVideos[0].id, 'reel-ndole');
    assert.equal(decision.shares.length, 0);
  });

  it('hides a blocked creator, an unpublished recipe, and does not credit a shared link to the poster', () => {
    const hidden = resolveCommunity({
      query: 'jollof',
      place: 'Ghana',
      viewer: { id: 'guest', blocked: ['ada'] },
      recipes: [plate('ada-plate', { ownerId: 'ada' })],
    });
    const unpublished = resolveCommunity({
      query: 'jollof',
      place: 'Ghana',
      recipes: [plate('draft', { ownerId: 'ada', rest: { published: false } })],
    });
    const share = resolveCommunity({
      query: 'jollof',
      place: 'Ghana',
      posts: [{ id: 'share-1', authorId: 'ada', audience: 'public', sourceUrl: 'https://publisher.example/jollof', recipeTitle: 'Jollof Rice' }],
    });
    assert.equal(hidden.recipe, null);
    assert.equal(unpublished.recipe, null);
    assert.equal(share.recipe, null);
    assert.equal(share.shares[0].url, 'https://publisher.example/jollof');
    assert.equal(share.shares[0].authorId, '');
    assert.equal(share.shares[0].posterId, 'ada');
  });

  it('does not let a stale image job replace a newer recipe version', () => {
    assert.equal(generatedImageMayAttach({ id: 'g1', source: 'generated', revision: 2 }, { imageSource: 'generated', recipeId: 'g1', revision: 1 }), false);
    assert.equal(generatedImageMayAttach({ id: 'g1', source: 'generated', revision: 2 }, { imageSource: 'generated', recipeId: 'g1', revision: 2 }), true);
  });
});
