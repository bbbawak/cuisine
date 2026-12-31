import { foldText } from './search-text.js';
import { dishRecords } from './world.js';
import { softenSpeechTypos } from './chef-conversation.js';
import { namedIngredientRequest } from './chloe-grocery-intent.js';

const BARE_STOP = /^(?:no|nope|nah|stop(?: talking| speaking)?|be quiet|don t|do not|not that|that is not what i wanted|that s not what i wanted)[.!]?$/;

/** “No” / “stop” / “that is not what I wanted” ends the current proposal. */
export function isBareStop(message) {
  return BARE_STOP.test(foldText(message));
}

/** “Stop talking” ends playback and keeps the open dish. */
export function isSpeechStop(message) {
  return /^stop (?:talking|speaking)$/.test(foldText(message));
}

/** Where to buy a named food. A ZIP is required before any store or price is spoken. */
export function storeFindAsk(message) {
  const text = foldText(message);
  const buy = text.match(/\b(?:where (?:can|do) i (?:buy|get|find)|which store (?:has|sells|carries)|where to buy)\s+(.+)$/);
  if (!buy) return null;
  const item = buy[1].replace(/\b(?:please|today|tonight|near me|nearby|around here)\b/g, '').trim();
  if (!item || item.length > 60 || /\b(?:weather|recipe|forecast)\b/.test(item)) return null;
  return { item };
}

/**
 * “Something else” after a cuisine or dish stays in that cuisine and excludes what was rejected.
 * @param {string} message
 * @param {{ cuisine?: string, countryName?: string, dish?: string, pick?: string, recipeId?: string, rejectedDishes?: string[], constraints?: { countryName?: string } }} [previous]
 */
export function anotherDishAsk(message, previous = null) {
  const text = foldText(message);
  const words = text.split(' ').filter(Boolean);
  const asks = /^(?:please )?(?:pick |find |give me )?(?:something else|something different|a different (?:one|dish))[.!]?$/.test(text)
    || /\bpick something else\b/.test(text)
    || (words.length <= 6 && /\bsomething else$/.test(text));
  if (!asks) return null;
  const cuisine = previous?.cuisine || previous?.constraints?.countryName || previous?.countryName || '';
  const dish = previous?.dish || previous?.pick || '';
  if (!cuisine && !dish) return { cuisine: '', rejected: [] };
  const rejected = [...(previous?.rejectedDishes || [])];
  if (dish) rejected.push(String(dish));
  if (previous?.recipeId) rejected.push(String(previous.recipeId));
  return { cuisine: String(cuisine), rejected: [...new Set(rejected.filter(Boolean))] };
}

/**
 * “Show me” displays the dish. It does not start cooking.
 * @param {string} message
 * @param {{ dish?: string, recipeId?: string }} [previous]
 */
export function showDishAsk(message, previous = null) {
  const text = foldText(softenSpeechTypos(message));
  if (/\b(?:first|second|third|1st|2nd|3rd) (?:one|dish)\b/.test(text)) return null;
  if (!/\b(?:show me|let me see|picture of|photo of)\b/.test(text)) return null;
  if (/\b(?:start cooking|walk me through|lets cook|let s cook)\b/.test(text)) return null;
  const named = text.match(/\b(?:show me|let me see)(?: the)?(?: picture of| photo of| image of)? (.+)$/);
  // "Show me Nigerian food" or "show me Mexican recipes" asks for ideas from a cuisine, not one dish.
  if (/\b(?:food|foods|dishes|recipes|cuisine|cuisines|meals|ideas|options|something)\b/.test(String(named?.[1] || ''))) return null;
  const dish = String(named?.[1] || '')
    .replace(/\b(?:please|recipe)\b/g, '')
    .replace(/^(?:a |an |the )?(?:picture|photo|image) of\s+/, '')
    .replace(/\b(?:picture|photo|image)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/\b(?:ingredient|ingredients|grocery|list|price|prices)\b/.test(dish)) return null;
  const generic = !dish || /^(?:a|an|the|it|that|this|one|soup)?$/.test(dish);
  if (!generic) return { dish, recipeId: '' };
  if (previous?.recipeId || previous?.dish) return { dish: previous.dish || '', recipeId: previous.recipeId || '' };
  return null;
}

