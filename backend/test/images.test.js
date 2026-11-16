import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createLibrary, visualIdentity } from '../images.js';
import { chooseImageRequest, imageDollars, releaseImageBudget, renderFoodImage, reserveImageBudget, settleImageBudget } from '../food-image.js';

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
  it('uses the recipe file when an older generated picture is still on record', () => {
    const library = createLibrary();
    library.seed([dish({ id: 'hol-mashed-potatoes', title: 'Mashed Potatoes', cuisine: 'American', image: '/photos/dish-mashed-potatoes.png', imageSource: 'generated' })]);
    const shown = library.attach(dish({ id: 'hol-mashed-potatoes', title: 'Mashed Potatoes', cuisine: 'American', image: '/photos/dish-mashed-potatoes.jpg', imageSource: 'generated' }));
    assert.equal(shown.url, '/photos/dish-mashed-potatoes.jpg');
  });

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

  it('reuses one approved photograph for another recipe of the same dish', () => {
    const library = createLibrary();
    library.seed([dish({ image: 'https://images.example/jollof.jpg', credit: 'A cook' })]);
    const variation = library.attach(dish({ id: 'jollof-spicy', title: 'Spicy Jollof Rice', dish: 'Jollof Rice', cuisine: 'Nigeria', image: '' }));
    assert.equal(variation.url, 'https://images.example/jollof.jpg');
    assert.equal(variation.label, 'Representative photograph of this dish');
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

  it('shows a stored generated image and does not call it a photograph', () => {
    const library = createLibrary();
    const recipe = dish({ image: '' });
    const pending = library.attach(recipe);
    assert.equal(library.acceptGenerated(pending.id, 'https://images.example/generated.jpg', 'gpt-image-1'), null);
    library.acceptGenerated(pending.id, '/photos/jollof.jpg', 'gpt-image-1');
    const shown = library.attach(recipe);
    assert.equal(shown.url, '/photos/jollof.jpg');
    assert.equal(shown.source, 'generated');
    assert.match(shown.label, /Not a photograph/);
    assert.doesNotMatch(shown.label, /Photograph/);
    library.seed([dish({ image: 'https://images.unsplash.com/photo-1' })]);
    const kept = library.attach(dish({ image: 'https://images.unsplash.com/photo-1' }));
    assert.equal(kept.url, '/photos/jollof.jpg');
    assert.equal(kept.source, 'generated');
  });

  it('keeps a catalog-stored generated image labeled as generated', () => {
    const library = createLibrary();
    library.seed([dish({ image: '/photos/jollof.png', imageSource: 'generated', imageModel: 'gpt-image-1-mini' })]);
    const shown = library.attach(dish({ image: '/photos/jollof.png', imageSource: 'generated', imageModel: 'gpt-image-1-mini' }));
    assert.equal(shown.url, '/photos/jollof.png');
    assert.equal(shown.source, 'generated');
    assert.match(shown.label, /Not a photograph/);
  });

  it('keeps a generated image when the same recipe is opened with a different ingredient list', () => {
    const library = createLibrary();
    const pending = library.attach(dish({ image: '' }));
    library.acceptGenerated(pending.id, '/photos/jollof.jpg', 'gpt-image-1-mini');
    const shown = library.attach(dish({ image: '', ingredients: [{ name: 'Rice', amount: '1', unit: 'cup' }] }));
    assert.equal(shown.url, '/photos/jollof.jpg');
    assert.equal(shown.source, 'generated');
    assert.match(shown.label, /Not a photograph/);
  });

  it('replaces a stored generated image when a licensed photograph is added', () => {
    const library = createLibrary();
    const pending = library.attach(dish({ image: '' }));
    library.acceptGenerated(pending.id, '/photos/jollof-generated.jpg', 'gpt-image-1');
    library.seed([dish({ image: '/photos/jollof.jpg', credit: 'Wikimedia Commons, CC BY-SA' })]);
    const shown = library.attach(dish({ image: '/photos/jollof.jpg' }));
    assert.equal(shown.url, '/photos/jollof.jpg');
    assert.equal(shown.source, 'photograph');
    assert.match(shown.label, /Representative photograph/);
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

describe('image model choice', () => {
  it('uses the detailed image model for a new dish', () => {
    assert.equal(chooseImageRequest({ title: 'Koki' }).model, 'gpt-image-2.6-sunburst');
    assert.equal(chooseImageRequest({ title: 'Koki', referenceImage: Buffer.from('photo') }).model, 'gpt-image-2.6-sunburst');
    assert.equal(chooseImageRequest({ title: 'Eru' }).quality, 'xhigh');
    assert.equal(imageDollars({ output_tokens: 1000000, input_tokens: 0 }), 30);
    assert.equal(imageDollars({}), null);
  });
});

describe('image budget', () => {
  it('allows one image and then stops', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'budget-')), 'image-budget.json');
    assert.equal(reserveImageBudget(file, 1).ok, true);
    assert.equal(reserveImageBudget(file, 1).ok, false);
    releaseImageBudget(file);
    assert.equal(reserveImageBudget(file, 1).ok, true);
    const wider = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'budget-')), 'image-budget.json');
    assert.equal(reserveImageBudget(wider, 100).limit, 25);
    settleImageBudget(wider, 0.01);
    assert.equal(reserveImageBudget(wider, 25).ok, true);
    const closed = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'budget-')), 'image-budget.json');
    fs.writeFileSync(closed, JSON.stringify({ spent: 25, limit: 25 }));
    assert.equal(reserveImageBudget(closed, 25).ok, false);
  });

  it('rejects a response that is not an image', async () => {
    const openai = { images: { generate: async () => ({ data: [{ b64_json: Buffer.from('not-an-image-'.repeat(800)).toString('base64') }] }) } };
    await assert.rejects(() => renderFoodImage(openai, { id: 'oats', title: 'Oatmeal', cuisine: 'Global', ingredients: [], steps: [] }), /no usable image/);
  });
});

describe('photo ids', () => {
  it('gives a new variation of a recipe its own id and repairs duplicates already on disk', async () => {
    const { createLibrary } = await import('../images.js');
    const fs = await import('fs');
    const os = await import('os');
    const path = await import('path');
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'img-')), 'lib.json');
    fs.writeFileSync(file, JSON.stringify([
      { id: 'img-ndole', recipeId: 'ndole', variationId: 'a', url: '/photos/ndole.jpg', status: 'approved' },
      { id: 'img-ndole', recipeId: 'ndole', variationId: 'b', url: '', status: 'needs-review' },
    ]));
    const library = createLibrary({ file });
    const ids = library.records.map((record) => record.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(library.records.length, 2);
    library.seed([{ id: 'ndole', title: 'Ndole', cuisine: 'Cameroon', ingredients: [{ name: 'Fresh new leaf', amount: '1', unit: 'cup' }], steps: ['Boil until tender.'], image: '' }]);
    const after = library.records.map((record) => record.id);
    assert.equal(new Set(after).size, after.length);
  });
});
