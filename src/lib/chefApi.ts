import { planMeals, planOccasion } from '../../backend/planner';
import { loadPublishedCatalog, writtenRecipeById } from '@/lib/catalog';
import { requestJson } from '@/lib/http';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApiUrl } from '@/utils/api';
import { FolderRecipe, kitchen } from '@/lib/kitchen';

export type Ingredient = {
  name: string;
  amount: string;
  unit: string;
  optional?: boolean;
  note?: string;
  alternatives?: string[];
  composition?: {
    source: string;
    fdcId: number;
    description: string;
    per100g: { calories: number; protein: number; carbs: number; fat: number };
    note: string;
  };
};
export type Nutrition = { calories: number; protein: number; carbs: number; fat: number };
export type Recipe = {
  cookingNotes?: string;
  // How faithful the recipe is to the dish it names, and why it differs.
  preparationStyle?: string; adaptationNote?: string;
  storageGuidance?: string[];
  aiAssisted?:boolean; substitutions?:string[]; safetyNotes?:string[];
  validation?: { label?: string; confidence?: string; proof?: string; evidenceNote?: string; scores?: Record<string, string> };
  record?: { origin?: string; evidence?: string; testing?: string; publication?: string };
  source?: string; ownerName?: string; ownerId?: string; privacy?: 'private'|'followers'|'public'; sourceRestricted?: boolean; sourceRecipeId?: string; sourceRecipeTitle?: string; sourceRecipeAuthor?: string;
  cuisines?: string[]; countries?: string[]; regions?: string[]; traditions?: string[]; cookingStyles?: string[]; aliases?: string[];
  originNote?: string; originSources?: string[]; equipment?: string[]; updatedAt?: string;
  storedTitle?: string; regional?: { state: 'unsupported' | 'attribution-supported' | 'attribution-supported-adapted'; place: string; note: string; sources?: { url: string; title: string; publisher: string; retrievedAt: string }[]; preparation?: { checked: boolean; matched: number; total: number } };
  id: string;
  title: string;
  description: string;
  cuisine: string;
  diet: string[];
  meals?: ('breakfast' | 'lunch' | 'dinner')[];
  minutes: number;
  prepMinutes?: number;
  cookMinutes?: number;
  waitMinutes?: number;
  waitNote?: string;
  timeNote?: string;
  guidance?: { title: string; body: string }[];
  servings: number;
  difficulty: string;
  tags: string[];
  family?: '' | 'dish' | 'recipe' | 'variation';
  dish?: string;
  image: string;
  imageId?: string;
  imageSource?: '' | 'photograph' | 'generated' | 'upload';
  imageStatus?: 'approved' | 'review';
  imageLevel?: 1 | 2 | 3 | 4;
  imageLabel?: string;
  imageCredit?: string;
  author: string;
  ingredients: Ingredient[];
  steps: string[];
  nutrition?: Nutrition;
  variation?: string;
  knowledge?: { names: string[]; method: string; kinds: string[] } | null;
  quality?: { status: 'pass' | 'review' | 'blocked'; findings: { severity: string; code: string; message: string }[] };
  allergenNotes?: string;
  availability?: {
    status: 'cook' | 'almost' | 'explore';
    used: string[];
    missing: string[];
    assumed: string[];
    definingMissing: string[];
    variation: string;
    quantityNote?: string;
  };
};

export type FoodImage = {
  id: string;
  recipeId: string;
  dish: string;
  cuisine: string;
  url: string;
  source: '' | 'photograph' | 'generated' | 'upload';
  status: 'approved' | 'needs-review' | 'rejected';
  note?: string;
  attribution?: string;
  uses?: number;
  version?: number;
};

const STAPLES = ['salt', 'water', 'oil', 'vegetable oil', 'olive oil', 'cooking oil', 'black pepper'];
const SPECIFIC = ['paste', 'sauce', 'noodles', 'oil', 'butter', 'powder', 'stock', 'broth', 'cream', 'milk', 'cheese'];
const FILLER = ['ground', 'fresh', 'dried', 'red', 'green', 'large', 'medium', 'chopped', 'whole', 'white'];

