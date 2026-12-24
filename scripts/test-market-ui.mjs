import test from 'node:test';
import assert from 'node:assert/strict';
import { marketSearchItems, marketSearchPath, marketHttpsUrl, marketMoney, marketMapsUrl } from '../shared/market-ui.js';
import { readFileSync } from 'node:fs';

test('measured grocery needs preserve quantities and exclude completed items', () => {
  assert.deepEqual(marketSearchItems('', [
    {name:'chicken',amount:'2 lb'}, {name:'eggs',amount:'6'}, {name:'rice',amount:'500 g'},
    {name:'chicken',amount:'2 lb'}, {name:'milk',amount:'',done:true}, {name:'spinach',amount:''},
  ]), {items:['2 lb chicken','6 ct eggs','500 g rice','spinach'],error:''});
});
test('custom ingredient input keeps quantities and rejects over-cap requests rather than truncating', () => {
  assert.deepEqual(marketSearchItems('2 lb chicken, 1 lb rice\n2 lb chicken').items,['2 lb chicken','1 lb rice']);
  const result=marketSearchItems(Array.from({length:13},(_,i)=>'item '+i).join(','));
  assert.equal(result.items.length,0);
  assert.match(result.error,/12/);
  assert.match(marketSearchItems('x').error,/80/);
  assert.match(marketSearchItems('1 lb chicken, 2 lb Chicken').error,/Combine quantities/);
});
test('comparison query separately encodes quantity, item and selected fulfillment', () => {
  const url=new URL(marketSearchPath('30281',['2 lb chicken','3 ct eggs'],'delivery'),'https://example.test');
  assert.deepEqual(url.searchParams.getAll('item'),['2 lb chicken','3 ct eggs']);
  assert.equal(url.searchParams.get('channel'),'delivery');
  assert.equal(url.searchParams.get('zip'),'30281');
});
test('retailer links and amounts are validated without substituting fake prices', () => {
  assert.equal(marketHttpsUrl('javascript:alert(1)'),'');
  assert.equal(marketHttpsUrl('http://example.test'),'');
  assert.equal(marketHttpsUrl('https://user:pass@example.test'),'');
  assert.equal(marketHttpsUrl('https://example.test/product'),'https://example.test/product');
  assert.equal(marketMoney(null),null); assert.equal(marketMoney('3.00'),null);
  assert.equal(marketMoney(-1),null); assert.equal(marketMoney(Infinity),null); assert.equal(marketMoney(2.49),2.49);
});
test('market distinguishes advertised offers and keeps explicit review handoff', () => {
  const code=readFileSync(new URL('../src/features/commerce/CommerceScreen.tsx',import.meta.url),'utf8');
  assert.match(code,/marketSearchPath\(location, needs.items, channel\)/);
  assert.match(code,/Complete priced basket/);
  assert.match(code,/Stock unverified/);
  assert.match(code,/Online listing · Local availability not verified/);
  assert.match(code,/checkoutZip=\{area\}/);
  const handoff=readFileSync(new URL('../src/features/plan/GroceryCheckout.tsx',import.meta.url),'utf8');
  assert.match(handoff,/JSON.stringify\(\[title, groceries, zip, storeId, checkoutFulfillment\]\)/);
  assert.match(handoff,/requestKrogerReview\(groceries, checkoutFulfillment, zip\)/);
});
test('pantry defaults to visible inventory and creator has direct camera and upload controls', () => {
  const kitchen=readFileSync(new URL('../src/features/kitchen/KitchenScreen.tsx',import.meta.url),'utf8');
  assert.match(kitchen,/All ingredients/);
  assert.match(kitchen,/shownItems.slice\(0, limit\)/);
  assert.doesNotMatch(kitchen,/Open a place to see what is stored there/);
  const creator=readFileSync(new URL('../src/features/recipes/RecipeEditorScreen.tsx',import.meta.url),'utf8');
  assert.match(creator,/pickPhoto\(120000,\{camera\}\)/);
  assert.match(creator,/Take a photo/);
});

test('Maps uses a store query for Market and retains cuisine for Dining', () => {
  assert.equal(new URL(marketMapsUrl('grocery','2 lb rice',' 30309 ')).searchParams.get('query'),'grocery stores 30309');
  assert.equal(new URL(marketMapsUrl('restaurant','Italian','Atlanta')).searchParams.get('query'),'Italian Atlanta');
  assert.equal(new URL(marketMapsUrl('restaurant','','')).searchParams.get('query'),'restaurants near me');
  assert.equal(new URL(marketMapsUrl('restaurant','Cafe','Atlanta','ChIJ_test')).searchParams.get('query_place_id'),'ChIJ_test');
});

test('fractional list quantities keep their measurements and invalid saved rows require correction', () => {
  assert.deepEqual(marketSearchItems('', [{ name:'rice', amount:'⅜ cup' }, { name:'lime', amount:'½' }]), {items:['⅜ cup rice','½ ct lime'], error:''});
  assert.match(marketSearchItems('', [{ name:'rice', amount:'1/0 lb' }]).error,/Review the quantity for rice/);
  assert.match(marketSearchItems('1/2 lb chicken, 1 lb Chicken').error,/Combine quantities/);
});

test('decimal commas in measured typed queries are not item separators', () => {
  assert.deepEqual(marketSearchItems('1,5 lb chicken, 2,5 fl oz vanilla\n500 g rice'), {items:['1,5 lb chicken','2,5 fl oz vanilla','500 g rice'],error:''});
  assert.deepEqual(marketSearchItems('rice,5 lb chicken').items,['rice','5 lb chicken']);
  assert.match(marketSearchItems('1,5 lb chicken, 1 lb Chicken').error,/Combine quantities/);
});
