import {createCommerceState,commerceTurn,commercePersistenceSnapshot} from './chloe-commerce.js';
import {commerceVoiceIntent} from './chloe-commerce-intent.js';
// One transient session shared by all commerce surfaces. Authentication changes
// destroy old state and invalidate in-flight results before another account reads.
export function createCommerceSession({providerFor,now=Date.now}={}) {
 let actorId=null,state=null,epoch=0,tail=Promise.resolve(),busy=false,last=null;
 const listeners=new Set();
 const emit=()=>listeners.forEach(fn=>fn());
 const view=()=>({actorId,state:state?commercePersistenceSnapshot(state):null,quote:state?.quote||null,previous:state?.previous||null,approval:state?.approval||null,busy,outcome:last});
 function activate(id,initial={}) {
  if(id===actorId)return;
  epoch++;actorId=id||null;state=actorId?createCommerceState({actorId,...initial}):null;
  busy=false;last=null;tail=Promise.resolve();emit();
 }
 function dispatch(action,expectedActor) {
  const turnEpoch=epoch;
  async function execute(){
   if(!state||expectedActor!==actorId||turnEpoch!==epoch)return {status:'unauthorized',message:'Sign in to access your basket.'};
   busy=true;emit();
   try {
    const provider=providerFor(actorId,()=>turnEpoch===epoch&&expectedActor===actorId);
    const r=await commerceTurn(state,action,{actorId:expectedActor,provider,now:now()});
    if(turnEpoch!==epoch||expectedActor!==actorId)return {status:'stale',message:'Account changed; result discarded.'};
    state=r.state;last=r.outcome;emit();return r.outcome;
   } finally {if(turnEpoch===epoch){busy=false;emit();}}
  }
  const promise=tail.then(execute,execute);tail=promise.catch(()=>{});return promise;
 }
 async function utterance(text,expectedActor) {
  if(expectedActor!==actorId||!state)return null;
  // Parse against the same state as the committed previous turn, not stale UI.
  await tail;
  if(expectedActor!==actorId||!state)return null;
  const intent=commerceVoiceIntent(text,state);if(!intent)return null;
  if(intent.kind==='clarify'){last={status:'clarify',message:intent.message};emit();return last;}
  let result;
  for(const action of intent.actions)result=await dispatch(action,expectedActor);
  if(intent.message&&result?.status==='updated'){last={...result,message:intent.message};emit();return last;}
  return result;
 }
 return {activate,dispatch,utterance,view,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}};
}
