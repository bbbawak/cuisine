import { cuisinePlace } from './world.js';

// Device-local, account-scoped preferences and explicitly requested reminders.
// Do not migrate legacy global keys: they have no ownership evidence.
const WORD_HOURS = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const DAYS = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const DAY_RE = /\b(today|tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i;
const TIME_RE = /\b(1[0-2]|[1-9]|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?::([0-5]\d))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)\b/i;
const trim = (value) => String(value || '').trim().replace(/[’]/g, "'").replace(/^(?:hey[, ]+)?chloe[, ]+/i, '').replace(/[.!?]+$/, '').trim();
const safeLabel = (value) => trim(value).replace(/\s+/g, ' ').slice(0, 120);
const active = (row) => !row.done && !row.cancelled;
export const proactiveEnabled = (value) => value === 'enabled';
export const localVoiceKey = (accountId) => 'cuisine.chloe.local-preferences.v2.' + (accountId ? 'account.' + encodeURIComponent(accountId) : 'guest');
export const voiceAccountKey = (accountId) => accountId ? 'account.' + encodeURIComponent(accountId) : 'guest';
export function parseClock(value) {
  const raw = trim(value);
  const m = raw.match(TIME_RE);
  if (!m) return null;
  let hour = Number(m[1]) || WORD_HOURS.indexOf(m[1].toLowerCase());
  if (hour < 1 || hour > 12) return null;
  const minute = Number(m[2] || 0);
  const afternoon = m[3].toLowerCase().startsWith('p');
  hour = hour % 12 + (afternoon ? 12 : 0);
  return { hour, minute, label: `${hour % 12 || 12}:${String(minute).padStart(2,'0')} ${afternoon ? 'PM' : 'AM'}` };
}
function dinnerClock(raw) {
  const clock = parseClock(raw);
  if (clock) return clock;
  // In an explicit dinner-time statement only, use spoken ambiguous hour as a proposal, NEVER a save.
  const m = raw.match(/\b(?:around|at)\s+(1[0-2]|[1-9]|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i);
  return m ? parseClock(m[1] + ' PM') : null;
}
export function nextReminderTime(day, clock, now = new Date()) {
  if (!clock || !day || !Number.isFinite(now.getTime())) return null;
  const result = new Date(now);
  if (day === 'tomorrow') result.setDate(result.getDate() + 1);
  else if (day !== 'today') {
    const index = DAYS.indexOf(day);
    if (index < 0) return null;
    result.setDate(result.getDate() + (index - result.getDay() + 7) % 7);
  }
  result.setHours(clock.hour, clock.minute, 0, 0);
  // Reject local spring-forward times rather than silently changing what the user said.
  if (result.getHours() !== clock.hour || result.getMinutes() !== clock.minute || result.getTime() <= now.getTime()) return null;
  return result.getTime();
}
function reminderDraft(raw, pending = null) {
  const day = raw.match(DAY_RE)?.[1]?.toLowerCase() || pending?.day || '';
  const clock = parseClock(raw) || pending?.clock || null;
  const task = pending?.task || safeLabel(raw.replace(/^\s*(?:please\s+)?remind me\s*(?:about|to)?\s*/i,'').replace(DAY_RE,'').replace(/\bat\s+(?=\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)/i,'').replace(TIME_RE,'').replace(/\b(?:on|at)\s*$/i,''));
  return {kind:'reminder',task,day,clock};
}
const YES = /^(?:yes(?: please)?|yeah|sure|confirm(?: it)?|save it|remember it|go ahead|that works)$/i;
const NO = /^(?:no(?: thanks)?|cancel(?: it)?|don't(?: save it)?|do not save|never mind)$/i;
// Only explicit, typed fields can become durable preference memory. No addresses, raw transcript, contact info, or incidental inference.
const MEMORY_KEYS = ['diet','avoid','household','budget','cuisine'];
const DIETS = ['vegetarian','vegan','pescatarian','halal','kosher','gluten-free','dairy-free','high-protein','low-carb'];
const AVOID = ['peanuts','tree nuts','milk','eggs','soy','wheat','fish','shellfish','sesame'];
function memoryValue(key, candidate) {
  const value=String(candidate||'').toLowerCase().trim().replace(/\s+/g,' ');
  if(key==='diet'){const label=value.replace(/ /g,'-');return DIETS.includes(label)?label:null;}
  if(key==='avoid'){const values=value.split(/,| and /).map(x=>({peanut:'peanuts',nut:'tree nuts',nuts:'tree nuts',dairy:'milk',egg:'eggs'}[x.trim()]||x.trim()));return values.length&&values.every(x=>AVOID.includes(x))?[...new Set(values)].join(', '):null;}
  if(key==='household'){const count=Number(value);return Number.isInteger(count)&&count>=1&&count<=24?String(count):null;}
  if(key==='budget'){const amount=Number(value.replace(/^\$/,''));return Number.isFinite(amount)&&amount>0&&amount<=10000&&Number.isInteger(amount*100)?amount.toFixed(2):null;}
  if(key==='cuisine')return cuisinePlace(value)?.name.toLowerCase() || null;
  return null;
}
function memoryLabel(key,value){return key==='budget'?`usual grocery budget: $${value}`:key==='household'?`usual household: ${value} people`:key==='avoid'?`ingredients to avoid: ${value}`:key==='diet'?`usual diet: ${value}`:`preferred cuisine: ${value}`;}
export function readPreferenceMemoryIntent(raw, pending=null){
  if(/^show (?:me )?(?:what you remember about me|my (?:saved )?(?:preferences|memory))$|^what do you remember about me$/i.test(raw))return {kind:'review-memory'};
  if(/^(?:turn off|disable) (?:preference )?memory$/i.test(raw))return {kind:'disable-memory'};
  if(/^(?:turn on|enable) (?:preference )?memory$/i.test(raw))return {kind:'enable-memory'};
  if(/^(?:clear|delete|forget) all (?:my )?(?:saved )?(?:preferences|preference memory)$/i.test(raw))return {kind:'clear-memory'};
  const forget=raw.match(/^(?:forget|clear|delete|remove) my (?:saved |usual )?(diet|ingredients to avoid|household(?: size)?|(?:grocery )?budget|(?:preferred )?cuisine)$/i);
  if(forget){const key=forget[1].toLowerCase().replace('ingredients to avoid','avoid').replace('household size','household').replace('grocery budget','budget').replace('preferred cuisine','cuisine');return {kind:'forget-memory',key};}
  if(pending?.kind==='memory-confirm'&&YES.test(raw))return {kind:'save-memory',key:pending.key,value:pending.value};
  if(pending?.kind==='memory-confirm'&&NO.test(raw))return {kind:'decline'};
  const patterns=[
    ['diet',/^(?:please )?(?:remember|update|change) (?:that )?my (?:usual |saved )?diet (?:is|to) (.+)$/i],
    ['diet',/^(?:please )?remember (?:that )?i(?:'m| am) (.+)$/i],
    ['avoid',/^(?:please )?(?:remember|update|change) (?:that )?(?:my (?:saved )?ingredients to avoid (?:are|to)|i (?:always )?avoid|i(?:'m| am) allergic to) (.+)$/i],
    ['household',/^(?:please )?(?:remember|update|change) (?:that )?my (?:usual |saved )?household(?: size)? (?:is|to) (\d{1,2})(?: people)?$/i],
    ['budget',/^(?:please )?(?:remember|update|change) (?:that )?my (?:usual |saved )?grocery budget (?:is|to) (\$?\d+(?:\.\d{1,2})?)$/i],
    ['cuisine',/^(?:please )?(?:remember|update|change) (?:that )?my (?:preferred |saved )?cuisine (?:is|to) (.+)$/i],
  ];
  for(const [key,re] of patterns){const match=raw.match(re);if(!match)continue;if(key==='diet'&&/^allergic to /i.test(match[1]))continue;const value=memoryValue(key,match[1]);return value?{kind:'propose-memory',key,value}:{kind:'invalid-memory',key};}
  return null;
}

export function localPreferenceIntent(message, pending = null) {
  const raw = trim(message);
  if (!raw) return null;
  const memory = readPreferenceMemoryIntent(raw,pending);
  if(memory)return memory;
  if (/^(?:what(?:'s| is) my (?:usual )?dinner time|what time do (?:i|we) usually eat(?: dinner)?)$/i.test(raw)) return {kind:'read-dinner'};
  if (/^(?:forget|clear|remove) my (?:usual )?dinner time$/i.test(raw)) return {kind:'forget-dinner'};
  if (/^(?:show|list|read)(?: me)? (?:my|the) reminders$|^what reminders do i have$/i.test(raw)) return {kind:'list-reminders'};
  const cancellation = raw.match(/^(?:cancel|remove|delete) (?:my|the) reminder (?:about|to|for) (.+)$/i);
  if (cancellation) return {kind:'cancel-reminder',task:safeLabel(cancellation[1])};
  // A dietary or budget sentence is not a general invitation to store other personal data.
  if (/^(?:don't|do not|never) (?:save|remember|store) my (?:grocery |food )?budget$/i.test(raw)) return {kind:'no-budget-memory'};
  if (/^(?:please )?(?:remember(?: that)? (?:we|i) (?:usually )?eat(?: dinner)?|remember my (?:usual )?dinner time(?: is)?|(?:we|i) usually eat(?: dinner)?|(?:use|set) (?:my|our) (?:usual )?dinner time)\b/i.test(raw)) {
    const clock = dinnerClock(raw);
    if (!clock) return {kind:'ask-dinner-time'};
    const explicit = /^(?:please )?(?:remember|use|set)\b/i.test(raw) && Boolean(parseClock(raw));
    return explicit ? {kind:'save-dinner',time:clock.label} : {kind:'propose-dinner',time:clock.label};
  }
  if (/^(?:please )?remind me\b/i.test(raw)) return reminderDraft(raw);
  if (pending && NO.test(raw)) return {kind:'decline'};
  if (pending?.kind === 'dinner-confirm' && YES.test(raw)) return {kind:'save-dinner',time:pending.time};
  if (pending?.kind === 'dinner-time' && parseClock(raw)) return {kind:'propose-dinner',time:parseClock(raw).label};
  if (pending?.kind === 'reminder' && (parseClock(raw) || DAY_RE.test(raw)) && /^(?:(?:at|on|for|make it|tomorrow|today|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b|\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|eleven\b|twelve\b)/i.test(raw)) return reminderDraft(raw,pending);
  return null;
}
function normalize(raw) {
  if (raw == null) return {dinnerTime:'',reminders:[],memoryEnabled:true,memory:{}};
  const value = JSON.parse(raw);
  if (!value || !Array.isArray(value.reminders) || typeof value.dinnerTime !== 'string') throw new Error('Local preferences could not be read.');
  if (value.dinnerTime && !parseClock(value.dinnerTime)) throw new Error('Local dinner time could not be read.');
  if (value.reminders.some(row => !row || typeof row.id !== 'string' || typeof row.task !== 'string' || !Number.isFinite(row.at))) throw new Error('Local reminders could not be read.');
  const memory=Object.fromEntries(Object.entries(value.memory||{}).filter(([key,row])=>MEMORY_KEYS.includes(key)&&row&&memoryValue(key,row.value)===row.value&&Number.isFinite(row.confirmedAt)));
  return {...value,memoryEnabled:value.memoryEnabled!==false,memory};
}
const queues = new Map();
export function createLocalVoiceStore(storage, accountId) {
  const key = localVoiceKey(accountId);
  const read = async () => normalize(await storage.getItem(key));
  const edit = (change) => {
    const operation = (queues.get(key) || Promise.resolve()).then(async () => {
      const previous = await read();
      const result = change(previous);
      if (!result.next) return result.value;
      const payload = JSON.stringify(result.next);
      await storage.setItem(key,payload);
      if (await storage.getItem(key) !== payload) throw new Error('Could not confirm local preference save.');
      return result.value;
    });
    queues.set(key,operation.catch(() => {}));
    return operation;
  };
  return {read,
    memoryEnabled:(enabled)=>edit(data=>({next:{...data,memoryEnabled:enabled===true},value:enabled===true})),
    remember:(key,value,at)=>edit(data=>{if(!data.memoryEnabled)throw new Error('Preference memory is disabled.');const safe=memoryValue(key,value);if(!safe||!Number.isFinite(at))throw new Error('Invalid preference.');return {next:{...data,memory:{...data.memory,[key]:{value:safe,confirmedAt:at}}},value:safe};}),
    forget:(key)=>edit(data=>{if(!MEMORY_KEYS.includes(key))throw new Error('Unknown preference.');const memory={...data.memory};delete memory[key];return {next:{...data,memory},value:key};}),
    clearMemory:()=>edit(data=>({next:{...data,memory:{},dinnerTime:''},value:true})),
    dinner: (time) => edit(data => ({next:{...data,dinnerTime:time},value:time})),
    add: (row) => edit(data => {
      const exists = data.reminders.find(item => active(item) && item.task.toLowerCase() === row.task.toLowerCase() && item.at === row.at);
      if (exists) return {value:exists};
      const pending = data.reminders.filter(active);
      if (pending.length >= 20) throw new Error('You have 20 open reminders. Cancel one before adding another.');
      return {next:{...data,reminders:[...data.reminders.filter(item=>!active(item)).slice(-20),...pending,row]},value:row};
    }),
    cancel: (task) => edit(data => {
      const found = data.reminders.filter(row => active(row) && row.task.toLowerCase()===task.toLowerCase());
      if (found.length !== 1) return {value:null};
      return {next:{...data,reminders:data.reminders.map(row=>row.id===found[0].id?{...row,cancelled:true}:row)},value:found[0]};
    }),
    claimDue: (time, limit = 20) => edit(data => {
      const count = Math.max(1, Math.min(20, Math.floor(Number(limit) || 20)));
      const due = data.reminders.filter(row=>active(row)&&row.at<=time).sort((a,b)=>a.at-b.at).slice(0,count);
      if (!due.length) return {value:[]};
      const ids = new Set(due.map(row=>row.id));
      return {next:{...data,reminders:data.reminders.map(row=>ids.has(row.id)?{...row,done:true}:row)},value:due};
    }),
  };
}
export function formatReminderTime(at) { return new Date(at).toLocaleString(undefined,{weekday:'short', month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}); }
export async function executeLocalPreference(intent, store, now = new Date()) {
  const say = (line,pending=null,saved=false) => ({line,pending,saved});
  if (!intent) return null;
  switch (intent.kind) {
    case 'decline': return say('Okay. I won’t save that.');
    case 'review-memory': {const data=await store.read();const rows=Object.entries(data.memory).map(([key,row])=>memoryLabel(key,row.value));if(data.dinnerTime)rows.push(`usual dinner time: ${data.dinnerTime}`);return say(`Preference memory is ${data.memoryEnabled?'enabled':'disabled'} on this device. ${rows.length?rows.join('; ')+'.':'No preferences are saved.'} You can update, forget or clear these preferences.`);}
    case 'disable-memory': await store.memoryEnabled(false);return say('Preference memory is disabled on this device. I will not use or save those preferences until you enable it. Your existing saved entries can still be reviewed or deleted.',null,true);
    case 'enable-memory': await store.memoryEnabled(true);return say('Preference memory is enabled on this device. I will only save preferences you explicitly review and confirm.',null,true);
    case 'clear-memory': await store.clearMemory();return say('Your saved preference memory has been cleared on this device.',null,true);
    case 'forget-memory': await store.forget(intent.key);return say(`I removed your saved ${intent.key==='avoid'?'ingredient exclusions':intent.key} preference on this device.`,null,true);
    case 'invalid-memory': return say('I couldn’t identify a supported preference value. Nothing was saved.');
    case 'propose-memory': {const data=await store.read();if(!data.memoryEnabled)return say('Preference memory is disabled. I haven’t saved anything. Enable memory if you want to save it.');return say(`Remember this on this device: ${memoryLabel(intent.key,intent.value)}? Say yes to save it, or no.`,{kind:'memory-confirm',key:intent.key,value:intent.value});}
    case 'save-memory': {const data=await store.read();if(!data.memoryEnabled)return say('Preference memory is disabled. Nothing was saved.');await store.remember(intent.key,intent.value,now.getTime());return say(`Saved ${memoryLabel(intent.key,intent.value)} on this device. You can review, correct or forget it.`,null,true);}

    case 'no-budget-memory': await store.forget('budget');return say('I won’t keep your grocery budget as a standing preference. It may still appear in this conversation history.');
    case 'ask-dinner-time': return say('What dinner time should I use? Please include AM or PM.',{kind:'dinner-time'});
    case 'propose-dinner': {if(!(await store.read()).memoryEnabled)return say('Preference memory is disabled. Nothing was saved.');return say(`Should I remember ${intent.time} as your usual dinner time on this device?`,{kind:'dinner-confirm',time:intent.time});}
    case 'save-dinner': if(!(await store.read()).memoryEnabled)return say('Preference memory is disabled. Nothing was saved.');await store.dinner(intent.time);return say(`Saved ${intent.time} as your usual dinner time on this device. You can ask me to forget it.`,null,true);
    case 'forget-dinner': await store.dinner('');return say('I cleared your saved dinner time on this device.',null,true);
    case 'read-dinner': { const data=await store.read();return say(data.dinnerTime?`Your saved dinner time is ${data.dinnerTime} on this device.`:'I don’t have a usual dinner time saved.'); }
    case 'reminder': {
      if (!intent.task) return say('What would you like me to remind you about? Say the item, day and time.');
      if (!intent.day || !intent.clock) return say(!intent.day?'Which day should I remind you? Include a time with AM or PM.':'What time should I remind you? Please include AM or PM.',intent);
      const at=nextReminderTime(intent.day,intent.clock,now);
      if (!at) return say('That time has passed or isn’t available. Choose another day and time.',{...intent,day:'',clock:null});
      const row=await store.add({id:'reminder-'+now.getTime()+'-'+Math.random().toString(36).slice(2,9),task:intent.task,at});
      return say(`Saved a reminder for ${row.task} on ${formatReminderTime(row.at)}. I’ll show it when Cuisine is open and visible, not as a background notification.`,null,true);
    }
    case 'list-reminders': { const data=await store.read();const rows=data.reminders.filter(active);return say(rows.length?rows.slice(0,5).map(row=>`${row.task}: ${formatReminderTime(row.at)}`).join('; ')+(rows.length>5?`; and ${rows.length-5} more.`:'.'):'You have no open reminders on this device.'); }
    case 'cancel-reminder': { const row=await store.cancel(intent.task);return say(row?`Canceled your reminder for ${row.task}.`:'I couldn’t find one matching reminder. Say “show my reminders” to check the exact names.',null,Boolean(row)); }
    default: return null;
  }
}
