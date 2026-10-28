export const testRecipe = {
  id: 'test-recipe-1',
  title: 'Quick Pasta Carbonara',
  description: 'A classic Italian pasta dish with eggs, cheese, pancetta and black pepper.',
  ingredients: [
    { name: 'spaghetti', amount: '400', unit: 'g', optional: false },
    { name: 'pancetta or bacon', amount: '150', unit: 'g', optional: false },
    { name: 'eggs', amount: '3', unit: 'whole', optional: false },
    { name: 'Pecorino Romano', amount: '50', unit: 'g', optional: false },
    { name: 'Parmigiano Reggiano', amount: '50', unit: 'g', optional: false },
    { name: 'black pepper', amount: '2', unit: 'tsp', optional: false },
    { name: 'salt', amount: '', unit: 'to taste', optional: false }
  ],
  steps: [
    'Bring a large pot of salted water to boil.',
    'While waiting for the water, cut the pancetta into small cubes.',
    'In a bowl, whisk together the eggs, grated cheeses, and black pepper.',
    'Cook spaghetti in the boiling water according to package instructions.',
    'While pasta cooks, fry pancetta in a large pan until crispy.',
    'Reserve 1 cup of pasta water, then drain the pasta.',
    'Working quickly, add hot pasta to the pan with pancetta.',
    'Remove pan from heat, add egg mixture and stir vigorously.',
    'Add pasta water as needed to create a creamy sauce.',
    'Serve immediately with extra cheese and black pepper.'
  ],
  prep_time: '10 min',
  cook_time: '15 min',
  total_time: '25 min',
  servings: '4 servings',
  tips: [
    'Use room temperature eggs to prevent the sauce from becoming grainy',
    'Never add the egg mixture while the pan is on the heat - it will scramble!',
    'Stir quickly and continuously when adding the egg mixture',
    'The heat from the pasta will cook the eggs gently to create a silky sauce',
    'Add the pasta water gradually until you reach your desired consistency'
  ],
  image: 'https://example.com/carbonara.jpg'
}; 