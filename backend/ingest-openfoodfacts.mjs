import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { StringDecoder } from 'node:string_decoder';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './database.js';
import { productFromRow, TsvRows } from '../shared/openfoodfacts.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(root, '.runtime', 'openfoodfacts');
const file = path.join(dir, 'products.csv.gz');
const checkpointFile = path.join(dir, 'checkpoint.json');
const checkpoint = fs.existsSync(checkpointFile) ? JSON.parse(fs.readFileSync(checkpointFile, 'utf8')) : { seen: 0 };
const database = await openDatabase({ directory: path.join(root, '.runtime', 'database'), importDirectory: root });
const parser = new TsvRows();
const decoder = new StringDecoder('utf8');
const counts = { seen: 0, stored: 0, skipped: checkpoint.seen || 0 };
let batch = [];
let chain = Promise.resolve();

function remember() {
  fs.writeFileSync(checkpointFile, JSON.stringify({ seen: counts.seen, stored: counts.stored }));
}

function queue(rows) {
  chain = chain.then(async () => {
    await database.putProducts(rows);
    counts.stored += rows.length;
    remember();
    if (counts.seen % 20000 < 500) process.stdout.write(`seen ${counts.seen} stored ${counts.stored}\n`);
  });
}

function take(row) {
  counts.seen += 1;
  if (counts.seen <= counts.skipped) return false;
  const product = parser.header ? productFromRow(parser.header, row) : null;
  if (!product) return false;
  batch.push(product);
  if (batch.length < 400) return false;
  const rows = batch;
  batch = [];
  queue(rows);
  return true;
}

try {
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(file).pipe(zlib.createGunzip());
    stream.on('data', (chunk) => {
      const rows = parser.push(decoder.write(chunk));
      let paused = false;
      for (const row of rows) if (take(row)) paused = true;
      if (paused) {
        stream.pause();
        chain.then(() => stream.resume()).catch((error) => stream.destroy(error));
      }
    });
    stream.on('end', () => resolve());
    stream.on('error', reject);
  });
  await chain;
  const tail = parser.push('\n');
  for (const row of tail) take(row);
  if (batch.length) queue(batch.splice(0));
  await chain;
  const rows = await database.productCount();
  await database.recordIngestion({ id: 'openfoodfacts', source: 'openfoodfacts', status: 'stored', stored: rows, published: 0, license: 'ODbL', note: 'Packaged products. Not recipes. A country on a product is where it is sold.' });
  console.log(JSON.stringify({ ...counts, rows }));
} catch (error) {
  await database.recordIngestionError({ id: `openfoodfacts:${counts.seen}`, source: 'openfoodfacts', externalId: String(counts.seen), message: error.message });
  throw error;
} finally {
  await database.close();
}
