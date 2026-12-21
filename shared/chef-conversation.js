// Conversational routing for Cuisine Chef: category recommendations, typo-tolerant
 // follow-ups, and context from earlier turns — never treat a recommendation question as a dish title.

import { mealForHour } from './chef-voice.js';
import { cuisinePlace } from './world.js';

/** Food categories people ask for — not dish titles. */
export const FOOD_CATEGORIES = [
  { key: 'soup', tags: ['soup'], label: 'soup', words: ['soup', 'soups', 'soupy'] },
  { key: 'stew', tags: ['stew'], label: 'stew', words: ['stew', 'stews'] },
  { key: 'salad', tags: ['salad'], label: 'salad', words: ['salad', 'salads'] },
  { key: 'dessert', tags: ['dessert', 'sweet'], label: 'dessert', words: ['dessert', 'desserts', 'sweet', 'sweets', 'cake', 'cookie'] },
  { key: 'breakfast', tags: ['breakfast'], label: 'breakfast', meal: 'breakfast', words: ['breakfast', 'brunch'] },
  { key: 'pasta', tags: ['pasta', 'noodle'], label: 'pasta', words: ['pasta', 'noodle', 'noodles'] },
  { key: 'rice', tags: ['rice'], label: 'rice dish', words: ['rice'] },
  { key: 'snack', tags: ['snack', 'appetizer'], label: 'snack', words: ['snack', 'snacks', 'appetizer'] },
  { key: 'drink', tags: ['drink', 'beverage'], label: 'drink', words: ['drink', 'drinks', 'beverage', 'smoothie'] },
  { key: 'sauce', tags: ['sauce'], label: 'sauce', words: ['sauce', 'sauces', 'dip'] },
];

const ASK_WORDS = ['what', 'which', 'why', 'any', 'some', 'got', 'have', 'give', 'show', 'find', 'need', 'want', 'looking'];
const REC_WORDS = ['recommend', 'recommends', 'recommendation', 'suggest', 'suggests', 'suggestion', 'ideas', 'idea', 'options', 'option', 'picks', 'pick'];
const MOOD_WORDS = {
  spicy: /\b(?:spicy|hot|pepper(?:y)?|fiery)\b/i,
  light: /\b(?:light|lighter|fresh|brothy|clear)\b/i,
  creamy: /\b(?:cream(?:y)?|rich|thick|hearty|comfort)\b/i,
  quick: /\b(?:quick|fast|easy|simple|weeknight)\b/i,
};

function fold(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(text) {
  return fold(text).split(' ').filter(Boolean);
}

/** Bounded edit distance for short vocabulary words (typos / ASR). */
export function editDistance(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  if (x === y) return 0;
  if (!x.length) return y.length;
  if (!y.length) return x.length;
  if (Math.abs(x.length - y.length) > 3) return 99;
  const row = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i += 1) {
    let prev = i - 1;
    row[0] = i;
    for (let j = 1; j <= y.length; j += 1) {
      const cur = row[j];
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + cost);
      prev = cur;
    }
  }
  return row[y.length];
}

function closeTo(word, candidates, max = 2) {
  const w = fold(word);
  if (w.length < 3) return null;
  let best = null;
  let bestDist = max + 1;
  for (const candidate of candidates) {
    const d = editDistance(w, candidate);
    const allowed = candidate.length <= 4 ? 1 : max;
    if (d <= allowed && d < bestDist) {
      best = candidate;
      bestDist = d;
    }
  }
  return best;
}

function findCategory(words) {
  for (const word of words) {
    for (const category of FOOD_CATEGORIES) {
      if (category.words.includes(word)) return category;
      const hit = closeTo(word, category.words, word.length <= 5 ? 1 : 2);
      if (hit) return category;
    }
  }
  return null;
}

function hasAskShape(words) {
  return words.some((word) => ASK_WORDS.includes(word) || closeTo(word, ASK_WORDS, 1));
}

function hasRecommendShape(words) {
  return words.some((word) => REC_WORDS.includes(word) || closeTo(word, REC_WORDS, 2));
}

function moodFrom(text) {
  for (const [key, pattern] of Object.entries(MOOD_WORDS)) {
    if (pattern.test(text)) return key;
  }
  return '';
}

/**
 * Interpret a Chef utterance with optional prior conversation intent.
 * Returns null when this layer should not claim the turn.
 */
