// Grounded shortlist: use only names and IDs returned by the recipe service.
// Never infer an option from an unrelated search card or silently widen a time limit.
const fold = (value) => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function timedIngredientsAsk(message) {
  const match = String(message || '').trim().match(/^(?:hey chloe[, ]+)?what (?:can|could|should) i (?:cook|make) in (\d{1,3}) minutes? with ([\p{L}][\p{L} ,'-]{1,100})[?.!]?$/iu);
  if (!match || Number(match[1]) < 1 || /\b(?:without|except|avoid|no|not|free|allerg\w*|vegetarian|vegan|halal|kosher)\b/i.test(match[2])) return null;
  const foods = match[2].split(/\s*,\s*|\s+and\s+/i).map(x => x.trim()).filter(Boolean);
  if (foods.length < 2 || foods.length > 8 || foods.some(x => x.length > 45 || x.split(/\s+/).length > 3)) return null;
  return { minutes: Number(match[1]), foods };
}
export function constrainedCards(rows, request) {
  const seen = new Set();
  return (Array.isArray(rows) ? rows : []).filter(card => {
    if (!card?.id || !card.title || seen.has(card.id) || !Number.isFinite(Number(card.minutes)) || Number(card.minutes) <= 0 || Number(card.minutes) > request.minutes) return false;
    const uses = new Set((card.usesFromPantry || []).map(fold));
    if (!request.foods.every(food => uses.has(fold(food)))) return false;
    seen.add(card.id);
    return true;
  }).slice(0, 3);
}
export function mentionedCards(reply, cards) {
  const spoken = ' ' + fold(reply) + ' ';
  const seen = new Set();
  return (Array.isArray(cards) ? cards : []).flatMap(card => {
    if (!card?.id || !card.title || seen.has(card.id)) return [];
    const title = fold(card.title);
    const position = title ? spoken.indexOf(' ' + title + ' ') : -1;
    if (position < 0) return [];
    seen.add(card.id);
    return [{ card, position }];
  }).sort((a, b) => a.position - b.position).slice(0, 3).map(row => row.card);
}
export function shortlistIndex(message) {
  const match = fold(message).match(/^(?:(?:please )?(?:show(?: me)?|open|view|choose|pick|select|i want|i ll take) (?:the )?)(first|second|third|1st|2nd|3rd|1|2|3)(?: (?:[a-z]+ )?(?:one|option|recipe|dish))?(?: please)?$/);
  if (!match) return null;
  return /^(first|1st|1)$/.test(match[1]) ? 0 : /^(second|2nd|2)$/.test(match[1]) ? 1 : 2;
}
export function shortlistSelection(previous, index) {
  const item = Array.isArray(previous?.options) ? previous.options[index] : null;
  return item?.id && item.title ? item : null;
}
