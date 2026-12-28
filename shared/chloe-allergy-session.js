// A disclosure is not diagnosis or consent to durable preference memory.
// This bounded router protects the conversation paths we can actually screen.
import { canonicalAvoid, AVOID_CHOICES } from './recipe-filters.js';
import { mealDecision, mealTaskCardMatches } from './chloe-meal-task.js';
import { mergeChloeSession } from './chloe-session.js';
import { contextualGrocerySave, groceryReadbackIntent, ingredientQuestion, namedIngredientRequest, namedGroceryRequest } from './chloe-grocery-intent.js';
import { groceryFollowUp } from './chloe-voice-gate.js';

const words = text => String(text || '').trim().replace(/[’]/g,"'").replace(/^(?:hey[, ]+)?chloe[, ]+/i,'').replace(/[.!]+$/,'').toLowerCase();
const known = new Set(AVOID_CHOICES.map(x=>x.key));
const count = {one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
export function allergyDisclosure(message) {
  const raw=words(message);
  if(!raw || /\?|\b(?:might|maybe|suspect|think|if|not|used to|could be)\b/.test(raw)) return null;
  const remember=/^(?:please )?remember (?:that )?/.test(raw);
  const text=raw.replace(/^(?:please )?remember (?:that )?/,'');
  const personal=text.match(/^i(?:'m| am) allergic to (.+)$/)
    ||text.match(/^i (?:have|have got) an? (.+) allergy$/);
  const combined=text.match(/^(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) guests? (?:are|is) vegetarian and (?:one|a|another)(?: guest)? has an? (.+) allergy$/);
  const guest=combined||text.match(/^(?:one|a|another|my) guest (?:has an? (.+) allergy|is allergic to (.+))$/);
  const allergens=personal?.[1]||combined?.[2]||guest?.[1]||guest?.[2];
  if(!allergens||!/^\p{L}[\p{L} ,'-]{0,64}$/u.test(allergens))return null;
  const labels=allergens.split(/,\s*|\s+and\s+/).map(x=>x.trim()).filter(Boolean);
  if(!labels.length||labels.length>5||labels.some(x=>x.split(/\s+/).length>4))return null;
  const keys=[...new Set(labels.map(x=>canonicalAvoid(x)))];
  return {keys, supported:keys.every(x=>known.has(x)), remember:Boolean(remember&&personal), vegetarianGuests:combined?Number(combined[1])||count[combined[1]]||null:null};
}
export function captureAllergySession(session, disclosure) {
  const keys=[...new Set([...(session?.allergies||[]),...disclosure.keys])];
  const prior=session?.mealTask||{};
  const seed=mealDecision('pick dinner for me',null)||{};
  const task={...seed,...prior,delegated:true,natural:true,awaitingTime:false,pauseAction:'',status:'paused',
    options:[],recipeId:'',revision:'',recommendation:'',previousRecipeId:prior.recipeId||prior.previousRecipeId||'',
    avoid:[...new Set([...(prior.avoid||[]),...keys.filter(x=>known.has(x))])],
    allergenExclusions:[...new Set([...(prior.allergenExclusions||[]),...keys])],
    diets:[...new Set([...(prior.diets||[]),...(disclosure.vegetarianGuests?['vegetarian']:[])])],
    vegetarianGuests:disclosure.vegetarianGuests||prior.vegetarianGuests||null};
  return mergeChloeSession(session,{allergies:keys,allergyAsked:true,mealTask:task,pendingGrocery:null,activeRecipeId:'',activeRecipeRevision:'',activeServings:null,lastTurn:null,savedListId:''});
}
export function allergyMealDecision(message, session) {
  if(!(session?.allergies||[]).length||session.allergies.some(x=>!known.has(x)))return null;
  // "What should I make tonight?" asks Chloe to pick a meal, the same as "pick dinner for me".
  const meal=(String(message).match(/\b(breakfast|brunch|lunch|dinner)\b/i)?.[1]||'dinner').toLowerCase();
  const asked=/\bwhat (?:should|can|could|do) (?:i|we) (?:make|cook|eat|have)\b|\bwhat(?:'s| is) for (?:breakfast|lunch|dinner)\b/i.test(message)&&!/\bwith\b/i.test(message)?`pick ${meal} for me`:message;
  const decision=mealDecision(asked,session.mealTask,false);
  if(!decision?.natural||decision.pauseAction||decision.awaitingTime)return null;
  if(/\b(?:shop|order|buy|cart|checkout|price|grocery|list|delivery|pickup|reservation|restaurant|save|post|publish|timer|receipt|camera)\b/i.test(message))return null;
  return {...decision,avoid:[...new Set([...(decision.avoid||[]),...session.allergies])],allergenExclusions:[...new Set([...(decision.allergenExclusions||[]),...session.allergies])]};
}
export function allergyScopeReply(disclosure) {
  return `I’ll carry the reported ${disclosure.keys.join(', ')} restriction in this conversation${disclosure.vegetarianGuests?' and keep the vegetarian guests in mind':''}. ${disclosure.supported?'I’ll screen written recipe ingredients where possible.':'I do not have a reliable ingredient filter for every reported allergen; I won’t recommend an unchecked dish.'} But labels and cross-contact still need checking; I can’t guarantee an allergy-safe meal.${disclosure.remember?'':' I haven’t saved a standing preference.'}`;
}
// A measured list may use the exact, freshly fetched published card that was
// screened in this same conversation. Never use a stale revision or a title-only card.
export function allergyRecipeIsScreened(session, recipe) {
  const task=session?.mealTask, keys=session?.allergies||[];
  if(!keys.length)return true;
  if(!task?.natural||task.status!=='ready'||!task.recipeId||!task.revision||task.recipeId!==recipe?.id||task.revision!==recipe?.revision||keys.some(x=>!known.has(x)))return false;
  return mealTaskCardMatches({...task,avoid:[...new Set([...(task.avoid||[]),...keys])],allergenExclusions:[...new Set([...(task.allergenExclusions||[]),...keys])]},recipe);
}
/** A check for priced dinner ideas against the allergies reported in this chat. Null when one has no reliable ingredient filter. */
export function allergyDinnerCheck(session) {
  const keys=session?.allergies||[], task=session?.mealTask||{};
  if(keys.some(x=>!known.has(x)))return null;
  return recipe=>mealTaskCardMatches({avoid:[...new Set([...(task.avoid||[]),...keys])],allergenExclusions:keys,excludedFoods:task.excludedFoods||[],diets:task.diets||[]},recipe);
}
export function allergyListRequest(message, session){
  if(!session?.mealTask?.recipeId||session.mealTask.status!=='ready')return false;
  const text=words(message);
  if(/\b(?:shop (?:at|with)|checkout|buy|order|delivery|pickup|price|cart|store|instacart|kroger|walmart|target|discount|coupon)\b/.test(text))return false;
  const action=groceryFollowUp(message,session.activeServings);
  return Boolean(ingredientQuestion(message)||namedIngredientRequest(message)||namedGroceryRequest(message)||contextualGrocerySave(message)||groceryReadbackIntent(message)||action?.kind==='save'||action?.kind==='servings');
}
export const allergyReviewReply='With the allergy restriction in this conversation, I won’t suggest an unchecked dish or send a purchase. Name a published recipe or ask me to pick a meal so I can screen its written ingredients. Check labels and cross-contact before shopping or cooking.';
