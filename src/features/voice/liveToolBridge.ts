import { pantryExpiries } from '../../../shared/pantry-expiry';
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
export type PendingAsk = { name: 'update_shopping_list' | 'save_recipe'; recipeId: string; servings?: number; title: string; missing?: string[]; unknown?: number; pantryEmpty?: boolean };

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

export function makeLiveHandlers(options: { cooking?: CookingControls; ask: (pending: PendingAsk) => void }): LiveToolHandlers {
  return {
    async read(name, args) {
      try {
        if (name === 'compare_recipe_ingredients' && !(await kitchenOn())) return { ok: false, error: 'Turn on My Kitchen to compare this recipe with your pantry.' };
        const out = await requestJson<{ ok: boolean; result?: Record<string, unknown>; error?: string }>(`${getApiUrl()}/api/chef/action`, { method: 'POST', body: JSON.stringify({ action: name, args, life: await kitchen.life().catch(() => null), pantry: await pantryForVoice() }) }, 'That could not be looked up.', 12000);
        return out;
      } catch (reason) { return { ok: false, error: reason instanceof Error ? reason.message : 'That could not be looked up.' }; }
    },
    expiries: readPantryExpiries,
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
        const servings = typeof args.servings === 'number' ? args.servings : recipe.servings;
        const pending: PendingAsk = { name: name as PendingAsk['name'], recipeId, servings, title: recipe.title };
        if (name === 'update_shopping_list') {
          if (!(await kitchenOn())) return false;
          const pantry = await kitchen.pantry();
          pending.pantryEmpty = pantry.length === 0;
          const review = pantryReadiness(recipe, pantry, { servings, assumeStaples: false });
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

// What happens only after the cook taps Confirm.
export async function carryOut(pending: PendingAsk): Promise<string> {
  const { recipe } = await chefApi.recipe(pending.recipeId);
  if (pending.name === 'save_recipe') {
    const saved = await kitchen.saved();
    if (!saved.includes(recipe.id)) await kitchen.saveSaved([...saved, recipe.id]);
    return `Saved ${recipe.title}.`;
  }
  if (!(await kitchenOn())) throw Error('Turn on My Kitchen to check what you need.');
  const review = pantryReadiness(recipe, await kitchen.pantry(), { servings: pending.servings || recipe.servings, assumeStaples: false });
  if (pending.missing && JSON.stringify(pantryPreview(review)) !== JSON.stringify(pending.missing)) {
    throw Error('Your pantry changed. Ask Chloe to check the recipe again before adding items.');
  }
  return addPantryGroceries(recipe.id, review, recipe.title);
}
