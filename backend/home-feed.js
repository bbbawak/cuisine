import { cuisinePlace } from '../shared/world.js';
import { regionOf } from '../shared/food-atlas.js';
import { isMealSide, isSideOrSweet } from '../shared/catalog-search.js';

// The front page is built from the same searches the Explore page runs. Every shelf carries the query it came from, so the
// number on the shelf is the number a cook finds after tapping "See all", and the shelf can never promise more than the page holds.

const DAY = 86400000;

// Dates a cook can verify from the calendar. Festivals that follow a lunar or religious calendar are left out on purpose:
// a wrong date on the front page is worse than a quiet week.
export function nthWeekday(year, month, weekday, nth) {
  const first = new Date(Date.UTC(year, month, 1));
  const shift = (weekday - first.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(year, month, 1 + shift + (nth - 1) * 7));
}
export function easterOf(year) {
  const a = year % 19; const b = Math.floor(year / 100); const c = year % 100;
  const d = Math.floor(b / 4); const e = b % 4; const f = Math.floor((b + 8) / 25); const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30; const i = Math.floor(c / 4); const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7; const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}
const label = (date) => date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });

export function seasonFor(now = new Date()) {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const year = now.getUTCFullYear();
  const events = [];
  for (const y of [year - 1, year, year + 1]) {
    events.push({ name: 'Thanksgiving', menu: 'Thanksgiving', date: nthWeekday(y, 10, 4, 4), lead: 24 });
    events.push({ name: 'Christmas', menu: 'Christmas', date: new Date(Date.UTC(y, 11, 25)), lead: 20 });
    events.push({ name: "New Year's", menu: "New Year's", date: new Date(Date.UTC(y, 0, 1)), lead: 6 });
    events.push({ name: "Valentine's Day", menu: "Valentine's Day", date: new Date(Date.UTC(y, 1, 14)), lead: 10 });
    events.push({ name: "St. Patrick's Day", menu: "St. Patrick's Day", date: new Date(Date.UTC(y, 2, 17)), lead: 8 });
    events.push({ name: 'Easter', menu: 'Easter', date: easterOf(y), lead: 14 });
    events.push({ name: 'Cinco de Mayo', menu: 'Cinco de Mayo', date: new Date(Date.UTC(y, 4, 5)), lead: 6 });
    events.push({ name: "Father's Day", menu: "Father's Day", date: nthWeekday(y, 5, 0, 3), lead: 8 });
    events.push({ name: 'Fourth of July', menu: 'Fourth of July', date: new Date(Date.UTC(y, 6, 4)), lead: 12 });
    events.push({ name: 'Halloween', menu: 'Halloween', date: new Date(Date.UTC(y, 9, 31)), lead: 12 });
  }
  const next = events
    .map((event) => ({ ...event, days: Math.round((event.date.getTime() - today) / DAY) }))
    .filter((event) => event.days >= 0 && event.days <= event.lead)
    .sort((a, b) => a.days - b.days)[0];
  if (next) return { name: next.name, menu: next.menu, date: label(next.date), days: next.days, kind: 'celebration' };
  return null;
}

