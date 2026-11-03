// What Cuisine may store. A download is not permission to republish a recipe.
export const RECIPE_SOURCES = [
  { id: 'wikidata', name: 'Wikidata', license: 'CC0', decision: 'imported', kind: 'dishes', note: 'Dish names, country links, and some photographs. These records are not cooking methods.' },
  { id: 'open-recipe-archive', name: 'Open Recipe Archive', license: 'public-domain', decision: 'imported', kind: 'names', note: 'Public-domain historical titles are stored as dish names. The book text is not published as a modern tested recipe.' },
  { id: 'cuisine-catalog', name: 'Cuisine catalog', license: 'cuisine', decision: 'published', kind: 'recipes', note: 'Written recipes shipped with Cuisine.' },
  { id: 'openfoodfacts', name: 'Open Food Facts', license: 'ODbL', decision: 'imported', kind: 'products', note: 'Packaged products. Not recipes. A country on a product is where it is sold.' },
  { id: 'usda', name: 'USDA FoodData Central', license: 'CC0', decision: 'imported', kind: 'ingredients', note: 'Exact plain-ingredient matches, per 100 g. Not a cooked dish and not a packaged product.' },
  { id: 'community', name: 'Community cooks', license: 'cook', decision: 'open', kind: 'recipes', note: 'A cook can publish a recipe. Blocked drafts are refused.' },
  { id: 'wikibooks', name: 'Wikibooks Cookbook', license: 'CC BY-SA', decision: 'withheld', kind: 'recipes', note: 'The recipe text is share-alike. It is not copied into the catalog.' },
  { id: 'themealdb', name: 'TheMealDB', license: 'API terms', decision: 'withheld', kind: 'recipes', note: 'The free test key is not a license to store the meals in the published app.' },
  { id: 'recipenlg', name: 'RecipeNLG', license: 'research', decision: 'withheld', kind: 'recipes', note: 'Research dataset. Commercial republication is not cleared.' },
  { id: 'xiachufang', name: 'XiaChuFang corpus', license: 'unverified', decision: 'withheld', kind: 'recipes', note: 'Rights are not verified.' },
  { id: 'recipe1m', name: 'Recipe1M+', license: 'research', decision: 'withheld', kind: 'recipes', note: 'Scraped research corpus. Not imported.' },
];

export function sourceDecision(id) {
  return RECIPE_SOURCES.find((source) => source.id === id) || null;
}

export function importableSources() {
  return RECIPE_SOURCES.filter((source) => source.decision === 'imported' || source.decision === 'published' || source.decision === 'open');
}
