import type { Recipe } from '../src/lib/chefApi';
export function classifications(recipe: Partial<Recipe>): { cuisines: string[]; countries: string[]; regions: string[]; traditions: string[]; styles: string[] };
export function catalogRecord(recipe: any, source?: string): Recipe;
export function publishedCatalog(seed: any[], creatorRecipes?: any[]): Recipe[];
export type CuisineEntry = { key: string; name: string; kind: string; recipeIds: string[] };
export function cuisineDirectory(recipes: Recipe[]): CuisineEntry[];
