import assert from 'node:assert/strict';
import { browseCountry } from '../../shared/country-browse.js';

const hit = (name, extra = {}) => ({ id: name, name, image: '', recipeId: '', countryCodes: ['JP'], ...extra });

describe('country browse', () => {
  const japan = [
    hit('Miso soup', { recipeId: 'miso', image: '/photos/miso.jpg' }),
    hit('Chirashi'),
    hit('Maki'),
    hit('Salmon Nigiri Sushi'),
    hit('Temaki'),
    hit('Uramaki'),
    hit('Sushi', { image: '/photos/sushi.png' }),
    hit('Ramen'),
    hit('Kagoshima ramen', { image: '/photos/ramen.png' }),
    hit('Japanese Vegetable Tempura', { recipeId: 'tempura' }),
    hit('Takoyaki'),
    hit('Abekawamochi', { image: '/photos/mochi.png' }),
  ];

  it('keeps sushi styles on the sushi card and leads with more than sushi', () => {
    const page = browseCountry(japan);
    const names = page.results.map((item) => item.name);
    assert.equal(names.filter((name) => /maki|chirashi|temaki|uramaki|nigiri/i.test(name)).length, 0);
    assert.ok(names.includes('Sushi'));
    assert.ok(names.includes('Ramen'));
    assert.ok(names.includes('Miso soup'));
    assert.ok(names.indexOf('Ramen') < 4);
    assert.equal(page.results.find((item) => item.name === 'Sushi').variantCount >= 4, true);
    assert.equal(page.results.find((item) => item.name === 'Ramen').variantCount, 1);
  });

  it('leads with dishes recorded for that country before dishes shared with many countries', () => {
    const gambia = [
      hit('Jollof', { countryCodes: ['NG', 'GH', 'SN', 'GM', 'CM'], recipeId: 'jollof-2', image: '/photos/jollof.png' }),
      hit('Domoda', { countryCodes: ['GM'] }),
      hit('Benachin', { countryCodes: ['GM'] }),
    ];
    const names = browseCountry(gambia).results.map((item) => item.name);
    assert.ok(names.indexOf('Domoda') < names.indexOf('Jollof'));
    assert.ok(names.indexOf('Benachin') < names.indexOf('Jollof'));
  });

  it('filters a category without inventing dishes outside it', () => {
    const noodles = browseCountry(japan, { kind: 'noodles' });
    assert.deepEqual(noodles.results.map((item) => item.name), ['Ramen']);
    assert.ok(noodles.categories.some((item) => item.id === 'noodles' && item.count === 1));
  });
});
