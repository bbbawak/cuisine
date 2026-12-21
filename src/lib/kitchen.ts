import { requestJson } from '@/lib/http';
import { getSessionToken } from '@/lib/session';
import { getApiUrl } from '@/utils/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { emptyLife, Life } from '@/lib/safety';
import { decodePantryRecords } from '../../shared/chloe-inventory';
import { store, unstore } from '@/lib/sync';

export type PantryLocation = 'fridge' | 'freezer' | 'pantry';
export type PantryItem = {
  id: string;
  name: string;
  amount: string;
  unit: string;
  location?: PantryLocation;
  expires?: string;
  purchased?: string;
  source?: string;
  lowAt?: string;
  updatedAt?: string;
  uncertain?: boolean;
  barcode?: string;
  brand?: string;
  packageSize?: string;
  note?: string;
  allergens?: string[];
  labelPer100g?: { calories: number | null; protein: number | null; carbs: number | null; fat: number | null } | null;
};
export type PantryLog = { id: string; at: string; label: string; before: PantryItem[]; key?: string };
// source 'plan' rows are kept in step with the meal plan; planned is the amount the plan last wrote,
// so a row whose amount no longer matches it was edited by hand and is left alone.
// price is what the person typed for this line, in their chosen currency; nothing is looked up or estimated.
export type ShopItem = { id: string; name: string; amount: string; done: boolean; inKitchen?: boolean; source?: 'plan'; ingredientUnit?:string; planned?: string; price?: number; recipeRefs?: {id:string;title?:string}[] };
// weekendMinutes null means weekends follow the weeknight limit; 0 means no limit.
export type PlanPrefs = { servings: number; goals: string[]; diets: string[]; allergies: string[]; maxMinutes: number; weekendMinutes: number | null; flexibleDays?: number[]; craving: string; days: number; meals: ('breakfast' | 'lunch' | 'dinner')[]; currency: string; done: boolean };

const PANTRY = 'chefbuddy.pantry';
const SAVED = 'chefbuddy.saved';
const HEARTED = 'chefbuddy.hearted';
const SAVED_POSTS = 'chefbuddy.savedPosts';
const SHOP = 'chefbuddy.shop';
const GROCERY_LISTS = 'cuisine.grocery.saved-lists';
const GROCERY_ZIP = 'cuisine.grocery.preferred-zip';
export type SavedGroceryList = { id: string; title: string; savedAt: string; recipeId?: string; recipeRevision?: string; servings?: number; items: ShopItem[] };
export type PreferredGroceryZip = { zip: string; rememberedAt: string };
let groceryListWrite = Promise.resolve();
const NOTES = 'chefbuddy.chefNotes';
const BLOCKS = 'chefbuddy.blocked';
const MEMORY = 'chefbuddy.memories';
const TRUST = 'chefbuddy.trust';
const COOK = 'chefbuddy.cook';
const COOK_OUTCOME = 'cuisine.cook.outcome';
let cookOutcomeWrite = Promise.resolve();
const PANTRY_LOG = 'chefbuddy.pantryLog';
const FOLDERS = 'chefbuddy.folders';
const FOLDER_RECIPES = 'chefbuddy.folderRecipes';
const PLAN = 'chefbuddy.mealPlan';
const PLAN_HISTORY = 'chefbuddy.mealHistory';
const LIFE = 'chefbuddy.life';
const PLAN_PREFS = 'chefbuddy.planPrefs';
const PREP = 'chefbuddy.prep';
const TASTES = 'chefbuddy.tastes';
const SUGGEST = 'chefbuddy.dishSuggestions';

export type Tastes = { cuisines: string[]; explore?: string[]; opened: Record<string, number> };
export type DishSuggestion = { id: string; name: string; countryCode: string; countryName: string };

export type CookMemory = { id: string; title: string; recipeId: string; when: string };
export type CookOutcome = { title: string; recipeId?: string; revision?: string; servings?: number; status: 'finished' | 'ended'; at: number; reviewed?: boolean; lastStep?: number; confirmedStep?: string; instructedStep?: string };
export type CookSession = { revision?: string; updatedAt?: number; timersOnly?: boolean; completedSteps?: number[]; timer?: import('../../shared/cook-timer').CookTimer | null; timers?: import('../../shared/cook-timer').CookTimer[]; servings?:number; recipeId: string; title: string; step: number; prepared?: string[]; plan?: import('../../shared/cook-flow').CookPlan; companion?: import('./cookSync').CookExtras & { stepStartedAt?: number } };
export type Trust = { adult: boolean; conduct: boolean };
export type CookbookFolder = { id: string; name: string; ownerId?: string };
export type FolderRecipe = {
  source?: string; ownerId?: string; collectionOwnerId?: string;
  id: string;
  folderId: string;
  title: string;
  description: string;
  ingredients: { name: string; amount: string; unit: string }[];
  steps: string[];
  author?: string;
};

