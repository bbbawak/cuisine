// Dry run of the dish resolver. It does not call the model, save a recipe, or generate an image.
import { recipes } from '../backend/data.js';
import { validateCatalog } from '../shared/recipe-contract.js';
import { resolveCommunity } from '../shared/community-resolution.js';
import { agreeSources, indexedSupport } from '../shared/source-agreement.js';
import { searchSourceLeads } from '../shared/source-registry.js';

const COOKING = new Set(['ingredient-amounts', 'scaling', 'culinary-checks', 'equipment', 'total-time', 'temperature-units', 'meat-doneness', 'specific-description']);

function stage({ query, place = '', communityRecipes = [], posts = [], records = [], method = '', shipped = null }) {
  const community = resolveCommunity({ query, place, recipes: communityRecipes, posts });
  if (community.clarify) return { stage: 'ask', why: 'More than one regional Community recipe matches.', versions: community.versions.map((item) => item.label) };
  if (community.recipe) return { stage: 'community', id: community.recipe.id, label: community.recipe.resolutionLabel, why: community.recipe.communityEngagement, post: community.recipe.sourcePostId || '' };
  if (shipped) return { stage: 'shipped', id: shipped.id, why: 'No Community match. The shipped recipe passes the cooking gate.', relatedVideos: community.relatedVideos.length };
  const leads = searchSourceLeads({ query, country: place, limit: 4 });
  const indexed = records.length ? agreeSources(records, { dish: query, region: place, method }) : indexedSupport({ records: [], leads: leads.matches, dish: query, region: place });
  if (indexed.conflict) return { stage: 'ask', why: 'Indexed methods are tied.', versions: indexed.versions.map((item) => item.label) };
  if (indexed.supported) return { stage: 'draft-from-index', why: indexed.agreement.selection || indexed.agreement.note, anchor: indexed.agreement.anchor.url, sources: indexed.agreement.count };
  if ((indexed.pointers || []).length) return { stage: 'web-or-gap', why: 'The URL index has titles only.', pointers: indexed.pointers.length, relatedVideos: community.relatedVideos.length };
  return { stage: 'web-or-gap', why: 'No indexed title matched.', pointers: 0, relatedVideos: community.relatedVideos.length };
}

const catalog = validateCatalog(recipes);
const reusable = catalog.rows.filter((row) => row.failed.every((item) => !COOKING.has(item.id)));
const blocked = catalog.rows.filter((row) => row.failed.some((item) => COOKING.has(item.id)));
const absent = 'tarhana soup';
const absentInCatalog = recipes.some((recipe) => recipe.title.toLowerCase().includes(absent));
const absentLeads = searchSourceLeads({ query: absent, limit: 3 });

const plate = (id, cuisine, extra = {}) => ({
  id, source: 'community', privacy: 'public', title: 'Jollof Rice', cuisine, ownerId: id,
  ingredients: [{ name: 'Rice', amount: '2', unit: 'cups' }, { name: 'Tomato', amount: '4', unit: 'whole' }],
  steps: ['Simmer the rice and tomato over medium heat until the rice is tender.', 'Rest the pot off the heat until the steam settles.'],
  ...extra,
});
const source = (url, technique, n) => ({
  url, title: 'Jollof Rice', region: 'Ghana', publisher: technique, servings: 4, technique,
  ingredients: [{ name: 'Rice', amount: '2', unit: 'cups', role: 'defining' }, { name: 'Tomato', amount: '4', unit: 'whole' }],
  actions: technique === 'bake' ? ['bake covered', 'rest off the heat'] : ['simmer the rice', 'rest off the heat'],
  originGroup: `${technique}-${n}`,
});

const cases = [
  ['Shipped jollof, no Community post', stage({ query: 'jollof', shipped: { id: 'jollof' } })],
  ['Community recipe beats the shipped fallback', stage({ query: 'jollof', place: 'Ghana', communityRecipes: [plate('ada', 'Ghana')] })],
  ['Video-only Reel does not win', stage({ query: 'jollof', place: 'Ghana', posts: [{ id: 'reel', authorId: 'kojo', audience: 'public', video: { url: '/api/media/videos/abcdefgh.mp4' }, recipeTitle: 'Jollof' }] })],
  ['Tied indexed methods ask', stage({ query: 'jollof', place: 'Ghana', records: [source('https://a.example/j', 'simmer', 1), source('https://b.example/j', 'bake', 1)] })],
  ['Four simmer sources beat two bake sources', stage({ query: 'jollof', place: 'Ghana', records: [1, 2, 3, 4].map((n) => source(`https://s${n}.example/j`, 'simmer', n)).concat([1, 2].map((n) => source(`https://k${n}.example/j`, 'bake', n))) })],
  ['Dish absent from the shipped set and the URL titles', stage({ query: absent })],
];

const report = {
  shipped: catalog.total,
  reusableAfterCookingGate: reusable.length,
  blockedByCookingGate: blocked.length,
  blockedIds: blocked.map((row) => row.id).slice(0, 12),
  absentFromShipped: !absentInCatalog,
  absentUrlTitles: absentLeads.matches.length,
  cases,
};
console.log(JSON.stringify(report, null, 2));