// Every celebration with a collection of its own. A date is shown only when the calendar fixes it; the rest say which
// calendar they follow, so the page never states a date it cannot prove.
const CELEBRATIONS = [
  { menu: 'Thanksgiving', date: (y) => nthWeekday(y, 10, 4, 4) },
  { menu: 'Christmas', date: (y) => new Date(Date.UTC(y, 11, 25)) },
  { menu: 'Kwanzaa', date: (y) => new Date(Date.UTC(y, 11, 26)) },
  { menu: "New Year's", date: (y) => new Date(Date.UTC(y, 0, 1)) },
  { menu: "Valentine's Day", date: (y) => new Date(Date.UTC(y, 1, 14)) },
  { menu: 'Mardi Gras', date: (y) => new Date(easterOf(y).getTime() - 47 * DAY) },
  { menu: "St. Patrick's Day", date: (y) => new Date(Date.UTC(y, 2, 17)) },
  { menu: 'Easter', date: easterOf },
  { menu: 'Cinco de Mayo', date: (y) => new Date(Date.UTC(y, 4, 5)) },
  { menu: "Father's Day", date: (y) => nthWeekday(y, 5, 0, 3) },
  { menu: 'Juneteenth', date: (y) => new Date(Date.UTC(y, 5, 19)) },
  { menu: 'Fourth of July', date: (y) => new Date(Date.UTC(y, 6, 4)) },
  { menu: 'Halloween', date: (y) => new Date(Date.UTC(y, 9, 31)) },
  { menu: 'Lunar New Year', note: 'Follows the lunar calendar' },
  { menu: 'Ramadan', note: 'Follows the lunar calendar' },
  { menu: 'Iftar', note: 'Evenings during Ramadan' },
  { menu: 'Suhoor', note: 'Before dawn during Ramadan' },
  { menu: 'Eid', note: 'Follows the lunar calendar' },
  { menu: 'Diwali', note: 'Follows the lunar calendar' },
  { menu: 'Hanukkah', note: 'Follows the Hebrew calendar' },
  { menu: 'Passover', note: 'Follows the Hebrew calendar' },
  { menu: 'Nowruz', note: 'At the spring equinox' },
  { menu: 'Oktoberfest', note: 'Late September to early October' },
  { menu: 'Super Bowl', note: 'Early February' },
];
const SEASONS = ['Spring meals', 'Summer meals', 'Harvest cooking', 'Winter meals', 'Warming meals'];
const slugOf = (title) => title.toLowerCase().replace(/ /g, '-');

// Dated celebrations come first, soonest first, each at its next occurrence; the rest follow in a steady order.
export function celebrationsFor(now, occasion, shown = new Set()) {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const covers = new Set(shown);
  const cards = [];
  for (const item of CELEBRATIONS) {
    const menu = occasion(item.menu);
    const first = (menu.recipes || []).find((recipe) => recipe?.image && !covers.has(recipe.id)) || (menu.recipes || []).find((recipe) => recipe?.image);
    if (!menu.total || !first) continue;
    covers.add(first.id);
    let days = null; let when = item.note || '';
    if (item.date) {
      const year = now.getUTCFullYear();
      const next = [item.date(year), item.date(year + 1)].map((date) => ({ date, days: Math.round((date.getTime() - today) / DAY) })).find((entry) => entry.days >= 0);
      days = next.days;
      when = days === 0 ? `Today · ${label(next.date)}` : `${label(next.date)} · ${days} ${days === 1 ? 'day' : 'days'} to go`;
    }
    cards.push({ id: slugOf(item.menu), title: item.menu, total: menu.total, when, days, card: cardOf(first) });
  }
  const dated = cards.filter((card) => card.days != null).sort((a, b) => a.days - b.days);
  return [...dated, ...cards.filter((card) => card.days == null)];
}

export function seasonsFor(occasion) {
  return SEASONS.map((title) => ({ id: slugOf(title), title, total: occasion(title).total })).filter((season) => season.total > 0);
}

export function dayPartOf(hour) {
  const h = Number.isFinite(Number(hour)) ? Math.floor(Number(hour)) : 18;
  // Breakfast through mid-morning; lunch through early afternoon; from 2pm the page plans dinner.
  if (h >= 4 && h < 11) return 'breakfast';
  if (h >= 11 && h < 14) return 'lunch';
  return 'dinner';
}
const WHEN = { breakfast: 'This morning', lunch: 'Lunch', dinner: 'Tonight' };

// One sentence that says why a dish is worth opening: the written description with the boilerplate removed.
export function hookOf(recipe) {
  const text = String(recipe?.description || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const sentences = text.match(/[^.!?]+[.!?]?/g) || [text];
  const kept = sentences.map((part) => part.trim()).filter((part) => part && !/not kitchen[- ]tested|one way to make|not the only version|ai[- ]assisted|this ai draft|simplified home|basic variation|source notes|this version is/i.test(part));
  const first = kept[0] || '';
  if (!first) return '';
  return first.length > 120 ? `${first.slice(0, 117).replace(/\s+\S*$/, '')}…` : first;
}

export function cardOf(recipe) {
  // Cards show active kitchen time. Overnight soaks stay in the recipe detail, not as a 10-hour cook.
  const wait = Number(recipe?.waitMinutes) || 0;
  const written = Number(recipe?.minutes) > 0 && recipe.timeSource !== 'unwritten' ? Number(recipe.minutes) : 0;
  const active = (Number(recipe?.prepMinutes) || 0) + (Number(recipe?.cookMinutes) || 0);
  const minutes = written ? (wait >= 120 && active > 0 ? active : written) : 0;
  const place = cuisinePlace(recipe?.cuisine);
  return {
    id: recipe.id,
    title: recipe.title,
    origin: place?.name || (recipe.cuisine && !/^(?:global|international|world|fusion|other)$/i.test(recipe.cuisine) ? recipe.cuisine : ''),
    minutes,
    hook: hookOf(recipe),
    image: recipe.image || '',
    imageSource: recipe.imageSource || '',
    imageLabel: recipe.imageLabel || '',
    imageCredit: recipe.imageCredit || '',
    imageLevel: Number(recipe.imageLevel) || 0,
    aiAssisted: Boolean(recipe.aiAssisted || recipe.source === 'generated'),
    meal: (recipe.meals || [])[0] || '',
  };
}

const query = (params) => new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '' && value != null).map(([key, value]) => [key, String(value)])).toString();
export const exploreHref = (params) => `/explore?${query({ ...params, mode: 'all' })}`;

