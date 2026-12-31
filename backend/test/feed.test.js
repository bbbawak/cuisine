import assert from 'assert';
import { createFeed } from '../feed.js';

const ada = { id: 'ada', name: 'Ada', username: 'adacooks' };
const koa = { id: 'koa', name: 'Koa', username: 'koacooks' };
const nia = { id: 'nia', name: 'Nia', username: 'niacooks' };

function follows() {
  return [
    { followerId: 'ada', hostId: 'koa', hostName: 'Koa', hostUsername: 'koacooks', status: 'accepted' },
    { followerId: 'koa', hostId: 'ada', hostName: 'Ada', hostUsername: 'adacooks', status: 'accepted' },
    { followerId: 'nia', hostId: 'ada', hostName: 'Ada', hostUsername: 'adacooks', status: 'accepted' },
  ];
}

describe('friends feed', () => {
  it('returns the same post when a publish is retried with the same request id', () => {
    const feed = createFeed({ follows });
    const first = feed.create(ada, { text: 'Jollof for the table.', audience: 'public', requestId: 'studio-publish-1', video: { url: '/media/videos/abc12345-ffee.mp4' } });
    const second = feed.create(ada, { text: 'A different caption.', audience: 'public', requestId: 'studio-publish-1', video: { url: '/media/videos/abc12345-ffee.mp4' } });
    const other = feed.create(koa, { text: 'Jollof for the table.', audience: 'public', requestId: 'studio-publish-1' });
    assert.equal(second.id, first.id);
    assert.notEqual(other.id, first.id);
    assert.equal(feed.posts.filter((post) => post.authorId === 'ada' && post.requestId === 'studio-publish-1').length, 1);
  });
  it('opens the exact public clip for a guest with its linked revision and valid captions', () => {
    const feed = createFeed({ follows });
    const clip = feed.create(ada, {
      text: 'Cooking jollof.', audience: 'public', recipeId: 'jollof', recipeRevision: 'rev-42',
      video: { url: '/media/videos/abc12345-ffee.mp4', captionsBurnedIn: true, captions: [
        { start: 0, end: 2, text: 'Stir the rice.' },
        { start: 5, end: 4, text: 'Invalid timing' },
      ] },
    });
    const guest = feed.get(clip.id, {});
    assert.equal(guest.recipeId, 'jollof');
    assert.equal(guest.recipeRevision, 'rev-42');
    assert.deepEqual(guest.video.captions, [{ start: 0, end: 2, text: 'Stir the rice.' }]);
    assert.equal(guest.video.captionsBurnedIn, true);
  });

  it('shows a public post to anyone and keeps a private post with its author', () => {
    const feed = createFeed({ follows });
    feed.create(ada, { text: 'Jollof for lunch.', audience: 'public' });
    feed.create(ada, { text: 'Notes for myself.', audience: 'private' });
    const guest = feed.list({}, 'foryou');
    assert.equal(guest.length, 1);
    assert.equal(guest[0].text, 'Jollof for lunch.');
    assert.equal(guest[0].likes, 0);
    const mine = feed.list({ personId: 'ada', name: 'Ada', username: 'adacooks' }, 'foryou');
    assert.equal(mine.length, 1);
    const journal = feed.list({ personId: 'ada', name: 'Ada', username: 'adacooks' }, 'following');
    assert.equal(journal.some((item) => item.text === 'Notes for myself.'), true);
    assert.equal(feed.list({ personId: 'koa', name: 'Koa', username: 'koacooks' }, 'following').some((item) => item.text === 'Notes for myself.'), false);
  });

  it('shows a followers post when the follow was saved by username', () => {
    const feed = createFeed({ follows: () => [{ followerId: 'ada', hostName: 'Koa', hostUsername: 'koacooks', status: 'accepted' }] });
    feed.create(koa, { text: 'Beans on the stove.', audience: 'followers' });
    assert.equal(feed.list({ personId: 'ada', name: 'Ada', username: 'adacooks' }, 'following').some((item) => item.text === 'Beans on the stove.'), true);
    assert.equal(feed.list({ personId: 'nia', name: 'Nia', username: 'niacooks' }, 'following').some((item) => item.text === 'Beans on the stove.'), false);
  });

  it('limits a friends post to mutual follows', () => {
    const feed = createFeed({ follows });
    feed.create(ada, { text: 'Egusi tonight.', audience: 'friends' });
    assert.equal(feed.list({ personId: 'ada', name: 'Ada', username: 'adacooks' }, 'foryou').length, 0);
    assert.equal(feed.list({ personId: 'ada', name: 'Ada', username: 'adacooks' }, 'following').some((item) => item.text === 'Egusi tonight.'), true);
    assert.equal(feed.list({ personId: 'koa', name: 'Koa', username: 'koacooks' }, 'friends').length, 1);
    assert.equal(feed.list({ personId: 'nia', name: 'Nia', username: 'niacooks' }, 'friends').length, 0);
    assert.equal(feed.list({ personId: 'nia', name: 'Nia', username: 'niacooks' }, 'following').length, 0);
  });

  it('counts a real like and refuses a comment with a phone number', () => {
    const feed = createFeed({ follows });
    const post = feed.create(ada, { text: 'Plantain and eggs.', audience: 'public', recipeId: 'jollof', recipeTitle: 'Jollof Rice' });
    const liked = feed.like(post.id, { personId: 'koa', name: 'Koa', username: 'koacooks' });
    assert.equal(liked.likes, 1);
    assert.equal(liked.liked, true);
    const again = feed.like(post.id, { personId: 'koa', name: 'Koa', username: 'koacooks' });
    assert.equal(again.likes, 0);
    assert.throws(() => feed.comment(post.id, { personId: 'nia', name: 'Nia', username: 'niacooks' }, 'Call me at 555-010-1212'), /phone|comment/i);
    const noted = feed.comment(post.id, { personId: 'nia', name: 'Nia', username: 'niacooks' }, 'I want to cook this.');
    assert.equal(noted.comments.length, 1);
    assert.equal(noted.recipeTitle, 'Jollof Rice');
  });

  it('hides a reported post from the person who reported it', () => {
    const feed = createFeed({ follows });
    const post = feed.create(ada, { text: 'Pepper soup.', audience: 'public' });
    feed.report(post.id, { personId: 'koa' });
    assert.equal(feed.list({ personId: 'koa', name: 'Koa', username: 'koacooks' }, 'foryou').length, 0);
    assert.equal(feed.list({}, 'foryou').length, 1);
  });
});

