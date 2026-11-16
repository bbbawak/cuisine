/** Verifies source presence, content format, and records the holiday-photo mapping.
 * This is not a visual assessment of whether an image depicts its titled dish.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {holidayRecipes} from '../backend/holiday-recipes.js';
const output = path.join(process.cwd(), 'docs/release');
fs.mkdirSync(output, {recursive: true});
const mapped = holidayRecipes.map(recipe => {
  const url = String(recipe.image || '');
  const validLocalPath = /^\/photos\/[a-z0-9][a-z0-9._-]*\.(jpg|jpeg|png|webp)$/i.test(url);
  const file = validLocalPath ? path.join(process.cwd(), 'web', url.slice(1)) : null;
  const exists = !!file && fs.existsSync(file);
  const bytes = exists ? fs.readFileSync(file) : Buffer.alloc(0);
  const jpeg = bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9;
  const png = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const webp = bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8,12).toString('ascii') === 'WEBP';
  const formatValid = exists && (/\.jpe?g$/i.test(url) ? jpeg : /\.png$/i.test(url) ? png : webp);
  return {id: recipe.id, title: recipe.title, image: url, course: recipe.course,
    meals: recipe.meals, imageSource: recipe.imageSource, bytes: bytes.length,
    present: exists, formatValid, sha256: exists ? crypto.createHash('sha256').update(bytes).digest('hex') : null};
});
const ids = mapped.map(x => x.id);
const hashes = new Map();
for (const a of mapped) if (a.sha256) hashes.set(a.sha256, [...(hashes.get(a.sha256) || []), a.id]);
const duplicates = [...hashes.values()].filter(a => a.length > 1);
const summary = {recipeRecords: mapped.length, uniqueIds: new Set(ids).size, imagesPresent: mapped.filter(a => a.present).length,
  imagesWithValidFileSignature: mapped.filter(a => a.formatValid).length, duplicates, missing: mapped.filter(a => !a.present).map(a => a.id),
  warnings: ['File signatures do not prove a correct dish depiction or image rights.', 'The original user list referenced 271 dishes; this source catalog contains its own 257 holiday recipe records.']};
fs.writeFileSync(path.join(output, 'HOLIDAY_IMAGE_MANIFEST.json'), JSON.stringify({summary, recipes:mapped}, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (summary.imagesPresent !== summary.recipeRecords || summary.imagesWithValidFileSignature !== summary.recipeRecords || summary.uniqueIds !== summary.recipeRecords) process.exitCode=1;
