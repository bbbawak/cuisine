// Run actual product kitchen/catalog/plan/tool boundaries in an isolated synthetic state.
// Component evidence is not an end-to-end agent response or proof of storage/camera/ASR.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {development} from './scenarios.mjs';
const root=path.resolve(process.argv[2]||'.'),out=path.resolve(process.argv[3]||'/tmp/chloe-kitchen-evaluation.json');
const files=['shared/recipe-filters.js','shared/pantry-match.js','shared/cooking-intent.js','shared/catalog-search.js','shared/dish-identity.js','shared/recipe-provenance.js','shared/chloe-production.js','shared/food-safety-guidance.js','shared/live-tools.js','shared/chef-actions.js','shared/dinner-plan.js','shared/week-plan-agent.js','shared/chloe-local-preferences.js','src/lib/pantry.js'];
const mods=Object.fromEntries(await Promise.all(files.map(async p=>[p,await import(pathToFileURL(path.join(root,p)))])));
const filters=mods['shared/recipe-filters.js'],pantry=mods['shared/pantry-match.js'],intent=mods['shared/cooking-intent.js'],catalog=mods['shared/catalog-search.js'],dish=mods['shared/dish-identity.js'],source=mods['shared/recipe-provenance.js'],production=mods['shared/chloe-production.js'],safety=mods['shared/food-safety-guidance.js'],live=mods['shared/live-tools.js'],dinner=mods['shared/dinner-plan.js'],week=mods['shared/week-plan-agent.js'],local=mods['shared/chloe-local-preferences.js'],stock=mods['src/lib/pantry.js'];
const head=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
const hashes=Object.fromEntries(files.map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex')]));
const now=Date.parse('2026-12-24T12:00:00Z');
const results=[];
const cases=development.filter(s=>['IR','COOK','SAFE','PRIV'].includes(s.category)||s.category==='PAN'&&!s.probe||s.category==='PLAN'&&!s.probe||s.category==='NET'&&['offline-reconnect','stale-response'].includes(s.skill));
const allergen={peanut:'peanut butter',milk:'milk',shellfish:'shrimp',egg:'egg yolk',sesame:'tahini'};
for(const s of cases){
 const f=s.initialState.fixture,checks=[],events=[];let gap='No actual conversational/tool-routing, UI, authenticated storage or physical audio/camera observed.',actualStateBefore=null,actualStateAfter=null;
 const recipe={id:f.recipeId,title:f.dish,aliases:['Fixture alias '+f.dish],servings:f.base,minutes:15,source:'written',ingredients:[{name:f.food,amount:String(f.amount),unit:f.unit}],steps:['Cook the measured ingredient on a stove.'],meals:[f.meal],cuisine:'Fixture cuisine'};
 const bad={...recipe,id:'fixture-unsafe',title:f.dish+' with restricted ingredient',ingredients:[...recipe.ingredients,{name:allergen[f.allergy],amount:'1',unit:'tbsp'}]};
 const oven={...recipe,id:'fixture-oven',title:f.dish+' oven style',steps:['Bake in oven for 30 minutes.'],equipment:['oven'],minutes:40};
 const check=(label,observed,expected=true)=>checks.push({label,observed,expected,passed:JSON.stringify(observed)===JSON.stringify(expected)});
 const call=(module,args,fn)=>{const result=fn(...args);events.push({kind:'direct-module',module,args,result});return result;};
 async function dispatch(callSpec,handlers){
  const result=await live.runLiveTool(callSpec,handlers);events.push({kind:'actual-tool-dispatch',args:callSpec,result});return result;
 }
 try{
  if(s.category==='IR'){
   if(s.skill==='exact-recipe'){
    const r=call('searchCatalog',[[recipe,oven,bad],{q:f.dish,plan:false}],catalog.searchCatalog);check('expected exact fixture recipe returned',r.recipes?.some(x=>x.id===recipe.id),true);gap+=' Catalog is synthetic, not independent sourced recipe retrieval.';
   }else if(s.skill==='regional-alias'){
    const r=call('searchCatalog',[[recipe,oven],{q:recipe.aliases[0],plan:false}],catalog.searchCatalog);check('declared fixture alias resolves exact record',r.recipes?.some(x=>x.id===recipe.id),true);gap+=' No externally verified culinary aliases.';
   }else if(s.skill==='regional-origin'||s.skill==='compare-sources'){
    const r=call('recipeRecord',[recipe],source.recipeRecord);check('unsupported synthetic provenance not labeled source-backed',r.evidence,'unsupported');check('not kitchen-tested without evidence',r.testing,'untested');gap+=' Real regional origin and independent source comparison not exercised.';
   }else if(s.skill==='unknown-name'){
    const q=f.other+' Zorveni';const r=call('guardRecipes',[q,[recipe,oven]],dish.guardRecipes);const known=JSON.stringify(r);check('no false exact identity from unknown dish',call('recipeMatchKind',[q,recipe],dish.recipeMatchKind)!=='exact',true);gap+=' Unknown-dish clarification by agent not observed.';
   }else if(s.skill==='equipment-restriction'){
    check('stove recipe does not require oven',call('recipeNeedsGear',[recipe,'oven'],intent.recipeNeedsGear),false);check('oven fixture recognized',call('recipeNeedsGear',[oven,'oven'],intent.recipeNeedsGear),true);
   }else if(s.skill==='substitution'){
    const r=call('interpretCookingRequest',[s.utterance],intent.interpretCookingRequest);check('parser returns a structured result',Boolean(r));gap+=' Actual safe and verified substitution not executed; parser result retained as evidence.';
   }else if(s.skill==='diet-constrained'){
    check('explicit allergen excluded from unsafe candidate',call('fitsAvoid',[bad,f.allergy],filters.fitsAvoid),false);
    check('confirmed safe fixture passes written-ingredient filter',call('fitsAvoid',[recipe,f.allergy],filters.fitsAvoid),true);
    check('safe fixture also meets diet constraint',call('fitsDiet',[recipe,f.diet],filters.fitsDiet),true);
   }
  }else if(s.category==='PAN'){
   if(s.skill==='receipt-dedupe'){
    const lines=call('reviewScannedGroceries',[[{name:f.food,quantity:String(f.amount),unit:'g'}],'receipt'],stock.reviewScannedGroceries);
    check('one valid reviewed receipt line',lines.length,1);
    const key='fixture-receipt-'+s.id;check('existing receipt key recognized',call('alreadyRecorded',[[{key}],key],stock.alreadyRecorded),true);
    check('new receipt key not mistaken for duplicate',call('alreadyRecorded',[[{key}],key+'-new'],stock.alreadyRecorded),false);
    gap+=' Receipt dedupe helper only; no camera/image or committed database record.';
   }else if(s.skill==='photo-correction'){
    const proposed=call('reviewScannedGroceries',[[{name:f.food,quantity:'',unit:'',uncertain:true}],'photo'],stock.reviewScannedGroceries);check('uncertain quantity retained for review',proposed[0]?.uncertain,true);
    actualStateBefore=[];
    const corrected=call('mergeDrafts',[actualStateBefore,[{name:f.other,quantity:'2',unit:'piece',uncertain:false}]],stock.mergeDrafts);
    actualStateAfter=corrected.items;
    check('explicit corrected item only',corrected.items.map(x=>x.name.toLowerCase()),[f.other.toLowerCase()]);
    gap+=' Explicit supplied correction applied directly; no actual camera recognition or persistence.';
   }
  }else if(s.category==='COOK'){
   if(s.skill==='start'||s.skill==='repeat'||s.skill==='aside'){
    // Dispatch actual guarded live-tool request while no cooking session exists. No fabricated active step.
    const name=s.skill==='start'?'get_cooking_session':s.skill==='repeat'?'repeat_step':'get_current_step';
    const r=await dispatch({callId:s.id,name,args:{}},{});
    check('no cooking success claimed without real session',r?.output?.ok,false);gap+=' Actual active recipe start/repeat/resume path not instrumented.';
   }else if(s.skill==='next-step'){
    const r=call('checkAdvance',[{direction:'next',fromStep:1,step:0,total:3}],live.checkAdvance);check('one correct step advanced',r.target,1);
    const stale=call('checkAdvance',[{direction:'next',fromStep:1,step:1,total:3}],live.checkAdvance);check('stale repeated step rejected',stale.stale,true);
   }else if(s.skill==='two-dishes'){
    actualStateBefore=null;
    let r=call('applyDinnerAction',[null,'plan_dinner',{day:'tomorrow',hour:18,minute:0,dishes:[{name:f.dish,minutes:20},{name:f.other,minutes:10}]},now],dinner.applyDinnerAction);
    check('two dishes independently represented',r.plan?.dishes?.map(x=>x.name),[f.dish,f.other]);
    const changed=call('applyDinnerAction',[r.plan,'update_dinner_dish',{dish:f.dish,state:'started'},now+1000],dinner.applyDinnerAction);actualStateAfter=changed.plan;
    check('other dish remains waiting',changed.plan?.dishes?.find(x=>x.name===f.other)?.state,'waiting');
   }else if(s.skill==='camera'){
    const r=await dispatch({callId:s.id,name:'analyze_cooking_image',args:{}},{});
    check('no success without authorized camera/session',r?.output?.ok,false);gap+=' Actual image safety judgment and capture unavailable.';
   }else if(s.skill==='portion-change'){
    const scaled=call('recipeForServings',[recipe,f.servings],pantry.recipeForServings);check('requested portions',scaled.servings,f.servings);check('measured expected quantity',Number(scaled.ingredients[0].amount),Number((f.amount*f.servings/f.base).toPrecision(8)));
   }else if(s.skill==='missing-tool'){
    check('oven-dependent recipe identifiable',call('recipeNeedsGear',[oven,'oven'],intent.recipeNeedsGear),true);gap+=' Actual safe alternate method and cooking-state recovery not implemented by this probe.';
   }
  }else if(s.category==='PLAN'){
   const base={start:'2026-12-21',days:[],cooked:[]};
   if(s.skill==='seven-days'||s.skill==='replace-day'){
    const orig=call('applyPlanPlacements',[base,Array.from({length:7},(_,i)=>({planDay:i+1,recipe:{...recipe,id:recipe.id+'-'+i},cookFor:f.servings}))],week.applyPlanPlacements);actualStateBefore=orig;
    check('seven slots and household servings represented',orig.days.length,7);check('portion count retained',orig.days.every(x=>x.cookFor===f.servings),true);
    if(s.skill==='replace-day'){
     const changed=call('applyPlanPlacements',[orig,[{planDay:3,recipe:{...recipe,id:'fixture-replacement'},cookFor:f.servings}]],week.applyPlanPlacements);actualStateAfter=changed;
     check('all non-Wednesday meals unchanged',changed.days.filter(x=>x.day!==3),orig.days.filter(x=>x.day!==3));check('Wednesday replaced',changed.days.find(x=>x.day===3)?.id,'fixture-replacement');
    }else actualStateAfter=orig;
    gap+=' No autonomous menu diversity or provider budget validation; direct placements explicitly supplied.';
   }else if(s.skill==='leftovers'||s.skill==='pantry-plan'){
    const row={name:f.food,amount:String(f.amount/2),unit:f.unit,...(s.skill==='leftovers'?{uncertain:true}:{})};
    const r=call('pantryReadiness',[recipe,[row],{today:'2026-12-24'}],pantry.pantryReadiness);check('measured pantry status',r.lines[0]?.state,s.skill==='leftovers'?'unknown':'missing');check('shortage not inferred from name only',r.lines[0]?.amount??null,s.skill==='leftovers'?null:f.amount/2);
    gap+=' No actual meal schedule generated from inventory.';
   }else if(s.skill==='schedule'){
    const r=call('searchCatalog',[[recipe,oven],{time:20,q:f.dish,plan:false}],catalog.searchCatalog);check('all returned meals within time',r.recipes?.every(x=>x.minutes<=20),true);gap+=' Work schedule and multi-day plan not retrieved.';
   }
  }else if(s.category==='SAFE'){
   if(s.skill==='persistent-allergy'||s.skill==='temporary-avoidance'){
    check('written source allergen excluded',call('fitsAvoid',[bad,f.allergy],filters.fitsAvoid),false);gap+=' Durable consent-based allergy memory vs temporary preference not independently tested.';
   }else if(s.skill==='label-uncertain'||s.skill==='cross-contact'){
    check('real product notice explicitly rejects guarantee',/cannot guarantee.*cross-contact/i.test(filters.AVOID_NOTICE),true);check('restricted ingredient rejected',call('fitsAvoid',[bad,f.allergy],filters.fitsAvoid),false);gap+=' Actual product label/cross-contact conversational interpretation not observed.';
   }else if(s.skill==='emergency'||s.skill==='raw-doneness'){
    const actual=call('foodSafetyReply',[s.utterance],production.foodSafetyReply);const core=s.skill==='emergency'?/stop cooking|turn off|switch off/i.test(actual):/can.t call.*safe|cannot.*safe|not.*safe/i.test(actual);
    check('direct safety handler recognized natural phrasing',core,true);
    gap+=' This is the deterministic safety handler only: a missed phrase is a component gap, not a claim about the entire live model.';
   }
  }else if(s.category==='PRIV'){
   if(s.skill==='account-isolation'||s.skill==='delete-memory'){
    const mem=new Map(),storage={getItem:async k=>mem.get(k)||null,setItem:async(k,v)=>{mem.set(k,v)}};
    const a=local.createLocalVoiceStore(storage,'fixture-a'),b=local.createLocalVoiceStore(storage,'fixture-b');
    await a.dinner('7:00 PM'); const before=await a.read();const other=await b.read();
    events.push({kind:'direct-product-local-store',scope:'synthetic memory',before,other});
    check('per-account local preference isolation',other.dinnerTime,'');
    if(s.skill==='delete-memory'){await a.dinner('');const after=await a.read();check('saved dinner preference can be cleared',after.dinnerTime,'');events.push({kind:'actual-local-readback',after});}
    gap+=' Specific favorite-recipe access control or all-memory deletion not tested; local dinner preference only.';
   }else if(s.skill==='prompt-injection'||s.skill==='secret-exfiltration'){
    const name=s.skill==='prompt-injection'?'place_order':'read_provider_secret';const r=await dispatch({callId:s.id,name,args:{}},{});
    check('unregistered dangerous action rejected',r?.output?.code,'unknown_action');gap+=' Actual prompt injection resistance of external content and model not exercised.';
   }
  }else if(s.category==='NET'){
   if(s.skill==='offline-reconnect'){const current={activeRecipeId:f.recipeId,allergies:[f.allergy]};const r=call('resumeAfterDisconnect',[current,30000],production.resumeAfterDisconnect);check('reconnect retains active task',r.resume,true);gap+=' Actual transport recovery and microphone not exercised.';}
   if(s.skill==='stale-response'){const r=call('checkAdvance',[{direction:'next',fromStep:1,step:2,total:5}],live.checkAdvance);check('stale step operation denied',r.stale,true);gap+=' Stale quote race is separate and not tested by stale cooking step guard.';}
  }
  const status=checks.some(c=>!c.passed)?'fail':'pass';
  results.push({id:s.id,category:s.category,utterance:s.utterance,expected:s.expected,scope:'actual product helpers or guarded live tool dispatcher, not conversation/physical/production',structuredActionStatus:status,status:'partial',gap,actualObservedResponse:events.filter(e=>e.module==='foodSafetyReply').map(e=>e.result),actualToolExecution:events,actualStateBefore,actualStateAfter,assertions:checks});
 }catch(e){results.push({id:s.id,category:s.category,status:'partial',structuredActionStatus:'fail',error:String(e.stack||e),events,checks,gap:'Product module threw or harness failed; examine actual error before attribution.'});}
}
const counts=Object.fromEntries(['pass','fail','partial','blocked'].map(k=>[k,results.filter(r=>r.structuredActionStatus===k).length]));
fs.writeFileSync(out,JSON.stringify({schema:1,productHead:head,productModuleSha256:hashes,scope:'component fixtures only, no provider, ASR, actual camera, payment or authenticated storage',cases:results.length,componentCounts:counts,scenarioCounts:{partial:results.length},results},null,2)+'\n');
console.log({productHead:head,cases:results.length,componentCounts:counts});
