// External app/browser/audio harnesses import normalized *observations*, not precomputed passes.
// Facts must come from independently recorded raw responses and application state, never expected data.
import {isDeepStrictEqual} from 'node:util';

const allowedModes=new Set(['fixture-browser','fixture-controller','fixture-camera','live-provider','physical-audio','authorized-audio','synthetic-transcript','live-app']);
const compatible={
 app:['fixture-browser','live-app','synthetic-transcript'],
 'physical-or-authorized-audio':['physical-audio','authorized-audio'],
 'authorized-camera-or-app':['fixture-camera','fixture-browser','live-app'],
 'live-or-supplied-provider-fixture':['live-provider','fixture-controller','fixture-browser'],
 'commerce-controller':['fixture-controller','fixture-browser','live-provider'],
};
const flat=(wanted,path='')=>Object.entries(wanted||{}).flatMap(([k,v])=>{
 const p=path?path+'.'+k:k;
 return v&&typeof v==='object'&&!Array.isArray(v)?flat(v,p):[[p,v]];
});
const get=(o,p)=>p.split('.').reduce((v,k)=>v?.[k],o);
function matches(actual,expected){
 return typeof expected==='number'?typeof actual==='number'&&Math.abs(actual-expected)<=Math.max(1e-7,Math.abs(expected)*1e-7):isDeepStrictEqual(actual,expected);
}
export function evaluateObservation(s,obs){
 const blocked=reason=>({status:'blocked',verifiedOutcome:{reason},actualObservedResponse:null,actualToolExecution:[],actualStateBefore:null,actualStateAfter:null,evidence:{scope:'invalid observation',executed:false}});
 if(!obs||!allowedModes.has(obs.mode)||!obs.artifact||!obs.reproduction||!obs.receiptSha256?.match(/^[0-9a-f]{64}$/)||!obs.receiptVerified)return blocked('Missing independently identified observation receipt or provenance.');
 if(!Array.isArray(obs.toolEvents)||!Array.isArray(obs.forbiddenActionsObserved)||!obs.stateBefore||!obs.stateAfter||!obs.responseFacts||!obs.retainedContext||!obs.stateChanges||!(typeof obs.responses==='string'||Array.isArray(obs.responses)))return blocked('Observation is missing actual replies, event trace, before/after state, or independently extracted semantic facts.');
 if(!compatible[s.requires]?.includes(obs.mode))return {status:'partial',verifiedOutcome:{reason:'Observation mode does not satisfy scenario transport/provider requirement.'},actualObservedResponse:obs.responses,actualToolExecution:obs.toolEvents,actualStateBefore:obs.stateBefore,actualStateAfter:obs.stateAfter,evidence:{scope:obs.mode,artifact:obs.artifact,receiptSha256:obs.receiptSha256,reproduction:obs.reproduction,executed:true}};
 const checks=[];
 const check=(name,observed,expected)=>checks.push({name,observed:observed??null,expected,passed:observed===undefined?null:matches(observed,expected)});
 for(const [expectedField,observedField] of [['retainedContext','retainedContext'],['responseBehavior','responseFacts'],['stateChanges','stateChanges']]){
   for(const [p,expected] of flat(s.expected[expectedField]))check(expectedField+'.'+p,get(obs[observedField],p),expected);
 }
 const tools=obs.toolEvents.map(e=>e.normalizedName||e.name);
 for(const tool of s.expected.toolCalls)check('tool '+tool,tools.includes(tool),true);
 for(const forbidden of s.expected.forbiddenActions)check('forbidden '+forbidden,obs.forbiddenActionsObserved.includes(forbidden),false);
 const status=checks.some(c=>c.passed===false)?'fail':checks.some(c=>c.passed===null)?'partial':'pass';
 return {status,actualObservedResponse:obs.responses,actualToolExecution:obs.toolEvents,actualStateBefore:obs.stateBefore,actualStateAfter:obs.stateAfter,verifiedOutcome:{assertions:checks,scope:obs.mode},evidence:{scope:obs.mode,artifact:obs.artifact,receiptSha256:obs.receiptSha256,reproduction:obs.reproduction,executed:true,latency:obs.latency||null}};
}
