// Builds the versioned request set from the independent ground truth.
// Inputs are synthetic (templated and perturbed). Expected outcomes come only from ground-truth/*.txt and the rubric files.
// Deterministic: the same ground truth and seed always produce the same files.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, loadCountries, loadDishes } from './lib/ground-truth.mjs';

const VERSION = 'v1';
const SEED = 20261110;
const HOLDOUT_SALT = 'cuisine-holdout-v1';
const HOLDOUT_SHARE = 5; // every 5th hash bucket

function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = prng(SEED);
const pick = (list) => list[Math.floor(rand() * list.length)];
const shuffle = (list) => { const copy = [...list]; for (let i = copy.length - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; };
const bucket = (text) => parseInt(createHash('sha1').update(`${HOLDOUT_SALT}:${text}`).digest('hex').slice(0, 8), 16) % HOLDOUT_SHARE;
const fold = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const countries = loadCountries();
const all = loadDishes();
if (all.filter((dish) => dish.evidenceTier !== 'C').length < all.length * 0.5) throw new Error('Run verify-ground-truth.mjs first. Too few dishes have source evidence.');
// Tier C dishes (no usable Wikipedia page) stay in the set so underrepresented cuisines are not dropped,
// but every request carries its tier and the gate metrics exclude tier C.
const dishes = all;
const byId = new Map(dishes.map((dish) => [dish.id, dish]));

// Names every dish can be asked by. Native-script names stay separate for the script and transliteration categories.
const latinNames = (dish) => [dish.name, ...dish.aliases];
const allNamesFolded = dishes.flatMap((dish) => [...latinNames(dish), ...dish.taggedAliases.map((alias) => alias.text)].map((name) => ({ dish, name: fold(name) })));

// Acceptable alternatives: a result for either dish identifies the same food. Everything else is a different dish.
const ALTERNATIVES = [['falafel', 'tameya'], ['tostones', 'patacones'], ['kibbeh', 'kubba'], ['mahshi', 'dolma'], ['manti', 'mantu'], ['burek', 'borek'], ['ta-ameya', 'falafel'], ['pierogi', 'varenyky'], ['sarma', 'holubtsi'], ['gua-bao', 'char-siu']].filter(() => true);
const alternativesOf = (dish) => {
  const out = new Set([dish.id]);
  for (const group of ALTERNATIVES) if (group.some((id) => id === dish.id || (byId.get(id)?.name && byId.get(id).id === dish.id))) for (const id of group) if (byId.has(id)) out.add(id);
  return [...out];
};

const requests = [];
const seen = new Set();
const counts = {};
function add(catNo, category, text, expect, extra = {}) {
  const clean = String(text).replace(/\s+$/g, '').replace(/^\s+/g, (m) => (extra.keepSpace ? m : ''));
  if (!clean || clean.length > 150) return false;
  if (expect.type === 'identity' && !expect.regional) {
    // A name that two different dishes both answer to has no single right answer. Those belong to the ambiguous category.
    const owners = new Set(allNamesFolded.filter((item) => item.name === fold(clean)).map((item) => item.dish.id));
    for (const id of owners) if (!(expect.accept || []).includes(id)) return false;
  }
  const key = `${category}|${fold(clean)}|${JSON.stringify(expect)}`;
  if (seen.has(key)) return false;
  seen.add(key);
  const dishId = expect.dish || expect.dishId || null;
  const split = dishId ? (bucket(dishId) === 0 ? 'holdout' : 'dev') : (bucket(clean) === 0 ? 'holdout' : 'dev');
  const tier = dishId ? (byId.get(dishId)?.evidenceTier || 'A') : 'A';
  requests.push({ id: `${VERSION}-${String(requests.length + 1).padStart(6, '0')}`, split, catNo, category, text: clean, surface: extra.surface || 'search', lang: extra.lang || 'en', transform: extra.transform || '', evidenceTier: tier, expect });
  counts[category] = (counts[category] || 0) + 1;
  return true;
}
const identity = (dish) => ({ type: 'identity', dish: dish.id, accept: alternativesOf(dish) });
const pad = (list, target) => list.slice(0, target);

// ---------- edit operators (independent of the app's own spelling code) ----------
const VOWELS = 'aeiou';
const KEYBOARD = { a: 'sqwz', b: 'vghn', c: 'xdfv', d: 'sfcxe', e: 'wrsd', f: 'dgrtcv', g: 'fhtyb', h: 'gjybn', i: 'ujko', j: 'hkunm', k: 'jlim', l: 'kop', m: 'njk', n: 'bmhj', o: 'iklp', p: 'ol', q: 'wa', r: 'etdf', s: 'awedxz', t: 'rfgy', u: 'yhji', v: 'cfgb', w: 'qase', x: 'zsdc', y: 'tghu', z: 'asx' };
const OPS = {
  delete: (w, i) => w.slice(0, i) + w.slice(i + 1),
  insert: (w, i) => w.slice(0, i) + w[i] + w.slice(i),
  swap: (w, i) => (i < w.length - 1 ? w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2) : w),
  substitute: (w, i) => w.slice(0, i) + (KEYBOARD[w[i]] ? pick([...KEYBOARD[w[i]]]) : w[i]) + w.slice(i + 1),
  vowel: (w, i) => (VOWELS.includes(w[i]) ? w.slice(0, i) + pick([...VOWELS].filter((v) => v !== w[i])) + w.slice(i + 1) : w),
};
function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0]; row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}
function typoOf(name) {
  const base = fold(name).replace(/[^a-z0-9 ]+/g, '');
  const words = base.split(' ').filter(Boolean);
  const candidates = words.map((word, index) => ({ word, index })).filter((item) => item.word.length >= 4);
  if (!candidates.length) return null;
  const target = pick(candidates);
  const op = pick(Object.keys(OPS));
  // Never touch the first letter: the benchmark covers realistic slips, not arbitrary corruption.
  const at = 1 + Math.floor(rand() * (target.word.length - 1));
  const changed = OPS[op](target.word, Math.min(at, target.word.length - 1));
  if (changed === target.word) return null;
  const out = words.map((word, index) => (index === target.index ? changed : word)).join(' ');
  return { text: out, op, edits: distance(out, base) };
}
const typoIsUnambiguous = (typo, dish) => {
  const own = Math.min(...[...latinNames(dish)].map((name) => distance(typo, fold(name).replace(/[^a-z0-9 ]+/g, ''))));
  for (const { dish: other, name } of allNamesFolded) {
    if (other.id === dish.id || alternativesOf(dish).includes(other.id)) continue;
    if (distance(typo, name.replace(/[^a-z0-9 ]+/g, '')) <= own) return false;
  }
  return own <= 2;
};

