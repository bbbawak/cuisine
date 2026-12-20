import { saveMeasuredGroceryList } from '../../../shared/grocery-merge';
import { pantryExpiries } from '../../../shared/pantry-expiry';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PantryItem } from '@/lib/kitchen';
import { kitchen, type SavedGroceryList } from '@/lib/kitchen';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import { chefApi } from '@/lib/chefApi';
import { foodKey, pantryReadiness } from '../../../shared/pantry-match';
import { kitchenReadResult } from '../../../shared/kitchen-read';
import { addPantryGroceries } from '@/lib/pantryGroceries';
import type { LiveToolHandlers } from '../../../shared/live-tools';

// The device side of the live voice tools. A read goes to the same validated server door the text assistant uses.
// My Kitchen is read only while the cook has it switched on, and a saved pantry is never called confirmed stock.
export type CookingControls = { advance: (direction: 'next' | 'back', fromStep?: number) => { ok: boolean; [key: string]: unknown }; timer: (seconds: number, label: string) => { ok: boolean; [key: string]: unknown }; run: (name: string, args: Record<string, unknown>) => { ok: boolean; [key: string]: unknown } };
export type PendingAsk = { name: 'update_shopping_list' | 'save_recipe'; recipeId: string; recipeRevision?: string; servings?: number; title: string; missing?: string[]; unknown?: number; pantryEmpty?: boolean; excluded?: string[] };

const STALE_DAYS = 14;
const kitchenOn = async () => (await AsyncStorage.getItem('cuisine.chefUseKitchen').catch(() => null)) !== 'off';

export async function pantryForVoice() {
  if (!(await kitchenOn())) return [];
  return (await kitchen.pantry()).slice(0, 200).map((item) => ({ name: item.name, amount: item.amount, unit: item.unit, uncertain: item.uncertain, updatedAt: item.updatedAt, purchased: item.purchased }));
}

function pantryPreview(review: ReturnType<typeof pantryReadiness>) {
  return review.missing
    .filter((item) => item.amount !== null && item.amount > 0)
    .map((item) => [item.amount, item.unit, item.name].filter(Boolean).join(' '));
}

export async function readPantryExpiries() {
      if (!(await kitchenOn())) return { ok: false, error: 'Turn on My Kitchen to check pantry dates.' };
      const items = pantryExpiries(await kitchen.pantry(), new Date(), 7);
      return { ok: true, items: items.slice(0, 30).map(({ name, date, days }) => ({ name, date, days })), additional: Math.max(0, items.length - 30), note: 'Only saved dates are included. A date is not a safety determination.' };
}

function groceryReview(recipe: Awaited<ReturnType<typeof chefApi.recipe>>['recipe'], pantry: PantryItem[], servings?: number, excluded: string[] = []) {
  const review = pantryReadiness(recipe, pantry, { servings, assumeStaples: false });
  const include = (line: { name: string }) => !excluded.includes(foodKey(line.name));
  return { ...review, missing: review.missing.filter(include), unknown: review.unknown.filter(include) };
}

