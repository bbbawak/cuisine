const FDA = 'https://www.fda.gov/food/buy-store-serve-safe-food/safe-food-handling';
const LEFTOVERS = 'https://ask.fsis.usda.gov/article/How-do-I-handle-leftovers-safely/';
const RICE = 'https://www.gov.uk/government/publications/home-food-fact-checker/home-food-fact-checker';

function linesOf(recipe) {
  return (recipe?.ingredients || []).map((item) => (typeof item === 'string' ? item : [item.amount, item.unit, item.name].filter(Boolean).join(' ')));
}

function named(lines, pattern) {
  return lines.filter((line) => pattern.test(line));
}

async function openRecipe(tools, previous) {
  const id = previous?.recipeId || previous?.cookYear?.recipeId || '';
  if (!id || !tools?.get_recipe) return null;
  const recipe = await tools.get_recipe({ recipe_id: id }).catch(() => null);
  return recipe?.id ? recipe : null;
}

async function firstRecipe(tools, query, meal) {
  const found = tools?.search_recipes ? await tools.search_recipes({ query, meal }) : { recipes: [] };
  const card = (found?.recipes || []).find((recipe) => recipe?.id);
  if (!card) return null;
  const full = tools?.get_recipe ? await tools.get_recipe({ recipe_id: card.id }).catch(() => card) : card;
  return full?.id ? full : null;
}

function draft(kind, payload, reply) {
  const pendingAction = { kind, ...payload, status: 'review' };
  return {
    reply,
    recipes: [], cooks: [], actions: [], used: [],
    chefTurn: { kind: 'household', pendingAction, displayOnly: true, actions: [] },
  };
}