// Countries a cook can browse tonight: those with enough pictured dinners.
export function countriesWithRecipes(recipes) {
  const byCode = new Map();
  for (const recipe of recipes) {
    // Count every written meal toward the country total. The cover still prefers a pictured recipe.
    if (!recipe?.title || !(recipe.ingredients || []).length || !(recipe.steps || []).length) continue;
    if (!(recipe.meals || []).some((meal) => meal === 'breakfast' || meal === 'lunch' || meal === 'dinner')) continue;
    const place = cuisinePlace(recipe.cuisine);
    if (!place?.code) continue;
    const row = byCode.get(place.code) || { code: place.code, name: place.name, all: [], pictured: [], dinners: [] };
    row.all.push(recipe);
    if (recipe.image) row.pictured.push(recipe);
    if ((recipe.meals || []).includes('dinner')) row.dinners.push(recipe);
    byCode.set(place.code, row);
  }
  return [...byCode.values()];
}

// Every country with at least one written recipe, picture or not. The headline counts these, so it does not sell the catalog short.
export function countriesWithWrittenRecipes(recipes) {
  const codes = new Set();
  for (const recipe of recipes) {
    // The same rule Explore uses to list a recipe: written ingredients and steps, and a breakfast, lunch or dinner slot.
    if (!recipe?.title || !(recipe.ingredients || []).length || !(recipe.steps || []).length) continue;
    if (!(recipe.meals || []).some((meal) => meal === 'breakfast' || meal === 'lunch' || meal === 'dinner')) continue;
    const place = cuisinePlace(recipe.cuisine);
    if (place?.code) codes.add(place.code);
  }
  return codes.size;
}

// A different country each day, spread across the world, unless the cook has said where they cook.
export function countryOfTheDay(rows, now, preferred = '') {
  const pool = rows.filter((row) => row.dinners.length >= 4).sort((a, b) => a.code.localeCompare(b.code));
  const wanted = String(preferred || '').toUpperCase();
  const chosen = pool.find((row) => row.code === wanted);
  if (chosen) return chosen;
  if (!pool.length) return null;
  const regionOrder = [...new Set(pool.map((row) => regionOf(row.code) || row.code))];
  const day = Math.floor(now.getTime() / DAY);
  const region = regionOrder[day % regionOrder.length];
  const inRegion = pool.filter((row) => (regionOf(row.code) || row.code) === region);
  return inRegion[Math.floor(day / regionOrder.length) % inRegion.length];
}

// Pictures that carry a full-width first screen: char, spice, texture. Each is a catalog dish whose own page opens from the caption.
// Most visitors cook in the USA, so American dishes lead (6 of 18). Then Italy, the Mediterranean, Asia, Cameroon and Haiti.
// The order spreads them out: the wide layout shows slides 2 apart side by side, so a slide never shares a cuisine with the next two.
export const HERO_IDS = [
  'hol-grilled-bbq-chicken', // American
  'pizza-margherita', // Italian
  'ndole-shrimp', // Cameroon
  'fried-chicken', // American
  'griot', // Haiti
  'tagine', // Mediterranean (Morocco)
  'hol-baked-macaroni', // American
  'kung-pao', // Asia (China)
  'lasagna', // Italian
  'hol-buffalo-wings', // American
  'mbongotchobi', // Cameroon
  'greek', // Mediterranean (Greece)
  'hol-prime-rib', // American
  'hol-bulgogi', // Asia (Korea)
  'soup-joumou', // Haiti
  'hol-pot-roast', // American
  'hol-beef-tacos', // Mexican, a staple of American tables
  'mapo-tofu', // Asia (China)
];
export function heroCards(recipes, now) {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const found = HERO_IDS.map((id) => byId.get(id)).filter((recipe) => recipe?.image);
  if (!found.length) return [];
  const turn = Math.floor(now.getTime() / DAY) % found.length;
  return [...found.slice(turn), ...found.slice(0, turn)].map(cardOf);
}

