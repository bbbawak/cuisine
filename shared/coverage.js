// Country rows come from the directory plus the dish table.
// A dish listed in two countries is counted in both rows.
// Totals are table counts, so they are not the sum of the rows.

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function rowFor(code, name, measured) {
  const dishes = number(measured?.dishes);
  const completeRecipes = number(measured?.with_recipe ?? measured?.withRecipe);
  const images = number(measured?.with_image ?? measured?.withImage);
  const missing = measured?.missing_recipe ?? measured?.missingRecipe;
  return {
    code,
    name,
    dishes,
    completeRecipes,
    aiRecipes: number(measured?.ai_recipes ?? measured?.aiRecipes),
    missingRecipes: missing == null ? Math.max(0, dishes - completeRecipes) : number(missing),
    images,
  };
}

export function countryCoverage(directory, measured, totals = {}) {
  const by = new Map();
  for (const row of measured || []) {
    if (row?.code) by.set(row.code, row);
  }
  const seen = new Set();
  const countries = [];
  for (const country of directory || []) {
    seen.add(country.code);
    countries.push(rowFor(country.code, country.name, by.get(country.code)));
  }
  for (const [code, row] of by) {
    if (!seen.has(code)) countries.push(rowFor(code, code, row));
  }
  countries.sort((a, b) => b.dishes - a.dishes || a.name.localeCompare(b.name));
  return {
    countries,
    directorySize: (directory || []).length,
    countriesWithDishes: countries.filter((row) => row.dishes > 0).length,
    totals: {
      dishes: number(totals.dishes),
      completeRecipes: number(totals.withRecipe),
      missingRecipes: number(totals.missingRecipe),
      images: number(totals.withImage),
      catalogRecipes: number(totals.catalogRecipes),
      namesOnly: number(totals.namesOnly),
      communityPublished: number(totals.communityPublished),
      aiRecipes: number(totals.aiRecipes),
      products: number(totals.products),
    },
    claim: 'One million usable recipes are not stored.',
    synthetic: false,
  };
}
