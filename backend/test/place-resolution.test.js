import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { interpretPlaceQuery, interpretRegionQuery, registerGazetteer } from '../../shared/food-discovery.js';
import { cityNotice, searchCatalog } from '../../shared/catalog-search.js';
import { recipes } from '../data.js';

const here = path.dirname(fileURLToPath(import.meta.url));
registerGazetteer(JSON.parse(fs.readFileSync(path.join(here, '..', 'place-gazetteer.json'), 'utf8')).rows);
const code = (text) => { const place = interpretPlaceQuery(text); return place && !place.clarify ? place.code : null; };

describe('place requests', () => {
  it('reads a nationality as its country, with or without a request shell', () => {
    assert.equal(code('Burkinabe food'), 'BF');
    assert.equal(code('show me Barbadian dishes'), 'BB');
    assert.equal(code('Emirati dinner ideas'), 'AE');
    assert.equal(code('Bosnian food please'), 'BA');
    assert.equal(code('Armenian'), 'AM');
  });
  it('strips the words around a place and keeps the place', () => {
    assert.equal(code('traditional dishes of Switzerland'), 'CH');
    assert.equal(code('what do people eat in Cameroon'), 'CM');
    assert.equal(code('I want to explore Bosnia and Herzegovina cooking'), 'BA');
    assert.equal(code('all recipes from Gambia'), 'GM');
  });
  it('places a city in its country only when the words ask about a place', () => {
    assert.equal(code('what to eat in Vienna'), 'AT');
    assert.equal(code('Douala street food'), 'CM');
    assert.equal(code('traditional food of Bruges'), 'BE');
    assert.equal(code('best local dishes in Santiago'), 'CL');
    assert.equal(interpretPlaceQuery('what to eat in Vienna').kind, 'city');
  });
  it('does not turn a food word into a city', () => {
    for (const text of ['lima beans', 'chicken', 'jollof', 'naples pizza', 'mobile pizza']) assert.equal(code(text), null, text);
  });
  it('asks when a nationality belongs to two countries', () => {
    const place = interpretPlaceQuery('Dominican food');
    assert.equal(place.clarify, true);
    assert.deepEqual(place.choices.map((choice) => choice.code).sort(), ['DM', 'DO']);
  });
  it('says that a city is placed in its country', () => {
    const note = cityNotice(interpretPlaceQuery('what to eat in Vienna'));
    assert.match(note, /Vienna is in Austria/);
    assert.equal(cityNotice({ kind: 'country', name: 'Austria' }), '');
  });
  it('reads a world region as a set of countries from the UN geoscheme', () => {
    const east = interpretRegionQuery('East African recipes');
    assert.equal(east.name, 'East Africa');
    assert.ok(east.codes.includes('KE') && east.codes.includes('ET') && !east.codes.includes('NG'));
    assert.ok(interpretRegionQuery('show me southeast asian food').codes.includes('TH'));
    assert.equal(interpretRegionQuery('South African food'), null, 'South African is a country');
    assert.equal(interpretRegionQuery('african jollof'), null, 'a dish with a region word is a dish search');
  });
  it('answers a region with stored dishes from inside it, labeled as a sample', () => {
    const found = searchCatalog(recipes, { q: 'Central African dishes' });
    assert.equal(found.geographic.kind, 'region');
    assert.ok(found.dishes.length >= 3);
    assert.match(found.notice, /not every dish in Central Africa/);
    const home = new Set(found.geographic.codes);
    for (const dish of found.dishes) assert.ok(dish.countryCodes.some((code) => home.has(code)), dish.name);
  });
});