async function read<T>(key: string, fallback: T): Promise<T> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function readPantryRows(): Promise<PantryItem[]> {
  return decodePantryRecords(await AsyncStorage.getItem(PANTRY));
}

async function readCookOutcomes() {
  const saved = await read<CookOutcome[] | CookOutcome | null>(COOK_OUTCOME, null);
  return Array.isArray(saved) ? saved : saved ? [saved] : [];
}

async function collectionPerson(){try{return JSON.parse((await AsyncStorage.getItem('chefbuddy.studioYou'))||'null')?.id||'';}catch{return '';}}
export const kitchen = {
  saveIngredientSearch: async (inventory:PantryItem[],assumeStaples:boolean) => {
    const owner=await collectionPerson();const key=`chefbuddy.ingredientSearch.${owner}`;const previous=await read<Record<string,{inventory:PantryItem[];assumeStaples:boolean;at:number}>>(key,{});const id=`${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
    const retained=Object.fromEntries(Object.entries(previous).filter(([,value])=>Date.now()-value.at<86400000).slice(-9));
    await store(key,JSON.stringify({...retained,[id]:{inventory,assumeStaples,at:Date.now()}}));return id;
  },
  ingredientSearch: async (id:string) => {const owner=await collectionPerson();const saved=await read<Record<string,{inventory:PantryItem[];assumeStaples:boolean;at:number}>>(`chefbuddy.ingredientSearch.${owner}`,{});const entry=saved[id];return entry&&Date.now()-entry.at<86400000?entry:null;},

  discoveryPrefs: () => read<{assumeStaples:boolean}>('chefbuddy.discoveryPrefs',{assumeStaples:false}),
  saveDiscoveryPrefs: (preferences:{assumeStaples:boolean}) => store('chefbuddy.discoveryPrefs',JSON.stringify(preferences)),
  pantry: async () => (await readPantryRows()).map((item) => ({ ...item, location: item.location || 'pantry', unit: String(item.unit ?? ''), amount: String(item.amount ?? '') })),
  savePantry: (items: PantryItem[]) => store(PANTRY, JSON.stringify(items.map((item) => ({ ...item, amount: String(item.amount ?? ''), unit: String(item.unit ?? '') })))),
  pantryLog: () => read<PantryLog[]>(PANTRY_LOG, []),
  commitPantry: async (items: PantryItem[], label: string, key?: string) => {
    const before = await readPantryRows();
    const log = await read<PantryLog[]>(PANTRY_LOG, []);
    if (key && log.some((entry) => entry.key === key)) return null;
    const entry = { id: `${Date.now()}`, at: new Date().toISOString(), label, before, key: key || '' };
    await store(PANTRY_LOG, JSON.stringify([entry, ...log].slice(0, 20)));
    await store(PANTRY, JSON.stringify(items));
    return items;
  },
  undoPantry: async () => {
    const log = await read<PantryLog[]>(PANTRY_LOG, []);
    const reversed = new Set(log.map((entry) => entry.key || '').filter((key) => key.startsWith('undo:')).map((key) => key.slice(5)));
    const latest = log.find((entry) => entry.key?.startsWith('undo:') !== true && !reversed.has(entry.id));
    if (!latest) return null;
    const current = await readPantryRows();
    const reversal = { id: `undo-${Date.now()}`, at: new Date().toISOString(), label: `Undid: ${latest.label}`, before: current, key: `undo:${latest.id}` };
    await store(PANTRY, JSON.stringify(latest.before));
    await store(PANTRY_LOG, JSON.stringify([reversal, ...log].slice(0, 20)));
    return latest;
  },
  saved: async () => [...new Set((await read<string[]>(SAVED, [])).filter(id=>typeof id==='string'&&id))],
  saveSaved: (ids: string[]) => store(SAVED, JSON.stringify([...new Set(ids)])),
  hearted: async () => (await read<{ id: string; title: string }[]>(HEARTED, [])).filter((item) => item?.id && item?.title).slice(0, 40),
  saveHearted: (items: { id: string; title: string }[]) => store(HEARTED, JSON.stringify(items.filter((item) => item?.id && item?.title).slice(0, 40))),
  savedPosts: () => read<string[]>(SAVED_POSTS, []),
  saveSavedPosts: (ids: string[]) => store(SAVED_POSTS, JSON.stringify([...new Set(ids)])),
  groceryLists: async () => {
    const url = `${getApiUrl()}/api/shopping/lists`;
    if (await getSessionToken(url)) {
      return (await requestJson<{ lists: SavedGroceryList[] }>(url)).lists;
    }
    return read<SavedGroceryList[]>(GROCERY_LISTS, []);
  },
  saveGroceryList: async (list: SavedGroceryList) => {
    const url = `${getApiUrl()}/api/shopping/lists/${encodeURIComponent(list.id)}`;
    if (await getSessionToken(url)) {
      const result = await requestJson<{ saved: boolean; id: string }>(url, { method: 'PUT', body: JSON.stringify({ list }) });
      if (!result.saved || result.id !== list.id) throw new Error('Cuisine couldn’t confirm that the grocery list was saved.');
      return;
    }
    const write = groceryListWrite.then(async () => {
      const existing = await read<SavedGroceryList[]>(GROCERY_LISTS, []);
      await AsyncStorage.setItem(GROCERY_LISTS, JSON.stringify([list, ...existing.filter(item => item.id !== list.id)]));
    });
    groceryListWrite = write.catch(() => undefined);
    return write;
  },
  /** ZIP kept only after the cook said yes. Never invent or infer a location. */
  groceryZip: async () => {
    const saved = await read<PreferredGroceryZip | null>(GROCERY_ZIP, null);
    return saved && /^\d{5}$/.test(String(saved.zip || '')) ? saved : null;
  },
  saveGroceryZip: (zip: string) => {
    if (!/^\d{5}$/.test(zip)) return Promise.reject(new Error('Enter a five-digit ZIP code.'));
    const value: PreferredGroceryZip = { zip, rememberedAt: new Date().toISOString() };
    return store(GROCERY_ZIP, JSON.stringify(value));
  },
  clearGroceryZip: () => unstore(GROCERY_ZIP),
  shop: () => read<ShopItem[]>(SHOP, []),
  saveShop: (items: ShopItem[]) => store(SHOP, JSON.stringify(items)),
  notes: async () => { const raw = await AsyncStorage.getItem(NOTES); if (!raw) return ''; try { const value = JSON.parse(raw); return typeof value === 'string' ? value : String(raw); } catch { return raw; } },
  saveNotes: (text: string) => store(NOTES, JSON.stringify(text)),
  blocked: () => read<string[]>(BLOCKS, []),
  block: async (name: string) => {
    const list = await read<string[]>(BLOCKS, []);
    const next = list.some((item) => item.toLowerCase() === name.toLowerCase()) ? list : [...list, name];
    await store(BLOCKS, JSON.stringify(next));
    return next;
  },
  memories: () => read<CookMemory[]>(MEMORY, []),
  remember: async (item: CookMemory) => {
    const list = await read<CookMemory[]>(MEMORY, []);
    const next = [item, ...list.filter((row) => row.id !== item.id)].slice(0, 12);
    await store(MEMORY, JSON.stringify(next));
    return next;
  },
  trust: () => read<Trust>(TRUST, { adult: false, conduct: false }),
  saveTrust: (trust: Trust) => store(TRUST, JSON.stringify(trust)),
  cook: () => read<CookSession | null>(COOK, null),
  cookOutcome: async () => (await readCookOutcomes())[0] || null,
  cookOutcomes: readCookOutcomes,
  saveCookOutcome: (outcome: CookOutcome) => {
    const write = cookOutcomeWrite.then(async () => {
      const history = await readCookOutcomes();
      const next = [outcome, ...history.filter(item => item.at !== outcome.at || item.title !== outcome.title)];
      await store(COOK_OUTCOME, JSON.stringify(next.sort((left, right) => right.at - left.at).slice(0, 30)));
    });
    cookOutcomeWrite = write.catch(() => undefined);
    return write;
  },
  saveCook: (session: CookSession | null) => (session ? store(COOK, JSON.stringify(session)) : unstore(COOK)),
  folders: async () => {const person=await collectionPerson();return (await read<CookbookFolder[]>(FOLDERS,[])).filter(folder=>!folder.ownerId||folder.ownerId===person);},
  createFolder: async (name: string) => {
    const folders = await read<CookbookFolder[]>(FOLDERS, []);
    const person=await collectionPerson();const title=name.trim()||'My recipes';if(title.length>80)throw Error('Use a collection name under 80 characters.');
    const existing=folders.find(folder=>(!folder.ownerId||folder.ownerId===person)&&folder.name.toLowerCase()===title.toLowerCase());if(existing)return existing;
    const folder = { id: `${Date.now()}-${Math.random().toString(36).slice(2,8)}`, name:title, ownerId:person };
    await store(FOLDERS, JSON.stringify([...folders, folder]));
    return folder;
  },
  folderRecipes: async (folderId: string) => {const person=await collectionPerson();if(!(await kitchen.folders()).some(folder=>folder.id===folderId))return [];return (await read<FolderRecipe[]>(FOLDER_RECIPES,[])).filter(recipe=>recipe.folderId===folderId&&(!recipe.collectionOwnerId||recipe.collectionOwnerId===person));},
  saveFolderRecipe: async (folderId: string, recipe: Omit<FolderRecipe, 'id' | 'folderId'> & { id?: string }) => {
    const recipes = await read<FolderRecipe[]>(FOLDER_RECIPES, []);
    const person=await collectionPerson();if(!(await kitchen.folders()).some(folder=>folder.id===folderId))throw Error('That collection is not available.');
    const next = { ...recipe, id: recipe.id || `${Date.now()}`, folderId, collectionOwnerId:person };
    await store(FOLDER_RECIPES, JSON.stringify([...recipes.filter(item=>item.id!==next.id||item.folderId!==folderId||(item.collectionOwnerId||'')!==person), next]));
    return next;
  },
  removeFolderRecipe: async (folderId: string, recipeId: string) => {
    const recipes = await read<FolderRecipe[]>(FOLDER_RECIPES, []);
    const person = await collectionPerson();
    await store(FOLDER_RECIPES, JSON.stringify(recipes.filter((item) => !(item.folderId === folderId && item.id === recipeId && (item.collectionOwnerId || '') === person))));
  },
  updateFolderRecipe: async (id: string, title: string) => {
    const recipes = await read<FolderRecipe[]>(FOLDER_RECIPES, []);
    const next = recipes.map((recipe) => (recipe.id === id ? { ...recipe, title } : recipe));
    await store(FOLDER_RECIPES, JSON.stringify(next));
    return next.find((recipe) => recipe.id === id) || null;
  },
  mealPlan: () => read<unknown>(PLAN, null),
  saveMealPlan: (plan: unknown) => store(PLAN, JSON.stringify(plan)),
  planHistory: () => read<{ savedAt?: string }[]>(PLAN_HISTORY, []),
  savePlanHistory: (plans: { savedAt?: string }[]) => store(PLAN_HISTORY, JSON.stringify(plans.slice(0, 6))),
  planPrefs: async (): Promise<PlanPrefs> => {
    const saved = await read<Partial<PlanPrefs>>(PLAN_PREFS, {});
    return { servings: 2, goals: [], diets: [], allergies: [], maxMinutes: 0, weekendMinutes: null, craving: '', days: 7, meals: ['dinner'], currency: 'USD', done: false, ...saved,
      flexibleDays: saved.flexibleDays ?? (saved.weekendMinutes != null ? [0, 6] : []) };
  },
  savePlanPrefs: (prefs: PlanPrefs) => store(PLAN_PREFS, JSON.stringify(prefs)),
  life: async () => ({ ...emptyLife(), ...(await read<Partial<Life>>(LIFE, {})) }),
  saveLife: (life: Life) => store(LIFE, JSON.stringify(life)),
  prep: () => read<{ id: string; done: boolean }[]>(PREP, []),
  savePrep: (tasks: { id: string; done: boolean }[]) => store(PREP, JSON.stringify(tasks)),
  tastes: async () => ({ cuisines: [], opened: {}, ...(await read<Partial<Tastes>>(TASTES, {})) }),
  saveTastes: (tastes: Tastes) => store(TASTES, JSON.stringify(tastes)),
  suggestions: () => read<DishSuggestion[]>(SUGGEST, []),
  saveSuggestion: async (item: Omit<DishSuggestion, 'id'>) => {
    const list = await read<DishSuggestion[]>(SUGGEST, []);
    const name = item.name.trim();
    const key = `${item.countryCode}|${name.toLowerCase()}`;
    if (!name || list.some((row) => `${row.countryCode}|${row.name.toLowerCase()}` === key)) return list;
    const next = [{ ...item, name, id: `${Date.now()}` }, ...list].slice(0, 40);
    await store(SUGGEST, JSON.stringify(next));
    return next;
  },
};
