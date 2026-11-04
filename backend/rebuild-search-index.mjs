// Rebuilds the worldwide dish search index after a large catalog import (Wikidata dishes, recipe imports).
// Day-to-day writes update the index on their own; this is for bulk ingestion.
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './database.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const db = await openDatabase({ directory: path.join(root, '.runtime', 'database'), connectionString: process.env.DATABASE_URL || '', importDirectory: root });
const started = performance.now();
const counts = await db.world.rebuild();
console.log(`Indexed ${counts.dishes} dishes and ${counts.recipes} published recipes in ${Math.round(performance.now() - started)} ms.`);
await db.close();
