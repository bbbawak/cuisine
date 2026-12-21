// Display units for amounts and oven temperatures. Presentation only: the written recipe and the pantry arithmetic are never changed.
//
// Rules:
// - Only a unit of the same kind converts: volume to volume, weight to weight. Cups never become grams here, because that needs
//   the food's density and a wrong guess would change the dish. Those amounts stay as written.
// - Counted things (eggs, cloves, pinches, cans) never change.
// - Teaspoons and tablespoons stay as they are in both systems; metric spoons are 5 and 15 ml.
// - Temperatures in the step text get the other scale added in brackets. The recipe's own number stays visible.

import { parseQuantity } from './pantry-match.js';
import { displayQuantity } from './quantity-display.js';

export const UNIT_SYSTEMS = ['written', 'metric', 'us'];

const ALIAS = {
  cups: 'cup', c: 'cup', tablespoon: 'tbsp', tablespoons: 'tbsp', tbsps: 'tbsp', tbs: 'tbsp', teaspoon: 'tsp', teaspoons: 'tsp', tsps: 'tsp',
  milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml', liter: 'l', liters: 'l', litre: 'l', litres: 'l',
  gram: 'g', grams: 'g', kilogram: 'kg', kilograms: 'kg', ounce: 'oz', ounces: 'oz', pound: 'lb', pounds: 'lb', lbs: 'lb',
  'fl oz': 'floz', 'fl. oz': 'floz', 'fluid ounce': 'floz', 'fluid ounces': 'floz',
};
const VOLUME_ML = { tsp: 4.92892, tbsp: 14.7868, cup: 236.588, ml: 1, l: 1000, floz: 29.5735 };
const MASS_G = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 };

const unitKey = (unit) => { const key = String(unit || '').trim().toLowerCase().replace(/\.$/, ''); return ALIAS[key] || key; };

function metricVolume(ml) {
  if (ml >= 1000) return { value: Math.round(ml / 10) / 100, unit: 'l' };
  return { value: ml < 100 ? Math.round(ml / 5) * 5 : Math.round(ml / 10) * 10, unit: 'ml' };
}
function metricMass(g) {
  if (g >= 1000) return { value: Math.round(g / 10) / 100, unit: 'kg' };
  return { value: g < 100 ? Math.max(5, Math.round(g / 5) * 5) : Math.round(g / 5) * 5, unit: 'g' };
}
function usVolume(ml) {
  if (ml < 14) return { value: ml / VOLUME_ML.tsp, unit: 'tsp' };
  if (ml < 59) return { value: ml / VOLUME_ML.tbsp, unit: 'tbsp' };
  return { value: ml / VOLUME_ML.cup, unit: 'cup' };
}
function usMass(g) {
  // Pounds in quarters when that is within 3% of the real weight (or the weight is large). Otherwise ounces, so 500 g is not shown as 1 lb.
  // amountLabel may still rewrite high ounce totals as "1 lb 2½ oz".
  if (g >= 454) {
    const quarters = Math.round((g / MASS_G.lb) * 4) / 4;
    if (g >= 1361 || Math.abs(quarters * MASS_G.lb - g) / g <= 0.03) return { value: quarters, unit: 'lb' };
  }
  const oz = g / MASS_G.oz;
  return { value: oz >= 3 ? Math.round(oz * 2) / 2 : Math.round(oz * 4) / 4, unit: 'oz' };
}

// -> { amount: string, unit: string, converted: boolean }. `amount` is what to print.
export function convertForDisplay(amount, unit, system) {
  const same = { amount: String(amount ?? ''), unit: String(unit || ''), converted: false };
  if (system !== 'metric' && system !== 'us') return same;
  const key = unitKey(unit);
  const value = typeof amount === 'number' ? amount : parseQuantity(amount);
  if (!Number.isFinite(value) || value <= 0) return same;
  const volume = VOLUME_ML[key];
  const mass = MASS_G[key];
  let out = null;
  if (volume) {
    const ml = value * volume;
    if (system === 'metric') {
      if (key === 'tsp' || key === 'tbsp' || key === 'ml' || key === 'l') return same;
      out = metricVolume(ml);
    } else if (key === 'ml' || key === 'l') out = usVolume(ml);
  } else if (mass) {
    const g = value * mass;
    if (system === 'metric') { if (key === 'g' || key === 'kg') return same; out = metricMass(g); }
    else if (key === 'g' || key === 'kg') out = usMass(g);
  }
  if (!out) return same;
  const shown = displayQuantity(out.value, out.unit);
  // Never turn a real ingredient amount into zero or a substantially different measure.
  // Prefer a decimal in the target system where the practical rounding grid is too coarse.
  const scale = VOLUME_ML[out.unit] || MASS_G[out.unit];
  const original = value * (volume || mass);
  const estimate = parseQuantity(shown) * scale;
  if (!Number.isFinite(estimate) || Math.abs(estimate - original) / original > 0.10) {
    const precise = Number((original / scale).toPrecision(4));
    return { amount: String(precise), unit: out.unit, converted: true };
  }
  return { amount: shown, unit: out.unit, converted: true };
}

