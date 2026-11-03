import assert from 'node:assert/strict';
import { ageInYears, householdNotes } from '../../shared/household-notes.js';

const life = (people, medical = []) => ({ people, medical });
const person = (name, age, child = false) => ({ id: name, name, age, child, rules: [] });
const texts = (recipe, household) => householdNotes(recipe, household).map((note) => note.text).join('\n');

describe('household notes by age', () => {
  it('reads ages typed in years, months or weeks', () => {
    assert.equal(ageInYears('9 months'), 0.75);
    assert.equal(ageInYears('2'), 2);
    assert.equal(ageInYears('2 years'), 2);
    assert.equal(ageInYears('26 weeks'), 0.5);
    assert.equal(ageInYears(''), null);
    assert.equal(ageInYears('prefer not'), null);
  });

  it('warns about honey and salt only for babies under 12 months', () => {
    const recipe = { title: 'Honey glazed carrots', ingredients: [{ name: 'carrots' }, { name: 'honey' }, { name: 'salt' }] };
    const baby = texts(recipe, life([person('You', '34'), person('Ada', '9 months', true)]));
    assert.match(baby, /Honey is not safe for Ada/);
    assert.match(baby, /portion for Ada before adding salt/);
    assert.equal(texts(recipe, life([person('You', '34'), person('Ben', '3', true)])).includes('Honey'), false);
  });

  it('phrases notes conditionally when a child has no age', () => {
    const recipe = { title: 'Groundnut snack', ingredients: [{ name: 'roasted peanuts' }, { name: 'honey' }] };
    const text = texts(recipe, life([person('Kid', '', true)]));
    assert.match(text, /Kid, if under 12 months,/);
    assert.match(text, /Kid, if under 5,/);
  });

  it('flags whole nuts and round foods for under-5s but not nut butter', () => {
    const household = life([person('Tom', '3', true)]);
    assert.match(texts({ ingredients: [{ name: 'cashews' }] }, household), /choking risk for Tom/);
    assert.match(texts({ ingredients: [{ name: 'cherry tomatoes' }] }, household), /quarters/);
    assert.equal(texts({ ingredients: [{ name: 'peanut butter' }, { name: 'ground almonds' }] }, household), '');
    assert.equal(texts({ ingredients: [{ name: 'cashews' }] }, life([person('Teen', '15', true)])), '');
  });

  it('covers raw fish, runny eggs, liver and alcohol in pregnancy', () => {
    const pregnant = life([person('You', '30')], ['pregnancy']);
    assert.match(texts({ title: 'Ceviche', ingredients: [{ name: 'sea bass' }, { name: 'lime' }] }, pregnant), /Ceviche uses raw, cured or cold-smoked fish, which is advised against for pregnancy/);
    assert.match(texts({ ingredients: [{ name: 'eggs' }], steps: ['Fry until the yolk is still runny.'] }, pregnant), /firm/);
    assert.match(texts({ ingredients: [{ name: 'chicken liver' }] }, pregnant), /vitamin A/);
    assert.match(texts({ ingredients: [{ name: 'red wine' }] }, pregnant), /does not remove all the alcohol/);
    assert.equal(texts({ ingredients: [{ name: 'red wine vinegar' }] }, pregnant), '');
  });

  it('includes adults over 65 for raw and undercooked foods only', () => {
    const older = life([person('Gran', '72')]);
    assert.match(texts({ title: 'Kokoda', ingredients: [{ name: 'white fish' }] }, older), /adults 65 and over \(Gran\)/);
    assert.equal(texts({ ingredients: [{ name: 'honey' }, { name: 'red wine' }] }, older), '');
  });

  it('says nothing for an adult-only household', () => {
    assert.deepEqual(householdNotes({ title: 'Ceviche', ingredients: [{ name: 'honey' }, { name: 'wine' }] }, life([person('You', '40')])), []);
    assert.deepEqual(householdNotes({ ingredients: [{ name: 'honey' }] }, null), []);
  });
});
