import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './database.js';
import { assessRecipe } from '../shared/recipe-quality.js';
import { historicalRecipe } from './historical-recipes.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(root, '.runtime', 'open-recipes');
const collections = JSON.parse(fs.readFileSync(path.join(dir, 'collections.json'), 'utf8'));
const database = await openDatabase({ directory: path.join(root, '.runtime', 'database'), importDirectory: root });
const counts = { read: 0, stored: 0, published: 0, withheld: 0, cameroon: 0 };
const seen = new Map();
try {
  for (const collection of collections) {
    const file = path.join(dir, `${collection.slug}.jsonl`);
    const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
    for (let index = 0; index < lines.length; index += 100) {
      const batch = lines.slice(index, index + 100).map((line) => {
        const record = JSON.parse(line);
        counts.read += 1;
        if (/cameroon/i.test(`${record.culture} ${record.collection} ${record.body}`)) counts.cameroon += 1;
        const recipe = historicalRecipe(record);
        const copies = seen.get(recipe.id) || 0;
        seen.set(recipe.id, copies + 1);
        if (copies) recipe.id = `${recipe.id}-${copies}`;
        const quality = assessRecipe(recipe);
        if (quality.status === 'blocked') recipe.privacy = 'private';
        return recipe;
      });
      await database.transaction(async (tx) => {
        for (const recipe of batch) {
          await database.putRecipe(recipe, 'historical', tx);
          counts.stored += 1;
          if (recipe.privacy === 'public' && recipe.ingredients.length && recipe.steps.length) counts.published += 1;
          else counts.withheld += 1;
        }
      });
      if (counts.read % 1000 < 100) process.stdout.write(`stored ${counts.stored}\n`);
    }
  }
  const rows = await database.query("select count(*)::int as count from cuisine_recipes where source='historical'");
  console.log(JSON.stringify({ ...counts, rows: rows.rows[0].count }));
} finally {
  await database.close();
}
