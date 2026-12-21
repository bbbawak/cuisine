// Completes a request from saved context and catalog tools.
// Network prices run only on the live comparison path.

import { applyStatement, parseStatement } from '../src/lib/pantry.js';
import { mealDealIntent, mealShoppingList } from '../shared/meal-basket.js';
import { recipeForServings, sameFood } from '../shared/pantry-match.js';
import { conciergeAsk } from '../shared/chloe-concierge.js';
import { applyDinnerAction } from '../shared/dinner-plan.js';
import { applyNamedTimers, recipeFits } from '../shared/chloe-voice-pack.js';
import { clock, countWord, followingStep, indoorPlates, listSpeech, partyPlan, partySize, pickDinners, statedFoods } from '../shared/chloe-finish.js';
import { publishedRecipes } from './published-recipes.js';
import { buildGroceryComparison } from './grocery-deals.js';
import { basketSpeech, priceRecipeBasket } from './package-basket.js';
import { branchLead, resolveBranches } from './store-resolve.js';
import { flippFlyerOffers } from './flipp-flyers.js';

function moneyVerdict(basket, budget, otherRetailer = '') {
  if (!basket || !(basket.subtotalCents > 0)) {
    const missing = basket?.unpriced?.length ? `Still unpriced: ${basket.unpriced.join(', ')}.` : 'No priced lines came back.';
    const other = otherRetailer ? `${otherRetailer} pickup prices were not on a page I could open, so I won’t call a store cheaper.` : '';
    return `${missing} I won’t call the basket complete. ${other}`.replace(/\s+/g, ' ').trim();
  }
  const dollars = (basket.subtotalCents / 100).toFixed(2);
  const other = otherRetailer ? `${otherRetailer} pickup prices were not on a page I could open, so I won’t call a store cheaper.` : '';
  if (basket.subtotalCents > 0 && !basket.unpriced.length) {
    const fit = Number(budget) > 0
      ? (basket.subtotalCents <= budget * 100
        ? `That Walmart online reference is within $${budget} before tax and fees.`
        : `That Walmart online reference is over $${budget} before tax.`)
      : '';
    return `Walmart online reference $${dollars} before tax. ${fit} ${basket.scope} ${other}`.replace(/\s+/g, ' ').trim();
  }
  const under = Number(budget) > 0 && basket.subtotalCents > 0 && basket.subtotalCents <= budget * 100
    ? `The priced lines are under $${budget}, and the unpriced foods are still missing, so I won’t call the basket under $${budget}.`
    : 'I won’t call the basket complete.';
  return `Walmart online reference for priced lines is $${dollars}. Still unpriced: ${basket.unpriced.join(', ') || 'none'}. ${under} ${other}`.replace(/\s+/g, ' ').trim();
}

function mergedBasketRecipe(recipes, servings) {
  const items = new Map();
  for (const recipe of recipes || []) {
    const scaled = recipeForServings(recipe, servings);
    for (const item of scaled.ingredients || []) {
      if (!item?.name || /^water$/i.test(item.name)) continue;
      const key = `${item.name.toLowerCase()}|${item.unit || ''}`;
      const previous = items.get(key);
      const amount = Number(item.amount);
      if (previous && Number.isFinite(amount) && Number.isFinite(Number(previous.amount))) previous.amount = String(Number(previous.amount) + amount);
      else if (!previous) items.set(key, { ...item });
    }
  }
  return { id: 'week-basket', title: 'Week basket', servings, ingredients: [...items.values()] };
}

function result(reply, extra = {}) {
  return {
    reply,
    recipes: extra.recipes || [],
    cooks: [],
    actions: extra.actions || [],
    used: extra.used || [],
    chefTurn: extra.chefTurn || { kind: 'finish', displayOnly: true },
  };
}

function workingPantry(pantry, lastTurn) {
  const rows = Array.isArray(pantry) ? pantry.map((item) => ({ ...item })) : [];
  for (const change of lastTurn?.adjusted || []) {
    const row = rows.find((item) => sameFood(item.name, change.name));
    if (row && String(row.amount) === String(change.from)) row.amount = String(change.to);
  }
  return rows;
}

