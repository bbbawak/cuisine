// Pages the real HTTP search route with each diet filter and checks every recipe it returns with the independent ingredient reading
// in shared/diet-oracle.js. The in-process sweep (scripts/quality-report.mjs) does not see the database merge; this does.
//   node scripts/api-filter-sweep.mjs --api http://localhost:5556
// Read-only. Exits 1 on any violation.
import { fleshIn, animalIn, ALLERGEN_ORACLES } from '../shared/diet-oracle.js';

const args = process.argv.slice(2);
const api = (args.includes('--api') ? args[args.indexOf('--api') + 1] : 'http://localhost:5556').replace(/\/$/, '');
const oracles = { vegetarian: fleshIn, vegan: animalIn, ...ALLERGEN_ORACLES };

let violations = 0;
for (const [diet, oracle] of Object.entries(oracles)) {
  let offset = 0;
  let seen = 0;
  const bad = [];
  for (let page = 0; page < 40; page += 1) {
    const found = await (await fetch(`${api}/api/catalog/search?mode=all&diet=${diet}&limit=50&offset=${offset}`, { signal: AbortSignal.timeout(60000) })).json();
    const list = found.recipes || [];
    for (const recipe of list) {
      seen += 1;
      const hits = oracle(recipe);
      if (hits.length) bad.push(`${recipe.id}: ${hits.join(', ')}`);
    }
    if (!found.hasMore || !list.length) break;
    offset += list.length;
  }
  violations += bad.length;
  console.log(`${diet}: ${seen} recipes through ${api}, ${bad.length} violations${bad.length ? `\n  ${bad.slice(0, 15).join('\n  ')}` : ''}`);
}
process.exit(violations ? 1 : 0);
