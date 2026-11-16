// Goat dishes from West Africa. AI-assisted and not kitchen-tested. Each is one common home version, not every household version.
// No picture is attached: a recipe with no photograph says so instead of using a stand-in.
const HOT_PEPPER = 'An adult handles the scotch bonnet. Do not touch your eyes, and wash hands and the board after.';
const GOAT_LEFTOVERS = ['Refrigerate within 2 hours and eat within 3 to 4 days. Reheat cooked goat to 74°C / 165°F. That temperature is USDA leftover guidance.'];

function goat(partial) {
  const wait = partial.waitMinutes || 0;
  return {
    diet: [],
    meals: ['lunch', 'dinner'],
    difficulty: 'Medium',
    waitMinutes: 0,
    tags: ['goat', 'meat'],
    source: 'generated',
    sourceLabel: 'AI-assisted',
    aiAssisted: true,
    author: '',
    image: '',
    imageSource: '',
    imageLabel: '',
    imageCredit: '',
    originSources: [],
    originNote: '',
    equipment: ['Knife', 'Cutting board', 'Heavy pot with a lid', 'Food thermometer'],
    storageGuidance: GOAT_LEFTOVERS,
    ...partial,
    minutes: partial.prepMinutes + partial.cookMinutes + wait,
  };
}