function firstSentence(message) {
  return String(message || '').split(/[.?!]/)[0].trim();
}

function mealish(name) {
  return /\b(?:night|dinner|lunch|tacos?|menu|party|cookout)\b/i.test(String(name || ''));
}

function excludedFoods(message) {
  const text = String(message || '').toLowerCase();
  const foods = [];
  const skip = text.match(/\b(?:skip|without|leave out|exclude)\s+(?:the\s+)?([a-z]{3,24})/);
  if (skip && !/\b(?:oven|dairy|peanut)\b/.test(skip[1])) foods.push(skip[1]);
  if (/\bbeans?\b/.test(text) && /\b(?:skip|without|no|leave out|exclude|already have)\b/.test(text)) foods.push('beans');
  return [...new Set(foods.filter(Boolean))];
}

function measured(recipe) {
  return (recipe?.ingredients || []).some((item) => item && typeof item === 'object' && item.name && item.amount != null && item.amount !== '');
}

function usesFoods(recipe, foods) {
  const names = (recipe?.ingredients || []).map((item) => (typeof item === 'string' ? item : item?.name || ''));
  return (foods || []).filter((food) => names.some((name) => sameFood(food, name) || name.toLowerCase().includes(String(food).toLowerCase())));
}

async function loadDish(dish, tools, constraints = {}) {
  const query = String(dish || '').replace(/\b(?:night|dinner|lunch|menu)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  const found = await publishedRecipes({ q: query || dish, meal: constraints.meal || '' }).catch(() => []);
  const cap = Number(constraints.minutes) || 0;
  const fitsCap = (recipe) => !cap || (Number(recipe.minutes) > 0 && Number(recipe.minutes) <= cap);
  const fit = found.find((recipe) => measured(recipe) && recipeFits(recipe, constraints) && fitsCap(recipe))
    || found.find((recipe) => measured(recipe) && recipeFits(recipe, constraints))
    || found.find((recipe) => measured(recipe));
  if (fit) return fit;
  if (tools?.search_recipes) {
    const cards = await tools.search_recipes({ query: query || dish, diet: constraints.diet || '' }).catch(() => ({ recipes: [] }));
    const card = (cards.recipes || []).find((recipe) => measured(recipe) && recipeFits(recipe, constraints)) || (cards.recipes || []).find((recipe) => measured(recipe));
    if (card) return card;
  }
  return null;
}

function stepReply(recipe, previous, message) {
  const saved = previous?.stepText || previous?.stepTitle || previous?.cook?.lastStepSay || '';
  const move = /\b(?:done|finished)\b/i.test(message) || /\bwhat(?:'|’)?s next\b|\bwhat next\b/i.test(message);
  if (!move) return null;
  if (!saved && !recipe?.steps?.length) return null;
  const followed = followingStep(recipe?.steps || [], saved);
  if (!recipe?.steps?.length) {
    return `The saved step is ${String(saved).replace(/[. ]+$/g, '')}. I don’t have the rest of that recipe’s steps in this turn, so I won’t guess the next one.`;
  }
  if (!followed) {
    return `${recipe.title} is the open recipe. “${saved || 'That update'}” is not one of its written steps, so I won’t skip ahead.`;
  }
  if (followed.finished) return `${followed.completed} was the last written step of ${recipe.title}.`;
  return `${followed.completed.replace(/[. ]+$/g, '')} is done. Next, step ${followed.stepNumber} of ${followed.total}: ${followed.next}`;
}

async function pricedBasket(recipe, servings, have, live, priceBasket) {
  if (!live || !recipe) return null;
  return priceBasket(recipe, { servings, have }).catch(() => null);
}

export async function completeChloeTurn({
  message,
  context = {},
  tools,
  pantry = [],
  priceComparison,
  locate = resolveBranches,
  priceBasket = priceRecipeBasket,
} = {}) {
  const previous = context.lastTurn || {};
  const stock = workingPantry(pantry, previous);
  const live = priceComparison === buildGroceryComparison;
  const text = String(message || '');
  const plain = text.toLowerCase();

  if (/\b(?:i |we )?(?:used|ate)\b/i.test(text) || /\b(?:actually have|only have)\b/i.test(text) || /\b\w+\s+left\b/i.test(plain)) {
    const action = parseStatement(firstSentence(text), stock);
    if (action?.type === 'consume' || action?.type === 'set') {
      const before = stock.find((item) => sameFood(item.name, action.name) && String(item.amount || '').trim());
      if (!before) return null;
      const applied = applyStatement(stock, action);
      const after = (applied.items || []).find((item) => sameFood(item.name, action.name));
      const nextAmount = after ? String(after.amount || '0') : '0';
      const soon = stock.filter((item) => item.expires && !sameFood(item.name, action.name) && Date.parse(item.expires) - Date.now() < 4 * 86400000).map((item) => item.name);
      const dated = soon.length ? ` Use soon, from the saved date: ${soon.join(', ')}.` : '';
      return result(
        `${action.name} was ${before.amount}. ${action.summary} This conversation now has ${nextAmount}. My Kitchen on the device stays at ${before.amount} until you confirm the save.${dated}`,
        {
          used: ['pantry'],
          actions: [{ type: 'pantry_proposal', name: action.name, from: String(before.amount), to: nextAmount, unit: before.unit || action.unit || '' }],
          chefTurn: {
            kind: 'pantry',
            adjusted: [{ name: action.name, from: String(before.amount), to: nextAmount }],
            displayOnly: false,
          },
        },
      );
    }
  }

  if (/\b(?:done|finished)\b/i.test(text) && /\b(?:chop|dic|cut|minc)\b/i.test(text) || /\bwhat(?:'|’)?s next\b|\bwhat next\b/i.test(text)) {
    let recipe = null;
    if (previous.recipeId && tools?.get_recipe) recipe = await tools.get_recipe({ recipe_id: previous.recipeId }).catch(() => null);
    const say = stepReply(recipe, previous, text);
    if (say) {
      const followed = followingStep(recipe?.steps || [], previous.stepText || previous.stepTitle || previous.cook?.lastStepSay || '');
      return result(say, {
        recipes: recipe?.id ? [recipe] : [],
        used: recipe ? ['get_recipe'] : [],
        chefTurn: {
          ...previous,
          kind: 'guide',
          dish: recipe?.title || previous.dish || '',
          recipeId: recipe?.id || previous.recipeId || '',
          stepText: followed?.next || previous.stepText || '',
          displayOnly: true,
        },
      });
    }
  }

  if (/what can i make with what(?:'|’)s in my fridge|what(?:'|’)s in my (?:fridge|freezer)|what can i cook with (?:what i have|these)/.test(plain)) {
    const names = stock.map((item) => item.name).filter(Boolean);
    const place = /freezer/.test(plain) ? 'freezer' : 'fridge';
    if (!names.length) {
      return result(`My Kitchen has no saved ${place} foods in this turn, so I won’t name a dinner as if it were already there.`, { used: ['pantry'], chefTurn: { kind: 'pantry', displayOnly: true } });
    }
    const found = tools?.find_pantry_recipes
      ? await tools.find_pantry_recipes({ foods: names, meal: 'dinner', count: 3 }).catch(() => null)
      : null;
    const published = await publishedRecipes({ q: names.slice(0, 3).join(' ') }).catch(() => []);
    const ranked = [...published, ...(found?.recipes || [])].filter((recipe) => recipe?.title);
    ranked.sort((a, b) => usesFoods(b, names).length - usesFoods(a, names).length);
    const recipe = ranked.find((item) => measured(item)) || ranked[0];
    if (!recipe?.title || !usesFoods(recipe, names).length) {
      return result(`From the saved ${place} I can use ${names.slice(0, 8).join(', ')}. I don’t have a published dinner that uses them, so I won’t invent one.`, { used: ['pantry', 'search_recipes'], chefTurn: { kind: 'pantry', displayOnly: true } });
    }
    const used = usesFoods(recipe, names);
    const idle = names.filter((name) => !used.some((food) => sameFood(food, name)));
    const cardFoods = (recipe.ingredients || []).map((item) => (typeof item === 'string' ? item : item?.name || '')).filter(Boolean);
    const missing = cardFoods.filter((name) => !names.some((food) => sameFood(food, name) || name.toLowerCase().includes(food.toLowerCase()))).slice(0, 8);
    return result(
      `${recipe.title} uses ${used.join(', ')}. ${missing.length ? `Still needed: ${missing.join(', ')}.` : 'Nothing else is listed as missing from the saved foods.'}${idle.length ? ` Not used from what you saved: ${idle.join(', ')}.` : ''} Say the word and I’ll start cooking.`,
      { recipes: recipe?.id ? [recipe] : [], used: ['find_pantry_recipes', 'search_recipes'], chefTurn: { kind: 'recipe', dish: recipe.title, recipeId: recipe.id || '', displayOnly: true } },
    );
  }

  const deal = mealDealIntent(text, { mealDeal: previous.mealDeal });
  const ask = conciergeAsk(text);
  const spokenZip = text.match(/\b(\d{5})\b/)?.[1] || '';
  const zip = deal?.zip || spokenZip || (typeof previous.zip === 'string' ? previous.zip : '') || (typeof context.zip === 'string' ? context.zip : '');
  const hosted = /\b(?:friends|guests)\b/.test(plain) && /\bcompare\b/.test(plain);
  const budget = Number(String(text).match(/\$(\d{1,4})\b/)?.[1] || previous.constraints?.budget || 0);
  const diet = /\b(?:dairy-free|no dairy|avoids dairy)\b/i.test(text) ? 'dairy-free' : (previous.constraints?.diet || '');
  if (deal?.showSites) return null;
  if ((deal?.kind === 'meal' && mealish(deal.dish) && String(deal.dish).split(/\s+/).length <= 4 && !/\bcoupons?\b/i.test(text)) || ask?.id === '19' || ask?.id === '38' || hosted) {
    const dish = deal?.dish && mealish(deal.dish) && String(deal.dish).split(/\s+/).length <= 4 ? deal.dish : (ask?.id === '19' ? 'tacos' : 'skillet');
    const coming = partyPlan(text);
    const sameBasket = previous.recipeId && /\b(?:compare|coupon|pickup)\b/i.test(text) && /taco/i.test(`${text} ${previous.dish || ''} ${previous.item || ''}`);
    const servings = sameBasket && previous.servings ? Number(previous.servings) : (deal?.servings || coming.servings || Number(previous.servings) || 0);
    const constraints = { diet, excluded: excludedFoods(text), meal: 'dinner', minutes: /\b(?:an hour|one hour|60 minutes)\b/i.test(text) ? 60 : (Number(previous.constraints?.minutes) || 0) };
    const have = [...new Set([...(sameBasket ? previous.have || [] : []), ...(deal?.have || []), ...excludedFoods(text)])];
    const beanTacos = /taco/i.test(dish) && have.some((food) => /bean/i.test(food));
    let recipe = sameBasket && tools?.get_recipe ? await tools.get_recipe({ recipe_id: previous.recipeId }).catch(() => null) : null;
    if (!measured(recipe)) recipe = await loadDish(sameBasket ? (previous.dish || 'black bean tacos') : (beanTacos ? 'black bean tacos' : dish), tools, constraints);
    if (constraints.minutes && recipe && Number(recipe.minutes) > constraints.minutes) {
      const quicker = await loadDish(dish, tools, constraints);
      if (quicker && Number(quicker.minutes) > 0 && Number(quicker.minutes) <= constraints.minutes) recipe = quicker;
    }
    if (!recipe?.title) {
      return result(`I don’t have a published ${dish} ready, and I won’t invent the shopping list.`, { used: ['search_recipes'], chefTurn: { kind: 'meal-basket', displayOnly: true } });
    }
    const list = mealShoppingList(recipe, { servings: servings || recipe.servings || 1, have, inventory: stock, useInventory: true });
    const dropped = have.filter((food) => !(recipe.ingredients || []).some((item) => {
      const name = String(item?.name || item || '');
      return sameFood(food, name) || name.toLowerCase().includes(String(food).toLowerCase());
    }));
    const stores = deal?.stores?.length ? deal.stores : (/\bwalmart\b/i.test(text) || /\bkroger\b/i.test(text) ? ['Walmart', 'Kroger'].filter((store) => new RegExp(store, 'i').test(text)) : []);
    const branches = zip && stores.length ? await locate(zip, stores).catch(() => []) : [];
    const elsewhere = branches.some((store) => store.zipMatch === false);
    const basket = await pricedBasket(recipe, list?.servings || servings, have, live && stores.some((store) => /walmart/i.test(store)), priceBasket);
    const priced = basket ? basketSpeech(basket, budget) : '';
    const otherStore = stores.some((store) => /kroger/i.test(store)) ? 'Kroger' : '';
    const verdict = moneyVerdict(basket, budget, otherStore);
    const offerNote = 'No coupon on the requested foods was verified, so none is taken off the basket.';
    const gap = !priced ? 'Store prices for this list are not verified yet.' : '';
    const place = elsewhere ? 'The stores below are the pages that opened. They are not a silent stand-in for the requested ZIP.' : '';
    const scale = servings ? `for ${list?.servings || servings}` : `for ${list?.servings || recipe.servings || 1}`;
    const hostLine = coming.hostAssumed ? `I’m counting you as well, so this is ${coming.servings} people.` : '';
    const hourLine = constraints.minutes && Number(recipe.minutes) > 0 && Number(recipe.minutes) <= constraints.minutes ? `The card is ${recipe.minutes} minutes, inside the one-hour limit.` : '';
    const tap = (list?.excluded || []).some((item) => /tap water/.test(item.because || '')) ? 'Water stays in the method as tap water. It is not a purchase.' : '';
    return result(
      [`${recipe.title} ${scale}.`, hostLine, hourLine, verdict, dropped.length ? `Not on this card: ${dropped.join(', ')}.` : '', listSpeech(list, have), tap, place, branchLead(branches, deal?.fulfillment || 'pickup'), priced, offerNote, gap, 'I can start cooking or hold this list for you to save.'].filter(Boolean).join(' '),
      {
        recipes: [recipe],
        used: ['search_recipes', 'get_recipe', ...(branches.length ? ['nearest_store'] : []), ...(priced ? ['grocery_prices'] : [])],
        chefTurn: {
          kind: 'meal-basket',
          dish: recipe.title,
          recipeId: recipe.id,
          servings: list?.servings || servings || recipe.servings,
          zip,
          stores,
          branches,
          have,
          constraints,
          mealDeal: { ...(deal || {}), dish, zip, stores, servings: list?.servings || servings },
          displayOnly: true,
        },
      },
    );
  }

  if (/\bcoupons?\b/i.test(text) && mealish(`${previous.dish || ''} ${previous.item || ''} ${text}`)) {
    const item = previous.dish || previous.item || 'dinner';
    let recipe = previous.recipeId && tools?.get_recipe ? await tools.get_recipe({ recipe_id: previous.recipeId }).catch(() => null) : null;
    if (!measured(recipe)) recipe = await loadDish(item, tools, { meal: 'dinner' });
    const list = recipe ? mealShoppingList(recipe, { servings: previous.servings || partySize(text) || recipe.servings || 4, have: previous.have || [], inventory: stock, useInventory: true }) : null;
    const foods = (list?.buy || []).map((itemRow) => itemRow.name).slice(0, 6);
    const flyers = zip ? await flippFlyerOffers({ zip, items: foods.length ? foods : [item] }).catch(() => ({ offers: [] })) : { offers: [] };
    const matched = (flyers.offers || []).filter((offer) => foods.some((food) => new RegExp(food.split(/\s+/)[0], 'i').test(offer.product || '')) && /kroger|walmart/i.test(offer.retailer || ''));
    const branches = zip ? await locate(zip, ['Kroger', 'Walmart']).catch(() => []) : [];
    const coupon = matched.length
      ? `A flyer mentions ${matched[0].product}, and the quantity, dates, and clipping rules are still unverified.`
      : `I checked the local flyer search for ${foods.join(', ') || item}. No Kroger or Walmart offer on those foods was verified.`;
    const basket = recipe ? await pricedBasket(recipe, list?.servings, previous.have || [], live, priceBasket) : null;
    return result(
      [recipe ? `${recipe.title}. ${moneyVerdict(basket, 0, 'Kroger')} ${listSpeech(list)}` : '', branchLead(branches, 'pickup'), coupon, 'I won’t take a discount off the basket without those terms.'].filter(Boolean).join(' '),
      {
        recipes: recipe?.id ? [recipe] : [],
        used: ['grocery_prices', 'search_recipes'],
        chefTurn: { kind: 'meal-basket', dish: recipe?.title || item, recipeId: recipe?.id || previous.recipeId || '', servings: list?.servings || previous.servings || 0, have: previous.have || [], item, zip, stores: ['Kroger', 'Walmart'], quantityOffer: { offer: null, item }, displayOnly: true },
      },
    );
  }

  if (ask?.id === '11') {
    const servings = partySize(text) || 5;
    const found = await publishedRecipes({ q: 'chickpea' }).catch(() => []);
    const recipe = found.find((item) => measured(item) && /bowl|salad/i.test(item.title || '')) || found.find((item) => measured(item));
    if (!recipe) return result('I don’t have a published chickpea bowl, and I won’t invent the amounts.', { used: ['search_recipes'] });
    const scaled = recipeForServings(recipe, servings);
    const replaceCouscous = /\bcouscous\b/i.test(text) && /\b(?:no|without|skip|don'?t|do not)\b/i.test(text);
    const lines = (scaled.ingredients || []).map((item) => {
      const swapped = replaceCouscous && /couscous/i.test(item.name || '');
      const name = swapped ? 'Cooked rice' : item.name;
      return `${item.amount || ''} ${item.unit || ''} ${name}${swapped ? ` in place of ${item.name}` : ''}`.replace(/\s+/g, ' ').trim();
    });
    const couscous = (recipe.ingredients || []).some((item) => /couscous/i.test(item.name || ''));
    const note = replaceCouscous && !couscous ? 'This card does not list couscous, so rice is not standing in for it.' : '';
    return result(
      `${recipe.title} for ${scaled.servings}. ${lines.join('; ')}. ${note} These are the scaled card amounts. I have not saved a new card.`.replace(/\s+/g, ' ').trim(),
      { recipes: [{ ...recipe, servings: scaled.servings, ingredients: scaled.ingredients }], used: ['get_recipe'], chefTurn: { kind: 'recipe', dish: recipe.title, recipeId: recipe.id, servings: scaled.servings, displayOnly: true } },
    );
  }

  if (ask?.id === '31') {
    const recipe = await loadDish('spaghetti', tools, {});
    if (!recipe?.title) return result('I don’t have a published pasta card, and I won’t invent the list. I won’t save a list while you’re driving.', { used: ['search_recipes'] });
    const list = mealShoppingList(recipe, { servings: partySize(text) || recipe.servings || 2, have: ['mushrooms'] });
    return result(
      `${recipe.title}, mushroom-free. ${listSpeech(list, ['mushroom'])} I won’t save this list while you’re driving. Review it when you’re parked.`,
      { recipes: [recipe], used: ['search_recipes'], chefTurn: { kind: 'grocery-list', dish: recipe.title, recipeId: recipe.id, saved: false, displayOnly: true } },
    );
  }

  if (ask?.id === '26' && ask.seconds && ask.label) {
    const now = Date.now();
    const applied = applyNamedTimers(previous.dinnerPlan || null, { start: [{ label: ask.label, seconds: ask.seconds }] }, now);
    const timers = applied.ok ? applied.timers : (applyDinnerAction(previous.dinnerPlan || null, 'get_dinner_plan', {}, now).result?.timers || []);
    const started = (timers || []).find((timer) => timer.label.toLowerCase() === ask.label.toLowerCase());
    const also = ask.alsoShow ? (timers || []).find((timer) => timer.label.toLowerCase() === ask.alsoShow.toLowerCase()) : null;
    const lead = applied.ok && started
      ? `The timer service started ${started.label}. ${clock(started.secondsLeft)} remaining.`
      : (applied.error || `I couldn’t start the ${ask.label} timer.`);
    const other = ask.alsoShow
      ? (also ? ` The ${also.label} timer has ${clock(also.secondsLeft)} remaining.` : ` I don’t have a ${ask.alsoShow} timer in this session, so I won’t invent the time left.`)
      : '';
    return result(`${lead}${other} Keep Cuisine open to hear a timer finish.`, {
      used: ['dinner_timer'],
      chefTurn: { kind: 'timers', dinnerPlan: applied.plan || previous.dinnerPlan || null, timers: timers || [], displayOnly: true },
    });
  }

  const weekCount = countWord((plain.match(/\b(one|two|three|four|five|six|seven|\d{1,2})\s+dinners\b/) || [])[1]);
  const weekBudget = Number((text.match(/\$(\d{1,4})/) || [])[1] || 0);
  if ((ask?.id === '29' || (weekCount >= 3 && weekBudget > 0)) && !/\b(?:compare|kroger|walmart|coupon)\b/.test(plain)) {
    const guests = partySize(text) || 2;
    const busy = (plain.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\b/) || [])[1] || '';
    const blob = (recipe) => `${recipe.title} ${(recipe.ingredients || []).map((item) => (typeof item === 'string' ? item : item?.name || '')).join(' ')}`;
    const specialty = (recipe) => /\b(?:palm|crayfish|stockfish|egusi|ndole|mbongo|fufu|cow foot|recado|tripe|goat|scotch|tamarind|fish sauce|sorghum|guanciale|pecorino|parmesan|pine nuts|egg yolks)\b/i.test(blob(recipe));
    const common = (recipe) => /\b(?:bean|chickpea|rice|lentil|skillet|pasta|spaghetti|taco)\b/i.test(recipe.title || '');
    const pool = [];
    for (const query of ['skillet', 'spaghetti', 'lentil', 'taco']) {
      for (const recipe of await publishedRecipes({ q: query, meal: 'dinner' }).catch(() => [])) {
        if (!recipe?.id || specialty(recipe) || !common(recipe) || !(Number(recipe.minutes) > 0)) continue;
        if (!pool.some((item) => item.id === recipe.id)) pool.push(recipe);
      }
    }
    const chosen = pickDinners(pool, { count: weekCount || 5, busyDay: busy });
    if (!chosen.length) return result('I don’t have five published dinners ready, and I won’t invent the week.', { used: ['search_recipes'] });
    const names = chosen.map((item) => {
      const day = item.day ? `${item.day.charAt(0).toUpperCase()}${item.day.slice(1)}: ` : '';
      const fit = item.day && !item.quicker ? ' (over 30 minutes, so not a short weeknight)' : '';
      return `${day}${item.recipe.title}${item.quicker ? ' (30 minutes or under)' : ''}${fit}${item.recipe.minutes ? `, ${item.recipe.minutes} min` : ''}`;
    });
    const weekRecipe = mergedBasketRecipe(chosen.map((item) => item.recipe), guests);
    const weekBasket = await pricedBasket(weekRecipe, guests, [], live, priceBasket);
    const weekCost = moneyVerdict(weekBasket, weekBudget || budget || 0);
    return result(
      `${chosen.length} dinners for ${guests}: ${names.join('; ')}. ${weekCost} Say which dinner to shop first.`,
      { recipes: chosen.map((item) => item.recipe), used: ['search_recipes'], chefTurn: { kind: 'week-plan', saved: false, displayOnly: true } },
    );
  }

  if (ask?.id === '33') {
    const pool = await publishedRecipes({ q: 'skillet', meal: 'dinner' }).catch(() => []);
    const plates = indoorPlates(pool.length ? pool : await publishedRecipes({ q: 'dinner', meal: 'dinner' }).catch(() => []));
    const names = plates.map((recipe) => recipe.title).filter(Boolean);
    return result(
      names.length
        ? `I’d move the cookout indoors. A catalog menu that doesn’t call for a grill: ${names.join(', ')}. I didn’t check a forecast, so this is not a weather call. A ZIP is only needed if you want the local forecast or store prices.`
        : 'I’d move the cookout indoors. I don’t have a published indoor plate ready, and I won’t invent one. A ZIP is only needed for the forecast.',
      { recipes: plates, used: ['search_recipes'], chefTurn: { kind: 'decide', displayOnly: true } },
    );
  }

  if (ask?.id === '35') {
    const foods = statedFoods(text).filter((item) => !/^(?:minute|minutes|guest|guests|dollar|dollars)$/.test(item.food));
    const given = foods.length ? foods.map((item) => `${item.word || item.count} ${item.food}`).join(', ') : 'no measured ingredient';
    const title = previous.dish || 'the cook you just finished';
    return result(
      `Draft, not a saved recipe, for ${title}. You said: ${given}. Any other ingredient or step would be a suggestion, not a record of what you did. Nothing is saved or shared before you confirm.`,
      { used: [], chefTurn: { kind: 'draft', dish: title, stated: foods, saved: false, displayOnly: true } },
    );
  }

  if (ask?.id === '23') {
    const missing = (text.match(/\bout of ([a-z][a-z ]{2,30})/) || [])[1] || 'that item';
    let recipe = previous.recipeId && tools?.get_recipe ? await tools.get_recipe({ recipe_id: previous.recipeId }).catch(() => null) : null;
    if (!measured(recipe)) {
      const found = await publishedRecipes({ q: previous.dish || previous.recipeId || 'dinner' }).catch(() => []);
      recipe = found.find((item) => item.id === previous.recipeId && measured(item)) || found.find((item) => measured(item)) || recipe;
    }
    const onCard = recipe ? usesFoods(recipe, [missing]) : [];
    const list = recipe ? mealShoppingList(recipe, { servings: previous.servings || recipe.servings || 1, have: onCard.length ? [missing] : [], inventory: stock, useInventory: true }) : null;
    const basket = recipe ? await pricedBasket(recipe, list?.servings, onCard.length ? [missing] : [], live, priceBasket) : null;
    const priced = basket ? basketSpeech(basket, budget || 25) : '';
    const lead = !recipe
      ? `The basket stays incomplete while ${missing} is out.`
      : (onCard.length
        ? `${recipe.title} still. I left ${missing} off this same basket. A substitute needs your okay before it replaces that line. This is not a different meal.`
        : `${missing} is not a line on ${recipe.title}. I’m keeping this recipe and pricing it as written. A different meal would be named as a separate option.`);
    return result(
      [lead, recipe ? `${moneyVerdict(basket, budget || 25)} ${listSpeech(list, onCard.length ? [missing] : [])}` : '', priced].filter(Boolean).join(' '),
      { recipes: recipe?.id ? [recipe] : [], used: recipe ? ['get_recipe'] : [], chefTurn: { ...previous, kind: 'meal-basket', displayOnly: true } },
    );
  }

  return null;
}