describe('video posts', () => {
  it('can browse breakfast reels separately from breakfast posts', () => {
    const feed = createFeed();
    const tags = { meal: 'breakfast', cuisine: 'Nigerian', minutes: 12, audience: 'public' };
    const written = feed.create(ada, { ...tags, text: 'How I make ogi' });
    const reel = feed.create(ada, { ...tags, text: 'Frying akara', video: { url: '/media/videos/abc12345-ffee.mp4' } });
    feed.create(ada, { ...tags, meal: 'dinner', text: 'Dinner tonight' });
    const q = 'Nigerian breakfast under 15 minutes';
    assert.deepEqual(feed.page({}, 'foryou', { q, kind: 'posts' }).posts.map(post => post.id), [written.id]);
    assert.deepEqual(feed.page({}, 'videos', { q }).posts.map(post => post.id), [reel.id]);
  });

  it('accepts an uploaded video path and lists it in the videos lane', () => {
    const feed = createFeed({ follows });
    feed.create(ada, { text: 'Folding koki parcels.', audience: 'public', video: { url: '/media/videos/abc12345-ffee.mp4' } });
    feed.create(ada, { text: 'Just a photo day.', audience: 'public' });
    const videos = feed.list({}, 'videos');
    assert.equal(videos.length, 1);
    assert.equal(videos[0].video.url, '/media/videos/abc12345-ffee.mp4');
  });

  it('refuses video links that are not uploads, and photos mixed with a video', () => {
    const feed = createFeed({ follows });
    assert.throws(() => feed.create(ada, { text: 'Watch', audience: 'public', video: { url: 'https://example.com/a.mp4' } }), /Upload the video first/);
    assert.throws(() => feed.create(ada, { text: 'Both', audience: 'public', video: { url: '/media/videos/abc12345-ffee.mp4' }, photos: ['data:image/png;base64,AAAA'] }), /not both/);
  });

  it('keeps a followers-only video out of the public videos lane', () => {
    const feed = createFeed({ follows });
    feed.create(ada, { text: 'Only for followers.', audience: 'followers', video: { url: '/media/videos/abc12345-ffee.mp4' } });
    assert.equal(feed.list({}, 'videos').length, 0);
  });
});

describe('single post', () => {
  it('opens a public post for anyone and hides a private one from others', () => {
    const feed = createFeed({ follows });
    const open = feed.create(ada, { text: 'Open pot of egusi.', audience: 'public' });
    const mine = feed.create(ada, { text: 'Private notes.', audience: 'private' });
    assert.equal(feed.get(open.id, {}).text, 'Open pot of egusi.');
    assert.throws(() => feed.get(mine.id, { personId: 'koa', name: 'Koa', username: 'koacooks' }), /not available/);
    assert.equal(feed.get(mine.id, { personId: 'ada', name: 'Ada', username: 'adacooks' }).text, 'Private notes.');
  });
});

describe('videos lane visibility', () => {
  it('shows a friends-only video to the author and their friends, but not to strangers', () => {
    const feed = createFeed({ follows });
    feed.create(ada, { text: 'Friends only clip.', audience: 'friends', video: { url: '/media/videos/abc12345-ffee.mp4' } });
    assert.equal(feed.list({ personId: 'ada', name: 'Ada', username: 'adacooks' }, 'videos').length, 1);
    assert.equal(feed.list({ personId: 'koa', name: 'Koa', username: 'koacooks' }, 'videos').length, 1);
    assert.equal(feed.list({}, 'videos').length, 0);
  });
});

describe('post kinds', () => {
  it('keeps a known kind and treats anything else as a meal', () => {
    const feed = createFeed({ follows });
    assert.equal(feed.create(ada, { text: 'How long do you soak egusi?', audience: 'public', kind: 'question' }).kind, 'question');
    assert.equal(feed.create(ada, { text: 'Jollof tonight', audience: 'public', kind: 'advert' }).kind, 'meal');
  });
});

