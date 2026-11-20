import fs from 'fs';

const files = fs.readdirSync('backend')
  .filter((name) => name.endsWith('.js') && !name.startsWith('test'))
  .map((name) => `backend/${name}`);

const swaps = [
  [/(\{\s*name:\s*)'Stock'(\s*,)/g, "$1'Chicken or vegetable broth'$2"],
  [/(\{\s*name:\s*)"Stock"(\s*,)/g, '$1"Chicken or vegetable broth"$2'],
  [/(\{\s*name:\s*)'Vegetable stock'(\s*,)/g, "$1'Vegetable broth'$2"],
  [/(\{\s*name:\s*)"Vegetable stock"(\s*,)/g, '$1"Vegetable broth"$2'],
  [/(\{\s*name:\s*)'Chicken stock'(\s*,)/g, "$1'Chicken broth'$2"],
  [/(\{\s*name:\s*)"Chicken stock"(\s*,)/g, '$1"Chicken broth"$2'],
  [/(\{\s*name:\s*)'Turkey stock'(\s*,)/g, "$1'Turkey broth'$2"],
  [/(\{\s*name:\s*)"Turkey stock"(\s*,)/g, '$1"Turkey broth"$2'],
];

for (const file of files) {
  let text = fs.readFileSync(file, 'utf8');
  const before = text;
  for (const [pattern, replacement] of swaps) text = text.replace(pattern, replacement);
  if (/holiday|collection|everyday|starter|caribbean|goat|data|classics|more|rest|list/.test(file)) {
    text = text.replace(/\bstock\b(?!fish)/gi, (match) => (/^[A-Z]/.test(match) ? 'Broth' : 'broth'));
    text = text.replace(/\bbrothfish\b/gi, 'stockfish');
    text = text.replace(/until it dissolves/gi, 'until it loosens into a smooth mixture');
  }
  if (text !== before) {
    fs.writeFileSync(file, text);
    console.log('patched', file);
  }
}

const { recipes } = await import(`../backend/data.js?x=${Date.now()}`);
const bare = recipes.filter((recipe) => (recipe.ingredients || []).some((item) => /^(?:vegetable |chicken |turkey )?stock$/i.test(String(item.name || '').trim())));
console.log('remaining generic stock ingredient names', bare.length);
console.log(bare.slice(0, 20).map((recipe) => `${recipe.id}:${recipe.ingredients.find((item) => /stock/i.test(item.name))?.name}`).join('\n'));
