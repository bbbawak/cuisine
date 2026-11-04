import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { StringDecoder } from 'node:string_decoder';
import { fileURLToPath } from 'node:url';
import { productFromRow, TsvRows } from '../shared/openfoodfacts.js';

const tokenFile = '/tmp/cuisine-import-token';
const token = fs.existsSync(tokenFile) ? fs.readFileSync(tokenFile, 'utf8').trim() : '';
const endpoint = process.env.IMPORT_URL || 'https://chefbuddy-gamma.vercel.app/api/import/products';
if (token.length < 20) {
  console.error('Import token is missing. Nothing was imported.');
  process.exit(1);
}

const root = path.dirname(fileURLToPath(import.meta.url));
const source = path.join(root, '.runtime', 'openfoodfacts', 'products.csv.gz');
const checkpointFile = path.join(root, '.runtime', 'openfoodfacts', 'remote-checkpoint.json');
if (!fs.existsSync(source)) {
  console.error('The Open Food Facts file is not on this computer. Nothing was imported.');
  process.exit(1);
}

async function send(body) {
  let last = 'Import failed.';
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.ok) return payload;
    last = String(payload.error || response.status);
    if (response.status < 500 && response.status !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
  }
  throw new Error(last);
}

const seeded = await send({ seed: 'ingredients' });
console.log(JSON.stringify({ ingredients: seeded.ingredients, productsBefore: seeded.products, databaseBytes: seeded.databaseBytes }));
if (process.env.IMPORT_PROBE === '1') process.exit(0);

const checkpoint = fs.existsSync(checkpointFile) ? JSON.parse(fs.readFileSync(checkpointFile, 'utf8')) : { seen: 0, stored: 0 };
const parser = new TsvRows();
const decoder = new StringDecoder('utf8');
const counts = { seen: 0, stored: checkpoint.stored || 0, skipped: checkpoint.seen || 0, acked: checkpoint.seen || 0 };
let batch = [];

function remember() {
  fs.writeFileSync(checkpointFile, JSON.stringify({ seen: counts.acked, stored: counts.stored }));
}

async function flush(done = false) {
  if (!batch.length) return;
  const rows = batch;
  const seenAt = counts.seen;
  batch = [];
  const result = await send({ products: rows, done });
  counts.acked = seenAt;
  counts.stored += result.accepted || rows.length;
  remember();
  if (counts.stored % 800 < 80) console.log(JSON.stringify({ seen: counts.acked, stored: counts.stored }));
}

function take(row) {
  counts.seen += 1;
  if (counts.seen <= counts.skipped) return false;
  const product = parser.header ? productFromRow(parser.header, row) : null;
  if (!product) return false;
  batch.push(product);
  return batch.length >= 80;
}

try {
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(source).pipe(zlib.createGunzip());
    stream.on('data', (chunk) => {
      const rows = parser.push(decoder.write(chunk));
      stream.pause();
      (async () => {
        for (const row of rows) if (take(row)) await flush();
        stream.resume();
      })().catch((error) => stream.destroy(error));
    });
    stream.on('end', () => resolve());
    stream.on('error', reject);
  });
  for (const row of parser.push('\n')) if (take(row)) await flush();
  await flush(true);
  console.log(JSON.stringify({ done: true, ...counts }));
} catch (error) {
  remember();
  console.error(JSON.stringify({ seen: counts.seen, stored: counts.stored, error: String(error.message || 'Import failed').slice(0, 180) }));
  process.exitCode = 1;
}
