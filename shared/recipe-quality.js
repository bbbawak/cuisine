// Deterministic checks for a recipe record. They do not decide that a dish is traditional,
// and they do not rewrite ingredients or steps.

const STOP = new Set(['fresh', 'dried', 'smoked', 'ground', 'chopped', 'sliced', 'large', 'medium', 'small', 'whole', 'red', 'green', 'white', 'black', 'leaves', 'leaf', 'powder', 'sauce', 'paste', 'seeds', 'seed', 'pieces', 'piece', 'cloves', 'clove']);
const STAPLES = new Set(['salt', 'water', 'oil', 'pepper']);
const LEXICON = ['chicken', 'beef', 'pork', 'lamb', 'goat', 'fish', 'shrimp', 'prawn', 'crayfish', 'onion', 'garlic', 'tomato', 'rice', 'bean', 'egg', 'milk', 'cheese', 'butter', 'palm', 'egusi', 'stock', 'plantain', 'peanut', 'ginger', 'carrot', 'potato', 'yam', 'spinach', 'bitterleaf', 'waterleaf', 'eru', 'flour', 'sugar', 'honey', 'yogurt', 'cream', 'coconut', 'lime', 'lemon', 'vinegar', 'soy', 'tofu', 'noodle', 'pasta', 'bread', 'corn', 'millet', 'cassava', 'snail', 'tilapia', 'catfish', 'salmon', 'tuna', 'sausage', 'bacon', 'turkey', 'duck', 'stockfish', 'aubergine', 'eggplant', 'mushroom', 'cabbage'];
const MEAT = /\b(chicken|beef|pork|lamb|goat|fish|shrimp|prawn|crayfish|stockfish|anchovy|bacon|ham|sausage|turkey|duck|meat|tilapia|catfish|salmon|tuna)\b/i;
const DAIRY = /\b(cheese|yogurt|cream|ghee)\b|\b(?<!coconut )milk\b|\b(?<!peanut )(?<!cocoa )(?<!shea )butter\b/i;
const FILLER = /^(prep the ingredients|cook until done|serve and enjoy|mix everything( together)?|serve it hot)\.?$/i;
const CLAIM = /\b(authentic|traditional|the original|ancient|the real)\b/i;
const QUALIFIED = /\b(one way|one home|not every|not a single|not the only|home-cook|home cook|variation|some pots|some kitchens)\b/i;

const ALLERGENS = [
  ['fish', /\b(fish|tilapia|catfish|salmon|tuna|stockfish|anchovy|crayfish|shrimp|prawn)\b/i],
  ['shellfish', /\b(crayfish|shrimp|prawn|lobster|crab|snail|periwinkle)\b/i],
  ['peanut', /\b(peanut|groundnut)\b/i],
  ['milk', /\b(cheese|yogurt|cream|ghee)\b|\b(?<!coconut )milk\b|\b(?<!peanut )(?<!cocoa )(?<!shea )butter\b/i],
  ['egg', /\beggs?\b/i],
  ['wheat', /\b(wheat|flour|bread|pasta|noodle)\b/i],
  ['soy', /\b(soy|tofu)\b/i],
  ['sesame', /\bsesame\b/i],
  ['tree nuts', /\b(almond|cashew|walnut|pistachio)\b/i],
];

