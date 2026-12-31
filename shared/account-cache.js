// Device copies of one account. They are removed when the signed-in person changes.
export const ACCOUNT_CACHE_KEYS = [
  'chefbuddy.pantry',
  'cuisine.chefMemory', // Legacy key has no ownership evidence.
  'chefbuddy.hearted',
  'chefbuddy.discoveryPrefs',
  'chefbuddy.pantryLog',
  'chefbuddy.saved',
  'chefbuddy.savedPosts',
  'chefbuddy.shop',
  'chefbuddy.chefNotes',
  'chefbuddy.blocked',
  'chefbuddy.memories',
  'chefbuddy.folders',
  'chefbuddy.folderRecipes',
  'chefbuddy.mealPlan',
  'chefbuddy.mealHistory',
  'chefbuddy.life',
  'chefbuddy.planPrefs',
  'chefbuddy.prep',
  'chefbuddy.tastes',
  'chefbuddy.dishSuggestions',
  'chefbuddy.discoveryProfile',
  'chefbuddy.cook',
  'cuisine.cook.outcome',
  'chefbuddy.trust',
  'chefbuddy.studioYou',
  'chefbuddy.syncStamps',
  'chefbuddy.syncDirty',
  'chefbuddy.syncLast',
  'chefbuddy.syncUser',
];

export const ACCOUNT_CACHE_PREFIXES = ['chefbuddy.ingredientSearch.'];

export function accountCacheKeys(existing = []) {
  const remove = new Set(ACCOUNT_CACHE_KEYS);
  for (const key of existing) {
    if (ACCOUNT_CACHE_PREFIXES.some((prefix) => String(key).startsWith(prefix))) remove.add(key);
  }
  return [...remove];
}

export function accountChanged(previous, next) {
  return String(previous || '') !== String(next || '');
}
