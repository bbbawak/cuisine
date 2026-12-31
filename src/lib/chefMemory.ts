import AsyncStorage from '@react-native-async-storage/async-storage';
import { kitchen } from '@/lib/kitchen';
import { studioVoiceAccount } from '@/lib/studio';
import { createChefMemoryStore } from '../../shared/chef-memory-store.js';

// Device-local, explicitly opted-in and account-scoped. Cross-device synchronization
// is not enabled for this history. Unowned legacy history is deliberately not read.
export type ChefMemory = { on: boolean; cooked: { id: string; at: number }[]; dismissed: string[] };
const memory = createChefMemoryStore(AsyncStorage, studioVoiceAccount, () => kitchen.saved());
export const chefMemory = {
  read: (): Promise<ChefMemory> => memory.read(),
  async setOn(on: boolean) { await memory.setOn(on); },
  async recordCook(id: string, at = Date.now()) { await memory.recordCook(id, at); },
  dismiss: (id: string): Promise<boolean> => memory.dismiss(id),
  async undismissAll() { await memory.undismissAll(); },
  async forget() { await memory.forget(); },
  signals: (): Promise<{cooked: ChefMemory['cooked']; saved: string[]; dismissed: string[]} | null> => memory.signals(),
};
