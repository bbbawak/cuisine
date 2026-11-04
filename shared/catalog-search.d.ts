import type { Recipe } from '../src/lib/chefApi';
export type CatalogPlace = { code: string; name: string };
export type CatalogResults = {
  recipes: Recipe[]; total: number; country: CatalogPlace | null; countries: CatalogPlace[];
  dishes: { name: string; countries: string[]; shared: boolean; recipeId: string; recipe: boolean }[];
  suggestions: string[];
};
export function foldSearch(value: unknown): string;
export function searchCatalog(recipes: Recipe[], options?: { q?: string; country?: string; cuisine?: string; diet?: string; time?: number; difficulty?: string; meal?: string; source?: string; ingredients?: string; sort?: string }): CatalogResults;

export function parseSearchIntent<T extends { q?: string; time?: number | string }>(options: T): T & { q: string; time?: number | string };
export function browseCountry(query?: string, country?: string): CatalogPlace | null;
export function nearSpelling(asked: unknown, name: unknown): boolean;
export function correctQuery(query: unknown, recipes?: unknown[]): string;
