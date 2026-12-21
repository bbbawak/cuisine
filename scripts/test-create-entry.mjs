import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const page = read('app/create.tsx');
const nav = read('src/kit/TabBar.tsx');

test('recipe and Both use existing editor and Studio routes', () => {
  assert.match(page, /title: 'Recipe'.*route: '\/cookbook\/create'/);
  assert.match(page, /title: 'Both'.*recipe separately.*route: '\/studio\/create'/);
  assert.match(read('app/(tabs)/cookbook/create.tsx'), /RecipeEditorScreen/);
  assert.match(read('app/studio/create.tsx'), /CookingVideoScreen/);
});

test('Reel enters the existing preview-before-post composer', () => {
  assert.match(page, /pathname: '\/challenges\/feed', params: \{ compose: 'video', intent:/);
  assert.match(read('src/features/community/FeedScreen.tsx'), /quickReel \? 'Preview Reel' : 'Post'/);
});

test('mobile and desktop expose Create and use shared reduced-motion entry', () => {
  assert.equal((nav.match(/href: '\/create'/g) || []).length, 2);
  assert.match(page, /<Rise/);
  assert.match(read('src/kit/Motion.tsx'), /if \(reduce\) \{\s*shift.setValue\(0\)/);
});
