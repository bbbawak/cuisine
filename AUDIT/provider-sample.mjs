// Isolated, unpublished calls through Cuisine's actual recipe-draft function.
// Credentials stay in process memory; output excludes secret/provider error bodies.
import fs from 'node:fs';
import dotenv from '../backend/node_modules/dotenv/lib/main.js';
import OpenAI from '../backend/node_modules/openai/index.mjs';
import { generateRecipeDraft, draftProblems } from '../backend/recipe-draft.js';
dotenv.config({path:new URL('../backend/.env',import.meta.url).pathname});
const directory=new URL('./EVIDENCE/',import.meta.url);
const ledgerFile=new URL('provider-spend.json',directory);
const ledger=fs.existsSync(ledgerFile)?JSON.parse(fs.readFileSync(ledgerFile)): {capDollars:10,upperBoundDollars:0,calls:[],pricingSource:'https://developers.openai.com/api/docs/models/gpt-6.1-sol',rates:'Input $2/M, output $10/M; 10% reserve for regional pricing; no cache discount assumed',invoiceVerified:false};
const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY,maxRetries:0});
let stopped=false;
const wrapped={chat:{completions:{create:async(body,options)=>{
 const promptBytes=Buffer.byteLength(JSON.stringify(body.messages));
 const reservation=(promptBytes*2.2+body.max_completion_tokens*11)/1e6;
 if(ledger.upperBoundDollars+reservation>ledger.capDollars) throw new Error('AUDIT_BUDGET_CAP');
 const entry={model:body.model,started:new Date().toISOString(),reservationDollars:reservation};
 ledger.upperBoundDollars+=reservation; ledger.calls.push(entry);fs.writeFileSync(ledgerFile,JSON.stringify(ledger,null,2));
 try{const result=await client.chat.completions.create({...body,service_tier:'default'},options);entry.usage=result.usage;entry.status='received';
 if(result.usage){entry.estimatedDollars=(result.usage.prompt_tokens*2.2+result.usage.completion_tokens*11)/1e6;ledger.upperBoundDollars-=reservation-entry.estimatedDollars;}
 return result;
 }catch(error){entry.status='failed';entry.httpStatus=error.status||null;entry.code=error.code||error.name; if(error.status===401||error.status===403||error.code==='insufficient_quota')stopped=true;throw error;
 }finally{fs.writeFileSync(ledgerFile,JSON.stringify(ledger,null,2));}
}}}};
const requests=[['Cameroonian Jollof rice',['Cameroon']],['Githeri using canned beans and cooked maize',['Kenya']],['Butternut squash soup',[]],['Thai green chicken curry',['Thailand']],['Japanese vegetable tempura',['Japan']],['Misir wat',['Ethiopia']],['Ratatouille',['France']],['Shrimp pad thai',['Thailand']],['Chicken pho',['Vietnam']],['Mapo tofu',['China']],['Potato gnocchi with tomato and basil',['Italy']],['New England clam chowder',['United States']]];
const results=[];
for(const [dish,countries] of requests){if(stopped)break;const start=Date.now();try{const recipe=await generateRecipeDraft(wrapped,dish,{}, {countries},{budgetMs:52000});results.push({request:dish,elapsedMs:Date.now()-start,recipe,automatedProblems:draftProblems(recipe),status:'generated-unreviewed'});console.log(`${results.length}: generated ${dish}`);}catch(error){results.push({request:dish,elapsedMs:Date.now()-start,status:'failed',code:error.code||error.name,httpStatus:error.status||null,budgetCap:error.message==='AUDIT_BUDGET_CAP'});console.log(`${results.length}: failed ${dish} (${error.status||error.name})`);}fs.writeFileSync(new URL('provider-recipe-sample.json',directory),JSON.stringify(results,null,2));}
console.log(JSON.stringify({requests:results.length,generated:results.filter(r=>r.recipe).length,failed:results.filter(r=>!r.recipe).length,calls:ledger.calls.length,upperBoundDollars:ledger.upperBoundDollars}));
