// Presentation only: never use rounded text for stock arithmetic. Exact amounts stay in the data;
// every screen (recipe, cooking, pantry, plan, groceries) shows them through this one formatter.
const FRACTIONS = [[0.125, '⅛'], [0.25, '¼'], [0.375, '⅜'], [0.5, '½'], [0.625, '⅝'], [0.75, '¾'], [0.875, '⅞'], [1 / 3, '⅓'], [2 / 3, '⅔']];
const COUNTED = /^(pcs?|pieces?|whole|cloves?|eggs?|cans?|tins?|bunch(es)?|heads?|stalks?|sprigs?|slices?|leaves|leaf|fillets?|breasts?|thighs?|drumsticks?|links?|sheets?|bulbs?|knobs?|pinch(es)?|handfuls?)$/i;
const SPOONS = /^(tsp|teaspoons?|tbsp|tablespoons?|cups?|c)$/i;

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

// "1 onion", "4½ tomatoes", "2½ red peppers", "¼ cup stock": counted food reads as the food, never "1 pcs Onion".
export function amountLabel(amount, unit, name) {
  const shown = displayQuantity(amount, unit);
  const food = String(name || '').trim();
  const lower = food && !/[A-Z].*[A-Z]/.test(food.slice(1)) ? food.toLowerCase() : food;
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
