import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { mediaGrant } from './studio.js';
const problem=(status,message)=>Object.assign(new Error(message),{status});
export function createLiveMedia({store,env=process.env,client}={}){
 const raw=String(env.LIVEKIT_URL||env.LIVEKIT_WS_URL||'').trim();let url;try{url=new URL(raw.replace(/^https:/,'wss:').replace(/^http:/,'ws:'));}catch{}
 const testBlocked=['test','e2e'].includes(env.NODE_ENV)&&env.CUISINE_TEST_LIVE_SERVICES!=='1';
 const configured=!testBlocked&&Boolean(url&&['ws:','wss:'].includes(url.protocol)&&env.LIVEKIT_API_KEY&&env.LIVEKIT_API_SECRET);
 const httpUrl=url?url.toString().replace(/^wss:/,'https:').replace(/^ws:/,'http:'):'';
 const service=client||(configured?new RoomServiceClient(httpUrl,env.LIVEKIT_API_KEY,env.LIVEKIT_API_SECRET):null);
 const issued=new Map();const dirty=new Set();let statusCache=null;let checkedAt=0;const name=code=>`studio-${String(code).toUpperCase()}`;
 const ignoreMissing=error=>{if(![404,'not_found',5].includes(error?.status)&&![404,'not_found',5].includes(error?.code)&&!/not found/i.test(error?.message||''))throw error;};
 async function health(force=false){if(!configured)return {configured:false,status:'not_configured'};if(!force&&statusCache&&Date.now()-checkedAt<30000)return statusCache;try{await service.listRooms();statusCache={configured:true,status:'ready',provider:url.hostname.endsWith('.livekit.cloud')?'LiveKit Cloud':'LiveKit'};}catch{statusCache={configured:true,status:'unreachable',provider:'LiveKit',message:'The live media service could not be reached.'};}checkedAt=Date.now();return statusCache;}
 async function grant(code,input){const allowed=mediaGrant(store,code,input);if(!configured)throw problem(503,'Live video is not configured.');const token=new AccessToken(env.LIVEKIT_API_KEY,env.LIVEKIT_API_SECRET,{identity:allowed.identity,name:allowed.name||allowed.identity,ttl:300});token.addGrant({roomJoin:true,room:name(code),canPublish:allowed.publish===true,canSubscribe:true,canPublishData:false});const room=name(code);if(!issued.has(room))issued.set(room,new Map());issued.get(room).set(allowed.identity,Date.now());return {token:await token.toJwt(),url:url.toString().replace(/\/$/,''),publish:allowed.publish===true,expiresIn:300};}
 async function reconcile(code){if(!service)return {ok:false,reason:'not_configured'};const roomName=name(code);const session=store.sessions.find(s=>s.code===String(code).toUpperCase());
  try{let participants=[];try{participants=await service.listParticipants(roomName);}catch(error){ignoreMissing(error);}
   const ended=!session||['ended','canceled'].includes(session.status);
   if(ended){const identities=new Set([...(issued.get(roomName)?.keys()||[]),...participants.map(p=>p.identity)]);for(const identity of identities)try{await service.removeParticipant(roomName,identity);}catch(error){ignoreMissing(error);}try{await service.deleteRoom(roomName);}catch(error){ignoreMissing(error);}issued.delete(roomName);}
   else{for(const person of participants){const id=person.identity.startsWith('watch-')?person.identity.slice(6):person.identity;const member=session.people.find(p=>p.id===id);const viewer=member||store.profiles.find(p=>p.id===id)||{id,name:person.name};let allowed;try{allowed=mediaGrant(store,code,{personId:id,name:viewer.name,watch:true,watchId:id});}catch{}
     if(!allowed){await service.removeParticipant(roomName,person.identity);continue;}
     if(Boolean(person.permission?.canPublish)!==Boolean(allowed.publish)){await service.updateParticipant(roomName,person.identity,undefined,{canPublish:allowed.publish,canSubscribe:true,canPublishData:false});}
   }}dirty.delete(code);return {ok:true};
  }catch{dirty.add(code);return {ok:false,reason:'sync_failed',message:'Room changes were saved. Live media permissions are reconnecting; keep your camera off until confirmed.'};}
 }
 const timer=setInterval(()=>{for(const code of [...dirty])void reconcile(code);},5000);timer.unref?.();
 return {configured,health,grant,reconcile,close:()=>clearInterval(timer)};
}
