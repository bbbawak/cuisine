// A diet or time filter follows the written recipe. A diet label is not enough, and a missing
// amount is not invented. This is a name check, not a certification.

const MEAT = /\b(chicken|beef|pork|lamb|goat|fish|shrimp|prawn|crayfish|stockfish|anchovy|bacon|ham|sausage|turkey|duck|meat|tilapia|catfish|salmon|tuna|gelatin|gelatine|aspic|lard)\b|\boyster sauce\b|\boysters?\b(?!\s+mushroom)/i;
const DAIRY = /\b(cheese|feta|paneer|yogurt|cream|ghee)\b|\b(?<!coconut )milk\b|\b(?<!peanut )(?<!cocoa )(?<!shea )butter\b/i;
const WHEAT = /\b(wheat|flour|bread|pasta|spaghetti|noodles?|tortillas?|couscous|gluten)\b/i;
const UNIT = { second: 1 / 60, sec: 1 / 60, minute: 1, min: 1, hour: 60, hr: 60 };
const WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, twelve: 12, half: 0.5 };

export function canonicalDiet(value) {
  const folded = String(value || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  return folded === 'glutenfree' ? 'gluten-free' : folded;
}

export function dietTitle(value) {
  const key = canonicalDiet(value);
  if (!key) return '';
  return key.split('-').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('-');
}

function lines(recipe) {
  const foods = (recipe?.ingredients || []).map((item) => `${item?.name || ''} ${item?.note || ''}`.trim());
  const method = (recipe?.steps || []).map((step) => String(step || ''));
  return [...foods, ...method].map((line) => line.trim()).filter(Boolean);
}

// A written "cooked" or "canned" ingredient is not the same task as soaking or cooking that food from raw.
export function prepFact(recipe) {
  const foods = (recipe?.ingredients || []).map((item) => `${item?.name || ''} ${item?.note || ''}`).join(' ');
  if (/\b(cooked|canned|tinned)\b/i.test(foods)) return 'Uses food the recipe already calls cooked or canned. The total does not include cooking that food from raw.';
  if (Number(recipe?.waitMinutes) > 0) return 'The total includes required waiting.';
  return '';
}

function wordNumber(token) {
  const text = String(token || '').toLowerCase();
  return WORDS[text] != null ? WORDS[text] : Number(text);
}

// Longest duration one step names. "5 to 7 minutes" is 7. Overnight is 8 hours. No duration is 0.
function namedMinutes(step) {
  const text = String(step || '').toLowerCase()
    .replace(/\b(an?|one) hour and a half\b|\b1\.5 hours?\b|\b1 1\/2 hours?\b/g, '90 minutes')
    .replace(/\bhalf an hour\b/g, '30 minutes');
  if (/\bovernight\b/.test(text)) return 480;
  const pattern = /(\d+(?:\.\d+)?|an?|one|two|three|four|five|six|eight|ten|twelve|half)(?:\s*(?:to|-|–|or)\s*(\d+(?:\.\d+)?))?\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b(?:\s*(?:and\s*)?(\d+)\s*(minutes?|mins?))?/g;
  let best = 0;
  let match;
  while ((match = pattern.exec(text))) {
    const unit = UNIT[match[3].replace(/s$/, '')] || 0;
    const high = match[2] ? Number(match[2]) : wordNumber(match[1]);
    let total = (Number.isFinite(high) ? high : 0) * unit;
    if (match[4]) total += Number(match[4]);
    best = Math.max(best, total);
  }
  return Math.round(best);
}

export function fitsDiet(recipe, diet) {
  const asked = canonicalDiet(diet);
  if (!asked) return true;
  const food = lines(recipe);
  if (!food.length) return false;
  const blob = food.join('\n');
  if (asked === 'vegetarian' || asked === 'vegan') {
    if (MEAT.test(blob)) return false;
    if (food.some((line) => /\bstock\b|\bbroth\b/i.test(line) && (MEAT.test(line) || !/\bvegetable\b|\bveggie\b|\bveg\b/i.test(line)))) return false;
  }
  if (asked === 'vegan' && (DAIRY.test(blob) || /\beggs?\b/i.test(blob) || /\bhoney\b/i.test(blob))) return false;
  if (asked === 'gluten-free' && food.some((line) => WHEAT.test(line) && !(/rice noodles?/i.test(line) && !/\bwheat\b|\bflour\b|\bbread\b|\bpasta\b/i.test(line)))) return false;
  if (!['vegetarian', 'vegan', 'gluten-free'].includes(asked)) {
    return (recipe?.diet || []).some((name) => String(name).toLowerCase() === asked);
  }
  return true;
}

export function fitsTime(recipe, limit) {
  const max = Number(limit) || 0;
  if (max <= 0) return true;
  const total = Number(recipe?.minutes) || 0;
  if (!(total > 0 && total <= max)) return false;
  return (recipe?.steps || []).every((step) => namedMinutes(step) <= max);
}
