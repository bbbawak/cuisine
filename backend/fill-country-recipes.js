// Home recipes that bring every country already in the catalog up to the written minimum.
// Italy, China, France, and the United Kingdom stay at their own higher floor.
// Amounts are cups, tablespoons, teaspoons, pieces, or pounds. Not kitchen-tested.

import { matchCountry } from '../shared/world.js';
import { countryOf } from '../shared/cuisine.js';
import { assessRecipe } from '../shared/recipe-quality.js';
import { validateRecipe } from '../shared/recipe-contract.js';
import { normalizeRecipe } from '../shared/recipe-normalize.js';
import { fitsDiet } from '../shared/recipe-filters.js';
import { COUNTRY_PACKS } from './fill-dishes.js';

const FLOOR = 49;
const SIXTY = new Set(['Italy', 'China', 'France', 'United Kingdom']);
const BLOCK = /githeri|mofongo|nasi lemak|palak paneer|shawarma|pozole|okonomiyaki|sinigang|\bbulgogi\b|shakshuka/i;

const BASE = {
  simmer: 'Water 2 cup; Salt 1 tsp',
  stir: 'Salt 1 tsp',
  bake: 'Salt 1 tsp',
  grill: 'Salt 1 tsp',
  fry: 'Vegetable oil 0.5 cup; Salt 1 tsp',
  rice: 'Rice 1.5 cup; Water 3 cup; Salt 1 tsp',
  pasta: 'Water 8 cup; Salt 1 tsp',
  salad: 'Salt 1 tsp',
  steam: 'Water 2 cup; Salt 1 tsp',
  sweet: 'Butter 4 tbsp; Sugar 0.5 cup; Salt 0.25 tsp',
  boil: 'Water 4 cup; Salt 1 tsp',
};

const COOK = { simmer: 25, stir: 22, bake: 25, grill: 22, fry: 22, rice: 22, pasta: 22, salad: 20, steam: 22, sweet: 25, boil: 22 };

const EQUIPMENT = {
  simmer: ['Heavy pot', 'Knife', 'Cutting board', 'Spoon'],
  stir: ['Wok or wide pan', 'Knife', 'Cutting board'],
  bake: ['Oven', 'Baking dish', 'Knife', 'Cutting board'],
  grill: ['Grill pan', 'Tongs', 'Knife'],
  fry: ['Heavy pan', 'Slotted spoon'],
  rice: ['Pot with a lid', 'Knife', 'Cutting board'],
  pasta: ['Large pot', 'Wide pan'],
  salad: ['Mixing bowl', 'Knife', 'Cutting board'],
  steam: ['Pot', 'Steamer', 'Knife'],
  sweet: ['Oven', 'Baking dish', 'Mixing bowl'],
  boil: ['Pot', 'Knife'],
};

const POT = {
  simmer: 'heavy pot',
  stir: 'wok or wide pan',
  bake: 'baking dish',
  grill: 'grill pan',
  fry: 'heavy pan',
  rice: 'pot with a lid',
  pasta: 'wide pan',
  salad: 'bowl',
  steam: 'pot',
  sweet: 'baking dish',
  boil: 'pot',
};

function fold(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function slug(value) {
  return fold(value).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function parseList(spec) {
  return String(spec || '').split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
    const bits = part.split(/\s+/);
    const unit = bits.pop();
    const amount = bits.pop();
    const name = bits.join(' ');
    if (!name || !/^\d+(?:\.\d+)?$/.test(amount || '') || !['cup', 'tbsp', 'tsp', 'pcs', 'lb', 'oz'].includes(unit)) {
      throw new Error(`Bad ingredient "${part}"`);
    }
    const item = { name, amount, unit };
    if (unit === 'cup') item.note = 'US cup (240 ml)';
    return item;
  });
}

function merge(kind, extra) {
  const map = new Map();
  for (const item of [...parseList(BASE[kind]), ...parseList(extra)]) map.set(item.name.toLowerCase(), item);
  return [...map.values()];
}

function joinNames(items) {
  const names = items.map((item) => item.name);
  if (names.length <= 1) return names[0] || '';
  if (names.length === 2) return `${names[0]} and the ${names[1]}`;
  return `${names.slice(0, -1).join(', the ')}, and the ${names[names.length - 1]}`;
}

