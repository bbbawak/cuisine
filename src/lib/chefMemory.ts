import AsyncStorage from '@react-native-async-storage/async-storage';
import { kitchen } from '@/lib/kitchen';

// What Chef may remember is a choice, and the default is nothing.
// While it is off, no cook, save or "not for me" is written here, and nothing from it is sent to the planner.
// Everything stays on this device. "Forget" removes it all, and the recipes you saved stay saved.
const KEY = 'cuisine.chefMemory';
const CAP = { cooked: 60, dismissed: 100 };

export type ChefMemory = { on: boolean; cooked: { id: string; at: number }[]; dismissed: string[] };
const empty = (): ChefMemory => ({ on: false, cooked: [], dismissed: [] });

async function load(): Promise<ChefMemory> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Partial<ChefMemory>;
    return {
      on: parsed.on === true,
      cooked: (Array.isArray(parsed.cooked) ? parsed.cooked : []).filter((row) => row && typeof row.id === 'string' && Number.isFinite(row.at)).slice(0, CAP.cooked),
      dismissed: (Array.isArray(parsed.dismissed) ? parsed.dismissed : []).filter((id) => typeof id === 'string').slice(0, CAP.dismissed),
    };
  } catch { return empty(); }
}
const save = (memory: ChefMemory) => AsyncStorage.setItem(KEY, JSON.stringify(memory)).catch(() => undefined);

export const chefMemory = {
  read: load,
  async setOn(on: boolean) {
    const memory = await load();
    // Turning it off also clears it, so "off" never leaves a history behind.
    await save(on ? { ...memory, on: true } : empty());
  },
  async recordCook(id: string, at = Date.now()) {
    const memory = await load();
    if (!memory.on || !id) return;
    await save({ ...memory, cooked: [{ id, at }, ...memory.cooked.filter((row) => row.id !== id)].slice(0, CAP.cooked) });
  },
  async dismiss(id: string) {
    const memory = await load();
    if (!memory.on || !id) return false;
    await save({ ...memory, dismissed: [id, ...memory.dismissed.filter((item) => item !== id)].slice(0, CAP.dismissed) });
    return true;
  },
  async undismissAll() {
    const memory = await load();
    await save({ ...memory, dismissed: [] });
  },
  async forget() {
    const memory = await load();
    await save({ ...empty(), on: memory.on });
  },
  // What the planner may weigh. Null when the cook has not opted in.
  async signals() {
    const memory = await load();
    if (!memory.on) return null;
    const saved = await kitchen.saved().catch(() => [] as string[]);
    return { cooked: memory.cooked, saved: saved.slice(0, 200), dismissed: memory.dismissed };
  },
};
