// Select real catalog records only; never infer prices or change the calendar here.
const DAYS=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const WORDS=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const asNumber=x=>Number(x)||WORDS.indexOf(String(x||'').toLowerCase());
const dayPattern='monday|tuesday|wednesday|thursday|friday|saturday|sunday';
const numberPattern='one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|1[0-2]|[1-9]';
export function dinnerDraftIntent(message){
 const text=String(message||'').trim();
 const m=text.match(new RegExp('\\b(?:plan|make|suggest|prepare|draft)\\s+(?:me\\s+)?(one|two|three|four|five|six|seven|[1-7])\\s+dinners\\s+for\\s+('+numberPattern+')\\b','i'));
 const next=/\bnext week\b/i.test(text);
 const nextNatural=/^(?:please )?(?:plan|make|suggest|prepare|draft) (?:me )?(?:dinners?|a dinner plan) (?:for )?next week\b/i.test(text);
 // "Plan my meals for the whole week": the open dinners in the current week. The cook is asked how many people eat.
 const whole=!m&&!nextNatural&&!/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(text)&&/^(?:(?:hey )?chloe[, ]+)?(?:(?:can|could) you )?(?:please )?(?:(?:plan|make|prepare) (?:out )?(?:my|our|the) (?:whole |entire )?(?:week|(?:meals|dinners|menu) for (?:the|this|my) (?:whole |entire )?week|week(?:ly)?(?:'s|’s)? (?:meals|dinners|menu))|(?:make|give) (?:me|us) a (?:weekly )?meal plan(?: for (?:the|this) (?:whole |entire )?week)?)\b/i.test(text);
 // "Plan my dinners Monday through Friday": only the named days, never dishes called "my dinners" and "through".
 const range=!m&&text.match(new RegExp("^(?:please )?(?:(?:can|could) you )?(?:plan|make|suggest|prepare|draft|prep) (?:me |out )?(?:my |our |the )?(?:meals?|dinners?|weekly meal prep|meal prep)(?: prep)?(?: for)?(?: from)? ("+dayPattern+") (?:through|thru|to|until|-) ("+dayPattern+")\\b",'i'));
 if(!m&&!nextNatural&&!whole&&!range)return null;
 const at=day=>DAYS.indexOf(day.toLowerCase()),days=range?Array.from({length:(at(range[2])-at(range[1])+7)%7+1},(_,i)=>DAYS[(at(range[1])+i)%7]):null;
 const guests=text.match(new RegExp('\\b('+numberPattern+')\\s+(?:people|adults|servings|guests)\\b','i'));
 const servings=m?asNumber(m[2]):guests?asNumber(guests[1]):null;
 const budget=text.match(/\$\s*(\d+(?:\.\d{1,2})?)/);
 const busy=new RegExp("((?:"+dayPattern+")s?(?:\\s*(?:,|and|&)\\s*(?:"+dayPattern+")s?)*)\\s+(?:(?:i[’']m|i am|we[’']re|are|is|will be)\\s+)?busy\\b","gi");
 const busyDays=[...new Set([...text.matchAll(busy)].flatMap(x=>[...x[1].toLowerCase().matchAll(new RegExp(dayPattern,'g'))].map(y=>y[0])))];
 return {count:m?asNumber(m[1]):7,servings,budget:budget?Number(budget[1]):null,busyDay:busyDays[0]||null,busyDays, ...(next?{week:'next'}:{}),...(whole||range?{openDays:true}:{}),...(days?{count:days.length,days}:{})};
}
const iso=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
export function nextDinnerWeekStart(today){
 const date=new Date(String(today||'')+'T00:00:00');
 if(!Number.isFinite(date.getTime()))return '';
 date.setDate(date.getDate()+((8-date.getDay())%7||7));return iso(date);
}
export function chooseDinnerDraft(intent,week,recipes){
 const start=new Date(week.start+'T00:00:00'),taken=new Set((week.meals||[]).filter(x=>x.meal==='dinner').map(x=>x.date));
 if(!Number.isFinite(start.getTime()))return {ok:false,error:'I couldn’t read your current meal-plan dates.'};
 if(!(intent.servings>=1&&intent.servings<=12))return {ok:false,error:'How many people will eat each dinner?'};
 const dates=Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(d.getDate()+i);return d;}).filter(d=>iso(d)>=week.today&&!taken.has(iso(d))&&(!intent.days||intent.days.includes(DAYS[d.getDay()]))).slice(0,intent.count);
 if(intent.days&&!dates.length)return {ok:false,error:'Those days are already planned or past in this week. Name another day, or say “plan next week”.'};
 if(intent.openDays?!dates.length:dates.length!==intent.count)return {ok:false,error:'Your current week has fewer open dinner slots than requested. Choose another week or tell me which existing dinners to replace.'};
 const verified=(recipes||[]).filter(r=>r?.id&&r?.title),used=new Set(),chosen=[];
 // Allocate different verified quick meals to each busy day before ordinary slots.
 const busy=new Set(intent.busyDays||[intent.busyDay].filter(Boolean)),quickByDate=new Map();
 for(const date of dates.filter(d=>busy.has(DAYS[d.getDay()]))){
  const quick=verified.find(r=>!used.has(r.id)&&Number(r.minutes)>0&&Number(r.minutes)<=30);
  if(!quick)return {ok:false,error:'I couldn’t find a published dinner of 30 minutes or less for every busy night. Should I move a dinner or use a longer recipe?'};
  used.add(quick.id);quickByDate.set(iso(date),quick);
 }
 for(const d of dates){
   const r=quickByDate.get(iso(d))||verified.find(r=>!used.has(r.id));
   if(!r)return {ok:false,error:'I couldn’t find enough distinct published dinners that fit your current kitchen settings.'};
   used.add(r.id);chosen.push({recipe_id:r.id,weekday:DAYS[d.getDay()],meal:'dinner',servings:intent.servings});
 }
 return {ok:true,recipes:chosen};
}

/** Only named edits of an in-memory preview. Never interprets a general cancellation or checkout. */
export function dinnerPreviewEdit(message){
 const text=String(message||'').trim();
 const namedDays=[...new Set([...text.toLowerCase().matchAll(new RegExp('\\b('+dayPattern+')\\b','g'))].map(x=>x[1]))];
 if(namedDays.length!==1)return null;
 const day=namedDays[0];
 if(/\b(?:leftovers?|leftover)\b/i.test(text)&&/\b(?:use|serve|plan|add)\b/i.test(text))return {kind:'leftover',day};
 if(/\b(?:cancel|remove|skip)\b/i.test(text)&&/\b(?:dinner|meal)\b/i.test(text))return {kind:'cancel',day};
 if(/\b(?:quick|shorter|30 minutes|busy|home at|move that long meal)\b/i.test(text)&&/\b(?:make|swap|replace|move|change|busy|home)\b/i.test(text))return {kind:'quick',day};
 return null;
}
