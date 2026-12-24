import assert from 'node:assert/strict';
import {createLiveMedia} from '../live-media.js';
import {createStudio,createSession,startSession,joinSession,requestStage,reviewStage,leaveStage,blockPerson,endSession} from '../studio.js';
import {mediaGrant} from '../studio.js';
import {voiceSessionConfig,createVoiceSecret,COOK_VOICE_SECONDS,voiceProviderFailure} from '../voice-realtime.js';
const setup=()=>{const store=createStudio();const session=createSession(store,{hostId:'host',hostName:'Host',title:'Live test',recipeId:'miso',adult:true,conduct:true,visibility:'public',goLive:true});return {store,session};};
describe('Live media authority',()=>{
 it('starts Chloe with semantic turn detection and the restored context', () => {
   const history = [
     { role: 'system', text: 'Untrusted role' },
     { role: 'user', text: 'I have no oven.' },
     { role: 'assistant', text: 'Use a skillet.' },
   ];
   const config = voiceSessionConfig(null, 0, { mode: 'chloe', context: { history, diet: 'Peanut allergy', task: JSON.stringify({ goal: 'Plan dinners for two', pendingPlan: [{ title: 'Lentil stew' }] }), gateAudio: true } });
   assert.equal(config.audio.input.turn_detection.type, 'semantic_vad');
   assert.equal(config.audio.input.turn_detection.eagerness, 'low');
   assert.equal(config.audio.input.noise_reduction.type, 'near_field');
   assert.match(config.instructions, /I have no oven/);
   assert.match(config.instructions, /Use a skillet/);
   assert.match(config.instructions, /Peanut allergy/);
   assert.match(config.instructions, /Plan dinners for two/);
   assert.match(config.instructions, /Lentil stew/);
   assert.equal(config.audio.input.turn_detection.create_response, false);
   assert.equal(config.audio.input.turn_detection.interrupt_response, false);
   assert.match(config.instructions, /in your own words/);
   assert.match(config.instructions, /165°F/);
   assert.doesNotMatch(config.instructions, /Untrusted role/);
 });
 it('does not grant a private room to a stranger with the host display name',()=>{const {store,session}=setup();session.visibility='invite';assert.throws(()=>mediaGrant(store,session.code,{personId:'stranger',name:'Host',watch:true}),/not public|Join the session/);});
 it('reports configuration honestly without fabricating a connection',async()=>{const {store}=setup();const media=createLiveMedia({store,env:{}});assert.equal((await media.health()).status,'not_configured');media.close();});
 it('revokes a blocked viewer and terminates media when the host ends',async()=>{const {store,session}=setup();joinSession(store,session.code,{personId:'guest',name:'Guest',adult:true,conduct:true});const calls=[];const client={listRooms:async()=>[],listParticipants:async()=>[{identity:'guest',name:'Guest',permission:{canPublish:false}}],removeParticipant:async(...args)=>calls.push(['remove',...args]),deleteRoom:async(...args)=>calls.push(['delete',...args]),updateParticipant:async(...args)=>calls.push(['update',...args])};const media=createLiveMedia({store,env:{LIVEKIT_URL:'wss://example.test',LIVEKIT_API_KEY:'local-test',LIVEKIT_API_SECRET:'test-only-secret-that-is-long-enough'},client});assert.equal((await media.health()).status,'ready');assert.equal((await media.grant(session.code,{personId:'guest',name:'Guest'})).publish,false);blockPerson(store,session.code,'host','Guest');await assert.rejects(()=>media.grant(session.code,{personId:'guest',name:'Guest'}));await media.reconcile(session.code);assert.ok(calls.some(c=>c[0]==='remove'&&c[2]==='guest'));endSession(store,session.code,'host');await media.reconcile(session.code);assert.ok(calls.some(c=>c[0]==='delete'));media.close();});
});
describe('GPT Realtime voice configuration',()=>{
 it('uses the requested GA model with current recipe context and short spoken responses',()=>{const config=voiceSessionConfig({title:'Miso Soup',ingredients:[{name:'Miso'}],steps:['Warm stock.','Stir miso off the heat.']},1,{mode:'chloe',cook:{dish:'Butternut squash soup',equipment:'stovetop',step:'simmer',confirmedStep:'the squash softened'}});assert.equal(config.model,'gpt-realtime');assert.ok(config.instructions.includes('Stir miso off the heat.'));assert.ok(config.instructions.includes('"currentStep":1'));assert.ok(config.instructions.includes('Equipment: stovetop'));assert.ok(config.instructions.includes('Confirmed progress: the squash softened'));assert.ok(config.instructions.includes('Last instruction given: simmer'));assert.equal(config.audio.input.transcription.model,'gpt-4o-mini-transcribe');assert.equal(config.audio.input.turn_detection.interrupt_response,false);assert.equal(config.audio.input.turn_detection.create_response,false);assert.deepEqual(config.output_modalities,['audio']);});
 it('returns only an ephemeral token and hashes the account identifier upstream',async()=>{let request;const result=await createVoiceSecret({apiKey:'server-only-test',accountId:'private-id',fetcher:async(url,options)=>{request=options;return {ok:true,json:async()=>({value:'ek_test',expires_at:123})};}});assert.equal(result.token,'ek_test');assert.equal(result.model,'gpt-realtime');assert.ok(!Object.values(result).includes('server-only-test'));assert.notEqual(request.headers['OpenAI-Safety-Identifier'],'private-id');assert.equal(JSON.parse(request.body).expires_after.seconds,COOK_VOICE_SECONDS);});
 it('does not expose provider errors or credentials',async()=>{await assert.rejects(()=>createVoiceSecret({apiKey:'server-only-test',fetcher:async()=>({ok:false,status:401,json:async()=>({error:{message:'sensitive provider details'}})})}),error=>error.status===503&&!error.message.includes('sensitive'));});
 it('classifies provider failures safely and never includes provider text or tokens', async()=>{
    for (const [status,code,reason] of [[400,'invalid_request_error','voice_request_rejected'],[401,'invalid_api_key','voice_authorization_failed'],[404,'model_not_found','voice_model_unavailable'],[429,'insufficient_quota','voice_credit_unavailable'],[429,'rate_limit_exceeded','voice_rate_limited'],[503,'server_error','voice_provider_unavailable']]) {
      const raw = {error:{code,message:'SECRET-DO-NOT-EXPOSE',param:'SECRET-PARAM'}};
      assert.equal(voiceProviderFailure(status,raw),reason);
      await assert.rejects(()=>createVoiceSecret({apiKey:'secret-fixture',fetcher:async()=>({ok:false,status,json:async()=>raw})}),err=>{
        assert.equal(err.voiceReason,reason);
        assert.equal(err.providerStatus,status);
        assert.equal(err.status,reason==='voice_rate_limited'?429:503);
        assert(!JSON.stringify(err).includes('SECRET-DO-NOT-EXPOSE'));
        assert(!JSON.stringify(err).includes('SECRET-PARAM'));
        return true;
      });
    }
 });
 it('classifies network and invalid response without claiming microphone failed',async()=>{
   await assert.rejects(()=>createVoiceSecret({apiKey:'fixture',fetcher:async()=>{throw Error('secret-network-details');}}),err=>err.voiceReason==='voice_provider_unavailable' && err.providerStatus===0 && !err.message.includes('secret-network-details'));
   await assert.rejects(()=>createVoiceSecret({apiKey:'fixture',fetcher:async()=>({ok:true,status:200,json:async()=>({})})}),err=>err.voiceReason==='voice_provider_unavailable');
 });
 it('keeps Studio private voice responsive without changing immersive turn admission',async()=>{
   const immersive=voiceSessionConfig(null,0,{mode:'chloe'});
   const studio=voiceSessionConfig(null,0,{mode:'chloe',roomCoach:true});
   assert.equal(immersive.audio.input.turn_detection.create_response,false);
   assert.equal(immersive.audio.input.turn_detection.interrupt_response,false);
   assert.equal(studio.audio.input.turn_detection.create_response,true);
   assert.equal(studio.audio.input.turn_detection.interrupt_response,true);
   assert.equal(studio.audio.input.turn_detection.type,'semantic_vad');
   assert.equal(studio.audio.input.transcription.model,'gpt-4o-mini-transcribe');
   let request;
   await createVoiceSecret({apiKey:'synthetic',roomCoach:true,mode:'chloe',fetcher:async(_,options)=>{request=JSON.parse(options.body);return {ok:true,json:async()=>({value:'fixture',expires_at:123})};}});
   assert.equal(request.session.audio.input.turn_detection.create_response,true);
   assert.equal(request.session.audio.input.turn_detection.interrupt_response,true);
 });
});
