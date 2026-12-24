import test from 'node:test';
import assert from 'node:assert/strict';
import {loadDiscoverPlaces, shouldShowDiscoverPlaces, discoverFeedFormat, isPublicCookingReel, discoverBrowseLabel} from './discover-places.js';
const places = [{cuisine:'Italian'},{cuisine:'Japanese'},{cuisine:'Nigeria'}];
const dish = (id) => ({id, image:'illustration.jpg', ingredients:['rice']});
test('keeps successful, photo-backed regional recipes when another region fails', async () => {
  const pages = await loadDiscoverPlaces(places, async (cuisine) => {
    if (cuisine === 'Japanese') throw new Error('fixture unavailable');
    return [{id:'no-photo', ingredients:['rice']}, ...Array.from({length:8}, (_,i)=>dish(cuisine+i))];
  });
  assert.deepEqual(pages.map(x=>[x.cuisine,x.recipes.length,x.unavailable]), [
    ['Italian',6,false],['Japanese',0,true],['Nigeria',6,false],
  ]);
});
test('distinguishes unavailable regions from legitimately empty results, then permits retry', async () => {
  const first = await loadDiscoverPlaces(places, async (cuisine) => {
    if (cuisine!=='Nigeria') throw new Error('offline');
    return [];
  });
  assert.deepEqual(first.map(x=>x.unavailable),[true,true,false]);
  const after = await loadDiscoverPlaces(places, async (cuisine) => [dish(cuisine)]);
  assert.ok(after.every(x=>!x.unavailable && x.recipes.length===1));
});

test('uses bundled recipes for a failed region only, never for a real empty live result', async () => {
  const used = [];
  const data = await loadDiscoverPlaces(places, async (cuisine) => {
    if (cuisine === 'Japanese') throw new Error('deadline');
    return cuisine === 'Nigeria' ? [] : [dish('live')];
  }, (cuisine) => { used.push(cuisine); return [dish('bundled')]; });
  assert.deepEqual(used, ['Japanese']);
  assert.deepEqual(data.map(x => [x.recipes[0]?.id, x.unavailable]), [
    ['live',false], ['bundled',true], [undefined,false],
  ]);
});

test('preserves the original clips route and clips-specific deep links', () => {
  assert.equal(shouldShowDiscoverPlaces(), false);
  assert.equal(shouldShowDiscoverPlaces({places:'1'}), true);
  for (const p of [{clips:'1'},{preferences:'1'},{start:'post-id'}]) {
    assert.equal(shouldShowDiscoverPlaces(p), false);
    assert.equal(shouldShowDiscoverPlaces({...p, places:'1'}), false);
  }
});

test('defaults to public reels without changing established clips URLs', () => {
  assert.equal(discoverFeedFormat(), 'public-reels');
  for (const p of [{ clips: '1' }, { start: 'abc' }, { preferences: '1' }]) {
    assert.equal(discoverFeedFormat(p), 'mixed');
  }
  assert.equal(discoverBrowseLabel(320), 'Cuisines');
  assert.equal(discoverBrowseLabel(1024), 'Browse cuisines');
});

test('public reels exclude private, restricted, and non-video items', () => {
  const post = { video: { url: '/api/media/videos/fixture' }, audience: 'public' };
  assert.equal(isPublicCookingReel({ post }), true);
  for (const item of [null, { recipe: { image: 'photo' } }, { post: { ...post, audience: 'followers' } },
    { post: { ...post, isPrivate: true } }, { post: { ...post, video: {} } }]) {
    assert.equal(isPublicCookingReel(item), false);
  }
});
