import assert from 'node:assert/strict';
import {createLocalVoiceStore,executeLocalPreference,localPreferenceIntent,localVoiceKey,proactiveEnabled} from '../../shared/chloe-local-preferences.js';
const memory = () => {const rows=new Map();return {rows,getItem:async key=>rows.get(key)||null,setItem:async(key,value)=>{rows.set(key,value);}};};
const now = new Date(2026,11,24,13);
describe('Voice blueprint local actions, consent and readback',()=>{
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
