import {recipeImageKey} from '../shared/recipe-image-key.js';
// Run explicitly: node scripts/backfill-recipe-images.mjs --run --limit 3
// Default is a dry run. Credentials are read only from the existing backend environment.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';import {spawnSync} from 'node:child_process';
import {recipes} from '../backend/data.js';import {loadImageJobs,planImageJobs,runImageJobs,saveImageJobs} from '../backend/image-backfill.js';import {renderFoodImage,reserveImageBudget,settleImageBudget,releaseImageBudget,imageDollars,chooseImageRequest} from '../backend/food-image.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');const require=createRequire(path.join(root,'backend/package.json'));const dotenv=require('dotenv');dotenv.config({path:path.join(root,'backend/.env'),quiet:true});const size=require('image-size');const dimensions=typeof size==='function'?size:size.imageSize;
const args=process.argv.slice(2);const flag=name=>{const i=args.indexOf(name);return i<0?'':args[i+1]||'';};const file=path.join(root,'backend/.runtime/recipe-image-jobs.json');const manifest=path.join(root,'shared/recipe-image-records.js');const budget=path.join(root,'backend/.runtime/image-budget.json');const wanted=new Set(flag('--ids').split(',').filter(Boolean));
let records={};try{records=JSON.parse(fs.readFileSync(manifest,'utf8').split('export const recipeImages = ')[1].replace(/;\s*$/,''));}catch{}
const saveManifest=()=>{const temp=manifest+'.tmp';fs.writeFileSync(temp,'// Generated assets with recipe-content fingerprints. Review is separate from file readiness.\nexport const recipeImages = '+JSON.stringify(records,null,2)+';\n');fs.renameSync(temp,manifest);};
function needsImage(recipe){if(wanted.size)return wanted.has(recipe.id);if(!recipe.image)return true;if(!recipe.image.startsWith('/'))return false;const name=path.join(root,'web',recipe.image);try{const d=dimensions(fs.readFileSync(name));return d.width<640||d.height<480;}catch{return true;}}
fs.mkdirSync(path.dirname(file),{recursive:true});let state=planImageJobs(loadImageJobs(file),recipes,{needsImage});saveImageJobs(file,state);
if(flag('--approve')){for(const id of flag('--approve').split(',')){const row=records[id];if(!row)throw Error('No generated candidate for '+id);const recipe=recipes.find(r=>r.id===id);if(!recipe||row.key!==recipeImageKey(recipe)||!fs.existsSync(path.join(root,'web',row.image)))throw Error('Image candidate missing');row.reviewStatus='approved';row.reviewedAt=new Date().toISOString();}saveManifest();console.log('Approved selected candidates after visual review');process.exit(0);}
const counts=Object.values(state.jobs).reduce((a,j)=>(a[j.state]=(a[j.state]||0)+1,a),{});console.log(JSON.stringify({dryRun:!args.includes('--run'),catalog:recipes.length,jobs:counts,pending:Object.values(state.jobs).filter(j=>j.state!=='ready').map(j=>j.recipeId)}));if(!args.includes('--run'))process.exit(0);
if(!process.env.OPENAI_API_KEY||!process.env.OPENAI_API_KEY.startsWith('sk-'))throw Error('Existing OpenAI API credentials are unavailable. No generation attempted.');
const disk=fs.statfsSync(root);if(Number(disk.bavail)*Number(disk.bsize)<250*1024*1024)throw Error('Less than 250 MB of disk space remains. Image generation was not started.');
const lock=file+'.lock';try{fs.writeFileSync(lock,JSON.stringify({pid:process.pid,started:new Date().toISOString()}),{flag:'wx'});}catch{throw Error('Another backfill owns the image-job lock. Do not start a duplicate run.');}
const OpenAI=require('openai');const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY,maxRetries:0,timeout:180000});
try{
 state=await runImageJobs({file,recipes,limit:Number(flag('--limit'))||Infinity,onProgress:row=>console.log(JSON.stringify(row)),render:async recipe=>{
 const hold=reserveImageBudget(budget,process.env.CUISINE_IMAGE_BUDGET||1);if(!hold.ok)throw Error(`Configured image budget reached (${hold.limit}). No request made.`);
 try{const image=await renderFoodImage(client,recipe);settleImageBudget(budget,imageDollars(image.usage));return image;}catch(error){releaseImageBudget(budget);throw error;}
 },store:async(recipe,job,image)=>{
 const dir=path.join(root,'web/photos');fs.mkdirSync(dir,{recursive:true});const name=`${recipe.id}-${job.key}.${image.ext}`;const target=path.join(dir,name);fs.writeFileSync(target,image.bytes,{flag:'wx'});const d=dimensions(image.bytes);const variants=[];
 if(process.platform==='darwin')for(const width of [320,640]){const variant=`${recipe.id}-${job.key}-${width}.jpg`;const converted=spawnSync('sips',['-s','format','jpeg','-Z',String(width),target,'--out',path.join(dir,variant)],{stdio:'pipe'});if(converted.status===0)variants.push({width,url:'/photos/'+variant});}
 const row={recipeId:recipe.id,key:job.key,styleVersion:job.styleVersion,model:image.model,state:'ready',reviewStatus:'pending',image:'/photos/'+name,width:d.width,height:d.height,variants,createdAt:new Date().toISOString()};records[recipe.id]=row;saveManifest();return row;
 }});console.log(JSON.stringify({finished:true,counts:Object.values(state.jobs).reduce((a,j)=>(a[j.state]=(a[j.state]||0)+1,a),{})}));
}finally{fs.unlinkSync(lock);}
