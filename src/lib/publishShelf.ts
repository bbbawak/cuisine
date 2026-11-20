import { kitchen } from '@/lib/kitchen';
import { studioApi, studioYou } from '@/lib/studio';

type ShelfRecipe = { id: string; title: string };

// Pushes the cook's saved recipes, hearted dishes, and named collections so followers can see them.
export async function publishCookShelf(known: ShelfRecipe[] = [], heartedAdd: ShelfRecipe[] = []) {
  const you = await studioYou();
  if (!you.username) return;
  const titles = new Map(known.filter((item) => item?.id && item?.title).map((item) => [item.id, item.title]));
  if (heartedAdd.length) {
    const current = await kitchen.hearted();
    const merged = new Map(current.map((item) => [item.id, item]));
    for (const item of heartedAdd) if (item?.id && item?.title) merged.set(item.id, { id: item.id, title: item.title });
    await kitchen.saveHearted([...merged.values()]);
  }
  const [ids, folders, hearted] = await Promise.all([kitchen.saved(), kitchen.folders(), kitchen.hearted()]);
  const collections = [];
  for (const folder of folders.slice(0, 20)) {
    const recipes = await kitchen.folderRecipes(folder.id).catch(() => []);
    collections.push({ id: folder.id, name: folder.name, count: recipes.length });
    for (const recipe of recipes) {
      if (recipe?.id && recipe?.title) titles.set(recipe.id, recipe.title);
    }
  }
  const saved = ids.slice(0, 40).map((id) => ({
    id,
    title: titles.get(id) || String(id).replace(/^recipe-/, '').replace(/-/g, ' '),
  }));
  await studioApi.publishShelf(you, {
    saved,
    hearted: hearted.slice(0, 40),
    collections,
    share: true,
  });
}
