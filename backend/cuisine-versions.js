import { foldSearch } from '../shared/catalog-search.js';
import { acceptCuisineVersions } from '../shared/cuisine-versions.js';
import { LIGHT_MODEL } from './openai-models.js';

const cache = new Map();

export function clearCuisineVersionCache() { cache.clear(); }

async function askVersions(openai, asked, extra = '') {
  const response = await openai.chat.completions.create({
    model: LIGHT_MODEL,
    temperature: 0,
    max_tokens: 700,
    response_format: { type: 'json_object' },
    messages: [{
      role: 'user',
      content: `The cook searched for this dish: ${asked}
List the countries where this dish is cooked as this dish.
A country that only shares one ingredient is not a version.
Okro soup is cooked in more than one West African country. Do not return only Nigeria.
Do not invent a country. If you are sure of only one country, return {"versions":[]}.
Do not use the words authentic, traditional, original, verified, or national dish.
Return JSON only: {"versions":[{"cuisine":"Cameroonian","name":"Cameroon okro soup","summary":"One sentence about this version."}]}
Use the country adjective in cuisine. Keep the dish name in name. At most 6.
${extra}`,
    }],
  }, { timeout: 12000, maxRetries: 0 });
  try { return JSON.parse(response.choices?.[0]?.message?.content || '{}').versions; } catch { return []; }
}

// One small-model call, then a stricter retry if the list is not at least two countries.
export async function proposeCuisineVersions(openai, query) {
  const asked = String(query || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const key = foldSearch(asked);
  if (!key || !openai) return [];
  if (cache.has(key)) return cache.get(key);
  let versions = acceptCuisineVersions(await askVersions(openai, asked), asked);
  if (versions.length < 2) versions = acceptCuisineVersions(await askVersions(openai, asked, 'The previous answer did not name at least two countries. Name every country where this dish is cooked, or return an empty list.'), asked);
  cache.set(key, versions);
  return versions;
}