function covers(pickedName: string, itemName: string) {
  const picked = foodWords(pickedName);
  const item = foodWords(itemName);
  if (!picked.length || !item.length) return false;
  const stem = (word: string) => (SPECIFIC.includes(word) ? word : word.endsWith('s') && word.length > 3 ? word.slice(0, -1) : word);
  if (item.some((word) => SPECIFIC.includes(stem(word)) && !picked.some((piece) => sameFoodWord(piece, word)))) return false;
  const core = item.filter((word) => !SPECIFIC.includes(stem(word)) && !FILLER.includes(word));
  if (core.length && core.every((word) => picked.some((piece) => sameFoodWord(piece, word)))) return true;
  return picked.every((word) => item.some((piece) => sameFoodWord(piece, word)));
}

function foodWords(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((word) => word.length >= 3);
}

function sameFoodWord(left: string, right: string) {
  if (left === right) return true;
  const stem = (word: string) => (word.endsWith('s') && word.length > 3 ? word.slice(0, -1) : word);
  const a = stem(left);
  const b = stem(right);
  return a.length >= 3 && a === b;
}

export function ingredientGap(recipe: Recipe, picked: string[]) {
  const missing: string[] = [];
  const pantry: string[] = [];
  const used = picked.filter((name) => (recipe.ingredients || []).some((item) => covers(name, item.name)));
  for (const item of recipe.ingredients || []) {
    const have = picked.some((name) => covers(name, item.name));
    if (have) continue;
    const plain = item.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (STAPLES.includes(plain)) pantry.push(item.name);
    else missing.push(item.name);
  }
  return { missing, pantry, used, ready: missing.length === 0 && used.length > 0 };
}

const remembered = new Map<string, Recipe>();
const GENERATED = 'chefbuddy.generatedRecipes';
const CATALOG = new Set(['jollof', 'ndole', 'egusi', 'waakye', 'groundnut', 'moambe', 'griot', 'padthai', 'chana', 'tacos', 'aglio', 'greek', 'miso', 'shakshuka', 'curry', 'tagine', 'cornchaff', 'koki', 'eru']);

async function readGenerated() {
  const raw = await AsyncStorage.getItem(GENERATED);
  if (!raw) return [] as Recipe[];
  try {
    const parsed = JSON.parse(raw) as Recipe[];
    return Array.isArray(parsed) ? parsed.filter((recipe) => recipe?.id && !CATALOG.has(recipe.id) && recipe.source !== 'community' && !recipe.ownerId) : [];
  } catch {
    return [] as Recipe[];
  }
}

const PICTURE_FIELDS = ['image', 'imageId', 'imageSource', 'imageStatus', 'imageLevel', 'imageLabel', 'imageCredit', 'imageModel', 'imageVariants', 'imageWidth', 'imageHeight', 'imagePromptVersion', 'imageRecordId'] as const;
async function withServerPicture(known: Recipe): Promise<Recipe> {
  try {
    const body = await call<{ recipe?: Record<string, unknown> }>(`/recipes/${encodeURIComponent(known.id)}`);
    const fresh = body?.recipe;
    if (!fresh || typeof fresh.image !== 'string' || !fresh.image) return known;
    const picture: Record<string, unknown> = {};
    for (const field of PICTURE_FIELDS) if (fresh[field] !== undefined) picture[field] = fresh[field];
    return { ...known, ...picture } as Recipe;
  } catch {
    return known;
  }
}

function rememberRecipes(recipes: Recipe[]) {
  const extra = recipes.filter((recipe) => recipe.id && !CATALOG.has(recipe.id) && recipe.source !== 'community' && !recipe.ownerId);
  recipes.forEach((recipe) => {
    if (!recipe.id) recipe.id = recipe.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    remembered.set(recipe.id, recipe);
  });
  if (extra.length) {
    readGenerated().then((saved) => {
      const next = new Map(saved.map((recipe) => [recipe.id, recipe]));
      extra.forEach((recipe) => next.set(recipe.id, recipe));
      return AsyncStorage.setItem(GENERATED, JSON.stringify([...next.values()].slice(-200)));
    }).catch(() => undefined);
  }
  return recipes;
}

export async function savedRecipes() {
  return readGenerated();
}

export function rememberedRecipe(id: string) {
  return remembered.get(id);
}

