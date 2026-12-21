import { softenSpeechTypos } from './chef-conversation.js';

function normalized(value) {
  return String(value || '').toLowerCase().replace(/[’]/g, "'").replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function ingredientQuestion(message) {
  return /^(?:(?:can|could|would) you (?:show|tell|give) me )?(?:what (?:ingredients )?(?:do i|do we) need(?: to buy| to (?:make|cook) (?:this|that|the) (?:dish|soup|meal)| for (?:this|that|it)(?: (?:dish|soup|meal))?)?|(?:the )?(?:ingredients|ingredient list)|(?:show|list) (?:me )?(?:the )?ingredients)(?: please)?$/.test(normalized(message));
}

const SERVING_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

export function chloeRecipeRequest(message) {
  const clean = String(message || '').trim().replace(/^(?:hey[, ]+)?chloe[, ]+/i, '');
  const match = clean.match(/^(?:please )?(?:(?:can|could|would) you )?(?:help me (?:cook|make)|how (?:do|can) i (?:cook|make)|i (?:want to|would like to) (?:cook|make)|(?:find|open|look up|show me) (?:a |the )?recipe for) (.+?)[?!.]*$/i);
  const dish = match?.[1].trim();
  return dish && dish.length <= 100 && !/^(?:it|this|that|something(?: .*)?)$/i.test(dish) ? dish : '';
}

// A declared dish and yield can be resolved before Chloe offers help with it.
export function declaredMeal(message) {
  const match = normalized(message).match(/^(?:hey chloe |chloe )?(?:i'm|i am|we're|we are) (?:making|cooking) ([\p{L}][\p{L} '-]{0,79}?) (?:just )?for (\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: people| servings)?$/u);
  if (!match) return null;
  const servings = Number(match[2]) || SERVING_WORDS.indexOf(match[2]);
  return servings >= 1 && servings <= 24 ? { dish: match[1], servings } : null;
}

export function namedGroceryRequest(message) {
  const clean = String(message || '').trim().replace(/^(?:hey[, ]+)?chloe[, ]+/i, '');
  const match = clean.match(/^(?:please )?(?:(?:can|could|would) you )?(?:make|build|create|save) (?:me )?(?:a|the|my) (?:grocery|shopping) list for (.+?)[?!.]*$/i);
  if (!match || /^(?:me|us|it|this|that|this recipe|that recipe)$/i.test(match[1])) return null;
  return namedIngredientRequest('What ingredients do I need for ' + match[1]);
}

export function namedIngredientRequest(message) {
  const clean = String(message || '').trim().replace(/^(?:(?:hey|okay|ok|all right|alright)[, ]+)*(?:chloe[, ]+)?/i, '');
  const match = clean.match(/^(?:what ingredients do (?:i|we) need for|what do (?:i|we) need to (?:cook|make)|(?:show|list)(?: me)? (?:the )?ingredients for) (.+?)[?!.]*$/i)
    || clean.match(/^(?:i(?:['’]m| am)|we(?:['’]re| are)) (?:making|cooking|preparing) (.+?)(?:[.!?,]+\s*|\s+(?=what\b))(.+)$/i);
  if (!match || (match[2] && !ingredientQuestion(match[2]) && !/^what ingredients do (?:i|we) need[?!.]*$/i.test(match[2]))) return null;
  const serving = match[1].match(/\s+for (\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: (?:people|servings|guests))?$/i);
  const dish = softenSpeechTypos(serving ? match[1].slice(0, serving.index) : match[1]).trim();
  if (!dish || dish.length > 100 || /^(?:it|this|that|this dish|that dish)$/i.test(dish)) return null;
  const count = serving ? Number(serving[1]) || SERVING_WORDS.indexOf(serving[1].toLowerCase()) : 0;
  return { dish, servings: count >= 1 && count <= 24 ? count : undefined };
}

export function selectedDishName(message) {
  const match = String(message || '').trim().match(/^([^,?!]{2,60})\s*,?\s+but\s+(?:(?:i(?:['’]ve| have) never (?:cooked|cook|made))|(?:i (?:don['’]t|do not) know how to (?:cook|make)))\s+(?:it|that|this|that before|it before)[.!]?$/i);
  return match?.[1].trim() || '';
}

export function retailerRequest(message) {
  const value = normalized(message);
  const store = value.match(/\b(instacart|walmart|kroger|publix|aldi|door ?dash|uber eats)\b/)?.[1];
  const action = /\b(?:shop|open|use|send|buy|deliver\w*|cart|order|checkout)\b/.test(value);
  if (store && (store === value || action)) return store.replace(/ /g, '');
  if (/\b(?:grocery delivery|online delivery|delivery options|shop online|add (?:them|it|the ingredients|the list) to (?:my |the |a )?cart)\b/.test(value)) return 'choose';
  return '';
}

function reviewWords(message) {
  return normalized(message).replace(/^(?:hey )?chloe(?: |$)/, '')
    .replace(/^(?:(?:um+|uh+|well) )+/, '');
}

export function drivingIntent(message) {
  const words = reviewWords(message);
  if (/\b(?:i'm|i am|we're|we are) (?:now )?parked\b|\b(?:i|we) just parked\b/.test(words)) return 'parked';
  if (/\b(?:i'm|i am|we're|we are) (?:currently )?driving\b|\b(?:when|until) i park\b/.test(words)) return 'driving';
  return '';
}

export function groceryReadbackIntent(message) {
  const words = reviewWords(message).replace(/\b(?:i'm|i am|we're|we are) (?:currently )?driving$/, '').trim()
    .replace(/^(?:(?:okay|ok|yes|yeah) )+/, '');
  if (/^(?:(?:can|could|would) you |please )?say (?:the|my) (?:list|least)$/.test(words)) return 'all';
  if (/^repeat (?:the )?last (?:three|3)(?: items)?$/.test(words)) return 'last-three';
  return /^(?:(?:can|could|would) you |please )?(?:read(?: out| back)?(?: me)? (?:the |my |that |this )?(?:(?:grocery|shopping|ingredient) list|list|ingredients|items)(?: (?:to me|aloud|out loud|out|back))?|what(?:'s| is) on (?:the |my |that |this )?(?:(?:grocery|shopping) list|list))(?: please)?$/.test(words) ? 'all' : '';
}

export function soupContextConflict(reply, recipeTitle) {
  const words = normalized(reply);
  if (!/\b(?:regular )?vegetable soup\b/.test(words)) return false;
  return !/\bvegetable soup\b/.test(normalized(recipeTitle));
}

export function pendingConfirmIntent(message) {
  const words = reviewWords(message);
  if (/^(?:yes|yeah|yep|yup|sure|ok|okay)(?: (?:please|go ahead|do it|confirm|add them|save it|add the missing ingredients))?$/.test(words) ||
      /^(?:please )?(?:go ahead(?: and (?:save|add) (?:it|them|the list|the items|the missing ingredients))?|do it|confirm(?: the list)?|add (?:them|the missing ingredients))(?: please)?$/.test(words)) return 'yes';
  if (/^(?:no|nope|nah|not now|cancel(?: the list)?|don't(?: add them| save it)?|do not(?: add them| save it)?)(?: thanks| thank you| please)?$/.test(words)) return 'no';
  return '';
}

/** @param {{title: string, missing?: string[], unknown?: number, pantryEmpty?: boolean, saved?: boolean}} preview */
export function groceryReadback(preview) {
  const parts = [`Here’s the grocery list for ${preview.title}.`];
  if (preview.pantryEmpty) parts.push('No pantry quantities were deducted from these recipe amounts.');
  parts.push(...(preview.missing || []).map(item => item + '.'));
  if (preview.unknown) parts.push(`Check ${preview.unknown} uncertain pantry ${preview.unknown === 1 ? 'item' : 'items'} separately.`);
  if (!preview.saved) parts.push('Should I save this list?');
  return parts.join(' ');
}

export function grocerySaveRequest(message) {
  return /^(?:(?:can|could|would) you |please )?(?:make|create|build) (?:a|the) (?:grocery |shopping )?list(?: for me)? and save(?: it)?(?: (?:in|to) my (?:grocery|shopping) list)?(?: please)?$/.test(reviewWords(message));
}

export function contextualGrocerySave(message) {
  return /^(?:(?:can|could|would) you |please )?(?:save (?:that|those ingredients)|add those ingredients)(?: to (?:my|our|the) (?:grocery|shopping) list)?(?: please)?$/.test(reviewWords(message));
}
