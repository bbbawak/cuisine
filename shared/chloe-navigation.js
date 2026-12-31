// Navigation is a local allowlisted action, not a model-generated URL.
// Commands are whole utterances; food searches and cooking directives remain with their handlers.
export const CHLOE_DESTINATIONS = Object.freeze({
  home: '/home',
  explore: '/explore',
  search: '/home/search',
  atlas: '/home/atlas',
  cuisines: '/home/cuisines',
  dishes: '/home/dishes',
  discover: '/home/discover',
  reels: '/shorts',
  cook: '/home/cook',
  kitchen: '/kitchen',
  pantry: '/profile/pantry',
  ingredients: '/home/ingredients-discovery',
  plan: '/home/meal-plan',
  prep: '/home/prep',
  groceries: '/cookbook/shopping',
  market: '/home/market',
  dining: '/home/dining',
  occasions: '/home/occasions',
  celebration: '/home/celebration',
  cookbook: '/cookbook',
  saved: '/profile/saved',
  collections: '/cookbook/collections',
  recipe: '/cookbook/create',
  community: '/challenges/feed',
  groups: '/challenges/groups',
  live: '/challenges/feed?lane=live',
  studio: '/studio/create',
  library: '/studio/library',
  camera: '/camera',
  profile: '/profile',
  memory: '/profile/chef-memory',
  preferences: '/profile/tastes',
  achievements: '/profile/achievements',
  leaderboard: '/profile/leaderboard',
  notifications: '/profile/notifications',
  settings: '/profile/settings',
});
const aliases = {
  home: ['home', 'home page', 'dashboard'],
  explore: ['explore', 'explore page', 'recipe discovery'],
  search: ['search page', 'recipe search', 'search'],
  atlas: ['atlas', 'world atlas', 'world food atlas', 'food atlas'],
  cuisines: ['cuisines', 'cuisine directory'],
  dishes: ['dish directory', 'dish families'],
  discover: ['discover', 'discover page', 'discovery'],
  reels: ['reels', 'shorts', 'cooking videos', 'clips'],
  cook: ['cook page', 'cooking hub', 'cook hub'],
  kitchen: ['kitchen', 'my kitchen', 'digital kitchen', 'my digital kitchen'],
  pantry: ['pantry', 'my pantry', 'pantry page'],
  ingredients: ['ingredient discovery', 'ingredient search', 'pantry recipes'],
  plan: ['meal plan', 'my meal plan', 'plan week', 'meal planning', 'meal planner'],
  prep: ['meal prep', 'meal preparation'],
  groceries: ['groceries', 'grocery list', 'my grocery list', 'shopping list', 'my shopping list'],
  market: ['market', 'market page', 'grocery market'],
  dining: ['dining', 'dining out', 'dining page', 'restaurants', 'restaurant discovery'],
  occasions: ['occasions', 'holidays', 'special occasions'],
  celebration: ['celebrations', 'celebration planner'],
  cookbook: ['cookbook', 'my cookbook'],
  saved: ['saved recipes', 'my saved recipes', 'favorites', 'my favorites'],
  collections: ['collections', 'my collections', 'recipe collections'],
  recipe: ['recipe editor', 'recipe creator'],
  community: ['community', 'community feed', 'food community'],
  groups: ['groups', 'my groups', 'cooking groups'],
  live: ['live rooms', 'live cooking rooms'],
  studio: ['studio', 'creator studio', 'my studio'],
  library: ['studio library', 'video library'],
  camera: ['camera'],
  profile: ['profile', 'my profile'],
  memory: ['chef memory', 'my memory', 'memory settings'],
  preferences: ['preferences', 'food preferences', 'my preferences'],
  achievements: ['achievements', 'my achievements'],
  leaderboard: ['leaderboard'],
  notifications: ['notifications', 'my notifications'],
  settings: ['settings', 'my settings'],
};
const routes = new Map(Object.entries(aliases).flatMap(([key, names]) =>
  names.map(name => [name, CHLOE_DESTINATIONS[key]])));
const ambiguousShow = new Set(['my pantry','pantry','my grocery list','grocery list','shopping list','my shopping list','saved recipes','my saved recipes','favorites','my favorites','my memory','notifications','my notifications']);
export function chloeNavigationIntent(value) {
  const text = String(value ?? '').toLowerCase().trim()
    .replace(/^(?:hey\s+)?chloe[,:!\s]+/, '')
    .replace(/^please\s+/, '').replace(/[.!?]+$/, '').replace(/\s+please$/, '').trim();
  if (text === 'go home' || text === 'take me home') return CHLOE_DESTINATIONS.home;
  const command = text.match(/^(open|go to|take me to|navigate to|switch to|show me|show)\s+(?:the\s+)?(.+)$/);
  if (!command) return null;
  const [, verb, name] = command;
  if (verb.startsWith('show') && ambiguousShow.has(name)) return null;
  return routes.get(name) || null;
}
