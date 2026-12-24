import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:net';
// Run explicitly: node backend/test/community-composer-http.mjs
const root=process.argv[2]||fileURLToPath(new URL('../../',import.meta.url)),fixed=true;
const temp=await mkdtemp(join(tmpdir(),'chloe-community-http.'));
const port=await new Promise((resolve,reject)=>{
 const listener=createServer();listener.once('error',reject);listener.listen(0,'127.0.0.1',()=>{const p=listener.address().port;listener.close(()=>resolve(p));});
});
const base='http://127.0.0.1:'+port;
const processArgs=['--input-type=module','-e','globalThis.fetch=async()=>{throw Error("external fetch blocked in Community tests")}; await import("./backend/index.js");'];
const procEnv={PATH:process.env.PATH,HOME:temp,TMPDIR:temp,DATA_DIR:temp,CUISINE_DB_DIR:join(temp,'db'),CUISINE_IMPORT_DIR:temp,HOST:'127.0.0.1',PORT:String(port),NODE_ENV:'test',CUISINE_DATABASE:'1',CUISINE_EXTERNAL_EVIDENCE:'0',OPENAI_API_KEY:'fixture-not-a-provider-key'};
let proc=spawn(process.execPath,processArgs,{cwd:root,env:procEnv,stdio:['ignore','pipe','pipe']});
let logs='';proc.stdout.on('data',x=>{logs=(logs+String(x)).slice(-10000)});proc.stderr.on('data',x=>{logs=(logs+String(x)).slice(-10000)});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const request=async(method,path,actor,body)=>{
 const res=await fetch(base+'/api'+path,{method,headers:{...(actor?{Authorization:'Bearer '+actor.sessionToken}:{}),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 return [res.status,await res.json()];
};
async function good(method,path,actor,body){const [s,j]=await request(method,path,actor,body);assert.equal(s,200,`${method} ${path}: ${JSON.stringify(j)}`);return j}
const reg=(name,username)=>good('POST','/accounts/register',null,{name,username,password:'local-fixture-password-2026'});
try {
 for(let i=0;i<480;i++){try{await good('GET','/health');break}catch(e){if(i===479||proc.exitCode!==null)throw e;await wait(250);}}
 const owner=await reg('Fixture Cook','fixturecook');
 const viewer=await reg('Fixture Viewer','fixtureviewer');
 const detail=(await good('GET','/recipes/jollof',null)).recipe;
 assert(detail.revision); assert(detail.ingredients.length&&detail.steps.length);
 const result=await request('POST','/feed',owner,{text:'My jollof with peppers',audience:'public',recipeId:detail.id,recipeTitle:'Bogus title',recipeRevision:detail.revision});
 console.log('Real details revision -> post:',result[0],result[1]?.error||result[1]?.post?.recipeTitle);
 if(fixed){assert.equal(result[0],200);assert.equal(result[1].post.recipeRevision,detail.revision);assert.equal(result[1].post.recipeTitle,detail.title);assert.equal((await request('POST','/feed',owner,{text:'Old version',audience:'public',recipeId:detail.id,recipeRevision:'stale'}))[0],409);}
 else assert.equal(result[0],409);
 const photo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==';
 const post=(await good('POST','/feed',owner,{text:'Synthetic food photo fixture only',photos:[photo],audience:'private'})).post;
 assert.equal((await good('GET','/feed/'+post.id,owner)).post.photos[0],photo);
 assert.equal((await request('GET','/feed/'+post.id,viewer))[0],404);
 // restart process against same isolated persistent PGlite directory: no in-memory feed transfer.
 proc.kill('SIGTERM');await Promise.race([new Promise(r=>proc.once('exit',r)),wait(10000)]);assert.notEqual(proc.exitCode,null);
 proc=spawn(process.execPath,processArgs,{cwd:root,env:procEnv,stdio:['ignore','pipe','pipe']});proc.stdout.on('data',x=>logs=(logs+String(x)).slice(-10000));proc.stderr.on('data',x=>logs=(logs+String(x)).slice(-10000));
 for(let i=0;i<480;i++){try{await good('GET','/health');break}catch(e){if(i===479||proc.exitCode!==null)throw e;await wait(250);}}
 assert.equal((await good('GET','/feed/'+post.id,owner)).post.photos[0],photo);
 assert.equal((await request('GET','/feed/'+post.id,viewer))[0],404);
 console.log('PASS private inline photo persisted across process restart and invisible to other account; no live provider/storage');
} finally{
 if(proc.exitCode===null){proc.kill('SIGTERM');await Promise.race([new Promise(r=>proc.once('exit',r)),wait(5000)]);}
 if(proc.exitCode===null)proc.kill('SIGKILL');
 if(proc.exitCode!==0)console.log(logs);
 await rm(temp,{recursive:true,force:true});
}
