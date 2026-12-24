// Run with: node --test backend/test/community-multi-persona.node.mjs
// Pure isolated in-memory community tests. Does not create real accounts or access production.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFeed } from '../feed.js';

const cooks = Object.fromEntries(['creator','follower','friend','stranger','reporter','moderator'].map((id) => [id, { id, personId:id, name:id, username:`${id}cook` }]));
const relationships = [
  { followerId:'follower',hostId:'creator',status:'accepted' },
  { followerId:'friend',hostId:'creator',status:'accepted' },
  { followerId:'creator',hostId:'friend',status:'accepted' },
];
function fresh(){return createFeed({follows:()=>relationships});}
function sees(feed, person, post, lane='following') {return feed.list(person,lane,{all:true}).some(x=>x.id===post.id);}

test('six-persona public, private, followers, and mutual-friends visibility',()=>{
  const feed=fresh();
  const publicPost=feed.create(cooks.creator,{text:'Koki cooking day',audience:'public'});
  const privatePost=feed.create(cooks.creator,{text:'Private notes for testing',audience:'private'});
  const followersPost=feed.create(cooks.creator,{text:'Followers prep tips',audience:'followers'});
  const friendsPost=feed.create(cooks.creator,{text:'Friends sharing egusi',audience:'friends'});
  for(const person of Object.values(cooks)) assert.equal(sees(feed,person,publicPost,'foryou'),true);
  assert.equal(sees(feed,{},publicPost,'foryou'),true);
  assert.equal(sees(feed,cooks.creator,privatePost),true);
  for(const role of ['follower','friend','stranger','reporter','moderator']) {
    assert.equal(sees(feed,cooks[role],privatePost),false,`private leaked to ${role}`);
    assert.throws(()=>feed.get(privatePost.id,cooks[role]),/not available/i);
  }
  for(const role of ['follower','friend']) assert.equal(sees(feed,cooks[role],followersPost),true);
  for(const role of ['stranger','reporter','moderator']) assert.equal(sees(feed,cooks[role],followersPost),false);
  assert.equal(sees(feed,cooks.friend,friendsPost,'friends'),true);
  for(const role of ['follower','stranger','reporter']) assert.equal(sees(feed,cooks[role],friendsPost,'friends'),false);
});

test('guest cannot like/comment; authorized user can and can undo like',()=>{
  const feed=fresh(); const post=feed.create(cooks.creator,{text:'Cooking jollof today',audience:'public'});
  assert.throws(()=>feed.like(post.id,{}),/Create an account/);
  assert.throws(()=>feed.comment(post.id,{},'Looks nice'),/Create an account/);
  assert.equal(feed.like(post.id,cooks.follower).likes,1);
  assert.equal(feed.like(post.id,cooks.follower).likes,0);
  assert.equal(feed.comment(post.id,cooks.stranger,'Great cooking technique').comments.length,1);
  assert.throws(()=>feed.comment(post.id,cooks.reporter,'Call 555-010-1212'),/phone|comments/i);
});

test('report hides the post only from reporter, never deletes a public post',()=>{
  const feed=fresh(); const post=feed.create(cooks.creator,{text:'Cooking stew today',audience:'public'});
  assert.equal(sees(feed,cooks.reporter,post,'foryou'),true);
  feed.report(post.id,cooks.reporter);
  assert.equal(sees(feed,cooks.reporter,post,'foryou'),false);
  assert.equal(sees(feed,cooks.stranger,post,'foryou'),true);
  assert.equal(sees(feed,{},post,'foryou'),true);
});

test('duplicate publish request creates exactly one post for a creator',()=>{
  const feed=fresh();
  const first=feed.create(cooks.creator,{text:'Koki recipe video',audience:'public',requestId:'studio-test-retry-1'});
  const second=feed.create(cooks.creator,{text:'Updated caption',audience:'public',requestId:'studio-test-retry-1'});
  assert.equal(first.id,second.id);
  assert.equal(feed.posts.filter(p=>p.authorId==='creator'&&p.requestId==='studio-test-retry-1').length,1);
  const another=feed.create(cooks.friend,{text:'Their own video',audience:'public',requestId:'studio-test-retry-1'});
  assert.notEqual(another.id,first.id);
});

test('only post owner may remove post and removal does not alter other posts',()=>{
  const feed=fresh();
  const post=feed.create(cooks.creator,{text:'How to steam bean pudding',audience:'public'});
  const other=feed.create(cooks.friend,{text:'My own meal',audience:'public'});
  assert.throws(()=>feed.remove(post.id,cooks.stranger),/not yours/i);
  feed.remove(post.id,cooks.creator);
  assert.equal(sees(feed,{},post,'foryou'),false);
  assert.equal(sees(feed,{},other,'foryou'),true);
});

test('restricted videos do not appear in guest public reels or single-post lookup',()=>{
  const feed=fresh();
  const video=feed.create(cooks.creator,{text:'Private cooking video',audience:'followers',video:{url:'/media/videos/abc12345-ffee.mp4'}});
  assert.equal(sees(feed,{},video,'videos'),false);
  assert.equal(sees(feed,cooks.follower,video,'videos'),true);
  assert.throws(()=>feed.get(video.id,cooks.stranger),/not available/i);
});

test('inaccessible posts reject report, like and comment with the same not-available response',()=>{
  const feed=fresh();
  const privatePost=feed.create(cooks.creator,{text:'Private kitchen notes',audience:'private'});
  const friendsPost=feed.create(cooks.creator,{text:'Friends-only cooking tips',audience:'friends'});
  const missing='not-an-existing-post';
  for(const id of [privatePost.id,friendsPost.id,missing]) {
    for(const mutate of [()=>feed.report(id,cooks.stranger),()=>feed.like(id,cooks.stranger),()=>feed.comment(id,cooks.stranger,'Nice recipe')]) {
      assert.throws(mutate,{status:404,message:'That post is not available.'});
    }
  }
  const allowed=feed.create(cooks.creator,{text:'Followers-only ingredient tips',audience:'followers'});
  assert.deepEqual(feed.report(allowed.id,cooks.follower),{ok:true});
  assert.throws(()=>feed.get(allowed.id,cooks.follower),{status:404});
  assert.equal(feed.get(allowed.id,cooks.friend).id,allowed.id);
  feed.remove(friendsPost.id,cooks.creator);
  assert.throws(()=>feed.report(friendsPost.id,cooks.friend),{status:404});
});
