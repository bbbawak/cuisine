import { pantryReadiness,foodKey } from '../../shared/pantry-match';
import { PlanDay, PlanFood } from '@/lib/chefApi';
import { kitchen, ShopItem, PantryItem } from '@/lib/kitchen';

export const STAPLES = new Set(['salt', 'water', 'oil', 'vegetable oil', 'olive oil', 'cooking oil', 'black pepper']);

function stem(word: string) {
  if (word.endsWith('oes') && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('s') && word.length > 3) return word.slice(0, -1);
  return word;
}

function words(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((word) => word.length > 2);
}

export function inKitchen(name: string, pantry: string[]) {
  const wanted = words(name).map(stem);
  if (!wanted.length) return false;
  return pantry.some((food) => {
    const have = words(food).map(stem);
    return wanted.every((word) => have.includes(word)) || have.every((word) => wanted.includes(word));
  });
}

// "2", "1.5", "1/2" and "1 1/2" scale; anything else ("a pinch") is kept as written.
export function quantity(value: string) {
  const text = String(value || '').trim();
  const mixed = text.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = text.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
}

function tidy(value: number) {
  return String(Math.round(value * 10) / 10);
}

// What the plan needs that My Kitchen does not already hold, summed per name and unit and scaled to the household.
export function neededFoods(plan: PlanDay[], pantry: PantryItem[], scaleFor: (day: PlanDay) => number,assumeStaples=false) {
  const ingredients=plan.flatMap(day=>(day.ingredients||[]).map(item=>{const value=quantity(item.amount)*scaleFor(day);return {...item,amount:Number.isFinite(value)?String(Number(value.toPrecision(8))):item.amount};}));
  const review=pantryReadiness({servings:1,ingredients},pantry,{assumeStaples});
  return [...review.missing,...review.unknown].map(line=>({name:line.name,unit:line.unit,amount:line.state==='missing'&&line.amount!==null?String(Number(line.amount.toPrecision(8))):line.required!==null?String(Number(line.required.toPrecision(8))):'Review quantity'}));
}

export const WHOLE = /^(pcs?|pieces?|cloves?|cans?|tins?|cubes?|bunch(es)?|heads?|eggs?|stalks?|sprigs?|)$/i;

// Half an onion can't be bought, so counted items round up to whole ones.
function label(item: PlanFood) {
  const amount = Number(item.amount);
  const shown = Number.isFinite(amount) && WHOLE.test(item.unit.trim()) ? String(Math.ceil(amount)) : item.amount;
  return [shown, item.unit].filter(Boolean).join(' ');
}

// Keeps the plan's rows on the shopping list in step with the plan. Rows the person added, ticked off,
// or edited by hand are never removed or overwritten.
export async function syncPlanGroceries(plan: PlanDay[], scaleFor: (day: PlanDay) => number) {
  const [current, pantryItems,preferences] = await Promise.all([kitchen.shop(), kitchen.pantry(),kitchen.discoveryPrefs()]);
  const needed = neededFoods(plan, pantryItems, scaleFor,preferences.assumeStaples);
  const keyOf=(name:string,unit:string)=>`${foodKey(name)}|${unit}`;
  const wanted = new Map(needed.map(item=>[keyOf(item.name,item.unit),item]));
  const manualNames=new Set(current.filter(row=>row.source!=='plan'||row.done||row.amount!==row.planned).map(row=>foodKey(row.name)));
  const inferredUnit=(row:ShopItem)=>row.ingredientUnit||String(row.planned||row.amount).trim().split(/\s+/).pop()?.replace(/^[\d./]+/,'')||'';
  const next: ShopItem[] = [];
  const seen = new Set<string>();
  let added = 0;
  current.forEach((row) => {
    let key = keyOf(row.name,inferredUnit(row));
    if(!wanted.has(key)&&!row.ingredientUnit){const options=needed.filter(item=>foodKey(item.name)===foodKey(row.name));if(options.length===1)key=keyOf(options[0].name,options[0].unit);}
    const need = wanted.get(key);
    const untouched = row.source === 'plan' && !row.done && row.amount === row.planned;
    if (need) seen.add(key);
    if (!untouched) {
      next.push(row);
      return;
    }
    if (need) next.push({ ...row, ingredientUnit:need.unit, amount: label(need), planned: label(need) });
  });
  const stamp = Date.now();
  needed.forEach((item, index) => {
    if (seen.has(keyOf(item.name,item.unit))||manualNames.has(foodKey(item.name))) return;
    added += 1;
    next.push({ id: `plan-${stamp}-${index}-${item.name}-${item.unit}`, name: item.name, amount: label(item), planned: label(item), done: false, ingredientUnit:item.unit, source: 'plan' });
  });
  await kitchen.saveShop(next);
  return { items: next, added, needed: needed.length };
}

const FRACTIONS: [number, string][] = [[0.25, '¼'], [0.33, '⅓'], [0.5, '½'], [0.67, '⅔'], [0.75, '¾']];

// Scales one written amount for a different number of servings. Counted items stay whole,
// small kitchen measures read as fractions, and text such as "a pinch" is left as written.
export function scaleAmount(amount: string, unit: string, factor: number) {
  const value = quantity(amount);
  if (!Number.isFinite(value) || factor === 1) return amount;
  const next = value * factor;
  // A third of an onion or more is worth another whole one.
  if (WHOLE.test(String(unit || '').trim())) return String(Math.max(1, Math.round(next + 0.2)));
  const whole = Math.floor(next);
  const part = next - whole;
  const near = FRACTIONS.find(([fraction]) => Math.abs(part - fraction) < 0.06);
  if (/^(cups?|tbsp|tsp|tablespoons?|teaspoons?)$/i.test(String(unit || '').trim()) && near) return `${whole || ''}${near[1]}`;
  if (part < 0.06) return String(whole);
  return String(Math.round(next * 10) / 10);
}