/** Light ASR / typo repairs that must not rewrite real dish names. */
export function softenSpeechTypos(text) {
  return String(text || '')
    .replace(/\b(cock|cok|cooook)\b/gi, 'cook')
    .replace(/\b(recommed|reccomend|recomend)\b/gi, 'recommend')
    .replace(/\b(camerounian|cameroonean)\b/gi, 'Cameroonian')
    .replace(/\bpep\s+per\s+soup\b/gi, 'pepper soup')
    .replace(/\bkhach\s*apuri\b/gi, 'khachapuri')
    .replace(/\barroz\s+con\s+pollo\b/gi, 'arroz con pollo')
    .replace(/\bchin\s*chin\b/gi, 'chin chin')
    .replace(/\bi am so tire\b/gi, 'i am so tired')
    .replace(/\bi(?:'?m| am) tire\b/gi, "i'm tired")
    .replace(/\bso tire\b/gi, 'so tired')
    .replace(/\behere\b/gi, 'where')
    .replace(/\bwher\b/gi, 'where')
    .replace(/\bbutenu\b/gi, 'butternut')
    .replace(/\bbutter\s*nut\b/gi, 'butternut')
    .replace(/\bbutternutt\b/gi, 'butternut')
    .replace(/\bsquach\b/gi, 'squash')
    .replace(/\b(?:dolle|dolly|dollie|ndolee)\b/gi, 'Ndole')
    .replace(/\b(?:goosh|gushi|agooshi|egushi)\b/gi, 'Egusi');
}

export function interpretChefTurn(input, context = {}) {
  const original = String(input || '').trim().slice(0, 200);
  if (!original) return null;
  const softened = softenSpeechTypos(original);
  const words = tokens(softened);
  if (!words.length) return null;

  const previous = context.previousIntent || null;
  const category = findCategory(words);
  const recommend = hasRecommendShape(words) || /\b(?:ideas?|options?|picks?)\b/i.test(softened);
  const askish = hasAskShape(words) || /\?/.test(softened) || recommend;
  const wantCategory = /\b(?:i want|i(?:'d| would) (?:like|love)|give me|get me|looking for)\b/i.test(softened)
    && category
    && categoryIsTheSubject(words, category);
  const mood = moodFrom(softened);
  const place = cuisinePlace(softened) || words.map((word) => cuisinePlace(word)).find(Boolean) || null;

  // "what can i cook with rice" (incl. cock→cook) — ingredient-led ask, not a dish titled that.
  const withFood = softened.match(/\bwhat can i cook with\s+(.+?)(?:\?|$)/i);
  if (withFood) {
    const food = withFood[1].replace(/\b(?:please|tonight|today)\b/gi, '').trim();
    return {
      intent: 'recommend_category',
      original,
      category: 'with_ingredient',
      categoryLabel: food ? `dish with ${food}` : 'dish with what you named',
      tags: [],
      meal: previous?.meal || inferMeal(previous) || '',
      mood,
      country: place?.code || previous?.country || '',
      countryName: place?.name || previous?.countryName || '',
      reason: 'Cooking-with-ingredient recommendation, not an exact dish title.',
      queryHint: food || softened,
    };
  }

  // "why soup do you recommed" / "what soup should I make" / "I want an Italian soup"
  // Recommend verbs and clear want+category win. Ask-shape only when the category is the subject — not "pepper soup".
  if (category && (recommend || wantCategory || (askish && categoryIsTheSubject(words, category)))) {
    return {
      intent: 'recommend_category',
      original,
      category: category.key,
      categoryLabel: category.label,
      tags: category.tags,
      meal: category.meal || previous?.meal || inferMeal(previous) || '',
      mood,
      country: place?.code || previous?.country || '',
      countryName: place?.name || previous?.countryName || '',
      reason: `Recommending ${place?.name ? `${place.name} ` : ''}${category.label} options${previous?.intent === 'suggest' ? ' from your earlier cooking ask' : ''}.`,
    };
  }

  // Follow-up after a suggestion: "something spicy", "soup", "Cameroonian"
  if (previous && (previous.intent === 'suggest' || previous.intent === 'recommend_category')) {
    if (category && words.length <= 4) {
      return {
        intent: 'recommend_category',
        original,
        category: category.key,
        categoryLabel: category.label,
        tags: category.tags,
        meal: previous.meal || '',
        mood: mood || previous.mood || '',
        country: previous.country || '',
        reason: `Narrowing to ${category.label}.`,
      };
    }
    if (mood && words.length <= 5 && !category) {
      return {
        intent: 'recommend_category',
        original,
        category: previous.category || '',
        categoryLabel: previous.categoryLabel || previous.meal || 'meal',
        tags: previous.tags || [],
        meal: previous.meal || '',
        mood,
        country: previous.country || '',
        reason: `Narrowing to ${mood} options.`,
      };
    }
  }

  return null;
}

function categoryIsTheSubject(words, category) {
  // Content tokens should be the category itself (plus optional mood/cuisine), not a named dish like "pepper soup".
  const stop = new Set([...ASK_WORDS, ...REC_WORDS, 'do', 'you', 'me', 'a', 'an', 'the', 'for', 'to', 'i', 'we', 'should', 'can', 'could', 'would', 'make', 'cook', 'eat', 'try', 'about', 'of', 'some', 'any', 'your', 'my', 'like', 'love', 'get', 'looking']);
  const content = words.filter((word) => !stop.has(word) && !MOOD_WORDS[word]);
  if (!content.length) return true;
  return content.every((word) => (
    category.words.includes(word)
    || closeTo(word, category.words, 1)
    || Boolean(cuisinePlace(word))
  ));
}

function inferMeal(previous) {
  if (!previous) return mealForHour();
  return previous.meal || '';
}

/** Cap shown recommendations — thoughtful shortlist, not an undifferentiated dump. */
export const RECOMMENDATION_LIMIT = 5;

export function recommendationCopy({ categoryLabel = '', meal = '', mood = '', total = 0, shown = 0 } = {}) {
  const label = categoryLabel || meal || 'meal';
  const moodBit = mood ? ` ${mood}` : '';
  if (!(shown > 0)) {
    return `I do not have a strong${moodBit} ${label} pick ready in the catalog yet. Name a country, an ingredient, or a dish and I will dig in.`;
  }
  const more = total > shown ? ` There are ${total.toLocaleString()} ${label} recipes in the catalog if you want to browse more.` : '';
  return `In the mood for${moodBit} ${label}? Here are ${shown} solid picks from the Cuisine catalog — not every option, just a focused start.${more} Want spicy, creamy, light, or a country next?`;
}

/** Pull last Chef culinary intent from a message thread for follow-ups. */
export function priorChefIntent(history = []) {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const item = history[i];
    const answer = item?.answer;
    if (!answer) continue;
    if (answer.suggest || answer.category || answer.meal) {
      return {
        intent: answer.category ? 'recommend_category' : 'suggest',
        meal: answer.meal || '',
        category: answer.category || '',
        categoryLabel: answer.categoryLabel || '',
        tags: answer.tags || [],
        mood: answer.mood || '',
        country: answer.country || '',
      };
    }
  }
  return null;
}