/** One catalog dish named inside a reply, so the next turn can refer to it. */
export function dishNamedIn(text) {
  const folded = ` ${foldText(text)} `;
  if (folded.trim().length < 3) return null;
  const hits = [];
  for (const dish of dishRecords()) {
    const names = [dish.name, ...(dish.aliases || [])].map((name) => foldText(name)).filter((name) => name.length > 4);
    if (names.some((name) => folded.includes(` ${name} `))) hits.push(dish);
  }
  const unique = [...new Map(hits.map((dish) => [foldText(dish.name), dish])).values()];
  if (unique.length !== 1) return null;
  return { dish: unique[0].name, recipeId: unique[0].recipeId || '' };
}

/** “A popular dish in Senegal” is a catalog lookup, not a new cuisine filter. */
export function cuisinePopularAsk(message) {
  const place = foldText(message).match(/\b(?:popular|famous|national|traditional|classic) dish (?:in|from) ([a-z][a-z' -]{2,40})/);
  if (!place) return null;
  const country = place[1].replace(/\b[a-z]\b/g, ' ').replace(/\s+/g, ' ').trim();
  return country ? { place: country } : null;
}

/** The cook is rejecting a scene Chloe invented. There is no camera view. */
export function deniedKitchenScene(message) {
  const text = foldText(message);
  return /\b(?:don t|do not|dont|didn t|did not) have (?:a |the )?(?:pot|pan|stove)\b/.test(text)
    || /\b(?:no|not a) (?:pot|pan) (?:on|in)\b/.test(text)
    || /\bnothing on the stove\b/.test(text);
}

/** A spoken caption that recites the language rule or pretends to see the stove. */
export function inventedKitchenCaption(line) {
  return /\b(?:mix(?:ing|ed) languages|switch languages|stick with English|keep the dish name|from what I can see|pot on the stove|have a pot|simmering well|tomato-based sauce)\b/i.test(String(line || ''));
}

/** “Something vegetarian” changes the open cuisine. It does not start a new invented plate. */
export function dietShiftAsk(message) {
  if (!/^(?:something|make it|a|i want something) vegetarian[.!]?$/.test(foldText(message))) return null;
  return { diet: 'vegetarian' };
}

/** “How long will it take to cook Ndole?” uses the saved time. */
export function cookTimeAsk(message) {
  const text = foldText(softenSpeechTypos(message));
  const dish = text.match(/\bhow long (?:is it going to take(?: me)?|will it take(?: me)?|does it take(?: me)?) to cook ([a-z][a-z' -]{2,40})/)?.[1]
    || text.match(/\bhow long (?:does|to cook) ([a-z][a-z' -]{2,40}) take/)?.[1]
    || '';
  return dish.replace(/\b(?:please|tonight|today)\b/g, '').trim();
}

/** “I need something Cameroonian” asks for that cuisine’s published dishes. */
export function cuisineMealAsk(message) {
  const text = foldText(softenSpeechTypos(message));
  if (cookTimeAsk(message) || cuisinePopularAsk(message)) return null;
  if (/\b(?:ndole|eru|koki|egusi)\b/.test(text)) return null;
  if (/\bcameroon(?:ian)?\b/.test(text) && /\b(?:something|meal|food|dish|eat|cook|need|want)\b/.test(text)) return { place: 'Cameroon' };
  return null;
}

/** “Make me goosh” is the catalog dish named in the sentence. */
export function heardDishAsk(message) {
  const text = softenSpeechTypos(message);
  if (cookTimeAsk(text) || cuisineMealAsk(text) || showDishAsk(text) || cuisinePopularAsk(text) || namedIngredientRequest(text)) return null;
  if (!/\b(?:make|cook|need|want)\b/i.test(text)) return null;
  // "Can I make jollof with what I have?" is a pantry check, not a request to open the card.
  if (/^(?:hey chloe[, ]+)?(?:can|could) (?:i|we) (?:make|cook)\b/i.test(text) || /\b(?:with what (?:i|we) (?:have|got)|from (?:my|our) (?:pantry|kitchen|fridge)|do (?:i|we) have (?:everything|enough|what)|what (?:am i|are we|do i|do we) (?:missing|need to buy)|enough (?:to make|for))\b/i.test(text)) return null;
  return dishNamedIn(text);
}

/** “What’s good for this weather” asks for a dish, not another forecast. */
export function weatherMealAsk(message) {
  const text = foldText(message);
  if (!/\bweather\b/.test(text) || !/\b(?:good|eat|cook|meal|dish|food|hungry)\b/.test(text)) return false;
  return !/\b(?:forecast|zip code|temperature)\b/.test(text);
}

/** The recipe screen’s “help with this step” line, or a spoken ask for the open step. */
export function embeddedStepCoach(message) {
  const text = String(message || '').replace(/\s+/g, ' ').trim();
  const embedded = text.match(/I['’]m on step (\d+) of (.+?)(?:,\s*for (\d+) servings)?\.\s*The step says:\s*(.+?)\.?\s*Start with that instruction/i);
  if (!embedded) return null;
  return {
    step: Number(embedded[1]),
    dish: embedded[2].trim(),
    servings: Number(embedded[3]) || 0,
    instruction: embedded[4].trim().replace(/\.+$/, ''),
  };
}

/** Recall the open cooking step without changing the recipe or conversation. */
export function activeCookRecall(message, view) {
  if (foldText(message) !== 'where were we' || !view?.title || !view.instruction) return '';
  const instruction = view.instruction.trim();
  if (!instruction) return '';
  return `We’re on step ${view.step + 1} of ${view.title}. ${instruction}`;
}

export function asksCurrentStep(message) {
  return /^(?:what do i do(?: on| with)?(?: this| the current)? step|how do i do this step|help with this step|what(?:'s| is) this step)[.!?]*$/i.test(String(message || '').trim());
}

/** “How do I cook burgoo” should speak a real step, not only an offer to start. */
export function cookHowReply(recipe, { howTo = false, servings = 0, stepIndex = 0 } = {}) {
  const steps = Array.isArray(recipe?.steps) ? recipe.steps : [];
  const step = steps[stepIndex] || steps[0];
  const text = typeof step === 'string' ? step : (step?.text || step?.instruction || '');
  const count = Number(servings) || Number(recipe?.servings) || 0;
  const yieldNote = count ? ` for ${count}` : '';
  if (howTo && text) return `${recipe.title}, step ${(stepIndex || 0) + 1}${yieldNote}. ${text}`;
  if (howTo) return `I found ${recipe.title}${count ? ` for ${count}` : ''}, but the saved steps didn’t come back, so I won’t invent the method.`;
  return `Let’s make ${recipe.title}.${count ? ` I’ll use the amounts for ${count}.` : ''} I can show you the ingredients and walk you through the steps.`;
}

/** “How do I cut the beef?” names the food. The size has to come from the written step. */
export function cutQuestion(message) {
  const food = String(message || '').match(/\bhow (?:do|can) i cut (?:the |a |an )?([a-z]{2,24})/i)?.[1] || '';
  return food.toLowerCase();
}

/** Closest store, not a price check and not the kitchen. */
export function nearestStoreAsk(message) {
  const text = foldText(message);
  if (!/\b(?:closest|nearest|near me|nearby)\b/.test(text)) return null;
  if (/\b(?:price|prices|deal|deals|coupon|cost|cheap)\b/.test(text)) return null;
  const store = text.match(/\b(kroger|walmart|publix|aldi|target|costco)\b/)?.[1] || '';
  if (!store) return null;
  const names = { kroger: 'Kroger', walmart: 'Walmart', publix: 'Publix', aldi: 'ALDI', target: 'Target', costco: 'Costco' };
  return { store: names[store] };
}

export function nearestStoreSpeech({ store = 'Kroger', zip = '', places = [], connected = false } = {}) {
  if (!/^\d{5}$/.test(String(zip || ''))) return `Which ZIP should I use for the nearest ${store}? I won’t guess an address.`;
  if (!connected) return `${store} store search isn’t connected on this Cuisine server, so I can’t name the closest one. I won’t guess an address.`;
  const first = (Array.isArray(places) ? places : []).find((place) => place?.label || place?.name);
  if (!first) return `I checked ${store} for ZIP ${zip} and no store came back. I won’t guess an address.`;
  if (first.inside === false) {
    const miles = Number.isFinite(Number(first.miles)) ? `${Number(first.miles).toFixed(1)} miles from the ZIP center. ` : '';
    return `No ${store} is inside ZIP ${zip}. ${first.label || first.name}. ${miles}That branch is not inside the ZIP, so I won’t call it a ${zip} store. Source: ${first.url || 'the store locator'}. I didn’t check prices.`;
  }
  return `The closest ${store} returned for ZIP ${zip} is ${first.label || first.name}. I didn’t check prices.`;
}

export function sameRejectedDish(recipe, rejected = []) {
  const title = foldText(recipe?.title);
  const id = foldText(recipe?.id);
  return rejected.some((item) => {
    const name = foldText(item);
    if (!name) return false;
    return name === title || name === id || (name.length > 3 && (title.includes(name) || name.includes(title)));
  });
}