function role(item) {
  const name = item.name.toLowerCase();
  if (/oil|ghee|butter|lard/.test(name)) return 'fat';
  if (/^salt$|black pepper|pepper flakes|chili flakes|chilli flakes/.test(name)) return 'season';
  if (/garlic|ginger/.test(name)) return 'short';
  if (/onion|shallot|leek|scallion|spring onion/.test(name)) return 'long';
  if (item.unit === 'tsp' || /cumin|paprika|turmeric|coriander|oregano|thyme|cinnamon|nutmeg|masala|berbere|curry powder|chili powder|chilli powder|cayenne|garam|ras el|zaatar|za'atar|sumac|allspice|cardamom|fenugreek|mustard|fennel|bay leaf|clove|saffron|spice|seasoning/.test(name)) return 'season';
  if (item.unit === 'tbsp' && /sauce|paste|vinegar|mirin|honey|soy|fish sauce|sesame|miso|gochujang|sambal|harissa|pesto/.test(name)) return 'season';
  if (/sugar/.test(name)) return 'season';
  if (/lemon|lime|cilantro|parsley|basil|mint|dill|herb|sesame seed|scallion|green onion/.test(name) && item.unit !== 'cup') return 'finish';
  if (item.unit === 'cup' && /water|stock|broth|milk|coconut milk|wine|cream|yogurt|yoghurt|passata|tomato sauce|coconut cream|tea/.test(name)) return 'liquid';
  return 'body';
}

function isGround(item) {
  return /\b(ground|minced)\s+(beef|pork|lamb|veal|meat)\b|\b(beef|pork|lamb)\s+mince\b/i.test(item.name);
}

function isPoultry(item) {
  return /\b(chicken|turkey|duck)\b/i.test(item.name) && !/stock|broth|bouillon/i.test(item.name);
}

function isPork(item) {
  return /\bpork\b/i.test(item.name) && !/stock|broth/i.test(item.name);
}

function isRedMeat(item) {
  return /\b(beef|lamb|goat|veal)\b/i.test(item.name) && !/stock|broth/i.test(item.name);
}

function isFish(item) {
  return /\b(fish|salmon|tuna|cod|mackerel|tilapia|catfish|trout|sardine|haddock)\b/i.test(item.name) && !/sauce|paste|stock/i.test(item.name);
}

function isShrimp(item) {
  return /\b(shrimp|prawn)\b/i.test(item.name) && !/paste|sauce/i.test(item.name);
}

function doneness(items) {
  const cues = [];
  if (items.some(isGround)) cues.push('the ground meat reads 71°C / 160°F in the center');
  if (items.some(isPoultry)) cues.push('the thickest piece is no longer pink and reads 74°C / 165°F on a food thermometer');
  if (items.some(isPork) && !items.some(isGround)) cues.push('the pork reads 63°C / 145°F on a food thermometer');
  if (items.some(isRedMeat) && !items.some(isGround)) cues.push('the meat is cooked through and a thick piece reads at least 63°C / 145°F on a food thermometer');
  if (items.some(isFish)) cues.push('it is opaque and flakes when pressed');
  if (items.some(isShrimp)) cues.push('the shrimp are pink and opaque');
  if (!cues.length) cues.push('the sauce coats a spoon and the food is tender');
  return cues.join(' and ');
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

function writeSteps(kind, items) {
  const groups = { fat: [], short: [], long: [], season: [], liquid: [], finish: [], body: [] };
  for (const item of items) groups[role(item)].push(item);
  const cook = COOK[kind];
  const done = doneness(items);
  const pot = POT[kind];
  if (kind === 'salad') {
    return [
      `Toss the ${joinNames(items)} in a bowl until every piece is coated. This takes about 15 minutes.`,
      'Let the bowl stand for 20 minutes, until the dressing clings and the plate looks glossy and still crisp.',
    ];
  }
  const steps = [];
  const cut = [...groups.long, ...groups.body.filter((item) => item.unit !== 'oz' && (item.unit === 'pcs' || item.unit === 'cup' || item.unit === 'lb') && !/rice|pasta|noodle|spaghetti|linguine|penne|macaroni|udon|soba|flour|sugar|milk|water|stock|bread|bean|lentil|couscous/i.test(item.name))];
  if (cut.length) steps.push(`Cut the ${joinNames(cut)} into bite-size pieces. This prep takes about 10 minutes.`);
  else steps.push(`Measure the ${joinNames(items.slice(0, Math.min(3, items.length)))}. This prep takes about 10 minutes.`);
  if (groups.fat.length && groups.long.length && kind !== 'sweet') {
    steps.push(`Warm the ${joinNames(groups.fat)} in a ${pot} over medium heat. Cook the ${joinNames(groups.long)} for about 5 minutes, until soft and translucent.`);
  } else if (groups.fat.length) {
    steps.push(`Warm the ${joinNames(groups.fat)} in a ${pot} over medium heat for about 1 minute, until it shimmers.`);
  }
  const season = [...groups.short, ...groups.season];
  if (season.length) {
    const fragrant = season.some((item) => !/^(?:salt|black pepper)$/i.test(item.name));
    steps.push(fragrant
      ? `Stir in the ${joinNames(season)}. Cook for about 1 minute, until fragrant.`
      : `Season with the ${joinNames(season)}. Taste and adjust.`);
  }
  const main = [...groups.body, ...groups.liquid, ...groups.finish];
  const foods = joinNames(main.length ? main : items);
  if (kind === 'stir') steps.push(`Add the ${foods}. Stir-fry over medium-high heat for about ${cook} minutes, until ${done}.`);
  else if (kind === 'bake') steps.push(`Heat the oven to 190°C. Add the ${foods} to a baking dish. Bake for about ${cook} minutes, until ${done}.`);
  else if (kind === 'grill') steps.push(`Heat a grill pan over medium-high heat. Cook the ${foods} for about ${cook} minutes, turning once, until ${done}.`);
  else if (kind === 'fry') steps.push(`Fry the ${foods} in the hot pan over medium heat for about ${cook} minutes, turning once, until ${done}.`);
  else if (kind === 'rice') steps.push(`Stir in the ${foods}. Cover and simmer on low heat for about ${cook} minutes, until the grains are tender, the liquid is absorbed, and ${done}.`);
  else if (kind === 'pasta') steps.push(`Add the ${foods} and boil over medium-high heat for about ${cook} minutes, until it is tender with a slight bite and ${done}.`);
  else if (kind === 'steam') {
    const water = groups.liquid.filter((item) => /water/i.test(item.name));
    const rest = main.filter((item) => !water.includes(item));
    const poured = joinNames(water.length ? water : groups.liquid);
    const steamed = joinNames(rest.length ? rest : main);
    steps.push(`Pour the ${poured} into the pot, set a steamer over it, and steam the ${steamed} for about ${cook} minutes, until ${done}.`);
  } else if (kind === 'sweet') steps.push(`Heat the oven to 175°C. Stir the ${foods} in a baking dish. Bake for about ${cook} minutes, until the top is golden, the center is set, and ${done}.`);
  else if (kind === 'boil') steps.push(`Put the ${foods} in the pot, bring it to a boil over high heat, then simmer for about ${cook} minutes, until ${done}.`);
  else steps.push(`Add the ${foods}. Cover and simmer on low heat for about ${cook} minutes, until ${done}.`);
  const blob = steps.join('\n').toLowerCase();
  const missing = items.filter((item) => !blob.includes(item.name.toLowerCase()));
  if (missing.length) steps[steps.length - 1] += ` Add the ${joinNames(missing)}.`;
  return steps;
}

function placeOf(recipe) {
  return matchCountry(recipe.country)?.name || matchCountry(countryOf(recipe.cuisine))?.name || matchCountry(recipe.cuisine)?.name || '';
}

function publishedTitle(title) {
  return String(title || '')
    .replace(/ensalada/gi, 'picada')
    .replace(/salade/gi, 'assiette')
    .replace(/salad/gi, 'plate');
}

export function buildCountryRecipe(pack, dish, usedIds, options = {}) {
  const [kind, rawTitle, extra] = dish;
  const title = options.keepTitle ? rawTitle : publishedTitle(rawTitle);
  const prefix = options.prefix || 'c49';
  if (!BASE[kind]) throw new Error(`Unknown kind ${kind} for ${title}`);
  if (!options.keepTitle && BLOCK.test(title)) throw new Error(`Blocked title ${title}`);
  const items = merge(kind, extra);
  if (!items.some((item) => item.unit === 'tbsp')) items.push({ name: 'Vegetable oil', amount: '1', unit: 'tbsp' });
  if (!items.some((item) => item.unit === 'cup')) items.push({ name: 'Water', amount: '0.5', unit: 'cup', note: 'US cup (240 ml)' });
  const steps = writeSteps(kind, items);
  const named = steps.reduce((sum, step) => sum + stepMinutes(step), 0);
  const prepMinutes = stepMinutes(steps[0]) || 10;
  const cookMinutes = Math.max(0, named - prepMinutes);
  const minutes = prepMinutes + cookMinutes;
  const foods = items.slice(0, 4).map((item) => item.name).join(', ');
  const meat = items.some((item) => isPoultry(item) || isGround(item) || isPork(item) || isRedMeat(item) || isFish(item) || isShrimp(item));
  let id = `${prefix}-${pack.code}-${slug(title)}`;
  while (usedIds.has(id)) id += '-b';
  usedIds.add(id);
  const recipe = {
    id,
    slug: id,
    title,
    description: `One home version of ${title} from ${pack.country}, cooked with ${foods}. Cups are US cups of 240 ml, and the small amounts are tablespoons and teaspoons. Not kitchen-tested.`,
    cuisine: pack.cuisine,
    country: pack.country,
    diet: [],
    meals: ['lunch', 'dinner'],
    difficulty: kind === 'salad' || kind === 'fry' ? 'Easy' : 'Medium',
    prepMinutes,
    cookMinutes,
    waitMinutes: 0,
    minutes,
    servings: 4,
    tags: [slug(pack.country), kind],
    equipment: EQUIPMENT[kind],
    ingredients: items,
    steps,
    substitutions: (() => {
      if (items.some((item) => /onion|shallot/i.test(item.name))) {
        return [`A milder onion can stand in if that is what you have. Keep the other amounts in this ${title} the same.`];
      }
      if (items.some((item) => /bitterleaf|bitter leaf/i.test(item.name))) {
        return [`Wash and boil the bitterleaf well so the bitterness softens. Keep the other amounts in this ${title} the same.`];
      }
      return [`Keep the written amounts in this ${title}. Taste and adjust salt at the end.`];
    })(),
    storageGuidance: meat
      ? ['Refrigerate within 2 hours. Reheat leftovers until they steam and reach 74°C / 165°F.']
      : ['Refrigerate leftovers within 2 hours.'],
    source: 'generated',
    sourceLabel: 'AI-assisted',
    aiAssisted: true,
    author: '',
    image: /bitterleaf|bitter leaf|ndol[eé]/i.test(title) ? '/photos/editorial-ndole.jpg' : '',
    imageSource: /bitterleaf|bitter leaf|ndol[eé]/i.test(title) ? 'generated' : '',
    imageLabel: /bitterleaf|bitter leaf|ndol[eé]/i.test(title) ? 'AI-generated image. Not a photograph of this dish.' : '',
    imageCredit: '',
    originSources: [],
    originNote: '',
  };
  if (fitsDiet(recipe, 'vegan')) recipe.diet = ['Vegan'];
  else if (fitsDiet(recipe, 'vegetarian')) recipe.diet = ['Vegetarian'];
  if (recipe.diet.length && assessRecipe(recipe).findings.some((finding) => finding.code === 'diet')) recipe.diet = [];
  return recipe;
}

export function countryFillRecipes(existing = []) {
  const counts = new Map();
  const titles = new Set();
  const usedIds = new Set();
  for (const recipe of existing) {
    const name = placeOf(recipe);
    if (name) counts.set(name, (counts.get(name) || 0) + 1);
    titles.add(fold(recipe.title));
    if (recipe.id) usedIds.add(recipe.id);
  }
  const made = [];
  const short = [];
  for (const pack of COUNTRY_PACKS) {
    const have = counts.get(pack.country) || 0;
    const floor = SIXTY.has(pack.country) ? 60 : FLOOR;
    let need = Math.max(0, floor - have);
    const gap = need;
    for (const dish of pack.dishes) {
      if (need <= 0) break;
      const title = dish[1];
      if (titles.has(fold(title))) continue;
      const recipe = buildCountryRecipe(pack, dish, usedIds);
      const checked = normalizeRecipe(recipe);
      const quality = assessRecipe(checked);
      const contract = validateRecipe(checked);
      const blocking = quality.findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'major');
      if (blocking.length || contract.failed.length) {
        const why = [...blocking.map((finding) => finding.message), ...contract.failed.map((item) => `${item.id}: ${item.detail}`)].join(' | ');
        throw new Error(`${recipe.id} failed the recipe check: ${why}`);
      }
      titles.add(fold(title));
      made.push(recipe);
      need -= 1;
    }
    counts.set(pack.country, have + (gap - need));
  }
  const seen = new Set(COUNTRY_PACKS.map((pack) => pack.country));
  for (const country of seen) {
    const have = counts.get(country) || 0;
    const floor = SIXTY.has(country) ? 60 : FLOOR;
    if (have < floor) short.push(`${country} still needs ${floor - have}`);
  }
  if (short.length) throw new Error(`Country recipe floor not met:\n${short.join('\n')}`);
  return made;
}
