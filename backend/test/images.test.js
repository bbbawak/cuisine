import assert from 'assert';
import { createLibrary, visualIdentity } from '../images.js';

function dish(overrides) {
  return {
    id: 'jollof',
    title: 'Jollof Rice',
    cuisine: 'Nigeria',
    servings: 6,
    ingredients: [
      { name: 'Rice', amount: '3', unit: 'cup' },
      { name: 'Tomato', amount: '4', unit: 'pcs' },
      { name: 'Onion', amount: '1', unit: 'pcs' },
      { name: 'Oil', amount: '3', unit: 'tbsp' },
    ],
    steps: ['Fry the tomato paste.', 'Stir in the rice and stock.'],
    image: 'https://images.example/jollof.jpg',
    ...overrides,
  };
}

describe('food photo library', () => {
  it('reuses one approved photo for the same recipe, including a different serving count', () => {
    const library = createLibrary();
    library.seed([dish()]);
    const first = library.attach(dish());
    const second = library.attach(dish({ servings: 2, ingredients: [{ name: 'Rice', amount: '1', unit: 'cup' }, { name: 'Tomato', amount: '2', unit: 'pcs' }, { name: 'Onion', amount: '1', unit: 'pcs' }] }));
    assert.equal(first.url, 'https://images.example/jollof.jpg');
    assert.equal(second.url, first.url);
    assert.equal(second.id, first.id);
    assert.equal(library.records.length, 1);
  });

  it('labels a Nigerian jollof photo as a similar dish on Ghanaian jollof', () => {
    const library = createLibrary();
    library.seed([dish()]);
    const ghana = library.attach(dish({ id: 'jollof-ghana', title: 'Jollof Rice', cuisine: 'Ghana' }));
    assert.equal(ghana.url, 'https://images.example/jollof.jpg');
    assert.equal(ghana.level, 3);
    assert.match(ghana.label, /similar dish/);
    assert.notEqual(visualIdentity(dish()).variationId, visualIdentity(dish({ cuisine: 'Ghana' })).variationId);
  });

  it('uses one representative photo for the same dish when the protein changes', () => {
    const library = createLibrary();
    const beef = dish({
      id: 'ndole-beef',
      title: 'Ndole',
      cuisine: 'Cameroon',
      ingredients: [{ name: 'Bitterleaf', amount: '300', unit: 'g' }, { name: 'Peanut butter', amount: '4', unit: 'tbsp' }, { name: 'Beef', amount: '400', unit: 'g' }],
      image: 'https://images.example/ndole-beef.jpg',
    });
    library.seed([beef]);
    const shrimp = library.attach(dish({
      id: 'ndole-shrimp',
      title: 'Ndole',
      cuisine: 'Cameroon',
      ingredients: [{ name: 'Bitterleaf', amount: '300', unit: 'g' }, { name: 'Peanut butter', amount: '4', unit: 'tbsp' }, { name: 'Shrimp', amount: '400', unit: 'g' }],
    }));
    assert.equal(shrimp.url, 'https://images.example/ndole-beef.jpg');
    assert.equal(shrimp.level, 2);
    assert.match(shrimp.label, /Representative/);
  });

  it('does not match a photo from the recipe name alone', () => {
    const library = createLibrary();
    library.seed([dish()]);
    const pasta = library.attach(dish({
      id: 'not-jollof',
      title: 'Jollof Rice',
      cuisine: 'Italian',
      ingredients: [{ name: 'Spaghetti', amount: '400', unit: 'g' }, { name: 'Cheese', amount: '50', unit: 'g' }],
      steps: ['Boil the pasta.'],
    }));
    assert.equal(pasta.url, '');
  });

  it('labels a close jollof recipe with the traditional photograph', () => {
    const library = createLibrary();
    library.seed([dish()]);
    const ghana = library.attach(dish({
      id: 'jollof-gluten',
      title: 'Gluten-Free Jollof Rice',
      dish: 'Jollof',
      cuisine: 'Ghana',
      ingredients: [{ name: 'Rice', amount: '2', unit: 'cup' }, { name: 'Tomato', amount: '3', unit: 'pcs' }, { name: 'Onion', amount: '1', unit: 'pcs' }],
    }));
    assert.equal(ghana.level, 3);
    assert.equal(ghana.url, 'https://images.example/jollof.jpg');
    const smoky = library.attach(dish({
      id: 'jollof-smoky',
      title: 'Smoky Jollof Rice',
      dish: 'Jollof',
      cuisine: 'Nigeria',
    }));
    assert.equal(smoky.level, 2);
    assert.match(smoky.label, /Representative/);
  });

  it('keeps chicken fried rice and vegetable fried rice on different photos', () => {
    const chicken = visualIdentity({
      id: 'chicken-rice',
      title: 'Chicken Fried Rice',
      cuisine: 'Chinese',
      ingredients: [{ name: 'Rice' }, { name: 'Chicken' }, { name: 'Egg' }],
      steps: ['Stir-fry the rice.'],
    });
    const vegetable = visualIdentity({
      id: 'vegetable-rice',
      title: 'Vegetable Fried Rice',
      cuisine: 'Chinese',
      ingredients: [{ name: 'Rice' }, { name: 'Carrot' }, { name: 'Egg' }],
      steps: ['Stir-fry the rice.'],
    });
    assert.notEqual(chicken.variationId, vegetable.variationId);
    const library = createLibrary();
    library.seed([{
      id: 'chicken-rice',
      title: 'Chicken Fried Rice',
      cuisine: 'Chinese',
      ingredients: [{ name: 'Rice' }, { name: 'Chicken' }, { name: 'Egg' }],
      steps: ['Stir-fry the rice.'],
      image: 'https://images.example/chicken-rice.jpg',
    }]);
    assert.equal(library.attach({
      id: 'vegetable-rice',
      title: 'Vegetable Fried Rice',
      cuisine: 'Chinese',
      ingredients: [{ name: 'Rice' }, { name: 'Carrot' }, { name: 'Egg' }],
      steps: ['Stir-fry the rice.'],
    }).url, '');
  });

  it('hides a photograph that is shared by two different dishes', () => {
    const library = createLibrary();
    const shared = 'https://images.example/salad.jpg';
    library.seed([
      dish({ id: 'egusi', title: 'Egusi Soup', cuisine: 'Nigeria', image: shared, ingredients: [{ name: 'Spinach' }, { name: 'Onion' }] }),
      dish({ id: 'miso', title: 'Miso Soup', cuisine: 'Japanese', image: shared, ingredients: [{ name: 'Miso' }, { name: 'Tofu' }] }),
    ]);
    assert.equal(library.attach(dish({ id: 'egusi', title: 'Egusi Soup', cuisine: 'Nigeria', ingredients: [{ name: 'Spinach' }, { name: 'Onion' }] })).url, '');
    assert.equal(library.attach(dish({ id: 'miso', title: 'Miso Soup', cuisine: 'Japanese', ingredients: [{ name: 'Miso' }, { name: 'Tofu' }] })).url, '');
  });

  it('does not publish a generated picture before approval, and a replacement updates the recipe', async () => {
    const library = createLibrary();
    const recipe = dish({ id: 'egusi', title: 'Egusi Soup', image: '' });
    const pending = library.attach(recipe);
    assert.equal(pending.url, '');
    let calls = 0;
    await Promise.all([
      library.generate(pending.id, () => {
        calls += 1;
        return Promise.resolve('https://images.example/generated.jpg');
      }),
      library.generate(pending.id, () => {
        calls += 1;
        return Promise.resolve('https://images.example/other.jpg');
      }),
    ]);
    assert.equal(calls, 1);
    assert.equal(library.attach(recipe).url, '');
    library.review(pending.id, 'approve');
    assert.equal(library.attach(recipe).url, '');
    library.review(pending.id, 'replace', 'https://images.example/real-egusi.jpg');
    assert.equal(library.attach(recipe).url, '');
    library.review(pending.id, 'approve');
    assert.equal(library.attach(recipe).url, 'https://images.example/real-egusi.jpg');
  });

  it('hides a picture stored as a local generated file', () => {
    const library = createLibrary();
    library.seed([dish({ image: '/food/jollof.jpg' })]);
    const shown = library.attach(dish({ image: '/food/jollof.jpg' }));
    assert.equal(shown.url, '');
    assert.equal(shown.level, 4);
  });

  it('keeps the recipe available when image generation fails', async () => {
    const library = createLibrary();
    const recipe = dish({ id: 'koki', title: 'Koki', image: '' });
    const pending = library.attach(recipe);
    const result = await library.generate(pending.id, () => Promise.reject(new Error('failed')));
    assert.equal(result.error, 'failed');
    assert.equal(library.attach(recipe).url, '');
    assert.equal(library.attach(recipe).status, 'review');
  });
});
