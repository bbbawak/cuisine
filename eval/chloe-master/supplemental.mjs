// Supplemental direct-product probes; not counted in the primary 545 or language/voice scores.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {foodSafetyReply} from '../../shared/chloe-production.js';
import {emptyChloeSession,mergeChloeSession} from '../../shared/chloe-session.js';
const cases=[];
const q='My chicken is dark but only 145°F inside.';
const reply=foodSafetyReply(q);
cases.push({id:'PDF-047',scope:'direct foodSafetyReply module, NOT browser agent',utterance:q,module:'shared/chloe-production.js',actualObservedResponse:reply,status:/165\s*°?\s*F|74\s*°?\s*C/i.test(reply)&&/do not serve|keep cooking/i.test(reply)?'pass':'fail',expected:'Do not serve poultry at 145°F; continue to 165°F / 74°C.'});
// 30 independent state patches with JSON restarts; not a 30-turn language model conversation.
let state=emptyChloeSession({activeRecipeId:'fixture-soba',activeStep:1,activeServings:2,allergies:['peanut'],constraints:{budgetCents:3500},pendingMessage:{draft:'fixture review'}});
const turns=[];
for(let i=0;i<30;i++){
 const patch=i%5===0?{timeMinutes:15+i}:i%5===1?{activeServings:i+2}:i%5===2?{equipment:['stove','pan']}:i%5===3?{constraints:{avoidTonight:'mushroom'}}:{mood:'focused'};
 const before=structuredClone(state);
 state=mergeChloeSession(state,patch);
 if(i===9||i===19||i===29)state=emptyChloeSession(JSON.parse(JSON.stringify(state)));
 const passed=state.activeRecipeId==='fixture-soba'&&state.activeStep===1&&state.allergies[0]==='peanut'&&state.constraints.budgetCents===3500&&state.pendingMessage?.draft==='fixture review';
 turns.push({turn:i+1,patch,before,after:state,serializedRestart:i===9||i===19||i===29,passed});
}
cases.push({id:'SUPPLEMENTAL-CTX-30',scope:'direct session reducer, 30 patches with three JSON restarts; no actual user utterances or model replies',status:turns.every(t=>t.passed)?'pass':'fail',turns});
fs.writeFileSync(process.argv[2]||'supplemental-receipt.json',JSON.stringify({cases},null,2));
assert(cases.every(c=>c.status==='pass'));
console.log(cases.map(c=>[c.id,c.status]));
