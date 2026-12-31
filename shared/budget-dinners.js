import { baseAmount, foodKey, sameFood } from './pantry-match.js';
import { mealShoppingList } from './meal-basket.js';
import { purchaseCost } from './grocery-package-cost.js';

const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const N = '(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';
const number = (word) => Number(word) || NUMBERS[String(word || '').toLowerCase()] || 0;
const find = (text, pattern) => number(text.match(new RegExp(pattern))?.[1]);
export const BUDGET_DEFAULT_SERVINGS = 4;

/**
 * "I have $65, groceries for three dinners" or "Feed eight people for under $150": cook at home within an amount.
 * Saving tips, monthly budgets, restaurants, price checks and named products are other requests.
 * @param {string} message
 * @returns {{ budget: number, count: number, servings: number, assumedServings: boolean, zip: string } | null}
 */
export function budgetDinnerIntent(message) {
  const text = String(message || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();
  const money = text.match(/\$\s*(\d{1,4}(?:\.\d{1,2})?)\b/) || text.match(/\b(\d{1,4}) (?:dollars|bucks)\b/);
  const budget = money ? Number(money[1]) : 0;
  if (!money || !(budget >= 5 && budget <= 2000)) return null;
  if (/\b(?:save|saving|monthly|a month|this month|per month|restaurants?|takeout|take out|delivery|reserve|reservation|book|coupons?|how much|what (?:does|do|is|are)|price of|gift|catering)\b/.test(text)) return null;
  const rest = text.replace(money[0], ' ');
  const count = find(rest, `\\b${N} (?:(?:different|easy|cheap|family|healthy|quick) )*(?:dinners|meals|suppers)\\b`);
  if (!count && !/\b(?:dinners?|suppers?|feed|meals?|cook for|groceries for)\b/.test(rest)) return null;
  const adults = find(rest, `\\b${N} adults?\\b`);
  const kids = find(rest, `\\b${N} (?:kids?|child(?:ren)?)\\b`);
  const people = adults + kids
    || find(rest, `\\b${N} (?:people|persons|guests|of us|servings)\\b`)
    || find(rest, `\\bfamily of ${N}\\b`)
    || find(rest, `\\b(?:feed|(?:dinners?|meals?|cook|groceries) for) ${N}\\b(?! (?:\\w+ )?(?:dinners|meals|suppers))`);
  if (count > 7 || people > 24) return null;
  return {
    budget, count: count || 1, servings: people || BUDGET_DEFAULT_SERVINGS, assumedServings: !people,
    zip: rest.match(/\b(\d{5})\b/)?.[1] || '',
  };
}

const AT_HOME = /^(?:(?:sea |kosher )?salt|(?:ground |black |ground black )?pepper|water)$/i;
const CLOVES_PER_HEAD = 10;

// The amount to buy, in a unit a package label uses. Rounded down: 907.2 g must still fit a 2 lb pack.
function neededAmount(base) {
  if (!base || !(base.value > 0)) return '';
  if (base.family === 'mass') return `${Math.max(1, Math.floor(base.value))} g`;
  if (base.family === 'volume') return `${Math.max(1, Math.floor(base.value))} ml`;
  if (base.family === 'clove') return `${Math.ceil(base.value / CLOVES_PER_HEAD)} ct`;
  return `${Math.ceil(base.value)} ct`;
}

/** One list for several recipes: the same food is bought once, for the total amount. */
export function mergeDinnerNeeds(recipes, servings) {
  const needs = [];
  for (const recipe of recipes) {
    for (const item of mealShoppingList(recipe, { servings })?.buy || []) {
      if (AT_HOME.test(item.name)) continue;
      const base = item.amount ? baseAmount(item.amount, item.unit, item.name) : null;
      const found = needs.find((row) => (foodKey(row.name) === foodKey(item.name) || sameFood(row.name, item.name))
        && (row.base?.family || '') === (base?.family || ''));
      if (found) {
        if (found.base && base) found.base = { ...found.base, value: found.base.value + base.value };
        if (!found.recipes.includes(recipe.title)) found.recipes.push(recipe.title);
      } else needs.push({ name: item.name, base, recipes: [recipe.title] });
    }
  }
  return needs.map((row) => ({ name: row.name, recipes: row.recipes, needed: neededAmount(row.base) }));
}

const cents = (value) => Math.round(value * 100) / 100;

/** Cost of a list. A line whose package count is unknown counts one package and says so. */
export function priceDinnerNeeds(needs, quotes) {
  const lines = [];
  const unpriced = [];
  for (const need of needs) {
    const quote = quotes.get(need.name);
    const each = Number(quote?.regular || quote?.amount);
    if (!quote || !(each > 0)) { unpriced.push(need.name); continue; }
    // Counted for this set of dinners, not for every dinner that was considered.
    const purchase = need.needed ? purchaseCost(need.needed, quote.size, each) : null;
    const counted = Number(purchase?.packages) > 0;
    const packages = counted ? purchase.packages : 1;
    lines.push({
      need: need.name, needed: need.needed, product: quote.product, size: quote.size || '', packages, counted, each,
      total: cents(each * packages), ...(quote.url ? { url: quote.url } : {}), ...(quote.upc ? { upc: quote.upc } : {}),
    });
  }
  return { lines, unpriced, subtotal: cents(lines.reduce((sum, line) => sum + line.total, 0)) };
}

function combinations(items, size) {
  if (size === 0) return [[]];
  return items.flatMap((item, index) => combinations(items.slice(index + 1), size - 1).map((rest) => [item, ...rest]));
}

/** Inside the budget when a set is, with the fewest unpriced foods, then the most varied. Under budget, cheapest is not better: the order given decides. */
export function chooseBudgetDinners({ recipes, count, servings, budget, quotes }) {
  return combinations(recipes.slice(0, 9), count).map((set) => {
    const priced = priceDinnerNeeds(mergeDinnerNeeds(set, servings), quotes);
    return { recipes: set, ...priced, over: priced.subtotal > budget, cuisines: new Set(set.map((recipe) => recipe.cuisine || recipe.country || '')).size };
  }).sort((a, b) => Number(a.over) - Number(b.over) || (a.over && b.over ? a.subtotal - b.subtotal : 0)
    || a.unpriced.length - b.unpriced.length || b.cuisines - a.cuisines)[0] || null;
}

const money = (value) => `$${Number(value).toFixed(2)}`;
const joined = (names) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** What Chloe says. "Inside your budget" needs a price and a package count for every food; otherwise she says what is missing. */
export function budgetDinnerSpeech(plan) {
  if (!plan?.lines?.length) return 'I couldn’t get store prices for those dinners just now, so I won’t guess a total. Nothing was saved or ordered.';
  const guessed = plan.lines.filter((line) => !line.counted).length;
  const parts = [`For ${plan.servings} people: ${joined(plan.recipes.map((recipe) => recipe.title))}.`];
  const total = `${money(plan.subtotal)} at ${plan.store}`;
  const more = plan.unpriced.length - 5;
  if (plan.subtotal > plan.budget) parts.push(`The groceries I could price come to ${total}, which is over your ${money(plan.budget)}. That was the closest set I found.`);
  else if (plan.unpriced.length) parts.push(`The groceries I could price come to ${total}. I couldn’t price ${joined(plan.unpriced.slice(0, 5))}${more > 0 ? `, plus ${more} more` : ''}, so I can’t promise the whole shop is under ${money(plan.budget)}.`);
  else if (guessed) parts.push(`Groceries look like about ${total}, against your ${money(plan.budget)}.`);
  else parts.push(`Groceries come to ${total}, inside your ${money(plan.budget)}.`);
  if (guessed) parts.push(`I counted one package for ${guessed} ${guessed === 1 ? 'item' : 'items'} whose size I couldn’t match to the recipe, so check those.`);
  parts.push('That is before tax, and assumes you have salt, pepper and water. Nothing is ordered. Save this list?');
  return parts.join(' ');
}

/** The plan as an ordinary grocery list, for the cook to review and save. */
export function budgetGroceryItems(plan) {
  return [
    ...(plan?.lines || []).map((line) => ({ name: line.need, amount: line.counted ? `${line.packages} x ${line.size}` : '1 package', done: false })),
    ...(plan?.unpriced || []).map((name) => ({ name, amount: '', done: false })),
  ];
}

const amounts = (value) => [...String(value || '').matchAll(/\$\s?(\d[\d,]*(?:\.\d{1,2})?)/g)].map((match) => Number(match[1].replace(/,/g, '')));

/**
 * The model has no store prices, so a dollar amount it writes is a guess unless the cook said it.
 * Sentences and lines that carry one are dropped, and the reply says how to get real prices.
 */
export function withoutInventedPrices(reply, spokenByCook = '') {
  const text = String(reply || '');
  const allowed = new Set(amounts(spokenByCook));
  for (const match of String(spokenByCook || '').matchAll(/\b(\d{1,4}) (?:dollars|bucks)\b/gi)) allowed.add(Number(match[1]));
  const invented = (part) => amounts(part).some((amount) => !allowed.has(amount));
  if (!invented(text)) return text;
  const heading = /^\W*(?:budget(?:ing)?|(?:estimated? )?(?:costs?|prices?|total)|total estimate|cost breakdown)\W*$/i;
  // "This leaves plenty of room in your budget" has nothing behind it once the guessed prices are gone.
  const unbacked = (part) => invented(part) || /\b(?:leaves?|(?:well )?(?:within|under|inside)|fits?)\b.*\b(?:budget|room)\b/i.test(part);
  const kept = text.split('\n')
    .map((line) => unbacked(line) ? line.split(/(?<=[.!?])\s+(?=[A-Z])/).filter((sentence) => !unbacked(sentence)).join(' ') : line)
    .filter((line) => !heading.test(line) || !line.trim())
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return `${kept}${kept ? '\n\n' : ''}I don’t have store prices for this yet. Tell me your budget, how many dinners and your ZIP code, and I’ll check real shelf prices.`;
}
