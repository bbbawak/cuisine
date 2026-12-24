import {createCommerceSession} from '../../shared/chloe-commerce-session';
import {commerceVoiceIntent} from '../../shared/chloe-commerce-intent';
import {createCommerceProvider} from '../../shared/chloe-commerce';
import {requestJson} from '@/lib/http';
import {getApiUrl} from '@/utils/api';
import {studioVoiceAccount,onStudioVoiceAccountChange} from '@/lib/studio';
import {getSessionToken} from '@/lib/session';

// Re-check identity before each provider request and bind the request to its
// original token. A late result is discarded by the session, never adopted by
// the next account. No address, token, or quotes go into persistent storage.
export const chloeCommerce=createCommerceSession({providerFor:(actorId,current)=>{
 const guardedRequest=async<T,>(url:string,init?:RequestInit,fallback?:string,timeout?:number):Promise<T>=>{
  const token=await getSessionToken(url);
  if(!current()||!token||await studioVoiceAccount()!==actorId||!current()||await getSessionToken(url)!==token||!current())throw Object.assign(new Error('Account changed.'),{status:401});
  return requestJson<T>(url,{...init,headers:{...init?.headers,Authorization:'Bearer '+token}},fallback,timeout);
 };
 return createCommerceProvider(guardedRequest,getApiUrl());
}});
onStudioVoiceAccountChange(id=>chloeCommerce.activate(id||null));
export async function ensureChloeCommerce(expectedActor:string){
 const actual=await studioVoiceAccount();
 if(actual!==expectedActor)return false;
 chloeCommerce.activate(actual);
 return true;
}
export async function runChloeCommerceTurn(text:string,accountId?:string){
 if(!accountId||!(await ensureChloeCommerce(accountId)))return null;
 return chloeCommerce.utterance(text,accountId);
}

// Synchronous preflight: admit only an intentional commerce utterance, without
// creating account state or sending a provider request. Rechecked at dispatch.
export function previewChloeCommerceIntent(text:string,accountId?:string){
 const view=chloeCommerce.view();
 return commerceVoiceIntent(text,view.actorId===accountId?view.state:null);
}
