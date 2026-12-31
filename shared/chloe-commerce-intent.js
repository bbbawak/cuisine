// Conservative natural-language adapter for the shared, structured commerce
// controller. Deliberately abstains from unrelated turns and unsafe guesses.
const nums={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
const count=x=>nums[x.toLowerCase()]??Number(x);
const words='a|an|one|two|three|four|five|six|seven|eight|nine|ten|[0-9]+';
const clean=x=>x.trim().replace(/[.!?]+$/,'').trim();
const itemPattern=new RegExp('^('+words+')\\s+(?:(bunch|case|bag|pack|bottle|carton|box|pound|kg)s?\\s+of\\s+)?(.+)$','i');
function line(s){const m=clean(s).match(itemPattern);if(!m)return null;const n=count(m[1]);if(!Number.isSafeInteger(n)||n<1||n>20||m[3].length>80)return null;return {name:clean(m[3]),quantity:n,unit:m[2]?.toLowerCase()||'item'};}
const clarification=message=>({kind:'clarify',message});
const actions=(list,message)=>({kind:'actions',actions:list,message});
export function commerceVoiceIntent(utterance,state) {
 const raw=typeof utterance==='string'?utterance.trim():'';
 if(!raw||raw.length>300||/[\x00-\x1f\x7f]/.test(raw))return null;
 const t=clean(raw).toLowerCase(),active=!!(state?.lines?.length||state?.stores?.length);
 // The saved grocery list, pantry inventory, and existing recipe price
 // comparison remain separate capabilities; never divert those requests.
 if(/\b(?:grocery|shopping) list\b|\b(?:pantry|fridge|freezer)\b/.test(t)&&!/\b(?:cart|basket|mealme)\b/.test(t))return null;
 // Finding stores nearby is the store finder's job, not a basket update.
 if(/\b(?:find|show|list|where are|nearby|nearest|closest|near me)\b.*\b(?:stores?|supermarkets?|markets?|grocers)\b/.test(t)&&!/\b(?:cart|basket|mealme|quote)\b/.test(t))return null;
 const explicit=/\b(?:shop|shopping|cart|basket|grocer(?:y|ies)|mealme|pickup|delivery|quote|order)\b/.test(t);
 if(/\b(?:place|submit|buy|purchase|pay for|checkout now)\b.*\b(?:order|cart|basket|groceries)\b/.test(t))return clarification('Order placement is disabled. I can prepare a quote for review, not purchase.');
 if(/^(?:approve|review|confirm) (?:this |the |current )?quote$/.test(t))return clarification('Review the exact current quote and use its approval card. A spoken phrase alone does not authorize purchase.');
 if(/^(?:refresh|recheck|request|get|show) (?:the |a |new |fresh )?quote$/.test(t))return actions([{type:'quote'}]);
 const index=t.match(/^(?:choose|select|use) (?:store )?(first|second|third|[1-9])(?: store)?$/);
 if(index&&state?.stores?.length){const i={first:1,second:2,third:3}[index[1]]??Number(index[1]);const store=state.stores[i-1];return store?actions([{type:'selectStore',storeId:store.id}]):clarification('Which listed store?');}
 const patch={}; const z=t.match(/\b(?:zip(?: code)?|near|in)\s+(\d{5})\b/)||(active?t.match(/^(\d{5})$/):null);if(z)patch.zipCode=z[1];
 const budget=t.match(/\b(?:under|below|at most|budget(?: of)?|no more than)\s*\$\s*(\d{1,3})(?:\.(\d{1,2}))?/);
 if(budget)patch.budgetCents=Number(budget[1])*100+Number((budget[2]||'').padEnd(2,'0'));
 if(/\b(?:make it|switch to|for|prefer|choose) pickup\b|^pickup$/.test(t))patch.fulfillment='pickup';
 if(/\b(?:make it|switch to|for|prefer|choose) delivery\b|^delivery$/.test(t))patch.fulfillment='delivery';
 const remove=t.match(/\bremove\s+(?:the\s+)?(.+?)(?=\s+and\s+(?:make|switch|keep|change)|[,.]|$)/);if(remove&&active){let match=state.lines.find(l=>l.name.toLowerCase()===clean(remove[1]));if(!match)return clarification('Which exact basket item should I remove?');patch.remove=[match.name];}
 // Explicit add and shopping verbs only. A recipe request is not a shopping order.
 const add=t.match(/^(?:actually,?\s+)?(?:add\s+(.+)|(?:get me|shop for|find groceries for|pick up)\s+(.+))/);
 let uncertainDeadline=false;
 if(add&&(active||explicit||/^(?:get me|shop for|pick up)\b/.test(t))){
  let text=add[1]||add[2];uncertainDeadline=/\bbefore dinner\b/.test(text);text=text.replace(/\s+before dinner\b.*$/,'').replace(/\s+for (?:pickup|delivery)\b.*$/,'').replace(/\s+(?:to|on|in|into)\s+(?:my\s+|the\s+)?(?:instacart|kroger|walmart|cart|basket|grocery list|shopping list)\b.*$/,'').replace(/\s+(?:in|near|zip(?: code)?)\s+\d{5}\b.*$/,'');
  const parts=text.split(/\s+and\s+|,\s*/);const rows=parts.map(line);
  if(rows.some(x=>!x))return clarification('How many of each item, and what package sizes do you want?');
  patch.add=rows;if(uncertainDeadline)patch.deadlinePending=true;
 }
 if(Object.keys(patch).length&&(active||explicit||add)){
  return actions([{type:'update',patch,refresh:false}],uncertainDeadline?'I saved the intended items. What actual time should the basket be ready by? Delivery timing is not confirmed.':undefined);
 }
 if((active||/\bmealme\b/.test(t))&&/\b(?:find|search|discover)\b.*\b(?:grocery stores|restaurants|stores|mealme)\b/.test(t))return actions([{type:'discover'}]);
 if((active||/\b(?:mealme|cart|basket)\b/.test(t))&&explicit&&/\b(?:price|prices|order|delivery|pickup|cart|basket)\b/.test(t))return clarification('Tell me what to add or remove, your ZIP, or choose a listed store or quote. I won’t guess prices or availability.');
 return null;
}
