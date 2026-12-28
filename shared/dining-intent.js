// "I don't feel like cooking. Find me somewhere nice for dinner." / "Book an anniversary dinner for two."
function eatingOut(text) {
  const ask = text.replace(/[’]/g, "'").replace(/^(?:hey[, ]+)?chloe[, ]+/i, '')
    .replace(/^(?:i|we) (?:don't|do not|really don't) (?:feel like|want to) cook(?:ing)?(?: tonight| today)?[.,;!]*\s*(?:so |and )?/i, '')
    .replace(/^(?:(?:can|could) you |please )/i, '');
  if (/\b(?:recipe|cook|make)\b/i.test(ask)) return null;
  const place = ask.match(/^(?:find|pick|get|show|recommend|suggest)(?: (?:me|us))? (?:somewhere|some ?place|a (?:\w+ )?(?:place|spot))\b.*?\b(?:dinner|lunch|brunch|breakfast|eat|dine)\b(.*)$/i);
  const booked = ask.match(/^(?:book|reserve)(?: (?:me|us))? (?:an? |the |our )?(?:[\w']+ ){0,2}(?:dinner|lunch|brunch)\b(.*)$/i);
  const out = ask.match(/^(?:let's |(?:i|we) want to |take (?:me|us) )(?:eat out|go out (?:to eat|for (?:dinner|lunch|brunch))|out (?:to eat|(?:to|for) (?:dinner|lunch|brunch)))\b(.*)$/i);
  const hit = place || booked || out;
  if (!hit) return null;
  const area = hit[1].match(/\b(?:in|near|around) (?!(?:me|an hour|\d+ (?:minutes?|hours?))\b)(.+)$/i)?.[1]?.trim() || '';
  return { query: '', area: area.slice(0, 80), mode: booked ? 'reserve' : 'find' };
}

const CUISINE_WORDS = /\b(?:thai|chinese|italian|mexican|indian|japanese|korean|vietnamese|nigerian|ghanaian|ethiopian|kenyan|caribbean|jamaican|cuban|greek|lebanese|turkish|persian|french|spanish|mediterranean|american|southern|soul|vegan|vegetarian|halal|kosher|seafood|sushi|pizza|bbq|barbecue)\b/i;

// Keep the requested cuisine, area, and intent when transitioning from voice into dining.
export function diningIntent(message) {
  const text = String(message || '').trim().replace(/[?!.]+$/, '');
  const named = CUISINE_WORDS.exec(text)?.[0] || '';
  const near = text.match(/\b(?:in|near|around) (\d{5}|(?!me\b)[A-Z][\w']+(?: [A-Z][\w']+)*)/)?.[1] || '';
  // "Plan an anniversary dinner and book a table for two." The table is the part that needs a restaurant.
  if (/\b(?:book|reserve|get) (?:us |me )?a table\b/i.test(text) && !/\b(?:recipe|cook)\b/i.test(text)) return { query: named, area: near, mode: 'reserve' };
  // "Order Thai food for three" or "Find Thai delivery near 30303".
  if (named && /^(?:(?:hey )?chloe[, ]+)?(?:(?:can|could) you |please |let's |i want to )?(?:order(?: (?:me|us))?(?: some)? \S+ food|(?:order|get|find)(?: (?:me|us))?(?: some)? \S+ (?:delivery|takeout|takeaway))\b/i.test(text) && !/\brecipes?\b/i.test(text)) return { query: named, area: near, mode: 'order' };
  const match = text.match(/^(?:hey[,]? chloe[,]? )?(?:(?:can|could) you |please )?(?:find (?:me |us )?(?:a |an )?([^?.!]{0,45}?)\s*restaurants?|book (?:me |us )?(?:a )?(?:table|restaurant)|reserve (?:a )?table|plan (?:a )?date night|dinner out|order (?:restaurant food|takeout|takeaway))\b/i);
  if (!match) return eatingOut(text);
  const rest = text.slice(match[0].length).trim();
  const area = rest.match(/^(?:in|near|around)\s+(.+)$/i)?.[1]?.trim() || '';
  return { query: (match[1] || '').trim(), area: /^me$/i.test(area) ? '' : area.slice(0,80), mode: /\b(?:book|reserve)\b/i.test(match[0]) ? 'reserve' : /\border\b/i.test(match[0]) ? 'order' : 'find' };
}