export type Challenge = {
  id: string;
  title: string;
  description: string;
  reward: string;
  points: number;
  difficulty: string;
  starts: string;
  ends: string;
  members: number;
  joined?: boolean;
  sample?: boolean;
};

export type CookingGroup = {
  id: string;
  name: string;
  about: string;
  isPrivate: boolean;
  memberCount: number;
  you: 'owner' | 'member' | 'pending' | 'none';
  requests: { personId: string; name: string; username: string }[];
};
export type GroupMember = { personId: string; name: string; username: string; role: string; isPrivate?: boolean; youFollow?: boolean; youPending?: boolean };
export type KitchenEvent = { id: string; group: string; title: string; when: string; place: string; kitchenId?: string; sample?: boolean };
export type Badge = { id: string; name: string; description: string; progress: number; target: number };
export type Rank = { rank: number; name: string; points: number; you?: boolean };
export type Notice = { id: string; type: string; title: string; body: string; time: string };
export type Folder = { id: string; name: string; description?: string };

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  return requestJson<T>(`${getApiUrl()}/api${path}`, init, 'The request could not be completed.');
}

function withIngredients(recipes: Recipe[]) {
  return (recipes || []).filter((recipe) => (recipe.ingredients || []).filter((item) => item?.name && String(item.amount || '').trim()).length >= 2);
}

function withCatalogFallback(
  generate: () => Promise<{ recipes: Recipe[] }>,
  catalog: () => Promise<{ recipes: Recipe[] }>,
) {
  return new Promise<{ recipes: Recipe[] }>((resolve) => {
    let settled = false;
    const finish = (recipes: Recipe[]) => {
      if (settled) return;
      settled = true;
      resolve({ recipes: withIngredients(rememberRecipes(recipes)) });
    };
    const timer = setTimeout(() => {
      catalog().then((fallback) => finish(fallback.recipes || [])).catch(() => undefined);
    }, 14000);
    generate()
      .then((result) => {
        clearTimeout(timer);
        finish(result.recipes || []);
      })
      .catch(() => {
        clearTimeout(timer);
        catalog().then((fallback) => finish(fallback.recipes || [])).catch(() => finish([]));
      });
  });
}

export type PlanFood = { name: string; amount: string; unit: string };
export type PlanDay = { kind?: 'leftovers' | 'out'; cooksAfter?: number; assignedCook?: string; cookFor?: number; recipeServings?: number; recipeUpdatedAt?: string; day: number; meal?: 'breakfast' | 'lunch' | 'dinner'; id: string; title: string; cuisine: string; minutes: number; prepMinutes?: number; cookMinutes?: number; waitMinutes?: number; waitNote?: string; why: string; experience?: string; check?: string; ingredients?: PlanFood[] };
export type PlanProtein = { grams: number | null; note: string };

// A recipe someone wrote into their cookbook has no cuisine, time, or photo unless they gave one,
// so those stay empty rather than being filled in.
function fromFolder(item: FolderRecipe & Partial<Recipe>): Recipe {
  return {
    cuisine: '',
    diet: [],
    minutes: 0,
    servings: 0,
    difficulty: '',
    tags: [],
    image: '',
    ...item,
    author: item.author || '',
  };
}

