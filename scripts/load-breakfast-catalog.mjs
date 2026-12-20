// Insert only breakfast records from the checked-in collection. Default is a read-only count.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { breakfastRecipes } from '../backend/breakfast-recipes.js';
import { openDatabase } from '../backend/database.js';

const write = process.argv.includes('--write');
const local = process.argv.includes('--test-local');
const connectionString = local ? undefined : process.env.DATABASE_URL;
if (!local && !connectionString) throw new Error('Provide the target database connection in DATABASE_URL.');
const ids = breakfastRecipes.map(recipe => recipe.id);
if (new Set(ids).size !== ids.length || breakfastRecipes.some(recipe =>
  !recipe.id.startsWith('bf-') || !recipe.meals.includes('breakfast') || !recipe.ingredients.length || !recipe.steps.length
)) throw new Error('Invalid breakfast collection.');

const directory = await mkdtemp(join(tmpdir(), 'cuisine-breakfast-'));
let db;
try {
  db = await openDatabase({ directory, importDirectory: directory, connectionString, existingOnly: !local });
  const count = async () => new Map((await db.query(
    'select id,published from cuisine_recipes where id=any($1::text[])', [ids],
  )).rows.map(row => [row.id, row.published]));
  const before = await count();
  if (write || local) {
    for (const recipe of breakfastRecipes) {
      if (!before.has(recipe.id)) await db.putRecipe(recipe, 'catalog', null, { insertOnly: true });
    }
    await db.settleSearchIndex();
  }
  const after = await count();
  if ((write || local) && after.size !== ids.length) throw new Error('Verification failed: some breakfast records are still missing.');
  if (local) {
    const original = await db.recipe(ids[0]);
    await db.putRecipe({ ...original, title: 'Should not replace the existing recipe' }, 'catalog', null, { insertOnly: true });
    if ((await db.recipe(ids[0])).title !== original.title) throw new Error('Insert-only import replaced an existing recipe.');
  }
  console.log(JSON.stringify({ expected: ids.length, before: before.size, after: after.size, published: [...after.values()].filter(Boolean).length }));
} finally {
  await db?.close();
  await rm(directory, { recursive: true, force: true });
}