export function makeLiveHandlers(options: { cooking?: CookingControls; groceryExclusions?: string[]; groceryInventory?: PantryItem[]; statedFoods?: string[]; ask: (pending: PendingAsk) => void }): LiveToolHandlers {
  return {
    async read(name, args) {
      try {
        if (name === 'compare_recipe_ingredients' && !(await kitchenOn())) return { ok: false, error: 'Turn on My Kitchen to compare this recipe with your pantry.' };
        const out = await requestJson<{ ok: boolean; result?: Record<string, unknown>; error?: string }>(`${getApiUrl()}/api/chef/action`, { method: 'POST', body: JSON.stringify({ action: name, args, life: await kitchen.life().catch(() => null), pantry: options.groceryInventory ?? await pantryForVoice() }) }, 'That could not be looked up.', 12000);
        return out;
      } catch (reason) { return { ok: false, error: reason instanceof Error ? reason.message : 'That could not be looked up.' }; }
    },
    expiries: readPantryExpiries,
    async kitchen() {
      if (!(await kitchenOn())) return kitchenReadResult({ off: true });
      try {
        const rows = await kitchen.pantry();
        const now = Date.now();
        return kitchenReadResult({
          rows: rows.slice(0, 60).map((row) => {
            const touched = Date.parse(row.updatedAt || row.purchased || '');
            return { name: row.name, amount: row.amount, unit: row.unit, ...(Number.isFinite(touched) && now - touched > STALE_DAYS * 86400000 ? { stale: `not updated for over ${STALE_DAYS} days` } : {}) };
          }),
          stated: options.statedFoods,
        });
      } catch {
        return kitchenReadResult({ failed: true });
      }
    },
    cooking: options.cooking,
    async confirm(name, args) {
      const recipeId = String(args.recipe_id || '');
      if (!recipeId) return false;
      try {
        const { recipe } = await chefApi.recipe(recipeId, typeof args.recipe_revision === 'string' ? args.recipe_revision : undefined);
        const servings = typeof args.servings === 'number' ? args.servings : recipe.servings;
        if (typeof args.recipe_revision === 'string' && args.recipe_revision !== recipe.revision) return false;
        if (recipe.quality?.status === 'blocked') return false;
        const pending: PendingAsk = { name: name as PendingAsk['name'], recipeId, recipeRevision: recipe.revision, servings, title: recipe.title };
        if (name === 'update_shopping_list') {
          const pantry = options.groceryInventory ?? (await kitchenOn() ? await kitchen.pantry() : []);
          pending.pantryEmpty = pantry.length === 0;
          pending.excluded = options.groceryExclusions;
          const review = groceryReview(recipe, pantry, servings, pending.excluded);
          pending.missing = pantryPreview(review);
          pending.unknown = review.unknown.length;
          if (!pending.missing.length) return false;
        }
        options.ask(pending);
        return true;
      } catch { return false; }
    },
  };
}

// Apply only after the cook approves the matching preview.
export async function carryOut(pending: PendingAsk, onSaved?: (list: SavedGroceryList) => void, inventory?: PantryItem[]): Promise<string> {
  const { recipe } = await chefApi.recipe(pending.recipeId, pending.recipeRevision);
  if (pending.name === 'save_recipe') {
    const saved = await kitchen.saved();
    if (!saved.includes(recipe.id)) await kitchen.saveSaved([...saved, recipe.id]);
    return `Saved ${recipe.title}.`;
  }
  if (recipe.quality?.status === 'blocked' || (pending.recipeRevision && recipe.revision !== pending.recipeRevision)) {
    throw Error('The recipe changed. Review its current ingredients with Chloe before saving.');
  }
  const pantry = inventory ?? (await kitchenOn() ? await kitchen.pantry() : []);
  const review = groceryReview(recipe, pantry, pending.servings || recipe.servings, pending.excluded);
  if (pending.missing && JSON.stringify(pantryPreview(review)) !== JSON.stringify(pending.missing)) {
    throw Error('Your pantry changed. Ask Chloe to check the recipe again before adding items.');
  }
  // The named list is a snapshot of measured shortages for this recipe and serving count.
  // The shared checklist may already cover some of those quantities. The snapshot stays
  // fixed so reopening its link or transferring it to a store shows what the cook approved.
  /* Use the same snapshot when the cook chooses a retailer.          */
  const now = new Date();
  const id = `chloe-${recipe.id}-${review.servings || 'base'}-${now.toISOString().slice(0, 10)}`;
  const list = await saveMeasuredGroceryList({ recipe, review, id, now, save: kitchen.saveGroceryList });
  onSaved?.(list);
  const result = await addPantryGroceries(recipe.id, review, recipe.title)
    .catch(() => 'I couldn’t update the main shopping checklist.');
  return `I saved ${list.title} in Grocery Lists. ${result} Want to choose a grocery delivery store?`;
}
