import { krogerClientToken, krogerLocationsNear, krogerProductQuote } from './kroger-checkout.js';
import { chooseBudgetDinners, mergeDinnerNeeds, budgetDinnerSpeech } from '../shared/budget-dinners.js';

const fail = (status, message) => Object.assign(new Error(message), { status });
const MAX_LOOKUPS = 60;

/** Prices real recipes at the first Kroger near the ZIP. Reads only: no cart, no order, no saved list. */
export async function planBudgetDinners({ zip, count, servings, budget, recipes, clientId, clientSecret, fetcher = fetch, concurrency = 6 }) {
  if (!/^\d{5}$/.test(String(zip || ''))) throw fail(400, 'Enter a five-digit ZIP code.');
  if (!Number.isInteger(count) || count < 1 || count > 7 || !Number.isInteger(servings) || servings < 1 || servings > 24 || !(budget >= 5 && budget <= 2000)) {
    throw fail(400, 'Choose 1 to 7 dinners, 1 to 24 people and a budget from $5 to $2,000.');
  }
  if (!clientId || !clientSecret) throw fail(503, 'Kroger prices are not connected here, so I can’t check a budget.');
  const pool = recipes.filter((recipe) => recipe?.ingredients?.length && recipe.steps?.length && recipe.quality?.status !== 'blocked').slice(0, 9);
  if (pool.length < count) throw fail(422, 'I couldn’t find enough written dinners that fit your kitchen settings.');
  const token = await krogerClientToken({ clientId, clientSecret, fetcher });
  const store = (await krogerLocationsNear(zip, token, fetcher))[0];
  if (!store) throw fail(404, `Kroger lists no store near ${zip}. Try another ZIP code.`);
  // Each food is looked up once. Package counts are worked out for the chosen dinners.
  const byName = new Map(pool.flatMap((recipe) => mergeDinnerNeeds([recipe], servings)).map((need) => [need.name, need]));
  const queue = [...byName.values()].slice(0, MAX_LOOKUPS);
  const quotes = new Map();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    for (let need = queue.shift(); need; need = queue.shift()) {
      const quote = await krogerProductQuote(need.name, store.id, token, fetcher, need.needed).catch(() => null);
      if (quote) quotes.set(need.name, quote);
    }
  }));
  const best = chooseBudgetDinners({ recipes: pool, count, servings, budget, quotes });
  const plan = {
    zip, count, servings, budget, store: store.label, checkedAt: new Date().toISOString(),
    recipes: best.recipes.map(({ id, title, cuisine, minutes, image }) => ({ id, title, cuisine, minutes, image })),
    lines: best.lines, unpriced: best.unpriced, subtotal: best.subtotal,
  };
  return { ...plan, speech: budgetDinnerSpeech(plan) };
}
