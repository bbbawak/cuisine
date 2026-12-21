import {recipeReferences} from '../../shared/recipe-links';
import { displayQuantity } from '../../shared/quantity-display';
import { pantryReadiness,foodKey,parseQuantity } from '../../shared/pantry-match';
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
  return parseQuantity(value);
}

function tidy(value: number) {
  return String(Math.round(value * 10) / 10);
}

// What the plan needs that My Kitchen does not already hold, summed per name and unit and scaled to the household.
export function leftoverServings(plan: PlanDay[], source: PlanDay, defaultServings: number) {
  return plan.filter((day) => day.kind === 'leftovers' && day.cooksAfter === source.day && (day.meal || 'dinner') === (source.meal || 'dinner'))
    .reduce((total, day) => total + (Number(day.cookFor) || defaultServings), 0);
}

export function neededFoods(plan: PlanDay[], pantry: PantryItem[], scaleFor: (day: PlanDay) => number,assumeStaples=false) {
  const ingredients=plan.filter(day => !day.kind).flatMap(day=>(day.ingredients||[]).map(item=>{
    const base = Number(day.recipeServings) || 0;
    const factor = scaleFor(day);
    const extra = base ? leftoverServings(plan, day, Math.max(1, Math.round(base * factor))) / base : 0;
    const value=quantity(item.amount)*(factor + extra);return {...item,amount:Number.isFinite(value)?String(Number(value.toPrecision(8))):item.amount};}));
  const review=pantryReadiness({servings:1,ingredients},pantry,{assumeStaples});
  return [...review.missing,...review.unknown].map(line=>({name:line.name,unit:line.unit,amount:line.state==='missing'&&line.amount!==null?String(Number(line.amount.toPrecision(8))):line.required!==null?String(Number(line.required.toPrecision(8))):'Review quantity'}));
}

export const WHOLE = /^(pcs?|pieces?|cloves?|cans?|tins?|cubes?|bunch(es)?|heads?|eggs?|stalks?|sprigs?|)$/i;

// Half an onion can't be bought, so counted items round up to whole ones.
function label(item: PlanFood) {
  const amount = Number(item.amount);
  const shown = Number.isFinite(amount) && WHOLE.test(item.unit.trim()) ? String(Math.ceil(amount)) : Number.isFinite(amount) ? displayQuantity(amount, item.unit) : item.amount;
  return [shown, item.unit].filter(Boolean).join(' ');
}

// Keeps the plan's rows on the shopping list in step with the plan. Rows the person added, ticked off,
// or edited by hand are never removed or overwritten.
export async function previewPlanGroceries(plan: PlanDay[], scaleFor: (day: PlanDay) => number) {
  const [current, pantry, preferences] = await Promise.all([kitchen.shop(), kitchen.pantry(), kitchen.discoveryPrefs()]);
  return rebuildPlanGroceries(plan, current, pantry, scaleFor, preferences.assumeStaples);
}

export function rebuildPlanGroceries(plan: PlanDay[], current: ShopItem[], pantryItems: PantryItem[], scaleFor: (day: PlanDay) => number, assumeStaples = false) {
  const needed = neededFoods(plan, pantryItems, scaleFor,assumeStaples);
  const keyOf=(name:string,unit:string)=>`${foodKey(name)}|${unit}`;
  const refsFor=(name:string)=>recipeReferences(plan.filter(day=>!day.kind&&(day.ingredients||[]).some(food=>foodKey(food.name)===foodKey(name))).map(day=>({id:day.id,title:day.title})));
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
    if (need) next.push({ ...row, recipeRefs:refsFor(need.name), ingredientUnit:need.unit, amount: label(need), planned: label(need) });
  });
  const stamp = Date.now();
  needed.forEach((item, index) => {
    if (seen.has(keyOf(item.name,item.unit))||manualNames.has(foodKey(item.name))) return;
    added += 1;
    next.push({ id: `plan-${stamp}-${index}-${item.name}-${item.unit}`, name: item.name, amount: label(item), planned: label(item), done: false, ingredientUnit:item.unit, recipeRefs:refsFor(item.name), source: 'plan' });
  });
  return { items: next, added, needed: needed.length };
}

export async function syncPlanGroceries(plan: PlanDay[], scaleFor: (day: PlanDay) => number) {
  const result = await previewPlanGroceries(plan, scaleFor);
  await kitchen.saveShop(result.items);
  return result;
}

// Exact scaled amount for conversion. Callers apply displayQuantity once after unit conversion.
export function scaleExact(amount: string, factor: number) {
  const value = quantity(amount);
  return Number.isFinite(value) ? String(Number((value * factor).toPrecision(8))) : amount;
}

// Keep the same measured amount in the recipe and guided cooking (written units, display-rounded).
export function scaleAmount(amount: string, unit: string, factor: number) {
  const exact = scaleExact(amount, factor);
  const value = quantity(exact);
  return Number.isFinite(value) ? displayQuantity(value, unit) : exact;
}
