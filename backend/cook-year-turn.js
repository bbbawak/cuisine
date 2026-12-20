import { recipeForServings } from '../shared/pantry-match.js';

function fold(text) {
  return String(text || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function blob(recipe) {
  const foods = (recipe?.ingredients || []).map((item) => (typeof item === 'string' ? item : item?.name || '')).join(' ');
  return fold(`${recipe?.title || ''} ${recipe?.variant || ''} ${recipe?.description || ''} ${foods}`);
}

function hasWord(recipe, word) {
  const text = blob(recipe);
  if (word === 'plantain') return /\bplantains?\b/.test(text);
  if (word === 'groundnut' || word === 'peanut') return /\b(?:groundnuts?|peanuts?)\b/.test(text);
  return new RegExp(`\\b${word}s?\\b`).test(text);
}

function namedDish(dish) {
  return fold(dish).match(/\b(ndole|egusi|eru|koki|jollof|mbongo|poulet|thieboudienne)\b/)?.[1] || '';
}

async function findRecipes(tools, query, servings) {
  const found = tools?.search_recipes ? await tools.search_recipes({ query }) : { recipes: [] };
  const cards = [];
  for (const card of found?.recipes || []) {
    const full = tools?.get_recipe ? await tools.get_recipe({ recipe_id: card.id, servings }).catch(() => card) : card;
    if (full?.id && !full.error) cards.push(full);
  }
  return cards;
}

const FOOD_WORDS = new Set(['fish', 'plantain', 'plantains', 'groundnut', 'groundnuts', 'peanut', 'peanuts', 'shrimp', 'beef', 'rice', 'spinach', 'cabbage', 'ndole', 'egusi', 'eru', 'jollof']);

function pickCard(cards, wants) {
  const tokens = [...new Set((wants || []).filter((word) => FOOD_WORDS.has(word)))];
  return [...cards].sort((a, b) => {
    const score = (recipe) => tokens.reduce((total, token) => {
      const key = token === 'plantains' ? 'plantain' : token === 'groundnuts' ? 'groundnut' : token === 'peanuts' ? 'peanut' : token;
      const exact = new RegExp(`\\b${token}\\b`).test(blob(recipe)) ? 3 : 0;
      return total + (hasWord(recipe, key) ? 1 : 0) + exact;
    }, 0);
    return score(b) - score(a);
  })[0] || null;
}

function tidyAmount(line) {
  const words = String(line).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  for (let size = Math.min(6, Math.floor(words.length / 2)); size >= 1; size -= 1) {
    const tailWords = words.slice(-size);
    if (!/^[A-Z]/.test(tailWords[0])) continue;
    const tail = tailWords.join(' ').toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const head = words.slice(0, -size).join(' ');
    if (new RegExp(`\\b${tail}s?\\b`, 'i').test(head)) return head.trim();
  }
  return words.join(' ');
}

function amountLine(recipe) {
  return (recipe?.ingredients || []).slice(0, 6).map((item) => (
    typeof item === 'string' ? tidyAmount(item) : [item.amount, item.unit, item.name].filter(Boolean).join(' ')
  )).filter(Boolean).join(', ');
}

function scaleCard(recipe, servings) {
  if (!servings || Number(recipe?.servings) === Number(servings)) return recipe;
  const objects = (recipe?.ingredients || []).every((item) => item && typeof item === 'object');
  return objects ? recipeForServings(recipe, servings) : { ...recipe, servings };
}

function clockSpeech(recipe, year) {
  const scaled = scaleCard(recipe, year.servings);
  const asked = year.wants || [];
  const askedWords = asked.map((word) => (word === 'plantains' ? 'plantain' : word === 'groundnuts' ? 'groundnut' : word === 'peanuts' ? 'peanut' : word));
  const missing = ['fish', 'plantain', 'shrimp', 'beef'].filter((word) => askedWords.includes(word) && !hasWord(recipe, word));
  const present = ['plantain', 'shrimp', 'beef', 'fish', 'groundnut'].filter((word) => hasWord(recipe, word) && (askedWords.includes(word) || word === 'shrimp' || word === 'beef'));
  const gear = year.equipment?.length ? year.equipment.join(' and ') : 'the equipment you named';
  const conflict = (year.equipment || []).some((item) => /one burner/.test(item))
    ? 'One burner cannot simmer the stew and fry at the same time.'
    : 'The dishes share the equipment you named, so only one pan uses a busy burner.';
  const gap = missing.length ? `${missing.join(' and ')} ${missing.length === 1 ? 'is' : 'are'} not on this card, so I will not rename the recipe to include ${missing.length === 1 ? 'it' : 'them'}.` : '';
  return {
    recipe: scaled,
    reply: `${scaled.title} is the catalog card, scaled to ${scaled.servings}. ${present.length ? `This card includes ${present.join(', ')}.` : ''} ${gap} ${conflict} Start the longest pot first. Dinner is ${year.readyAt}. Amounts: ${amountLine(scaled)}.`.replace(/\s+/g, ' ').trim(),
    cookYear: {
      action: 'clock',
      recipeId: scaled.id,
      title: scaled.title,
      servings: scaled.servings,
      readyAt: year.readyAt,
      equipment: year.equipment,
      step: (scaled.steps || [])[0] || '',
      onCard: present,
      missing,
    },
  };
}

export async function completeCookYear({ year, previous, tools }) {
  const prior = previous?.cookYear || null;
  if (!year) return null;

  if (year.action === 'late-ask' && prior) {
    return {
      reply: `Dinner is still ${prior.readyAt || 'on the plan'}. Which dish is late, and which one is ready? I won’t move the others until you say.`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: prior, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'clock' && year.askDishes) {
    return {
      reply: `Dinner is ${year.readyAt || 'the time you named'}. Tell me the dishes and how many burners or ovens you have. I won’t build a timeline from an unnamed meal.`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { action: 'clock', readyAt: year.readyAt, askDishes: true }, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'late' && prior) {
    return {
      reply: `Leave the ${year.ready} off the heat. Give the burner to the ${year.late} until it is cooked through. That is the first move. The rest of ${prior.title || 'the meal'} stays on the same plan.`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { ...prior, holding: year.ready, focus: year.late }, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'recover') {
    const first = year.pans.includes('rice still hard')
      ? 'Add a small splash of hot water to the rice, cover it, and keep the heat low. Do not stir.'
      : 'Taste the sauce before you add anything.';
    const salty = year.pans.includes('sauce too salty')
      ? ' For the salty sauce, stir in a handful of the unsalted rice once that rice is tender. Do not add salt.'
      : '';
    const clock = year.minutes ? ` You have ${year.minutes} minutes, so the rice goes first.` : '';
    return {
      reply: `${first}${clock}${salty} I’ll keep the rest of the steps behind that.`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { action: 'recover', pans: year.pans, minutes: year.minutes }, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'clock' || year.action === 'regional') {
    const named = namedDish(year.dish) || (year.wants || []).find((word) => ['ndole', 'egusi', 'eru', 'koki', 'jollof', 'mbongo', 'poulet'].includes(word)) || '';
    const cards = await findRecipes(tools, named || year.dish || 'dinner', year.servings);
    const family = named ? cards.filter((card) => fold(card.title).includes(named)) : cards;
    const recipe = pickCard(family, year.wants);
    if (!recipe) {
      return {
        reply: `I couldn’t open a catalog card for ${year.dish || 'that meal'}. I won’t invent the recipe or the amounts.`,
        recipes: [], cooks: [], actions: [], used: ['search_recipes'],
        chefTurn: { kind: 'cook-year', cookYear: { action: year.action, dish: year.dish }, displayOnly: true, actions: [] },
      };
    }
    if (year.action === 'regional') {
      const names = cards.map((card) => card.title).filter(Boolean);
      const defining = (recipe.ingredients || []).slice(0, 3).map((item) => item.name || item).join(', ');
      return {
        reply: `${recipe.title} is the version I can open. ${defining} define this card. ${names.length > 1 ? `The other catalog title is ${names.find((name) => name !== recipe.title)}.` : ''} A swap that drops one of those foods is an adaptation, and the title would have to say so.`,
        recipes: [recipe], cooks: [], actions: [], used: ['search_recipes'],
        chefTurn: { kind: 'cook-year', cookYear: { action: 'regional', recipeId: recipe.id, title: recipe.title }, displayOnly: true, actions: [] },
      };
    }
    const built = clockSpeech(recipe, year);
    return {
      reply: built.reply,
      recipes: [built.recipe], cooks: [], actions: [], used: ['search_recipes'],
      chefTurn: { kind: 'cook-year', recipeId: built.recipe.id, servings: built.recipe.servings, cookYear: built.cookYear, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'carryover') {
    return {
      reply: `I’ll plan meals that finish the ${year.foods.join(', ')} by ${year.day}. A portion already promised to another meal stays there. Anything else missing goes on one list. Is the cooked rice still in the refrigerator?`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { action: 'carryover', foods: year.foods, day: year.day, saved: false }, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'mixed') {
    return {
      reply: `One base pot with no ${year.allergy}. The ${year.vegetarian} vegetarian plates finish in a separate pan so they never share a spoon with the other pot. That is ${year.people} plates. Keep the ${year.allergy} off the shared board.`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { action: 'mixed', people: year.people, vegetarian: year.vegetarian, allergy: year.allergy }, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'family') {
    return {
      reply: 'Tell me the method in her words. I’ll mark any amount she does not measure as an estimate. The family can revise it after you cook it, and this first telling stays as the original.',
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { action: 'family', saved: false, estimates: true }, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'resume') {
    const step = prior?.step || previous?.step || '';
    const expired = year.timer ? `The ${year.timer} timer is the one that finished.` : 'No named timer is waiting.';
    return {
      reply: step
        ? `${expired} You were on this step: ${step} Tell me what the pan looks like before I move you on.`
        : `${expired} I don’t have an open step to return to, so I won’t guess one.`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { ...(prior || {}), action: 'resume', timer: year.timer }, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'handoff') {
    const step = prior?.step || 'the step you name';
    return {
      reply: `Handoff for your ${year.who}: active step is ${step}. Unfinished work stays on that step. I won’t open his phone onto this session. He can read this handoff and continue.`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { action: 'handoff', who: year.who, saved: false }, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'camera') {
    return {
      reply: `I need the photo before I judge the dough. If a pinch tears instead of stretching, add one teaspoon of ${year.add} and check again before you add more.`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { action: 'camera', add: year.add, seen: false }, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'label') {
    return {
      reply: `Hold the ${year.product} label where I can read the product name and the ingredient list. I’ll say what that does to the open recipe. It stays out of the pantry until you review it.`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { action: 'label', product: year.product, saved: false }, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'basket') {
    const stores = year.stores.map((store) => store[0].toUpperCase() + store.slice(1)).join(' and ');
    return {
      reply: `I’ll compare ${year.dish} at ${stores} for the foods you still need to buy. ${year.have.join(' and ')} stay off that list. Send the ZIP. I’ll only speak a total that those store pages show, and any line without a price stays unknown.`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { action: 'basket', dish: year.dish, stores: year.stores, have: year.have }, awaitingZip: true, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'rebuild') {
    const servings = Number(prior?.servings || previous?.servings || 0);
    const next = servings ? servings + year.extra : null;
    return {
      reply: `${year.extra} more people ${next ? `make this ${next} servings` : 'are added once I know the current count'}. The ${year.dropped} is out, so that equipment leaves the plan. Dietary limits stay. The budget is still $${year.budget}. Nothing is saved until you confirm the changed plan and list.`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { ...(prior || {}), action: 'rebuild', servings: next, dropped: year.dropped, budget: year.budget, saved: false }, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'skill') {
    const lesson = /fold/.test(year.skill)
      ? 'Slide the spatula down the side and lift the batter over the top. Stop while you can still see streaks.'
      : `For ${year.skill}, do the smallest move the step names, then look at the pan before you repeat it.`;
    return {
      reply: `${lesson} Then we continue from the same step.`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { ...(prior || {}), action: 'skill', skill: year.skill }, displayOnly: true, actions: [] },
    };
  }

  if (year.action === 'memory') {
    if (!prior?.title && !previous?.dish) {
      return {
        reply: `I don’t have a saved ${year.day} dinner, so I won’t invent one.`,
        recipes: [], cooks: [], actions: [], used: [],
        chefTurn: { kind: 'cook-year', cookYear: { action: 'memory', day: year.day, found: false }, displayOnly: true, actions: [] },
      };
    }
    const title = prior?.title || previous.dish;
    return {
      reply: `${title} is the meal on that plan. ${year.note ? `I’ll use ${year.note} tonight.` : ''} Should that change stay for tonight only, or for the next time too?`,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'cook-year', cookYear: { action: 'memory', title, note: year.note, saved: false }, displayOnly: true, actions: [] },
    };
  }

  return null;
}
