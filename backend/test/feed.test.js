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

  it('limits a friends post to mutual follows', () => {
    const feed = createFeed({ follows });
    feed.create(ada, { text: 'Egusi tonight.', audience: 'friends' });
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
