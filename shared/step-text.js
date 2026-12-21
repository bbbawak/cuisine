// Amounts written inside recipe steps ("2 tbsp olive oil", "0.125 tsp ground nutmeg", "1 onion").
// A mention counts only when a number and unit are followed, within a few words, by a listed ingredient's name,
// so a step that merely names a food without an amount is never given one.
import { displayQuantity } from './quantity-display.js';

const FRACTION = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875 };
const NUMBER = '(\\d+\\s*[¼½¾⅓⅔⅛⅜⅝⅞]|\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:\\.\\d+)?|[¼½¾⅓⅔⅛⅜⅝⅞])';
const UNIT = '(tsp|teaspoons?|tbsp|tablespoons?|cups?|g|grams?|kg|ml|millilit(?:re|er)s?|l|litres?|liters?|cloves?|pcs|pieces?|cans?|oz|lb)';
const MENTION = new RegExp(`(^|[^\\w.])${NUMBER}\\s*(?:${UNIT}\\b)?\\s+((?:[A-Za-zÀ-ɏ-]+[,]?\\s+){0,7}[A-Za-zÀ-ɏ-]+)`, 'g');
const UNIT_FAMILY = (unit) => {
  const u = String(unit || '').toLowerCase().trim();
  if (/^(tsp|teaspoons?)$/.test(u)) return 'tsp';
  if (/^(tbsp|tablespoons?)$/.test(u)) return 'tbsp';
  if (/^cups?$/.test(u)) return 'cup';
  if (/^(g|grams?)$/.test(u)) return 'g';
  if (/^(ml|millilit(re|er)s?)$/.test(u)) return 'ml';
  if (/^(l|litres?|liters?)$/.test(u)) return 'l';
  if (/^cloves?$/.test(u)) return 'clove';
  if (/^(pcs?|pieces?|)$/.test(u)) return 'piece';
  return u;
};

export function readNumber(text) {
  const t = String(text || '').trim();
  let m;
  if ((m = t.match(/^(\d+)\s*([¼½¾⅓⅔⅛⅜⅝⅞])$/))) return Number(m[1]) + FRACTION[m[2]];
  if (FRACTION[t] !== undefined) return FRACTION[t];
  if ((m = t.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  if ((m = t.match(/^(\d+)\/(\d+)$/))) return Number(m[1]) / Number(m[2]);
  return Number(t);
}

const nameWords = (name) => String(name || '').toLowerCase().split(/[^a-zà-ɏ]+/).filter((word) => word.length >= 3);

// Each stated amount in a step that belongs to a listed ingredient.
export function stepMentions(text, ingredients = []) {
  const found = [];
  const source = String(text || '');
  for (const match of source.matchAll(MENTION)) {
    const [, lead, number, unit = '', following] = match;
    // Preparation words may precede the ingredient; a new clause cannot supply its name.
    const foodPhrase = following.split(/\b(?:and|then|until|before|after|over|for|to)\b|,\s*(?:(?:gently|slowly|carefully|briefly|quickly)\s+)*(?:add|stir|pour|mix|fold|whisk|cook|heat|simmer|bring|serve|season|sprinkle|drizzle)\b/i)[0];
    const words = foodPhrase.toLowerCase().split(/[^a-zà-ɏ-]+/).filter(Boolean);
    if (!unit && /^(?:min|mins|minute|minutes|hour|hours|hr|hrs|second|seconds|sec|secs|c|f|degrees?|cm|mm|inch|inches|days?|nights?|times?|x)$/.test(words[0] || '')) continue;
    const index = ingredients.findIndex((item) => {
      const own = nameWords(item.name);
      if (!own.length) return false;
      const head = own[own.length - 1].replace(/(es|s)$/, '');
      if (!words.some((word) => word.replace(/(es|s)$/, '') === head)) return false;
      return UNIT_FAMILY(unit) === UNIT_FAMILY(item.unit) || (!unit && UNIT_FAMILY(item.unit) === 'piece');
    });
    if (index < 0) continue;
    const value = readNumber(number);
    if (!Number.isFinite(value) || value <= 0) continue;
    const start = match.index + lead.length;
    found.push({ index, value, unit: unit || ingredients[index].unit || '', start, end: start + number.length });
  }
  return found;
}

// Scales the stated amounts in step text and writes them the way the ingredient list does.
export function scaleStepText(text, ingredients = [], factor = 1) {
  const source = String(text || '');
  const mentions = stepMentions(source, ingredients);
  if (!mentions.length) return source;
  let out = '';
  let at = 0;
  for (const mention of mentions) {
    out += source.slice(at, mention.start) + displayQuantity(mention.value * factor, ingredients[mention.index].unit || mention.unit);
    at = mention.end;
  }
  return out + source.slice(at);
}
