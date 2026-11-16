// Prints the first results the API returns for each query. Read-only.
//   node scripts/rank-probe.mjs [--api URL] "turkey recipes" "chicken recipes"
const args = process.argv.slice(2);
const at = args.indexOf('--api');
const api = (at >= 0 ? args[at + 1] : 'http://localhost:5556').replace(/\/$/, '');
const queries = args.filter((arg, index) => !(at >= 0 && (index === at || index === at + 1)));
for (const q of queries) {
  const data = await (await fetch(`${api}/api/catalog/search?q=${encodeURIComponent(q)}&limit=12`)).json();
  console.log(`\n${q}  (${data.total ?? data.recipes?.length} recipes${data.corrected ? `, corrected to ${data.corrected}` : ''})`);
  (data.recipes || []).slice(0, 8).forEach((recipe, index) => console.log(`  ${index + 1}. ${recipe.title}  [${recipe.cuisine || ''} ${(recipe.meals || []).join('/')}]`));
}