function fold(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function mentions(text, word) {
  const re = new RegExp(`\\b${word}(?:es|s)?\\b`, 'ig');
  let match;
  while ((match = re.exec(text))) {
    if (word === 'palm' && /^palms$/i.test(match[0])) continue;
    const before = text.slice(Math.max(0, match.index - 48), match.index).split(/[.\n]/).pop();
    const after = text.slice(match.index, match.index + word.length + 48);
    if (/\b(no|not|without|don't|do not|does not|never)\b/i.test(before)) continue;
    if (/\bis not\b|\bnot a substitute\b|\bis a different\b/i.test(after)) continue;
    return true;
  }
  return false;
}

function cookingMentions(text, word) {
  return String(text || '').split(/[.\n]/).some((sentence) => {
    if (!mentions(sentence, word)) return false;
    const accompaniment = /\b(serve|served|serving|accompany|alongside|goes with)\b/i.test(sentence);
    const cooks = /\b(add|stir|cook|boil|simmer|fry|heat|pour|mix|fold|steam|bake|roast|saut[eé])\b/i.test(sentence);
    return !(accompaniment && !cooks);
  });
}

function usedInSteps(name, stepText) {
  const words = tokens(name);
  if (words.some((word) => mentions(stepText, word) || (word.endsWith('s') && mentions(stepText, word.slice(0, -1))))) return true;
  return fold(name).split(' ').filter((word) => STAPLES.has(word)).some((word) => mentions(stepText, word));
}

function stepMinutes(step) {
  const text = String(step || '').toLowerCase().replace(/\bhalf an hour\b/g, '30 minutes');
  const pattern = /(\d+(?:\.\d+)?)(?:\s*(?:to|-)\s*(\d+(?:\.\d+)?))?\s*(hours?|minutes?)\b/g;
  let best = 0;
  let match;
  while ((match = pattern.exec(text))) {
    const unit = match[3].startsWith('hour') ? 60 : 1;
    const high = match[2] ? Number(match[2]) : Number(match[1]);
    best = Math.max(best, high * unit);
  }
  return Math.round(best);
}

function tokens(name) {
  return fold(name).split(' ').filter((word) => word.length >= 4 && !STOP.has(word) && !STAPLES.has(word));
}

function ingredientText(recipe) {
  return (recipe.ingredients || []).map((item) => fold(item.name)).join(' ');
}

export function allergenNames(recipe) {
  const blob = `${ingredientText(recipe)} ${(recipe.steps || []).join(' ')}`;
  return ALLERGENS.filter(([, pattern]) => pattern.test(blob)).map(([name]) => name);
}

// Names the ingredient behind each allergen ("milk (heavy cream)"), read from the structured
// ingredient list rather than guessed from the title.
export function allergenNotes(recipe) {
  const steps = (recipe.steps || []).join(' ');
  const rows = ALLERGENS.map(([name, pattern]) => {
    const items = (recipe.ingredients || []).map((item) => String(item?.name || '').trim()).filter((item) => item && pattern.test(fold(item)));
    if (items.length) return `${name} (${[...new Set(items)].join(', ')})`;
    return pattern.test(steps) ? `${name} (named in the steps)` : '';
  }).filter(Boolean);
  if (!rows.length) return '';
  return `Contains ${rows.join('; ')}. Read from the ingredient list; check the labels of packaged foods such as stock, sauces and spice mixes.`;
}

function foodsOf(recipe) {
  return `${ingredientText(recipe)} ${(recipe?.steps || []).join(' ')}`;
}

export function applySafeCorrections(recipe) {
  const diet = Array.isArray(recipe?.diet) ? recipe.diet.map((item) => String(item)) : [];
  const foods = foodsOf(recipe);
  const drop = new Set();
  if (diet.some((item) => item.toLowerCase() === 'vegan') && (MEAT.test(foods) || DAIRY.test(foods) || /\beggs?\b|\bhoney\b/i.test(foods))) drop.add('vegan');
  if (diet.some((item) => item.toLowerCase() === 'vegetarian') && MEAT.test(foods)) drop.add('vegetarian');
  if (!drop.size) return { recipe, changes: [] };
  return {
    recipe: { ...recipe, diet: diet.filter((item) => !drop.has(item.toLowerCase())) },
    changes: [...drop].map((label) => ({ code: 'diet-label', message: `Removed the ${label} label because the ingredients contradict it. The method was not rewritten.` })),
  };
}

export function assessRecipe(recipe, context = {}) {
  const findings = [];
  const add = (severity, code, message) => findings.push({ severity, code, message });
  const ingredients = Array.isArray(recipe?.ingredients) ? recipe.ingredients : [];
  const steps = (Array.isArray(recipe?.steps) ? recipe.steps : []).map((step) => String(step || '').trim()).filter(Boolean);
  const stepText = steps.join('\n');
  const listed = ingredientText(recipe);
  const blob = `${recipe?.title || ''} ${recipe?.description || ''} ${stepText} ${recipe?.originNote || ''}`;

  if (!String(recipe?.title || '').trim() || !ingredients.length || !steps.length) {
    add('critical', 'incomplete', 'The recipe needs a title, ingredients, and steps before it can be cooked from.');
  }
  if (steps.length && steps.every((step) => FILLER.test(step) || step.length < 25)) {
    add('critical', 'filler-steps', 'The steps do not say what to do or how to tell the food is ready.');
  } else if (steps.some((step) => FILLER.test(step))) {
    add('major', 'filler-step', 'A step is only a filler line, such as "Cook until done".');
  }

  for (const item of ingredients) {
    if (item.optional) continue;
    const amount = String(item.amount ?? '').trim();
    const proseAmount = /^(a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/i.test(String(item.name || ''));
    if ((!amount || (/^-?\d+(?:\.\d+)?$/.test(amount) && Number(amount) <= 0)) && !proseAmount) {
      add('major', 'amount-missing', `${item.name || 'An ingredient'} has no usable amount.`);
    }
    const words = tokens(item.name);
    if ((words.length || fold(item.name).split(' ').some((word) => STAPLES.has(word))) && !usedInSteps(item.name, stepText)) {
      add('major', 'ingredient-unused', `${item.name} is listed and is not mentioned in the method.`);
    }
  }
  const implied = { pasta: ['spaghetti', 'noodle', 'macaroni', 'penne', 'linguine', 'fettuccine'] };
  for (const food of LEXICON) {
    if (STAPLES.has(food) || !cookingMentions(stepText, food)) continue;
    if (listed.includes(food)) continue;
    if ((implied[food] || []).some((name) => listed.includes(name))) continue;
    add('major', 'step-ingredient', `The method mentions ${food}, which is not in the ingredient list.`);
  }

  const named = steps.reduce((sum, step) => sum + stepMinutes(step), 0);
  const total = recipe?.prepMinutes != null && recipe?.cookMinutes != null
    ? (Number(recipe.prepMinutes) || 0) + (Number(recipe.cookMinutes) || 0) + (Number(recipe.waitMinutes) || 0)
    : Number(recipe?.minutes) || 0;
  if (named && total && named > total + 1) {
    add('major', 'time-mismatch', `The steps name about ${named} minutes, and the written total is ${total}.`);
  } else if (named && !total) {
    add('review', 'time-missing', 'The steps name a duration, and the recipe has no total time.');
  }

  const temps = [...blob.matchAll(/(\d{2,3})\s*°?\s*([cf])\b/gi)];
  if (temps.some((match) => (match[2].toLowerCase() === 'f' ? Number(match[1]) > 500 : Number(match[1]) > 260))) {
    add('major', 'temperature', 'A temperature is outside a normal home oven or pan range.');
  }
  if (/\b(chicken|pork|turkey)\b/i.test(blob) && /\b(serve|served|serving)\b[^.]{0,40}\b(rare|raw)\b/i.test(blob)) {
    add('critical', 'food-safety', 'The method tells you to serve chicken, pork, or turkey rare or raw.');
  }

  const diets = (recipe?.diet || []).map((item) => String(item).toLowerCase());
  const foods = `${listed} ${stepText}`;
  if (diets.includes('vegan') && (MEAT.test(foods) || DAIRY.test(foods) || /\beggs?\b|\bhoney\b/i.test(foods))) {
    add('critical', 'diet', 'The vegan label does not match the ingredients.');
  } else if (diets.includes('vegetarian') && MEAT.test(foods)) {
    add('critical', 'diet', 'The vegetarian label does not match the ingredients.');
  }

  if (CLAIM.test(blob) && !QUALIFIED.test(blob)) {
    add('review', 'authenticity', 'The recipe uses authenticity language without naming which version it is or where that claim comes from.');
  }
  const cooks = Number(recipe?.cookMinutes) > 0 || named > 0;
  if (cooks && steps.length && !/\b(heat|oven|boil|simmer|fry|grill|steam|bake|roast|saut[eé]|medium|low|high)\b/i.test(stepText)) {
    add('review', 'heat-missing', 'The method does not name a heat level or cooking method.');
  }
  if (steps.length && !/\b(until|tender|golden|thick|set|flaky|soft|wilt|glossy|brown|fragrant|ready|coated|shrink|bend)\b/i.test(stepText)) {
    add('review', 'doneness-missing', 'The method does not say how to tell the food is ready.');
  }
  if (context.duplicate) add('review', 'duplicate', 'Another recipe uses this same title.');
  if (context.sharedImage) add('review', 'image-shared', 'This photograph is also attached to a different recipe.');
  if (context.aliasClash) add('review', 'alias', `${context.aliasClash} is also the name of a different dish, so it is not shown as a simple synonym.`);

  const image = String(recipe?.image || '');
  const credit = String(recipe?.imageCredit || recipe?.credit || '');
  if (!image) add('minor', 'image-missing', 'No photograph is on file.');
  else if (recipe?.imageSource === 'generated') add('minor', 'image-generated', 'The picture is generated and must stay labeled as not a photograph.');
  else if (!credit) add('major', 'image-credit', 'The photograph has no credit or license.');

  const rank = { critical: 3, major: 2, review: 1, minor: 0 };
  const worst = findings.reduce((best, finding) => Math.max(best, rank[finding.severity] || 0), 0);
  const status = worst >= 3 ? 'blocked' : worst >= 1 ? 'review' : 'pass';
  return { status, findings, checkedAt: 'recipe-quality', source: 'deterministic' };
}

export function auditRecipes(recipes, dishes = []) {
  const titles = new Map();
  const images = new Map();
  for (const recipe of recipes) {
    const title = fold(recipe.title);
    if (title) titles.set(title, (titles.get(title) || 0) + 1);
    if (recipe.image) images.set(recipe.image, (images.get(recipe.image) || 0) + 1);
  }
  const byName = new Map(dishes.map((dish) => [fold(dish.name), dish.name]));
  const clashes = [];
  for (const dish of dishes) {
    for (const alias of dish.aliases || []) {
      const other = byName.get(fold(alias));
      if (other && fold(other) !== fold(dish.name)) clashes.push({ dish: dish.name, alias, other });
    }
  }
  const reports = recipes.map((recipe) => {
    const clash = clashes.find((item) => fold(item.dish) === fold(recipe.title));
    const corrected = applySafeCorrections(recipe);
    const quality = assessRecipe(corrected.recipe, {
      duplicate: (titles.get(fold(recipe.title)) || 0) > 1,
      sharedImage: Boolean(recipe.image && images.get(recipe.image) > 1),
      aliasClash: clash ? clash.alias : '',
    });
    if (corrected.changes.length) quality.corrections = corrected.changes;
    return { id: recipe.id, title: recipe.title, cuisine: recipe.cuisine || '', quality };
  });
  const tally = { critical: 0, major: 0, minor: 0, review: 0 };
  for (const row of reports) for (const finding of row.quality.findings) tally[finding.severity] += 1;
  return {
    audited: reports.length,
    pass: reports.filter((row) => row.quality.status === 'pass').length,
    review: reports.filter((row) => row.quality.status === 'review').length,
    blocked: reports.filter((row) => row.quality.status === 'blocked').length,
    missingImages: reports.filter((row) => row.quality.findings.some((finding) => finding.code === 'image-missing')).length,
    generatedImages: reports.filter((row) => row.quality.findings.some((finding) => finding.code === 'image-generated')).length,
    uncreditedImages: reports.filter((row) => row.quality.findings.some((finding) => finding.code === 'image-credit')).length,
    findings: tally,
    aliasClashes: clashes,
    corrected: reports.filter((row) => row.quality.corrections?.length).length,
    items: reports,
  };
}
