import assert from 'node:assert/strict';
import { buildHomeFeed, cardOf, celebrationsFor, seasonsFor, countryOfTheDay, countriesWithRecipes, dayPartOf, easterOf, exploreHref, heroCards, HERO_IDS, hookOf, nthWeekday, seasonFor, worldCards } from '../home-feed.js';

// Fixtures only: a small catalog and a search that counts it the way Explore would.
const dish = (id, cuisine, extra = {}) => ({ id, title: id.replace(/-/g, ' '), cuisine, image: `/photos/${id}.jpg`, imageSource: 'generated', minutes: 30, meals: ['dinner'], description: 'A pot of beans simmered slowly. One way to make it, not kitchen-tested.', ingredients: [{ name: 'Beans', amount: '1', unit: 'cup' }], steps: ['Simmer the beans until tender.'], ...extra });
const catalog = [
  ...['a', 'b', 'c', 'd', 'e'].map((x) => dish(`mx-${x}`, 'Mexican')),
  ...['a', 'b', 'c', 'd', 'e'].map((x) => dish(`cm-${x}`, 'Cameroonian')),
  ...['a', 'b', 'c', 'd', 'e'].map((x) => dish(`jp-${x}`, 'Japanese')),
  ...['a', 'b'].map((x) => dish(`it-${x}`, 'Italian')),
  dish('suya', 'Nigerian'), dish('ndole', 'Cameroonian'), dish('tagine', 'Moroccan'), dish('lasagna', 'Italian'), dish('fried-chicken', 'American'),
  dish('no-picture', 'Mexican', { image: '' }),
];
const search = async (params) => {
  const country = params.country;
  const pool = catalog.filter((recipe) => !country || (recipe.cuisine === { MX: 'Mexican', CM: 'Cameroonian', JP: 'Japanese' }[country]));
  return { total: pool.length, recipes: pool.slice(0, Number(params.limit) || 12) };
};

