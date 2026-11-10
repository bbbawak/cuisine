import { requestJson } from '@/lib/http';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApiUrl } from '@/utils/api';
import { StudioYou } from '@/lib/studio';

const LOCAL = 'chefbuddy.myRecipes';

export type LibraryRecipe = {
  aiAssisted?:boolean; substitutions?:string[]; safetyNotes?:string[];
  id: string;
  sourceRecipeId?: string; sourceRecipeTitle?: string; sourceRecipeAuthor?: string;
  updatedAt?: string; expectedUpdatedAt?: string; revision?: number; expectedRevision?: number; sourceRestricted?: boolean;
  ownerId: string;
  ownerName: string;
  title: string;
  description: string;
  cuisine: string;
  cuisines?: string[]; countries?: string[]; regions?: string[]; traditions?: string[]; cookingStyles?: string[]; aliases?: string[]; equipment?: string[];
  cookingNotes?: string; originNote?: string; originSources?: string[]; diet?: string[]; meals?: string[]; difficulty?: string;
  minutes: number;
  prepMinutes?: number;
  cookMinutes?: number;
  waitMinutes?: number;
  servings: number;
  likes?: string[];
  ingredients: { name: string; amount: string; unit: string; alternatives?: string[] }[];
  steps: string[];
  privacy: 'private' | 'followers' | 'public';
  image: string;
  onDeviceOnly?: boolean;
  metadataPending?: boolean;
  cuisinePending?: boolean;
};

const EXTRA_FIELDS = ['cuisines', 'countries', 'regions', 'traditions', 'cookingStyles', 'aliases', 'equipment', 'diet', 'meals', 'difficulty', 'cookingNotes', 'originNote', 'originSources', 'sourceRecipeId', 'sourceRecipeTitle', 'sourceRecipeAuthor'] as const;
function extraMetadata(recipe: Partial<LibraryRecipe>): Partial<LibraryRecipe> {
  return Object.fromEntries(EXTRA_FIELDS.filter((key) => recipe[key] !== undefined).map((key) => [key, recipe[key]]));
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  return requestJson<T>(`${getApiUrl()}/api${path}`, init, 'Could not open the library.');
}

async function localRecipes(): Promise<LibraryRecipe[]> {
  const raw = await AsyncStorage.getItem(LOCAL);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as LibraryRecipe[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function remember(recipes: LibraryRecipe[]) {
  await AsyncStorage.setItem(LOCAL, JSON.stringify(recipes));
}

export const libraryApi = {
  async list(you: StudioYou) {
    const mine = await localRecipes();
    try {
      const body = await call<{ recipes: LibraryRecipe[] }>(`/library/recipes?personId=${encodeURIComponent(you.id)}&name=${encodeURIComponent(you.name)}`);
      const remote = (body.recipes || []).map((record) => {
        const pending = mine.find((item) => item.id === record.id && item.ownerId === you.id && record.ownerId === you.id && item.metadataPending);
        // A server upgrade must not erase an unsent local draft. Explicit Save reconciles it.
        return pending ? { ...record, ...extraMetadata(pending), ...(pending.cuisinePending ? { cuisine: pending.cuisine, cuisinePending: true } : {}), metadataPending: true } : record;
      });
      const remoteIds = new Set(remote.map((item) => item.id));
      const ownRemote = remote.filter((item) => item.ownerId === you.id);
      const kept = mine.filter((item) => item.ownerId === you.id && !remoteIds.has(item.id)).map((item) => ({ ...item, onDeviceOnly: true }));
      await remember([...mine.filter((item) => item.ownerId !== you.id), ...ownRemote, ...kept]);
      return { recipes: [...remote, ...kept] };
    } catch {
      return { recipes: mine.filter((item) => item.ownerId === you.id).map((item) => ({ ...item, onDeviceOnly: true })) };
    }
  },
  async save(you: StudioYou, recipe: Partial<LibraryRecipe>) {
    const body = await call<{ recipe: LibraryRecipe }>('/library/recipes', {
      method: 'POST',
      body: JSON.stringify({ ...recipe, personId: you.id, name: you.name }),
    });
    const mine = await localRecipes();
    const hasExtra = EXTRA_FIELDS.some((key) => Array.isArray(recipe[key]) ? (recipe[key] as unknown[]).length > 0 : typeof recipe[key] === 'string' && String(recipe[key]).trim().length > 0);
    const cuisinePending = typeof recipe.cuisine === 'string' && recipe.cuisine.trim() !== body.recipe.cuisine;
    const metadataPending = (!Object.prototype.hasOwnProperty.call(body.recipe, 'cuisines') && hasExtra) || cuisinePending;
    const saved = { ...body.recipe, ...(metadataPending ? extraMetadata(recipe) : {}), ...(cuisinePending ? { cuisine: recipe.cuisine!.trim() } : {}), cuisinePending, metadataPending };
    await remember([saved, ...mine.filter((item) => item.id !== body.recipe.id)]);
    return saved;
  },
  async like(you: StudioYou, id: string) {
    return call<{ likes: number; liked: boolean }>(`/library/recipes/${id}/like`, {
      method: 'POST',
      body: JSON.stringify({ personId: you.id, name: you.name }),
    });
  },
  async remove(you: StudioYou, id: string) {
    await call(`/library/recipes/${id}/remove`, { method: 'POST', body: JSON.stringify({ personId: you.id, name: you.name }) });
    const mine = await localRecipes();
    await remember(mine.filter((item) => item.id !== id));
  },
};
