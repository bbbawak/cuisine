function normalized(value) {
  return String(value || '').toLowerCase().replace(/[’]/g, "'").replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function ingredientQuestion(message) {
  return /^(?:(?:can|could|would) you (?:show|tell|give) me )?(?:what (?:ingredients )?(?:do i|do we) need(?: to buy| for (?:this|that|it))?|(?:the )?(?:ingredients|ingredient list)|(?:show|list) (?:me )?(?:the )?ingredients)(?: please)?$/.test(normalized(message));
}

const SERVING_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

export function namedIngredientRequest(message) {
  const clean = String(message || '').trim().replace(/^(?:hey[, ]+)?chloe[, ]+/i, '');
  const match = clean.match(/^(?:what ingredients do (?:i|we) need for|(?:show|list)(?: me)? (?:the )?ingredients for) (.+?)[?!.]*$/i)
    || clean.match(/^(?:i(?:['’]m| am)|we(?:['’]re| are)) (?:making|cooking|preparing) (.+?)(?:[.!?,]+\s*|\s+(?=what\b))(.+)$/i);
  if (!match || (match[2] && !ingredientQuestion(match[2]) && !/^what ingredients do (?:i|we) need[?!.]*$/i.test(match[2]))) return null;
  const serving = match[1].match(/\s+for (\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: (?:people|servings|guests))?$/i);
  const dish = (serving ? match[1].slice(0, serving.index) : match[1]).trim();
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