export const chefApi = {
  recipes: (query: Record<string, string> = {}) => {
    const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value));
    const suffix = params.toString() ? `?${params}` : '';
    return call<{ recipes: Recipe[] }>(`/recipes${suffix}`).then((body) => ({ recipes: withIngredients(rememberRecipes(body.recipes)) }));
  },
  search: async (q: string) => {
    const body = await call<{ recipes: Recipe[]; expand?: boolean; more?: boolean; dish?: string; place?: string; shared?: { name: string; note: string } | null }>('/recipes/search', { method: 'POST', body: JSON.stringify({ q }) });
    const words = q.trim().toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2);
    const saved = words.length
      ? (await readGenerated()).filter((recipe) => {
        const blob = `${recipe.title} ${recipe.dish || ''}`.toLowerCase();
        return words.every((word) => blob.includes(word));
      })
      : [];
    const fresh = body.recipes || [];
    const extra = saved.filter((recipe) => !fresh.some((item) => item.id === recipe.id || item.title.toLowerCase() === recipe.title.toLowerCase()));
    return {
      recipes: withIngredients(rememberRecipes([...fresh, ...extra])),
      expand: body.expand === true,
      more: body.more !== false,
      dish: body.dish || q,
      place: body.place || '',
      shared: body.shared || null,
    };
  },
  moreRecipes: (q: string, avoid: string[]) =>
    call<{ recipes: Recipe[]; dish?: string }>('/recipes/family', { method: 'POST', body: JSON.stringify({ q, avoid }) }).then((body) => ({
      recipes: withIngredients(rememberRecipes(body.recipes || [])),
      dish: body.dish || q,
    })),
  reportRecipe: (id: string, note: string) => call<{ received: boolean; changed: boolean }>(
    `/recipes/${encodeURIComponent(id)}/report`,
    { method: 'POST', body: JSON.stringify({ note }) },
  ),
  recipe: async (id: string) => {
    const known = remembered.get(id) || writtenRecipeById(id);
    if (known && known.source !== 'community' && !known.ownerId) {
      // The written copy ships inside the app, so its picture is only the one it was built with. The server holds
      // the picture that was approved since, and the recipe shows that one. If the server cannot be reached the
      // written copy is shown as it was.
      const shown = await withServerPicture(known);
      remembered.set(shown.id, shown);
      return { recipe: shown };
    }
    try {
      const body = await call<{ recipe: Recipe }>(`/recipes/${encodeURIComponent(id)}`);
      return body;
    } catch (error) {
      try {
        const published = await call<{ recipe: Recipe }>(`/library/recipes/${encodeURIComponent(id)}`);
        if (published.recipe) return { recipe: { ...published.recipe, source: 'community', author: published.recipe.ownerName || published.recipe.author || '', diet: published.recipe.diet || [], tags: published.recipe.tags || [] } };
      } catch { /* private or unavailable recipes remain unavailable */ }
      const saved = (await readGenerated()).find((recipe) => recipe.id === id);
      if(saved){remembered.set(saved.id,saved);return {recipe:saved};}
      for(const folder of await kitchen.folders()){const legacy=(await kitchen.folderRecipes(folder.id)).find(recipe=>recipe.id===id&&recipe.source!=='community'&&!recipe.ownerId);if(legacy)return {recipe:fromFolder(legacy)};}
      throw error;
    }
  },
  byFilters: (body: { diet?: string; cuisine?: string; time?: string; difficulty?: string; life?: unknown }) =>
    withCatalogFallback(
      () => call<{ recipes: Recipe[] }>('/recipes/generateByFilters', { method: 'POST', body: JSON.stringify(body) }),
      () => chefApi.recipes({ cuisine: body.cuisine || '', diet: body.diet || '', difficulty: body.difficulty || '', time: body.time || '' }),
    ),
  byIngredients: (ingredients: string[]) =>
    call<{ recipes: Recipe[] }>('/recipes/generateByIngredients', { method: 'POST', body: JSON.stringify({ ingredients }) }).then((body) => ({
      recipes: withIngredients(rememberRecipes(body.recipes || [])),
    })),
  mealPlan: (body: { goals: string; days: string; preferences: string; notes?: string; life?: unknown; maxMinutes?: number; weekendMinutes?: number; weekendDays?: number[]; meals?: string[]; prep?: string }) =>
    loadPublishedCatalog().then(({ recipes }) => planMeals(recipes, body)),
  celebrate: (body: { occasion: string; guests: string; life?: unknown; maxMinutes?: number }) =>
    loadPublishedCatalog().then(({recipes})=>planOccasion(recipes,body)),
  assistant: (messages: { role: string; content: string }[]) =>
    call<{ reply: string }>('/assistant/message', { method: 'POST', body: JSON.stringify({ messages }) }),
  liveVoice: (context: {recipeId?:string;roomCode?:string;step?:number;mode?:'chloe';cook?:Record<string, unknown> | null;context?:{history:{role:'user'|'assistant';text:string}[];diet:string}}={}) => call<{ token: string; model: string;expiresAt?:number }>('/voice/realtime', { method: 'POST', body: JSON.stringify(context) }),
  challenges: () => call<{ challenges: Challenge[] }>('/challenges'),
  joinChallenge: (id: string) => call<{ success: boolean }>(`/challenges/${id}/join`, { method: 'POST', body: '{}' }),
  createChallenge: (body: { title: string; description: string; difficulty: string }) =>
    call<{ challenge: Challenge }>('/challenges', { method: 'POST', body: JSON.stringify(body) }),
  groups: (personId = '', q = '') => call<{ groups: CookingGroup[] }>(`/groups?personId=${encodeURIComponent(personId)}&q=${encodeURIComponent(q)}`),
  createGroup: (personId: string, body: { name: string; about: string; isPrivate: boolean }) =>
    call<{ group: CookingGroup }>('/groups', { method: 'POST', body: JSON.stringify({ personId, ...body }) }),
  joinGroup: (id: string, personId: string) =>
    call<{ group: CookingGroup; status: string }>(`/groups/${encodeURIComponent(id)}/join`, { method: 'POST', body: JSON.stringify({ personId }) }),
  reviewGroup: (id: string, personId: string, memberId: string, accept: boolean) =>
    call<{ group: CookingGroup }>(`/groups/${encodeURIComponent(id)}/review`, { method: 'POST', body: JSON.stringify({ personId, memberId, accept }) }),
  leaveGroup: (id: string, personId: string) =>
    call<{ group: CookingGroup }>(`/groups/${encodeURIComponent(id)}/leave`, { method: 'POST', body: JSON.stringify({ personId }) }),
  groupMembers: (id: string, personId: string, q = '') =>
    call<{ members: GroupMember[] }>(`/groups/${encodeURIComponent(id)}/members?personId=${encodeURIComponent(personId)}&q=${encodeURIComponent(q)}`),
  events: () => call<{ events: KitchenEvent[] }>('/events'),
  localRecipes: () => readGenerated(),
  achievements: () => call<{ achievements: Badge[] }>('/social/achievements'),
  leaderboard: () => call<{ leaderboard: Rank[] }>('/social/leaderboard'),
  notifications: () => call<{ notices: Notice[] }>('/social/notifications').then((body) => {
    const raw = body as { notices?: Notice[]; notifications?: Notice[] };
    return { notices: raw.notices || raw.notifications || [] };
  }),
  folders: async () => ({ folders: await kitchen.folders() }),
  createFolder: async (name: string) => ({ folder: await kitchen.createFolder(name) }),
  folderRecipes: async (id: string) => ({ recipes: (await kitchen.folderRecipes(id)).map(fromFolder) }),
  updateRecipe: async (id: string, title: string) => {
    const recipe = await kitchen.updateFolderRecipe(id, title);
    if (!recipe) throw new Error('missing');
    return { recipe: fromFolder(recipe) };
  },
  saveToFolder: async (id: string, recipe: Recipe) => ({ recipe: { ...recipe, ...(await kitchen.saveFolderRecipe(id, recipe)) } }),
  follow: (userId: string, from = 'Sam') =>
    call<{ success: boolean; followerCount: number; followingCount: number }>('/social/follow', {
      method: 'POST',
      body: JSON.stringify({ userId, from }),
    }),
  readGroceries: (image: string, kind: 'food' | 'receipt') =>
    call<{ items: { name: string; quantity: string; unit: string; price?: string; uncertain?: boolean }[] }>('/pantry/read', { method: 'POST', body: JSON.stringify({ image, kind }) }),
  barcode: (code: string) => call<{ found: boolean; edible?: boolean; name?: string; size?: string; brand?: string; barcode?: string; allergens?: string[]; soldIn?: string[]; labelPer100g?: { calories: number | null; protein: number | null; carbs: number | null; fat: number | null } | null; source?: string; attribution?: string }>('/pantry/barcode/' + encodeURIComponent(code)),
  images: (query = '') => call<{ images: FoodImage[] }>(`/images${query ? `?q=${encodeURIComponent(query)}` : ''}`),
  reviewImage: (id: string, action: 'approve' | 'reject' | 'replace' | 'generate' | 'offer', url = '') =>
    call<{ image: FoodImage }>(`/images/${id}`, { method: 'POST', body: JSON.stringify({ action, url }) }),
  circle: (name: string) =>
    call<{ followers: string[]; following: string[]; followerCount: number; followingCount: number }>(
      `/social/circle?name=${encodeURIComponent(name)}`,
    ),
};
