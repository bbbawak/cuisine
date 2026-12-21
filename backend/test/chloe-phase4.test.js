import assert from 'node:assert/strict';
import { phase4Ask, phase4DraftItems, phase4PhotoAsk, phase4Reply } from '../../shared/chloe-phase4.js';

describe('Phase 4 camera', () => {
  it('asks for a new photo and does not claim a view', () => {
    assert.equal(phase4Ask('Look inside my fridge.').task, 'fridge');
    assert.equal(phase4Ask('Yeah. Look inside my fridge.').id, '049');
    assert.equal(phase4Ask('Does this chicken look cooked?').id, '054');
    assert.match(phase4PhotoAsk('fridge'), /new photo/);
    assert.match(phase4PhotoAsk('fridge'), /won’t use an earlier picture/);
  });

  it('names visible fridge foods and keeps uncertain ones uncertain', () => {
    const line = phase4Reply('fridge', { items: [{ name: 'Eggs', uncertain: false }, { name: 'covered bowl', uncertain: true }] });
    assert.match(line, /Eggs/);
    assert.match(line, /not sure about covered bowl/);
  });

  it('asks for the label when an ingredient is ambiguous', () => {
    assert.match(phase4Reply('ingredient', { items: [{ name: 'green leaves', uncertain: true }] }), /label/);
  });

  it('drafts groceries with a blank quantity and does not say they are saved', () => {
    const parsed = { items: [{ name: 'Eggs', amount: '6', location: 'fridge' }, { name: 'Yogurt', amount: '', location: 'fridge' }] };
    const line = phase4Reply('groceries', parsed);
    assert.match(line, /Nothing is saved yet/);
    assert.match(line, /Eggs, 6, fridge/);
    assert.match(line, /Yogurt, quantity blank/);
    assert.deepEqual(phase4DraftItems(parsed).map((item) => item.amount), ['6', '']);
  });

  it('keeps food from a receipt and leaves soap out', () => {
    const line = phase4Reply('receipt', { items: [
      { name: 'Milk', amount: '1', grocery: true, uncertain: false },
      { name: 'Dish soap', grocery: false, uncertain: false },
      { name: 'smudged line', grocery: true, uncertain: true },
    ] });
    assert.match(line, /Milk/);
    assert.match(line, /Dish soap/);
    assert.match(line, /unclear/);
    assert.match(line, /Nothing is added/);
  });

  it('distinguishes coconut cream from coconut milk by the label text', () => {
    assert.match(phase4Reply('label', { labelText: 'Organic coconut cream' }), /coconut cream, not coconut milk/);
    assert.match(phase4Reply('label', { labelText: 'coconut milk' }), /coconut milk, not coconut cream/);
    assert.match(phase4Reply('label', { readable: false, labelText: '' }), /Take another/);
  });

  it('asks for a thermometer and does not call the chicken cooked', () => {
    const line = phase4Reply('chicken', { surface: 'The outside looks golden and cooked through.' });
    assert.match(line, /165°F/);
    assert.match(line, /thermometer/);
    assert.doesNotMatch(line, /cooked through|done|safe/);
  });
});
