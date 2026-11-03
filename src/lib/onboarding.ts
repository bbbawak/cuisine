import AsyncStorage from '@react-native-async-storage/async-storage';
import { kitchen } from '@/lib/kitchen';

export const ONBOARDED = 'chefbuddy.onboarded';

// First run is shown once from Discover and is skippable. People who already plan or saved
// preferences never see it.
export async function needsOnboarding() {
  const [seen, plan, prefs] = await Promise.all([AsyncStorage.getItem(ONBOARDED), kitchen.mealPlan(), kitchen.planPrefs()]);
  return !seen && !(plan as { days?: unknown[] } | null)?.days?.length && !prefs.done;
}

export function markOnboarded() {
  return AsyncStorage.setItem(ONBOARDED, '1');
}
