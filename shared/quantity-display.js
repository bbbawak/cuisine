// Presentation only: never use rounded text for stock arithmetic. Exact amounts stay in the data;
// every screen (recipe, cooking, pantry, plan, groceries) shows them through this one formatter.
const FRACTIONS = [[0.125, '⅛'], [0.25, '¼'], [0.375, '⅜'], [0.5, '½'], [0.625, '⅝'], [0.75, '¾'], [0.875, '⅞'], [1 / 3, '⅓'], [2 / 3, '⅔']];
const COUNTED = /^(pcs?|pieces?|whole|cloves?|eggs?|cans?|tins?|bunch(es)?|heads?|stalks?|sprigs?|slices?|leaves|leaf|fillets?|breasts?|thighs?|drumsticks?|links?|sheets?|bulbs?|knobs?|pinch(es)?|handfuls?)$/i;
const SPOONS = /^(tsp|teaspoons?|tbsp|tablespoons?|cups?|c)$/i;
const HEAT_COUNT = /\b(peppers?|chil(?:l)?es?|chil(?:l)?i(?:es)?|scotch\s*bonnets?|habaneros?)\b/i;
const TBSP_ML = 14.7868;
const CUP_ML = 236.588;
const OZ_G = 28.349523125;
const LB_G = 453.59237;

function fraction(n, steps) {
  const whole = Math.floor(n + 1e-9);
  const part = n - whole;
  if (part < 0.01) return String(whole);
  const match = FRACTIONS.filter(([value]) => steps.includes(value)).find(([value]) => Math.abs(part - value) < 0.01);
  if (!match) return String(Number(n.toFixed(2)));
  return whole ? `${whole}${match[1]}` : match[1];
}

// A practical amount for the unit: whole and half pieces, quarter and third spoons and cups, 5 g and 5 ml steps.
export function displayQuantity(value, unit = '') {
  const n = Number(value);
  if (!String(value ?? '').trim() || !Number.isFinite(n)) return String(value ?? '');
  if (n === 0) return '0';
  const u = String(unit || '').trim();
  if (Math.abs(n) < 0.01) return String(Number(n.toPrecision(2)));
  if (COUNTED.test(u)) {
    const rounded = Math.max(0.5, Math.round(n * 2) / 2);
    return fraction(rounded, [0.5]);
  }
  if (SPOONS.test(u) || (!u && n < 10)) {
    const quarters = n < 1 && SPOONS.test(u) ? Math.round(n * 8) / 8 : Math.round(n * 4) / 4;
    const thirds = Math.round(n * 3) / 3;
    const best = Math.abs(thirds - n) < Math.abs(quarters - n) ? thirds : quarters;
    return fraction(Math.max(SPOONS.test(u) ? 0.125 : 0.25, best), [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1 / 3, 2 / 3]);
  }
  if (/^(g|grams?|ml|millilit(re|er)s?)$/i.test(u)) return String(n >= 20 ? Math.round(n / 5) * 5 : Math.max(1, Math.round(n)));
  if (/^(kg|l|litres?|liters?|lb|lbs|pounds?|oz|ounces?)$/i.test(u)) return String(Number((Math.round(n * 20) / 20).toFixed(2)));
  if (n >= 10) return String(Math.round(n));
  return fraction(Math.round(n * 4) / 4 || n, [0.25, 0.5, 0.75]);
}

// "2 h 35 min", "45 min": one way to write a duration everywhere.
export function displayMinutes(value) {
  const total = Math.round(Number(value));
  if (!Number.isFinite(total) || total <= 0) return '';
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return hours ? `${hours} h${minutes ? ` ${minutes} min` : ''}` : `${minutes} min`;
}

const PIECES = /^(pcs?|pieces?|whole)$/i;
function plural(word) {
  if (/(s|sh|ch|x|z)$/i.test(word)) return `${word}es`;
  if (/[^aeiou]o$/i.test(word)) return `${word}es`;
  if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
  return `${word}s`;
}

function foodName(name) {
  const food = String(name || '').trim();
  return food && !/[A-Z].*[A-Z]/.test(food.slice(1)) ? food.toLowerCase() : food;
}

/** Half-count heat peppers → "3–4 peppers" instead of "3½ peppers". */
export function countRangeLabel(amount, name) {
  const n = Number(amount);
  const lower = foodName(name);
  if (!Number.isFinite(n) || n < 1 || !HEAT_COUNT.test(lower)) return '';
  const low = Math.floor(n);
  const high = Math.ceil(n);
  if (low === high || Math.abs(n - low) < 0.05 || Math.abs(n - high) < 0.05) return '';
  const words = lower.split(' ');
  const last = words.pop() || '';
  const named = !/s$/i.test(last) ? [...words, plural(last)].join(' ') : lower;
  return `${low}–${high} ${named}`;
}

const LIQUID_SPOON = /\b(oil|water|stock|broth|milk|cream|juice|vinegar|wine|sauce|liquid|honey|syrup|ghee|butter)\b/i;