describe('community feed pages', () => {
  it('does not collide when posts are created in the same millisecond', () => {
    const feed = createFeed({ follows });
    const now = Date.now, random = Math.random;
    try {
      Date.now = () => 1798646400000;
      Math.random = () => 0.5;
      for (let i = 0; i < 57; i++) feed.create(ada, { text: `Soup ${i}` });
    } finally { Date.now = now; Math.random = random; }
    feed.posts.forEach(post => post.createdAt = '2026-12-30T12:00:00.000Z');
    const ids = []; let cursor = '';
    do {
      const page = feed.page({}, 'foryou', { limit: 12, cursor });
      ids.push(...page.posts.map(post => post.id)); cursor = page.nextCursor || '';
    } while (cursor);
    assert.equal(ids.length, 57);
    assert.equal(new Set(ids).size, 57);
  });
  it('uses the same ordering for mixed-case legacy IDs and cursor comparisons', () => {
    const feed = createFeed({ follows });
    for (const id of ['post-a', 'post-A', 'post-Z', 'post-z']) {
      feed.create(ada, { text: 'Soup' });
      Object.assign(feed.posts[0], { id, createdAt: '2026-12-30T12:00:00.000Z' });
    }
    const ids = []; let cursor = '';
    do {
      const page = feed.page({}, 'foryou', { limit: 1, cursor });
      ids.push(...page.posts.map(post => post.id)); cursor = page.nextCursor || '';
    } while (cursor);
    assert.deepEqual(ids, ['post-z', 'post-a', 'post-Z', 'post-A']);
  });
  it('reaches posts beyond the former 40-row preview without repeating entries', () => {
    const feed=createFeed({follows});
    for(let i=0;i<57;i++)feed.create(ada,{text:`Kitchen meal ${i}`,audience:'public'});
    const ids=[];let cursor='';
    do {const result=feed.page({},'foryou',{limit:12,cursor});ids.push(...result.posts.map(post=>post.id));cursor=result.nextCursor||'';}while(cursor);
    assert.equal(ids.length,57);assert.equal(new Set(ids).size,57);
  });
  it('searches and filters before paging while preserving private audiences', () => {
    const feed=createFeed({follows});
    for(let i=0;i<45;i++)feed.create(ada,{text:`Dinner ${i}`,audience:'public'});
    feed.create(ada,{text:'Broth technique',kind:'tip',audience:'public'});
    feed.create(ada,{text:'Broth private note',kind:'tip',audience:'private'});
    const page=feed.page({},'foryou',{q:'broth',kind:'tip',limit:12});
    assert.equal(page.posts.length,1);assert.equal(page.posts[0].text,'Broth technique');
  });
  it('rejects a cursor from another search and handles equal timestamps consistently', () => {
    const feed=createFeed({follows});
    for(let i=0;i<15;i++)feed.create(ada,{text:'Soup',audience:'public'});
    feed.posts.forEach(post=>post.createdAt='2026-10-30T12:00:00.000Z');
    const first=feed.page({},'foryou',{limit:8,q:'Soup'});
    const second=feed.page({},'foryou',{limit:8,q:'Soup',cursor:first.nextCursor});
    assert.equal(new Set([...first.posts,...second.posts].map(post=>post.id)).size,15);
    assert.throws(()=>feed.page({},'foryou',{q:'Rice',cursor:first.nextCursor}),/Refresh the feed/);
  });
});

describe('feed follower account authority', () => {
  it('denies a name-only legacy follow access to an account-bound followers post', () => {
    const feed = createFeed({ follows: () => [{ followerId: ada.id, hostName: koa.name, status: 'accepted' }] });
    const post = feed.create(koa, { text: 'Private preparation notes.', audience: 'followers' });
    assert.equal(feed.list({ personId: ada.id, name: ada.name, username: ada.username }, 'following').some(item => item.id === post.id), false);
    assert.throws(() => feed.get(post.id, { personId: ada.id, name: ada.name, username: ada.username }), /not available|not found|cannot/i);
  });

  it('denies mutual name-only relationships access to friends posts', () => {
    const feed = createFeed({ follows: () => [
      { followerId: ada.id, hostName: koa.name, status: 'accepted' },
      { followerId: koa.id, hostName: ada.name, status: 'accepted' },
    ] });
    feed.create(koa, { text: 'Private dinner notes.', audience: 'friends' });
    assert.equal(feed.list({ personId: ada.id, name: ada.name, username: ada.username }, 'friends').length, 0);
  });

  it('preserves approved account-id relationships after display names change', () => {
    const feed = createFeed({ follows: () => [{ followerId: ada.id, hostId: koa.id, hostName: 'Old name', hostUsername: 'old_username', status: 'accepted' }] });
    const post = feed.create(koa, { text: 'Beans on the stove.', audience: 'followers' });
    assert.equal(feed.get(post.id, { personId: ada.id, name: 'New name', username: ada.username }).id, post.id);
  });
});
