import { foodKey, parseQuantity } from './pantry-match.js';

// A request for two foods is a meal. Each food stays its own recipe.
const KNOWN = [
  {
    id: 'tomato-soup-grilled-cheese',
    title: 'Tomato soup and grilled cheese',
    summary: 'A soup and a sandwich, each with its own recipe, ready to eat together.',
    test: (text) => text.includes('grilled cheese') && text.includes('soup'),
    dishes: [
      { q: 'Tomato soup', label: 'Tomato soup' },
      { q: 'Grilled cheese', label: 'Grilled cheese' },
    ],
  },
  {
    id: 'egusi-pounded-yam',
    title: 'Egusi soup and pounded yam',
    summary: 'Egusi soup with the starch served beside it. The soup is not the pounded yam.',
    test: (text) => text.includes('egusi') && (text.includes('pounded yam') || text.includes('iyan')),
    dishes: [
      { q: 'Egusi soup', label: 'Egusi soup' },
      { q: 'Pounded yam', label: 'Pounded yam' },
    ],
  },
];

// These are one dish, not two recipes joined by "and".
const ONE_DISH = /mac and cheese|fish and chips|salt and pepper|bread and butter|rice and peas|bangers and mash|sweet and sour/;

function tidy(query) {
  return String(query || '').toLowerCase().replace(/\b(recipes?|dishes?|meals?|ideas?|please|show me|give me|i want|i need|something|with)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

// A time limit is a filter on one search, not part of a second dish name.
function withoutTime(query) {
  return String(query || '')
    .replace(/(\d)\s*(?:muns?|minuts|mintues|minuites|mnutes)\b/gi, '$1 mins')
    .replace(/\b(?:under|within|less than|up to|in)\s+\d{1,3}\s*(?:minutes?|mins?|min)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function titleCase(value) {
  return String(value || '').split(' ').filter(Boolean).map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

// Filters, diets, and gear limits stay on Explore. They are not a second dish name.
const CONSTRAINT = /\b(no|without|avoid|free of|gluten[- ]?free|dairy[- ]?free|nut[- ]?free|vegetarian|vegan|halal|kosher|oven|stove|microwave|air[- ]?fryer|slow[- ]?cooker|breakfast|lunch|dinner|snack)\b|,/;

export function mealPairing(query) {
  const text = tidy(withoutTime(query));
  if (!text) return null;
  const known = KNOWN.find((item) => item.test(text));
  if (known) return { id: known.id, title: known.title, summary: known.summary, dishes: known.dishes.map((dish) => ({ ...dish })) };
  if (ONE_DISH.test(text)) return null;
  if (CONSTRAINT.test(text)) return null;
  const parts = text.split(/\s+and\s+/).map((part) => part.replace(/^(a|an|some|the)\s+/, '').trim());
  if (parts.length !== 2 || parts.some((part) => part.length < 3 || part.length > 40 || /^(with|for|under|vegetarian|vegan|quick)$/.test(part))) return null;
  // "chicken and rice under 30 minutes" is one search. A meal needs two dish names, such as "tomato soup and grilled cheese".
  if (parts.some((part) => !part.includes(' '))) return null;
  const dishes = parts.map((part) => ({ q: titleCase(part), label: titleCase(part) }));
  return {
    id: parts.map((part) => part.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).join('-'),
    title: dishes.map((dish) => dish.label).join(' and '),
    summary: 'Two dishes from one request. Each stays its own recipe.',
    dishes,
  };
}

const unitOf = (value) => String(value || '').trim().toLowerCase();

// Amounts stay on the recipe that wrote them. Same food and unit are added. Different units stay separate.
export function combineIngredients(recipes) {
  const rows = [];
  for (const recipe of recipes || []) {
    for (const item of recipe.ingredients || []) {
      const name = String(item.name || '').trim();
      if (!name) continue;
      const unit = unitOf(item.unit);
      const key = `${foodKey(name)}|${unit}`;
      const amount = parseQuantity(item.amount);
      const found = rows.find((row) => row.key === key && row.amount !== null && Number.isFinite(amount));
      if (found) {
        found.amount += amount;
        if (!found.from.includes(recipe.title)) found.from.push(recipe.title);
      } else {
        rows.push({
          key,
          name,
          amount: Number.isFinite(amount) ? amount : null,
          unit: item.unit || '',
          optional: Boolean(item.optional),
          from: [recipe.title || 'Recipe'],
        });
      }
    }
  }
  return rows;
}

export function mealTiming(recipes) {
  const minutes = (recipes || []).map((recipe) => Number(recipe.minutes) || 0).filter((value) => value > 0);
  if (!minutes.length) return { together: 0, oneAfterAnother: 0 };
  return { together: Math.max(...minutes), oneAfterAnother: minutes.reduce((sum, value) => sum + value, 0) };
}
