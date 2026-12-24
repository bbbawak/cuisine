import {recipeReferences} from './recipe-links.js';
// One way to add foods to the grocery list, used by recipes, pantry gaps and anything else.
// A food already on the list gains the new amount instead of being skipped or listed twice.
import { foodKey, parseQuantity } from './pantry-match.js';

const ALIASES = { pcs: 'piece', pc: 'piece', pieces: 'piece', grams: 'g', gram: 'g', kilograms: 'kg', kilogram: 'kg', cups: 'cup', tablespoon: 'tbsp', tablespoons: 'tbsp', teaspoon: 'tsp', teaspoons: 'tsp', milliliters: 'ml', millilitres: 'ml', liters: 'l', litres: 'l', cloves: 'clove', cans: 'can', ounces: 'oz', pounds: 'lb' };
const UNITS = { '': ['count', 1], piece: ['count', 1], g: ['mass', 1], kg: ['mass', 1000], oz: ['mass', 28.349523125], lb: ['mass', 453.59237], ml: ['volume', 1], l: ['volume', 1000], tsp: ['volume', 4.92892159375], tbsp: ['volume', 14.78676478125], cup: ['volume', 236.5882365], clove: ['clove', 1], can: ['can', 1] };
const unitOf = (value) => { const key = String(value || '').trim().toLowerCase(); return Object.prototype.hasOwnProperty.call(ALIASES, key) ? ALIASES[key] : key; };
const tidy = (value) => String(Number(Number(value).toPrecision(6)));

// Parse a quantity once for editing, recipe gaps and retailer package math.
// Longest household fractions win over the integer alternative.
export function readQuantityPrefix(text) {
  const written = String(text || '').trim();
  const match = written.match(/^(\d+\s+\d+\/\d+|\d+\s*[¼½¾⅓⅔⅛⅜⅝⅞]|\d+\/\d+|\d+(?:[.,]\d+)?|[¼½¾⅓⅔⅛⅜⅝⅞])(?:\s+|(?=[A-Za-z])|$)(.*)$/);
  if (!match) return { amount: null, quantity: '', remainder: '', text: written };
  const amount = parseQuantity(match[1].replace(',', '.'));
  return { amount: Number.isFinite(amount) ? amount : null, quantity: match[1], remainder: match[2], text: written };
}

// "1 1/2 tbsp" -> { amount: 1.5, unit: 'tbsp' }. Anything else is kept as written text.
export function readAmount(text) {
  const parsed = readQuantityPrefix(text);
  return { amount: parsed.amount, unit: parsed.amount === null ? '' : unitOf(parsed.remainder), text: parsed.text };
}

// The edit boundary accepts positive finite amounts, including all fractions
// emitted by recipe display. Ambiguous or malformed numbers must not be saved.
export function groceryQuantityError(value) {
  const written = String(value || '').trim();
  if (!written) return 'Enter an amount, such as 2 piece or 500 g.';
  if (written.length > 80) return 'Keep the amount within 80 characters.';
  if (/^-|\s-\d/.test(written)) return 'An amount cannot be negative.';
  const parsed = readQuantityPrefix(written);
  if (parsed.amount === null || (parsed.remainder && !/^\p{L}/u.test(parsed.remainder))) {
    return 'Enter a valid amount, such as 1/2 cup or 500 g.';
  }
  return parsed.amount > 0 ? '' : 'An amount must be more than zero. Remove the item instead if you do not need it.';
}

function combine(row, addition) {
  const have = readAmount(row.amount);
  const left = UNITS[have.unit], right = UNITS[addition.unit];
  if (have.amount === null || addition.amount === null || !left || !right || left[0] !== right[0]) return null;
  const total = have.amount + (addition.amount * right[1]) / left[1];
  return `${tidy(total)} ${have.unit === '' ? '' : row.amount.trim().slice(row.amount.trim().search(/[a-z]/i))}`.trim();
}

// additions: [{ name, amount: number | null, unit, id }]. Returns the new list and what changed.
export function mergeGroceries(current, additions, options = {}) {
  const items = current.map((row) => ({ ...row }));
  const added = [], increased = [], unchanged = [];
  let referencesChanged=false;
  const attach=(row,refs)=>{if(!refs?.length)return;const joined=recipeReferences([...(row.recipeRefs||[]),...refs]);if(JSON.stringify(joined)!==JSON.stringify(row.recipeRefs||[])){row.recipeRefs=joined;referencesChanged=true;}};
  for (const raw of additions) {
    const name = String(raw?.name || '').trim();
    if (!name) continue;
    const addition = { name, amount: Number.isFinite(Number(raw.amount)) && Number(raw.amount) > 0 ? Number(raw.amount) : null, unit: unitOf(raw.unit) };
    if(options.ensure && addition.amount !== null && UNITS[addition.unit]) {
      const neededUnit=UNITS[addition.unit];
      const covered=items.filter(row=>!row.done&&foodKey(row.name)===foodKey(name)).reduce((sum,row)=>{
        const have=readAmount(row.amount),unit=UNITS[have.unit];
        return have.amount!==null&&unit&&unit[0]===neededUnit[0]?sum+have.amount*unit[1]/neededUnit[1]:sum;
      },0);
      addition.amount=Math.max(0,addition.amount-covered);
      if(addition.amount<1e-8){for(const row of items.filter(row=>!row.done&&foodKey(row.name)===foodKey(name)))attach(row,raw.recipeRefs);unchanged.push(name);continue;}
    }
    const label = addition.amount === null ? '' : `${tidy(addition.amount)} ${raw.unit || ''}`.trim();
    // Ticked-off rows were already bought and plan rows are kept in step by the plan itself.
    const open = items.filter((row) => !row.done && row.source !== 'plan' && foodKey(row.name) === foodKey(name));
    const merged = open.map((row) => ({ row, amount: combine(row, addition) })).find((item) => item.amount);
    if (merged) { merged.row.amount = merged.amount; attach(merged.row,raw.recipeRefs); increased.push(name); continue; }
    const existing=open.find(row=>String(row.amount||'').trim()===label);if(existing){attach(existing,raw.recipeRefs);unchanged.push(name);continue;}
    const requestedId=String(raw.id || `grocery:${foodKey(name)}:${Date.now()}:${items.length}`);
    const id=items.some(row=>row.id===requestedId)?`${requestedId}:${Date.now()}:${items.length}`:requestedId;
    const row={id,name,amount:label,done:false};attach(row,raw.recipeRefs);items.push(row);
    added.push(name);
  }
  return { items, added, increased, unchanged, referencesChanged };
}

/** Save the exact measured shortages as a reopenable list before reporting success. */
export async function saveMeasuredGroceryList({ recipe, review, save, now = new Date(), id }) {
  const title = `${recipe.title}${review.servings ? ` for ${review.servings}` : ''}`;
  const items = review.missing.filter(line => line.amount !== null && line.amount > 0)
    .map((line, index) => ({
      id: `${id}-${index}`,
      name: line.name,
      amount: [line.amount, line.unit].filter(Boolean).join(' '),
      done: false,
    }));
  if (!items.length) throw Error('There are no measured shortages to save.');
  const list = { id, title, savedAt: now.toISOString(), recipeId: recipe.id, ...(recipe.revision ? { recipeRevision: recipe.revision } : {}), ...(review.servings ? { servings: review.servings } : {}), items };
  await save(list);
  return list;
}
