import fs from 'node:fs';
import { recipes } from '../data.js';
import { searchCatalog } from '../../shared/catalog-search.js';
const text = fs.readFileSync(new URL('./generate-sample.mjs', import.meta.url), 'utf8');
const queries = [...text.matchAll(/\['([a-z]+)', '([^']+)'\]/g)].map((match) => [match[1], match[2]]);
const kinds = {};
for (const [, query] of queries) {
  const kind = searchCatalog(recipes, { q: query }).plan?.fallback?.kind || 'none';
  kinds[kind] = (kinds[kind] || 0) + 1;
}
console.log(JSON.stringify({ queries: queries.length, kinds }));
