// Measures one million labeled synthetic rows in a throwaway database.
// These rows are not recipes and are not readable by the Cuisine API.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const resultFile = path.join(path.dirname(new URL(import.meta.url).pathname), '.runtime', 'synthetic-million-result.json');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-synthetic-million-'));
if (directory.includes(`${path.sep}database`)) throw new Error('Refusing to write synthetic rows into the catalog database.');

const db = await PGlite.create(directory);
const started = Date.now();
await db.exec(`
  create table cuisine_synthetic(
    id text primary key,
    source text not null check (source = 'synthetic'),
    title text not null,
    search_document tsvector
  );
`);

const insertStarted = Date.now();
const batch = 100000;
for (let start = 1; start <= 1000000; start += batch) {
  const end = start + batch - 1;
  await db.query(`insert into cuisine_synthetic(id, source, title, search_document)
    select 'synthetic-' || i, 'synthetic', 'Synthetic test record ' || i, to_tsvector('simple', 'Synthetic test record ' || i)
    from generate_series($1::int, $2::int) as i`, [start, end]);
}
await db.exec('create index cuisine_synthetic_search on cuisine_synthetic using gin(search_document)');
const insertMs = Date.now() - insertStarted;
const count = Number((await db.query(`select count(*)::int as count from cuisine_synthetic where source = 'synthetic'`)).rows[0].count);
const lookupStarted = Date.now();
const found = (await db.query(`select id, source from cuisine_synthetic where id = 'synthetic-1000000'`)).rows[0];
const lookupMs = Date.now() - lookupStarted;
const searchStarted = Date.now();
const page = await db.query(`select id from cuisine_synthetic where search_document @@ to_tsquery('simple', 'record') order by id limit 12 offset 24`);
const searchMs = Date.now() - searchStarted;
await db.close();
fs.rmSync(directory, { recursive: true, force: true });

const result = {
  label: 'synthetic',
  recipes: false,
  rows: count,
  lookup: found || null,
  page: page.rows.length,
  insertMs,
  lookupMs,
  searchMs,
  totalMs: Date.now() - started,
  removedAfterMeasurement: true,
};
fs.mkdirSync(path.dirname(resultFile), { recursive: true });
fs.writeFileSync(resultFile, JSON.stringify(result, null, 2));
if (count !== 1000000 || found?.source !== 'synthetic' || page.rows.length !== 12) {
  console.error(JSON.stringify(result));
  process.exit(1);
}
console.log(JSON.stringify(result));
