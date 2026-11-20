import assert from 'node:assert/strict';
import { addOtherAmounts, convertForDisplay, addOtherTemperature, defaultUnitSystem } from '../../shared/units.js';

describe('display units', () => {
  it('leaves everything alone when the cook keeps the recipe as written', () => {
    assert.deepEqual(convertForDisplay('2', 'cup', 'written'), { amount: '2', unit: 'cup', converted: false });
    assert.equal(convertForDisplay('2', 'cup', undefined).converted, false);
  });
  it('converts within a kind only, and never turns volume into weight', () => {
    assert.deepEqual(convertForDisplay('1', 'cup', 'metric'), { amount: '240', unit: 'ml', converted: true });
    assert.deepEqual(convertForDisplay('2', 'cups', 'metric'), { amount: '470', unit: 'ml', converted: true });
    assert.equal(convertForDisplay('5', 'cup', 'metric').unit, 'l');
    assert.deepEqual(convertForDisplay('8', 'oz', 'metric'), { amount: '225', unit: 'g', converted: true });
    assert.deepEqual(convertForDisplay('2', 'lb', 'metric'), { amount: '905', unit: 'g', converted: true });
    assert.deepEqual(convertForDisplay('250', 'ml', 'us'), { amount: '1', unit: 'cup', converted: true });
    assert.deepEqual(convertForDisplay('500', 'g', 'us'), { amount: '17.5', unit: 'oz', converted: true }, '500 g is not shown as 1 lb');
    assert.deepEqual(convertForDisplay('454', 'g', 'us'), { amount: '1', unit: 'lb', converted: true });
    assert.deepEqual(convertForDisplay('100', 'g', 'us'), { amount: '3.5', unit: 'oz', converted: true });
    // weight stays weight, volume stays volume
    assert.equal(convertForDisplay('200', 'g', 'metric').converted, false);
    assert.equal(convertForDisplay('1', 'cup', 'us').converted, false);
  });
  it('does not touch spoons, counts, pinches or things it cannot read', () => {
    for (const [amount, unit] of [['2', 'tbsp'], ['1', 'tsp'], ['3', 'cloves'], ['1', 'pinch'], ['2', ''], ['2', 'pieces'], ['to taste', 'cup'], ['', 'g']]) {
      assert.equal(convertForDisplay(amount, unit, 'metric').converted, false, `${amount} ${unit}`);
      assert.equal(convertForDisplay(amount, unit, 'us').converted, false, `${amount} ${unit}`);
    }
    assert.equal(convertForDisplay('1/2', 'cup', 'metric').amount, '120');
  });
  it('adds the other temperature scale and keeps the written one', () => {
    assert.equal(addOtherTemperature('Bake at 180°C for 20 minutes.', 'us'), 'Bake at 180°C (350°F) for 20 minutes.');
    assert.equal(addOtherTemperature('Preheat to 350 °F.', 'metric'), 'Preheat to 175°C (350°F).');
    assert.equal(addOtherTemperature('Cook chicken to 165°F (74°C).', 'metric'), 'Cook chicken to 165°F (74°C).');
    assert.equal(addOtherTemperature('Cook chicken to 74°C (165°F).', 'us'), 'Cook chicken to 74°C (165°F).');
    assert.equal(addOtherTemperature('the meat reads 63°C / 145°F on a food thermometer', 'metric'), 'the meat reads 63°C / 145°F on a food thermometer');
    assert.equal(addOtherTemperature('the meat reads 63°C / 145°F on a food thermometer', 'us'), 'the meat reads 63°C / 145°F on a food thermometer');
    assert.equal(addOtherTemperature('Bake at 200°C.', 'written'), 'Bake at 200°C.');
    assert.equal(addOtherTemperature('Heat to 200°F.', 'us'), 'Heat to 200°F.');
    assert.equal(addOtherTemperature('Simmer 20 minutes.', 'us'), 'Simmer 20 minutes.');
  });
  it('chooses a starting system from a typed country and nothing else', () => {
    assert.equal(defaultUnitSystem(''), 'written');
    assert.equal(defaultUnitSystem('Cameroon'), 'metric');
    assert.equal(defaultUnitSystem('United States'), 'us');
  });
  it('adds the other system to amounts in step text, and leaves what it cannot convert alone', () => {
    assert.equal(addOtherAmounts('Blend with stock (about ¼ cup) until smooth.', 'metric'), 'Blend with stock (about ¼ cup / 60 ml) until smooth.');
    assert.equal(addOtherAmounts('Add 2 cups water and 8 oz pasta.', 'metric'), 'Add 2 cups (470 ml) water and 8 oz (225 g) pasta.');
    assert.equal(addOtherAmounts('Pour in 250 ml milk.', 'us'), 'Pour in 250 ml (1 cup) milk.');
    assert.equal(addOtherAmounts('Add 2 to 3 cups water.', 'metric'), 'Add 2 to 3 cups water.');
    assert.equal(addOtherAmounts('Add 2 cups (470 ml) water.', 'metric'), 'Add 2 cups (470 ml) water.');
    assert.equal(addOtherAmounts('Add 2 tbsp oil, 3 eggs and a pinch of salt.', 'metric'), 'Add 2 tbsp oil, 3 eggs and a pinch of salt.');
    assert.equal(addOtherAmounts('Add 2 cups water.', 'written'), 'Add 2 cups water.');
    assert.equal(addOtherAmounts('Add 8 fl oz stock.', 'metric'), 'Add 8 fl oz (240 ml) stock.');
  });
});
