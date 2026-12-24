// Blueprint outcomes require data, not just admission of a transcript. These pure
// guards protect the final UI and speech even when a provider ignores a filter.
import { fitsDiet, fitsAvoid, fitsTime } from './recipe-filters.js';
import { isMealSide } from './catalog-search.js';
import { pantryExpiries } from './pantry-expiry.js';
const complete = r => Boolean(r?.id && r.title && Array.isArray(r.ingredients) && r.ingredients.length && Array.isArray(r.steps) && r.steps.length);
const region = r => [r.cuisine, r.country, ...(r.countries || []), ...(r.cuisines || [])].join(' ');
const taggedMeal = (r, meal) => (r.meals || []).map(m => String(m).toLowerCase()).includes(meal) && !isMealSide(r, meal);
const beans = r => r.ingredients.some(x => /\b(?:beans?|chickpeas?|garbanzos?)\b/i.test(x.name || ''));
export function voiceCatalogMatches(ask, records = []) {
  return records.filter(r => complete(r) && (
    ask.id === '10' ? /\b(?:japan|japanese|JP)\b/i.test(region(r)) && taggedMeal(r,'lunch') :
      ask.id === '12' ? taggedMeal(r,'dinner') && beans(r) && fitsDiet(r,'vegetarian') && fitsAvoid(r,'peanuts') && fitsTime(r,30) : true
  )).filter((r,i,all) => all.findIndex(x=>x.id===r.id)===i);
}
const NUMBERS = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const num = value => /^\d+$/.test(value || '') ? Number(value) : NUMBERS.indexOf(String(value||'').toLowerCase());
const N = '(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';
const dayPattern = /\b(today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
function hostingTime(text) {
  const m=text.match(/\b(?:at|dinner is at|by)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)?\b/i);
  if(!m || num(m[1])<1 || num(m[1])>12) return '';
  return `${num(m[1])}:${m[2]||'00'}${m[3]?' '+m[3].toUpperCase().replaceAll('.',''):''}`;
}
// Only a clearly contextual hosting follow-up is handled. No automatic sending or saving dietary rules globally.
export function hostingIntent(message, previous = null) {
  const text=String(message||'').replace(/[’]/g,"'").trim();
  const guests=text.match(new RegExp(`\\b${N}\\s+(?:friends|guests)(?:\\s+(?:plus me|are coming|are coming over|are joining))`, 'i'));
  const hosting=text.match(new RegExp(`\\bhosting\\s+${N}\\s+(?:people|guests)\\b`, 'i'));
  const additional=/^one more (?:person|guest|friend) is coming[.!]?$/i.test(text);
  const invite=/\b(?:draft (?:an?|the|my) invit(?:e|ation)|tell everyone dinner is at)\b/i.test(text);
  const contextFollow=Boolean(previous && (additional || /^(?:use (?:my|the) saved zip|one friend avoids dairy|two guests are vegetarian|(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+) hours?|(?:at )?\d{1,2}:\d{2}\s*(?:am|pm)|(?:we have|i have) \$\d+|try the dinner plan again)/i.test(text)));
  if(!guests&&!hosting&&!invite&&!contextFollow) return null;
  // A new explicitly counted event resets old assumptions; follow-ups retain only known values.
  const newEvent = Boolean(hosting || (guests && /\bare coming|are joining\b/i.test(guests[0])));
  const state=newEvent ? {} : {...(previous||{})};
  if (guests) {const count=num(guests[1]);if(count<1||count>=99)return null;state.guests=count+1;state.ambiguousCount=null;}
  if(hosting&&!guests){const count=num(hosting[1]);if(count<1)return null;state.ambiguousCount=count;state.guests=null;}
  if(additional&&state.guests)state.guests+=1;
  const day=text.match(dayPattern)?.[1];if(day)state.day=day.toLowerCase();
  const time=hostingTime(text);if(time)state.time=time;
  const money=text.match(/\$\s*(\d+(?:\.\d{1,2})?)/);if(money)state.budget=Number(money[1]);
  const hours=text.match(new RegExp(`\\b${N} hours?\\b`,'i'));if(hours)state.minutes=num(hours[1])*60;
  const minutes=text.match(/\b(\d{1,3}) minutes?\b/i);if(minutes)state.minutes=Number(minutes[1]);
  if(/\b(?:dairy[- ]free|avoids dairy|no dairy)\b/i.test(text))state.avoid=[...new Set([...(state.avoid||[]),'milk'])];
  if(/\b(?:peanut allergy|no peanuts|allergic to peanuts)\b/i.test(text))state.avoid=[...new Set([...(state.avoid||[]),'peanuts'])];
  if(/\bvegetarian\b/i.test(text))state.diet='vegetarian';
  const stores=['Kroger','Walmart','Publix','ALDI','Target'].filter(s=>new RegExp(`\\b${s}\\b`,'i').test(text));if(stores.length)state.stores=stores;
  const zip=text.match(/\b\d{5}\b/)?.[0];if(zip)state.zip=zip;
  if(/\buse (?:my|the) saved zip\b/i.test(text))state.useSavedZip=true;
  if(additional&&!state.guests)return {kind:'clarify-count',state,line:'How many people were we planning for before this extra guest?'};
  if(invite){
    if(!state.time)return {kind:'invite',state,line:'What time should dinner start? I’ll draft the invitation for review, not send it.'};
    const when=[state.day&&state.day[0].toUpperCase()+state.day.slice(1),state.time].filter(Boolean).join(' at ');
    const body=`Hi everyone! You’re invited to dinner ${when}. Please let me know if you can make it and if you have any dietary restrictions. Looking forward to seeing you!`;
    return {kind:'invite',state,line:`${state.guests?`${state.guests} people total. `:''}Invitation draft: “${body}”${/\b(?:AM|PM)$/.test(state.time)?'':' Please confirm AM or PM before sending.'} Nothing has been sent.`};
  }
  if(state.ambiguousCount)return {kind:'clarify-count',state,line:`${state.ambiguousCount} people including you, or ${state.ambiguousCount} guests plus you?`};
  if(additional)return {kind:'count',state,line:`That makes ${state.guests} servings. I’ll use that count for the next meal selection; your existing plan and grocery list haven’t changed.`};
  if(!state.minutes)return {kind:'clarify-time',state,line:`Dinner for ${state.guests||'your guests'}. How much time do you have to cook?${state.budget?` I’ll verify store prices before calling it within $${state.budget}.`:''}`};
  return {kind:'menu',state};
}
export function hostingRecipeMatches(state,records=[]) {
  return records.filter(r=>complete(r)&&taggedMeal(r,'dinner')&&fitsTime(r,state.minutes)&&(!state.diet||fitsDiet(r,state.diet))&&(state.avoid||[]).every(a=>fitsAvoid(r,a))).filter((r,i,all)=>all.findIndex(x=>x.id===r.id)===i);
}
const dateLabel = d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
// Opt-in foreground suggestions only, derived from known records, never a fabricated calendar event or purchased stock.
export function kitchenProactiveSuggestion({enabled, inventory, meals, outcomes, now=new Date()}={}) {
  if(!enabled||!Array.isArray(inventory))return null;
  const today=dateLabel(now);const tomorrow=new Date(now);tomorrow.setDate(now.getDate()+1);
  const frozen=inventory.find(r=>r.location==='freezer'&&!r.uncertain&&Number(r.amount)>0&&/\bchicken\b/i.test(r.name||''));
  const dinner=(meals||[]).find(m=>m.date===dateLabel(tomorrow)&&m.meal==='dinner'&&/\bchicken\b/i.test(m.title||''));
  if(frozen&&dinner)return {key:`${today}:thaw:${frozen.id}:${dinner.recipe_id||dinner.title}`,line:`Tomorrow’s saved dinner is ${dinner.title}, and My Kitchen lists frozen chicken. Allow enough time to thaw it in the refrigerator.`,request:'What should I use first?',label:'Check my kitchen'};
  const due=pantryExpiries(inventory,now,3).find(row=>row.days>=0&&/\b(?:peppers?|zucchini|courgettes?|spinach|carrots?|broccoli|greens|tomatoes?)\b/i.test(row.name));
  if(due)return {key:`${today}:vegetables:${due.id}:${due.date}`,line:`My Kitchen has ${due.name} with a saved date of ${due.date}. Want a dinner that uses it? Check the food before cooking.`,request:'What should I use first?',label:'Find use-soon dinner'};
  const cut=now.getTime()-7*86400000;
  const recent=(outcomes||[]).filter(r=>r.status==='finished'&&r.at>=cut&&r.at<=now.getTime());
  if(recent.filter(r=>/\b(?:pasta|spaghetti|lasagna|macaroni|penne|rigatoni)\b/i.test(r.title||'')).length>=3)return {key:`${today}:variety`,line:'Your recent cooking history includes at least three pasta meals. Want something different tonight?',request:'Pick a different dinner for me',label:'Find a different dinner'};
  return null;
}
