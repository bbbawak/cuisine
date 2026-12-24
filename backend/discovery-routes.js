import { isPublicCookingReel } from '../shared/discover-places.js';
import { createRecommendations, rankItems, applyEvent, cleanProfile, MODES, WEIGHTS } from './recommendations.js';
import { createHash } from 'node:crypto';
export function mountDiscovery(app,{file,database,feed,catalog,studioStore,listSessions,searchProfiles,withFollow,durablePosts}) {
  const store=createRecommendations(file);
  const viewer=req=>({personId:req.actor?.id||req.query.personId||'',name:req.actor?.name||req.query.name||'',username:req.actor?.username||req.query.username||''});
  const auth=(req,res)=>{if(!req.actor){res.status(401).json({error:'Sign in to sync recommendations.'});return false;}return true;};
  const catalogRecipes = (catalog || []).filter(recipe => recipe?.image && recipe.source !== 'historical');
  async function candidates(req){
    const who=viewer(req);
    let recipes=[...catalogRecipes];
    if(database){
      const rows=await database.query("select doc from cuisine_recipes where published and source<>'historical' and coalesce(doc->>'image','')<>'' order by title_sort limit 40");
      recipes=[...new Map([...recipes,...rows.rows.map(row=>row.doc)].map(recipe=>[recipe.id,recipe])).values()];
    }
    let durable=[];if(typeof durablePosts==='function'){try{durable=await durablePosts(req.actor?.id||'');}catch{durable=[];}}
    const posts=durable.concat(feed.list(who,'videos',{all:true}),feed.list(who,'foryou',{all:true})).filter((post,index,list)=>list.findIndex(p=>p.id===post.id)===index).slice(0,250).map(post=>withFollow(post,who.personId));
    const ids=new Set(recipes.map(r=>r.id));for(const post of posts){if(post.recipeId&&!ids.has(post.recipeId)){const linked=database?await database.recipe(post.recipeId):catalog.find(r=>r.id===post.recipeId);if(linked){recipes.push(linked);ids.add(linked.id);}}}
    const followed=new Set((studioStore.follows||[]).filter(f=>f.followerId===who.personId&&f.status==='accepted').map(f=>f.hostId));
    if(database&&followed.size){const rows=await database.query("select doc from cuisine_recipes where published and owner_id=any($1::text[]) order by id limit 100",[[...followed]]);for(const {doc} of rows.rows)if(!ids.has(doc.id)){recipes.push(doc);ids.add(doc.id);}}
    const byId=new Map(recipes.map(r=>[r.id,r]));
    return [...recipes.map(recipe=>({id:`recipe:${recipe.id}`,kind:'recipe',recipe,following:followed.has(recipe.ownerId)})),...posts.map(post=>({id:`post:${post.id}`,kind:post.video?'reel':'post',post,recipe:byId.get(post.recipeId),following:followed.has(post.authorId)})),
      ...searchProfiles(studioStore,'',who.personId).filter(p=>!p.isPrivate&&p.username&&p.username!==who.username).map(chef=>{const person={...chef,id:studioStore.profiles.find(p=>p.username===chef.username)?.id||chef.username};return {id:`chef:${person.id}`,kind:'chef',chef:person,following:chef.youFollow===true};}),
      ...listSessions(studioStore,who).filter(s=>['live','scheduled'].includes(s.status)).map(session=>({id:`live:${session.code}`,kind:'live',session,following:followed.has(session.hostId)}))];
  }
  app.get('/api/discovery/feed',async(req,res)=>{
    const mode=MODES.includes(req.query.mode)?req.query.mode:'foryou';
    let profile;try{profile=req.actor?store.get(req.actor.id):cleanProfile(JSON.parse(String(req.query.preferences||'{}').slice(0,100000)));}catch{return res.status(400).json({error:'Invalid discovery preferences.'});}
    let life;
    try {
      const raw = JSON.parse(String(req.query.foodRules || '{}').slice(0, 12000));
      const strings = value => Array.isArray(value) ? value.filter(entry => typeof entry === 'string').slice(0, 50) : [];
      const rules = Array.isArray(raw?.rules) ? raw.rules.filter(rule => rule && typeof rule.id === 'string').slice(0, 100) : [];
      life = { diets: strings(raw?.diets), medical: strings(raw?.medical), people: [{ rules }] };
    } catch { return res.status(400).json({error:'Invalid food rules.'}); }
    const seed=String(req.query.seed||new Date().toISOString().slice(0,10)).slice(0,100);const limit=Math.min(24,Math.max(1,Number(req.query.limit)||12));const publicReels=req.query.format==='public-reels';const videoOnly=publicReels||req.query.format==='reels';
    let pantry=[];try{const raw=JSON.parse(String(req.query.pantry||'[]').slice(0,12000));pantry=Array.isArray(raw)?raw.filter(x=>typeof x==='string').slice(0,100):[];}catch{return res.status(400).json({error:'Invalid pantry filter.'});}
    const signature=createHash('sha256').update(JSON.stringify([mode,seed,videoOnly,publicReels,profile.interests,pantry,life])).digest('hex');
    let exclude=[];if(req.query.cursor){try{const c=JSON.parse(Buffer.from(String(req.query.cursor),'base64url'));if(c.signature!==signature||!Array.isArray(c.exclude)||c.exclude.length>1000)throw Error();exclude=c.exclude;}catch{return res.status(400).json({error:'Your recommendations changed. Refresh to continue.'});}}
    const options = {mode,seed,limit:limit+1,exclude,videoOnly,pantry,life};
    let pool;
    let fallback = false;
    try {
      pool = await candidates(req);
    } catch (error) {
      console.error('Discovery feed failed:', error?.message || error);
      fallback = true;
      pool = catalogRecipes.map(recipe => ({id:`recipe:${recipe.id}`,kind:'recipe',recipe}));
    }
    if (publicReels && fallback) return res.status(503).json({error:'Cooking reels could not load. Please try again.'});
    const ranked=rankItems(publicReels ? pool.filter(isPublicCookingReel) : pool,profile,options);
    const personalized=Boolean(profile.interests.length||profile.events.length||pantry.length);
    const items=ranked.slice(0,limit).map(item=>fallback&&!personalized&&mode==='foryou'?{...item,reason:'From the Cuisine catalog'}:item);
    const all=[...exclude,...items.map(i=>i.id)];
    res.json({items,hasMore:ranked.length>limit,nextCursor:ranked.length>limit&&all.length<1000?Buffer.from(JSON.stringify({signature,exclude:all})).toString('base64url'):null,mode,personalized,weights:WEIGHTS});
  });
  app.get('/api/discovery/preferences',(req,res)=>res.json({profile:req.actor?store.get(req.actor.id):cleanProfile(),synced:Boolean(req.actor)}));
  app.post('/api/discovery/preferences',(req,res)=>{if(!auth(req,res))return;const old=store.get(req.actor.id);res.json({profile:store.set(req.actor.id,{...old,interests:req.body.interests,version:old.version+1})});});
  app.post('/api/discovery/reset',(req,res)=>{if(auth(req,res))res.json({profile:store.reset(req.actor.id)});});
  app.get('/api/discovery/activity',(req,res)=>{if(auth(req,res))res.json(store.metrics(req.actor.id));});
  app.post('/api/discovery/events',async(req,res)=>{
    if(!auth(req,res))return;if(database&&!await database.consumeLimit(`discovery:${req.actor.id}`,180,60))return res.status(429).json({error:'Too many discovery updates. Please wait.'});
    const id=String(req.body.itemId||'');let item=(await candidates(req)).find(i=>i.id===id);
    if(!item&&id.startsWith('recipe:')){const recipe=database?await database.recipe(id.slice(7),true):catalog.find(r=>r.id===id.slice(7));if(recipe&&(recipe.source==='catalog'||recipe.privacy==='public'||recipe.ownerId===req.actor.id))item={id,kind:'recipe',recipe};}
    if(!item)return res.status(404).json({error:'That discovery item is unavailable.'});
    res.json({profile:store.set(req.actor.id,applyEvent(store.get(req.actor.id),req.body,item))});
  });
}
