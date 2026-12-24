import {databaseTarget} from './database-target.js';
import {strongVideoVersion as strong,DIRECT_VIDEO_BYTES as max} from './private-reel-staging-upload.js';
const projects={staging:'ebvxalfksspuclrfstmh',production:'krmxdqohgonudtllgzfm'};
const types={mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm'};
const uuid='[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}';
const raw=new RegExp('^raw/('+uuid+')\\.(mp4|mov|webm)$');
const ready=new RegExp('^rendition/('+uuid+')/('+uuid+')\\.mp4$');
const fail=()=>Error('Durable private reel storage unavailable.');
const discard=r=>{if(r?.body&&!r.body.locked)void r.body.cancel().catch(()=>{});};
const validLength=n=>Number.isSafeInteger(n)&&n>=16&&n<=max;
const keyType=key=>typeof key==='string'&&(raw.test(key)||ready.test(key))?types[key.split('.').at(-1)]:null;
const deadline=(signal,ms)=>signal?AbortSignal.any([signal,AbortSignal.timeout(ms)]):AbortSignal.timeout(ms);

const jwtParts=token=>{
  if(typeof token!=='string'||token.length>16000||!/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))return null;
  try{return JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));}catch{return null;}
};
const serviceId=new RegExp('^'+uuid+'$');
const publicKey=key=>typeof key==='string'&&(/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||jwtParts(key)?.role==='anon');
export function durableReelStorageSettings(env=process.env){
  const target=databaseTarget(env.DATABASE_URL),project=projects[target];
  const bucket=env.CUISINE_DURABLE_REEL_BUCKET,secret=env.CUISINE_DURABLE_REEL_STORAGE_SECRET;
  if(env.CUISINE_DURABLE_REEL_STORAGE!=='1'||!project||
    (target==='production'&&env.CUISINE_STAGING==='1')||
    (target==='staging'&&env.CUISINE_STAGING!=='1')||
    typeof bucket!=='string'||!new RegExp('^chloe-reels-'+target+'-[a-z0-9]{6,32}$').test(bucket))return null;
  const origin='https://'+project+'.supabase.co';
  const apiKey=env.CUISINE_DURABLE_REEL_STORAGE_API_KEY,email=env.CUISINE_DURABLE_REEL_STORAGE_EMAIL,password=env.CUISINE_DURABLE_REEL_STORAGE_PASSWORD,userId=env.CUISINE_DURABLE_REEL_STORAGE_USER_ID;
  if(publicKey(apiKey)&&typeof email==='string'&&email.length<=200&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&
    typeof password==='string'&&password.length>=24&&password.length<=256&&serviceId.test(userId||'')&&!secret){
    return {origin,bucket,scoped:{apiKey,email,password,userId}};
  }
  // The old privileged credential remains available only for isolated staging
  // rehearsals. Production must use independently scoped authenticated actors.
  if(target==='staging'&&!apiKey&&!email&&!password&&!userId&&typeof secret==='string'&&/^(?:sb_secret_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.test(secret))return {origin,bucket,secret};
  return null;
}
function scopedAuth({origin,scoped,fetcher}){
  let cached=null,inflight=null;
  return async signal=>{
    const now=Math.floor(Date.now()/1000);
    if(cached&&cached.exp>now+60)return {apikey:scoped.apiKey,Authorization:'Bearer '+cached.token};
    if(!inflight)inflight=(async()=>{
      let response;
      try{
        response=await fetcher(origin+'/auth/v1/token?grant_type=password',{method:'POST',redirect:'error',signal,headers:{apikey:scoped.apiKey,'Content-Type':'application/json','Accept-Encoding':'identity'},body:JSON.stringify({email:scoped.email,password:scoped.password})});
        if(response.status!==200)throw fail();
        const body=JSON.parse((await readBody(response,65536,signal)).toString('utf8'));
        const claims=jwtParts(body.access_token),expiry=Number(claims?.exp),time=Math.floor(Date.now()/1000);
        if(!claims||claims.sub!==scoped.userId||body.user?.id!==scoped.userId||claims.role!=='authenticated'||claims.iss!==origin+'/auth/v1'||
          !Number.isSafeInteger(expiry)||expiry<=time+60||expiry>time+7200)throw fail();
        cached={token:body.access_token,exp:expiry};return cached;
      }catch{discard(response);throw fail();}
    })().finally(()=>{inflight=null;});
    const token=await bounded(signal,()=>inflight);
    return {apikey:scoped.apiKey,Authorization:'Bearer '+token.token};
  };
}

function bounded(signal,action){
  if(signal.aborted)return Promise.reject(fail());
  return new Promise((resolve,reject)=>{
    const abort=()=>reject(fail());
    signal.addEventListener('abort',abort,{once:true});
    Promise.resolve().then(action).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
  });
}
async function readBody(res,limit,signal){
  const reader=res.body?.getReader();if(!reader)throw fail();
  let size=0;const parts=[];
  try{while(true){const {done,value}=await bounded(signal,()=>reader.read());if(done)break;size+=value.byteLength;if(size>limit)throw fail();parts.push(Buffer.from(value));}return Buffer.concat(parts);}
  finally{void reader.cancel().catch(()=>{});}
}
function meta(res,type){
  const value=res.headers.get('content-length')||'',bytes=Number(value),responseType=res.headers.get('content-type')?.toLowerCase(),version=res.headers.get('etag');
  if(!/^\d{1,8}$/.test(value)||!validLength(bytes)||type!==responseType||!strong(version)||
    (res.headers.get('content-encoding')||'identity').toLowerCase()!=='identity')throw fail();
  return {bytes,type,version};
}

export function createDurableSupabaseStorage({env=process.env,fetcher=fetch}={}){
  const settings=durableReelStorageSettings(env);if(!settings)return null;
  const {origin,bucket,secret,scoped}=settings,base=origin+'/storage/v1';
  const auth=scoped?scopedAuth({origin,scoped,fetcher}):async()=>secret.startsWith('sb_secret_')?{apikey:secret}:{apikey:secret,Authorization:'Bearer '+secret};
  const object=key=>base+'/object/authenticated/'+bucket+'/'+key;
  async function call(url,signal,init={}){
    let pending;
    try{const headers=await auth(signal);return await bounded(signal,()=>{pending=Promise.resolve(fetcher(url,{...init,redirect:'error',signal,headers:{...headers,'Accept-Encoding':'identity',...init.headers}}));return pending;});}
    catch{if(pending)void pending.then(discard,()=>{});throw fail();}
  }
  async function privateBucket(type,bytes,signal){
    const res=await call(base+'/bucket/'+bucket,signal);
    if(res.status!==200){discard(res);throw fail();}
    const b=JSON.parse((await readBody(res,32768,signal)).toString('utf8'));
    if(b?.id!==bucket||b.public!==false||!Number.isSafeInteger(Number(b.file_size_limit))||
      Number(b.file_size_limit)<bytes||Number(b.file_size_limit)<16||Number(b.file_size_limit)>max||
      !Array.isArray(b.allowed_mime_types)||!b.allowed_mime_types.includes(type)||
      !b.allowed_mime_types.every(t=>Object.values(types).includes(t)))throw fail();
  }
  async function head(key,type,signal,tag){
    const res=await call(object(key),signal,{method:'HEAD',headers:tag?{'If-Match':tag}:{}});
    try{if(res.status===404)return null;if(res.status!==200)throw fail();const m=meta(res,type);if(tag&&m.version!==tag)throw fail();return m;}
    finally{discard(res);}
  }
  async function readVersion(key,type,bytes,tag,signal){
    const res=await call(object(key),signal,{method:'GET',headers:{'If-Match':tag}});
    try{if(res.status!==200||!res.body)throw fail();const m=meta(res,type);if(m.version!==tag||m.bytes!==bytes)throw fail();return {...m,body:res.body};}
    catch(e){discard(res);throw e;}
  }
  return {
    origin,bucket,
    async signUpload(key,{type,bytes,upsert}={}){
      if(!raw.test(key)||keyType(key)!==type||!validLength(bytes)||upsert!==false)throw fail();
      const signal=deadline(null,12000);await privateBucket(type,bytes,signal);
      const path='/object/upload/sign/'+bucket+'/'+key;
      const res=await call(base+path,signal,{method:'POST',headers:{'x-upsert':'false','Content-Type':'application/json'},body:'{}'});
      if(!res.ok){discard(res);throw fail();}
      const body=JSON.parse((await readBody(res,32768,signal)).toString());
      if(typeof body.url!=='string')throw fail();
      const url=new URL(body.url.startsWith('/object/')?base+body.url:body.url,origin);
      if(url.origin!==origin||url.pathname!=='/storage/v1'+path||url.hash||url.username||url.password||
         Array.from(url.searchParams.keys()).join(',')!=='token'||!url.searchParams.get('token'))throw fail();
      return url.href;
    },
    async inspect(key,{type,signal:caller}={}){
      if(!keyType(key)||keyType(key)!==type)throw fail();
      const signal=deadline(caller,12000);await privateBucket(type,16,signal);return head(key,type,signal);
    },
    async readSource(key,{ifMatch,maxBytes,signal:caller}={}){
      if(!raw.test(key)||!strong(ifMatch)||!validLength(maxBytes))throw fail();
      const type=keyType(key),signal=deadline(caller,45000);
      await privateBucket(type,maxBytes,signal);return readVersion(key,type,maxBytes,ifMatch,signal);
    },
    async readRendition(key,{method='GET',range,ifMatch,signal:caller}={}){
      if(!ready.test(key)||!strong(ifMatch)||!['GET','HEAD'].includes(method)||
         (range!==undefined&&!/^bytes=(?:[0-9]{1,16}-[0-9]{0,16}|-[0-9]{1,16})$/.test(range)))throw fail();
      const signal=deadline(caller,45000);await privateBucket('video/mp4',16,signal);
      const response=await call(object(key),signal,{method,headers:{'If-Match':ifMatch,...(range?{Range:range}:{})}});
      if([404,412].includes(response.status)){discard(response);return null;}
      if(response.status===416){discard(response);return new Response(null,{status:416});}
      try{
        if(![200,206].includes(response.status)||response.headers.get('etag')!==ifMatch||
          response.headers.get('content-type')?.toLowerCase()!=='video/mp4'||
          (response.headers.get('content-encoding')||'identity').toLowerCase()!=='identity'||
          (method==='GET'&&!response.body))throw fail();
        const value=response.headers.get('content-length')||'',bytes=Number(value);
        if(!/^\d{1,8}$/.test(value)||!Number.isInteger(bytes)||bytes<1||bytes>max)throw fail();
        if(response.status===206){
          const match=/^bytes ([0-9]+)-([0-9]+)\/([0-9]+)$/.exec(response.headers.get('content-range')||'');
          if(!range||!match||Number(match[3])>max||Number(match[2])>=Number(match[3])||
            Number(match[2])-Number(match[1])+1!==bytes)throw fail();
        }else if(range)throw fail();
        return response;
      }catch(e){discard(response);throw e;}
    },
    async putRendition(key,{content,contentType,ifNoneMatch,signal:caller}={}){
      if(!ready.test(key)||!Buffer.isBuffer(content)||!validLength(content.length)||contentType!=='video/mp4'||ifNoneMatch!=='*')throw fail();
      const signal=deadline(caller,45000);await privateBucket(contentType,content.length,signal);
      const res=await call(base+'/object/'+bucket+'/'+key,signal,{method:'POST',headers:{'x-upsert':'false','If-None-Match':'*','Content-Type':contentType,'Content-Length':String(content.length)},body:content});
      const tag=res.headers.get('etag');discard(res);if(![200,201].includes(res.status)||(tag!==null&&!strong(tag)))throw fail();
      const saved=await head(key,contentType,signal,tag);
      if(!saved||saved.bytes!==content.length)throw fail();
      const result=await readVersion(key,contentType,content.length,saved.version,signal);
      const data=await readBody(result,max,signal);
      if(!data.equals(content))throw fail();
      return {version:saved.version};
    },
  };
}
