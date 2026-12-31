import assert from 'node:assert/strict';
import {createLocalVoiceStore,executeLocalPreference,localPreferenceIntent,localVoiceKey,proactiveEnabled} from '../../shared/chloe-local-preferences.js';
const memory = () => {const rows=new Map();return {rows,getItem:async key=>rows.get(key)||null,setItem:async(key,value)=>{rows.set(key,value);}};};
const now = new Date(2026,11,24,13);
describe('Voice blueprint local actions, consent and readback',()=>{
  it('claims due reminders in visible-sized batches without dropping later reminders',async()=>{
    const store=createLocalVoiceStore(memory(),'a');
    for(let index=0;index<7;index++)await store.add({id:'r'+index,task:'task '+index,at:now.getTime()+index});
    const first=await store.claimDue(now.getTime()+10,3);
    const second=await store.claimDue(now.getTime()+10,3);
    const third=await store.claimDue(now.getTime()+10,3);
    assert.deepEqual([first.length,second.length,third.length],[3,3,1]);
    assert.equal(new Set([...first,...second,...third].map(row=>row.id)).size,7);
    assert.deepEqual(await store.claimDue(now.getTime()+10,3),[]);
  });
  it('does not save an inferred dinner hour without consent, preserves account isolation',async()=>{
    const storage=memory(); const a=createLocalVoiceStore(storage,'a');const b=createLocalVoiceStore(storage,'b');
    storage.rows.set('cuisine.chloe.dinner-time','9 PM');
    const offer=await executeLocalPreference(localPreferenceIntent('We usually eat around seven'),a,now);
    assert.match(offer.line,/Should I remember 7:00 PM/); assert.equal(storage.rows.has(localVoiceKey('a')),false);
    const saved=await executeLocalPreference(localPreferenceIntent('yes',offer.pending),a,now);
    assert.equal(saved.saved,true); assert.equal((await a.read()).dinnerTime,'7:00 PM');assert.equal((await b.read()).dinnerTime,'');
    assert.match((await executeLocalPreference(localPreferenceIntent('What is my dinner time'),a,now)).line,/7:00 PM/);
    await executeLocalPreference(localPreferenceIntent('Forget my dinner time'),a,now);assert.equal((await a.read()).dinnerTime,'');
  });
  it('does not silently save a guessed reminder time or hardcoded task',async()=>{
    const store=createLocalVoiceStore(memory(),'a');
    const offer=await executeLocalPreference(localPreferenceIntent('Remind me about the frozen chicken tomorrow'),store,now);
    assert.match(offer.line,/AM or PM/); assert.equal((await store.read()).reminders.length,0);
    const saved=await executeLocalPreference(localPreferenceIntent('at 5 PM',offer.pending),store,now);
    assert.equal(saved.saved,true); assert.match(saved.line,/frozen chicken/);assert.match(saved.line,/not as a background notification/);
    const original=(await store.read()).reminders[0];
    assert.equal(original.at,new Date(2026,11,25,17).getTime());
    await executeLocalPreference(localPreferenceIntent('Remind me about the frozen chicken tomorrow at 5 PM'),store,now);
    assert.equal((await store.read()).reminders.length,1);
    assert.deepEqual(await store.claimDue(original.at-1),[]);
    const [first,second]=await Promise.all([store.claimDue(original.at),store.claimDue(original.at)]);
    assert.equal(first.length+second.length,1);
  });
  it('lists and cancels a real saved record, rejects past times and ambiguous clock', async()=>{
    const store=createLocalVoiceStore(memory(),'a');
    const past=await executeLocalPreference(localPreferenceIntent('Remind me about bread today at 9 AM'),store,now);
    assert.equal(past.saved,false);
    const result=await executeLocalPreference(localPreferenceIntent('Remind me about bread tomorrow at 9 AM'),store,now);
    assert.equal(result.saved,true);
    assert.match((await executeLocalPreference(localPreferenceIntent('Show my reminders'),store,now)).line,/bread/);
    assert.equal((await executeLocalPreference(localPreferenceIntent('Cancel my reminder about bread'),store,now)).saved,true);
    assert.equal((await store.claimDue(now.getTime()+2*86400000)).length,0);
    assert.equal(proactiveEnabled(null),false);assert.equal(proactiveEnabled('quiet'),false);assert.equal(proactiveEnabled('enabled'),true);
  });
  it('does not claim a save if persistent readback fails',async()=>{
    const store=createLocalVoiceStore({getItem:async()=>null,setItem:async()=>{}},'a');
    await assert.rejects(executeLocalPreference(localPreferenceIntent('Remember my dinner time is 7 PM'),store,now),/Could not confirm/);
  });
});

describe('Reviewed durable preference registry',()=>{
 it('never saves temporary statements, only a specific reviewed amount or rule',async()=>{
 const storage=memory(),a=createLocalVoiceStore(storage,'a'),b=createLocalVoiceStore(storage,'b');
 assert.equal(localPreferenceIntent('I am vegetarian'),null);assert.equal(localPreferenceIntent('No peanuts tonight'),null);
 const proposal=await executeLocalPreference(localPreferenceIntent('Remember I am vegetarian'),a,now);assert.match(proposal.line,/usual diet: vegetarian/);assert.deepEqual((await a.read()).memory,{});
 assert.equal((await executeLocalPreference(localPreferenceIntent('Yes',proposal.pending),a,now)).saved,true);
 assert.equal((await a.read()).memory.diet.value,'vegetarian');assert.deepEqual((await b.read()).memory,{});
 const allergy=await executeLocalPreference(localPreferenceIntent("Remember I'm allergic to peanuts"),a,now);assert.match(allergy.line,/ingredients to avoid: peanuts/);await executeLocalPreference(localPreferenceIntent('yes',allergy.pending),a,now);
 assert.match((await executeLocalPreference(localPreferenceIntent('Show my saved preferences'),a,now)).line,/vegetarian.*peanuts/);
 const revision=await executeLocalPreference(localPreferenceIntent('Change my saved diet to pescatarian'),a,now);await executeLocalPreference(localPreferenceIntent('no',revision.pending),a,now);assert.equal((await a.read()).memory.diet.value,'vegetarian');
 await executeLocalPreference(localPreferenceIntent('Forget my saved diet'),a,now);assert.equal((await a.read()).memory.diet,undefined);
 await executeLocalPreference(localPreferenceIntent('Disable memory'),a,now);assert.equal((await a.read()).memoryEnabled,false);assert.equal((await executeLocalPreference(localPreferenceIntent('Remember my usual diet is vegan'),a,now)).saved,false);
 await executeLocalPreference(localPreferenceIntent('Clear all my saved preferences'),a,now);assert.deepEqual((await a.read()).memory,{});assert.equal((await a.read()).memoryEnabled,false);
 });
});
