import assert from 'node:assert/strict';
import { rankItems, applyEvent, cleanProfile } from '../recommendations.js';
const recipe=(id,cuisine='Italian',minutes=20)=>({id:`recipe:${id}`,kind:'recipe',recipe:{id,title:id,cuisine,minutes,ingredients:[{name:'tomato'}]}});
describe('Cooking discovery recommendations',()=>{
 it('supports diverse cold starts and explicit interests without geographic assumptions',()=>{const items=[...Array.from({length:8},(_,i)=>recipe(`it${i}`)),recipe('jp','Japanese'),recipe('mx','Mexican')];const ranked=rankItems(items,{}, {mode:'world',seed:'test',limit:3});assert.equal(new Set(ranked.map(i=>i.recipe.cuisine)).size,3);const chosen=rankItems([recipe('a','Italian'),recipe('b','Japanese')],{interests:['Japanese']},{seed:'fixed',limit:1});assert.equal(chosen[0].recipe.cuisine,'Japanese');});
 it('filters hidden, excluded, following, quick and live items',()=>{const a={...recipe('a'),following:true};const b=recipe('b','Japanese',90);assert.deepEqual(rankItems([a,b],{hidden:[a.id]},{limit:5}).map(i=>i.id),[b.id]);assert.deepEqual(rankItems([a,b],{}, {mode:'following'}).map(i=>i.id),[a.id]);assert.deepEqual(rankItems([a,b],{}, {mode:'quick'}).map(i=>i.id),[a.id]);assert.equal(rankItems([a,b],{}, {exclude:[a.id,b.id]}).length,0);assert.equal(rankItems([a,b],{}, {mode:'live'}).length,0);});
 it('learns from real cooking events and treats one skip weakly',()=>{let p=cleanProfile();const japanese=recipe('b','Japanese');p=applyEvent(p,{eventId:'one',action:'cook_start'},japanese);p=applyEvent(p,{eventId:'two',action:'skip'},japanese);const related=recipe('related','Japanese');const ranked=rankItems([recipe('a'),japanese,related],p,{limit:3});assert.equal(ranked[0].id,related.id);assert.ok(!ranked.some(i=>i.id===japanese.id));});
 it('deduplicates events, bounds watch time and validates actions',()=>{const item=recipe('a');const event={eventId:'once',action:'view',seconds:99999,duration:10};const p=applyEvent({},event,item);assert.equal(p.events[0].seconds,180);assert.equal(p.events[0].completion,1);assert.equal(applyEvent(p,event,item).events.length,1);assert.throws(()=>applyEvent(p,{...event,action:'invent'},item));assert.equal(applyEvent(p,{eventId:'hide',action:'hide'},item).hidden[0],item.id);});
 it('never substitutes recipes for an empty reels feed',()=>{assert.equal(rankItems([recipe('a')],{}, {videoOnly:true}).length,0);});
 it('separates similarly themed reels and never fills the gaps with recipe cards', () => {
   const clip = (id, recipeId, following) => ({
     id, kind: 'reel', following, post: { recipeId, authorId: id, video: { url: '/media/videos/abc12345.mp4' } },
   });
   const items = [clip('a', 'jollof', true), clip('b', 'jollof', true), clip('c', 'ndole', false), recipe('d')];
   assert.deepEqual(rankItems(items, {}, { mode: 'following', videoOnly: true }).map(item => item.post.recipeId), ['jollof', 'jollof']);
   const ranked = rankItems(items, {}, { videoOnly: true, seed: 'stable' });
   assert.equal(ranked.length, 3);
   assert.notEqual(ranked[0].post.recipeId, ranked[1].post.recipeId);
   assert.notEqual(ranked[1].post.recipeId, ranked[2].post.recipeId);
 });
 it('bounds history and avoids repeated creators',()=>{const items=Array.from({length:10},(_,i)=>({...recipe(String(i)),post:{authorId:i<8?'same':`new${i}`,likes:0,comments:[]}}));const top=rankItems(items,{}, {limit:3,seed:'fixed'});assert.equal(new Set(top.map(i=>i.post.authorId)).size,3);let p=cleanProfile();for(let i=0;i<300;i++)p=applyEvent(p,{eventId:String(i),action:'save'},recipe('a'));assert.equal(p.events.length,250);});
});

describe('trending discovery', () => {
  it('ranks recent community posts by real engagement and leaves out old posts and recipes', async () => {
    const { rankItems } = await import('../recommendations.js');
    const now = Date.now();
    const post = (id, likes, days) => ({ id: `post:${id}`, kind: 'post', post: { id, likes, comments: [], createdAt: new Date(now - days * 86400000).toISOString(), authorName: id, username: id } });
    const ranked = rankItems([post('quiet', 0, 1), post('loved', 12, 3), post('old', 99, 40), { id: 'recipe:x', kind: 'recipe', recipe: { id: 'x', title: 'X', ingredients: [], steps: [] } }], {}, { mode: 'trending', limit: 10 });
    const ids = ranked.map((item) => item.id);
    if (ids.join() !== 'post:loved,post:quiet') throw new Error(`unexpected order ${ids.join()}`);
    if (ranked[0].reason !== 'Popular with cooks this fortnight' || ranked[1].reason !== 'New from the community') throw new Error('trending reasons should reflect real engagement');
  });
});
