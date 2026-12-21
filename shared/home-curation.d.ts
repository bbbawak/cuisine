export function homeMealAt(hour: number): 'breakfast' | 'lunch' | 'dinner';
export function chooseHomePicks<T extends { id: string; origin?: string }>(cards: T[]): T[];
export function writtenHomeMealCatalog<T>(recipes: T[], meal: 'breakfast' | 'lunch' | 'dinner'): T[];
