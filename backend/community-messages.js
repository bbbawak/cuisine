import {createHash,randomUUID} from 'node:crypto';
const LIMIT=400;
const problem=(status,message)=>Object.assign(Error(message),{status});
const cleanId=v=>typeof v==='string'&&v.length>0&&v.length<=160&&v.trim()===v?v:'';
const key=id=>'community-inbox-v2:'+createHash('sha256').update(id).digest('hex');
function parsed(value){if(typeof value==='string'){try{return JSON.parse(value);}catch{return null;}}return value;}
function ownRows(value,id){
 return (Array.isArray(value)?value:[]).filter(x=>x&&typeof x.id==='string'&&typeof x.body==='string'&&
 cleanId(x.fromId)&&cleanId(x.toId)&&(x.fromId===id||x.toId===id)).map(x=>({
 id:x.id,fromId:x.fromId,fromName:String(x.fromName||'Cook').slice(0,40),toId:x.toId,toName:String(x.toName||'Cook').slice(0,40),
 body:x.body.slice(0,280),at:Number.isFinite(Number(x.at))?Number(x.at):0,read:x.read===true,...(typeof x.requestId==='string'?{requestId:x.requestId}:{})}));
}
const sort=rows=>rows.sort((a,b)=>b.at-a.at||b.id.localeCompare(a.id)).slice(0,LIMIT);
function inboxRow(doc,id){
 const p=parsed(doc);if(!p||p.ownerId!==id||!Array.isArray(p.messages))throw problem(503,'Private inbox is unavailable.');
 return sort(ownRows(p.messages,id));
}
async function legacy(db,id){
 const {rows:[r]}=await db.query('select payload from cuisine_documents where key=$1',['studio-sessions.json']);
 return sort(ownRows(parsed(r?.payload)?.messages,id));
}
export function createDurableCommunityMessages(db){
 if(typeof db?.query!=='function'||typeof db?.transaction!=='function')throw Error('Durable messaging needs a transactional database.');
 return {
  async list(personId,{withId,limit=80}={}){
   const id=cleanId(personId);if(!id)throw problem(401,'Sign in to read messages.');
   if(withId&&!cleanId(withId))throw problem(400,'Choose a cook.');
   const {rows:[r]}=await db.query('select payload from cuisine_documents where key=$1',[key(id)]);
   const rows=r?inboxRow(r.payload,id):await legacy(db,id);
   return rows.filter(x=>!withId||x.fromId===withId||x.toId===withId).slice(0,Math.min(80,Math.max(1,Number(limit)||80)));
  },
  async send({fromId,fromName,toId,toName,body,requestId}={}){
   const sender=cleanId(fromId),recipient=cleanId(toId),text=typeof body==='string'?body.trim():'';
   if(!sender||!recipient||sender===recipient||!text||text.length>280)throw problem(400,'Choose another cook and write 1–280 characters.');
   if(typeof requestId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(requestId))throw problem(400,'Prepare a new message before sending.');
   const owners=[sender,recipient].map(id=>({id,key:key(id)})).sort((a,b)=>a.key.localeCompare(b.key));
   return db.transaction(async tx=>{
    // Always lock both participant inboxes in the same order. Existing legacy
    // messages are imported only when a private participant document is created.
    const rows=new Map();
    for(const entry of owners){
     const initial=await legacy(tx,entry.id);
     await tx.query('insert into cuisine_documents (key,payload) values ($1,$2::jsonb) on conflict(key) do nothing',[entry.key,JSON.stringify({ownerId:entry.id,messages:initial})]);
     const {rows:[locked]}=await tx.query('select payload from cuisine_documents where key=$1 for update',[entry.key]);
     rows.set(entry.id,inboxRow(locked?.payload,entry.id));
    }
    const previous=rows.get(sender).find(x=>x.fromId===sender&&x.requestId?.toLowerCase()===requestId.toLowerCase());
    if(previous){if(previous.toId!==recipient||previous.body!==text)throw problem(409,'Prepare a new draft before changing the recipient or text.');return previous;}
    const message={id:'msg-'+randomUUID(),requestId:requestId.toLowerCase(),fromId:sender,fromName:String(fromName||'Cook').slice(0,40),toId:recipient,toName:String(toName||'Cook').slice(0,40),body:text,at:Date.now(),read:false};
    for(const entry of owners)await tx.query('update cuisine_documents set payload=$2::jsonb where key=$1',[entry.key,JSON.stringify({ownerId:entry.id,messages:sort([message,...rows.get(entry.id)])})]);
    return message;
   });
  }
 };
}
export function mutualCommunityContacts(store,personId){
 const id=cleanId(personId);if(!id)return [];
 const follows=(store?.follows||[]).filter(x=>x?.status==='accepted'&&cleanId(x.followerId)&&cleanId(x.hostId));
 const outgoing=new Set(follows.filter(x=>x.followerId===id).map(x=>x.hostId));
 const incoming=new Set(follows.filter(x=>x.hostId===id).map(x=>x.followerId));
 return (store?.profiles||[]).filter(x=>x.id!==id&&outgoing.has(x.id)&&incoming.has(x.id)).map(x=>({id:x.id,name:String(x.name||x.username||'Cook').slice(0,40),username:String(x.username||'').slice(0,40)}));
}
export function combineMessageNotices(notices,messages,personId){
 const incoming=(Array.isArray(messages)?messages:[]).filter(x=>x?.toId===personId).map(x=>({id:'message-'+x.id,key:'msg-'+x.id,personId,personName:x.fromName,text:x.fromName+': '+x.body,code:'',kind:'message',startsAt:'',postId:'',at:x.at}));
 const seen=new Set();
 return [...incoming,...(Array.isArray(notices)?notices:[])].sort((a,b)=>Number(b.at)-Number(a.at)).filter(x=>{const k=x.key||x.id;if(seen.has(k))return false;seen.add(k);return true;}).slice(0,20);
}
