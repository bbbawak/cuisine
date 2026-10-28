import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApiUrl } from '@/utils/api';
import { StudioYou } from '@/lib/studio';

const LOCAL = 'chefbuddy.myRecipes';

export type LibraryRecipe = {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  description: string;
  cuisine: string;
  minutes: number;
  servings: number;
  ingredients: { name: string; amount: string; unit: string }[];
  steps: string[];
  privacy: 'private' | 'followers' | 'public';
  image: string;
  onDeviceOnly?: boolean;
};

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${getApiUrl()}/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Could not open the library.');
  return body as T;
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
  await AsyncStorage.setItem(LOCAL, JSON.stringify(recipes.slice(0, 40)));
}

export const libraryApi = {
  async list(you: StudioYou) {
    const mine = await localRecipes();
    try {
      const body = await call<{ recipes: LibraryRecipe[] }>(`/library/recipes?personId=${encodeURIComponent(you.id)}&name=${encodeURIComponent(you.name)}`);
      const remote = body.recipes || [];
      const remoteIds = new Set(remote.map((item) => item.id));
      const ownRemote = remote.filter((item) => item.ownerId === you.id);
      const kept = mine.filter((item) => item.ownerId === you.id && !remoteIds.has(item.id)).map((item) => ({ ...item, onDeviceOnly: true }));
      await remember([...ownRemote, ...kept]);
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
    await remember([body.recipe, ...mine.filter((item) => item.id !== body.recipe.id && item.ownerId === you.id)]);
    return body.recipe;
  },
  async remove(you: StudioYou, id: string) {
    await call(`/library/recipes/${id}/remove`, { method: 'POST', body: JSON.stringify({ personId: you.id, name: you.name }) });
    const mine = await localRecipes();
    await remember(mine.filter((item) => item.id !== id));
  },
};
