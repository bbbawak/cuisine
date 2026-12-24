#!/usr/bin/env node
// Offline by construction: imports pure shared modules only; no credentials, provider network, payments or writes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import {isDeepStrictEqual} from 'node:util';
import {development,requirements,expectedFields} from './scenarios.mjs';
import {holdout} from './holdout.mjs';
import {evaluateObservation} from './observed-evaluator.mjs';
import {convertAmount,parseQuantity,recipeForServings,pantryReadiness} from '../../shared/pantry-match.js';
import {emptyChloeSession,mergeChloeSession} from '../../shared/chloe-session.js';
import {mergeGroceries,readAmount} from '../../shared/grocery-merge.js';
import {timerSeconds,pauseTimer,resumeTimer,startCookTimer} from '../../shared/cook-timer.js';
import {shouldBarge} from '../../shared/chloe-barge.js';
import {selectedPlanDays} from '../../shared/plan-days.js';

const local=path.dirname(fileURLToPath(import.meta.url));
const digest=buf=>crypto.createHash('sha256').update(buf).digest('hex');
const frozen=fs.readFileSync(path.join(local,'holdout.sha256'),'utf8').trim().split(/\s+/)[0];
if(digest(fs.readFileSync(path.join(local,'holdout.mjs')))!==frozen)throw Error('Independent holdout digest changed; create a separately frozen holdout version.');
const args=process.argv.slice(2);
const value=key=>{const i=args.indexOf(key);return i>=0?args[i+1]:undefined;};
const onlyHoldout=args.includes('--holdout'),all=args.includes('--all'),id=value('--id');
const out=path.resolve(value('--out')||'eval/chloe-master/results');
const selected=(all?[...development,...holdout]:onlyHoldout?holdout:development).filter(x=>!id||x.id===id);
if(!selected.length)throw Error('No matching cases. Use --holdout for H- IDs.');
const registry=[...development,...holdout];
if(registry.length!==545||new Set(registry.map(x=>x.id)).size!==545)throw Error('Primary registry count or IDs invalid.');
for(const [cat,{minimum}] of Object.entries(requirements))if(development.filter(x=>x.category===cat).length<minimum)throw Error('Category under minimum: '+cat);
for(const row of registry) {
 if(!row.utterance||!Array.isArray(row.history)||!row.initialState||expectedFields.some(f=>row.expected[f]===undefined)||!row.reproduction||!row.requires)throw Error('Incomplete acceptance spec: '+row.id);
}
const equal=(a,b)=>isDeepStrictEqual(a,b);
const close=(a,b)=>a===null||b===null?a===b:typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1e-7,Math.abs(b)*1e-7);
const fixedNow=Date.parse('2026-12-24T12:00:00Z');
const recipe=f=>({id:f.recipeId||'fixture',title:f.dish||'Fixture recipe',servings:f.base,ingredients:[{name:f.food,amount:String(f.amount),unit:f.unit}],steps:['Prepare ingredient.']});
const unitscope={
 session:'shared/chloe-session.js', 'holdout-session':'shared/chloe-session.js',
 scale:'shared/pantry-match.js',convert:'shared/pantry-match.js',fraction:'shared/pantry-match.js',
 pantry:'shared/pantry-match.js','holdout-pantry':'shared/pantry-match.js',
 list:'shared/grocery-merge.js',timer:'shared/cook-timer.js or shared/chloe-barge.js','holdout-timer':'shared/cook-timer.js','holdout-barge':'shared/chloe-barge.js',
 days:'shared/plan-days.js','holdout-days':'shared/plan-days.js',
};
function execute(s) {
 const p=s.probe,f=s.initialState.fixture||s.initialState,checks=[],events=[];
 const check=(label,observed,expected,cmp=equal)=>checks.push({label,observed,expected,passed:cmp(observed,expected)});
 const call=(module,args,fn)=>{const returned=fn(...args);events.push({kind:'direct-product-module-call',module,args,returned});return returned;};
 let stateBefore=null,stateAfter=null,observed=null;
 if(p.kind==='session'||p.kind==='holdout-session') {
  const seed=p.kind==='holdout-session'?Object.fromEntries(Object.entries(s.initialState).filter(([k])=>k!=='actorId')):{activeRecipeId:f.recipeId,activeServings:f.base,activeStep:1,allergies:[f.allergy],pendingMessage:{draft:'fixture invitation'},constraints:{budgetCents:f.budget}};
  stateBefore=emptyChloeSession(seed);
  stateAfter=call('mergeChloeSession',[stateBefore,p.patch],mergeChloeSession);
  for(const k of Object.keys(stateBefore)) {
   const expected=Object.hasOwn(p.patch,k)?k==='constraints'?{...stateBefore[k],...p.patch[k]}:p.patch[k]:stateBefore[k];
   check('state field '+k,stateAfter[k],expected);
  }
  observed=stateAfter;
 } else if(p.kind==='scale') {
  stateBefore=recipe(f);
  stateAfter=call('recipeForServings',[stateBefore,p.servings],recipeForServings);
  check('scaled servings',stateAfter.servings,p.servings);
  check('scaled ingredient quantity',Number(stateAfter.ingredients[0].amount),f.amount*p.servings/f.base,close);
  check('ingredient unit retained',stateAfter.ingredients[0].unit,f.unit);
  check('original recipe did not mutate',stateBefore.ingredients[0].amount,String(f.amount));
  observed=stateAfter;
 } else if(p.kind==='convert') {
  observed=call('convertAmount',[p.value,p.from,p.to,p.food],convertAmount);
  check('conversion or explicit incompatible unit',observed,p.expected,close);
 } else if(p.kind==='fraction') {
  observed=call('parseQuantity',[p.value],parseQuantity);
  check('exact parsed quantity',observed,p.expected,close);
 } else if(p.kind==='pantry'||p.kind==='holdout-pantry') {
  const stock=p.kind==='holdout-pantry'?f.stock:p.mode==='short'?f.amount/2:f.amount*2;
  const item={id:'fixture-stock',name:f.food,amount:String(stock),unit:p.mode==='unit'?'piece':f.unit,uncertain:p.mode==='uncertain',...(p.mode==='expired'?{expires:f.expires||'2026-12-23'}:{})};
  stateBefore={recipe:recipe(f),inventory:[item]};
  observed=call('pantryReadiness',[stateBefore.recipe,stateBefore.inventory,{today:'2026-12-24'}],pantryReadiness);
  const line=observed.lines[0];
  const expectedState=p.mode==='short'?'missing':p.mode==='enough'?'available':'unknown';
  const expectedGap=p.mode==='short'?f.amount-stock:p.mode==='enough'?0:null;
  check('availability not inferred from name',line?.state,expectedState);
  check('exact shortage or unknown',line?.amount??null,expectedGap,close);
  check('inventory input unchanged',item.amount,String(stock));stateAfter=stateBefore;
 } else if(p.kind==='list') {
  const existing=p.mode==='units'?{id:'existing',name:f.food,amount:`${f.amount/1000} kg`,done:false}:{id:'existing',name:f.food,amount:`${f.amount} g`,done:p.mode==='done'};
  const unrelated={id:'unrelated',name:f.other,amount:'1 piece',done:false};
  const extra=p.mode==='ensure'?f.amount*2:p.mode==='covered'?f.amount/2:f.amount;
  stateBefore=[existing,unrelated];
  observed=call('mergeGroceries',[stateBefore,[{id:'new',name:f.food,amount:extra,unit:'g'}],{ensure:['ensure','covered'].includes(p.mode)}],mergeGroceries);
  stateAfter=observed.items;
  check('unrelated row preserved',stateAfter.find(r=>r.id==='unrelated'),unrelated);
  const result=stateAfter.filter(r=>r.name===f.food&&!r.done).reduce((sum,row)=>{const a=readAmount(row.amount);return sum+a.amount*(a.unit==='kg'?1000:1)},0);
  check('open measured list quantity in grams',result,p.mode==='covered'||p.mode==='done'?f.amount:2*f.amount,close);
  if(p.mode==='done')check('already purchased row kept separate',stateAfter.find(r=>r.id==='existing').done,true);
  check('input list did not mutate',existing.amount,p.mode==='units'?`${f.amount/1000} kg`:`${f.amount} g`);
 } else if(p.kind==='timer'||p.kind==='holdout-timer'||p.kind==='holdout-barge') {
  const duration=p.duration||f.servings*60,elapsed=p.elapsed??37,now=fixedNow;
  const a={id:'a',purpose:'fixture pot',manual:true,recipeId:'r',step:0,duration,remaining:duration,endsAt:now+duration*1000};
  stateBefore=[a];
  if(p.kind==='holdout-barge'||p.mode==='barge'){
   const cases=[{playing:true,playedForMs:100,expected:false},{playing:true,playedForMs:399,expected:false},{playing:true,playedForMs:400,expected:true},{playing:true,playedForMs:900,expected:true},{playing:true,playedForMs:null,expected:true}];
   const trial=p.kind==='holdout-barge'?p:cases[Number(s.id.split('-').at(-1))-21];
   observed=call('shouldBarge',[{playing:trial.playing,playedForMs:trial.playedForMs}],shouldBarge);
   check('interruption decision only; audio cancellation not tested',observed,trial.expected);
  } else if(p.mode==='elapsed'){
   observed=call('timerSeconds',[a,now+elapsed*1000],timerSeconds);
   check('remaining against wall-clock deadline',observed,duration-elapsed);
  } else if(p.mode==='pause'){
   const paused=call('pauseTimer',[a,now+elapsed*1000],pauseTimer);
   const afterPause=now+(elapsed+60)*1000;
   check('paused time unchanged by 60 seconds',timerSeconds(paused,afterPause),duration-elapsed);
   const resumed=call('resumeTimer',[paused,afterPause],resumeTimer);
   check('resumed deadline',resumed.endsAt,afterPause+(duration-elapsed)*1000);
   observed=resumed;stateAfter=[resumed];
  } else {
   const other={...a,id:'b',purpose:p.mode==='duplicate'?a.purpose:'fixture side dish',recipeId:p.mode==='duplicate'?a.recipeId:'r2'};
   observed=call('startCookTimer',[[a],other,now+1000],startCookTimer);
   check('same named timer deduplicated or independent timer retained',observed.length,p.mode==='duplicate'?1:2);
   check('original deadline not restarted',observed.find(x=>x.id==='a').endsAt,a.endsAt);stateAfter=observed;
  }
 } else if(p.kind==='days'||p.kind==='holdout-days'){
  const start=p.start||'2026-12-21';
  observed=call('selectedPlanDays',[start,p.days],selectedPlanDays);
  const weekdays=[1,2,3,4,5,6,0]; // known calendar: Dec 21 2026 Monday
  check('calendar day slots only',observed,p.expected||weekdays.flatMap((day,i)=>p.days.includes(day)?[i+1]:[]));
 } else throw Error('Unknown deterministic probe '+p.kind);
 return {checks,events,observed,stateBefore,stateAfter};
}
const reasons={
 app:'No matching instrumented end-to-end application observation was supplied; a pure helper or generic acknowledgment cannot certify this dialogue.',
 'physical-or-authorized-audio':'Actual audio/physical hardware test unavailable; typed or synthetic transcript must not satisfy this requirement.',
 'authorized-camera-or-app':'No matching camera/receipt fixture and independently confirmed application mutation; physical capture not verified.',
 'live-or-supplied-provider-fixture':'Authorized current provider evidence or matching fixture observation not available. No live provider request, price, or order generated.',
 'commerce-controller':'Commerce product implementation independently under test. This baseline does not contain its controller; no mandatory quote/approval flow inferred from grocery-list merges.',
};
const observationPath=value('--observations');
const observed = new Map();
if(observationPath) {
 const container=JSON.parse(fs.readFileSync(observationPath,'utf8'));
 for(const item of container.observations||[]) {
  if(observed.has(item.id)||!registry.some(s=>s.id===item.id))throw Error('Unknown/duplicate observation ID: '+item.id);
  // Receipt must be adjacent to the explicitly supplied observation manifest; no path traversal.
  if(typeof item.receiptFile!=='string'||path.basename(item.receiptFile)!==item.receiptFile)throw Error('Invalid receipt filename.');
  const receiptFile=path.join(path.dirname(path.resolve(observationPath)),item.receiptFile);
  const verified=digest(fs.readFileSync(receiptFile))===item.receiptSha256;
  observed.set(item.id,{...item,receiptVerified:verified});
 }
}
const results=selected.map(s=>{
 const evidence={scope:s.requires==='deterministic'?'direct product-module fixture (not agent/ASR/UI/provider)':'not executed',sourceTree:'current checkout',reproduce:s.reproduction.command.replace('<ID>',s.id),module:s.probe?unitscope[s.probe.kind]:null};
 const base={...s,actualObservedResponse:null,actualToolExecution:[],actualStateBefore:null,actualStateAfter:null,verifiedOutcome:null,status:'blocked',evidence};
 if(!s.probe&&observed.has(s.id))return {...base,...evaluateObservation(s,observed.get(s.id))};
 if(!s.probe) return {...base,verifiedOutcome:{reason:reasons[s.requires]||'Required adapter unavailable'},evidence:{...evidence,executed:false}};
 const t=performance.now();
 try{
  const r=execute(s);
  const passed=r.checks.every(x=>x.passed);
  return {...base,actualToolExecution:r.events,actualStateBefore:r.stateBefore,actualStateAfter:r.stateAfter,verifiedOutcome:{moduleReturn:r.observed,assertions:r.checks,languageResponseNotExercised:true,productionActionNotExercised:true},status:passed?'pass':'fail',evidence:{...evidence,executed:true,durationMs:Math.round((performance.now()-t)*1000)/1000}};
 }catch(e){return {...base,status:'fail',verifiedOutcome:{error:String(e.message)},evidence:{...evidence,executed:true,durationMs:Math.round((performance.now()-t)*1000)/1000}}}
});
const counts=rs=>Object.fromEntries(['pass','fail','partial','blocked'].map(k=>[k,rs.filter(r=>r.status===k).length]));
const pct=(n,d)=>d?Math.round(n/d*10000)/100:null;
function metric(name,rows,target,scope) {const c=counts(rows);return {name,target,scope,executed:c.pass+c.fail,passed:c.pass,failed:c.fail,blocked:c.blocked,rate:pct(c.pass,c.pass+c.fail),releaseGate:'unverified (module evidence cannot certify actual speech, intent, live provider, or UI)'};}
const categoryReport=Object.fromEntries(Object.entries(requirements).map(([k,v])=>[k,{...v,registered:registry.filter(x=>x.category===k).length,selected:results.filter(x=>x.category===k).length,...counts(results.filter(x=>x.category===k))}]));
const previous=JSON.parse(fs.readFileSync(path.join(local,'regressions.json'),'utf8'));
const report={schemaVersion:1,testedCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),productBaseline:'c28b6a00e2237eeb9f95f6b2b5a9c0782fbe8b77',holdoutSha256:frozen,runAt:new Date().toISOString(),registryCount:545,devCount:505,holdoutCount:40,selectedCount:results.length,summary:counts(results),categories:categoryReport,suites:Object.fromEntries(['development','holdout'].map(k=>[k,counts(results.filter(x=>x.suite===k))])),metrics:[
 metric('Recipe calculations',results.filter(r=>r.category==='QTY'),100,'deterministic arithmetic only'),
 metric('Context state reducer',results.filter(r=>r.category==='CTX'),98,'direct state reducer, NOT conversation context retention'),
 metric('Grocery list mutations',results.filter(r=>r.category==='CART'&&r.probe),100,'local deterministic list only, NOT MealMe checkout cart'),
 metric('Interruption gate',results.filter(r=>r.probe?.mode==='barge'||r.probe?.kind==='holdout-barge'),98,'software gate only, NOT audio cancellation'),
 ],productionGates:{intentRecognition:{targetPercent:97,measured:null,status:'unverified'},conversationContextRetention:{targetPercent:98,measured:null,status:'unverified'},interruptionAudioCancellation:{targetPercent:98,measured:null,status:'unverified'},cartMutations:{targetPercent:100,measured:null,status:'unverified'},fabricatedLivePrices:{target:0,measured:null,status:'unverified (no live data)'},unauthorizedPurchases:{target:0,measured:null,status:'unverified (no purchase path exercised)'},duplicatePurchases:{target:0,measured:null,status:'unverified (no purchase path exercised)'},criticalUnresolvedDefects:{target:0,measured:null,status:'unverified'},firstAudioMs:{target:1500,measured:null,status:'unverified (no audio)'}},historicalRequirements:{priorExamples:previous.baseline.length,priorJourneys:previous.journeys.length,knownCriticalExamples:previous.baseline.filter(s=>s.historicalOutcome.startsWith('FAIL')).map(s=>s.id),retestStatus:'supplemental historical requirements only; see separate browser receipt if run; never count prior observations as current passes'},results};
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
fs.writeFileSync(path.join(out,'registry.json'),JSON.stringify(registry,null,2)+'\n');
const md=['# Chloe master acceptance evaluation','',`Product source baseline: ${report.productBaseline}`,`Current evaluation commit: ${report.testedCommit}`,`Run: ${report.runAt}`,'',`**545 registered primary scenarios (505 development + 40 independent holdout), ${results.length} selected.**`,'',
'**Not production-certified.** A passing module probe tests only its named deterministic invariant; imported observations retain their declared and verified evidence scope. A blocked scenario is not counted as passed. This runner generates no network/provider action itself; imported observations are separately labeled.','',
'| Category | Registered | Selected | Module pass | Fail | Partial | Blocked |','|---|---:|---:|---:|---:|---:|---:|',...Object.values(categoryReport).map(x=>`| ${x.name} | ${x.registered} | ${x.selected} | ${x.pass} | ${x.fail} | ${x.partial} | ${x.blocked} |`), '',
`Totals: ${JSON.stringify(report.summary)}`,`Independent frozen holdout digest: ${frozen}`,'','## Measured deterministic metrics',...report.metrics.map(m=>`- ${m.name}: ${m.passed}/${m.executed} (${m.rate??'not measured'}%); ${m.scope}.`),'','## Release gates not certified',
...Object.entries(report.productionGates).map(([k,v])=>`- ${k}: ${v.status}; target ${v.targetPercent??v.target??'not specified'}`),'','## Defects and reproduction',
...results.filter(r=>r.status==='fail').map(r=>`- ${r.id}: ${JSON.stringify(r.verifiedOutcome.assertions?.filter(x=>!x.passed)||r.verifiedOutcome)}. Run: ${r.evidence.reproduce}`),'','## Regression scope',`Prior ${previous.baseline.length} PDF examples and ${previous.journeys.length} multi-turn journeys are indexed in regressions.json; all earlier outcomes retain their original evidence mode. No historical pass is treated as current verification.`,'','## Complete case evidence','The adjacent report.json records every selected utterance, conversation history, initial state, expected semantic checks, actual module calls and returns, pass/fail/blocked reason, and case reproduction. The registry is a requirements specification, not evidence.',''];
fs.writeFileSync(path.join(out,'report.md'),md.join('\n'));
console.log(JSON.stringify({registry:545,selected:results.length,summary:report.summary,suites:report.suites,metrics:report.metrics},null,2));
if(results.some(r=>r.status==='fail')) process.exitCode=1;
if(args.includes('--require-release'))process.exitCode=2; // never bless a product release from a subset of pure modules.
