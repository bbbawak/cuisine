export function homeMealAt(hour: number): 'breakfast' | 'lunch' | 'dinner';
export function chooseHomePicks<T extends { id: string; origin?: string }>(cards: T[]): T[];
export function writtenHomeMealCatalog<T>(recipes: T[], meal: 'breakfast' | 'lunch' | 'dinner'): T[];
export function isHomeMealRecipe(recipe: unknown, meal: 'breakfast' | 'lunch' | 'dinner'): boolean;
export function mergeHomePicks<T extends { id: string; origin?: string }>(live: T[], written: T[], liveIsWritten?: boolean): { items: T[]; source: 'empty' | 'written' | 'mixed' | 'live' };
