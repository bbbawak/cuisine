// Whole-sentence requests that other routes used to lose. Pure text checks: nothing here reads or changes data.
const plain = (message) => String(message || '').toLowerCase().replace(/[’]/g, "'")
  .replace(/^(?:(?:hey|ok|okay|so|um|please|chloe)[, ]+)+/, '').replace(/[?!.\s]+$/, '').replace(/\s+/g, ' ').trim();

/** "Why didn't my order go through?", "Where is my dinner?", "Cancel tonight's dinner order." A question about an order, never a purchase. */
export function orderStatusAsk(message) {
  const text = plain(message);
  if (!text || text.split(' ').length > 16 || /\b(?:timer|recipe|list|draft|plan)\b/.test(text)) return false;
  return /^(?:(?:can|could) you |please )?(?:check|show|track|find|cancel|refund)(?: me)?(?: on)? (?:my|the|our|tonight's|today's|that|all my)\b.*\b(?:orders?|delivery)$/.test(text)
    || /^(?:where(?:'s| is| are)|what(?:'s| is) (?:the status of|happening with|going on with|wrong with)) (?:my|the|our)\b.*\b(?:orders?|delivery|groceries|food|dinner|driver)$/.test(text)
    || /^(?:why (?:didn't|did not|hasn't|isn't|won't)|did|has|is|was|when will) (?:my|the|our) (?:\w+ ){0,2}(?:order|delivery)\b/.test(text);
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
