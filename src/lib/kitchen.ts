import AsyncStorage from '@react-native-async-storage/async-storage';
import { emptyLife, Life } from '@/lib/safety';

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
};
export type PantryLog = { id: string; at: string; label: string; before: PantryItem[]; key?: string };
export type ShopItem = { id: string; name: string; amount: string; done: boolean };

const PANTRY = 'chefbuddy.pantry';
const SAVED = 'chefbuddy.saved';
const SHOP = 'chefbuddy.shop';
const NOTES = 'chefbuddy.chefNotes';
const BLOCKS = 'chefbuddy.blocked';
const MEMORY = 'chefbuddy.memories';
const TRUST = 'chefbuddy.trust';
const COOK = 'chefbuddy.cook';
const PANTRY_LOG = 'chefbuddy.pantryLog';
const FOLDERS = 'chefbuddy.folders';
const FOLDER_RECIPES = 'chefbuddy.folderRecipes';
const PLAN = 'chefbuddy.mealPlan';
const PLAN_HISTORY = 'chefbuddy.mealHistory';
const LIFE = 'chefbuddy.life';
const PREP = 'chefbuddy.prep';

export type CookMemory = { id: string; title: string; recipeId: string; when: string };
export type CookSession = { recipeId: string; title: string; step: number };
export type Trust = { adult: boolean; conduct: boolean };
export type CookbookFolder = { id: string; name: string };
export type FolderRecipe = {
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

export const kitchen = {
  pantry: async () => (await read<PantryItem[]>(PANTRY, [])).map((item) => ({ ...item, location: item.location || 'pantry', unit: item.unit || '', amount: item.amount || '' })),
  savePantry: (items: PantryItem[]) => AsyncStorage.setItem(PANTRY, JSON.stringify(items)),
  pantryLog: () => read<PantryLog[]>(PANTRY_LOG, []),
  commitPantry: async (items: PantryItem[], label: string, key?: string) => {
    const before = await read<PantryItem[]>(PANTRY, []);
    const log = await read<PantryLog[]>(PANTRY_LOG, []);
    if (key && log.some((entry) => entry.key === key)) return null;
    const entry = { id: `${Date.now()}`, at: new Date().toISOString(), label, before, key: key || '' };
    await AsyncStorage.setItem(PANTRY_LOG, JSON.stringify([entry, ...log].slice(0, 20)));
    await AsyncStorage.setItem(PANTRY, JSON.stringify(items));
    return items;
  },
  undoPantry: async () => {
    const log = await read<PantryLog[]>(PANTRY_LOG, []);
    const reversed = new Set(log.map((entry) => entry.key || '').filter((key) => key.startsWith('undo:')).map((key) => key.slice(5)));
    const latest = log.find((entry) => entry.key?.startsWith('undo:') !== true && !reversed.has(entry.id));
    if (!latest) return null;
    const current = await read<PantryItem[]>(PANTRY, []);
    const reversal = { id: `undo-${Date.now()}`, at: new Date().toISOString(), label: `Undid: ${latest.label}`, before: current, key: `undo:${latest.id}` };
    await AsyncStorage.setItem(PANTRY, JSON.stringify(latest.before));
    await AsyncStorage.setItem(PANTRY_LOG, JSON.stringify([reversal, ...log].slice(0, 20)));
    return latest;
  },
  saved: () => read<string[]>(SAVED, []),
  saveSaved: (ids: string[]) => AsyncStorage.setItem(SAVED, JSON.stringify(ids)),
  shop: () => read<ShopItem[]>(SHOP, []),
  saveShop: (items: ShopItem[]) => AsyncStorage.setItem(SHOP, JSON.stringify(items)),
  notes: () => read<string>(NOTES, ''),
  saveNotes: (text: string) => AsyncStorage.setItem(NOTES, text),
  blocked: () => read<string[]>(BLOCKS, []),
  block: async (name: string) => {
    const list = await read<string[]>(BLOCKS, []);
    const next = list.some((item) => item.toLowerCase() === name.toLowerCase()) ? list : [...list, name];
    await AsyncStorage.setItem(BLOCKS, JSON.stringify(next));
    return next;
  },
  memories: () => read<CookMemory[]>(MEMORY, []),
  remember: async (item: CookMemory) => {
    const list = await read<CookMemory[]>(MEMORY, []);
    const next = [item, ...list.filter((row) => row.id !== item.id)].slice(0, 12);
    await AsyncStorage.setItem(MEMORY, JSON.stringify(next));
    return next;
  },
  trust: () => read<Trust>(TRUST, { adult: false, conduct: false }),
  saveTrust: (trust: Trust) => AsyncStorage.setItem(TRUST, JSON.stringify(trust)),
  cook: () => read<CookSession | null>(COOK, null),
  saveCook: (session: CookSession | null) => (session ? AsyncStorage.setItem(COOK, JSON.stringify(session)) : AsyncStorage.removeItem(COOK)),
  folders: () => read<CookbookFolder[]>(FOLDERS, []),
  createFolder: async (name: string) => {
    const folders = await read<CookbookFolder[]>(FOLDERS, []);
    const folder = { id: `${Date.now()}`, name: name.trim() || 'My recipes' };
    await AsyncStorage.setItem(FOLDERS, JSON.stringify([...folders, folder]));
    return folder;
  },
  folderRecipes: async (folderId: string) => (await read<FolderRecipe[]>(FOLDER_RECIPES, [])).filter((recipe) => recipe.folderId === folderId),
  saveFolderRecipe: async (folderId: string, recipe: Omit<FolderRecipe, 'id' | 'folderId'> & { id?: string }) => {
    const recipes = await read<FolderRecipe[]>(FOLDER_RECIPES, []);
    const next = { ...recipe, id: recipe.id || `${Date.now()}`, folderId };
    await AsyncStorage.setItem(FOLDER_RECIPES, JSON.stringify([...recipes, next]));
    return next;
  },
  updateFolderRecipe: async (id: string, title: string) => {
    const recipes = await read<FolderRecipe[]>(FOLDER_RECIPES, []);
    const next = recipes.map((recipe) => (recipe.id === id ? { ...recipe, title } : recipe));
    await AsyncStorage.setItem(FOLDER_RECIPES, JSON.stringify(next));
    return next.find((recipe) => recipe.id === id) || null;
  },
  mealPlan: () => read<unknown>(PLAN, null),
  saveMealPlan: (plan: unknown) => AsyncStorage.setItem(PLAN, JSON.stringify(plan)),
  planHistory: () => read<{ savedAt?: string }[]>(PLAN_HISTORY, []),
  savePlanHistory: (plans: { savedAt?: string }[]) => AsyncStorage.setItem(PLAN_HISTORY, JSON.stringify(plans.slice(0, 6))),
  life: async () => ({ ...emptyLife(), ...(await read<Partial<Life>>(LIFE, {})) }),
  saveLife: (life: Life) => AsyncStorage.setItem(LIFE, JSON.stringify(life)),
  prep: () => read<{ id: string; done: boolean }[]>(PREP, []),
  savePrep: (tasks: { id: string; done: boolean }[]) => AsyncStorage.setItem(PREP, JSON.stringify(tasks)),
};
