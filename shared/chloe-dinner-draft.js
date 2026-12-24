// Select real catalog records only; never infer prices or change the calendar here.
const DAYS=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const WORDS=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const asNumber=x=>Number(x)||WORDS.indexOf(String(x||'').toLowerCase());
export function dinnerDraftIntent(message){
 const text=String(message||'').trim();
 const m=text.match(/\b(?:plan|make|suggest|prepare|draft)\s+(?:me\s+)?(one|two|three|four|five|six|seven|[1-7])\s+dinners\s+for\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|1[0-2]|[1-9])\b/i);
 if(!m)return null;
 const budget=text.match(/\$\s*(\d+(?:\.\d{1,2})?)/);
 const busy=text.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\s+(?:are|is|will be)\s+busy\b/i);
 return {count:asNumber(m[1]),servings:asNumber(m[2]),budget:budget?Number(budget[1]):null,busyDay:busy?busy[1].toLowerCase():null};
}
const iso=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
export function chooseDinnerDraft(intent,week,recipes){
 const start=new Date(week.start+'T00:00:00'),taken=new Set((week.meals||[]).filter(x=>x.meal==='dinner').map(x=>x.date));
 if(!Number.isFinite(start.getTime()))return {ok:false,error:'I couldn’t read your current meal-plan dates.'};
 const dates=Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(d.getDate()+i);return d;}).filter(d=>iso(d)>=week.today&&!taken.has(iso(d))).slice(0,intent.count);
 if(dates.length!==intent.count)return {ok:false,error:'Your current week has fewer open dinner slots than requested. Choose another week or tell me which existing dinners to replace.'};
 const verified=(recipes||[]).filter(r=>r?.id&&r?.title),used=new Set(),chosen=[];
 // Reserve one verified quick meal for the busy night before assigning other dates.
 const busyDate=dates.find(d=>DAYS[d.getDay()]===intent.busyDay);
 const quick=busyDate&&verified.find(r=>Number(r.minutes)>0&&Number(r.minutes)<=30);
 if(busyDate&&!quick)return {ok:false,error:'I couldn’t find a published dinner of 30 minutes or less for your busy night. Should I move that dinner or use a longer recipe?'};
 if(quick)used.add(quick.id);
 for(const d of dates){
   const r=busyDate&&iso(d)===iso(busyDate)?quick:verified.find(r=>!used.has(r.id));
   if(!r)return {ok:false,error:'I couldn’t find enough distinct published dinners that fit your current kitchen settings.'};
   used.add(r.id);chosen.push({recipe_id:r.id,weekday:DAYS[d.getDay()],meal:'dinner',servings:intent.servings});
 }
 return {ok:true,recipes:chosen};
}
