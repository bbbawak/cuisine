export function mealPairing(query: string): { id: string; title: string; summary: string; dishes: { q: string; label: string }[] } | null;
export function combineIngredients(recipes: { title?: string; ingredients?: { name?: string; amount?: string | number; unit?: string; optional?: boolean }[] }[]): { key: string; name: string; amount: number | null; unit: string; optional: boolean; from: string[] }[];
export function mealTiming(recipes: { minutes?: number }[]): { together: number; oneAfterAnother: number };
