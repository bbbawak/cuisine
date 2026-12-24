import {postFoodTags} from '../shared/post-food-tags.js';
const bad=(status,message)=>Object.assign(Error(message),{status});
function caption(value){
 if(typeof value!=='string'||value.length>500)throw bad(400,'Use a cooking caption up to 500 characters.');
 const clean=value.trim();
 if(/https?:|www\.|@|\bwhatsapp\b|\btelegram\b|\bvenmo\b|\bpaypal\b|\bcash ?app\b|\bmy address\b|\bphone number\b/i.test(clean)||/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/.test(clean))throw bad(400,'Keep the caption about the meal. No links, phone numbers, or addresses.');
 return clean;
}
const publicRecipe=recipe=>recipe&&recipe.published!==false&&recipe.status!=='draft'&&
   (recipe.source==='community'||recipe.ownerId?recipe.privacy==='public':!recipe.privacy||recipe.privacy==='public');
export function createDurableReelMetadataPolicy({resolveRecipe,resolveCreator}={}){
 if(typeof resolveRecipe!=='function')throw TypeError('Authoritative recipe resolver is required.');
 return {
  async prepare(actor,input){
   const keys=['text','recipeId','recipeRevision','meal','cuisine','minutes'];
   if(!actor?.id||typeof actor.name!=='string'||typeof actor.username!=='string'||!actor.username.trim()||
      !input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!keys.includes(k)))throw bad(400,'Complete the cooking reel details.');
   if(resolveCreator){const creator=await resolveCreator(actor.id);if(!creator||creator.isPrivate===true||creator.username!==actor.username)throw bad(403,'A public cook profile is required to share a public reel.');}
   const text=caption(input.text??'');
   const recipeId=input.recipeId??'';
   if(typeof recipeId!=='string'||recipeId.length>160||typeof (input.recipeRevision??'')!=='string'||String(input.recipeRevision??'').length>160)throw bad(400,'Choose a valid recipe.');
   let recipe=null;
   if(recipeId){
    recipe=await resolveRecipe(recipeId);
    if(!publicRecipe(recipe)||recipe.id!==recipeId)throw bad(404,'Publish the recipe before linking it to a reel.');
    if(String(recipe.revision||'')!==String(input.recipeRevision||''))throw bad(409,'This recipe changed. Link its latest revision.');
   }
   if(input.cuisine!==undefined&&typeof input.cuisine!=='string')throw bad(400,'Enter a cuisine.');
   if(input.meal!==undefined&&typeof input.meal!=='string')throw bad(400,'Choose a meal.');
   if(input.minutes!==undefined&&typeof input.minutes!=='number')throw bad(400,'Enter the total cooking time.');
   const tags=postFoodTags({meal:input.meal,cuisine:input.cuisine,minutes:input.minutes,requireReelTags:true,video:{url:'validated-upload'}},recipe);
   return {text,authorName:actor.name.trim().slice(0,40)||'Cook',username:actor.username.trim().slice(0,60),
    recipeId,recipeRevision:recipe?String(recipe.revision||''):'',recipeTitle:recipe?String(recipe.title||'').slice(0,160):'',...tags};
  },
  async stillVisible(metadata,ownerId){
   if(!metadata||typeof metadata.authorName!=='string'||typeof metadata.username!=='string'||!metadata.username||
     typeof metadata.recipeId!=='string'||typeof metadata.recipeRevision!=='string'||typeof metadata.text!=='string')return false;
   if(resolveCreator){const creator=await resolveCreator(ownerId);if(!creator||creator.isPrivate===true||creator.username!==metadata.username)return false;}
   if(!metadata.recipeId)return true;
   const recipe=await resolveRecipe(metadata.recipeId);
   return publicRecipe(recipe)&&recipe.id===metadata.recipeId&&(String(recipe.revision||'')===metadata.recipeRevision||
    // A legacy record keeps exactly its former revision check; this does not authorize
    // a new publication with a stale revision, and cannot resurrect revoked/private media.
    (typeof recipe.legacyRevision==='string'&&recipe.legacyRevision===metadata.recipeRevision));
  }
 };
}
