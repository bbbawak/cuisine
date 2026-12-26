import assert from 'node:assert/strict';
import { reviewedDraftCommand, asksForActionHistory, asksForChloeActions, chloeActions, dictatedGroceryItems, groceryDictationPrompt, restoreDictatedList } from '../../shared/chloe-actions.js';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';
import { groceryListHandlers } from '../grocery-list-routes.js';

describe('Chloe actions', () => {
  it('offers actions before a recipe is picked, then offers the current grocery decision', () => {
    const initial = chloeActions().map(action => action.label);
    assert.ok(initial.includes('Make a grocery list'));
    assert.ok(initial.includes('Cook with what I have'));
    for (const label of ['Show my week', 'Surprise me', 'Write a recipe', 'Friends are coming', 'My saved recipes', 'Message someone', 'Time dinner']) {
      assert.ok(initial.includes(label), label);
    }
    assert.ok(!initial.includes('Read saved list'));
    assert.ok(chloeActions({savedList:true}).some(action => action.label === 'Read saved list'));
    assert.ok(chloeActions({savedList:true}).some(action => action.label === 'Compare grocery prices'));
    assert.deepEqual(chloeActions({groceryDraft:true}).map(action => action.request), ['Read the list','Yes, save it','No']);
    assert.deepEqual(chloeActions({otherDraft:true}), []);
  });
  it('accepts a capability request and item dictation after transcription', () => {
    for (const command of ['What can you do for me?', 'Show me your actions']) {
      assert.equal(asksForChloeActions(command), true);
      assert.equal(admitChloeAudio(command, {active:true}), true);
    }
    assert.equal(asksForActionHistory('What did you do for me?'), true);
    assert.equal(admitChloeAudio('Show me my recent actions', {active:true}), true);
    assert.equal(asksForActionHistory('What do you think I should cook?'), false);
    assert.equal(admitChloeAudio('two onions, rice and spinach', {active:true, spoken:groceryDictationPrompt}), true);
    assert.deepEqual(dictatedGroceryItems('two onions, rice and spinach', true).map(row=>row.name), ['onions','rice','spinach']);
    assert.equal(dictatedGroceryItems('What should I cook?', true), null);
    assert.equal(dictatedGroceryItems('Save a grocery list with everything missing'), null);
    assert.equal(dictatedGroceryItems('Save a grocery list with eggs and no peanuts'), null);
    assert.equal(dictatedGroceryItems('two onions'), null);
  });
  it('names the draft before sending, reading or canceling it', () => {
    for (const action of chloeActions({message:true})) {
      assert.ok(reviewedDraftCommand(action.request));
      assert.equal(admitChloeAudio(action.request, {active:true}),true);
    }
    assert.equal(reviewedDraftCommand('Send this message'),'send-message');
    assert.equal(reviewedDraftCommand('Do not send this message'),'');
    assert.equal(reviewedDraftCommand('Yes'),'');
    assert.equal(reviewedDraftCommand('Cancel pantry update'),'cancel-pantry');
    assert.equal(reviewedDraftCommand('Cancel this plan'),'cancel-plan');
  });
  it('can save, replay the same draft and reopen the measured list through the account route', async () => {
    const list = { id:'chloe-list-demo',title:'Shopping',savedAt:new Date().toISOString(),
      items:dictatedGroceryItems('Save a grocery list with two onions, one bag of rice, and mac and cheese.') };
    assert.deepEqual(list.items.map(i=>[i.amount,i.name]), [['2','onions'],['1 bag','rice'],['','mac and cheese']]);
    const restored = restoreDictatedList(JSON.parse(JSON.stringify(list)));
    assert.ok(restored);
    assert.equal(restoreDictatedList({...list,items:[null]}),null);
    const store = new Map();
    const routes = groceryListHandlers(()=>({
      saveDocument:async(k,v)=>store.set(k,structuredClone(v)),
      documentsLike:async(prefix)=>[...store].filter(([k])=>k.startsWith(prefix)).map(([,v])=>v),
    }));
    const run = async (name,body) => {
      let result;
      await routes[name]({actor:{id:'action-cook'},params:{id:list.id},body}, {status(){return this;},json(value){result=value;}});
      return result;
    };
    for(const draft of [list, restored]) assert.deepEqual(await run('save',{list:draft}),{saved:true,id:list.id});
    assert.deepEqual((await run('read',{})).lists,[list]);
  });
});

describe('Dictated “a” and “an” amounts', () => {
  it('reads “a bag of rice” as one bag of rice', async () => {
    const { dictatedGroceryItems } = await import('../../shared/chloe-actions.js');
    const assert = (await import('node:assert/strict')).default;
    assert.deepEqual(dictatedGroceryItems('two onions and a bag of rice', true).map(item => [item.amount, item.name]), [['2', 'onions'], ['1 bag', 'rice']]);
    assert.deepEqual(dictatedGroceryItems('an onion', true).map(item => [item.amount, item.name]), [['1', 'onion']]);
  });
});
