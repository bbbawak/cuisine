import test from 'node:test';
import assert from 'node:assert/strict';
import { focusedHomeShelves } from '../shared/focused-home.js';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const item = (id, title = id) => ({ id, title });
const rows = (prefix) => Array.from({ length: 12 }, (_, i) => item(prefix + i));
test('home limits previews but preserves full catalog totals and links', () => {
  const meal = { id: 'tonight', items: rows('a'), total: 80, href: '/explore?meal=dinner' };
  const feature = { id: 'country', title: 'A taste of Cameroon', items: rows('b'), total: 40, href: '/home/atlas' };
  const feed = { shelves: [meal, feature] };
  const actual = focusedHomeShelves(feed, 0);
  assert.equal(actual.meal.items.length, 4);
  assert.equal(actual.feature.items.length, 4);
  assert.equal(actual.meal.total, 80);
  assert.equal(actual.feature.href, feature.href);
  assert.equal(meal.items.length, 12);
});
test('home suppresses duplicate recipe IDs and titles across previews', () => {
  const feed = {
    shelves: [{ id: 'tonight', items: [item('1','Chicken'), item('2','Rice')] }],
    season: { id: 'season', items: [item('1'), item('3', ' chicken '), item('4','Beans')] }
  };
  assert.deepEqual(focusedHomeShelves(feed).feature.items.map(row => row.id), ['4']);
});
test('home handles absent or empty feed', () => {
  assert.deepEqual(focusedHomeShelves(null), { meal: null, feature: null });
  assert.deepEqual(focusedHomeShelves({ shelves: [] }), { meal: null, feature: null });
});
test('voice launcher only reports handled immersive or dock requests', async () => {
  const source = readFileSync(new URL('../src/features/assistant/openAssistant.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } });
  const dispatch = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
  const received = [];
  const stopDock = dispatch.onAssistantRequest(r => received.push('dock'), r => r.immersive === false);
  assert.equal(dispatch.openChloeMode(), false);
  assert.equal(dispatch.openAssistant({ immersive: false, listen: false }), true);
  const stopMode = dispatch.onAssistantRequest(r => received.push(r.listen ? 'voice' : 'text'), r => r.immersive === true);
  assert.equal(dispatch.openChloeMode(), true);
  assert.equal(dispatch.openChloeMode({ listen: false }), true);
  assert.deepEqual(received, ['dock', 'voice', 'text']);
  stopMode(); stopDock();
  assert.equal(dispatch.openChloeMode(), false);
});
test('Home keeps bounded featured meals and immediately offers bundled recipes when needed', () => {
  const home = readFileSync(new URL('../src/features/home/HomeScreen.tsx', import.meta.url), 'utf8');
  const rendered = home.split('function BreakfastCountries')[0];
  assert.match(rendered, /mealCards\(ranked, meal, 48\)/);
  assert.match(rendered, /writtenHomeMeals\(meal\)/);
  assert.match(rendered, /searchPublishedCatalog\(\{ meal, time: 45 \}, 0, '', 48\)/);
  assert.match(rendered, /selectHomePhotoPicks\(data\?\.items \|\| \[\], localPicks, data\?\.bundled, failedPhotos\)/);
  assert.match(rendered, /onPhotoFailed=\{\(\) => markFailed\(card\)\}/);
  assert.match(rendered, /Live suggestions and Chloe’s recipe collection/);
  assert.doesNotMatch(rendered, /for \(let page = 0; ; page/);
  assert.doesNotMatch(rendered, /hol-roast-chicken/);
  for (const path of ['/home/atlas', '/home/discover', '/home/ingredients-discovery']) assert.ok(rendered.includes(path));
});
