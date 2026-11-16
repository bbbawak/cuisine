import AsyncStorage from '@react-native-async-storage/async-storage';
import { kitchen } from '@/lib/kitchen';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import { chefApi } from '@/lib/chefApi';
import { pantryReadiness } from '../../../shared/pantry-match';
import { addPantryGroceries } from '@/lib/pantryGroceries';
import type { LiveToolHandlers } from '../../../shared/live-tools';

// The device side of the live voice tools. A read goes to the same validated server door the text assistant uses.
// My Kitchen is read only while the cook has it switched on, and a saved pantry is never called confirmed stock.
export type CookingControls = { advance: (direction: 'next' | 'back', fromStep?: number) => { ok: boolean; [key: string]: unknown }; timer: (seconds: number, label: string) => { ok: boolean; [key: string]: unknown }; run: (name: string, args: Record<string, unknown>) => { ok: boolean; [key: string]: unknown } };
export type PendingAsk = { name: 'update_shopping_list' | 'save_recipe'; recipeId: string; servings?: number; title: string };

const STALE_DAYS = 14;
const kitchenOn = async () => (await AsyncStorage.getItem('cuisine.chefUseKitchen').catch(() => null)) !== 'off';

export async function pantryForVoice() {
  if (!(await kitchenOn())) return [];
  return (await kitchen.pantry()).slice(0, 200).map((item) => ({ name: item.name, amount: item.amount, unit: item.unit, uncertain: item.uncertain, updatedAt: item.updatedAt, purchased: item.purchased }));
}

export function makeLiveHandlers(options: { cooking?: CookingControls; ask: (pending: PendingAsk) => void }): LiveToolHandlers {
  return {
    async read(name, args) {
      try {
        const out = await requestJson<{ ok: boolean; result?: Record<string, unknown>; error?: string }>(`${getApiUrl()}/api/chef/action`, { method: 'POST', body: JSON.stringify({ action: name, args, life: await kitchen.life().catch(() => null), pantry: await pantryForVoice() }) }, 'That could not be looked up.', 12000);
        return out;
      } catch (reason) { return { ok: false, error: reason instanceof Error ? reason.message : 'That could not be looked up.' }; }
    },
    async kitchen() {
      if (!(await kitchenOn())) return { ok: false, error: 'My Kitchen is switched off, so I cannot tell what you have. I will not guess.' };
      const rows = await kitchen.pantry();
      if (!rows.length) return { ok: false, error: 'My Kitchen is empty on this device, so I cannot tell what you have.' };
      const now = Date.now();
      return { ok: true, result: { saved_is_not_confirmed: true, items: rows.slice(0, 60).map((row) => { const touched = Date.parse(row.updatedAt || row.purchased || ''); return { name: row.name, amount: row.amount, unit: row.unit, ...(Number.isFinite(touched) && now - touched > STALE_DAYS * 86400000 ? { stale: `not updated for over ${STALE_DAYS} days` } : {}) }; }) } };
    },
    cooking: options.cooking,
    async confirm(name, args) {
      const recipeId = String(args.recipe_id || '');
      if (!recipeId) return false;
      try {
        const { recipe } = await chefApi.recipe(recipeId);
        options.ask({ name: name as PendingAsk['name'], recipeId, servings: typeof args.servings === 'number' ? args.servings : undefined, title: recipe.title });
        return true;
      } catch { return false; }
    },
  };
}

// What happens only after the cook taps Confirm.
export async function carryOut(pending: PendingAsk): Promise<string> {
  const { recipe } = await chefApi.recipe(pending.recipeId);
  if (pending.name === 'save_recipe') {
    const saved = await kitchen.saved();
    if (!saved.includes(recipe.id)) await kitchen.saveSaved([...saved, recipe.id]);
    return `Saved ${recipe.title}.`;
  }
  const review = pantryReadiness(recipe, await kitchen.pantry(), { servings: pending.servings || recipe.servings, assumeStaples: false });
  return addPantryGroceries(recipe.id, review, recipe.title);
}
