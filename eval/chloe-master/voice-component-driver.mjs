// Test actual text interpretation and route boundaries; never pretend these are microphone observations.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {development} from './scenarios.mjs';
const root=path.resolve(process.argv[2]||'.'),out=path.resolve(process.argv[3]||'/tmp/chloe-master-voice-component.json');
const files=['shared/chloe-meal-task.js','shared/chloe-session.js','shared/chloe-voice-stage1.js','shared/cooking-intent.js','shared/chloe-production.js','src/features/assistant/ChloeMode.tsx'];
const hashes=Object.fromEntries(files.map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')]));
const {mealDecision,mealTaskCardMatches}=await import(pathToFileURL(path.join(root,files[0])));
const {emptyChloeSession}=await import(pathToFileURL(path.join(root,files[1])));
const {voiceTurnRoute}=await import(pathToFileURL(path.join(root,files[2])));
const {interpretCookingRequest}=await import(pathToFileURL(path.join(root,files[3])));
const head=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),results=[];
for(const s of development.filter(r=>r.category==='CTX'||r.category==='NV'&&r.skill==='text-fallback')){
 const f=s.initialState.fixture,current={delegated:true,natural:true,dish:f.dish,recipeId:f.recipeId,meal:f.meal,minutes:30,requestedServings:f.base,servings:f.base,diets:[f.diet],avoid:[f.allergy],gearMissing:[],excludedFoods:[],rejected:[],kitchenChecked:true};
 const session=emptyChloeSession({activeRecipeId:f.recipeId,activeStep:1,activeServings:f.base,mealTask:current,allergies:[f.allergy]});
 let structuredActionStatus='partial',assertions=[],events=[];
 const check=(label,observed,expected)=>assertions.push({label,observed,expected,passed:JSON.stringify(observed)===JSON.stringify(expected)});
 try {
  const parsed=mealDecision(s.utterance,current),route=voiceTurnRoute(s.utterance,{previous:session.lastTurn}),intent=interpretCookingRequest(s.utterance);
  events.push({module:'mealDecision',utterance:s.utterance,previous:current,result:parsed},{module:'voiceTurnRoute',utterance:s.utterance,result:route},{module:'interpretCookingRequest',utterance:s.utterance,result:intent});
  if(s.skill==='servings'){check('requested servings understood',parsed?.requestedServings??null,f.servings);check('named meal preserved',parsed?.dish??null,f.dish);check('prior allergen preserved',parsed?.avoid?.includes(f.allergy)??false,true);}
  if(s.skill==='time'){check('spoken number or time understood',parsed?.minutes??null,25);check('meal kept',parsed?.dish??null,f.dish);}
  if(s.skill==='equipment'){check('oven excluded in direct parser',parsed?.gearMissing?.includes('oven')??false,true);check('meal kept',parsed?.dish??null,f.dish);}
  if(s.skill==='temporary-constraint'){check('temporary food exclusion recognized',parsed?.excludedFoods?.includes(f.other)??false,true);}
  if(s.skill==='allergy'){
   const exclusions=[...(parsed?.avoid||[]),...(parsed?.allergenExclusions||[])];
   check('new explicit mustard allergy interpreted',exclusions.includes('mustard'),true);
   const control={id:f.recipeId,title:f.dish,minutes:12,meals:[f.meal],ingredients:[{name:f.food,amount:String(f.amount),unit:f.unit}],steps:['Cook the measured ingredient.']};
   const cardChecks=parsed?{control:mealTaskCardMatches(parsed,control),mustard:mealTaskCardMatches(parsed,{...control,ingredients:[...control.ingredients,{name:'mustard',amount:'1',unit:'tsp'}]}),dijon:mealTaskCardMatches(parsed,{...control,ingredients:[...control.ingredients,{name:'Dijon',amount:'1',unit:'tsp'}]})}:null;
   events.push({module:'mealTaskCardMatches',input:control,result:cardChecks});
   check('otherwise valid control card retained',cardChecks?.control??false,true);check('explicit mustard excluded',cardChecks?.mustard??null,false);check('Dijon evidence also excluded',cardChecks?.dijon??null,false);
  }
  // A voice-route result is not evidence of a keyboard fallback. Retain diagnostic only.
  if(assertions.length)structuredActionStatus=assertions.every(x=>x.passed)?'pass':'fail';
  results.push({id:s.id,category:s.category,utterance:s.utterance,scope:'actual product text parser/route only; no live transcript, UI, device, LLM or provider',structuredActionStatus:s.skill==='text-fallback'?'blocked':structuredActionStatus,status:s.skill==='text-fallback'?'blocked':'partial',actualToolExecution:events,actualStateBefore:session,actualStateAfter:parsed,actualObservedResponse:null,assertions,gap:assertions.length?'Direct parser only; real agent/cooking/tool outcomes not verified.':'This task may route elsewhere in the real app; recorded parser output is diagnostic only.'});
 }catch(e){results.push({id:s.id,category:s.category,structuredActionStatus:'fail',status:'partial',error:String(e.stack||e),events,assertions});}
}
const componentCounts=Object.fromEntries(['pass','fail','partial','blocked'].map(k=>[k,results.filter(r=>r.structuredActionStatus===k).length]));
fs.writeFileSync(out,JSON.stringify({productHead:head,productModuleSha256:hashes,scope:'text interpretation and routing only, not audio/agent',cases:results.length,componentCounts,results},null,2)+'\n');
console.log({productHead:head,cases:results.length,componentCounts});
