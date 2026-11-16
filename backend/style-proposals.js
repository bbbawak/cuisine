import { foldSearch } from '../shared/catalog-search.js';
import { LIGHT_MODEL } from './openai-models.js';

const cache = new Map();

function cleanStyle(style, query) {
  const name = String(style?.name || '').replace(/\s+/g, ' ').trim();
  const key = foldSearch(name);
  const asked = foldSearch(query);
  if (!name || !key || key === asked || name.length > 40 || !/^[\p{L}\p{N}][\p{L}\p{N} '&-]*$/u.test(name)) return null;
  return {
    name,
    cuisine: String(style?.cuisine || '').replace(/\s+/g, ' ').trim().slice(0, 40),
    summary: String(style?.summary || '').replace(/\s+/g, ' ').trim().slice(0, 160),
  };
}

export function clearStyleCache() { cache.clear(); inflight.clear(); failed.clear(); }

const inflight = new Map();
const failed = new Map();
const STORE_PREFIX = 'style-proposals:';

// One small-model call per food name, then the list is reused. A failure leaves search on stored records.
export async function proposeStyles(openai, query) {
  const asked = String(query || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const key = foldSearch(asked);
  if (!key || !openai) return [];
  if (cache.has(key)) return cache.get(key);
  const response = await openai.chat.completions.create({
    model: LIGHT_MODEL,
    temperature: 0,
    max_tokens: 700,
    response_format: { type: 'json_object' },
    messages: [{
      role: 'user',
      content: `The cook searched for this food: ${asked}
List up to 8 styles that are forms of this food.
A style is a recognized preparation, shape, or named form of the same food.
Do not include a different dish because its name contains the word or it shares an ingredient.
For sushi, sashimi is not a style and sushi burrito is not a style.
Do not invent a country, a history, or a tradition. If a style is widely cooked in one cuisine, set cuisine to that adjective. Otherwise leave cuisine empty.
Do not use the words authentic, traditional, original, or verified.
Return JSON only: {"styles":[{"name":"","cuisine":"","summary":""}]}
Each summary is one short sentence about the form.
If you are not sure of real styles, return {"styles":[]}.`,
    }],
  }, { timeout: 12000, maxRetries: 0 });
  let parsed = {};
  try { parsed = JSON.parse(response.choices?.[0]?.message?.content || '{}'); } catch { parsed = {}; }
  const seen = new Set();
  const styles = (Array.isArray(parsed.styles) ? parsed.styles : []).map((style) => cleanStyle(style, asked)).filter((style) => {
    if (!style || seen.has(foldSearch(style.name))) return false;
    seen.add(foldSearch(style.name));
    return true;
  }).slice(0, 8);
  cache.set(key, styles);
  return styles;
}

// Search must not wait for a language model. A food that already has styles (in memory or saved in the database) answers at once.
// A new food starts the proposal in the background, saves it so no other instance pays for it again, and the search says it is pending.
// A failure is remembered for five minutes so a broken key or a slow model is not retried on every keystroke.
export async function stylesWithin(openai, query, { store = null, waitMs = 120 } = {}) {
  const asked = String(query || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const key = foldSearch(asked);
  if (!key || !openai) return { styles: [], pending: false };
  if (cache.has(key)) return { styles: cache.get(key), pending: false };
  if (failed.has(key) && Date.now() - failed.get(key) < 5 * 60_000) return { styles: [], pending: false };
  if (!inflight.has(key)) {
    const work = (async () => {
      try {
        const saved = store?.document ? await store.document(`${STORE_PREFIX}${key}`).catch(() => null) : null;
        if (saved && Array.isArray(saved.styles)) { cache.set(key, saved.styles); return saved.styles; }
        const styles = await proposeStyles(openai, asked);
        if (store?.saveDocument) await store.saveDocument(`${STORE_PREFIX}${key}`, { styles, at: new Date().toISOString() }).catch(() => undefined);
        return styles;
      } catch { failed.set(key, Date.now()); return null; }
      finally { inflight.delete(key); }
    })();
    inflight.set(key, work);
  }
  const quick = await Promise.race([inflight.get(key) || Promise.resolve(cache.get(key) || null), new Promise((resolve) => setTimeout(() => resolve('late'), waitMs))]);
  if (Array.isArray(quick)) return { styles: quick, pending: false };
  return { styles: [], pending: quick === 'late' };
}