/** Large spoon measures of liquids → ml or cup + leftover tbsp (display only). Dry spoons (crayfish, spices) stay spoons. */
export function practicalSpoonLabel(amount, unit, name) {
  const n = Number(amount);
  const u = String(unit || '').trim().toLowerCase();
  const lower = foodName(name);
  if (!Number.isFinite(n) || n <= 0 || !LIQUID_SPOON.test(lower)) return '';
  const ml = u.startsWith('tbsp') || u.startsWith('tablespoon') ? n * TBSP_ML
    : u.startsWith('tsp') || u.startsWith('teaspoon') ? n * (TBSP_ML / 3)
      : 0;
  if (ml < 60) return '';
  const metric = `${displayQuantity(ml, 'ml')} ml${lower ? ` ${lower}` : ''}`.trim();
  const cups = Math.floor((ml / CUP_ML) * 4 + 1e-9) / 4;
  const remMl = ml - cups * CUP_ML;
  const remTbsp = Math.round((remMl / TBSP_ML) * 4) / 4;
  const parts = [];
  if (cups > 0) parts.push(`${fraction(cups, [0.25, 0.5, 0.75])} cup${cups > 1 ? 's' : ''}`);
  if (remTbsp >= 0.25) parts.push(`${fraction(remTbsp, [0.25, 0.5, 0.75])} tbsp`);
  if (!parts.length) return metric;
  const us = parts.join(' + ');
  return lower ? `${metric} (about ${us})` : `${metric} (about ${us})`;
}

/** Awkward dry tbsp/tsp → "5 tbsp + ¾ tsp" instead of "5¼ tbsp". */
export function practicalDrySpoonLabel(amount, unit, name) {
  const n = Number(amount);
  const u = String(unit || '').trim().toLowerCase();
  const lower = foodName(name);
  if (!Number.isFinite(n) || n < 1 || LIQUID_SPOON.test(lower)) return '';
  if (!(u.startsWith('tbsp') || u.startsWith('tablespoon'))) return '';
  const whole = Math.floor(n + 1e-9);
  const part = Math.round((n - whole) * 4) / 4;
  if (part < 0.2 || part > 0.9) return '';
  const tsp = Math.round(part * 3 * 4) / 4; // tbsp fraction → tsp
  if (tsp < 0.25) return '';
  return `${whole} tbsp + ${fraction(tsp, [0.25, 0.5, 0.75])} tsp${lower ? ` ${lower}` : ''}`.trim();
}

/** Awkward ounce totals → "1 lb 2½ oz". */
export function practicalMassLabel(amount, unit, name) {
  const n = Number(amount);
  const u = String(unit || '').trim().toLowerCase();
  const lower = foodName(name);
  if (!Number.isFinite(n) || n <= 0) return '';
  let grams = 0;
  if (/^(g|grams?)$/.test(u)) grams = n;
  else if (/^(kg|kilograms?)$/.test(u)) grams = n * 1000;
  else if (/^(oz|ounces?)$/.test(u)) grams = n * OZ_G;
  else if (/^(lb|lbs|pounds?)$/.test(u)) grams = n * LB_G;
  else return '';
  if (grams < LB_G) return '';
  const pounds = Math.floor(grams / LB_G);
  const oz = Math.round(((grams - pounds * LB_G) / OZ_G) * 4) / 4;
  if (pounds < 1) return '';
  if (oz < 0.2) return `${pounds} lb${lower ? ` ${lower}` : ''}`.trim();
  if (oz >= 15.8) return `${pounds + 1} lb${lower ? ` ${lower}` : ''}`.trim();
  return `${pounds} lb ${fraction(oz, [0.25, 0.5, 0.75])} oz${lower ? ` ${lower}` : ''}`.trim();
}

// "1 onion", "3–4 peppers", "130 ml palm oil (about ½ cup + ¾ tbsp)".
export function amountLabel(amount, unit, name) {
  const range = countRangeLabel(amount, name);
  if (range) return range;
  const spoon = practicalSpoonLabel(amount, unit, name);
  if (spoon) return spoon;
  const drySpoon = practicalDrySpoonLabel(amount, unit, name);
  if (drySpoon) return drySpoon;
  // Only rewrite awkward US ounce lines (e.g. 18.5 oz → 1 lb 2½ oz). Leave metric grams alone.
  const mass = /^(oz|ounces?)$/i.test(String(unit || '').trim()) ? practicalMassLabel(amount, unit, name) : '';
  if (mass) return mass;

  const shown = displayQuantity(amount, unit);
  const lower = foodName(name);
  if (PIECES.test(String(unit || '').trim()) || !String(unit || '').trim()) {
    const many = Number(amount) > 1 || /½|¼|¾|⅓|⅔/.test(shown) && Number(amount) >= 1;
    const words = lower.split(' ');
    const last = words.pop() || '';
    const named = many && !/s$/i.test(last) ? [...words, plural(last)].join(' ') : lower;
    return [shown, named].filter(Boolean).join(' ');
  }
  const units = Number(amount) > 1 && /^cup$/i.test(String(unit).trim()) ? 'cups' : Number(amount) <= 1 && /^cups$/i.test(String(unit).trim()) ? 'cup' : unit;
  return [shown, units, lower].filter(Boolean).join(' ');
}