export function worldCards(rows, atlasCountry, limit = 8) {
  const ranked = rows.filter((row) => row.all.length >= 2).sort((a, b) => b.all.length - a.all.length || a.name.localeCompare(b.name));
  const perRegion = new Map();
  const picked = [];
  for (const row of ranked) {
    const region = regionOf(row.code) || row.code;
    if ((perRegion.get(region) || 0) >= 2) continue;
    perRegion.set(region, (perRegion.get(region) || 0) + 1);
    picked.push(row);
    if (picked.length >= limit) break;
  }
  return picked.map((row) => {
    const atlas = atlasCountry(row.code) || { dishes: 0, examples: [] };
    const coverPool = (row.pictured && row.pictured.length ? row.pictured : row.all);
    const lead = coverPool.find((recipe) => recipe.imageSource === 'photograph' && recipe.image) || coverPool.find((recipe) => recipe.image) || coverPool[0];
    return {
      code: row.code,
      name: row.name,
      region: regionOf(row.code),
      recipes: row.all.length,
      dishes: Math.max(atlas.dishes || 0, row.all.length),
      examples: (atlas.examples || []).slice(0, 3),
      image: cardOf(lead),
      href: `/home/dishes?q=${encodeURIComponent(row.name)}`,
    };
  });
}

// `search` runs a catalog search for a set of Explore parameters. `recipes` is the bundled catalog.
export async function buildHomeFeed({ now = new Date(), hour, country = '', search, recipes = [], countedRecipes = recipes, bundledTotal = 0, atlasCountry = () => null, atlasTotals = () => ({ dishes: 0, countries: 0 }), occasion = () => ({ total: 0, ids: [] }), clips = async () => ({ total: 0, items: [] }), shelfSize = 12 }) {
  const part = dayPartOf(hour);
  const rows = countriesWithRecipes(recipes);
  const tonightCountry = countryOfTheDay(rows, now, country);
  const used = new Set();
  const titles = new Set();
  const norm = (title) => String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const sameTitle = (recipe) => titles.has(norm(recipe.title));
  const remember = (card) => { used.add(card.id); titles.add(norm(card.title)); };

  // Every shelf search starts at once. The shelves are still filled in order, so a dish is never repeated.
  const ask = (spec) => search({ ...spec.params, limit: spec.id === 'country' ? 50 : 24 });
  async function shelf(spec, early) {
    const found = await (early || ask(spec));
    const total = Number(found.total) || 0;
    const items = [];
    const featured = spec.id === 'country';
    const families = new Set();
    for (const recipe of found.recipes || []) {
      if (featured && (!recipe || recipe.quality?.status === 'blocked' || !(recipe.ingredients || []).length || !(recipe.steps || []).length || !(recipe.meals || []).some(meal => ['breakfast', 'lunch', 'dinner'].includes(meal)) || isMealSide(recipe))) continue;
      if (!recipe?.id || (!featured && !recipe.image) || used.has(recipe.id) || sameTitle(recipe) || items.some((item) => norm(item.title) === norm(recipe.title))) continue;
      // Dinner/lunch/breakfast shelves must not lead with dips, breads, fritters, or sweets.
      if (spec.params?.meal && isMealSide(recipe)) continue;
      const family = norm(recipe.dish || recipe.title);
      if (featured && families.has(family)) continue;
      families.add(family);
      items.push(cardOf(recipe));
      if (items.length >= (featured ? 30 : shelfSize)) break;
    }
    for (const item of items) remember(item);
    return { id: spec.id, kicker: spec.kicker || '', title: spec.title, note: spec.note || '', total, unit: spec.unit || 'dishes', href: exploreHref(spec.params), params: spec.params, items };
  }

  const specs = [
    { id: 'tonight', kicker: WHEN[part], title: `${WHEN[part]}, made easy`, note: `Easy ${part === 'dinner' ? 'dinners' : part === 'lunch' ? 'lunches' : 'breakfasts'} that need 45 minutes or less.`, params: { meal: part, difficulty: 'Easy', time: 45 } },
  ];
  if (tonightCountry) {
    const params = { country: tonightCountry.code };
    specs.push({ id: 'country', title: `A taste of ${tonightCountry.name}`, params });
  }
  // Sweet and drinkable food each get one shelf. Their totals come from the same searches the "See all" links run.
  specs.push({ id: 'desserts', kicker: 'Baking & sweets', title: 'Baking & desserts', note: 'Cakes, pies, cookies, puddings and sweet treats.', params: { q: 'desserts' } });
  specs.push({ id: 'drinks', kicker: 'Something to sip', title: 'Drinks', note: 'Teas, lemonades, punches, ciders and festive drinks.', params: { q: 'drinks' } });
  specs.push({ id: 'caribbean', kicker: 'Island kitchens', title: 'Taste the Caribbean', note: 'Jamaica, Haiti, Trinidad and Tobago, Cuba, Puerto Rico, and the Dominican Republic.', params: { cuisine: 'Caribbean' } });
  const early = new Map(specs.map((spec) => [spec.id, ask(spec)]));
  const kitchensAsk = clips();
  const everythingAsk = search({ q: '', mode: 'all', limit: 1 });
  for (const promise of [...early.values(), kitchensAsk, everythingAsk]) promise.catch(() => {});
  const shelves = [];
  for (const spec of specs) {
    const made = await shelf(spec, early.get(spec.id));
    if (made.total > 0 && made.items.length) shelves.push(made);
  }

  const season = seasonFor(now);
  let seasonal = null;
  if (season) {
    const menu = occasion(season.menu);
    // One dish from each part of the menu in turn, so a holiday shelf is the whole table and not eight turkeys.
    const pools = (menu.sections || [['', menu.recipes || []]]).map(([, list]) => [...list]);
    const items = [];
    while (items.length < shelfSize && pools.some((pool) => pool.length)) {
      for (const pool of pools) {
        const recipe = pool.shift();
        if (!recipe?.image || used.has(recipe.id) || sameTitle(recipe) || items.some((item) => norm(item.title) === norm(recipe.title))) continue;
        items.push(cardOf(recipe));
        if (items.length >= shelfSize) break;
      }
    }
    if (menu.total > 0 && items.length) seasonal = { id: 'season', kicker: season.days === 0 ? `Today · ${season.date}` : `${season.name} · ${season.date}`, title: `The ${season.name} table`, note: season.days === 0 ? '' : `${season.days} ${season.days === 1 ? 'day' : 'days'} to go.`, total: menu.total, unit: 'dishes', href: `/home/occasions?collection=${encodeURIComponent(season.menu.toLowerCase().replace(/ /g, '-'))}`, items };
  }

  // Cookable counts on country cards must match Explore `country=CODE`, the same search the browse path uses.
  const worldBase = worldCards(rows, atlasCountry);
  const worldCounts = await Promise.all(worldBase.map(async (card) => {
    try {
      const found = await search({ country: card.code, limit: 1 });
      return Number(found.total) || 0;
    } catch {
      return card.recipes;
    }
  }));
  const world = worldBase.map((card, index) => {
    const recipes = worldCounts[index] > 0 ? worldCounts[index] : card.recipes;
    return { ...card, recipes, dishes: Math.max(card.dishes || 0, recipes) };
  });
  const kitchens = await kitchensAsk;
  const everything = await everythingAsk;
  return {
    version: 1,
    generatedAt: now.toISOString(),
    dayPart: part,
    totals: { recipes: Math.max(Number(everything.total) || 0, Number(bundledTotal) || 0), recipeCountries: Math.max(rows.length, countriesWithWrittenRecipes(countedRecipes)), ...atlasTotals() },
    hero: heroCards(recipes, now),
    shelves,
    season: seasonal,
    celebrations: celebrationsFor(now, occasion),
    seasons: seasonsFor(occasion),
    world,
    kitchens,
    cook: shelves[0]?.items[0] || null,
  };
}
