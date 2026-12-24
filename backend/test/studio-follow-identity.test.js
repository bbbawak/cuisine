import assert from 'node:assert/strict';
import { createFeed } from '../feed.js';
import {createStudio, followHost, inbox, profileFor, removeFollower, reviewFollow, saveProfile, setCookShelf} from '../studio.js';

function setup() {
  const store = createStudio();
  for (const [id, username] of [['a', 'cook_a'], ['b', 'cook_b']]) {
    saveProfile(store, {personId:id, username, name:'Same Display Name', isPrivate:true});
  }
  const follow=(hostUsername,on=true)=>followHost(store,{hostUsername,followerId:'fan',followerName:'Fixture Fan'},on);
  return {store,follow};
}

describe('private follow identity boundary',()=>{
  it('never shares pending requests or legacy name-only notices across accounts',()=>{
    const {store,follow}=setup();
    assert.equal(follow('cook_a').status,'pending');
    assert.equal(inbox(store,{personId:'a',name:'Renamed Cook'}).requests[0].followerId,'fan');
    assert.deepEqual(inbox(store,{personId:'b',name:'Same Display Name'}).requests,[]);
    assert.throws(()=>reviewFollow(store,'b','fan',true),/not waiting/);
    store.notices.push({personName:'Same Display Name',text:'Legacy private notice'});
    assert.deepEqual(inbox(store,{personId:'b',name:'Same Display Name'}).notices,[]);
    assert.deepEqual(inbox(store,{name:'Same Display Name'}).requests,[]);
  });

  it('keeps approved follows stable across retries and independent for same-name hosts',()=>{
    const {store,follow}=setup();
    follow('cook_a');
    assert.equal(follow('cook_a').status,'pending');
    assert.equal(store.notices.length,1,'same request must not create two notices');
    reviewFollow(store,'a','fan',true);
    assert.equal(follow('cook_a').status,'accepted');
    assert.deepEqual(follow('cook_b').following.map(row=>row.hostId),['a','b']);
    assert.equal(profileFor(store,'cook_a','fan').youFollow,true);
    assert.equal(profileFor(store,'cook_b','fan').youPending,true);
    follow('cook_b',false);
    assert.equal(profileFor(store,'cook_a','fan').youFollow,true);
    assert.throws(()=>removeFollower(store,'b','fan'),/not following/);
    removeFollower(store,'a','fan');
    assert.equal(profileFor(store,'cook_a','fan').youFollow,false);
  });

  it('does not grant private shelf access from a display-name-only legacy row',()=>{
    const {store}=setup();
    setCookShelf(store,'a',{saved:[{id:'jollof',title:'Jollof Rice'}]});
    store.follows.push({followerId:'fan',hostName:'Same Display Name',status:'accepted'});
    assert.equal(profileFor(store,'cook_a','fan').youFollow,false);
    assert.deepEqual(profileFor(store,'cook_a','fan').saved,[]);
    assert.equal(profileFor(store,'cook_b','fan').followerCount,0);
  });
});

describe('post write visibility',()=>{
  it('gives a restricted post and an unknown ID the same 404 for reports, likes and comments',()=>{
    const feed=createFeed();
    const author={id:'owner',name:'Owner Cook',username:'owner_cook'};
    const observer={id:'outsider',name:'Other Cook',username:'other_cook'};
    const hidden=feed.create(author,{text:'Private cooking notes',audience:'private'});
    for(const id of [hidden.id,'missing-id']) {
      const operations=[()=>feed.report(id,observer),()=>feed.like(id,observer),()=>feed.comment(id,observer,'Great recipe')];
      for(const operation of operations) assert.throws(operation,{status:404,message:'That post is not available.'});
    }
    const visible=feed.create(author,{text:'Public cooking notes',audience:'public'});
    assert.deepEqual(feed.report(visible.id,observer),{ok:true});
    assert.throws(()=>feed.get(visible.id,observer),{status:404});
    assert.equal(feed.get(visible.id,author).id,visible.id);
  });
});
