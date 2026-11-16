import { describe, it } from 'mocha';
import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { pantryReadiness } from '../../shared/pantry-match.js';

describe('pantry amounts read like a kitchen', () => {
  it('never shows a long decimal such as 1.3333333 cup', () => {
    const inventory = ['rice', 'onion', 'tomato'].map((name) => ({ name }));
    const lines = [];
    for (const recipe of recipes.slice(0, 400)) {
      const ready = pantryReadiness(recipe, inventory, { servings: 4 });
      for (const line of ready.lines || []) lines.push(line.text);
      lines.push(ready.summary || ready.text || '');
    }
    const long = lines.filter((text) => /\d\.\d{3,}/.test(String(text)));
    assert.deepEqual(long.slice(0, 5), []);
  });

  it('writes thirds as fractions in the words a cook reads', () => {
    const recipe = { id: 'x', title: 'x', servings: 3, ingredients: [{ name: 'Rice', amount: '1', unit: 'cup' }, { name: 'Beans', amount: '0.5', unit: 'cup' }] };
    const ready = pantryReadiness(recipe, [{ name: 'Salt' }], { servings: 4 });
    const text = ready.lines.map((line) => line.text).join(' | ');
    assert.match(text, /Rice: 1 1\/3 cup more needed/);
    assert.match(text, /Beans: 2\/3 cup more needed/);
  });
});
