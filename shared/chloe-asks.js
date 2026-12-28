// Whole-sentence requests that other routes used to lose. Pure text checks: nothing here reads or changes data.
const plain = (message) => String(message || '').toLowerCase().replace(/[’]/g, "'")
  .replace(/^(?:(?:hey|ok|okay|so|um|please|chloe)[, ]+)+/, '').replace(/[?!.\s]+$/, '').replace(/\s+/g, ' ').trim();

/** "Why didn't my order go through?", "Where is my dinner?", "Cancel tonight's dinner order." A question about an order, never a purchase. */
export function orderStatusAsk(message) {
  // "My dinner is late. Where is my order?" asks about the order in one of its sentences.
  const parts = String(message || '').split(/(?<=[.!?])\s+/).filter(Boolean);
  if (parts.length > 1 && parts.length < 4) return parts.some((part) => orderStatusAsk(part));
  const text = plain(message);
  if (!text || text.split(' ').length > 16 || /\b(?:timer|recipe|list|draft|plan)\b/.test(text)) return false;
  return /^(?:(?:can|could) you |please )?(?:check|show|track|find|cancel|refund)(?: me)?(?: on)? (?:my|the|our|tonight's|today's|that|all my)\b.*\b(?:orders?|delivery)$/.test(text)
    || /^(?:where(?:'s| is| are)|what(?:'s| is) (?:the status of|happening with|going on with|wrong with)) (?:my|the|our)\b.*\b(?:orders?|delivery|groceries|food|dinner|driver)$/.test(text)
    || /^(?:why (?:didn't|did not|hasn't|isn't|won't)|did|has|is|was|when will) (?:my|the|our) (?:\w+ ){0,2}(?:order|delivery)\b/.test(text)
    || /^(?:why (?:did|didn't|was|is|won't) (?:my|the) (?:payment|card)|(?:my|the) (?:payment|card) (?:failed|was declined|got declined|didn't go through)|did (?:my|the) payment|(?:was|did) i (?:get )?charged)\b/.test(text)
    || /^(?:my|our|the) (?:order|delivery|food delivery) (?:is|was|hasn't|has not|never|still) (?:late|wrong|missing|cold|arrived|come|here|not here|hasn't come|running late)\b/.test(text);
}

/** Asks for Chloe's own last reply. "Repeat the step" belongs to the open recipe. */
export function repeatReplyAsk(message) {
  return /^(?:(?:can|could|would) you (?:please )?)?(?:repeat (?:that|it|yourself|what you (?:just )?said)|say (?:that|it) again|what did you (?:just )?say)(?: again)?(?: please)?$/.test(plain(message));
}

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** The answer to "How many people?": 4, "four", "for four people", "there are 4 of us", "just me". */
export function peopleAnswer(message) {
  const text = plain(message);
  if (/^(?:just|only) (?:me|myself)$/.test(text)) return 1;
  const hit = text.match(/^(?:(?:for|just|about|make it|there are|there's|we are|we're|it's|a|family of|for a family of|a family of) )*(\d{1,2}|[a-z]+)(?: (?:people|persons|adults|servings|guests|of us|each))?(?: (?:each night|per dinner|please))?$/);
  const count = hit ? Number(hit[1]) || NUMBERS.indexOf(hit[1]) : 0;
  return count >= 1 && count <= 12 ? count : 0;
}

const DIGITS = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };

/** The answer to "What ZIP code?": "30303", "my ZIP is 30303", or as speech is written down: "$30,303", "3 0 3 0 3", "three zero three oh three". */
export function zipAnswer(message) {
  const code = plain(message).replace(/^(?:it's|it is|try|use|(?:my |the )?zip(?: code)?(?: is|'s)?) /, '')
    .replace(/\b(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/g, (word) => DIGITS[word]).replace(/[$,\s.-]/g, '');
  return /^\d{5}$/.test(code) ? code : '';
}

const COUNT = '(\\d{1,2}|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';
const countOf = (word) => /^an?$/.test(word) ? 1 : Number(word) || NUMBERS.indexOf(word);

/** "Three unexpected guests are coming." "Stretch this dinner for two more." Returns how many extra people. */
export function extraGuestsAsk(message) {
  const text = plain(message);
  const hit = text.match(new RegExp('\\b' + COUNT + ' (?:unexpected|surprise|extra|more|last minute) (?:guests?|people|friends?|adults?|kids?)\\b'))
    || (/\b(?:stretch|extend)\b/.test(text) ? text.match(new RegExp('\\b(?:for|by) ' + COUNT + ' more\\b')) : null);
  const count = hit ? countOf(hit[1]) : 0;
  return count >= 1 && count <= 20 ? count : 0;
}

/** What changes when more people join the dish that is open. Only written amounts are scaled. */
export function stretchedDinnerReply(before, after) {
  const changed = after.ingredients.map((item, index) => ({ name: item.name, unit: item.unit, now: item.amount, was: before.ingredients[index]?.amount }))
    .filter((item) => item.name && item.now !== item.was);
  if (!changed.length) return `${before.title} doesn’t list amounts I can scale. Nothing was changed.`;
  const amount = (value) => String(Number(Number(value).toFixed(2)) || value);
  const list = changed.slice(0, 6).map((item) => `${amount(item.now)} ${item.unit || ''} ${item.name}`.replace(/\s+/g, ' '));
  return `For ${after.servings} instead of ${before.servings}, ${before.title} needs ${list.join(', ')}${changed.length > 6 ? `, and ${changed.length - 6} more` : ''}. A fuller pot can take longer, so cook until done, not by the clock. Ask the guests about allergies. Your grocery list hasn’t changed.`;
}

/** "Plan a birthday party for 20 people." */
export function partyAsk(message) {
  const text = plain(message);
  if (!/^(?:(?:can|could) you )?(?:help me )?(?:plan|host|throw|organi[sz]e|i(?:'m| am) (?:hosting|throwing|planning)|we(?:'re| are) (?:hosting|throwing|planning))\b/.test(text) || !/\b(?:party|celebration|reception|cookout|shower|gathering)\b/.test(text)) return null;
  const guests = text.match(/\b(\d{1,3}) ?(?:people|guests|adults|kids|friends|persons)?\b/);
  const count = guests ? Number(guests[1]) : 0;
  const occasion = /\bbirthday\b/.test(text) ? 'Birthdays' : /\bwedding\b/.test(text) ? 'Weddings' : 'Your celebration';
  return { occasion, guests: count >= 2 && count <= 100 ? count : 0 };
}

/** "What am I running low on?" "What do I need to restock?" */
export function lowStockAsk(message) {
  return /^(?:(?:can|could) you )?(?:(?:tell|show) me )?(?:what(?:'s| is| am i| are we| do i| do we)?|which (?:foods|items) (?:am i|are)|am i|are we|check what(?:'s| is| i'm)?)\b.{0,25}\b(?:running low|low on|running out|almost out|need to (?:restock|replenish)|out of stock)\b/.test(plain(message))
    || /^(?:restock|replenish) (?:my|our|the) (?:pantry|kitchen|fridge)$/.test(plain(message));
}

/** Compares My Kitchen with its own earlier saved amounts. It never guesses how much someone uses. */
export function lowStockReply(items, log = []) {
  const amountOf = (item) => { const text = String(item?.amount ?? '').trim(); return /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : null; };
  const same = (a, b) => String(a.name).toLowerCase() === String(b.name).toLowerCase() && String(a.unit || '') === String(b.unit || '');
  const earlier = (log || []).flatMap((entry) => entry.before || []);
  const low = [], known = (items || []).filter((item) => item?.name);
  for (const item of known) {
    const now = amountOf(item);
    if (/^(?:low|almost out|a little|nearly out)$/i.test(String(item.amount || '').trim())) low.push(item.name + ' (marked low)');
    if (now === null) continue;
    const most = Math.max(0, ...earlier.filter((old) => same(old, item)).map((old) => amountOf(old) || 0));
    if (now === 0) low.push(item.name + ' (none left)');
    else if (most && now <= most / 4) low.push(`${item.name} (${now}${item.unit ? ' ' + item.unit : ''} left of ${most})`);
  }
  const gone = [...new Set(earlier.map((item) => item.name).filter((name) => name && !known.some((item) => item.name.toLowerCase() === name.toLowerCase())))];
  if (!known.length && !gone.length) return 'My Kitchen is empty, so I can’t tell what is low. Add what you have and I’ll keep track from there.';
  const parts = [low.length ? `Running low: ${low.slice(0, 8).join(', ')}.` : '', gone.length ? `No longer in My Kitchen: ${gone.slice(0, 8).join(', ')}.` : ''].filter(Boolean);
  return parts.length ? `${parts.join(' ')} That compares the amounts you saved. Tell me which to add to your grocery list.` : 'Nothing looks low, going by the amounts you saved in My Kitchen.';
}

/** "My fridge is empty. What do I need for dinner?" */
export function emptyKitchenAsk(message) {
  const text = plain(message);
  return /\b(?:my|our|the) (?:fridge|refrigerator|kitchen|pantry) is (?:totally |completely |almost |basically )?empty\b|\b(?:nothing|no food) in (?:my|our|the) (?:fridge|refrigerator|kitchen|pantry|house)\b|\bempty (?:fridge|refrigerator|kitchen)\b/.test(text);
}