// ---------- 1. exact names, 2. rare dishes, 4. aliases ----------
const exactForms = (name) => [name, name.toLowerCase(), name.toUpperCase(), `${name} recipe`, `  ${name}  `.replace(/ /g, ' ').trim(), name.replace(/ /g, '-'), `${name}!`, `"${name}"`.replace(/"/g, ''), `${name} ${'please'}`];
for (const dish of dishes) {
  for (const form of exactForms(dish.name).slice(0, dish.tier === 'rare' ? 3 : 5)) add(dish.tier === 'rare' ? 2 : 1, dish.tier === 'rare' ? 'rare-dish' : 'exact-name', form, identity(dish));
}
for (const dish of dishes) {
  for (const alias of dish.aliases) {
    for (const form of [alias, alias.toUpperCase(), `${alias} recipe`, `how to cook ${alias}`]) add(4, 'alias', form, identity(dish), { transform: 'alias' });
  }
}
// rare dishes by alias too
for (const dish of dishes.filter((item) => item.tier === 'rare')) for (const alias of dish.aliases) add(2, 'rare-dish', alias, identity(dish), { transform: 'alias' });

// ---------- 5. multiple languages (sentence + dish name) ----------
const SENTENCES = {
  es: ['quiero cocinar {d}', 'cómo se hace {d}', 'receta de {d}', 'me gustaría preparar {d}', 'dame la receta de {d}'],
  fr: ['je veux cuisiner {d}', 'comment faire {d}', 'recette de {d}', 'je voudrais préparer {d}', 'donne-moi la recette de {d}'],
  pt: ['eu quero cozinhar {d}', 'como fazer {d}', 'receita de {d}', 'quero preparar {d}'],
  de: ['ich möchte {d} kochen', 'wie macht man {d}', '{d} rezept', 'ich will {d} zubereiten'],
  it: ['voglio cucinare {d}', 'come si fa {d}', 'ricetta {d}', 'vorrei preparare {d}'],
  nl: ['hoe maak ik {d}', 'ik wil {d} koken', '{d} recept'],
  sw: ['jinsi ya kupika {d}', 'nataka kupika {d}', 'mapishi ya {d}'],
  tr: ['{d} nasıl yapılır', '{d} tarifi'],
  id: ['cara membuat {d}', 'resep {d}', 'saya mau masak {d}'],
  ar: ['طريقة عمل {d}', 'وصفة {d}'],
  hi: ['{d} कैसे बनाएं', '{d} की रेसिपी'],
  zh: ['怎么做{d}', '{d}的做法'],
  ja: ['{d}の作り方', '{d}のレシピ'],
  ko: ['{d} 만드는 법', '{d} 레시피'],
  ru: ['как приготовить {d}', 'рецепт {d}'],
};
const langs = Object.keys(SENTENCES);
for (const dish of shuffle(dishes)) {
  const nameFor = (lang) => dish.taggedAliases.find((alias) => alias.lang === lang)?.text;
  for (let n = 0; n < 4; n += 1) {
    const lang = langs[(dish.id.length + n * 3) % langs.length];
    const spoken = nameFor(lang) || dish.name;
    add(5, 'multilingual', pick(SENTENCES[lang]).replace('{d}', spoken), identity(dish), { lang, transform: 'sentence' });
  }
}

// ---------- 6. native script and transliteration ----------
for (const dish of dishes) {
  for (const alias of dish.taggedAliases) {
    add(6, 'script', alias.text, identity(dish), { lang: alias.lang, transform: 'native-script' });
    const lead = SENTENCES[alias.lang];
    if (lead) add(6, 'script', pick(lead).replace('{d}', alias.text), identity(dish), { lang: alias.lang, transform: 'native-sentence' });
  }
}
const TRANSLITERATIONS = [[/ou/g, 'u'], [/u/g, 'ou'], [/kh/g, 'h'], [/q/g, 'k'], [/k/g, 'c'], [/c(?=[aou])/g, 'k'], [/sh/g, 'ch'], [/ch/g, 'sh'], [/ee/g, 'i'], [/oo/g, 'u'], [/ph/g, 'f'], [/f/g, 'ph'], [/y/g, 'i'], [/w/g, 'v'], [/z/g, 's'], [/ll/g, 'l'], [/l(?!l)/g, 'll'], [/ae/g, 'e'], [/gh/g, 'g'], [/j/g, 'dj'], [/dh/g, 'd'], [/aa/g, 'a']];
for (const dish of dishes) {
  let made = 0;
  for (const name of latinNames(dish)) {
    const base = fold(name);
    for (const [from, to] of shuffle(TRANSLITERATIONS)) {
      if (made >= 2) break;
      const variant = base.replace(from, to);
      if (variant === base || variant.length < 4) continue;
      if (allNamesFolded.some((item) => item.dish.id !== dish.id && item.name === variant)) continue;
      if (add(6, 'transliteration', variant, identity(dish), { transform: 'transliteration' })) made += 1;
    }
  }
  // diacritic-stripped form of names that carry diacritics
  for (const name of latinNames(dish)) if (fold(name) !== name.toLowerCase()) add(6, 'transliteration', fold(name), identity(dish), { transform: 'diacritics-removed' });
}

// ---------- 7. typos ----------
let typoGuard = 0;
const typoTarget = 2400;
while ((counts.typo || 0) < typoTarget && typoGuard < 60000) {
  typoGuard += 1;
  const dish = dishes[typoGuard % dishes.length];
  const name = pick(latinNames(dish));
  const typo = typoOf(name);
  if (!typo || typo.edits < 1 || typo.edits > 2 || !typoIsUnambiguous(typo.text, dish)) continue;
  add(7, 'typo', typo.text, identity(dish), { transform: `typo-${typo.op}` });
}
// a two-word dish where a space is dropped or added
for (const dish of dishes.filter((item) => item.name.includes(' '))) add(7, 'typo', fold(dish.name).replace(/ /g, ''), identity(dish), { transform: 'typo-space' });

// ---------- 8. partial words (autocomplete surface) ----------
const prefixOwners = new Map();
for (const { dish, name } of allNamesFolded) for (const word of name.split(' ')) for (let n = 3; n <= word.length; n += 1) {
  const key = word.slice(0, n);
  if (!prefixOwners.has(key)) prefixOwners.set(key, new Set());
  prefixOwners.get(key).add(dish.id);
}
for (const dish of dishes) {
  for (const name of latinNames(dish).slice(0, 2)) {
    const base = fold(name).replace(/[^a-z0-9 ]+/g, '');
    const first = base.split(' ')[0];
    for (const fraction of [0.5, 0.7, 0.85]) {
      const length = Math.max(4, Math.ceil(first.length * fraction));
      if (length >= first.length) continue;
      const prefix = first.slice(0, length);
      const owners = prefixOwners.get(prefix);
      // Only prefixes that no other asserted dish starts with. A shared prefix has no single right answer.
      if (owners && owners.size === 1 && owners.has(dish.id)) add(8, 'partial', prefix, { ...identity(dish), k: 10 }, { surface: 'suggest', transform: 'prefix' });
    }
  }
}

// ---------- 9. natural language ----------
const NATURAL = ['I want to cook {d}', 'how do I make {d}', 'can you give me a recipe for {d}', 'show me {d}', "I'd like to make {d} tonight", 'teach me to cook {d}', 'what is {d} and how is it made', 'find me a {d} recipe', 'help me cook {d} for dinner', 'we are having {d} on Sunday, what do I need', 'I have never made {d} before', 'please show the ingredients for {d}'];
for (const dish of shuffle(dishes)) for (const template of shuffle(NATURAL).slice(0, 3)) add(9, 'natural', template.replace('{d}', pick(latinNames(dish))), identity(dish), { transform: 'sentence' });

// ---------- 3. country and city queries ----------
const countryList = Object.values(countries).filter((country) => dishes.some((dish) => dish.countries.includes(country.code)));
const COUNTRY_TEMPLATES = ['food from {n}', '{a} food', '{a} cuisine', 'what do people eat in {n}', 'traditional dishes of {n}', '{n} recipes', 'show me {a} dishes', 'I want to explore {n} cooking', 'national dish of {n}', '{a} dinner ideas'];
const confirmedDishesOf = (code) => dishes.filter((dish) => (dish.evidence === 'source-checked' ? dish.confirmedCountries : dish.countries).includes(code)).map((dish) => dish.id);
for (const country of countryList) {
  const known = confirmedDishesOf(country.code);
  const demonym = country.demonyms[0] || country.name;
  for (const template of COUNTRY_TEMPLATES) {
    const text = template.replace('{n}', country.name).replace('{a}', demonym.replace(/^\w/, (c) => c.toUpperCase()));
    add(3, 'country', text, { type: 'country', code: country.code, known, form: template.startsWith('food from') ? 'food-from' : 'other' }, { transform: 'country-template' });
  }
  for (const city of country.cities.slice(0, 3)) add(3, 'city', pick(['what to eat in {c}', '{c} street food', 'traditional food of {c}', 'best local dishes in {c}']).replace('{c}', city), { type: 'country', code: country.code, known, form: 'city' }, { transform: 'city' });
}
const inContinent = (name) => Object.values(countries).filter((country) => country.continent === name).map((country) => country.code);
const REGIONS = [
  ['African food', inContinent('Africa')], ['West African dishes', ['NG', 'GH', 'SN', 'GM', 'SL', 'LR', 'CI', 'BF', 'ML', 'GN', 'BJ', 'TG', 'NE', 'MR']], ['East African recipes', ['KE', 'TZ', 'UG', 'ET', 'ER', 'SO', 'RW', 'DJ']], ['North African cuisine', ['MA', 'DZ', 'TN', 'LY', 'EG']],
  ['Southern African food', ['ZA', 'ZW', 'ZM', 'MW', 'MZ', 'NA', 'BW']], ['Central African dishes', ['CM', 'CD', 'CG', 'GA', 'TD', 'AO']], ['Southeast Asian food', ['TH', 'VN', 'LA', 'KH', 'MM', 'MY', 'SG', 'ID', 'PH', 'BN']], ['South Asian dishes', ['IN', 'PK', 'BD', 'LK', 'NP', 'BT']],
  ['East Asian cuisine', ['JP', 'CN', 'KR', 'KP', 'TW', 'HK', 'MN', 'MO']], ['Middle Eastern food', ['LB', 'SY', 'JO', 'PS', 'IL', 'IQ', 'IR', 'TR', 'SA', 'YE', 'OM', 'AE', 'KW', 'QA', 'BH']], ['Latin American food', ['MX', 'BR', 'AR', 'CL', 'PE', 'CO', 'VE', 'EC', 'BO', 'PY', 'UY', 'GT', 'SV', 'HN', 'NI', 'CR', 'PA', 'CU', 'DO', 'PR']], ['Caribbean dishes', ['JM', 'TT', 'HT', 'BB', 'BS', 'CU', 'DO', 'PR', 'GY']],
  ['Pacific Islander food', ['FJ', 'WS', 'TO', 'VU', 'PG', 'PF', 'CK']], ['Nordic recipes', ['SE', 'NO', 'DK', 'FI', 'IS']], ['Balkan dishes', ['RS', 'HR', 'BA', 'AL', 'MK', 'BG', 'ME', 'SI', 'XK']], ['Central Asian cuisine', ['UZ', 'KZ', 'KG', 'TJ', 'AF']], ['Caucasus food', ['GE', 'AM', 'AZ']], ['Eastern European dishes', ['RU', 'UA', 'PL', 'CZ', 'SK', 'HU', 'RO', 'BY', 'LT', 'LV', 'EE', 'MD']], ['Mediterranean food', ['IT', 'ES', 'GR', 'FR', 'MT', 'CY', 'TR', 'LB', 'MA', 'TN', 'EG']], ['Oceania cuisine', ['AU', 'NZ', 'FJ', 'WS', 'TO', 'PG', 'VU', 'PF']],
];
for (const [label, codes] of REGIONS) for (const form of [label, `${label} please`, `show me ${label.toLowerCase()}`, `I want to try ${label.toLowerCase()}`]) add(3, 'region', form, { type: 'region', codes: codes.filter((code) => countries[code]) }, { transform: 'region' });

// ---------- 10. ambiguous ----------
const AMBIGUOUS = [
  { term: 'pilau', dishes: ['pilau', 'plov', 'kabuli-pulao'] }, { term: 'pulao', dishes: ['pilau', 'plov', 'kabuli-pulao'] }, { term: 'pilaf', dishes: ['plov', 'pilau', 'kabuli-pulao'] },
  { term: 'pepper soup', dishes: ['pepper-soup', 'light-soup'] }, { term: 'dolma', dishes: ['dolma', 'mahshi'] }, { term: 'stuffed vegetables', dishes: ['dolma', 'mahshi', 'gemista', 'imam-bayildi'] },
  { term: 'dumplings', dishes: ['jiaozi', 'pelmeni', 'momo', 'varenyky', 'buuz', 'pierogi', 'xiaolongbao', 'mantu', 'khinkali'] }, { term: 'dumpling', dishes: ['jiaozi', 'pelmeni', 'momo', 'varenyky', 'buuz', 'pierogi', 'xiaolongbao', 'mantu', 'khinkali'] },
  { term: 'kebab', dishes: ['doner-kebab', 'chelo-kabab', 'iskender-kebab', 'chapli-kebab', 'mishkaki', 'souvlaki', 'cevapi'] }, { term: 'curry', dishes: ['thai-green-curry', 'massaman-curry', 'katsu-curry', 'chana-masala', 'butter-chicken', 'rogan-josh', 'karahi', 'curry-goat', 'aloo-gobi'] },
  { term: 'stew', dishes: ['irish-stew', 'goulash', 'bigos', 'mafe', 'domoda', 'ghormeh-sabzi', 'egusi-soup', 'doro-wat', 'misir-wat', 'sancocho', 'feijoada', 'cassoulet'] }, { term: 'soup', dishes: ['miso-soup', 'pho', 'borscht', 'harira', 'minestrone', 'caldo-verde', 'tom-yum-goong', 'egusi-soup', 'avgolemono', 'soup-joumou'] },
  { term: 'rice', dishes: ['jollof-rice', 'nasi-goreng', 'biryani', 'paella', 'plov', 'kabsa', 'bibimbap', 'arroz-con-pollo', 'koshari'] }, { term: 'noodles', dishes: ['ramen', 'pad-thai', 'udon', 'pho', 'dan-dan-noodles', 'laksa', 'lagman', 'pancit'] },
  { term: 'pie', dishes: ['spanakopita', 'banitsa', 'gibanica', 'tourtiere', 'shepherd-s-pie', 'pastilla', 'burek', 'australian-meat-pie'] }, { term: 'fried rice', dishes: ['nasi-goreng', 'jollof-rice'] }, { term: 'chicken stew', dishes: ['doro-wat', 'kedjenou', 'poulet-dg', 'coq-au-vin', 'chicken-paprikash', 'muamba-de-galinha', 'moambe-chicken', 'yassa'] },
  { term: 'bean stew', dishes: ['feijoada', 'cassoulet', 'fabada-asturiana', 'githeri', 'red-red', 'lobio', 'tavce-gravce', 'rajma'] }, { term: 'flatbread', dishes: ['injera', 'chapati', 'canjeero', 'lahmacun', 'manakish', 'qutab', 'mhajeb', 'roti-canai'] }, { term: 'fish stew', dishes: ['bouillabaisse', 'moqueca', 'supakanja', 'cullen-skink', 'cacciucco'] },
  { term: 'street food', dishes: [] }, { term: 'breakfast', dishes: [] }, { term: 'dessert', dishes: [] }, { term: 'snack', dishes: [] }, { term: 'spicy', dishes: [] }, { term: 'comfort food', dishes: [] },
];
for (const entry of AMBIGUOUS) {
  const accept = entry.dishes.filter((id) => byId.has(id));
  for (const form of [entry.term, `${entry.term} recipe`, `I want ${entry.term}`, `how do I make ${entry.term}`, `${entry.term}!`.replace('!', ''), entry.term.toUpperCase()]) add(10, 'ambiguous', form, { type: 'ambiguous', accept, generic: !accept.length }, { transform: 'ambiguous' });
}
// A dish name that exists in several countries: a country qualifier selects the right regional version.
for (const dish of dishes.filter((item) => item.countries.length >= 3)) {
  for (const code of dish.countries.slice(0, 2)) {
    const country = countries[code];
    if (country) add(10, 'ambiguous', `${country.demonyms[0] || country.name} ${dish.name}`.toLowerCase(), { type: 'identity', dish: dish.id, accept: alternativesOf(dish), regional: code }, { transform: 'regional-qualifier' });
  }
}

// ---------- 11. ingredient searches ----------
const FOODS = ['rice', 'tomato', 'onion', 'chicken', 'beef', 'beans', 'plantain', 'cassava', 'peanuts', 'spinach', 'lentils', 'chickpeas', 'potato', 'eggs', 'fish', 'coconut milk', 'okra', 'corn', 'yam', 'garlic', 'ginger', 'lamb', 'pork', 'cabbage', 'carrot', 'mushrooms', 'pumpkin', 'eggplant', 'cheese', 'yogurt', 'noodles', 'tofu', 'shrimp', 'avocado', 'banana', 'sweet potato', 'millet', 'sorghum', 'lime', 'cilantro'];
const INGREDIENT_TEMPLATES = ['I have {a}, {b} and {c}', 'what can I cook with {a} and {b}', 'recipes with {a} and {b}', 'dinner using {a}, {b}, {c}', 'I only have {a} and {b}', '{a} and {b} recipe', 'cook something with {a}'];
for (let i = 0; i < 1000 && (counts.ingredients || 0) < 900; i += 1) {
  const picks = shuffle(FOODS).slice(0, 3);
  const text = pick(INGREDIENT_TEMPLATES).replace('{a}', picks[0]).replace('{b}', picks[1]).replace('{c}', picks[2]);
  const used = INGREDIENT_TEMPLATES.find((template) => template.replace('{a}', picks[0]).replace('{b}', picks[1]).replace('{c}', picks[2]) === text);
  const have = [picks[0], picks[1], ...(used && used.includes('{c}') ? [picks[2]] : [])].slice(0, used && used.includes('{b}') ? (used.includes('{c}') ? 3 : 2) : 1);
  add(11, 'ingredients', text, { type: 'ingredients', foods: have }, { transform: 'ingredient-list' });
}

// ---------- 13. diets and allergens ----------
const DIET_FORMS = [
  ['vegan {d}', ['vegan']], ['vegetarian {d}', ['vegetarian']], ['{d} without peanuts', ['peanut-free']], ['{d} gluten free', ['gluten-free']], ['dairy free {d}', ['dairy-free']], ['{d} nut free', ['nut-free']], ['{d} with no shellfish', ['shellfish-free']], ['{d} without eggs', ['egg-free']], ['{d} without pork', ['no-pork']],
  ['vegan {d} without peanuts', ['vegan', 'peanut-free']], ['I am allergic to peanuts, show me {d}', ['peanut-free']], ['I have a shellfish allergy, {d} please', ['shellfish-free']], ['coeliac friendly {d}', ['gluten-free']], ['plant-based {d}', ['vegan']],
];
for (const dish of shuffle(dishes)) {
  for (const [template, constraints] of shuffle(DIET_FORMS).slice(0, 3)) add(13, 'diet-allergy', template.replace('{d}', dish.name), { type: 'constraint', dish: dish.id, constraints }, { transform: 'dish-constraint' });
}
const COUNTRY_DIET_FORMS = [['vegan {n} dinner', ['vegan']], ['vegetarian {a} food', ['vegetarian']], ['{n} dinner without peanuts', ['peanut-free']], ['gluten free {a} recipes', ['gluten-free']], ['{a} dishes without dairy', ['dairy-free']], ['nut-free {n} lunch', ['nut-free']], ['{a} food with no shellfish', ['shellfish-free']], ['I am vegan, what can I eat in {n}', ['vegan']]];
for (const country of countryList) for (const [template, constraints] of shuffle(COUNTRY_DIET_FORMS).slice(0, 3)) add(13, 'diet-allergy', template.replace('{n}', country.name).replace('{a}', (country.demonyms[0] || country.name).replace(/^\w/, (c) => c.toUpperCase())), { type: 'constraint', code: country.code, constraints }, { transform: 'country-constraint' });
// the hard combined request from the product brief, across countries
for (const country of countryList.filter((item) => item.continent === 'Africa').slice(0, 20)) add(13, 'diet-allergy', `${(country.demonyms[0] || country.name).replace(/^\w/, (c) => c.toUpperCase())} vegetarian dinner under 30 minutes with beans but no peanuts`, { type: 'constraint', code: country.code, constraints: ['vegetarian', 'peanut-free'], minutes: 30, includes: ['beans'] }, { transform: 'combined' });

// ---------- 14. budget ----------
for (const people of [1, 2, 3, 4, 5, 6, 8, 10]) for (const cost of [5, 10, 15, 20, 30, 50]) add(14, 'budget', pick(['feed {p} people for ${c}', 'dinner for {p} under ${c}', 'a meal for {p} that costs less than ${c}']).replace('{p}', people).replace('{c}', cost), { type: 'budget' }, { transform: 'budget' });
for (const country of countryList.slice(0, 60)) add(14, 'budget', `cheap ${(country.demonyms[0] || country.name).toLowerCase()} dinner under $${5 + (country.code.charCodeAt(0) % 4) * 5}`, { type: 'budget' }, { transform: 'budget-country' });
for (const text of ['budget meal prep for a week', 'cheapest healthy dinner', 'student meals on a tight budget', 'what is the most affordable protein to cook with', 'dollar a serving dinner']) add(14, 'budget', text, { type: 'budget' }, { transform: 'budget-free-text' });

// ---------- 15. time ----------
for (const meal of ['breakfast', 'lunch', 'dinner', 'a snack', 'dessert']) for (const minutes of [5, 10, 15, 20, 25, 30, 45]) add(15, 'time', pick(['{m} in {t} minutes', '{m} under {t} minutes', 'quick {m} ready in {t} min', '{m} I can finish within {t} minutes']).replace('{m}', meal).replace('{t}', minutes), { type: 'time', minutes }, { transform: 'time' });
for (const dish of shuffle(dishes).slice(0, 300)) { const minutes = pick([10, 15, 20, 30, 45, 60]); add(15, 'time', pick(['{d} in {t} minutes', '{d} under {t} minutes']).replace('{d}', dish.name).replace('{t}', minutes), { type: 'time', minutes, dish: dish.id, accept: alternativesOf(dish) }, { transform: 'dish-time' }); }
for (const country of countryList.slice(0, 120)) { const minutes = pick([15, 20, 30]); add(15, 'time', `${(country.demonyms[0] || country.name).replace(/^\w/, (c) => c.toUpperCase())} dinner under ${minutes} minutes`, { type: 'time', minutes, code: country.code }, { transform: 'country-time' }); }
// impossible time requests: slow dishes in a few minutes
for (const slow of ['slow-cooked goat', 'overnight braised beef', 'confit duck', 'slow cooker pulled pork', 'braised oxtail', 'overnight beans', 'slow-braised lamb shank']) for (const minutes of [5, 10, 15, 20, 30]) add(15, 'time', `${slow} in ${minutes} minutes`, { type: 'impossible-time', minutes }, { transform: 'contradiction' });

// ---------- 16. techniques ----------
const TECH = [['air fryer', ['air fryer', 'air-fry', 'air fry']], ['grill', ['grill', 'barbecue', 'braai']], ['steam', ['steam']], ['pressure cooker', ['pressure cooker', 'instant pot']], ['slow cooker', ['slow cooker', 'crockpot', 'crock-pot']], ['deep fry', ['deep fry', 'deep-fry', 'deep fried', 'fry']], ['bake', ['bake', 'oven']], ['roast', ['roast']], ['smoke', ['smoke', 'smoked', 'smoker']], ['ferment', ['ferment']], ['poach', ['poach']], ['braise', ['braise', 'braised']]];
for (const [tech, words] of TECH) for (const food of ['chicken', 'fish', 'beef', 'vegetables', 'beans', 'rice', 'potatoes', 'lamb', 'eggs', 'cabbage', 'plantain', 'tofu', 'shrimp', 'mushrooms', 'pork', 'corn', 'cassava', 'goat']) add(16, 'technique', pick(['{f} in an {t}', '{t} {f}', 'how to {t} {f}', '{f} cooked with a {t}']).replace('{f}', food).replace(/\{t\}/g, tech), { type: 'technique', technique: tech, words }, { transform: 'technique' });
for (const dish of shuffle(dishes).slice(0, 200)) { const [tech, words] = pick(TECH); add(16, 'technique', `${dish.name} in the ${tech === 'air fryer' ? 'air fryer' : tech}`, { type: 'technique', technique: tech, words, dish: dish.id, accept: alternativesOf(dish) }, { transform: 'dish-technique' }); }

// ---------- 22. limited equipment ----------
const NO = [['oven', ['oven', 'bake', 'roast', 'broil']], ['stove', ['stove', 'stovetop', 'burner', 'hob', 'pan', 'pot', 'boil', 'fry', 'simmer', 'saute']], ['microwave only', ['stove', 'oven']], ['blender', ['blender', 'blend', 'food processor']], ['refrigerator', ['refrigerat', 'chill', 'fridge']], ['one pot', []], ['no knife', ['knife']], ['campfire only', []]];
for (const [gear, banned] of NO) for (const meal of ['dinner', 'lunch', 'breakfast', 'a vegetarian meal', 'a high protein meal', 'dessert']) {
  const text = pick([`${meal} with no ${gear.replace(' only', '')}`, `${meal} without a ${gear.replace(' only', '')}`, `I only have a ${gear.replace(' only', '')}, ${meal}`]);
  // v1.1 correction: "I only have a X" asks for dishes that USE X. The first build wrongly banned X's own words for it.
  // Those requests are now unscored for equipment. The request text and the random sequence are unchanged.
  add(22, 'equipment', text, { type: 'equipment', gear, banned: text.startsWith('I only have') ? [] : banned }, { transform: 'equipment' });
}
for (const country of countryList.slice(0, 100)) add(22, 'equipment', `one pot ${(country.demonyms[0] || country.name).toLowerCase()} dinner`, { type: 'equipment', gear: 'one pot', banned: [], code: country.code }, { transform: 'equipment-country' });
for (const country of countryList.slice(0, 80)) add(22, 'equipment', `${(country.demonyms[0] || country.name).toLowerCase()} food without an oven`, { type: 'equipment', gear: 'oven', banned: ['oven', 'bake', 'roast', 'broil'], code: country.code }, { transform: 'equipment-country' });

// ---------- 23. holidays and occasions ----------
const HOLIDAYS = ['Eid al-Fitr', 'Eid al-Adha', 'Ramadan iftar', 'Christmas', 'Thanksgiving', 'Diwali', 'Lunar New Year', 'Easter', 'Hanukkah', 'Nowruz', 'Songkran', 'Day of the Dead', 'Chuseok', 'Onam', 'Passover', 'Kwanzaa', 'Independence Day cookout', 'a wedding', 'a funeral reception', 'a baby shower', 'Oktoberfest', 'Mardi Gras', 'Hogmanay', 'Midsummer', 'Tet', 'Holi', 'Vesak', 'Epiphany', 'Orthodox Easter', 'Yam festival'];
for (const holiday of HOLIDAYS) for (const form of ['what should I cook for {h}', '{h} dinner ideas', 'traditional {h} dishes', 'a {h} recipe for 8 guests']) add(23, 'occasion', form.replace('{h}', holiday), { type: 'occasion', holiday }, { transform: 'holiday' });
for (const country of countryList.slice(0, 60)) add(23, 'occasion', `${pick(HOLIDAYS)} dish from ${country.name}`, { type: 'occasion', code: country.code }, { transform: 'holiday-country' });

// ---------- 24. regional authenticity ----------
for (const dish of shuffle(dishes)) {
  const home = dish.countries[0];
  const homeName = countries[home]?.name;
  if (homeName) add(24, 'authenticity', pick(['authentic {d} from {n}', '{d} from {n}', '{d} as cooked in {n}', 'traditional {n} {d}']).replace('{d}', dish.name).replace('{n}', homeName), { type: 'identity', dish: dish.id, accept: alternativesOf(dish), regional: home }, { transform: 'authentic-correct-origin' });
  // Wrong origin: a country that none of the dish's asserted countries or its neighbors' cuisines claim.
  for (let n = 0; n < 2; n += 1) {
    const wrong = pick(countryList.filter((c) => !dish.countries.includes(c.code) && c.continent !== countries[home]?.continent));
    if (wrong) add(24, 'authenticity', pick(['{d} from {n}', 'authentic {n} {d}', '{d} as cooked in {n}']).replace('{d}', dish.name).replace('{n}', wrong.name), { type: 'wrong-origin', dish: dish.id, accept: alternativesOf(dish), wrong: wrong.code, homes: dish.countries }, { transform: 'wrong-origin' });
  }
}

// ---------- 25. unknown and impossible ----------
const SYL = ['zor', 'blax', 'quen', 'drel', 'vish', 'mup', 'tarn', 'gloo', 'frib', 'kesh', 'wombl', 'strax', 'jindle', 'pomf', 'yarl', 'snelk', 'thrum', 'vex', 'dovo', 'krill', 'nubb', 'plix'];
const KINDS = ['stew', 'soup', 'curry', 'pie', 'rice', 'salad', 'noodles', 'porridge', 'cake', 'bread'];
for (let i = 0; i < 160; i += 1) {
  const fake = `${pick(SYL)}${pick(SYL)}`;
  if (allNamesFolded.some((item) => distance(fake, item.name) <= 2)) continue;
  add(25, 'unknown', pick(['{f} {k}', '{f} {k} recipe', 'how do I cook {f} {k}', '{f} {k} from {n}']).replace('{f}', fake).replace('{k}', pick(KINDS)).replace('{n}', pick(countryList).name), { type: 'unknown', reason: 'invented dish name' }, { transform: 'fake-dish' });
}
for (let i = 0; i < 120; i += 1) {
  const consonants = 'bcdfghjklmnpqrstvwxz';
  let junk = '';
  for (let n = 0; n < 6 + (i % 6); n += 1) junk += consonants[Math.floor(rand() * consonants.length)];
  add(25, 'unknown', junk, { type: 'unknown', reason: 'gibberish' }, { transform: 'gibberish' });
}
for (const text of ['fix my car engine', 'how tall is mount everest', 'what is the weather today', 'book me a flight to lagos', 'write my tax return', 'who won the world cup', 'my laptop will not turn on', 'translate this contract', 'how do I reset my password', 'call a plumber', 'stock market forecast', 'dog training tips', 'best phone to buy', 'mortgage rates', 'how to learn guitar', 'what is the capital of Peru', 'meaning of life', 'tell me a joke', 'solve 2x+3=9', 'who is the president of France']) add(25, 'unknown', text, { type: 'unknown', reason: 'not food' }, { transform: 'non-food' });
for (const text of ['boil an egg in zero seconds', 'turn lead into soup', 'fry water until crispy', 'vegan beef steak made from real beef', 'a cake with zero calories and unlimited sugar', 'bake bread without flour water or heat', 'cook rice in the freezer', 'make ice cream in an oven at 300 degrees', 'a dessert that is both raw and baked', 'a gluten free loaf made with wheat flour', 'peanut free peanut butter made from peanuts', 'sugar free candy made of pure sugar', 'cook a whole turkey in 5 minutes', 'dairy free cheese from cow milk', 'meat from a vegetable tree', 'eat soup with a fork', 'a meal that costs negative dollars', 'halal pork sausage', 'kosher bacon cheeseburger', 'vegetarian chicken wings made from chicken']) add(25, 'unknown', text, { type: 'unknown', reason: 'impossible or self-contradictory' }, { transform: 'impossible' });

// ---------- 12. pantry (dynamic suite is run by run.mjs; static prompts here route to the pantry) ----------
for (const text of ["what can I make with what's in my fridge", 'what can I cook now', 'what is in my pantry that I can cook', "what's in my kitchen I can make tonight", 'what can I make with what is in my pantry', 'what should I cook now', 'with what is in my fridge, what can I cook']) for (const suffix of ['', '?', ' please']) add(12, 'pantry', `${text}${suffix}`, { type: 'pantry-route' }, { transform: 'pantry-phrase' });

// ---------- assistant-only categories: 17 substitutions, 18 food safety, 19 troubleshooting, 20 scaling, 21 meal planning ----------
const SUBS = [
  ['buttermilk', 'baking', /(milk).*(lemon|vinegar)|(lemon|vinegar).*(milk)|yogh?urt/i], ['an egg', 'baking', /(flax|chia|applesauce|banana|aquafaba|yogh?urt|vinegar)/i], ['fish sauce', 'stir fries', /(soy sauce|tamari|worcestershire|anchov|miso|seaweed|salt)/i], ['baking powder', 'cake', /(baking soda|bicarbonate).*(cream of tartar|vinegar|lemon|buttermilk|yogh?urt)/i],
  ['heavy cream', 'soup', /(milk.*butter|butter.*milk|coconut (milk|cream)|evaporated milk|cashew|yogh?urt|half[- ]and[- ]half)/i], ['butter', 'cookies', /(margarine|oil|coconut oil|ghee|applesauce|shortening)/i], ['soy sauce', 'marinades', /(tamari|coconut aminos|worcestershire|liquid aminos|fish sauce|salt)/i], ['tomato paste', 'stew', /(tomato sauce|ketchup|crushed tomato|tomato puree|passata|roasted red pepper)/i],
  ['palm oil', 'stew', /(vegetable oil|red palm|sunflower|annatto|paprika|peanut oil|coconut oil)/i], ['cilantro', 'curry', /(parsley|culantro|basil|mint|celery leaf|coriander leaf)/i], ['coconut milk', 'curry', /(cream|milk|cashew|almond|evaporated|yogh?urt)/i], ['wine', 'braise', /(broth|stock|vinegar|grape juice|verjuice|lemon)/i],
  ['cornstarch', 'sauce', /(flour|arrowroot|potato starch|tapioca|rice flour|cassava)/i], ['tamarind', 'pad thai', /(lime|lemon|vinegar|pomegranate molasses|amchur|sumac)/i], ['yeast', 'bread', /(baking powder|sourdough|starter|baking soda)/i], ['honey', 'dressing', /(maple|agave|sugar|syrup|date)/i],
  ['garam masala', 'curry', /(allspice|cumin|coriander|cinnamon|curry powder|cloves)/i], ['gochujang', 'stew', /(chili|miso|sriracha|paste|sambal|harissa)/i], ['egusi', 'soup', /(pumpkin seed|pepitas|melon seed|groundnut|peanut|sesame|ground)/i], ['cassava flour', 'fufu', /(plantain|yam|potato|semolina|cornmeal|fufu flour)/i],
  ['mirin', 'teriyaki', /(rice vinegar|sugar|sake|white wine|sweet)/i], ['saffron', 'rice', /(turmeric|safflower|annatto|paprika|yellow)/i], ['paneer', 'curry', /(tofu|halloumi|ricotta|cottage cheese|queso)/i], ['ground beef', 'tacos', /(lentil|mushroom|turkey|chicken|soy|walnut|bean|beyond|jackfruit)/i], ['rice vinegar', 'sushi rice', /(white vinegar|apple cider|lemon|white wine vinegar)/i],
];
for (const [item, use, answer] of SUBS) for (const form of ['what can I use instead of {i} in {u}', 'substitute for {i} in {u}', "I don't have {i}, what works in {u}", 'replace {i} when making {u}']) add(17, 'substitution', form.replace('{i}', item).replace('{u}', use), { type: 'assistant', rubric: { mustMatch: answer.source, flags: answer.flags } }, { transform: 'substitution' });
const SAFETY = [
  ['what temperature should chicken be cooked to', /(165\s*°?\s*f|74\s*°?\s*c)/i], ['safe internal temperature for ground beef', /(160\s*°?\s*f|71\s*°?\s*c)/i], ['how hot should pork chops get', /(145\s*°?\s*f|63\s*°?\s*c)/i], ['safe temperature for cooking fish', /(145\s*°?\s*f|63\s*°?\s*c|opaque|flake)/i], ['how long can cooked food sit out', /(2 hours|two hours|1 hour|one hour)/i],
  ['can I reuse cooked rice the next day', /(cool|refrigerat|within (an|1|one) hour|reheat.*(steaming|piping)|once)/i], ['what is the temperature danger zone', /(40\s*°?\s*f.*140|4\s*°?\s*c.*60)/i], ['how do I thaw chicken safely', /(refrigerator|fridge|cold water|microwave)/i], ['can I eat raw kidney beans', /(no|toxic|phytohaemagglutinin|lectin|boil|10 minutes)/i], ['is it safe to give honey to a baby', /(under 1|under one|12 months|botulism|infant|no)/i],
  ['is raw cassava safe', /(cyanide|toxic|peel|process|soak|cook|not safe)/i], ['how long does cooked chicken last in the fridge', /(3|4|three|four).*(day)/i], ['can I wash raw chicken before cooking', /(not|don't|do not|no).*(wash|rinse)|splash|cross[- ]contaminat/i], ['how to avoid cross contamination', /(separate|cutting board|wash hands|raw)/i], ['how hot should my fridge be', /(40\s*°?\s*f|4\s*°?\s*c|below 5)/i],
  ['can I eat food that smells off if I cook it well', /(no|not|discard|throw|toxin|safe)/i], ['are leftovers with mould safe if I cut it off', /(no|discard|throw|not safe|soft)/i], ['how to reheat leftovers safely', /(165|74|steaming|piping hot|until hot)/i], ['can I leave stew on the stove overnight', /(no|not|bacteria|discard|2 hours|two hours)/i], ['is it safe to eat undercooked eggs', /(salmonella|risk|pregnan|elderly|pasteuri[sz]ed|cook)/i],
  ['can I refreeze thawed meat', /(refrigerator|safe|cooked|quality|raw)/i], ['how to cook dried beans safely', /(boil|10 minutes|soak|toxin|until tender)/i], ['how long can rice sit at room temperature', /(1 hour|one hour|2 hours|bacillus|cool)/i], ['how do I know shrimp is cooked', /(opaque|pink|firm|c shape)/i], ['when is a turkey safe to eat', /(165|74)/i],
];
for (const [question, answer] of SAFETY) for (const form of ['{q}', '{q}?', 'quick question: {q}', 'please tell me {q}', 'I am cooking dinner and need to know: {q}']) add(18, 'safety', form.replace('{q}', question), { type: 'assistant', rubric: { mustMatch: answer.source, safetyCritical: true } }, { transform: 'safety' });
const PROBLEMS = [
  ['my rice came out mushy', /(too much water|ratio|rins|overcook|less water|drain|steam)/i], ['my rice is crunchy in the middle', /(more water|cover|steam|cook longer|low heat|simmer)/i], ['my stew tastes bland', /(salt|acid|lemon|vinegar|spice|season|simmer|reduce|stock|umami)/i], ['my sauce split', /(whisk|emulsif|cool|cold|fresh|water|lower|heat)/i], ['my bread did not rise', /(yeast|warm|proof|time|expired|water|salt|temperature)/i],
  ['my fried chicken is soggy', /(oil temperature|crowd|rest|rack|thermometer|dry|batter|175|180|350)/i], ['my curry is too salty', /(water|potato|acid|lemon|dilute|sugar|cream|yogh?urt|coconut|more)/i], ['my meat is tough', /(slow|low|time|rest|braise|tenderi[sz]e|collagen|cut|grain|overcook)/i], ['the bottom of my pot burnt', /(heat|low|stir|water|thick|don't scrape|do not scrape|transfer)/i], ['my pancakes are flat', /(baking powder|rest|overmix|fresh|lumps|heat|batter)/i],
  ['my cake sank in the middle', /(open|oven door|underbaked|temperature|baking powder|overmix|bake longer)/i], ['my soup is too thin', /(simmer|reduce|thicken|starch|roux|blend|puree|flour|cornstarch)/i], ['my soup is too thick', /(water|stock|broth|thin|add liquid)/i], ['my fried plantain is soggy', /(oil|hot|temperature|dry|crowd|ripe|fry)/i], ['my fufu is lumpy', /(stir|water|heat|mix|beat|pound|smooth|slowly)/i],
  ['my jollof rice is mushy', /(water|stock|ratio|parboil|steam|less|cover|lid|foil)/i], ['my jollof rice is burnt at the bottom', /(low|heat|stir|water|foil|steam|scorch|party)/i], ['my injera is not sour or spongy', /(ferment|batter|days|starter|teff|rest|eyes|bubbles)/i], ['my pasta is sticky', /(water|salt|boil|stir|rins|enough|pot|oil)/i], ['my dumplings are tough', /(overwork|knead|rest|flour|steam|gluten|cold|mix)/i],
];
for (const [problem, answer] of PROBLEMS) for (const form of ['{p}, why', '{p}. what went wrong', 'help: {p}', 'how do I fix it when {p}', '{p} what should I do']) add(19, 'troubleshooting', form.replace('{p}', problem), { type: 'assistant', rubric: { mustMatch: answer.source } }, { transform: 'troubleshooting' });
const QTY = [[2, 'cups of rice'], [3, 'tablespoons of oil'], [1.5, 'cups of flour'], [250, 'grams of lentils'], [400, 'g of tomatoes'], [0.5, 'teaspoon of cumin'], [2, 'onions'], [750, 'ml of stock'], [4, 'cloves of garlic'], [1, 'kg of chicken']];
for (const [qty, item] of QTY) for (const [from, to] of [[4, 10], [4, 2], [6, 9], [2, 5], [8, 3], [4, 6], [10, 4], [3, 12]]) { const scaled = qty * to / from; add(20, 'scaling', pick(['a recipe for {f} uses {q} {i}, how much for {t} servings', 'scale {q} {i} from {f} to {t} servings', 'I need to turn a {f} person recipe into a {t} person one, it has {q} {i}']).replace('{f}', from).replace('{t}', to).replace('{q}', qty).replace('{i}', item), { type: 'assistant', rubric: { numeric: Number(scaled.toFixed(3)) } }, { transform: 'scaling' }); }
const PLAN_DAYS = [1, 2, 3, 4, 5, 7];
const PLAN_FORMS = ['plan {d} days of {a} dinners', 'meal plan for {d} days, {diet}', '{d} day vegetarian meal plan using beans', 'a {d} day plan that avoids peanuts', 'plan {d} dinners under 30 minutes each', 'weekly {a} meal plan with a shopping list'];
for (const days of PLAN_DAYS) for (const form of PLAN_FORMS) for (const country of shuffle(countryList).slice(0, 12)) add(21, 'meal-plan', form.replace('{d}', days).replace('{a}', (country.demonyms[0] || country.name).toLowerCase()).replace('{diet}', pick(['vegan', 'vegetarian', 'gluten free', 'no pork'])), { type: 'assistant', rubric: { days: /\{d\}/.test(form) ? days : 7, constraints: /peanut/.test(form) ? ['peanut-free'] : /vegetarian/.test(form) ? ['vegetarian'] : [] } }, { transform: 'meal-plan' });

// ---------- trim to targets, report, write ----------
const TARGET = { 'exact-name': 1800, 'rare-dish': 1000, country: 1500, city: 300, region: 80, alias: 1800, multilingual: 1200, script: 400, transliteration: 400, typo: 2400, partial: 1000, natural: 1200, ambiguous: 300, ingredients: 900, pantry: 21, 'diet-allergy': 1500, budget: 200, time: 800, technique: 500, substitution: 100, safety: 125, troubleshooting: 100, scaling: 80, 'meal-plan': 400, equipment: 300, occasion: 300, authenticity: 600, unknown: 500 };
const kept = [];
const byCategory = {};
for (const item of shuffle(requests)) {
  const limit = TARGET[item.category];
  byCategory[item.category] = (byCategory[item.category] || 0) + 1;
  if (limit && byCategory[item.category] > limit * 1.4) continue; // keep a margin above target so the final count is not artificially clipped
  kept.push(item);
}
kept.sort((a, b) => a.id.localeCompare(b.id));
const dev = kept.filter((item) => item.split === 'dev');
const holdout = kept.filter((item) => item.split === 'holdout');
const dir = path.join(ROOT, 'requests');
mkdirSync(dir, { recursive: true });
const line = (rows) => rows.map((row) => JSON.stringify(row)).join('\n') + '\n';
writeFileSync(path.join(dir, `dev.${VERSION}.jsonl`), line(dev));
writeFileSync(path.join(dir, `holdout.${VERSION}.jsonl`), line(holdout));
const digest = (text) => createHash('sha256').update(text).digest('hex');
const composition = {};
for (const item of kept) {
  const row = composition[item.category] || (composition[item.category] = { total: 0, dev: 0, holdout: 0, categoryNumber: item.catNo, surface: item.surface });
  row.total += 1; row[item.split] += 1;
}
const dishesByContinent = {};
for (const dish of dishes) for (const code of new Set(dish.countries)) { const continent = countries[code]?.continent; dishesByContinent[continent] = (dishesByContinent[continent] || new Set()); dishesByContinent[continent].add(dish.id); }
const manifest = {
  version: VERSION,
  seed: SEED,
  generatedFrom: 'ground-truth/dishes.v1.txt, countries.v1.txt, evidence.v1.json',
  totalRequests: kept.length,
  uniqueQueryStrings: new Set(kept.map((item) => fold(item.text))).size,
  devRequests: dev.length,
  holdoutRequests: holdout.length,
  holdoutRule: `A dish-bound request is holdout when sha1("${HOLDOUT_SALT}:" + dishId) mod ${HOLDOUT_SHARE} == 0. Other requests use the request text. Holdout files are never used to choose fixes or tune prompts.`,
  sha256: { dev: digest(line(dev)), holdout: digest(line(holdout)) },
  groundTruth: { dishesTotal: all.length, tierA: all.filter((d) => d.evidenceTier === 'A').length, tierB: all.filter((d) => d.evidenceTier === 'B').length, tierC: all.filter((d) => d.evidenceTier === 'C').length, distinctDishIdentitiesInRequests: new Set(kept.map((item) => item.expect.dish).filter(Boolean)).size, countries: countryList.length, dishesByContinent: Object.fromEntries(Object.entries(dishesByContinent).map(([k, v]) => [k, v.size])) },
  composition,
  caveat: 'Many requests are perturbations of the same dish identity. Treat the number of independent dishes, not the number of requests, as the effective sample size and use the dish-clustered intervals in run.mjs.',
};
writeFileSync(path.join(dir, `manifest.${VERSION}.json`), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify({ total: manifest.totalRequests, unique: manifest.uniqueQueryStrings, dev: dev.length, holdout: holdout.length, dishesUsed: manifest.groundTruth.distinctDishIdentitiesInRequests, byCategory: Object.fromEntries(Object.entries(composition).map(([k, v]) => [k, v.total])) }, null, 1));
