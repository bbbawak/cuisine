import assert from 'node:assert/strict';
import { mergeGroceries, readAmount } from '../../shared/grocery-merge.js';

describe('grocery list merging', () => {
  it('ensures a pantry shortfall without repeatedly adding it or changing plan rows',()=>{
    const rows=[{id:'planned',name:'Milk',amount:'500 ml',done:false,source:'plan'}];
    const first=mergeGroceries(rows,[{id:'gap',name:'Milk',amount:1,unit:'l'}],{ensure:true});
    assert.equal(first.items[0].amount,'500 ml');assert.equal(first.items[1].amount,'0.5 l');
    const again=mergeGroceries(first.items,[{id:'gap',name:'Milk',amount:1,unit:'l'}],{ensure:true});
    assert.deepEqual(again.items,first.items);assert.equal(again.increased.length,0);
  });
  it('gives replenishment a fresh identity after a previous item was purchased',()=>{
    const first=mergeGroceries([],[{id:'gap',name:'Eggs',amount:3,unit:'piece'}],{ensure:true});
    const next=mergeGroceries(first.items.map(row=>({...row,done:true})),[{id:'gap',name:'Eggs',amount:3,unit:'piece'}],{ensure:true});
    assert.equal(next.items.length,2);assert.notEqual(next.items[0].id,next.items[1].id);
  });
  it('reads written amounts', () => {
    assert.deepEqual(readAmount('1 1/2 tbsp'), { amount: 1.5, unit: 'tbsp', text: '1 1/2 tbsp' });
    assert.deepEqual(readAmount('2 Onions').amount, 2);
    assert.equal(readAmount('to taste').amount, null);
  });
  it('adds the new amount to a food already on the list instead of skipping it', () => {
    const { items, increased } = mergeGroceries([{ id: 'a', name: 'Onion', amount: '1', done: false }], [{ name: 'onions', amount: 2, unit: '' }]);
    assert.deepEqual(increased, ['onions']);
    assert.equal(items.length, 1);
    assert.equal(items[0].amount, '3');
  });
  it('converts compatible units and keeps the unit already on the list', () => {
    assert.equal(mergeGroceries([{ id: 'a', name: 'Rice', amount: '1 kg', done: false }], [{ name: 'rice', amount: 500, unit: 'g' }]).items[0].amount, '1.5 kg');
    assert.equal(mergeGroceries([{ id: 'a', name: 'Olive oil', amount: '2 tbsp', done: false }], [{ name: 'olive oil', amount: 3, unit: 'tsp' }]).items[0].amount, '3 tbsp');
  });
  it('lists a separate line when the units cannot be combined', () => {
    const { items, added } = mergeGroceries([{ id: 'a', name: 'Garlic', amount: '1 bulb', done: false }], [{ name: 'garlic', amount: 3, unit: 'cloves' }]);
    assert.deepEqual(added, ['garlic']);
    assert.deepEqual(items.map((row) => row.amount), ['1 bulb', '3 cloves']);
  });
  it('never changes bought or plan rows', () => {
    const { items } = mergeGroceries([{ id: 'a', name: 'Milk', amount: '1 l', done: true }, { id: 'p', name: 'Milk', amount: '500 ml', done: false, source: 'plan', planned: '500 ml' }], [{ name: 'milk', amount: 250, unit: 'ml' }]);
    assert.deepEqual(items.map((row) => [row.amount, row.done, row.source || '']), [['1 l', true, ''], ['500 ml', false, 'plan'], ['250 ml', false, '']]);
  });
  it('does not repeat an identical unmeasured line', () => {
    const first = mergeGroceries([], [{ name: 'Parsley', amount: null, unit: '' }]);
    const again = mergeGroceries(first.items, [{ name: 'parsley', amount: null, unit: '' }]);
    assert.equal(again.items.length, 1);
    assert.deepEqual(again.unchanged, ['parsley']);
  });
});
