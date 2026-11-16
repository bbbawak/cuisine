// A place search opens a collection. A dish search stays a dish search.
import { countryByCode, countryDirectory, cuisinePlace, knownDishNames, matchCountry } from './world.js';
import { COUNTRY_DEMONYMS } from './country-demonyms.js';
import { COUNTRY_REGIONS } from './country-regions.js';

const fold = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 0; i < a.length; i += 1) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j += 1) next.push(Math.min(next[j] + 1, row[j + 1] + 1, row[j] + (a[i] === b[j] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}

// Cities are localities inside a country. A city search is not a claim that every dish there is catalogued.
const LOCALITIES = [
  { name: 'São Paulo', aliases: ['Sao Paulo'], country: 'BR', kind: 'city' },
  { name: 'São Tomé and Príncipe', aliases: ['Sao Tome', 'São Tomé'], country: 'ST', kind: 'country' },
];

// A city file is loaded by the server at start. The shared module stays small for the app bundle.
let CITY_INDEX = new Map();
export function registerGazetteer(rows = []) {
  const index = new Map();
  for (const [name, ascii, code, population, alternates = []] of rows) {
    for (const label of new Set([name, ascii, ...alternates])) {
      const key = fold(label);
      if (!key) continue;
      if (!index.has(key)) index.set(key, []);
      index.get(key).push({ name, code, population: Number(population) || 0 });
    }
  }
  CITY_INDEX = index;
}

// "Emirati", "Burkinabe" and "Barbadian" name a country as an adjective. A demonym held by two countries asks.
const DEMONYM_INDEX = new Map();
for (const [code, names] of Object.entries(COUNTRY_DEMONYMS)) {
  for (const name of names) {
    const key = fold(name);
    if (!key || key === fold(countryByCode(code)?.name)) continue;
    if (!DEMONYM_INDEX.has(key)) DEMONYM_INDEX.set(key, new Set());
    DEMONYM_INDEX.get(key).add(code);
  }
}

// Words that wrap a place without changing what is asked: "what to eat in Vienna", "Bosnian food please".
const LEAD_SHELL = /^(?:please\s+)?(?:(?:show|find|browse|give)\s+me\s+(?:some\s+)?|i\s+(?:want|would like|'d like|need)\s+to\s+(?:try|explore|cook|eat|see)\s+|i\s+(?:want|would like|need)\s+|let\s+me\s+(?:try|explore)\s+|explore\s+|(?:what|which)\s+(?:do|does|should)\s+(?:people|they|we|i)\s+(?:eat|cook|make)\s+(?:in|from)\s+|what\s+(?:to|can i|should i)\s+(?:eat|cook|try)\s+(?:in|from)\s+|what\s+(?:is|'s)\s+(?:the\s+)?(?:food|cuisine)\s+like\s+in\s+|best\s+(?:local\s+)?(?:dishes|foods?|meals?|eats)\s+(?:in|of|from)\s+|(?:traditional|typical|famous|popular|local|national)\s+(?:dishes|dish|foods?|cuisine|meals?|recipes)\s+(?:of|from|in)\s+|(?:the\s+)?(?:national|traditional)\s+(?:dish|food)\s+of\s+|(?:all\s+)?(?:the\s+)?(?:recipes|dishes|foods?|meals?|cuisines?|cooking)\s+(?:from|in|of)\s+)/i;
const TRAIL_SHELL = /\s+(?:street\s+food|cuisine|cooking|foods?|dishes|recipes|meals?|dinner\s+ideas|lunch\s+ideas|breakfast\s+ideas|specialt(?:y|ies)|specialit(?:y|ies)|please)$/i;

// Returns the place words and whether the request was phrased as a place request.
function placeWords(raw) {
  let text = String(raw || '').trim().replace(/[?!.]+$/, '');
  let shelled = false;
  for (let guard = 0; guard < 3; guard += 1) {
    const lead = text.match(LEAD_SHELL);
    if (lead && lead[0].length < text.length) { text = text.slice(lead[0].length).trim(); shelled = true; continue; }
    break;
  }
  for (let guard = 0; guard < 3; guard += 1) {
    const trail = text.match(TRAIL_SHELL);
    if (trail && trail.index > 0) { text = text.slice(0, trail.index).trim(); shelled = true; continue; }
    break;
  }
  return { text, shelled };
}

function bestCity(text) {
  const hits = CITY_INDEX.get(fold(text));
  if (!hits?.length) return null;
  const ranked = [...hits].sort((a, b) => b.population - a.population);
  const rival = ranked.find((item) => item.code !== ranked[0].code && item.population >= ranked[0].population * 0.5);
  return rival ? { ambiguous: [ranked[0], rival] } : ranked[0];
}

// "Turkey" is a country and the bird. In a search the bird is the default: "turkey", "turkey recipes", "turkey food" and
// "roast turkey" are food. The country is reached by naming it as a place ("dishes from Turkey", "food in Turkey", "Turkey
// cuisine"), by the adjective ("Turkish food"), or as "Türkiye".
const PLACE_IS_ALSO_FOOD = new Set(['turkey']);
const COUNTRY_CUE = /\b(?:from|in|of|across|around)\s+(?:the\s+country\s+of\s+)?turkey\b|\bturkey\s+(?:cuisine|cooking|street food|country)\b/i;

// True for a single word like "turkey" inside a longer request that does not frame it as a place ("roast turkey", "turkey recipes").
export const placeWordIsFood = (word, request) => PLACE_IS_ALSO_FOOD.has(fold(word)) && !COUNTRY_CUE.test(fold(request));

// True when the whole request is only that word, read as the food. Callers read it as the food unless the cook framed it as a place.
export const bareFoodWord = (text) => {
  const { text: core } = placeWords(String(text || ''));
  return PLACE_IS_ALSO_FOOD.has(fold(core)) && !COUNTRY_CUE.test(fold(text));
};

function placeOf(text, { shelled = false, raw = '' } = {}) {
  if (PLACE_IS_ALSO_FOOD.has(fold(text)) && !COUNTRY_CUE.test(fold(raw || text))) return null;
  const exact = matchCountry(text);
  const country = exact || (fold(text).split(' ').length === 1 ? cuisinePlace(text) : null);
  if (country) return { kind: 'country', name: country.name, code: country.code, distance: 0 };
  const needle = fold(text);
  const owners = DEMONYM_INDEX.get(needle);
  if (owners?.size === 1) {
    const record = countryByCode([...owners][0]);
    if (record) return { kind: 'country', name: record.name, code: record.code, distance: 0 };
  }
  if (owners?.size > 1) {
    const choices = [...owners].map((code) => countryByCode(code)).filter(Boolean).map((record) => ({ kind: 'country', name: record.name, code: record.code, label: record.name, distance: 0 }));
    if (choices.length > 1) return { clarify: true, choices };
  }
  const city = LOCALITIES.find((item) => [item.name, ...(item.aliases || [])].some((name) => fold(name) === needle));
  if (city) {
    const countryRecord = countryByCode(city.country);
    return { kind: 'city', name: city.name, code: city.country, countryName: countryRecord?.name || '', distance: 0 };
  }
  // A city name is also a common word, so a bare word is read as a city only when the request is phrased as a place request.
  if (!shelled) return null;
  const found = bestCity(text);
  if (!found) return null;
  if (found.ambiguous) {
    const choices = found.ambiguous.map((item) => ({ kind: 'city', name: item.name, code: item.code, countryName: countryByCode(item.code)?.name || '', label: `${item.name}, ${countryByCode(item.code)?.name || item.code}`, distance: 0 }));
    return { clarify: true, choices };
  }
  const record = countryByCode(found.code);
  if (!record) return null;
  return { kind: 'city', name: found.name, code: found.code, countryName: record.name, distance: 0 };
}

function nearPlaces(text) {
  const needle = fold(text);
  if (needle.length < 4) return [];
  const countries = countryDirectory().flatMap((country) => {
    const names = [country.name];
    const direct = matchCountry(country.name);
    return names.map((name) => ({ kind: 'country', name: country.name, code: country.code, label: country.name, distance: distance(needle, fold(name)) }));
  });
  const cities = LOCALITIES.flatMap((city) => [city.name, ...(city.aliases || [])].map((name) => {
    const countryRecord = countryByCode(city.country);
    return { kind: 'city', name: city.name, code: city.country, countryName: countryRecord?.name || '', label: `${city.name}${countryRecord ? `, ${countryRecord.name}` : ''}`, distance: distance(needle, fold(name)) };
  }));
  const head = needle.split(' ')[0];
  const pool = [...countries, ...cities];
  // A four-letter dish prefix is not a country. "Mbon" is two edits from Gabon and one dish prefix from Mbongo.
  const limit = needle.length >= 7 ? 2 : 1;
  const best = pool.filter((item) => item.distance > 0 && (item.distance <= limit || (head.length >= 3 && fold(item.name).startsWith(head) && item.distance <= 4)));
  const seen = new Set();
  return best.sort((a, b) => a.distance - b.distance || a.name.localeCompare(b.name)).filter((item) => {
    const key = `${item.kind}:${item.code}:${item.name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3);
}

// "all recipes from Gambia" is Gambia. "sao polo" is close to more than one place, so it asks.
export function interpretPlaceQuery(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const { text, shelled } = placeWords(raw);
  const exact = placeOf(text, { shelled, raw });
  if (exact?.clarify) return { clarify: true, asked: raw, choices: exact.choices };
  if (exact) return { ...exact, clarify: false, asked: raw };
  const dishes = knownDishNames();
  const asked = fold(text);
  if (dishes.some((name) => {
    const folded = fold(name);
    return folded === asked || (asked.length >= 4 && folded.startsWith(asked)) || folded.split(' ').includes(asked);
  })) return null;
  // A typo of such a word ('turey') is the food too.
  if ([...PLACE_IS_ALSO_FOOD].some((word) => distance(asked, word) <= 1) && !COUNTRY_CUE.test(fold(raw))) return null;
  const near = nearPlaces(text);
  if (!near.length) return null;
  const lead = near[0].distance;
  // A word that is as close to a stored dish as it is to a place is a dish. "Pelau" is one edit from Pilau and from Palau.
  if (asked.length >= 4 && dishes.some((name) => distance(asked, fold(name)) <= lead)) return null;
  const choices = near.filter((item) => item.distance <= lead + 1);
  if (choices.length === 1 && choices[0].distance === 1 && choices[0].kind === 'country') return { ...choices[0], clarify: false, asked: raw, corrected: choices[0].name };
  return { clarify: true, asked: raw, choices };
}

// A world region ("East African food", "Southeast Asian dishes") is a set of countries from the UN M49 geoscheme.
// It is a place request. It never names a dish, and it never claims to list every dish in the region.
const REGION_RULES = [
  [['east africa', 'east african', 'eastern africa', 'eastern african'], 'East Africa', (r) => r[2] === 'Eastern Africa'],
  [['north africa', 'north african', 'northern africa', 'northern african'], 'North Africa', (r) => r[1] === 'Northern Africa'],
  [['southern africa', 'southern african'], 'Southern Africa', (r) => r[2] === 'Southern Africa'],
  [['west africa', 'west african', 'western africa', 'western african'], 'West Africa', (r) => r[2] === 'Western Africa'],
  [['central africa', 'central african', 'middle africa'], 'Central Africa', (r) => r[2] === 'Middle Africa'],
  [['africa', 'african'], 'Africa', (r) => r[0] === 'Africa'],
  [['east asia', 'east asian', 'eastern asia', 'eastern asian'], 'East Asia', (r) => r[1] === 'Eastern Asia'],
  [['south asia', 'south asian', 'southern asia', 'southern asian'], 'South Asia', (r) => r[1] === 'Southern Asia'],
  [['southeast asia', 'southeast asian', 'south east asia', 'south east asian', 'southeastern asia', 'southeastern asian', 'south eastern asia'], 'Southeast Asia', (r) => r[1] === 'South-eastern Asia'],
  [['west asia', 'west asian', 'western asia', 'western asian'], 'Western Asia', (r) => r[1] === 'Western Asia'],
  [['central asia', 'central asian'], 'Central Asia', (r) => r[1] === 'Central Asia'],
  [['asia', 'asian'], 'Asia', (r) => r[0] === 'Asia'],
  [['eastern europe', 'eastern european', 'east europe', 'east european'], 'Eastern Europe', (r) => r[1] === 'Eastern Europe'],
  [['western europe', 'western european', 'west europe', 'west european'], 'Western Europe', (r) => r[1] === 'Western Europe'],
  [['northern europe', 'northern european'], 'Northern Europe', (r) => r[1] === 'Northern Europe'],
  [['southern europe', 'southern european'], 'Southern Europe', (r) => r[1] === 'Southern Europe'],
  [['europe', 'european'], 'Europe', (r) => r[0] === 'Europe'],
  [['caribbean'], 'the Caribbean', (r) => r[2] === 'Caribbean'],
  [['central america', 'central american'], 'Central America', (r) => r[2] === 'Central America'],
  [['south america', 'south american'], 'South America', (r) => r[2] === 'South America'],
  [['latin america', 'latin american'], 'Latin America', (r) => r[1] === 'Latin America and the Caribbean'],
  [['north america', 'north american'], 'North America', (r, code) => r[1] === 'Northern America' || code === 'MX'],
  [['oceania', 'oceanian', 'pacific islands', 'pacific island'], 'Oceania', (r) => r[0] === 'Oceania'],
];
const SCANDINAVIA = new Set(['DK', 'NO', 'SE']);
const NORDIC = new Set(['DK', 'NO', 'SE', 'FI', 'IS']);
// "The Middle East" and "Latin America" have no official country list. These are the common groupings, written out,
// so the answer does not depend on a statistical region. The Caucasus is Western Asia in the UN scheme but is not listed here.
const MIDDLE_EAST = new Set(['AE', 'BH', 'IL', 'IQ', 'IR', 'JO', 'KW', 'LB', 'OM', 'PS', 'QA', 'SA', 'SY', 'TR', 'YE']);
const LATIN_AMERICA = new Set(['AR', 'BO', 'BR', 'CL', 'CO', 'CR', 'CU', 'DO', 'EC', 'GT', 'HN', 'MX', 'NI', 'PA', 'PE', 'PR', 'PY', 'SV', 'UY', 'VE']);
const BALKANS = new Set(['AL', 'BA', 'BG', 'HR', 'ME', 'MK', 'RO', 'RS', 'SI', 'XK', 'GR']);
REGION_RULES.push([['middle east', 'middle eastern'], 'the Middle East', (r, code) => MIDDLE_EAST.has(code)]);
REGION_RULES.push([['latin america', 'latin american', 'south of the border'], 'Latin America', (r, code) => LATIN_AMERICA.has(code)]);
REGION_RULES.push([['caribbean', 'west indian', 'west indies'], 'the Caribbean', (r) => r[2] === 'Caribbean']);
REGION_RULES.push([['balkan', 'balkans'], 'the Balkans', (r, code) => BALKANS.has(code)]);
REGION_RULES.push([['pacific island', 'pacific islands', 'pacific islander', 'polynesian', 'melanesian', 'micronesian'], 'the Pacific Islands', (r, code) => r[0] === 'Oceania' && code !== 'AU' && code !== 'NZ']);
REGION_RULES.push([['oceania', 'oceanian'], 'Oceania', (r) => r[0] === 'Oceania']);
REGION_RULES.push([['scandinavia', 'scandinavian'], 'Scandinavia', (r, code) => SCANDINAVIA.has(code)]);
REGION_RULES.push([['nordic'], 'the Nordic countries', (r, code) => NORDIC.has(code)]);
const REGION_BY_PHRASE = new Map(REGION_RULES.flatMap((rule) => rule[0].map((phrase) => [phrase, rule])));

export function interpretRegionQuery(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const { text } = placeWords(raw);
  const rule = REGION_BY_PHRASE.get(fold(text));
  if (!rule) return null;
  const codes = Object.entries(COUNTRY_REGIONS).filter(([code, record]) => rule[2](record, code)).map(([code]) => code);
  if (!codes.length) return null;
  return { kind: 'region', name: rule[1], codes, asked: raw };
}