const nearest = (value, step) => Math.round(value / step) * step;
const toC = (f) => nearest((f - 32) * 5 / 9, 5);
const toF = (c) => nearest(c * 9 / 5 + 32, c >= 150 ? 25 : 5);

// "Bake at 180°C." with `us` -> "Bake at 180°C (350°F)." Slash or paren pairs already showing both scales stay as written.
export function addOtherTemperature(text, system) {
  const source = String(text ?? '');
  if (system !== 'metric' && system !== 'us') return source;
  // Skip when this reading is already paired: "63°C / 145°F", "63°C (145°F)", or the trailing half of either.
  const pattern = /(\d{2,3})\s*°\s*([CF])\b(?!\s*[(\/]\s*\d{2,3}\s*°)/gi;
  return source.replace(pattern, (whole, number, scale, offset) => {
    const degrees = Number(number);
    const upper = scale.toUpperCase();
    const near = source.slice(Math.max(0, offset - 20), offset);
    if (/\)\s*$/.test(near)) return whole;
    if (/\d{2,3}\s*°\s*[CF]\s*[(\/]\s*$/i.test(near)) return whole;
    if (upper === 'F' && system === 'metric') return `${toC(degrees)}°C (${degrees}°F)`;
    if (upper === 'C' && system === 'us') return `${degrees}°C (${toF(degrees)}°F)`;
    return whole;
  });
}

// "about ¼ cup" with `metric` -> "about ¼ cup (60 ml)"; "250 ml" with `us` -> "250 ml (1 cup)". The written amount stays, the other
// system is added in brackets. Same-kind only, like convertForDisplay. A range ("2 to 3 cups") is left alone rather than half converted.
const AMOUNT = /(\d+\s\d\/\d|\d+\/\d|\d+[¼½¾⅓⅔⅛]|[¼½¾⅓⅔⅛]|\d+(?:\.\d+)?|\.\d+)\s?(cups?|fl\.? oz|fluid ounces?|oz|ounces?|lbs?|pounds?|ml|millilit(?:er|re)s?|lit(?:er|re)s?|g|grams?|kg|kilograms?)\b(?!\s*\()/gi;
export function addOtherAmounts(text, system) {
  const source = String(text ?? '');
  if (system !== 'metric' && system !== 'us') return source;
  return source.replace(AMOUNT, (whole, amount, unit, offset) => {
    if (/(?:\d|[¼½¾⅓⅔⅛])\s*(?:-|–|to|or)\s*$/i.test(source.slice(Math.max(0, offset - 8), offset))) return whole;
    if (/^\s*(?:-|–|to|or)\s*(?:\d|[¼½¾⅓⅔⅛])/i.test(source.slice(offset + whole.length, offset + whole.length + 6))) return whole;
    const converted = convertForDisplay(amount, unit.toLowerCase().replace(/\.$/, ''), system);
    if (!converted.converted) return whole;
    // Already inside brackets: "(about ¼ cup / 60 ml)" instead of brackets within brackets.
    const before = source.slice(0, offset);
    const inside = (before.match(/\(/g) || []).length > (before.match(/\)/g) || []).length;
    return inside ? `${whole} / ${converted.amount} ${converted.unit}` : `${whole} (${converted.amount} ${converted.unit})`;
  });
}

// Countries that mostly cook in US customary units. Used only to pre-select a unit system the cook has not chosen.
const US_UNITS = /^(united states|usa|us|u\.s\.|america|liberia|myanmar)$/i;
export function defaultUnitSystem(country) {
  const text = String(country || '').trim();
  if (!text) return 'written';
  return US_UNITS.test(text) ? 'us' : 'metric';
}
