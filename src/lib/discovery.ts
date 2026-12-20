import AsyncStorage from '@react-native-async-storage/async-storage';
import { feedCall, Post } from './feed';
import { kitchen } from './kitchen';
import { Recipe } from './chefApi';
import { studioYou, StudioCard } from './studio';
import { getSessionToken } from './session';
import { getApiUrl } from '@/utils/api';
export type DiscoveryMode='foryou'|'world'|'following'|'trending'|'quick'|'live';
export const DISCOVERY_MODES: {id:DiscoveryMode;label:string}[]=[{id:'foryou',label:'For you'},{id:'following',label:'Following'},{id:'trending',label:'Trending'},{id:'quick',label:'Quick & easy'},{id:'live',label:'Live'}];
export type DiscoveryItem={id:string;kind:string;recipe?:Recipe;post?:Post;chef?:{id:string;name:string;username:string;bio?:string};session?:StudioCard;reason:string;tags?:string[];following?:boolean};
export type DiscoveryProfile={interests:string[];hidden:string[];events:{eventId:string;action:string;itemId:string;tags:string[];creator?:string;seconds?:number;completion?:number;at:number}[];version:number};
const empty=():DiscoveryProfile=>({interests:[],hidden:[],events:[],version:0});
let queue=Promise.resolve();
let checkedToken='',validUntil=0,sessionValid=false;
async function context(){const me=await studioYou();const token=await getSessionToken(`${getApiUrl()}/api/discovery/feed`);if(token&&(token!==checkedToken||Date.now()>validUntil)){const status=await feedCall<{synced:boolean}>('/discovery/preferences');sessionValid=status.synced;checkedToken=token;validUntil=Date.now()+30000;}return {key:`cuisine.discovery.v1:${me.id}`,signed:Boolean(token&&sessionValid)};}
export async function discoveryPreferences():Promise<DiscoveryProfile>{const ctx=await context();if(ctx.signed){const body=await feedCall<{profile:DiscoveryProfile}>('/discovery/preferences');return body.profile;}try{return JSON.parse(await AsyncStorage.getItem(ctx.key)||'null')||empty();}catch{return empty();}}
export async function discoveryFeed(mode:DiscoveryMode,seed:string,cursor='',format='mixed'){
  await queue;const ctx=await context();const profile=ctx.signed?null:await discoveryPreferences();
  const pantry:string[]=[];for(const item of (await kitchen.pantry()).slice(0,100)){if(encodeURIComponent(JSON.stringify([...pantry,item.name])).length>2400)break;pantry.push(item.name);}
  const compact=profile?{...profile,events:profile.events.slice(-12).map(e=>({...e,tags:e.tags.slice(0,12)}))}:null;if(compact){while(encodeURIComponent(JSON.stringify(compact)).length>8000&&compact.events.length)compact.events.shift();while(encodeURIComponent(JSON.stringify(compact)).length>8000&&compact.hidden.length)compact.hidden.shift();}
  const life = await kitchen.life();
  const foodRules = life ? {
    diets: life.diets,
    medical: life.medical?.filter(condition => condition === 'celiac'),
    rules: life.people?.flatMap(person => person.rules.map(({id,kind,custom}) => ({id,kind,custom}))),
  } : {};
  const query=new URLSearchParams({mode,seed,format,foodRules:JSON.stringify(foodRules),pantry:JSON.stringify(pantry),limit:'12',...(cursor?{cursor}:{}),...(profile?{preferences:JSON.stringify(compact)}:{})});
  const result=await feedCall<{items:DiscoveryItem[];hasMore:boolean;nextCursor?:string|null;personalized:boolean}>(`/discovery/feed?${query}`);return {...result,items:result.items.filter(item=>!profile?.hidden.includes(item.id))};
}
export function discoveryEvent(item:DiscoveryItem,action:string,seconds=0,duration=180):Promise<void>{
  const task=queue.then(async()=>{const ctx=await context();const event={eventId:`${Date.now()}-${Math.random().toString(36).slice(2)}`,itemId:item.id,action,seconds,duration};
    if(ctx.signed){await feedCall('/discovery/events',{method:'POST',body:JSON.stringify(event)});return;}
    const p=await discoveryPreferences();const tags=item.tags||[item.recipe?.cuisine,item.post?.cuisine,...(item.recipe?.equipment||[]),...(item.recipe?.ingredients||[]).map(i=>i.name)].filter(Boolean) as string[];
    p.events=[...p.events,{...event,creator:item.post?.authorId||item.recipe?.ownerId,tags:tags.map(t=>t.toLowerCase()),at:Date.now(),completion:Math.min(1,seconds/Math.max(1,duration))}].slice(-250);
    if(action==='hide'||action==='less')p.hidden=[...new Set([...p.hidden,item.id])].slice(-200);p.version++;await AsyncStorage.setItem(ctx.key,JSON.stringify(p));
  });queue=task.catch(()=>{});return task;
}
export async function setDiscoveryInterests(interests:string[]){await queue;const ctx=await context();if(ctx.signed){await feedCall('/discovery/preferences',{method:'POST',body:JSON.stringify({interests})});return;}const p=await discoveryPreferences();p.interests=interests.slice(0,30);p.version++;await AsyncStorage.setItem(ctx.key,JSON.stringify(p));}
export async function resetDiscovery(){await queue;const ctx=await context();if(ctx.signed)await feedCall('/discovery/reset',{method:'POST',body:'{}'});await AsyncStorage.removeItem(ctx.key);}