export const goatRecipes = [
  goat({
    id: 'peppered-goat-meat', title: 'Peppered Goat Meat', aliases: ['Asun', 'Nigerian peppered goat'], cuisine: 'Nigeria', country: 'Nigeria',
    description: 'Nigerian peppered goat meat, also called asun when it is smoked or grilled: goat boiled until tender with onion, ginger, and thyme, browned, then tossed in a thick red pepper sauce of bell pepper, tomato, and scotch bonnet pepper. Serves 6 as a main with boiled yam, fried plantain, or bread. One home version, not every household.',
    prepMinutes: 25, cookMinutes: 125, servings: 6, difficulty: 'Medium', tags: ['goat', 'meat', 'pepper', 'spicy'],
    equipment: ['Heavy pot with a lid', 'Large skillet', 'Blender', 'Food thermometer'],
    ingredients: [
      { name: 'Goat meat', amount: '1.2', unit: 'kg', note: 'bone-in, cut into 4 cm pieces, washed' },
      { name: 'Onion', amount: '2', unit: 'pcs', note: 'one quartered, one cut into rough chunks for the sauce' },
      { name: 'Garlic', amount: '5', unit: 'cloves', note: 'two crushed for the pot, three for the sauce' },
      { name: 'Fresh ginger', amount: '25', unit: 'g', note: 'one thumb-sized piece, sliced' },
      { name: 'Seasoning cube', amount: '2', unit: 'pcs', note: 'bouillon cubes' },
      { name: 'Dried thyme', amount: '1', unit: 'tsp' },
      { name: 'Curry powder', amount: '1', unit: 'tbsp' },
      { name: 'Salt', amount: '1.5', unit: 'tsp', note: 'plus more to taste at the end' },
      { name: 'Water', amount: '600', unit: 'ml' },
      { name: 'Red bell pepper', amount: '3', unit: 'pcs', note: 'seeded and chopped' },
      { name: 'Tomato', amount: '3', unit: 'pcs', note: 'chopped' },
      { name: 'Scotch bonnet pepper', amount: '2', unit: 'pcs', note: 'seeded for less heat, left whole inside for more' },
      { name: 'Vegetable oil', amount: '120', unit: 'ml' },
    ],
    substitutions: [
      'Lamb or mutton leg works if goat is hard to find. Check it against the same thermometer reading and add 10 to 15 minutes if it is still firm.',
      'Use 1 habanero in place of each scotch bonnet. The heat is similar.',
    ],
    steps: [
      'Put the goat in a heavy pot with the quartered onion, 2 crushed garlic cloves, the ginger, seasoning cubes, thyme, curry powder, salt, and the 600 ml of water. Bring to a boil over high heat and skim the gray foam for the first 5 minutes.',
      'Cover and cook over low to medium heat for 75 to 90 minutes, adding a splash of water if the pot dries out. The goat is ready when a fork slides into the thickest piece with little resistance, the meat pulls toward the bone, and a food thermometer in the thickest piece reads at least 71°C / 160°F.',
      'Lift the goat out and keep 250 ml of the cooking liquid. Pat the pieces dry. Heat 3 tablespoons of the oil in a large skillet over medium-high heat and brown the goat in batches for 8 to 10 minutes, turning, until the edges are deep brown and crisp.',
      `Blend the bell peppers, tomatoes, the chunked onion, 3 garlic cloves, and the scotch bonnet pepper into a coarse sauce. ${HOT_PEPPER}`,
      'Heat the remaining oil in the pot over medium heat. Add the blended sauce and cook for 20 to 25 minutes, stirring every few minutes. It is ready when the sauce has reduced by about half, no raw tomato smell remains, and red oil rises and pools at the edges.',
      'Add the browned goat and 125 ml of the kept cooking liquid. Simmer over low heat for 10 minutes, turning the pieces, until the sauce clings to the meat. Taste and add salt. Serve hot with boiled yam, fried plantain, or bread.',
    ],
  }),
  goat({
    id: 'goat-pepper-soup', title: 'Goat Pepper Soup', aliases: ['Goat meat pepper soup'], cuisine: 'Cameroon', country: 'Cameroon', countries: ['Cameroon', 'Nigeria'],
    description: 'A thin, peppery, aromatic soup of goat meat on the bone, made with pepper soup spice, ginger, onion, and scotch bonnet pepper, with scent leaf at the end. Cooked in Nigeria and Cameroon, where the spice blend changes from home to home. Serves 6 as a starter or a light meal. One home version.',
    prepMinutes: 20, cookMinutes: 105, waitMinutes: 15, servings: 6, difficulty: 'Easy', tags: ['goat', 'meat', 'soup', 'pepper', 'spicy'],
    waitNote: 'The 15 minutes are the seasoned goat resting before it goes in the pot.',
    ingredients: [
      { name: 'Goat meat', amount: '1', unit: 'kg', note: 'bone-in, cut into 4 cm pieces, washed' },
      { name: 'Onion', amount: '1', unit: 'pcs', note: 'grated' },
      { name: 'Garlic', amount: '3', unit: 'cloves', note: 'crushed' },
      { name: 'Fresh ginger', amount: '20', unit: 'g', note: 'grated' },
      { name: 'Pepper soup spice', amount: '2', unit: 'tbsp', note: 'ground West African blend, in two equal parts' },
      { name: 'Seasoning cube', amount: '2', unit: 'pcs' },
      { name: 'Salt', amount: '1.5', unit: 'tsp', note: 'plus more to taste at the end' },
      { name: 'Scotch bonnet pepper', amount: '2', unit: 'pcs', note: 'one chopped, one left whole' },
      { name: 'Water', amount: '2', unit: 'L' },
      { name: 'Scent leaf', amount: '15', unit: 'g', note: 'or fresh basil leaves, torn' },
    ],
    substitutions: [
      'No ready-made pepper soup spice: use 1 tsp ground black pepper, 1 tsp ground ginger, and 1/2 tsp ground nutmeg for the 2 tablespoons. The flavor is simpler.',
      'Scent leaf is sold at African grocers. Fresh basil is the nearest common leaf.',
    ],
    steps: [
      'Mix the goat with the grated onion, garlic, ginger, 1 tablespoon of the pepper soup spice, the seasoning cubes, salt, and the chopped scotch bonnet pepper. Leave it for 15 minutes.',
      'Put the goat and any liquid in a heavy pot with 500 ml of the water. Cover and cook over medium heat for 20 minutes, until the meat has released its juices and turned gray-brown on the outside.',
      'Add the remaining 1.5 L of water, the whole scotch bonnet pepper, and the second tablespoon of spice. Bring to a boil over high heat and skim the foam for the first 10 minutes.',
      `Turn the heat to low, cover, and simmer for 60 to 75 minutes, until a fork slides into the thickest piece with little resistance and a food thermometer in the thickest piece reads at least 71°C / 160°F. ${HOT_PEPPER}`,
      'Stir in the scent leaf and simmer for 3 minutes. Taste the broth and add salt. Lift out the whole scotch bonnet pepper if you want it milder. Serve hot in bowls, bones in, with the broth.',
    ],
  }),
];