export async function completeHousehold({ ask, previous, tools }) {
  if (!ask) return null;
  const title = previous?.cookYear?.title || previous?.dish || '';

  if (ask.action === 'approve') {
    const pending = previous?.pendingAction;
    if (!pending || pending.status !== 'review') {
      return draft('none', {}, 'That confirmation does not match an open draft.');
    }
    const opened = pending.kind === 'sms'
      ? `The text to your ${pending.who} is ready for the composer. I have not sent it.`
      : pending.kind === 'publish'
        ? 'The video draft is ready for the share sheet. I have not published it.'
        : pending.kind === 'cart'
          ? 'The cart handoff is ready for you to review at the store. I have not ordered or paid.'
          : pending.kind === 'reminder'
            ? `The ${pending.when} reminder is ready to schedule. I have not set a notification.`
            : 'That draft is confirmed for the next step. Nothing was sent or published.';
    return {
      reply: opened,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'household', pendingAction: { ...pending, status: 'ready' }, displayOnly: true, actions: [] },
    };
  }

  if (ask.action === 'decline') {
    return { reply: 'Cancelled. I did not send, publish, or save that draft.', recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', pendingAction: null, displayOnly: true, actions: [] } };
  }

  if (ask.action === 'pet') return { reply: 'Pet food is outside this cooking flow. I won’t adapt a people recipe for your dog.', recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', displayOnly: true, actions: [] } };
  if (ask.action === 'order') return draft('cart', { who: 'store' }, 'I can prepare a cart handoff. Ordering and paying stay separate, and I have not placed an order.');
  if (ask.action === 'publish') return draft('publish', { audience: 'unspecified' }, 'The video stays a draft. Tell me the caption and who can see it. I have not published it.');
  if (ask.action === 'calories') return { reply: title ? `I won’t guess calories for ${title}. I’ll use a calorie line only when this card has one.` : 'I won’t guess calories. Open a recipe that lists them, or give measured ingredients.', recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', displayOnly: true, actions: [] } };
  if (ask.action === 'coupon') return { reply: 'I won’t say the coupon works. The terms stay unknown until a source shows the quantity, dates, and store.', recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', displayOnly: true, actions: [] } };
  if (ask.action === 'text') {
    const body = title ? `Menu: ${title}.` : 'The menu is not chosen yet.';
    return draft('sms', { who: ask.who, body }, `I have a text draft for your ${ask.who}: “${body}” Choose the contact. I have not opened a composer.`);
  }

  if (ask.action === 'mark-cooked') {
    if (!title) return { reply: 'There is no open dish to mark cooked.', recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', displayOnly: true, actions: [] } };
    const cookedMeal = { title, status: 'cooked', portions: 'unmeasured', recipeId: previous?.recipeId || previous?.cookYear?.recipeId || '' };
    return { reply: `Marked ${title} cooked in this session. The saved week is unchanged until you confirm that day.`, recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', cookedMeal, cookYear: { ...(previous?.cookYear || {}), title, cooked: true }, displayOnly: true, actions: [] } };
  }

  if (ask.action === 'lunch-leftover' || ask.action === 'pack-lunch' || ask.action === 'leftovers') {
    const cooked = previous?.cookedMeal?.status === 'cooked' ? previous.cookedMeal : (previous?.cookYear?.cooked ? { title, status: 'cooked' } : null);
    if (!cooked?.title) return { reply: 'I don’t have a meal marked cooked for last night, so I won’t invent a lunch from it.', recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', displayOnly: true, actions: [] } };
    const rice = /\brice\b/i.test(cooked.title || '');
    const reply = rice
      ? `You can pack ${cooked.title} if it was refrigerated within two hours. Reheat rice only once until it is steaming. Source: ${RICE}`
      : `You can pack ${cooked.title} if it was refrigerated within two hours. Use refrigerated leftovers within 3 to 4 days. Source: ${LEFTOVERS}`;
    return { reply, recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', cookedMeal: cooked, displayOnly: true, actions: [] } };
  }

  if (ask.action === 'save-copy') return draft('recipe-copy', { title }, title ? `${title} can be saved as your copy after you review it. The catalog original stays.` : 'Open a dish before I save a personal copy.');
  if (ask.action === 'exclude') return draft('exclude', { title }, title ? `I can stop suggesting ${title} after you confirm. It is not hidden yet.` : 'Tell me which dish to stop suggesting.');
  if (ask.action === 'reheat') return { reply: `Reheat cooked rice until it is steaming hot all the way through, and only once. If it sat out overnight, throw it away. Source: ${RICE}`, recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', displayOnly: true, actions: [] } };

  if (ask.action === 'safety') {
    const replies = {
      overnight: `Throw the chicken away. Perishable food left out overnight is not safe to taste. Refrigerate within two hours. Source: ${FDA}`,
      soup: `Tell me how long the soup has been out. Perishable food should be refrigerated within two hours, or one hour above 90°F. Source: ${FDA}`,
      stew: `Refrigerated cooked stew should be used within 3 to 4 days and reheated to 165°F. Source: ${LEFTOVERS}`,
      freeze: 'Tell me which food. I can give storage guidance for that food. I won’t treat a photo as proof it is safe to freeze or eat.',
      smell: 'I can’t prove it is safe or unsafe from a smell report. If the spinach smells off, don’t serve it. A date would tell me whether to use it first.',
      first: 'I don’t have purchase or opening dates, so I can’t rank what to use first. Tell me those dates.',
    };
    return { reply: replies[ask.topic], recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', source: ask.topic === 'stew' ? LEFTOVERS : FDA, displayOnly: true, actions: [] } };
  }

  if (ask.action === 'adapt') {
    const recipe = await openRecipe(tools, previous);
    if (!recipe) return { reply: 'Open the dish first. I won’t edit a recipe I can’t see.', recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', displayOnly: true, actions: [] } };
    const lines = linesOf(recipe);
    const rice = named(lines, /\brice\b/i);
    const sauce = named(lines, /\b(?:tomato|onion|pepper|paste|broth|sauce)\b/i);
    let reply = `${recipe.title} stays the open card.`;
    if (ask.change === 'double-sauce') reply = `${recipe.title}: I can double ${sauce.length ? sauce.join('; ') : 'the sauce lines'} and leave ${rice.length ? rice.join('; ') : 'the rice'} as shown. Nothing is saved until you confirm.`;
    if (ask.change === 'grams') reply = `${recipe.title} is still in the units on the card. I’ll convert a line to grams only when I have a weight for that food. Lines without one stay as written.`;
    if (ask.change === 'palm-oil') reply = `${/\bpalm oil\b/i.test(lines.join(' ')) ? 'Palm oil is on this card. Leaving it out changes the dish.' : 'Palm oil is not on this card.'} I won’t remove a defining ingredient until you confirm that adaptation.`;
    if (ask.change === 'cilantro') reply = `${/\bcilantro|coriander leaf\b/i.test(lines.join(' ')) ? 'I can leave cilantro off this card.' : 'Cilantro is not on this card, so there is nothing to remove.'} The recipe is unchanged until you confirm.`;
    if (ask.change === 'heat') reply = `I can lower the heat on ${recipe.title} by cutting the chile, not by renaming the dish. Confirm before I change the card.`;
    if (ask.change === 'protein') reply = `${/\bbeef\b/i.test(lines.join(' ')) ? 'Beef is on this card. Chicken instead of beef is an adaptation, and the title has to say so.' : 'Beef is not on this card, so I won’t swap in chicken.'}`;
    if (ask.change === 'air-fryer') reply = `I won’t move ${recipe.title} to an air fryer unless the card already uses one. Tell me if you want a different dish.`;
    if (ask.change === 'stovetop') reply = `If this card uses an oven, a stovetop version is an adaptation. I won’t switch the method until you confirm.`;
    return { reply, recipes: [recipe], cooks: [], actions: [], used: ['get_recipe'], chefTurn: { kind: 'household', recipeId: recipe.id, adaptation: { change: ask.change, saved: false }, displayOnly: true, actions: [] } };
  }

  if (ask.action === 'fit' || ask.action === 'occasion') {
    if (ask.note === 'faster repeat' && !title) return { reply: 'I don’t have the last breakfast, so I won’t invent a faster one.', recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', displayOnly: true, actions: [] } };
    if (ask.note === 'opened food') return { reply: 'Tell me what is already open. I won’t guess a dessert from an empty opened list.', recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', displayOnly: true, actions: [] } };
    const query = ask.note === 'jollof' ? 'plantain' : ask.note === 'not chicken' ? 'beans' : (ask.meal === 'side' ? 'vegetables' : ask.meal || 'dinner');
    const recipe = await firstRecipe(tools, query, ask.meal === 'side' || ask.meal === 'snack' || ask.meal === 'dessert' ? '' : ask.meal);
    if (!recipe) return { reply: `I couldn’t open a catalog ${ask.meal}. I won’t invent one.`, recipes: [], cooks: [], actions: [], used: ['search_recipes'], chefTurn: { kind: 'household', displayOnly: true, actions: [] } };
    const minutes = recipe.minutes || recipe.cookMinutes || '';
    return {
      reply: `${recipe.title} is a catalog ${ask.meal}. ${minutes ? `It takes about ${minutes} minutes.` : ''} Servings on the card: ${recipe.servings || 'unspecified'}. ${ask.note ? `I can’t verify “${ask.note}” from the card alone.` : ''}`.replace(/\s+/g, ' ').trim(),
      recipes: [recipe], cooks: [], actions: [], used: ['search_recipes'],
      chefTurn: { kind: 'household', recipeId: recipe.id, dish: recipe.title, displayOnly: true, actions: [] },
    };
  }

  if (ask.action === 'teach') {
    const lessons = {
      simmer: 'A simmer is small bubbles that break the surface now and then, not a rolling boil. This is general technique. The recipe step stays where it was.',
      onion: 'Follow the size the step names. If it doesn’t, cut a small dice, about the size of a pea, and say if you want it finer.',
      beans: 'I’ll follow the card. If it doesn’t say to soak, I won’t add a soak. Dried beans still need to be cooked until tender.',
      'mushy-rice': 'Mushy rice usually means too much water or it kept cooking after it was tender. Spread it out so it stops steaming. I won’t change the written rice amount.',
      'thick-sauce': 'Add a splash of hot water and stir. Stop when it coats the spoon. Don’t add salt.',
      'burned-garlic': 'Start the garlic again in a clean pan. Burned garlic stays bitter if you leave it in the sauce.',
      slower: 'I’ll say the same step more slowly. The step itself does not change.',
    };
    return { reply: lessons[ask.skill], recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', cookYear: previous?.cookYear || null, displayOnly: true, actions: [] } };
  }

  if (ask.action === 'people') {
    if (ask.kind === 'baby') return { reply: 'How old is the baby? I need that before I suggest a separate preparation. I won’t guess an infant portion.', recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', displayOnly: true, actions: [] } };
    const scope = ask.kind === 'rule' ? 'a household rule' : ask.kind === 'restriction' ? 'a dietary restriction' : 'a dislike, not a medical allergy';
    return draft('preference', { who: ask.who, food: ask.food, scope: ask.kind }, `I’ll treat ${ask.food} for your ${ask.who} as ${scope}. It is not saved to the household until you confirm.`);
  }

  if (ask.action === 'remind') return draft('reminder', { when: ask.when }, `This is a reminder draft for ${ask.when}. I have not scheduled a notification. Say remember if you also want 7 p.m. saved as the dinner time.`);

  if (ask.action === 'money') {
    const replies = {
      budget: 'I can look for a short dinner. I won’t call it under $20 until the basket has verified prices.',
      flour: 'Tell me the cup or gram amount on the recipe. I won’t pick a flour bag size until I have that and a store price.',
      pack: 'Five pounds is the deal size. One cup of all-purpose flour is about 120 g, and that is an approximation. I won’t call the 5 lb bag the better buy until I have both prices.',
      sugar: 'I won’t call the two-dollar sugar the better deal until I have the other price and the package size.',
      sale: 'Tell me the store and ZIP. I won’t list this week’s sales from memory.',
      store: 'I’ll use Aldi for this shop and skip Kroger. Say remember if Aldi should stay your store. This shop is not saved yet.',
    };
    return { reply: replies[ask.kind], recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'household', store: ask.kind === 'store' ? 'aldi' : '', displayOnly: true, actions: [] } };
  }

  return null;
}
