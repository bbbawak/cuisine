// Offline tests for the evidence judge and the stored evidence file. No network.
// Run: node --test benchmark/test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageKind, namesThisDish, countryNamed, firstSentence } from '../lib/page-judge.mjs';
import { loadDishes, loadCountries } from '../lib/ground-truth.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// These are the real first sentences that the original check accepted as evidence for a dish.
const WRONG_PAGES = {
  tapalapa: 'Tapalapa is a town and municipality in the Mexican state of Chiapas in southern Mexico.',
  achu: 'Achu is a name. Notable people with the name include: Naomi Achu, Cameroonian singer, rapper, and songwriter',
  menemen: 'Menemen (Turkish: [meˈnemæn]) is a municipality and district of İzmir Province, Turkey.',
  dovi: 'Dovi is an arrondissement in the Zou department of Benin.',
  yassa: 'The Yassa was the oral law code of the Mongols, gradually built up through the reign of Genghis Khan.',
  griot: 'A griot is a West African historian, storyteller, praise singer, poet, and/or musician.',
  labandera: 'La bandera is a 2024 Spanish comedy-drama film directed by Martín Cuervo from a screenplay by Guillem Clua.',
  kokoda: 'Kokoda is a station town in the Oro Province of Papua New Guinea.',
  lovo: 'An earth oven, ground oven or cooking pit is one of the simplest and most ancient cooking structures.',
  karahi: 'A karahi is a type of thick, circular, and deep cooking pot, similar in shape to a wok, from the Indian subcontinent.',
};
const FOOD_PAGES = [
  'Poffertjes are traditional Dutch batter cakes.',
  'Halloumi, or haloumi, is a type of dairy product made with milk originating from Cyprus.',
  'Kabuli pulao is a variety of pilaf made in Afghanistan and Uzbekistan.',
  'Blini are Russian pancakes, often made with a yeast-raised batter of buckwheat, or wheat flour and milk.',
  'Tom yum or tom yam is a family of hot and sour Thai soups.',
  'Menemen is a popular traditional Turkish dish that includes eggs, tomato, green peppers, and spices.',
  'Tapalapa is a traditional West African bread originating in Senegal based on the French baguette.',
  'Lutefisk is dried whitefish, usually cod, but sometimes ling or burbot, cured in lye.',
];

test('a page about a town, name, film, law code, person or cooking pot is not a dish', () => {
  for (const [id, sentence] of Object.entries(WRONG_PAGES)) assert.equal(pageKind(sentence).food, false, `${id} must not count as a food page`);
});

test('real food pages are accepted, including plurals and less common nouns', () => {
  for (const sentence of FOOD_PAGES) assert.equal(pageKind(sentence).food, true, sentence);
});

test('a broad page does not name a specific dish, a page that uses an alias or a spelling variant does', () => {
  assert.equal(namesThisDish({ names: ['Tibs', 'tebs'], title: 'Ethiopian cuisine', intro: 'Ethiopian cuisine characteristically consists of vegetable and often very spicy meat dishes, wat, injera.' }), null);
  assert.equal(namesThisDish({ names: ['Kartoffelsalat'], title: 'Potato salad', intro: 'Potato salad is a dish made from boiled potatoes.' }), null);
  assert.ok(namesThisDish({ names: ['Fuchka', 'Pani puri'], title: 'Panipuri', intro: 'Panipuri (also known as phuchka and golgappa) is a snack' }));
  assert.ok(namesThisDish({ names: ['Dan dan noodles'], title: 'Dandan noodles', intro: 'Dandan noodles are a Chinese noodle dish' }));
  assert.ok(namesThisDish({ names: ['Chili crab'], title: 'Chilli crab', intro: 'Chilli crab is a seafood dish' }));
});

test('Turkey the country counts, turkey the bird and chile the pepper do not', () => {
  assert.equal(countryNamed('Menemen is a dish from Turkey.', 'Turkey'), true);
  assert.equal(countryNamed('Roast turkey is a dish of cooked bird.', 'Turkey'), false);
  assert.equal(countryNamed('Ancho chile peppers are dried.', 'Chile'), false);
  assert.equal(countryNamed('Chile pepper paste is used.', 'Chile'), false);
  assert.equal(countryNamed('Ceviche is popular in Peru and Chile.', 'Chile'), true);
  assert.equal(countryNamed('Guinea fowl is cooked slowly.', 'Guinea'), false);
});

test('bracketed pronunciation does not hide the sentence that defines the page', () => {
  assert.match(firstSentence('Menemen (Turkish: [meˈnemæn]) is a municipality and district of İzmir Province, Turkey. Its area is 573 km2.'), /municipality/);
});

const evidencePath = path.join(root, 'ground-truth', 'evidence.v1.json');
test('evidence.v1.json covers every dish exactly once and the tiers follow from the stored status', { skip: !existsSync(evidencePath) }, () => {
  const stored = JSON.parse(readFileSync(evidencePath, 'utf8')).checked;
  const dishes = loadDishes();
  const countries = loadCountries();
  assert.equal(new Set(dishes.map((d) => d.id)).size, dishes.length, 'dish ids must be unique');
  assert.deepEqual(Object.keys(stored).filter((id) => !dishes.some((d) => d.id === id)), [], 'no evidence for an unknown dish');
  const allowed = new Set(['source-checked', 'page-exists-country-unconfirmed', 'disambiguation', 'not-found', 'wrong-page', 'identity-unconfirmed']);
  for (const dish of dishes) {
    const row = stored[dish.id];
    assert.ok(row, `${dish.id} has no evidence record`);
    assert.ok(allowed.has(row.status), `${dish.id}: unknown status ${row.status}`);
    assert.ok(Array.isArray(row.confirmedCountries), `${dish.id}: confirmedCountries must be a list`);
    for (const code of row.confirmedCountries) { assert.ok(dish.countries.includes(code), `${dish.id}: ${code} was never asserted`); assert.ok(countries[code]); }
    if (row.status === 'source-checked') { assert.ok(row.confirmedCountries.length, `${dish.id}: tier A needs a confirmed country`); assert.ok(row.url && row.matchedName, `${dish.id}: tier A needs a url and the matched name`); }
    else assert.equal(row.confirmedCountries.length, 0, `${dish.id}: only tier A may carry confirmed countries`);
    if (row.status === 'page-exists-country-unconfirmed') assert.ok(row.url && row.matchedName, `${dish.id}: tier B needs a url and the matched name`);
    const expected = row.status === 'source-checked' ? 'A' : row.status === 'page-exists-country-unconfirmed' ? 'B' : 'C';
    assert.equal(dish.evidenceTier, expected, `${dish.id}: tier does not follow from status`);
  }
});

test('the dishes that the original audit wrongly accepted no longer hold tier A or B on those pages', { skip: !existsSync(evidencePath) }, () => {
  const stored = JSON.parse(readFileSync(evidencePath, 'utf8')).checked;
  for (const id of ['dovi', 'frango-piri-piri', 'kokoda', 'la-bandera', 'tibs', 'tanjia']) assert.ok(!['source-checked', 'page-exists-country-unconfirmed'].includes(stored[id].status), `${id} must not be tier A or B`);
  for (const id of ['tapalapa', 'achu-soup', 'menemen', 'griot', 'yassa']) {
    const row = stored[id];
    if (['source-checked', 'page-exists-country-unconfirmed'].includes(row.status)) assert.match(row.wikipedia, /\((bread|soup|food|dish)\)/, `${id} must point at the food page, not "${row.wikipedia}"`);
  }
});
