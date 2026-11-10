// Gambia end-to-end check. Read-only GETs. Usage: node benchmark/gambia-check.mjs [baseUrl]
// Checks identity and discoverability of the eight named dishes by name, by alternate spelling, and by country.
// It does not claim the dishes are accurate. Accuracy of a recipe is a separate review (see CUISINE_RECIPE_VALIDATION_REPORT.md).
const base = process.argv[2] || 'http://localhost:5577';
const DISHES = [
  { name: 'Domoda', spellings: ['domoda', 'domodah', 'domada', 'Domoda gambia'] },
  { name: 'Benachin', spellings: ['benachin', 'benechin', 'benachin gambia', 'Benechin rice'] },
  { name: 'Yassa', spellings: ['yassa', 'yasa', 'yassa gambia'] },
  { name: 'Supakanja', spellings: ['supakanja', 'superkanja', 'supa kanja', 'super kanja'] },
  { name: 'Plasas', spellings: ['plasas', 'plasass', 'palaver sauce gambia', 'Plasas gambia'] },
  { name: 'Mbahal', spellings: ['mbahal', 'mbahall', 'mbahal gambia'] },
  { name: 'Cherreh', spellings: ['cherreh', 'chereh', 'cheret', 'cherreh gambia'] },
  { name: 'Tapalapa', spellings: ['tapalapa', 'tapa lapa', 'tapalapa bread', 'Tapalapa gambia'] },
];
const get = async (path) => { const response = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(30000) }); if (!response.ok) throw new Error(`${path} -> HTTP ${response.status}`); return response.json(); };
const fold = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const rows = [];
for (const dish of DISHES) {
  const row = { dish: dish.name, byName: false, countries: [], recipe: false, image: false, spellings: {} };
  for (const q of dish.spellings) {
    const data = await get(`/api/search/dishes?q=${encodeURIComponent(q)}&limit=8`);
    const hit = (data.results || []).find((item) => fold(item.name) === fold(dish.name) || (item.aliases || []).some((alias) => fold(alias) === fold(dish.name)));
    row.spellings[q] = hit ? { found: true, rank: (data.results || []).indexOf(hit) + 1, corrected: data.corrected || '' } : { found: false, top: data.results?.[0]?.name || null };
    if (hit && fold(q) === fold(dish.name)) Object.assign(row, { byName: true, countries: hit.countries || [], recipe: Boolean(hit.recipeId), image: Boolean(hit.image), aliases: hit.aliases || [] });
  }
  rows.push(row);
}
const countryRuns = {};
for (const q of ['Gambia', 'Gambian food', 'food from the Gambia', 'dishes from the Gambia', 'the Gambia', 'Gambian dishes']) {
  const catalog = await get(`/api/catalog/search?q=${encodeURIComponent(q)}&limit=40`);
  const names = [...(catalog.dishes || []), ...(catalog.relatedDishes || [])].flatMap((item) => [item.name, ...(item.aliases || [])]);
  countryRuns[q] = { country: catalog.country?.name || catalog.country || null, dishes: names.length, missing: DISHES.filter((dish) => !names.some((name) => fold(name) === fold(dish.name))).map((dish) => dish.name) };
}
const summary = {
  base, checkedAt: new Date().toISOString(),
  foundByName: rows.filter((row) => row.byName).length, of: DISHES.length,
  withRecipeStored: rows.filter((row) => row.recipe).length,
  withImage: rows.filter((row) => row.image).length,
  spellingsFound: rows.reduce((total, row) => total + Object.values(row.spellings).filter((item) => item.found).length, 0),
  spellingsTried: rows.reduce((total, row) => total + Object.keys(row.spellings).length, 0),
};
console.log(JSON.stringify({ summary, rows, countryRuns }, null, 2));
