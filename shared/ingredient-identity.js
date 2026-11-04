// One food has one record. A regional name is attached only when it is the same food.
// A context-dependent name is stored and is not used as an automatic match.
// Miso and doenjang stay separate.
export const IDENTITIES = [
  {
    name: 'Cassava',
    cuisines: ['African', 'Caribbean', 'Latin American'],
    aliases: [
      { name: 'Yuca', kind: 'same' },
      { name: 'Manioc', kind: 'same' },
    ],
  },
  {
    name: 'Eggplant',
    cuisines: ['European', 'South Asian', 'Middle Eastern'],
    aliases: [
      { name: 'Aubergine', kind: 'same' },
      { name: 'Brinjal', kind: 'same' },
    ],
  },
  {
    name: 'Coriander leaves',
    cuisines: ['Asian', 'Latin American', 'Middle Eastern'],
    aliases: [
      { name: 'Cilantro', kind: 'same' },
      { name: 'Fresh coriander', kind: 'same' },
    ],
  },
  {
    name: 'Scotch bonnet pepper',
    cuisines: ['Caribbean', 'West African'],
    aliases: [{ name: 'Bonney pepper', kind: 'same' }],
  },
  {
    name: 'Taro',
    cuisines: ['African', 'Caribbean', 'Asian', 'Pacific'],
    aliases: [
      { name: 'Cocoyam', kind: 'context' },
      { name: 'Dasheen', kind: 'context' },
    ],
    note: 'Cocoyam and dasheen are recorded names. They are not treated as the same food in every kitchen.',
  },
  {
    name: 'Miso',
    cuisines: ['Japanese'],
    aliases: [],
    note: 'Fermented soybean paste from Japan. Distinct from doenjang.',
  },
  {
    name: 'Doenjang',
    cuisines: ['Korean'],
    aliases: [],
    note: 'Fermented soybean paste from Korea. Distinct from miso.',
  },
];

export const INGREDIENT_SOURCES = [
  { id: 'usda', name: 'USDA FoodData Central', license: 'CC0', status: 'imported', note: 'Nutrition is stored only for the exact USDA foods already checked. Per 100 g of that food.' },
  { id: 'openfoodfacts', name: 'Open Food Facts', license: 'ODbL', status: 'separate', note: 'Packaged products stay in their own table. Product labels are not copied into the ingredient list. The Hugging Face product-database mirror is the same packaged-food list, about 4.97 million rows, and that page lists ODbL and AGPL-3.0. ODbL share-alike applies to those products.' },
  { id: 'wikidata', name: 'Wikidata', license: 'CC0', status: 'imported', note: 'English names of items Wikidata classifies as a food ingredient, plus foods Wikidata lists in a dish of a cuisine. A cuisine link is that dish cuisine. A Wikidata alias is stored and is not an automatic match.' },
  { id: 'cuisine-catalog', name: 'Cuisine recipes', license: 'cuisine', status: 'imported', note: 'Ingredient names written on published Cuisine recipes, plus the regional names checked above.' },
  { id: 'fao-infoods', name: 'FAO / INFOODS', license: '', status: 'not_connected', note: 'Regional food composition is not imported.' },
  { id: 'eurofir', name: 'EuroFIR', license: '', status: 'not_connected', note: 'European food composition is not imported.' },
  { id: 'foodon', name: 'FoodOn', license: '', status: 'not_connected', note: 'The food ontology is not imported.' },
];

export const INGREDIENT_TARGET = '10,000 to 25,000 distinct ingredients is a target. It is not the current count.';