describe('home feed', () => {
  it('maps the hour to the part of the day', () => {
    assert.equal(dayPartOf(7), 'breakfast');
    assert.equal(dayPartOf(12), 'lunch');
    assert.equal(dayPartOf(13), 'lunch');
    assert.equal(dayPartOf(14), 'dinner');
    assert.equal(dayPartOf(15), 'dinner');
    assert.equal(dayPartOf(19), 'dinner');
    assert.equal(dayPartOf(2), 'dinner');
    assert.equal(dayPartOf(undefined), 'dinner');
  });

  it('shows active kitchen time on cards when a long soak is written', () => {
    const card = cardOf({
      id: 'cornchaff',
      title: 'Corn Chaff',
      cuisine: 'Cameroon',
      minutes: 635,
      prepMinutes: 15,
      cookMinutes: 140,
      waitMinutes: 480,
      timeSource: 'written',
      description: 'Corn and beans.',
    });
    assert.equal(card.minutes, 155);
  });

  it('computes festival dates from the calendar, not from a guess', () => {
    assert.equal(nthWeekday(2026, 10, 4, 4).toISOString().slice(0, 10), '2026-11-26');
    assert.equal(easterOf(2026).toISOString().slice(0, 10), '2026-04-05');
    assert.equal(seasonFor(new Date('2026-11-15T12:00:00Z')).name, 'Thanksgiving');
    assert.equal(seasonFor(new Date('2026-11-15T12:00:00Z')).days, 11);
    assert.equal(seasonFor(new Date('2026-08-20T12:00:00Z')), null, 'a quiet week shows no festival');
  });

  it('writes a hook without the draft boilerplate', () => {
    assert.equal(hookOf({ description: 'A pot of beans simmered slowly. One way to make it, not kitchen-tested.' }), 'A pot of beans simmered slowly.');
    assert.equal(hookOf({ description: 'One way to make it, not kitchen-tested.' }), '');
  });

  it('never invents a time or an origin on a card', () => {
    assert.equal(cardOf({ id: 'x', title: 'X', cuisine: 'Global', minutes: 0 }).origin, '');
    assert.equal(cardOf({ id: 'x', title: 'X', minutes: 40, timeSource: 'unwritten' }).minutes, 0);
    assert.equal(cardOf(dish('mx-a', 'Mexican')).origin, 'Mexico');
  });

  it('builds shelves whose totals come from the same search and whose items never repeat', async () => {
    const feed = await buildHomeFeed({ now: new Date('2026-08-20T19:00:00Z'), hour: 19, recipes: catalog, search, shelfSize: 4 });
    assert.equal(feed.dayPart, 'dinner');
    assert.ok(feed.shelves.length >= 2);
    const seen = new Set();
    for (const shelf of feed.shelves) {
      assert.ok(shelf.total >= shelf.items.length, `${shelf.id} total covers its items`);
      assert.match(shelf.href, /^\/explore\?/);
      assert.match(shelf.href, /mode=all/);
      for (const item of shelf.items) { assert.ok(item.image, 'every card has a picture'); assert.ok(!seen.has(item.id), `${item.id} appears once`); seen.add(item.id); }
    }
    assert.equal(feed.totals.recipes, catalog.length);
    assert.equal(feed.season, null);
    assert.deepEqual(feed.kitchens, { total: 0, items: [] });
  });

  it('gives baking & desserts and drinks their own shelves, linked to the search that counted them', async () => {
    const sweet = ['apple-pie', 'carrot-cake', 'baklava'].map((id) => dish(id, 'American', { meals: ['dessert'] }));
    const sips = ['hibiscus-tea', 'lemonade'].map((id) => dish(id, 'American', { meals: ['drinks'] }));
    const byQuery = async (params) => {
      if (params.q === 'desserts') return { total: 46, recipes: sweet };
      if (params.q === 'drinks') return { total: 11, recipes: sips };
      return search(params);
    };
    const feed = await buildHomeFeed({ now: new Date('2026-08-20T19:00:00Z'), hour: 19, recipes: catalog, search: byQuery, shelfSize: 4 });
    const sweets = feed.shelves.find((shelf) => shelf.id === 'desserts');
    const drinks = feed.shelves.find((shelf) => shelf.id === 'drinks');
    assert.ok(sweets && drinks, 'both shelves appear when the search finds dishes');
    assert.equal(sweets.title, 'Baking & desserts');
    assert.equal(sweets.total, 46, 'the count is the search total, not the number of cards');
    assert.deepEqual(sweets.items.map((item) => item.id), ['apple-pie', 'carrot-cake', 'baklava']);
    assert.match(sweets.href, /q=desserts/);
    assert.equal(drinks.total, 11);
    assert.deepEqual(drinks.items.map((item) => item.id), ['hibiscus-tea', 'lemonade']);
    assert.match(drinks.href, /q=drinks/);
    assert.ok(!feed.shelves.some((shelf) => ['no-oven', 'fast'].includes(shelf.id)), 'the quick-meal shelves fold into "made easy"');
    assert.ok(feed.shelves.length <= 5, 'no more than five dish shelves, plus the season and the world');
  });

  it('lists every celebration with a menu, dated ones first and soonest first, and never dates a lunar festival', () => {
    const menu = (title) => ({ total: 5, recipes: [{ id: `${title}-1`, title: `${title} dish`, image: `/photos/${title}.jpg`, cuisine: 'American', minutes: 30 }] });
    const celebrations = celebrationsFor(new Date('2026-11-16T12:00:00Z'), menu);
    const titles = celebrations.map((item) => item.title);
    assert.ok(titles.length >= 20, 'the home page lists the whole calendar, not one holiday');
    assert.deepEqual(titles.slice(0, 4), ['Thanksgiving', 'Christmas', 'Kwanzaa', "New Year's"]);
    assert.equal(celebrations[0].days, 10);
    assert.match(celebrations[0].when, /^November 26 · 10 days to go$/);
    const days = celebrations.filter((item) => item.days != null).map((item) => item.days);
    assert.deepEqual(days, [...days].sort((a, b) => a - b), 'dated celebrations are in calendar order');
    const lunar = celebrations.filter((item) => ['Diwali', 'Eid', 'Ramadan', 'Lunar New Year', 'Hanukkah', 'Passover'].includes(item.title));
    assert.equal(lunar.length, 6);
    for (const item of lunar) { assert.equal(item.days, null); assert.match(item.when, /calendar$/); assert.ok(!/\d/.test(item.when), `${item.title} carries no date`); }
    assert.ok(celebrations.indexOf(lunar[0]) > celebrations.findIndex((item) => item.title === 'Halloween'), 'undated celebrations follow the dated ones');
    assert.equal(new Set(celebrations.map((item) => item.card.id)).size, celebrations.length, 'each card has its own picture');
    const spring = celebrationsFor(new Date('2027-01-30T12:00:00Z'), menu).find((item) => item.title === 'Mardi Gras');
    assert.equal(spring.when, 'February 9 · 10 days to go', 'Mardi Gras is 47 days before Easter');
    assert.deepEqual(celebrationsFor(new Date('2026-11-16T12:00:00Z'), () => ({ total: 0, recipes: [] })), [], 'a celebration without a menu is not listed');
  });

  it('offers the seasons that have a collection', () => {
    const seasons = seasonsFor((title) => ({ total: title === 'Warming meals' ? 0 : 7 }));
    assert.deepEqual(seasons.map((item) => item.id), ['spring-meals', 'summer-meals', 'harvest-cooking', 'winter-meals']);
  });

  it('hides a shelf that has nothing to show', async () => {
    const feed = await buildHomeFeed({ now: new Date('2026-08-20T19:00:00Z'), hour: 19, recipes: catalog, search: async () => ({ total: 0, recipes: [] }) });
    assert.deepEqual(feed.shelves, []);
  });

  it('offers a country shelf whose link opens that country', async () => {
    const feed = await buildHomeFeed({ now: new Date('2026-08-20T19:00:00Z'), hour: 19, country: 'JP', recipes: catalog, search });
    const country = feed.shelves.find((shelf) => shelf.id === 'country');
    assert.ok(country);
    assert.match(country.title, /Japan/);
    assert.match(country.href, /country=JP/);
  });

  it('features up to 30 distinct written meals across meal times', async () => {
    const meals = Array.from({ length: 35 }, (_, i) => dish(`jp-${i}`, 'Japanese', { meals: i % 2 ? ['breakfast'] : ['dinner'] }));
    const recipes = [dish('duplicate', 'Japanese', { title: meals[0].title }), dish('unfinished', 'Japanese', { steps: [] }), ...meals];
    const search = async ({ country, limit }) => country === 'JP'
      ? { total: recipes.length, recipes: recipes.slice(0, limit) }
      : { total: 0, recipes: [] };
    const feed = await buildHomeFeed({ hour: 12, country: 'JP', recipes, search });
    const feature = feed.shelves.find(shelf => shelf.id === 'country');
    assert.equal(feature.items.length, 30);
    assert.ok(feature.items.some(card => card.meal === 'breakfast'));
    assert.ok(feature.items.some(card => card.meal === 'dinner'));
    assert.ok(!feature.items.some(card => card.id === 'unfinished'));
    assert.equal(new Set(feature.items.map(card => card.title)).size, 30);
    assert.doesNotMatch(feature.href, /meal=/);
  });

  it('sets country card cookable counts from the Explore country search', async () => {
    const feed = await buildHomeFeed({
      now: new Date('2026-08-20T19:00:00Z'),
      hour: 19,
      recipes: catalog,
      search,
      atlasCountry: (code) => (code === 'CM' ? { dishes: 60, examples: ['Ndolé'] } : { dishes: 0, examples: [] }),
    });
    const cameroon = feed.world.find((card) => card.code === 'CM');
    assert.ok(cameroon);
    assert.equal(cameroon.recipes, 6, 'cookable count matches Explore country=CM');
    assert.equal(cameroon.dishes, 60, 'named dishes keep the atlas total when it is larger');
  });

  it('rotates the country across regions day by day', () => {
    const rows = countriesWithRecipes(catalog);
    const picks = new Set();
    for (let day = 0; day < 6; day += 1) picks.add(countryOfTheDay(rows, new Date(Date.UTC(2026, 7, 1 + day)))?.code);
    assert.ok(picks.size >= 2);
    assert.equal(countryOfTheDay(rows, new Date(), 'mx').code, 'MX');
  });

  it('shows the world by country, not by flag, and keeps regions varied', () => {
    const rows = countriesWithRecipes(catalog);
    const cards = worldCards(rows, () => ({ dishes: 40, examples: ['Dish'] }));
    assert.ok(cards.length >= 3);
    for (const card of cards) { assert.ok(card.image.image); assert.ok(card.dishes >= card.recipes); assert.ok(!/[\u{1F1E6}-\u{1F1FF}]/u.test(JSON.stringify(card)), 'no flag emoji'); }
  });

  it('opens the first screen with pictured dishes only, and keeps the link query-safe', () => {
    const hero = heroCards(catalog, new Date('2026-08-20T00:00:00Z'));
    assert.ok(hero.length >= 2);
    assert.ok(hero.every((card) => card.image));
    assert.equal(exploreHref({ q: 'dinner without an oven' }), '/explore?q=dinner+without+an+oven&mode=all');
  });

  it('opens on what people in the USA eat most, with Italy, the Mediterranean, Asia, Cameroon and Haiti in the mix', async () => {
    const { recipes } = await import('../data.js');
    const { existsSync } = await import('node:fs');
    const real = recipes.filter((recipe) => recipe.image && existsSync(new URL(`../../web${recipe.image}`, import.meta.url)));
    const cards = heroCards(real, new Date('2026-11-15T12:00:00Z'));
    assert.equal(cards.length, HERO_IDS.length, 'every hero dish exists with a picture on disk');
    const cuisineOf = (id) => String(real.find((recipe) => recipe.id === id).cuisine);
    const cuisines = HERO_IDS.map(cuisineOf);
    const american = cuisines.filter((name) => /^American$/.test(name)).length;
    for (const name of new Set(cuisines)) if (name !== 'American') assert.ok(american > cuisines.filter((other) => other === name).length, `American leads ${name}`);
    assert.ok(american >= 5);
    for (const need of [/^Italian$/, /^Moroccan$|^Greek$|^Mediterranean$/, /^Chinese$|^Korean$|^Thai$|^Japanese$|^Indian$/, /^Cameroon/, /^Haiti/]) assert.ok(cuisines.some((name) => need.test(name)), String(need));
    // Neighbours and the slide two places on (the wide layout) are never the same cuisine.
    for (let i = 0; i < cuisines.length; i += 1) for (const step of [1, 2]) assert.notEqual(cuisines[i], cuisines[(i + step) % cuisines.length], `slides ${i} and ${(i + step) % cuisines.length}`);
  });

  it('shows each part of a holiday menu in turn and never the same title twice', async () => {
    const turkeys = ['a', 'b', 'c', 'd'].map((x) => dish(`turkey-${x}`, 'American', { title: `Turkey ${x}` }));
    const pies = [dish('pie-a', 'American', { title: 'Pumpkin Pie' }), dish('pie-b', 'American', { title: 'Pecan Pie' })];
    const sides = [dish('side-a', 'American', { title: 'Cornbread Stuffing' })];
    const occasion = () => ({ total: 7, sections: [['Mains', turkeys], ['Desserts', pies], ['Sides', sides]], recipes: [...turkeys, ...pies, ...sides] });
    const feed = await buildHomeFeed({ now: new Date('2026-11-15T19:00:00Z'), hour: 19, recipes: catalog, search, occasion, shelfSize: 4 });
    const titles = feed.season.items.map((item) => item.title);
    assert.deepEqual(titles.slice(0, 3), ['Turkey a', 'Pumpkin Pie', 'Cornbread Stuffing']);
    assert.equal(new Set(titles).size, titles.length);
    const twice = await buildHomeFeed({ now: new Date('2026-08-20T19:00:00Z'), hour: 19, recipes: catalog, shelfSize: 8, search: async () => ({ total: 2, recipes: [dish('x1', 'Mexican', { title: 'Ful Medames' }), dish('x2', 'Mexican', { title: 'Ful  Medames' })] }) });
    assert.equal(twice.shelves[0].items.length, 1);
  });

  it('drops boilerplate sentences that cut off mid-thought', () => {
    assert.equal(hookOf({ description: 'See the source notes for a related recipe; this version is.' }), '');
    assert.equal(cardOf({ id: 'x', title: 'X', cuisine: 'International', description: '' }).origin, '');
  });
});
