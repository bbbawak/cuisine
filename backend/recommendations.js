import { blockReason } from './safety.js';
import { mealExperience } from '../shared/recipe-quality.js';
import { createHash } from 'node:crypto';
import { readJsonStore, writeJsonStore } from './durable-store.js';
import fs from 'node:fs';
import path from 'node:path';
export const MODES = ['foryou','world','following','trending','quick','live'];
export const WEIGHTS = { relevance:.25, completion:.20, cooking:.20, social:.15, diversity:.10, freshness:.10 };
const fold = value => String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
const cap = value => Math.max(0,Math.min(1,Number(value)||0));
const fail = message => Object.assign(new Error(message),{status:400});
export function cleanProfile(raw={}) {
  return { interests:[...new Set((Array.isArray(raw.interests)?raw.interests:[]).map(value=>fold(value).slice(0,80)).filter(Boolean))].slice(0,30),
    hidden:[...new Set((Array.isArray(raw.hidden)?raw.hidden:[]).map(String))].slice(-200), events:(Array.isArray(raw.events)?raw.events:[]).filter(e=>e&&typeof e.itemId==='string'&&typeof e.action==='string').slice(-250).map(e=>({...e,tags:(Array.isArray(e.tags)?e.tags:[]).filter(t=>typeof t==='string').slice(0,50),at:Number(e.at)||0})), version:Number(raw.version)||0 };
}
export function contentTags(item) {
  const recipe=item.recipe;
  return [...new Set([...(recipe?.cuisines||[]),...(recipe?.regions||[]),...(recipe?.traditions||[]),recipe?.cuisine,item.post?.cuisine,...(recipe?.equipment||[]),...(recipe?.ingredients||[]).map(x=>x.name),...(item.tags||[])].map(fold).filter(Boolean))];
}
export function applyEvent(profile, input, item, now=Date.now()) {
  const p=cleanProfile(profile);const allowed=['view','skip','recipe_open','cook_start','cook_complete','save','share','like','follow','more','less','hide'];
  if(!allowed.includes(input.action)||!item?.id||typeof input.eventId!=='string'||input.eventId.length>100||!input.eventId)throw fail('Invalid discovery event.');
  if(p.events.some(e=>e.eventId===input.eventId))return p;
  const seconds=Math.min(180,Math.max(0,Number(input.seconds)||0));const duration=Math.min(180,Math.max(1,Number(input.duration)||180));
  // Views are bounded and duplicates ignored. A single skip has only a small influence.
  p.events.push({eventId:input.eventId,action:input.action,itemId:item.id,tags:contentTags(item),creator:item.post?.authorId||item.chef?.id||item.recipe?.ownerId||'',seconds,completion:cap(seconds/duration),at:now});
  if(input.action==='hide'||input.action==='less')p.hidden=[...new Set([...p.hidden,item.id])].slice(-200);
  p.events=p.events.slice(-250);p.version++;return p;
}
function affinity(profile) {
  const scores=new Map(profile.interests.map(tag=>[fold(tag),3]));
  const points={view:.4,skip:-.08,recipe_open:1,cook_start:3,cook_complete:4,save:2,share:1.5,like:.6,follow:1.5,more:4,less:-4,hide:0};
  for(const e of profile.events){const decay=Math.exp(-Math.max(0,Date.now()-e.at)/(30*86400000));const value=(points[e.action]||0)*(e.action==='view'?cap(e.completion):1)*decay;for(const tag of e.tags||[])scores.set(tag,(scores.get(tag)||0)+value);}
  return scores;
}
export function rankItems(candidates, raw={}, {mode='foryou',seed='',limit=12,exclude=[],videoOnly=false,pantry=[],life}={}) {
  const profile=cleanProfile(raw);const interests=affinity(profile);const excluded=new Set([...profile.hidden,...exclude,...profile.events.filter(e=>e.action==='skip'&&Date.now()-e.at<1800000).map(e=>e.itemId)]);
  const stocked = new Set(pantry.map(fold));
  let pool=candidates.filter(item=>!excluded.has(item.id)&&(!item.recipe||!blockReason(item.recipe,life))&&(!videoOnly||item.post?.video)&&
    (mode!=='following'||item.following===true)&&(mode!=='live'||Boolean(item.session))&&
    (mode!=='quick'||Boolean(item.recipe&&item.recipe.minutes>0&&item.recipe.minutes<=30&&!/hard|advanced/i.test(item.recipe.difficulty||'')))&&
    // Trending is community posts from the last two weeks, ordered by real likes and comments.
    (mode!=='trending'||Boolean(item.post&&Date.now()-Date.parse(item.post.createdAt||0)<=14*86400000)));
  const dedup=new Map(pool.map(item=>[item.id,item]));
  if (mode === 'following') {
    return [...dedup.values()].sort((a, b) => {
      const date = item => Date.parse(item.post?.createdAt || item.recipe?.updatedAt || '') || 0;
      return date(b) - date(a) || a.id.localeCompare(b.id);
    }).slice(0, limit).map(item => ({ ...item, tags: contentTags(item), reason: 'From a cook you follow' }));
  }
  const recentLess = profile.events.filter(event => event.action === 'less' && Date.now() - event.at < 30 * 86400000);
  const recentFollows = new Set(profile.events.filter(event => event.action === 'follow' && Date.now() - event.at < 30 * 86400000).map(event => event.creator).filter(Boolean));
  const seen=profile.events.filter(e=>e.action==='view'&&Date.now()-e.at<86400000).map(e=>e.itemId);
  pool=[...dedup.values()].map(item=>{
    const tags=contentTags(item);const matches=[...new Set((item.recipe?.ingredients||[]).map(food=>fold(food.name)).filter(name=>stocked.has(name)))];const relevant=cap(Math.max(0,...tags.map(tag=>(interests.get(tag)||0)/6))+Math.min(.4,matches.length*.16));
    const previous=profile.events.filter(e=>e.itemId===item.id);const completion=cap(previous.filter(e=>e.action==='view').reduce((s,e)=>Math.max(s,e.completion||0),0));
    const cooking=cap(previous.filter(e=>['recipe_open','cook_start','cook_complete'].includes(e.action)).length/3);
    const social=cap(Math.log1p((item.post?.likes||0)+(item.post?.comments?.length||0))/8);
    const age=Math.max(0,Date.now()-Date.parse(item.post?.createdAt||item.recipe?.updatedAt||new Date().toISOString()));const freshness=Math.exp(-age/(30*86400000));
    const jitter=parseInt(createHash('sha256').update(`${seed}:${item.id}`).digest('hex').slice(0,6),16)/0xffffff;
    const reduced = recentLess.some(event => (event.creator && event.creator === item.post?.authorId) || tags.some(tag => event.tags.includes(tag)));
    const basic=!videoOnly&&item.recipe&&mealExperience(item.recipe).experience==='basic'?0.35:0;const score=mode==='trending'?social*2+freshness*.5+.02*jitter:(mode==='world'?0:WEIGHTS.relevance*relevant)+WEIGHTS.completion*completion+WEIGHTS.cooking*cooking+WEIGHTS.social*social+WEIGHTS.freshness*freshness+(mode!=='world'&&(item.following || recentFollows.has(item.post?.authorId)) ? .1 : 0)+.04*jitter-basic-(item.chef?.id ? .12 : 0)-(seen.includes(item.id)?.3:0)-(reduced?.45:0);
    const reason=mode==='following'?'From a cook you follow':mode==='trending'?(social>0?'Popular with cooks this fortnight':'New from the community'):mode==='quick'?'Ready in 30 minutes or less':mode==='live'?'An available Cook Together session':matches.length&&mode==='foryou'?`Uses ${matches.slice(0,2).join(' and ')} from your pantry`:relevant>.15?'Matches your chosen interests or cooking activity':item.chef?'Meet another cook':item.session?'An available Cook Together session':item.post?'A community cook to discover':'Explore a recipe from the available catalog';
    return {...item,tags,reason,score};
  });
  const result=[];const cultures=new Map();const creators=new Map();
  const clipSubject = item => item.post?.recipeId || fold(item.post?.recipeTitle || item.recipe?.title || '');

  while(pool.length&&result.length<Math.max(1,Math.min(30,limit))){pool.sort((a,b)=>{
    const previous = videoOnly ? result.at(-1) : null;
    const previousSubject = previous ? clipSubject(previous) : '';
    const previousCreator = previous?.post?.authorId;
    if (previousCreator) {
      const repeatsA = a.post?.authorId === previousCreator;
      const repeatsB = b.post?.authorId === previousCreator;
      if (repeatsA !== repeatsB) return Number(repeatsA) - Number(repeatsB);
    }
    if(previousSubject){
      const repeatsA=clipSubject(a)===previousSubject;
      const repeatsB=clipSubject(b)===previousSubject;
      if(repeatsA!==repeatsB)return Number(repeatsA)-Number(repeatsB);
    }
    const adjusted=i=>i.score-(cultures.get(i.recipe?.cuisine||i.tags[0]||i.kind)||0)*WEIGHTS.diversity*1.8-(creators.get(i.post?.authorId||i.chef?.id||i.recipe?.ownerId||i.id)||0)*WEIGHTS.diversity*2.2;
    return adjusted(b)-adjusted(a)||a.id.localeCompare(b.id);});const next=pool.shift();const culture=next.recipe?.cuisine||next.tags[0]||next.kind;const creator=next.post?.authorId||next.chef?.id||next.recipe?.ownerId||next.id;
    cultures.set(culture,(cultures.get(culture)||0)+1);creators.set(creator,(creators.get(creator)||0)+1);const {score,...safe}=next;result.push({...safe,reason:(cultures.get(culture)===1&&mode==='world')?'A different kitchen to explore':safe.reason});}
  return result;
}
export function createRecommendations(file) {
  let data={};try{data=readJsonStore(file)||{};}catch{}
  const save=()=>{if(!writeJsonStore(file,data)){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(data),{mode:0o600});}};
  return {get:id=>cleanProfile(data[id]),set(id,p){data[id]=cleanProfile(p);save();return cleanProfile(data[id]);},reset(id){const version=(data[id]?.version||0)+1;data[id]={...cleanProfile(),version};save();return cleanProfile(data[id]);},metrics(id){const events=cleanProfile(data[id]).events;const views=events.filter(e=>e.action==='view');const count=action=>events.filter(e=>e.action===action).length;return {sampleSize:views.length,cookStarts:count('cook_start'),recipeSaves:count('save'),recipeOpens:count('recipe_open'),cookCompletions:count('cook_complete'),window:'Last 250 recommendation events; personal activity, not unique viewers'};}};
}
