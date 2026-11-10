import fs from 'node:fs';
import path from 'node:path';
import {recipeImageKey,IMAGE_STYLE_VERSION} from '../shared/recipe-image-key.js';
function save(file,value){fs.mkdirSync(path.dirname(file),{recursive:true});const temp=file+'.tmp';fs.writeFileSync(temp,JSON.stringify(value,null,2));fs.renameSync(temp,file);}
export function loadImageJobs(file){try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch{return {version:1,jobs:{}};}}
export function planImageJobs(state,recipes,{needsImage=recipe=>!recipe.image}={}){
 for(const recipe of recipes){if(recipe.source==='community'||recipe.ownerId||recipe.imageSource==='upload'||!needsImage(recipe))continue;if(!recipe.id||!recipe.ingredients?.length||!recipe.steps?.length)continue;
 const key=recipeImageKey(recipe);const id=`${recipe.id}:${key}`;if(!state.jobs[id])state.jobs[id]={id,recipeId:recipe.id,key,styleVersion:IMAGE_STYLE_VERSION,state:'pending',attempts:0,createdAt:new Date().toISOString()};}
 return state;
}
export async function runImageJobs({file,recipes,render,store,limit=Infinity,onProgress=()=>{},maxAttempts=3}){
 const state=loadImageJobs(file);const index=new Map(recipes.map(r=>[r.id,r]));let processed=0;
 // Caller owns an exclusive process lock. A previous processing entry is an interrupted job.
 for(const job of Object.values(state.jobs))if(job.state==='processing'){job.state='pending';job.lastError='Previous run interrupted before completion.';}
 save(file,state);
 for(const job of Object.values(state.jobs)){
  if(processed>=limit)break;if(job.state==='ready'||job.attempts>=maxAttempts)continue;
  const recipe=index.get(job.recipeId);if(!recipe||recipeImageKey(recipe)!==job.key){job.state='superseded';save(file,state);continue;}
  if(job.state==='failed'&&!job.retryable)continue;
  job.state='processing';job.attempts++;job.updatedAt=new Date().toISOString();save(file,state);onProgress({id:recipe.id,state:'processing'});
  try{const rendered=await render(recipe);const result=await store(recipe,job,rendered);Object.assign(job,result,{state:'ready',reviewStatus:'pending',updatedAt:new Date().toISOString()});}
  catch(error){job.state='failed';job.lastError=String(error.message||error).replace(/sk-[A-Za-z0-9_-]+/g,'[redacted]').slice(0,400);job.retryable=[408,429,500,502,503,504].includes(Number(error.status))&&!/quota|billing|budget|api.?key|authentication/i.test(job.lastError);save(file,state);onProgress({id:recipe.id,state:'failed',error:job.lastError});if(!job.retryable)break;}
  processed++;save(file,state);onProgress({id:recipe.id,state:job.state});
 }
 return state;
}
export function saveImageJobs(file,state){save(file,state);}
