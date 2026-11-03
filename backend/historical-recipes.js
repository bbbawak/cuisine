// Turns one public-domain archive record into a Cuisine recipe without inventing amounts or times.
const CUISINES = {
  argentina: 'Argentinian', australia: 'Australian', austria: 'Austrian', brazil: 'Brazilian', canada: 'Canadian',
  chile: 'Chilean', china: 'Chinese', czechia: 'Czech', denmark: 'Danish', finland: 'Finnish', france: 'French',
  germany: 'German', guatemala: 'Guatemalan', hungary: 'Hungarian', india: 'Indian', italy: 'Italian', japan: 'Japanese',
  mexico: 'Mexican', netherlands: 'Dutch', norway: 'Norwegian', philippines: 'Filipino', poland: 'Polish',
  portugal: 'Portuguese', spain: 'Spanish', sweden: 'Swedish', turkey: 'Turkish', 'united-kingdom': 'British',
  'american-historical': 'American', 'us-louisiana': 'American', 'jewish-diaspora': 'Jewish', 'west-indies': 'West Indian',
};

function sections(body) {
  const found = { ingredients: [], steps: [] };
  for (const part of String(body || '').split(/^##\s+/m)) {
    const lines = part.split('\n');
    const heading = lines.shift().trim().toLowerCase();
    const rows = lines.map((line) => line.trim()).filter(Boolean);
    if (heading.startsWith('ingredient')) found.ingredients = rows.map((line) => line.replace(/^[-*]\s*/, '').trim()).filter(Boolean);
    if (/^(direction|method|instruction)/.test(heading)) found.steps = rows.map((line) => line.replace(/^\d+\.\s*/, '').trim()).filter(Boolean);
  }
  return found;
}

export function historicalRecipe(record) {
  const title = String(record.title || '').trim().slice(0, 80);
  const slug = String(record.slug || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
  const collection = String(record.collection || 'archive').toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40);
  const parsed = sections(record.body);
  const year = String(record.source_year || '').trim();
  const book = String(record.source_title || record.collection_name || 'a public-domain cookbook').trim();
  const author = String(record.author || '').trim();
  const url = /^https?:\/\//i.test(String(record.source_url || '')) ? String(record.source_url) : '';
  const cuisine = CUISINES[record.culture] || '';
  return {
    id: `ora-${collection}-${slug || 'recipe'}`.slice(0, 140),
    title: title || 'Historical recipe',
    description: `Historical public-domain text from ${book}${year ? ` (${year})` : ''}. Not a tested modern recipe.`,
    cuisine,
    diet: [],
    meals: [],
    minutes: 0,
    servings: 1,
    difficulty: '',
    tags: ['historical', 'public-domain'],
    image: '',
    author,
    privacy: 'public',
    originNote: `This is the text of ${book}${year ? `, ${year}` : ''}${author ? `, by ${author}` : ''}. The book does not give a modern serving count, and Cuisine has not tested the method. Public domain.${url ? ` Source: ${url}` : ''}`,
    originSources: url ? [url] : [],
    ingredients: parsed.ingredients.map((name) => ({ name: name.slice(0, 200), amount: '', unit: '' })),
    steps: parsed.steps.map((step) => step.slice(0, 2000)),
  };
}
