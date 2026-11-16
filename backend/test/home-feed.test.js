import assert from 'node:assert/strict';
import { buildHomeFeed, cardOf, countryOfTheDay, countriesWithRecipes, dayPartOf, easterOf, exploreHref, heroCards, hookOf, nthWeekday, seasonFor, worldCards } from '../home-feed.js';

// Fixtures only: a small catalog and a search that counts it the way Explore would.
const dish = (id, cuisine, extra = {}) => ({ id, title: id.replace(/-/g, ' '), cuisine, image: `/photos/${id}.jpg`, imageSource: 'generated', minutes: 30, meals: ['dinner'], description: 'A pot of beans simmered slowly. One way to make it, not kitchen-tested.', ...extra });
const catalog = [
  ...['a', 'b', 'c', 'd', 'e'].map((x) => dish(`mx-${x}`, 'Mexican')),
  ...['a', 'b', 'c', 'd', 'e'].map((x) => dish(`cm-${x}`, 'Cameroonian')),
  ...['a', 'b', 'c', 'd', 'e'].map((x) => dish(`jp-${x}`, 'Japanese')),
  ...['a', 'b'].map((x) => dish(`it-${x}`, 'Italian')),
  dish('suya', 'Nigerian'), dish('ndole', 'Cameroonian'), dish('tagine', 'Moroccan'),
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
    assert.equal(dayPartOf(19), 'dinner');
    assert.equal(dayPartOf(2), 'dinner');
    assert.equal(dayPartOf(undefined), 'dinner');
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
