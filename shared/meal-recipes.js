// The saved soup-and-sandwich meal. Later searches reuse these recipes.
// They are AI-assisted and have not been kitchen-tested. No photograph is stored.

const RECIPES = [
  {
    id: 'tomato-soup',
    title: 'Tomato soup',
    description: 'A smooth, comforting tomato soup with softened onion and a little cream to mellow the tomatoes.',
    cuisine: '',
    diet: ['Vegetarian', 'Gluten-free'],
    meals: [],
    minutes: 40,
    prepMinutes: 10,
    cookMinutes: 30,
    waitMinutes: 0,
    servings: 4,
    difficulty: 'Easy',
    source: 'generated',
    aiAssisted: true,
    privacy: 'public',
    image: '',
    ingredients: [
      { name: 'olive oil', amount: '2', unit: 'tbsp' },
      { name: 'onion', amount: '150', unit: 'g' },
      { name: 'garlic', amount: '2', unit: 'cloves' },
      { name: 'canned crushed tomatoes', amount: '800', unit: 'g' },
      { name: 'vegetable broth', amount: '500', unit: 'ml' },
      { name: 'heavy cream', amount: '100', unit: 'ml' },
      { name: 'salt', amount: '0.5', unit: 'tsp' },
      { name: 'ground black pepper', amount: '0.25', unit: 'tsp' },
    ],
    steps: [
      'Peel and finely chop 150 g onion and mince 2 cloves garlic with a knife, taking about 10 minutes. The onion should be in small, even pieces and the garlic finely minced.',
      'Warm 2 tbsp olive oil in a large saucepan over medium heat. Add the chopped onion and cook for about 7 minutes, stirring often, until soft and translucent without browning.',
      'Add the minced garlic and cook over medium heat for about 1 minute, stirring, until fragrant but not browned.',
      'Add 800 g canned crushed tomatoes, 500 ml vegetable broth, 0.5 tsp salt, and 0.25 tsp ground black pepper. Bring to a gentle boil over medium-high heat, about 4 minutes, then reduce to low heat and simmer uncovered for about 15 minutes, stirring occasionally, until slightly thickened and the onion is very tender.',
      'Take the saucepan off the heat and blend the tomato soup with an immersion blender for about 1 minute, keeping the blade submerged to prevent splashes, until smooth.',
      'Stir in 100 ml heavy cream and warm over low heat for about 2 minutes, stirring, until evenly combined and steaming gently without boiling. Ladle into four bowls.',
    ],
  },
  {
    id: 'grilled-cheese',
    title: 'Grilled cheese',
    description: 'Crisp, buttery bread with a melty cheddar and mozzarella filling, plus a little Dijon mustard for tang.',
    cuisine: 'American',
    diet: ['Vegetarian'],
    meals: [],
    minutes: 32,
    prepMinutes: 10,
    cookMinutes: 22,
    waitMinutes: 0,
    servings: 4,
    difficulty: 'Easy',
    source: 'generated',
    aiAssisted: true,
    privacy: 'public',
    image: '',
    ingredients: [
      { name: 'sandwich bread', amount: '8', unit: 'slices' },
      { name: 'unsalted butter', amount: '4', unit: 'tbsp', note: 'softened' },
      { name: 'Dijon mustard', amount: '2', unit: 'tsp' },
      { name: 'cheddar cheese', amount: '8', unit: 'oz', note: 'thinly sliced' },
      { name: 'low-moisture mozzarella cheese', amount: '4', unit: 'oz', note: 'shredded' },
      { name: 'ground black pepper', amount: '0.25', unit: 'tsp' },
    ],
    steps: [
      'Spread 4 tbsp softened unsalted butter evenly over one side of each of the 8 slices of sandwich bread, working at room temperature for about 3 minutes. The butter should reach the edges in a thin, even layer.',
      'Turn the bread buttered-side down. Spread 2 tsp Dijon mustard across the unbuttered sides of 4 slices. Divide 8 oz sliced cheddar and 4 oz shredded mozzarella evenly over those slices, then season with 0.25 tsp ground black pepper. Close with the remaining bread, buttered-side out, and press gently. Allow about 7 minutes for assembly; the cheese should sit evenly inside the bread rather than spilling over the edges.',
      'Warm a large skillet over medium-low heat for about 2 minutes. It is ready for the buttered bread when you can feel steady warmth with your hand held safely above the surface; the skillet should not be smoking.',
      'Place 2 assembled cheese sandwiches in the skillet over medium-low heat. Cook for about 5 minutes per side, turning carefully with a spatula, until the bread is evenly golden and the cheese has melted through. If the bread browns before the cheese melts, reduce the heat to low. Transfer to plates.',
      'Cook the remaining 2 assembled cheese sandwiches in the same skillet over medium-low heat for about 5 minutes per side, until both sides are golden and the cheese is melted. Reduce the heat to low if the bread colors too quickly. Cut all 4 sandwiches in half and serve while the filling is hot and stretchy.',
    ],
  },
];

const keyOf = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function mealRecipes() {
  return RECIPES.map((recipe) => ({ ...recipe, ingredients: recipe.ingredients.map((item) => ({ ...item })), steps: [...recipe.steps] }));
}

export function mealRecipeById(id) {
  return mealRecipes().find((recipe) => recipe.id === String(id || '')) || null;
}

// An exact dish name reuses the saved recipe. A diet rewrite such as "Tomato soup (vegan)" does not.
export function mealRecipeFor(asked) {
  const key = keyOf(asked);
  return mealRecipes().find((recipe) => keyOf(recipe.title) === key) || null;
}
